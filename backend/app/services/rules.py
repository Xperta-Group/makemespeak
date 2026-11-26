"""Limites do SRS que dependem do tamanho do conteúdo.

FR-03: a gravação dura no máximo 2 s para um símbolo IPA ou uma letra, e 1 s por
       letra do texto para uma palavra ou frase (mínimo 2 s), nunca mais de 10 s.
FR-23: uma frase tem no máximo 12 palavras (a frase mais longa que se consegue
       dizer devagar em 10 s; valor a validar nos testes — SRS, secção 5).
"""
from ..models import ContentType

MIN_RECORDING_SECONDS = 2
MAX_RECORDING_SECONDS = 10
MAX_SENTENCE_WORDS = 12

# Folga na verificação do servidor: o gravador entrega o áudio em blocos e o
# toque em "parar" pode chegar um pouco depois do limite.
RECORDING_TOLERANCE_SECONDS = 1.0


def letter_count(text: str) -> int:
    return sum(1 for ch in text if ch.isalpha())


def max_recording_seconds(text: str, content_type: ContentType) -> int:
    if content_type in (ContentType.IPA_SYMBOL, ContentType.LETTER):
        return MIN_RECORDING_SECONDS
    return max(MIN_RECORDING_SECONDS, min(MAX_RECORDING_SECONDS, letter_count(text)))


def word_count(text: str) -> int:
    """Palavras = blocos separados por espaços que têm pelo menos uma letra (a pontuação não conta)."""
    return sum(1 for w in text.split() if any(ch.isalpha() for ch in w))
