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
"""
from __future__ import annotations

import base64
import io
import json
import logging
import re
import wave
from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol

import numpy as np

from ..config import settings
from .phonetics import SoundResult, compare, score_of, tokenize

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

    def assess(self, samples: np.ndarray, text: str, expected_ipa: str) -> Assessment:
        recognised = self.recognise(samples)
        sounds, score = compare(expected_ipa, recognised)
        return Assessment(recognised, sounds, score)

    def recognise(self, samples: np.ndarray) -> str:
        import torch

        inputs = self._extractor(samples, sampling_rate=SAMPLE_RATE, return_tensors="pt")
        with torch.inference_mode():
            logits = self._model(inputs.input_values).logits
        ids = torch.argmax(logits, dim=-1)
        return self._tokenizer.batch_decode(ids)[0]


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
        self._language = language
        self._threshold = threshold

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
            r = httpx.post(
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
        return azure_result(r.json(), expected_ipa, self._threshold)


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


@lru_cache(maxsize=1)
def get_engine() -> AssessmentEngine:
    if settings.assessment_engine == "azure":
        return AzureSpeechEngine(
            settings.azure_speech_key, settings.azure_speech_region,
            settings.azure_speech_language, settings.azure_match_threshold,
        )
    if settings.assessment_engine == "wav2vec2":
        return Wav2Vec2Engine(settings.wav2vec2_model)
    raise AssessmentError("ENGINE_UNAVAILABLE", f"motor desconhecido: {settings.assessment_engine}")
