"""
Fonética: dividir transcrições IPA em sons e comparar o esperado com o reconhecido.

O motor de reconhecimento usa a notação do eSpeak, que nem sempre coincide com a
que usamos no catálogo (ex.: "r" para o r fraco, "x" ou "χ" para o r forte, "ə" para o "e" mudo).
Por isso, antes de comparar, cada som é normalizado para a forma que usamos
em português europeu.
"""
from __future__ import annotations

import unicodedata
from dataclasses import dataclass

TILDE = "̃"  # til combinante (nasalidade) — é o único diacrítico que conta

# Sinais que não são sons: acento, sílaba, duração, pontuação, espaços e os números de tom
# (o wav2vec2 aprendeu chinês e às vezes escreve "ɑ 5")
_IGNORED = set("ˈˌ.ːˑ‿|/[]()-,;:!?¡¿\"'«»…" + "0123456789" + " \t\n")

# Variantes de notação → forma usada no catálogo (português europeu)
_EQUIVALENT = {
    "g": "ɡ",
    "ə": "ɨ",          # "e" mudo
    "ʀ": "ʁ", "χ": "ʁ", "x": "ʁ", "R": "ʁ",  # r forte (o wav2vec2 escreve "x")
    "r": "ɾ", "ɹ": "ɾ",  # r fraco (o wav2vec2 escreve "r" no "ara")
    "ɫ": "l",
    "ɪ": "i", "ʊ": "u",
    "ɑ": "a", "ʌ": "ɐ", "ɒ": "ɔ",
    "y": "i",
    "a" + TILDE: "ɐ" + TILDE,
    "ɛ" + TILDE: "e" + TILDE,
    "ɔ" + TILDE: "o" + TILDE,
    "j" + TILDE: "j", "w" + TILDE: "w",  # semivogais nasais
}


# Sons que o motor não sabe escrever e troca sempre pelo mesmo vizinho: esperado → também aceite.
# Só valem nessa direção (um "j" esperado continua a não aceitar "ʎ").
_ALSO_ACCEPTED = {
    "ʎ": {"j"},  # o wav2vec2 não tem "ʎ": o "lha" sai "ja" (o "la" continua a sair "la")
    # ch e j ditos com a língua um pouco mais à frente ou atrás: o português não distingue
    # (com vozes reais, o "cha" saiu "ɕa" 3 vezes em 11; o "s" continua a ser erro)
    "ʃ": {"ɕ", "ʂ"},
    "ʒ": {"ʑ", "ʐ"},
}


def same_sound(expected: str, recognised: str) -> bool:
    """Compara dois sons já normalizados."""
    return expected == recognised or recognised in _ALSO_ACCEPTED.get(expected, ())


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
    accuracy: int | None = None  # 0–100: nota do Azure, ou certeza do wav2vec2 de ter ouvido o som esperado
    recognised_at: int | None = None  # posição do som reconhecido (para ir buscar a certeza do wav2vec2)
    uncertain: bool = False  # o motor ainda não reconhece bem este som: "recognised" pode estar errado


# Vogais que o wav2vec2 não distingue bem (testes de 2026-11-26): é/ê/â/ẽ saem todas "e",
# ó sai "ɑ", ã sai "ɛ", õ sai "a", o "e" mudo não sai e o ĩ sai "i n". O som que ele diz
# ter ouvido nestas vogais é só indicativo.
UNRELIABLE_RECOGNITION = {"ɛ", "e", "ɐ", "ɨ", "ɔ", "ɐ̃", "ẽ", "ĩ", "õ", "ũ"}


def recognition_uncertain(expected: str) -> bool:
    return normalize(expected) in UNRELIABLE_RECOGNITION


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
            sub = 0 if same_sound(e_n[i - 1], r_n[j - 1]) else 1
            cost[i][j] = min(cost[i - 1][j] + 1, cost[i][j - 1] + 1, cost[i - 1][j - 1] + sub)

    # Recuar no caminho para saber o que aconteceu a cada som esperado
    results: list[SoundResult] = []
    i, j = n, m
    while i > 0:
        same = j > 0 and same_sound(e_n[i - 1], r_n[j - 1])
        if j > 0 and cost[i][j] == cost[i - 1][j - 1] + (0 if same else 1):
            results.append(SoundResult(exp[i - 1], rec[j - 1], same, recognised_at=j - 1))
            i, j = i - 1, j - 1
        elif cost[i][j] == cost[i - 1][j] + 1:
            results.append(SoundResult(exp[i - 1], None, False))  # som em falta
            i -= 1
        else:
            j -= 1  # som a mais: não conta para a pontuação
    results.reverse()
    return results, score_of(results)
