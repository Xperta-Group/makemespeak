"""
Avaliação de pronúncia.

1. Lê o WAV (16 kHz, mono) que a app envia. O áudio só existe em memória
   durante o pedido — nunca é gravado em disco nem na base de dados (SRS).
2. Verifica se há voz e se o ruído de fundo não é demasiado.
3. Pede ao motor a avaliação de cada som esperado.

O motor está atrás de uma interface (AssessmentEngine, como no diagrama de
classes) e escolhe-se no .env (ASSESSMENT_ENGINE):

- azure    → Azure Speech, avaliação de pronúncia (serviço na cloud, com chave).
             Dá uma nota 0–100 a cada som esperado, mas em pt-PT não diz que
             som foi dito em vez dele.
- wav2vec2 → modelo local que reconhece os sons em IPA (sem custos, mas pesado).

Com "azure", os sons isolados das Unidades 1 e 2 usam o método que os testes mostraram
ser fiável para cada um (course.SOUND_CHECKS): o wav2vec2 (se estiver instalado) ou o Azure
com outro texto; onde nenhum é fiável, uma avaliação aproximada que não impede de avançar.
"""
from __future__ import annotations

import base64
import io
import json
import logging
import re
import threading
import wave
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol

import numpy as np

from ..config import settings
from .course import WAV2VEC2, sound_check
from .phonetics import SoundResult, compare, normalize, recognition_uncertain, same_sound, score_of, tokenize

log = logging.getLogger(__name__)
SAMPLE_RATE = 16_000


class AssessmentError(Exception):
    """Erro com um código que a app traduz para uma mensagem com solução (ata 4)."""

    def __init__(self, code: str, detail: str = ""):
        super().__init__(detail or code)
        self.code = code


@dataclass
class Assessment:
    recognised: str  # o que o motor ouviu (IPA no wav2vec2, texto no Azure)
    sounds: list[SoundResult]  # um por som esperado
    score: int  # 0–100
    # nenhum motor avalia este som com fiabilidade: a nota é indicativa e não impede de avançar
    approximate: bool = False


class AssessmentEngine(Protocol):
    name: str

    def assess(self, samples: np.ndarray, text: str, expected_ipa: str) -> Assessment:
        """Recebe áudio float32 a 16 kHz, o texto e o IPA esperados, e avalia cada som."""
        ...


# ---------------------------------------------------------------- áudio

def read_wav(data: bytes) -> np.ndarray:
    try:
        with wave.open(io.BytesIO(data)) as w:
            rate, channels, width = w.getframerate(), w.getnchannels(), w.getsampwidth()
            frames = w.readframes(w.getnframes())
    except (wave.Error, EOFError) as exc:
        raise AssessmentError("BAD_AUDIO", f"WAV inválido: {exc}") from exc
    if width != 2:
        raise AssessmentError("BAD_AUDIO", "o WAV tem de ser PCM de 16 bits")
    samples = np.frombuffer(frames, dtype="<i2").astype(np.float32) / 32768.0
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    if rate != SAMPLE_RATE and len(samples):
        t_old = np.arange(len(samples)) / rate
        t_new = np.arange(int(len(samples) * SAMPLE_RATE / rate)) / SAMPLE_RATE
        samples = np.interp(t_new, t_old, samples).astype(np.float32)
    return samples


