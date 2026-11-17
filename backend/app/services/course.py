"""
Percurso comum a todos os aprendizes (português europeu).

  Unidade 1 · Alfabeto fonético  → aprender os símbolos IPA, cada um com uma palavra-exemplo
  Unidade 2 · Sons difíceis      → pares de palavras que só mudam num som (caro/carro…)
  Unidade 3 · Palavras           → palavras completas do dia a dia
  Unidade 4 · Frases             → frases curtas e trava-línguas

Cada unidade termina com um teste geral (ata 3). Cada item tem:
  (texto, IPA esperado, som em foco ou None, dificuldade 1–3)
As transcrições seguem a pronúncia padrão de Lisboa.
"""

# fmt: off
COURSE = [
    {
        "title": "Alfabeto fonético",
        "description": "Conhece os símbolos do Alfabeto Fonético Internacional e os sons do português.",
        "type": "IPA_SYMBOL",
        "lessons": [
            ("Vogais abertas", [
                ("pá", "/ˈpa/", "a", 1), ("chá", "/ˈʃa/", "a", 1),
                ("pé", "/ˈpɛ/", "ɛ", 1), ("café", "/kɐˈfɛ/", "ɛ", 1),
                ("pó", "/ˈpɔ/", "ɔ", 1), ("avó", "/ɐˈvɔ/", "ɔ", 1),
            ]),
            ("Vogais fechadas", [
                ("dedo", "/ˈdedu/", "e", 1), ("ovo", "/ˈovu/", "o", 1),
                ("vi", "/ˈvi/", "i", 1), ("rio", "/ˈʁiu/", "i", 1),
                ("uva", "/ˈuvɐ/", "u", 1), ("tu", "/ˈtu/", "u", 1),
            ]),
            ("Vogais reduzidas", [
                ("cama", "/ˈkɐmɐ/", "ɐ", 1), ("mesa", "/ˈmezɐ/", "ɐ", 1),
                ("pente", "/ˈpẽtɨ/", "ɨ", 2), ("sede", "/ˈsedɨ/", "ɨ", 2),
            ]),
            ("Vogais nasais", [
                ("lã", "/ˈlɐ̃/", "ɐ̃", 1), ("maçã", "/mɐˈsɐ̃/", "ɐ̃", 1),
                ("tempo", "/ˈtẽpu/", "ẽ", 2), ("sim", "/ˈsĩ/", "ĩ", 1),
                ("bom", "/ˈbõ/", "õ", 1), ("um", "/ˈũ/", "ũ", 1),
            ]),
            ("Semivogais", [
                ("pai", "/ˈpaj/", "j", 1), ("mau", "/ˈmaw/", "w", 1),
                ("rei", "/ˈʁɐj/", "j", 2), ("céu", "/ˈsɛw/", "w", 2),
            ]),
            ("Consoantes oclusivas", [
                ("pato", "/ˈpatu/", "p", 1), ("bola", "/ˈbɔlɐ/", "b", 1),
                ("teto", "/ˈtɛtu/", "t", 1), ("dado", "/ˈdadu/", "d", 1),
                ("casa", "/ˈkazɐ/", "k", 1), ("gato", "/ˈɡatu/", "ɡ", 1),
            ]),
            ("Consoantes fricativas", [
                ("faca", "/ˈfakɐ/", "f", 1), ("vaca", "/ˈvakɐ/", "v", 1),
                ("sapo", "/ˈsapu/", "s", 1), ("zebra", "/ˈzebɾɐ/", "z", 1),
                ("chave", "/ˈʃavɨ/", "ʃ", 1), ("janela", "/ʒɐˈnɛlɐ/", "ʒ", 1),
            ]),
            ("Nasais e laterais", [
                ("mão", "/ˈmɐ̃w̃/", "m", 1), ("nariz", "/nɐˈɾiʃ/", "n", 1),
                ("vinho", "/ˈviɲu/", "ɲ", 2), ("lua", "/ˈluɐ/", "l", 1),
                ("filho", "/ˈfiʎu/", "ʎ", 2),
            ]),
            ("Os dois sons do r", [
                ("caro", "/ˈkaɾu/", "ɾ", 2), ("pera", "/ˈpeɾɐ/", "ɾ", 2),
                ("rato", "/ˈʁatu/", "ʁ", 2), ("carro", "/ˈkaʁu/", "ʁ", 2),
            ]),
        ],
        "test": [
            ("pé", "/ˈpɛ/", "ɛ", 1), ("avó", "/ɐˈvɔ/", "ɔ", 1), ("uva", "/ˈuvɐ/", "u", 1),
            ("bom", "/ˈbõ/", "õ", 1), ("pai", "/ˈpaj/", "j", 1), ("gato", "/ˈɡatu/", "ɡ", 1),
            ("chave", "/ˈʃavɨ/", "ʃ", 1), ("filho", "/ˈfiʎu/", "ʎ", 2), ("rato", "/ˈʁatu/", "ʁ", 2),
        ],
    },
    {
        "title": "Sons difíceis",
        "description": "Pares de palavras que só mudam num som. Ouve a diferença e diz cada uma.",
        "type": "WORD",
        "lessons": [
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
        ],
        "test": [
            ("carro", "/ˈkaʁu/", "ʁ", 2), ("caro", "/ˈkaɾu/", "ɾ", 2), ("olho", "/ˈoʎu/", "ʎ", 2),
            ("unha", "/ˈuɲɐ/", "ɲ", 2), ("já", "/ˈʒa/", "ʒ", 1), ("casa", "/ˈkazɐ/", "z", 2),
            ("pão", "/ˈpɐ̃w̃/", "ɐ̃", 2), ("mãe", "/ˈmɐ̃j̃/", "ɐ̃", 2),
        ],
    },
    {
        "title": "Palavras",
        "description": "Palavras completas do dia a dia.",
        "type": "WORD",
        "lessons": [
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
            ("irmão", "/iɾˈmɐ̃w̃/", None, 2), ("cadeira", "/kɐˈdɐjɾɐ/", None, 2),
            ("queijo", "/ˈkɐjʒu/", None, 2), ("laranja", "/lɐˈɾɐ̃ʒɐ/", None, 2),
            ("coelho", "/kuˈɐʎu/", None, 3), ("telhado", "/tɨˈʎadu/", None, 3),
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
