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
import wave
from functools import lru_cache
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


class AssessmentEngine(Protocol):
    name: str

    def recognise(self, samples: np.ndarray) -> str:
        """Recebe áudio float32 a 16 kHz e devolve os sons reconhecidos em IPA."""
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

    def recognise(self, samples: np.ndarray) -> str:
        import torch

        inputs = self._extractor(samples, sampling_rate=SAMPLE_RATE, return_tensors="pt")
        with torch.inference_mode():
            logits = self._model(inputs.input_values).logits
        ids = torch.argmax(logits, dim=-1)
        return self._tokenizer.batch_decode(ids)[0]


@lru_cache(maxsize=1)
def get_engine() -> AssessmentEngine:
    if settings.assessment_engine == "wav2vec2":
        return Wav2Vec2Engine(settings.wav2vec2_model)
    raise AssessmentError("ENGINE_UNAVAILABLE", f"motor desconhecido: {settings.assessment_engine}")
