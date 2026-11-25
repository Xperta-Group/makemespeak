"""
Fonética: dividir transcrições IPA em sons e comparar o esperado com o reconhecido.

O motor de reconhecimento usa a notação do eSpeak, que nem sempre coincide com a
que usamos no catálogo (ex.: "r" ou "χ" para o r forte, "ə" para o "e" mudo).
Por isso, antes de comparar, cada som é normalizado para a forma que usamos
em português europeu.
"""
from __future__ import annotations

import unicodedata
from dataclasses import dataclass

TILDE = "̃"  # til combinante (nasalidade) — é o único diacrítico que conta

# Sinais que não são sons: acento, sílaba, duração, pontuação, espaços
_IGNORED = set("ˈˌ.ːˑ‿|/[]()-,;:!?¡¿\"'«»…" + " \t\n")

# Variantes de notação → forma usada no catálogo (português europeu)
_EQUIVALENT = {
    "g": "ɡ",
    "ə": "ɨ",          # "e" mudo
    "r": "ʁ", "ʀ": "ʁ", "χ": "ʁ", "x": "ʁ", "R": "ʁ",  # r forte
    "ɹ": "ɾ",          # r fraco
    "ɫ": "l",
    "ɪ": "i", "ʊ": "u",
    "ɑ": "a", "ʌ": "ɐ", "ɒ": "ɔ",
    "y": "i",
    "a" + TILDE: "ɐ" + TILDE,
    "ɛ" + TILDE: "e" + TILDE,
    "ɔ" + TILDE: "o" + TILDE,
    "j" + TILDE: "j", "w" + TILDE: "w",  # semivogais nasais
}


def tokenize(ipa: str) -> list[str]:
    """Divide uma transcrição IPA em sons, mantendo o til agarrado à vogal.

    >>> tokenize("/ˈpɐ̃w̃/")
    ['p', 'ɐ̃', 'w̃']
    """
    tokens: list[str] = []
    for ch in unicodedata.normalize("NFD", ipa):
        if ch in _IGNORED:
            continue
        if unicodedata.combining(ch):
            if ch == TILDE and tokens:
                tokens[-1] += ch
            # outros diacríticos (desvozeamento, etc.) são ignorados
            continue
        tokens.append(ch)
    # semivogais escritas como vogal não silábica: i̯ → j, u̯ → w (o diacrítico já saiu)
    return [unicodedata.normalize("NFC", t) for t in tokens]


def normalize(token: str) -> str:
    """Forma canónica de um som, para comparar notações diferentes."""
    t = unicodedata.normalize("NFD", token)
    t = _EQUIVALENT.get(t, t)
    return unicodedata.normalize("NFC", t)


@dataclass
class SoundResult:
    expected: str
    recognised: str | None  # None = o som não foi dito (ou o motor não diz o que ouviu)
    match: bool
    accuracy: int | None = None  # 0–100, só nos motores que dão nota por som (Azure)


def score_of(results: list[SoundResult]) -> int:
    """Pontuação 0–100 = % de sons esperados que ficaram certos."""
    return round(100 * sum(r.match for r in results) / len(results)) if results else 0


def compare(expected_ipa: str, recognised_ipa: str) -> tuple[list[SoundResult], int]:
    """Alinha os sons esperados com os reconhecidos (distância de edição) e devolve
    o resultado por som esperado e a pontuação (0–100 = % de sons certos)."""
    exp = tokenize(expected_ipa)
    rec = tokenize(recognised_ipa)
    e_n = [normalize(t) for t in exp]
    r_n = [normalize(t) for t in rec]
    n, m = len(exp), len(rec)

    # Programação dinâmica clássica (Levenshtein)
    cost = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        cost[i][0] = i
    for j in range(1, m + 1):
        cost[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            sub = 0 if e_n[i - 1] == r_n[j - 1] else 1
            cost[i][j] = min(cost[i - 1][j] + 1, cost[i][j - 1] + 1, cost[i - 1][j - 1] + sub)

    # Recuar no caminho para saber o que aconteceu a cada som esperado
    results: list[SoundResult] = []
    i, j = n, m
    while i > 0:
        if j > 0 and cost[i][j] == cost[i - 1][j - 1] + (0 if e_n[i - 1] == r_n[j - 1] else 1):
            results.append(SoundResult(exp[i - 1], rec[j - 1], e_n[i - 1] == r_n[j - 1]))
            i, j = i - 1, j - 1
        elif cost[i][j] == cost[i - 1][j] + 1:
            results.append(SoundResult(exp[i - 1], None, False))  # som em falta
            i -= 1
        else:
            j -= 1  # som a mais: não conta para a pontuação
    results.reverse()
    return results, score_of(results)
