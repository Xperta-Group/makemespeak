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
    recognised: str | None  # None = o som não foi dito
    match: bool


def compare(
    expected_ipa: str, recognised_ipa: str, expected_ok: list[bool | None] | None = None,
) -> tuple[list[SoundResult], int, list[str]]:
    """Alinha os sons esperados com os reconhecidos (distância de edição) e devolve
    o resultado por som esperado, a pontuação (0–100) e os sons ditos a mais.

    Os sons a mais também contam como erro: num exercício de dizer só "a", dizer
    "pá" não está certo, mesmo que o "a" lá esteja.

    expected_ok (opcional, vem do motor): para cada som esperado, se o motor o
    encontrou no áudio. Um som encontrado conta como certo mesmo que a transcrição
    o tenha escrito de outra forma."""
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
    extras: list[str] = []
    i, j = n, m
    while i > 0:
        if j > 0 and cost[i][j] == cost[i - 1][j - 1] + (0 if e_n[i - 1] == r_n[j - 1] else 1):
            results.append(SoundResult(exp[i - 1], rec[j - 1], e_n[i - 1] == r_n[j - 1]))
            i, j = i - 1, j - 1
        elif cost[i][j] == cost[i - 1][j] + 1:
            results.append(SoundResult(exp[i - 1], None, False))  # som em falta
            i -= 1
        else:
            extras.append(rec[j - 1])  # som a mais
            j -= 1
    extras.extend(reversed(rec[:j]))  # sons a mais antes do primeiro som esperado
    results.reverse()
    extras.reverse()

    if expected_ok is not None and len(expected_ok) == len(results):
        results = [
            SoundResult(r.expected, r.expected, True) if ok and not r.match else r
            for r, ok in zip(results, expected_ok)
        ]

    matches = sum(r.match for r in results)
    total = len(results) + len(extras)
    score = round(100 * matches / total) if total else 0
    return results, score, extras
