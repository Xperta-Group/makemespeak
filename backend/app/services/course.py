"""
Percurso comum a todos os aprendizes (português europeu).

  Unidade 1 · Vogais      → só os sons das vogais, um de cada vez (á, é, ó, ê, ô, i, u, nasais…);
                            as vogais reduzidas (ɐ, ɨ) treinam-se em palavras curtas, porque
                            só existem em sílabas fracas
  Unidade 2 · Consoantes  → só os sons das consoantes, cada um junto ao "a" (pa, ba, cha, nha…)
                            porque muitas consoantes (p, t, k…) não se conseguem dizer sozinhas
  Unidade 3 · Palavras    → primeiro palavras com os sons treinados e os pares difíceis
                            (caro/carro…), depois palavras do dia a dia
  Unidade 4 · Frases      → frases curtas e trava-línguas

Cada unidade termina com um teste geral (ata 3). Cada item tem:
  (texto, IPA esperado, som em foco ou None, dificuldade 1–3)
As transcrições seguem a pronúncia padrão de Lisboa.
"""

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
            # O ɐ e o ɨ só existem em sílabas fracas (não se conseguem dizer bem sozinhos),
            # por isso treinam-se dentro de palavras curtas, no fim da palavra.
            ("Vogais reduzidas", [
                ("casa", "/ˈkazɐ/", "ɐ", 1), ("mesa", "/ˈmezɐ/", "ɐ", 1),
                ("pente", "/ˈpẽtɨ/", "ɨ", 2), ("sede", "/ˈsedɨ/", "ɨ", 2),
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
            ("u", "/u/", "u", 1), ("casa", "/ˈkazɐ/", "ɐ", 1), ("ã", "/ɐ̃/", "ɐ̃", 1), ("õ", "/õ/", "õ", 1),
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
