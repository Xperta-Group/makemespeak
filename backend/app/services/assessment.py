"""
Avaliação de pronúncia.

1. Lê o WAV (16 kHz, mono) que a app envia. O áudio só existe em memória
   durante o pedido — nunca é gravado em disco nem na base de dados (SRS).
2. Verifica se há voz e se o ruído de fundo não é demasiado.
3. Pede ao motor os sons reconhecidos (IPA).

O motor está atrás de uma interface (AssessmentEngine, como no diagrama de
classes), por isso pode trocar-se por um serviço na cloud sem mexer no resto.
"""
from __future__ import annotations

import io
import logging
import os
import threading
import time
import wave
from dataclasses import dataclass
from typing import Protocol

import numpy as np

from ..config import settings

log = logging.getLogger(__name__)
SAMPLE_RATE = 16_000


class AssessmentError(Exception):
    """Erro com um código que a app traduz para uma mensagem com solução (ata 4)."""

    def __init__(self, code: str, detail: str = ""):
        super().__init__(detail or code)
        self.code = code


@dataclass
class Analysis:
    recognised: str                       # o que o motor ouviu, em IPA
    # por som esperado: o som estava lá? (None = o motor não sabe dizer; fica a comparação da transcrição)
    expected_ok: list[bool | None] | None = None


# Sons que o modelo tem dificuldade em distinguir dos vizinhos, sobretudo ditos sozinhos.
# O modelo foi treinado com fala corrida, onde o ɐ e o ɨ aparecem em sílabas fracas e quase
# nunca isolados: um "â" bem dito costuma sair como "a" na transcrição, com o ɐ logo a seguir
# em probabilidade. Para estes sons basta que o som esperado esteja perto do mais provável.
#   som: (limite do GOP, probabilidade mínima) — mais negativo / mais baixo = mais tolerante
HARD_SOUNDS: dict[str, tuple[float, float]] = {
    "ɐ": (-2.3, 0.10), "ɨ": (-2.3, 0.10),
    "ɐ̃": (-1.6, 0.20), "ẽ": (-1.6, 0.20), "ĩ": (-1.6, 0.20), "õ": (-1.6, 0.20), "ũ": (-1.6, 0.20),
}


def sound_ok(sound: str, gop: float, prob: float) -> bool:
    """O som esperado estava no áudio? Usa limites mais tolerantes para os sons difíceis."""
    from .phonetics import normalize

    thr, min_prob = HARD_SOUNDS.get(normalize(sound), (settings.gop_threshold, settings.gop_min_prob))
    return gop >= thr and prob >= min_prob


class AssessmentEngine(Protocol):
    name: str

    def analyse(self, samples: np.ndarray, expected: list[str]) -> Analysis:
        """Recebe áudio float32 a 16 kHz e os sons esperados; devolve o que ouviu."""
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


def trim_silence(samples: np.ndarray, pad: float = 0.2) -> np.ndarray:
    """Corta o silêncio do início e do fim (fica uma margem de `pad` segundos).

    Menos áudio = avaliação mais rápida, e o modelo deixa de "inventar" sons no silêncio.
    """
    frame = int(SAMPLE_RATE * 0.02)
    n = len(samples) // frame
    if n < 3:
        return samples
    rms = np.sqrt(np.mean(samples[: n * frame].reshape(n, frame) ** 2, axis=1))
    floor, peak = float(np.percentile(rms, 10)), float(rms.max())
    thr = max(floor * 3, peak * 0.08, 0.003)
    voiced = np.flatnonzero(rms > thr)
    if not len(voiced):
        return samples
    p = int(pad * SAMPLE_RATE)
    start = max(0, voiced[0] * frame - p)
    end = min(len(samples), (voiced[-1] + 1) * frame + p)
    return samples[start:end]


