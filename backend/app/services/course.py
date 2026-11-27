"""
Percurso comum a todos os aprendizes (português europeu).

  Unidade 1 · Vogais      → só os sons das vogais, um de cada vez (á, é, ó, ê, ô, i, u, nasais…)
  Unidade 2 · Consoantes  → só os sons das consoantes, cada um junto ao "a" (pa, ba, cha, nha…)
                            porque muitas consoantes (p, t, k…) não se conseguem dizer sozinhas
  Unidade 3 · Palavras    → primeiro palavras com os sons treinados e os pares difíceis
                            (caro/carro…), depois palavras do dia a dia
  Unidade 4 · Frases      → frases curtas e trava-línguas

Cada unidade termina com um teste geral (ata 3). Cada item tem:
  (texto, IPA esperado, som em foco ou None, dificuldade 1–3)
As transcrições seguem a pronúncia padrão de Lisboa.
"""
from dataclasses import dataclass

# fmt: off
COURSE = [
    {
        "title": "Vogais",
        "description": "Os sons das vogais do português, um de cada vez.",
        "type": "IPA_SYMBOL",
        "lessons": [
            ("Vogais abertas", [
                ("á", "/a/", "a", 1), ("é", "/ɛ/", "ɛ", 1), ("ó", "/ɔ/", "ɔ", 1),
            ]),
            ("Vogais fechadas", [
                ("ê", "/e/", "e", 1), ("ô", "/o/", "o", 1), ("i", "/i/", "i", 1), ("u", "/u/", "u", 1),
            ]),
            ("Vogais reduzidas", [
                ("â", "/ɐ/", "ɐ", 1), ("e (mudo)", "/ɨ/", "ɨ", 2),
            ]),
            ("Vogais nasais", [
                ("ã", "/ɐ̃/", "ɐ̃", 1), ("ẽ", "/ẽ/", "ẽ", 2), ("ĩ", "/ĩ/", "ĩ", 1),
                ("õ", "/õ/", "õ", 1), ("ũ", "/ũ/", "ũ", 1),
            ]),
            ("Semivogais", [
                ("ai", "/aj/", "j", 1), ("au", "/aw/", "w", 1), ("ói", "/ɔj/", "j", 2), ("eu", "/ew/", "w", 2),
            ]),
        ],
        "test": [
            ("á", "/a/", "a", 1), ("é", "/ɛ/", "ɛ", 1), ("ô", "/o/", "o", 1), ("i", "/i/", "i", 1),
            ("u", "/u/", "u", 1), ("â", "/ɐ/", "ɐ", 1), ("ã", "/ɐ̃/", "ɐ̃", 1), ("õ", "/õ/", "õ", 1),
            ("ai", "/aj/", "j", 1),
        ],
    },
    {
        "title": "Consoantes",
        "description": "Os sons das consoantes, cada um junto ao a para se ouvir bem.",
        "type": "IPA_SYMBOL",
        "lessons": [
            ("Consoantes oclusivas", [
                ("pa", "/pa/", "p", 1), ("ba", "/ba/", "b", 1), ("ta", "/ta/", "t", 1),
                ("da", "/da/", "d", 1), ("ca", "/ka/", "k", 1), ("ga", "/ɡa/", "ɡ", 1),
            ]),
            ("Consoantes fricativas", [
                ("fa", "/fa/", "f", 1), ("va", "/va/", "v", 1), ("sa", "/sa/", "s", 1),
                ("za", "/za/", "z", 1), ("cha", "/ʃa/", "ʃ", 1), ("ja", "/ʒa/", "ʒ", 1),
            ]),
            ("Nasais e laterais", [
                ("ma", "/ma/", "m", 1), ("na", "/na/", "n", 1), ("nha", "/ɲa/", "ɲ", 2),
                ("la", "/la/", "l", 1), ("lha", "/ʎa/", "ʎ", 2),
            ]),
            ("Os dois sons do r", [
                ("ara", "/aɾa/", "ɾ", 2), ("ra", "/ʁa/", "ʁ", 2), ("arra", "/aʁa/", "ʁ", 2),
            ]),
        ],
        "test": [
            ("ba", "/ba/", "b", 1), ("ga", "/ɡa/", "ɡ", 1), ("va", "/va/", "v", 1), ("cha", "/ʃa/", "ʃ", 1),
            ("ja", "/ʒa/", "ʒ", 1), ("nha", "/ɲa/", "ɲ", 2), ("lha", "/ʎa/", "ʎ", 2), ("ara", "/aɾa/", "ɾ", 2),
            ("ra", "/ʁa/", "ʁ", 2),
        ],
    },
    {
        "title": "Palavras",
        "description": "Palavras completas: primeiro com os sons que treinaste, depois do dia a dia.",
        "type": "WORD",
        "lessons": [
            ("Palavras com vogais", [
                ("pá", "/ˈpa/", "a", 1), ("pé", "/ˈpɛ/", "ɛ", 1), ("avó", "/ɐˈvɔ/", "ɔ", 1),
                ("ovo", "/ˈovu/", "o", 1), ("uva", "/ˈuvɐ/", "u", 1), ("lã", "/ˈlɐ̃/", "ɐ̃", 1),
            ]),
            ("Palavras com consoantes", [
                ("pato", "/ˈpatu/", "p", 1), ("gato", "/ˈɡatu/", "ɡ", 1), ("faca", "/ˈfakɐ/", "f", 1),
                ("chave", "/ˈʃavɨ/", "ʃ", 1), ("janela", "/ʒɐˈnɛlɐ/", "ʒ", 1), ("filho", "/ˈfiʎu/", "ʎ", 2),
            ]),
            ("r fraco e r forte", [
                ("caro", "/ˈkaɾu/", "ɾ", 2), ("carro", "/ˈkaʁu/", "ʁ", 2),
                ("muro", "/ˈmuɾu/", "ɾ", 2), ("murro", "/ˈmuʁu/", "ʁ", 2),
                ("coro", "/ˈkoɾu/", "ɾ", 2), ("corro", "/ˈkoʁu/", "ʁ", 2),
            ]),
            ("lh e nh", [
                ("olho", "/ˈoʎu/", "ʎ", 2), ("malha", "/ˈmaʎɐ/", "ʎ", 2),
                ("molho", "/ˈmoʎu/", "ʎ", 2), ("sonho", "/ˈsoɲu/", "ɲ", 2),
                ("unha", "/ˈuɲɐ/", "ɲ", 2), ("vinho", "/ˈviɲu/", "ɲ", 2),
            ]),
            ("ch e j, s e z", [
                ("chá", "/ˈʃa/", "ʃ", 1), ("já", "/ˈʒa/", "ʒ", 1),
                ("caça", "/ˈkasɐ/", "s", 2), ("casa", "/ˈkazɐ/", "z", 2),
                ("doce", "/ˈdosɨ/", "s", 2), ("doze", "/ˈdozɨ/", "z", 2),
            ]),
            ("Sons nasais", [
                ("lá", "/ˈla/", "a", 1), ("lã", "/ˈlɐ̃/", "ɐ̃", 1),
                ("pão", "/ˈpɐ̃w̃/", "ɐ̃", 2), ("mãe", "/ˈmɐ̃j̃/", "ɐ̃", 2),
                ("põe", "/ˈpõj̃/", "õ", 3), ("pães", "/ˈpɐ̃j̃ʃ/", "ɐ̃", 3),
            ]),
            ("Família", [
                ("pai", "/ˈpaj/", None, 1), ("irmão", "/iɾˈmɐ̃w̃/", None, 2),
                ("avô", "/ɐˈvo/", None, 1), ("filha", "/ˈfiʎɐ/", None, 2), ("tio", "/ˈtiu/", None, 1),
            ]),
            ("Casa", [
                ("porta", "/ˈpɔɾtɐ/", None, 2), ("janela", "/ʒɐˈnɛlɐ/", None, 1),
                ("cadeira", "/kɐˈdɐjɾɐ/", None, 2), ("cozinha", "/kuˈziɲɐ/", None, 2),
                ("telhado", "/tɨˈʎadu/", None, 3),
            ]),
            ("Comida", [
                ("pão", "/ˈpɐ̃w̃/", None, 1), ("queijo", "/ˈkɐjʒu/", None, 2),
                ("batata", "/bɐˈtatɐ/", None, 1), ("laranja", "/lɐˈɾɐ̃ʒɐ/", None, 2),
                ("chocolate", "/ʃukuˈlatɨ/", None, 3),
            ]),
            ("Animais", [
                ("cão", "/ˈkɐ̃w̃/", None, 1), ("gato", "/ˈɡatu/", None, 1),
                ("rato", "/ˈʁatu/", None, 2), ("coelho", "/kuˈɐʎu/", None, 3),
                ("passarinho", "/pɐsɐˈɾiɲu/", None, 3),
            ]),
        ],
        "test": [
            ("carro", "/ˈkaʁu/", "ʁ", 2), ("caro", "/ˈkaɾu/", "ɾ", 2), ("olho", "/ˈoʎu/", "ʎ", 2),
            ("unha", "/ˈuɲɐ/", "ɲ", 2), ("casa", "/ˈkazɐ/", "z", 2), ("mãe", "/ˈmɐ̃j̃/", "ɐ̃", 2),
            ("irmão", "/iɾˈmɐ̃w̃/", None, 2), ("cadeira", "/kɐˈdɐjɾɐ/", None, 2),
            ("queijo", "/ˈkɐjʒu/", None, 2), ("coelho", "/kuˈɐʎu/", None, 3),
        ],
    },
    {
        "title": "Frases",
        "description": "Frases curtas para juntar tudo o que aprendeste.",
        "type": "SENTENCE",
        "lessons": [
            ("Cumprimentos", [
                ("Bom dia", "/bõ ˈdiɐ/", None, 1), ("Boa noite", "/ˈboɐ ˈnojtɨ/", None, 1),
                ("Obrigado", "/ɔbɾiˈɡadu/", None, 1), ("Até amanhã", "/ɐˈtɛ ɐmɐˈɲɐ̃/", None, 2),
            ]),
            ("Dia a dia", [
                ("Eu gosto de pão", "/ˈew ˈɡɔʃtu dɨ ˈpɐ̃w̃/", None, 2),
                ("O gato dorme", "/u ˈɡatu ˈdɔɾmɨ/", None, 2),
                ("A casa é grande", "/ɐ ˈkazɐ ˈɛ ˈɡɾɐ̃dɨ/", None, 2),
            ]),
            ("Trava-línguas", [
                ("O rato roeu a rolha", "/u ˈʁatu ʁuˈew ɐ ˈʁoʎɐ/", None, 3),
                ("Três pratos de trigo", "/ˈtɾeʃ ˈpɾatuʒ dɨ ˈtɾiɡu/", None, 3),
            ]),
        ],
        "test": [
            ("Boa noite", "/ˈboɐ ˈnojtɨ/", None, 1), ("Até amanhã", "/ɐˈtɛ ɐmɐˈɲɐ̃/", None, 2),
            ("O gato dorme", "/u ˈɡatu ˈdɔɾmɨ/", None, 2),
            ("O rato roeu a rolha", "/u ˈʁatu ʁuˈew ɐ ˈʁoʎɐ/", None, 3),
        ],
    },
]
# fmt: on

