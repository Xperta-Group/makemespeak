"""Conversão da resposta da avaliação de pronúncia do Azure numa nota por som."""
import pytest

from app.services.assessment import AssessmentError, azure_result, reference_text


def word(text, acc, phonemes, error="None", nested=True):
    scores = {"AccuracyScore": acc, "ErrorType": error}
    phons = [({"Phoneme": "", "PronunciationAssessment": {"AccuracyScore": p}} if nested
              else {"Phoneme": "", "AccuracyScore": p}) for p in phonemes]
    w = {"Word": text, "Phonemes": phons}
    return {**w, "PronunciationAssessment": scores} if nested else {**w, **scores}


def body(*words, acc=80):
    return {"RecognitionStatus": "Success", "DisplayText": "x",
            "NBest": [{"Lexical": " ".join(w["Word"] for w in words),
                       "PronunciationAssessment": {"AccuracyScore": acc}, "Words": list(words)}]}


def test_one_to_one():
    r = azure_result(body(word("chá", 90, [40, 95])), "/ʃa/", threshold=60)
    assert [(s.expected, s.match, s.accuracy) for s in r.sounds] == [("ʃ", False, 40), ("a", True, 95)]
    assert r.score == 50 and r.recognised == "chá"


def test_old_format_without_nesting():
    r = azure_result(body(word("chá", 90, [70, 95], nested=False)), "/ʃa/", threshold=60)
    assert r.score == 100


def test_different_phoneme_count_is_spread():
    r = azure_result(body(word("pão", 50, [90, 20])), "/pɐ̃w̃/", threshold=60)
    assert [s.expected for s in r.sounds] == ["p", "ɐ̃", "w̃"]
    assert [s.accuracy for s in r.sounds] == [90, 20, 20]


def test_omitted_word_and_extra_word():
    r = azure_result(body(word("o", 100, [100]), word("lá", 100, [100], error="Insertion"),
                          word("gato", 0, [], error="Omission")), "/u ˈɡatu/", threshold=60)
    assert [s.match for s in r.sounds] == [True, False, False, False, False]
    assert r.score == 20


def test_words_do_not_line_up():
    r = azure_result(body(word("guarda-chuva", 80, [80, 80, 30, 30]), acc=60), "/ˌɡwaɾdɐ ˈʃuvɐ/", threshold=60)
    assert len(r.sounds) == 10 and r.sounds[0].accuracy == 80 and r.sounds[-1].accuracy == 30


def test_no_speech():
    with pytest.raises(AssessmentError) as e:
        azure_result({"RecognitionStatus": "NoMatch"}, "/a/", threshold=60)
    assert e.value.code == "NO_SPEECH"


def test_reference_text():
    assert reference_text("e (mudo)") == "e"
    assert reference_text("O  rato roeu") == "O rato roeu"