def expected_scores(log_probs: np.ndarray, targets: list[list[int]], blank: int) -> list[tuple[float, float]]:
    """Qualidade de cada som esperado (GOP, "goodness of pronunciation").

    Alinha à força a sequência esperada com o áudio (alinhamento CTC de Viterbi) e, para
    cada som devolve (gop, prob):
      gop  = probabilidade do som esperado comparada com a do som mais provável nesse pedaço
             de áudio (log): 0 = era o mais provável; muito negativo = soou a outra coisa;
      prob = probabilidade média do som esperado nesse pedaço (0–1): baixa = o modelo não
             tem a certeza de que o som lá está.

    log_probs: (frames × vocabulário) em log; targets: para cada som esperado, os ids do
    vocabulário que lhe correspondem (o modelo pode escrever o mesmo som de várias formas).
    """
    T, N = log_probs.shape[0], len(targets)
    if N == 0 or T == 0:
        return []
    # Emissão de cada som esperado em cada frame (o melhor dos ids equivalentes)
    emit = np.stack([log_probs[:, ids].max(axis=1) if ids else np.full(T, -1e9) for ids in targets], axis=1)
    S = 2 * N + 1  # estados: branco, som1, branco, som2, …, branco
    NEG = -1e18
    dp = np.full((T, S), NEG)
    back = np.zeros((T, S), dtype=np.int8)  # 0 = fica, 1 = vem de s-1, 2 = vem de s-2

    def e(t: int, s: int) -> float:
        return log_probs[t, blank] if s % 2 == 0 else emit[t, s // 2]

    dp[0, 0] = e(0, 0)
    if S > 1:
        dp[0, 1] = e(0, 1)
    for t in range(1, T):
        for s in range(S):
            best, how = dp[t - 1, s], 0
            if s >= 1 and dp[t - 1, s - 1] > best:
                best, how = dp[t - 1, s - 1], 1
            # saltar o branco entre dois sons (só se forem sons diferentes)
            if s % 2 == 1 and s >= 2 and targets[s // 2] != targets[s // 2 - 1] and dp[t - 1, s - 2] > best:
                best, how = dp[t - 1, s - 2], 2
            dp[t, s] = best + e(t, s)
            back[t, s] = how
    s = S - 1 if dp[T - 1, S - 1] >= dp[T - 1, S - 2] else S - 2
    frames: list[list[int]] = [[] for _ in range(N)]
    for t in range(T - 1, -1, -1):
        if s % 2 == 1:
            frames[s // 2].append(t)
        s -= int(back[t, s])
    nonblank = np.delete(log_probs, blank, axis=1).max(axis=1) if log_probs.shape[1] > 1 else log_probs[:, 0]
    out = []
    for i in range(N):
        ts = frames[i] or [0]
        out.append((float(np.mean(emit[ts, i] - nonblank[ts])), float(np.mean(np.exp(emit[ts, i])))))
    return out


# ---------------------------------------------------------------- motores

class Wav2Vec2Engine:
    """Reconhecimento de fonemas com wav2vec 2.0 (modelo multilingue que escreve
    diretamente em IPA). Corre no servidor, sem custos e sem enviar áudio a terceiros.

    Além de transcrever o que ouviu, mede para cada som esperado se ele lá estava
    (expected_scores). Isto torna a avaliação mais justa: o modelo às vezes escreve
    uma variante do mesmo som (ex.: ɐ em vez de a numa sílaba fraca) e, assim, um
    som bem dito não é marcado como errado só por causa da notação.
    """

    name = "wav2vec2"

    def __init__(self, model_name: str):
        try:
            import torch
            from transformers import (
                Wav2Vec2FeatureExtractor, Wav2Vec2ForCTC, Wav2Vec2PhonemeCTCTokenizer,
            )
        except ImportError as exc:
            raise AssessmentError(
                "ENGINE_UNAVAILABLE",
                "Falta instalar o motor: pip install -r requirements-engine.txt",
            ) from exc
        from .phonetics import normalize

        t0 = time.perf_counter()
        log.info("A carregar o modelo %s (a 1.ª vez descarrega ~1,2 GB)…", model_name)
        torch.set_num_threads(max(1, os.cpu_count() or 1))
        self._extractor = Wav2Vec2FeatureExtractor.from_pretrained(model_name)
        # do_phonemize=False: só descodificamos, por isso não é preciso o eSpeak instalado
        self._tokenizer = Wav2Vec2PhonemeCTCTokenizer.from_pretrained(model_name, do_phonemize=False)
        model = Wav2Vec2ForCTC.from_pretrained(model_name).eval()
        if settings.wav2vec2_quantize:
            model = torch.quantization.quantize_dynamic(model, {torch.nn.Linear}, dtype=torch.qint8)
        self._model = model
        # Para cada som (na nossa notação), que entradas do vocabulário do modelo lhe correspondem
        self._blank = self._tokenizer.pad_token_id
        self._ids: dict[str, list[int]] = {}
        for tok, i in self._tokenizer.get_vocab().items():
            if i != self._blank and tok.strip() and not tok.startswith("<"):
                self._ids.setdefault(normalize(tok), []).append(i)
        log.info("Modelo pronto em %.1f s", time.perf_counter() - t0)

    def analyse(self, samples: np.ndarray, expected: list[str]) -> Analysis:
        import torch
        from .phonetics import normalize

        t0 = time.perf_counter()
        inputs = self._extractor(samples, sampling_rate=SAMPLE_RATE, return_tensors="pt")
        with torch.inference_mode():
            logits = self._model(inputs.input_values).logits[0]
        recognised = self._tokenizer.decode(torch.argmax(logits, dim=-1), skip_special_tokens=True)
        log_probs = torch.log_softmax(logits.float(), dim=-1).numpy()
        targets = [self._ids.get(normalize(t), []) for t in expected]
        scores = expected_scores(log_probs, targets, self._blank)
        # um som que não existe no vocabulário do modelo fica None: vale a comparação da transcrição
        ok = [sound_ok(t, g, p) if ids else None for t, ids, (g, p) in zip(expected, targets, scores)]
        log.info("Sons esperados (gop/prob): %s", ", ".join(f"{t}={g:.2f}/{p:.2f}" for t, (g, p) in zip(expected, scores)))
        log.info("Avaliação em %.2f s (%.1f s de áudio): ouvido %r",
                 time.perf_counter() - t0, len(samples) / SAMPLE_RATE, recognised)
        return Analysis(recognised, ok)


_engine: AssessmentEngine | None = None
_lock = threading.Lock()


def get_engine() -> AssessmentEngine:
    """O modelo é carregado uma só vez (é pesado) e partilhado por todos os pedidos."""
    global _engine
    if _engine is None:
        with _lock:
            if _engine is None:
                if settings.assessment_engine != "wav2vec2":
                    raise AssessmentError("ENGINE_UNAVAILABLE", f"motor desconhecido: {settings.assessment_engine}")
                _engine = Wav2Vec2Engine(settings.wav2vec2_model)
    return _engine


def preload_in_background() -> None:
    """Carrega o modelo numa thread à parte logo no arranque da API (se estiver instalado)."""
    import importlib.util

    if not settings.wav2vec2_preload or importlib.util.find_spec("torch") is None:
        return

    def load() -> None:
        try:
            get_engine()
        except Exception as exc:  # noqa: BLE001 — só um aviso; o pedido seguinte volta a tentar
            log.warning("Não foi possível pré-carregar o modelo: %s", exc)

    threading.Thread(target=load, name="carregar-modelo", daemon=True).start()