PASS_MARK = 80  # % para passar no teste geral


# ---------------------------------------------------------------- como se avalia cada som isolado
# Testes de nov. 2026 com a voz do Azure a dizer o som certo e o som errado mais parecido:
# - o Azure avalia palavras: com letras soltas (ê, ẽ, ũ…) não sabe que som esperar e a nota é aleatória;
# - o wav2vec2 distingue bem as consoantes e o i/u/o, mas junta é/ê/â/ẽ num só "e" e falha as nasais.
# - com a voz real do aluno, o ê isolado ficou entre "e" e "i" no wav2vec2 e com nota de "é" no Azure.
# Por isso cada som isolado usa o motor que funcionou. Onde nenhum é fiável, a avaliação é
# aproximada: mostra a nota, mas não impede de avançar. O que não está aqui é avaliado pelo Azure
# com o próprio texto (palavras, frases e os sons em que o Azure acertou: á, é, ó, ã, ai, au, eu).
AZURE = "azure"
WAV2VEC2 = "wav2vec2"


@dataclass(frozen=True)
class SoundCheck:
    engine: str = AZURE
    azure_text: str | None = None  # texto a enviar ao Azure em vez do texto do exercício
    approximate: bool = False      # nenhum motor é fiável: a nota é indicativa e não impede de avançar


