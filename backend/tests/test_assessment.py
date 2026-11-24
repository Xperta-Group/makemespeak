"""Testes da avaliação de pronúncia que não precisam do modelo (corte de silêncio,
alinhamento dos sons esperados e combinação com a transcrição)."""
import numpy as np

from app.services.assessment import SAMPLE_RATE, expected_scores, sound_ok, trim_silence
from app.services.phonetics import compare


def test_trim_silence():
    sr = SAMPLE_RATE
    rng = np.random.default_rng(1)
    quiet = 0.001 * rng.standard_normal(sr)            # 1 s de silêncio
    voice = 0.3 * np.sin(2 * np.pi * 200 * np.arange(sr // 2) / sr)  # 0,5 s de "voz"
    x = np.concatenate([quiet, quiet, voice, quiet, quiet]).astype(np.float32)
    y = trim_silence(x)
    assert 0.5 * sr <= len(y) <= 0.5 * sr + 0.45 * sr  # fica a voz + ~0,2 s de margem de cada lado
    assert len(trim_silence(quiet.astype(np.float32))) > 0  # só silêncio: não rebenta


def _probs(frames: list[dict[int, float]], vocab: int = 5) -> np.ndarray:
    """Constrói log-probabilidades a partir de "em cada frame, estes ids com esta probabilidade"."""
    out = np.full((len(frames), vocab), 1e-4)
    for t, f in enumerate(frames):
        for i, p in f.items():
            out[t, i] = p
    out /= out.sum(axis=1, keepdims=True)
    return np.log(out)


def test_expected_scores_good_and_bad():
    # vocabulário: 0 = branco, 1 = p, 2 = a, 3 = ɐ, 4 = ɛ
    good = _probs([{0: 0.9}, {1: 0.9}, {0: 0.9}, {2: 0.6, 3: 0.4}, {2: 0.6, 3: 0.4}, {0: 0.9}])
    g = expected_scores(good, [[1], [2]], blank=0)
    assert g[0][0] > -0.1 and g[1][0] > -0.1             # p e a claramente presentes
    assert g[0][1] > 0.8 and 0.5 < g[1][1] < 0.7

    # disse "pɛ" em vez de "pa": o /a/ esperado fica muito abaixo do /ɛ/
    bad = _probs([{0: 0.9}, {1: 0.9}, {0: 0.9}, {4: 0.95}, {4: 0.95}, {0: 0.9}])
    b = expected_scores(bad, [[1], [2]], blank=0)
    assert b[0][0] > -0.1 and b[1][0] < -3 and b[1][1] < 0.01

    # som esperado escrito de outra forma pelo modelo (a ou ɐ contam como o mesmo som)
    alt = _probs([{0: 0.9}, {1: 0.9}, {3: 0.9}, {3: 0.9}, {0: 0.9}])
    assert expected_scores(alt, [[1], [2, 3]], blank=0)[1][0] > -0.1


def test_expected_scores_repeated_sound():
    # "pp" esperado precisa de um branco entre os dois p
    lp = _probs([{1: 0.9}, {0: 0.9}, {1: 0.9}])
    assert all(g > -0.1 for g, _ in expected_scores(lp, [[1], [1]], blank=0))


def test_expected_scores_unsure_model():
    # modelo sem certeza (tudo com probabilidade parecida): o gop é alto mas a prob é baixa
    flat = _probs([{i: 1.0 for i in range(5)}] * 4)
    (g, p), = expected_scores(flat, [[2]], blank=0)
    assert g > -0.1 and p < 0.3


def test_compare_uses_engine_hint():
    # a transcrição diz ɛ, mas o motor encontrou o /e/ esperado no áudio → conta como certo
    sounds, score, _ = compare("/ˈpe/", "pɛ", expected_ok=[True, True])
    assert score == 100 and sounds[1].recognised == "e"
    sounds, score, _ = compare("/ˈpe/", "pɛ", expected_ok=[True, False])
    assert score == 50 and sounds[1].recognised == "ɛ"


def test_extra_sounds_count_as_errors():
    # exercício "só o som a": dizer "pá" ou "ama" não está certo
    assert compare("/a/", "a")[1] == 100
    sounds, score, extras = compare("/a/", "pa", expected_ok=[True])
    assert sounds[0].match and extras == ["p"] and score == 50
    assert compare("/a/", "ama")[2] == ["m", "a"] or compare("/a/", "ama")[2] == ["a", "m"]
    assert compare("/a/", "ama")[1] == 33
    # numa palavra, um som a mais também baixa a nota
    assert compare("/ˈpatu/", "patus")[1:] == (80, ["s"])


def test_hard_sounds_are_more_tolerant():
    # ɐ dito sozinho: o modelo prefere "a", mas o ɐ está perto → conta como certo
    assert sound_ok("ɐ", gop=-1.8, prob=0.15)
    # um som normal com os mesmos valores não passa
    assert not sound_ok("a", gop=-1.8, prob=0.15)
    # se o ɐ nem aparece, não passa
    assert not sound_ok("ɐ", gop=-4.0, prob=0.02)


def test_unknown_sound_keeps_transcription_result():
    # None = o motor não sabe: fica o resultado da comparação normal
    assert compare("/ɐ/", "a", expected_ok=[None])[1] == 0
    assert compare("/ɐ/", "a", expected_ok=[True])[1] == 100
