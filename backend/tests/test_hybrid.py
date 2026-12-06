"""Escolha do motor para cada som isolado (Azure, wav2vec2 ou avaliação aproximada) e nota do wav2vec2."""
import numpy as np

from app.services.assessment import Assessment, HybridEngine, frames_assessment
from app.services.phonetics import SoundResult, compare, score_of

AUDIO = np.zeros(16000, dtype=np.float32)


class FakeAzure:
    threshold = 60

    def __init__(self, accuracy=90):
        self.accuracy = accuracy
        self.calls: list[str] = []

    def assess(self, samples, text, expected_ipa):
        self.calls.append(text)
        sounds = [SoundResult(e.expected, None, self.accuracy >= 60, self.accuracy) for e in compare(expected_ipa, "")[0]]
        return Assessment(text, sounds, score_of(sounds))


class FakeWav2Vec2:
    name = "wav2vec2"

    def __init__(self, heard):
        self.heard = heard

    def recognise(self, samples):
        return self.heard

    def assess(self, samples, text, expected_ipa):
        sounds, score = compare(expected_ipa, self.heard)
        return Assessment(self.heard, sounds, score)


def engine(azure, w2v):
    e = HybridEngine(azure, "modelo")
    e._w2v, e._w2v_missing = w2v, w2v is None
    return e


def test_words_and_good_vowels_use_azure():
    azure = FakeAzure()
    e = engine(azure, FakeWav2Vec2("x"))
    assert e.assess(AUDIO, "gato", "/ˈɡatu/").score == 100
    assert e.assess(AUDIO, "é", "/ɛ/").score == 100
    assert azure.calls == ["gato", "é"]


def test_consonants_use_wav2vec2():
    azure = FakeAzure()
    e = engine(azure, FakeWav2Vec2("b a"))
    assert e.assess(AUDIO, "ba", "/ba/").score == 100
    assert e.assess(AUDIO, "pa", "/pa/").score == 50  # disse "ba"
    assert azure.calls == []


def test_without_wav2vec2_falls_back_to_azure():
    azure = FakeAzure()
    r = engine(azure, None).assess(AUDIO, "ba", "/ba/")
    assert r.score == 100 and not r.approximate and azure.calls == ["ba"]


def test_nasal_i_sends_other_text_to_azure():
    azure = FakeAzure()
    engine(azure, None).assess(AUDIO, "ĩ", "/ĩ/")
    assert azure.calls == ["in"]


def test_unreliable_sounds_are_approximate():
    r = engine(FakeAzure(accuracy=0), None).assess(AUDIO, "ẽ", "/ẽ/")
    assert r.approximate and r.score == 0


def test_closed_e_is_approximate_with_wav2vec2():
    # com a voz real, o ê isolado oscila entre "e" e "i": mostra a nota mas não bloqueia
    azure = FakeAzure()
    r = engine(azure, FakeWav2Vec2("i")).assess(AUDIO, "ê", "/e/")
    assert r.approximate and r.score == 0 and azure.calls == []


# vocabulário de brincar: 0 = branco do CTC, 1 = separador sem som
VOCAB = {0: "<pad>", 1: "|", 2: "e", 3: "i", 4: "eː", 5: "p", 6: "a"}


def frames(*rows):
    """Uma linha por janela: {id: probabilidade}; o resto fica no branco."""
    probs = np.zeros((len(rows), 10))
    for f, row in enumerate(rows):
        probs[f, list(row)] = list(row.values())
        probs[f, 0] = 1 - sum(row.values())
    return probs


def test_wav2vec2_certainty():
    # ouviu "i" (60%), mas com 40% de "e" (contando também "eː"): errado, com 40%
    r = frames_assessment(frames({3: 0.6, 2: 0.3, 4: 0.1}, {3: 0.6, 2: 0.4}), VOCAB, 0, "/e/")
    assert r.recognised == "i" and not r.sounds[0].match and r.sounds[0].accuracy == 40
    # ouviu "e" com quase toda a certeza (o branco não conta)
    r = frames_assessment(frames({2: 0.54, 3: 0.06}, {}), VOCAB, 0, "/e/")
    assert r.sounds[0].match and r.sounds[0].accuracy == 90
    # "pa" com o "p" certo e sem "a": 100% e 0%
    r = frames_assessment(frames({5: 1.0}, {}, {}), VOCAB, 0, "/pa/")
    assert r.recognised == "p" and [s.accuracy for s in r.sounds] == [100, 0] and r.score == 50
    # duas janelas seguidas com o mesmo som são um só som
    assert frames_assessment(frames({6: 1.0}, {6: 1.0}), VOCAB, 0, "/a/").recognised == "a"


def test_wav2vec2_notation():
    assert compare("/aɾa/", "a r a")[1] == 100  # o wav2vec2 escreve o r fraco como "r"
    assert compare("/aʁa/", "a x a")[1] == 100  # e o r forte como "x"
    assert compare("/aɾa/", "a x a")[1] < 100
    assert compare("/ʎa/", "j a")[1] == 100      # não tem "ʎ": o lha sai "ja"
    assert compare("/ʎa/", "l a")[1] < 100
    assert compare("/aj/", "a ʎ")[1] < 100       # a equivalência só vale num sentido


def test_word_overrides():
    azure = FakeAzure()
    engine(azure, None).assess(AUDIO, "avô", "/ɐˈvo/")
    assert azure.calls == ["avou"]  # o dicionário do Azure lê "avô" como "av"
    r = engine(FakeAzure(accuracy=10), None).assess(AUDIO, "caro", "/ˈkaɾu/")
    assert r.approximate
    assert not engine(FakeAzure(), None).assess(AUDIO, "gato", "/ˈɡatu/").approximate


def test_ch_variants_and_tone_numbers():
    assert compare("/ʃa/", "ɕ ɑ 5")[1] == 100   # "ch" um pouco mais à frente + número de tom
    assert compare("/ʃa/", "ʂ a")[1] == 100
    assert compare("/ʒa/", "ʑ a")[1] == 100
    assert compare("/ʃa/", "s a")[1] == 50      # o "s" continua a ser erro
    assert compare("/sa/", "ɕ a")[1] == 50      # e um "ch" não passa por "s"
    r = frames_assessment(frames({7: 0.5, 8: 0.4}, {9: 0.9}), {**VOCAB, 7: "ɕ", 8: "ʃ", 9: "5"}, 0, "/ʃ/")
    assert r.recognised == "ɕ" and r.sounds[0].match and r.sounds[0].accuracy == 100


def test_azure_result_shows_what_wav2vec2_heard():
    # "ara" dito como "ala": a nota é do Azure, o som ouvido vem do wav2vec2
    e = engine(FakeAzure(), FakeWav2Vec2("a l a"))
    r = e.assess(AUDIO, "ara", "/ˈaɾɐ/")
    assert [s.recognised for s in r.sounds] == ["a", "l", "a"]
    assert [s.accuracy for s in r.sounds] == [90, 90, 90]
    # /ɐ/ é uma vogal que o wav2vec2 ainda não distingue bem: o som ouvido é só indicativo
    assert [s.uncertain for s in r.sounds] == [False, False, True]


def test_azure_result_without_wav2vec2_has_no_heard_sound():
    r = engine(FakeAzure(), None).assess(AUDIO, "gato", "/ˈɡatu/")
    assert all(s.recognised is None for s in r.sounds)