def to_wav(samples: np.ndarray) -> bytes:
    """Áudio float32 a 16 kHz → WAV PCM 16 bits (só em memória)."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
    return buf.getvalue()


def check_audio(samples: np.ndarray) -> None:
    """Deteta gravações sem voz ou com demasiado ruído, antes de gastar tempo no motor.

    Os limites são baixos de propósito: os microfones de portátil gravam baixo e o
    navegador ainda aplica redução de ruído. O detalhe do erro (níveis medidos) é
    mostrado na app, para se perceber porque falhou.
    """
    seconds = len(samples) / SAMPLE_RATE
    if seconds < 0.25:
        raise AssessmentError("NO_SPEECH", f"gravação com {seconds:.2f} s (mín. 0,25 s)")
    frame = int(SAMPLE_RATE * 0.025)
    n = len(samples) // frame
    rms = np.sqrt(np.mean(samples[: n * frame].reshape(n, frame) ** 2, axis=1)) + 1e-9
    loud = float(np.percentile(rms, 95))
    quiet = float(np.percentile(rms, 10))
    log.info("Áudio: %.2f s, nível voz %.4f, nível fundo %.4f", seconds, loud, quiet)
    if loud < 0.002:  # praticamente silêncio
        raise AssessmentError("NO_SPEECH", f"nível da voz {loud:.4f} (mín. 0,002) · {seconds:.1f} s")
    snr_db = 20 * np.log10(loud / quiet)
    if snr_db < 8:  # a voz quase não se destaca do fundo
        raise AssessmentError("TOO_NOISY", f"voz só {snr_db:.1f} dB acima do fundo (mín. 8 dB)")


# ---------------------------------------------------------------- motores

class Wav2Vec2Engine:
    """Reconhecimento de fonemas com wav2vec 2.0 (modelo multilingue que escreve
    diretamente em IPA). Corre no servidor, sem custos e sem enviar áudio a terceiros."""

    name = "wav2vec2"

    def __init__(self, model_name: str):
        try:
            import torch  # noqa: F401
            from transformers import (
                Wav2Vec2FeatureExtractor, Wav2Vec2ForCTC, Wav2Vec2PhonemeCTCTokenizer,
            )
        except ImportError as exc:
            raise AssessmentError(
                "ENGINE_UNAVAILABLE",
                "Falta instalar o motor: pip install -r requirements-engine.txt",
            ) from exc
        log.info("A carregar o modelo %s (a 1.ª vez descarrega ~1,2 GB)…", model_name)
        self._extractor = Wav2Vec2FeatureExtractor.from_pretrained(model_name)
        # do_phonemize=False: só descodificamos, por isso não é preciso o eSpeak instalado
        self._tokenizer = Wav2Vec2PhonemeCTCTokenizer.from_pretrained(model_name, do_phonemize=False)
        self._model = Wav2Vec2ForCTC.from_pretrained(model_name).eval()
        self._vocab = {i: t for t, i in self._tokenizer.get_vocab().items()}
        self._blank = self._tokenizer.pad_token_id

    def assess(self, samples: np.ndarray, text: str, expected_ipa: str) -> Assessment:
        return frames_assessment(self.probabilities(samples), self._vocab, self._blank, expected_ipa)

    def recognise(self, samples: np.ndarray) -> str:
        return frames_assessment(self.probabilities(samples), self._vocab, self._blank, "").recognised

    def probabilities(self, samples: np.ndarray) -> np.ndarray:
        """Probabilidade de cada som do vocabulário em cada janela de 20 ms (janelas × vocabulário)."""
        import torch

        inputs = self._extractor(samples, sampling_rate=SAMPLE_RATE, return_tensors="pt")
        with torch.inference_mode():
            logits = self._model(inputs.input_values).logits[0]
        return logits.softmax(dim=-1).numpy()


def frames_assessment(probs: np.ndarray, vocab: dict[int, str], blank_id: int, expected_ipa: str) -> Assessment:
    """Lê a saída do wav2vec2: o som mais provável em cada janela dá o que se ouviu (descodificação
    CTC) e, para cada som esperado, a nota é a certeza média do modelo de o ter ouvido nas janelas
    em que reconheceu o som correspondente (0 se o som não se ouviu)."""
    sounds_of = {i: [normalize(t) for t in tokenize(tok)] for i, tok in vocab.items()}
    speech = [i for i, s in sounds_of.items() if s and i != blank_id]  # sem pad, separadores, etc.

    # CTC: janelas seguidas com o mesmo som são um só som; o "branco" separa repetições
    segments: list[tuple[int, list[int]]] = []
    prev = None
    for frame, i in enumerate(int(i) for i in probs.argmax(axis=1)):
        if i != blank_id and sounds_of.get(i):
            if i == prev:
                segments[-1][1].append(frame)
            else:
                segments.append((i, [frame]))
        prev = i
    heard = [(tok, frames) for i, frames in segments for tok in tokenize(vocab[i])]
    recognised = " ".join(tok for tok, _ in heard)

    sounds, score = compare(expected_ipa, recognised)
    speech_mass = probs[:, speech].sum(axis=1)
    for s in sounds:
        if s.recognised_at is None:
            s.accuracy = 0
            continue
        want = normalize(s.expected)
        ids = [i for i in speech if len(sounds_of[i]) == 1 and same_sound(want, sounds_of[i][0])]
        frames = heard[s.recognised_at][1]
        sure = probs[frames][:, ids].sum(axis=1) / np.maximum(speech_mass[frames], 1e-9)
        s.accuracy = round(100 * float(sure.mean()))
    return Assessment(recognised, sounds, score)


class AzureSpeechEngine:
    """Avaliação de pronúncia do Azure Speech (API REST para áudio curto).

    O áudio é enviado ao Azure só para ser avaliado e não fica guardado lá nem cá.
    O Azure compara a gravação com o texto de referência e dá uma nota a cada
    fonema. Os fonemas dele não usam a nossa notação, por isso as notas são
    associadas aos sons do nosso IPA palavra a palavra, por ordem.
    """

    name = "azure"
    MAX_SECONDS = 60  # limite da API REST para áudio curto

    def __init__(self, key: str, region: str, language: str, threshold: int):
        if not key or not region:
            raise AssessmentError(
                "ENGINE_UNAVAILABLE", "Falta AZURE_SPEECH_KEY e AZURE_SPEECH_REGION no .env",
            )
        self._url = f"https://{region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1"
        self._key = key
        self._http = azure_http_client()
        self._language = language
        self.threshold = threshold

    def assess(self, samples: np.ndarray, text: str, expected_ipa: str) -> Assessment:
        import httpx

        seconds = len(samples) / SAMPLE_RATE
        if seconds > self.MAX_SECONDS:
            raise AssessmentError("TOO_LONG", f"gravação com {seconds:.0f} s (máx. {self.MAX_SECONDS} s)")
        config = {
            "ReferenceText": reference_text(text),
            "GradingSystem": "HundredMark",
            "Granularity": "Phoneme",
            "Dimension": "Comprehensive",
            "EnableMiscue": True,
        }
        headers = {
            "Ocp-Apim-Subscription-Key": self._key,
            "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
            "Accept": "application/json",
            "Pronunciation-Assessment": base64.b64encode(json.dumps(config).encode()).decode(),
        }
        try:
            r = self._http.post(
                self._url, params={"language": self._language, "format": "detailed"},
                headers=headers, content=to_wav(samples), timeout=30,
            )
        except httpx.HTTPError as exc:
            log.warning("Azure Speech inacessível: %s", exc)
            raise AssessmentError("ENGINE_UNAVAILABLE", "não foi possível contactar o Azure Speech") from exc
        if r.status_code in (401, 403):
            raise AssessmentError("ENGINE_UNAVAILABLE", "o Azure Speech recusou a chave (AZURE_SPEECH_KEY/REGION)")
        if r.status_code != 200:
            log.warning("Azure Speech respondeu %s: %s", r.status_code, r.text[:500])
            raise AssessmentError("ENGINE_UNAVAILABLE", f"o Azure Speech respondeu {r.status_code}")
        return azure_result(r.json(), expected_ipa, self.threshold)


def azure_http_client():
    """Ligação ao Azure reaproveitada entre pedidos e só por IPv4.

    No Docker, procurar o endereço IPv6 do Azure demorava ~4 s e falhava, em cada pedido
    (o IPv4 responde em milissegundos); e abrir uma ligação nova custa mais um handshake TLS.
    """
    import httpx

    return httpx.Client(
        transport=httpx.HTTPTransport(local_address="0.0.0.0", retries=1),
        limits=httpx.Limits(keepalive_expiry=120),
    )


def reference_text(text: str) -> str:
    """Texto que o Azure compara com a gravação: sem notas entre parênteses ("e (mudo)" → "e")."""
    return re.sub(r"\s+", " ", re.sub(r"\(.*?\)", "", text)).strip() or text


def azure_result(body: dict, expected_ipa: str, threshold: int) -> Assessment:
    """Converte a resposta do Azure numa nota por som do nosso IPA."""
    status = body.get("RecognitionStatus")
    if status in ("NoMatch", "InitialSilenceTimeout", "BabbleTimeout"):
        raise AssessmentError("NO_SPEECH", f"o Azure não reconheceu fala ({status})")
    if status != "Success" or not body.get("NBest"):
        raise AssessmentError("ENGINE_UNAVAILABLE", f"resposta inesperada do Azure ({status})")
    best = body["NBest"][0]

    def pa(node: dict) -> dict:  # a API antiga põe as notas no próprio nó; a nova em "PronunciationAssessment"
        return node.get("PronunciationAssessment", node)

    # Palavras do texto de referência (as "a mais" que o aluno disse não contam)
    words = [w for w in best.get("Words", []) if pa(w).get("ErrorType") != "Insertion"]
    azure_words = [
        (float(pa(w).get("AccuracyScore", 0)), [float(pa(p).get("AccuracyScore", 0)) for p in w.get("Phonemes", [])])
        for w in words
    ]
    ipa_words = [tokenize(w) for w in expected_ipa.strip().strip("/[]").split()]
    ipa_words = [w for w in ipa_words if w]

    if len(ipa_words) == len(azure_words):
        scores = [s for sounds, (word_acc, phons) in zip(ipa_words, azure_words)
                  for s in spread(len(sounds), phons, word_acc)]
    else:  # o texto e o IPA não se dividem nas mesmas palavras: distribuir pela frase toda
        all_phons = [p for _, phons in azure_words for p in phons]
        overall = float(pa(best).get("AccuracyScore", 0))
        scores = spread(sum(len(w) for w in ipa_words), all_phons, overall)

    sounds = [
        SoundResult(expected=e, recognised=None, match=acc >= threshold, accuracy=round(acc))
        for e, acc in zip((t for w in ipa_words for t in w), scores)
    ]
    recognised = best.get("Lexical") or best.get("Display") or body.get("DisplayText") or ""
    return Assessment(recognised, sounds, score_of(sounds))


def spread(n: int, phonemes: list[float], fallback: float) -> list[float]:
    """Associa n sons nossos a m notas de fonemas do Azure: um a um quando o número
    coincide; senão, cada som fica com a nota do fonema na posição correspondente."""
    m = len(phonemes)
    if m == 0:
        return [fallback] * n  # palavra omitida ou sem detalhe por fonema
    if m == n:
        return list(phonemes)
    return [phonemes[min(m - 1, int((i + 0.5) * m / n))] for i in range(n)]


class HybridEngine:
    """Azure em tudo, exceto nos sons isolados que ele não avalia bem (course.SOUND_CHECKS).

    O wav2vec2 só é carregado se for preciso e se estiver instalado; sem ele, esses sons
    voltam ao Azure.
    """

    name = "azure+wav2vec2"

    def __init__(self, azure: AzureSpeechEngine, wav2vec2_model: str):
        self._azure = azure
        self._model = wav2vec2_model
        self._w2v: Wav2Vec2Engine | None = None
        self._w2v_missing = False
        self._lock = threading.Lock()

    def wav2vec2(self) -> Wav2Vec2Engine | None:
        with self._lock:  # dois pedidos ao mesmo tempo não carregam o modelo duas vezes
            if self._w2v is None and not self._w2v_missing:
                try:
                    self._w2v = Wav2Vec2Engine(self._model)
                except Exception as exc:  # torch em falta, sem rede para descarregar o modelo…
                    log.warning("wav2vec2 indisponível, os sons isolados ficam com o Azure: %s", exc)
                    self._w2v_missing = True
            return self._w2v

    def warm_up(self) -> None:
        w2v = self.wav2vec2()
        if w2v is not None:
            # A 1.ª passagem pelo modelo é muito mais lenta (~9 s contra ~1 s): fazê-la já,
            # com meio segundo de silêncio, para não ser o aprendiz a esperar por ela
            w2v.recognise(np.zeros(SAMPLE_RATE // 2, dtype=np.float32))
            log.info("wav2vec2 pronto")

    def assess(self, samples: np.ndarray, text: str, expected_ipa: str) -> Assessment:
        check = sound_check(text, expected_ipa)
        w2v = self.wav2vec2() if check.engine == WAV2VEC2 else None
        if w2v is not None:
            result = w2v.assess(samples, text, expected_ipa)
        else:
            # O Azure só dá notas; o wav2vec2 diz que som ouviu em cada posição.
            # Os dois correm ao mesmo tempo: enquanto se espera pelo Azure, o modelo local trabalha.
            heard = _POOL.submit(recognise_safely, self.wav2vec2(), samples)
            result = self._azure.assess(samples, check.azure_text or text, expected_ipa)
            heard_by(heard.result(), expected_ipa, result)
        result.approximate = check.approximate
        for s in result.sounds:
            s.uncertain = recognition_uncertain(s.expected)
        # Sem áudio nem dados pessoais: só o que se ouviu, para afinar os métodos com vozes reais
        log.info("Avaliação de %r (%s): ouvido %r, notas %s%s", text, w2v.name if w2v else "azure",
                 result.recognised, [s.accuracy for s in result.sounds],
                 " (aproximada)" if result.approximate else "")
        return result


_POOL = ThreadPoolExecutor(max_workers=2, thread_name_prefix="wav2vec2")


def recognise_safely(w2v: Wav2Vec2Engine | None, samples: np.ndarray) -> str | None:
    """O que o wav2vec2 ouviu, ou None se não estiver disponível ou falhar
    (nunca estraga a avaliação do Azure por causa disto)."""
    if w2v is None:
        return None
    try:
        return w2v.recognise(samples)
    except Exception as exc:
        log.warning("wav2vec2 falhou ao reconhecer os sons: %s", exc)
        return None


def heard_by(recognised: str | None, expected_ipa: str, result: Assessment) -> None:
    """Junta à avaliação do Azure o som que o wav2vec2 ouviu em cada posição (só para mostrar;
    a nota e o certo/errado continuam a ser do Azure)."""
    if recognised is None:
        return
    heard, _ = compare(expected_ipa, recognised)
    if len(heard) != len(result.sounds):
        return
    for s, h in zip(result.sounds, heard):
        s.recognised = normalize(h.recognised) if h.recognised else None


def warm_up() -> None:
    """Carrega já o motor (e o wav2vec2, se for usado), para a 1.ª avaliação não demorar."""
    try:
        engine = get_engine()
        if hasattr(engine, "warm_up"):
            engine.warm_up()
    except AssessmentError as exc:
        log.warning("Motor de avaliação indisponível: %s", exc)


@lru_cache(maxsize=1)
def get_engine() -> AssessmentEngine:
    if settings.assessment_engine == "azure":
        azure = AzureSpeechEngine(
            settings.azure_speech_key, settings.azure_speech_region,
            settings.azure_speech_language, settings.azure_match_threshold,
        )
        return HybridEngine(azure, settings.wav2vec2_model)
    if settings.assessment_engine == "wav2vec2":
        return Wav2Vec2Engine(settings.wav2vec2_model)
    raise AssessmentError("ENGINE_UNAVAILABLE", f"motor desconhecido: {settings.assessment_engine}")
