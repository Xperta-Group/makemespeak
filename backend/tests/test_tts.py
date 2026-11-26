import unicodedata

from app.routers.tts import _clean_ipa


def test_clean_ipa_decompoe_til_e_marca_tonica():
    assert _clean_ipa("/õ/") == "ˈ" + unicodedata.normalize("NFD", "õ")
    assert _clean_ipa("/ɐ̃/") == "ˈɐ̃"
    assert _clean_ipa("/ɔj/") == "ˈɔj"


def test_clean_ipa_e_mudo_sem_tonica_e_vazio():
    assert _clean_ipa("/ɨ/") == "ɨ"
    assert _clean_ipa("/ˈpa/") == "ˈpa"
    assert _clean_ipa("") is None
    assert _clean_ipa(None) is None