_W2V = SoundCheck(WAV2VEC2)
_ROUGH = SoundCheck(AZURE, approximate=True)
_CONSONANTS = next(u for u in COURSE if u["title"] == "Consoantes")
SOUND_CHECKS: dict[tuple[str, str], SoundCheck] = {
    # (texto, IPA) do exercício → como avaliar
    **{(text, ipa): _W2V for _, items in _CONSONANTS["lessons"] for text, ipa, *_ in items},
    ("i", "/i/"): _W2V,  # o Azure aceita /e/ com 96
    ("u", "/u/"): _W2V,  # o Azure aceita /o/ com 90
    ("ô", "/o/"): _W2V,  # o Azure aceita /u/ com 63
    ("ĩ", "/ĩ/"): SoundCheck(AZURE, azure_text="in"),  # com "ĩ" dá 0 a tudo; com "in" dá 90 ao /ĩ/
    ("ê", "/e/"): SoundCheck(WAV2VEC2, approximate=True),  # % de "e" do wav2vec2, só indicativa
    ("â", "/ɐ/"): _ROUGH,
    ("e (mudo)", "/ɨ/"): _ROUGH,
    ("ẽ", "/ẽ/"): _ROUGH,
    ("õ", "/õ/"): _ROUGH,
    ("ũ", "/ũ/"): _ROUGH,
    ("ói", "/ɔj/"): _ROUGH,
    # Palavras (testes de nov. 2026 com a voz certa e uma errada parecida, ex.: caro/carro):
    # o dicionário do Azure lê "avô" como "av"; com "avou" espera /ɐˈvo/ (avô 100%, avó 9% no ô)
    ("avô", "/ɐˈvo/"): SoundCheck(AZURE, azure_text="avou"),
    # o Azure dá notas baixas a sons certos (k inicial, o/u, nh) e o wav2vec2 falha as vogais
    **{(text, ipa): _ROUGH for text, ipa in [
        ("caro", "/ˈkaɾu/"), ("coro", "/ˈkoɾu/"), ("corro", "/ˈkoʁu/"), ("queijo", "/ˈkɐjʒu/"),
        ("olho", "/ˈoʎu/"), ("sonho", "/ˈsoɲu/"), ("unha", "/ˈuɲɐ/"), ("tio", "/ˈtiu/"), ("põe", "/ˈpõj̃/"),
    ]},
}


def sound_check(text: str, expected_ipa: str) -> SoundCheck:
    """Como avaliar um exercício (ver SOUND_CHECKS); por omissão, o Azure com o próprio texto."""
    return SOUND_CHECKS.get((text, expected_ipa), SoundCheck())
