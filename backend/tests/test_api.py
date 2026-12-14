"""Testes da API com um motor de avaliação falso (devolve o IPA que o teste escolher).
Correr na pasta backend: python -m pytest"""
import io
import os
import wave

import numpy as np
import pytest

os.environ["DATABASE_URL"] = "sqlite:///./test.db"
os.environ["JWT_SECRET"] = "test-secret-with-at-least-32-bytes!!"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.services import assessment  # noqa: E402
from app.services.phonetics import compare  # noqa: E402


class FakeEngine:
    name = "fake"
    next_ipa = ""
    approximate = False

    def assess(self, samples, text, expected_ipa):
        sounds, score = compare(expected_ipa, FakeEngine.next_ipa)
        return assessment.Assessment(FakeEngine.next_ipa, sounds, score, FakeEngine.approximate)


def make_wav(kind: str = "speech", voice_seconds: float = 0.6) -> bytes:
    sr = 16000
    rng = np.random.default_rng(0)
    if kind == "speech":  # silêncio + "voz" + silêncio, como numa gravação real
        t = np.arange(int(sr * voice_seconds)) / sr
        voice = 0.4 * np.sin(2 * np.pi * 180 * t) * np.hanning(len(t))
        quiet = 0.001 * rng.standard_normal(int(sr * 0.3))
        x = np.concatenate([quiet, voice, quiet])
    elif kind == "silence":
        x = 0.0005 * rng.standard_normal(sr)
    else:  # ruído forte e constante
        x = 0.3 * rng.standard_normal(sr)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    if os.path.exists("test.db"):
        os.remove("test.db")
    assessment.get_engine = lambda: FakeEngine()  # type: ignore
    with TestClient(app) as c:
        yield c
    os.remove("test.db")


def register(client, email, name="Ana"):
    r = client.post("/api/auth/register", json={"display_name": name, "email": email, "password": "segredo1"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def attempt(client, h, item_id, ipa, kind="speech", assignment_id=None, voice_seconds=0.6):
    FakeEngine.next_ipa = ipa
    data = {"contentitem_id": str(item_id)}
    if assignment_id:
        data["assignment_id"] = str(assignment_id)
    return client.post("/api/attempts", headers=h, data=data,
                       files={"audio": ("a.wav", make_wav(kind, voice_seconds), "audio/wav")})


def test_auth(client):
    h = register(client, "ana@x.pt")
    assert client.get("/api/me", headers=h).json()["active_mode"] == "LEARNER"
    assert client.post("/api/auth/register", json={"display_name": "A", "email": "ana@x.pt", "password": "segredo1"}).status_code == 409
    assert client.post("/api/auth/login", json={"email": "ana@x.pt", "password": "errada"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "ANA@x.pt", "password": "segredo1"}).status_code == 200
    assert client.get("/api/me").status_code == 401


def test_edit_profile(client):
    h = register(client, "edu@x.pt", name="Edu")
    r = client.patch("/api/me", headers=h, json={"display_name": "  Eduardo  "})
    assert r.json()["display_name"] == "Eduardo"
    # mudar o email pede a palavra-passe atual
    assert client.patch("/api/me", headers=h, json={"email": "novo@x.pt"}).status_code == 403
    assert client.patch("/api/me", headers=h, json={"email": "novo@x.pt", "current_password": "errada"}).status_code == 403
    register(client, "ocupado@x.pt")
    assert client.patch("/api/me", headers=h, json={"email": "ocupado@x.pt", "current_password": "segredo1"}).status_code == 409
    assert client.patch("/api/me", headers=h, json={"email": "Novo@X.pt", "current_password": "segredo1"}).json()["email"] == "novo@x.pt"
    # palavra-passe
    assert client.post("/api/me/password", headers=h, json={"current_password": "errada", "new_password": "outra12"}).status_code == 403
    assert client.post("/api/me/password", headers=h, json={"current_password": "segredo1", "new_password": "123"}).status_code == 422
    assert client.post("/api/me/password", headers=h, json={"current_password": "segredo1", "new_password": "outra12"}).status_code == 200
    assert client.post("/api/auth/login", json={"email": "novo@x.pt", "password": "outra12"}).status_code == 200
    assert client.post("/api/auth/login", json={"email": "novo@x.pt", "password": "segredo1"}).status_code == 401


def test_path_and_lesson_flow(client):
    h = register(client, "bruno@x.pt")
    path = client.get("/api/path", headers=h).json()
    units = path["units"]
    assert [u["title"] for u in units] == ["Vogais", "Consoantes", "Palavras", "Frases"]
    assert [u["status"] for u in units] == ["current", "locked", "locked", "locked"]
    first, second = units[0]["lessons"][0], units[0]["lessons"][1]
    assert first["status"] == "available" and second["status"] == "locked"
    assert units[0]["lessons"][-1]["is_test"] and units[0]["lessons"][-1]["status"] == "available"
    assert path["next_lesson_id"] == first["lesson_id"]
    assert first["preview"] == ["a", "ɛ", "ɔ"] and first["preview_is_ipa"]
    family = next(l for l in units[2]["lessons"] if l["title"] == "Família")
    assert not family["preview_is_ipa"] and family["preview"][0] == "pai"
    assert units[1]["lessons"][0]["preview"] == ["p", "b", "t", "d", "k"]
    assert client.get(f"/api/lessons/{second['lesson_id']}", headers=h).status_code == 403

    lesson = client.get(f"/api/lessons/{first['lesson_id']}", headers=h).json()
    item = lesson["items"][0]
    assert item["text"] == "á" and item["sounds"] == ["a"] and item["target_symbol"] == "a"

    # não se pode fechar a lição sem fazer todos os exercícios
    assert client.post(f"/api/lessons/{first['lesson_id']}/complete", headers=h).status_code == 400

    r = attempt(client, h, item["contentitem_id"], "ɐ")
    assert r.status_code == 200
    body = r.json()
    assert body["score"] == 0 and body["sounds"][0] == {"expected": "a", "recognised": "ɐ", "match": False, "accuracy": None, "uncertain": False}
    for it in lesson["items"]:
        assert attempt(client, h, it["contentitem_id"], " ".join(it["sounds"])).json()["score"] == 100

    done = client.post(f"/api/lessons/{first['lesson_id']}/complete", headers=h).json()
    assert done["score"] == 100 and done["passed"] and done["next_lesson_id"] == second["lesson_id"]
    path = client.get("/api/path", headers=h).json()
    assert path["units"][0]["lessons"][0]["status"] == "done"
    assert path["units"][0]["lessons"][1]["status"] == "available"


def test_lesson_needs_pass_mark(client):
    h = register(client, "nota80@x.pt")
    first, second = client.get("/api/path", headers=h).json()["units"][0]["lessons"][:2]
    lesson = client.get(f"/api/lessons/{first['lesson_id']}", headers=h).json()
    for it in lesson["items"]:
        attempt(client, h, it["contentitem_id"], "m m")
    r = client.post(f"/api/lessons/{first['lesson_id']}/complete", headers=h).json()
    assert not r["passed"] and r["next_lesson_id"] == first["lesson_id"]
    lessons = client.get("/api/path", headers=h).json()["units"][0]["lessons"]
    assert lessons[0]["status"] == "available" and lessons[1]["status"] == "locked"


def test_approximate_sound_does_not_block(client):
    """Som que nenhum motor avalia bem: mostra a nota medida, mas conta como passado."""
    h = register(client, "aprox@x.pt")
    first = client.get("/api/path", headers=h).json()["units"][0]["lessons"][0]
    lesson = client.get(f"/api/lessons/{first['lesson_id']}", headers=h).json()
    FakeEngine.approximate = True
    try:
        for it in lesson["items"]:
            body = attempt(client, h, it["contentitem_id"], "m").json()
            assert body["score"] == 0 and body["approximate"] is True
    finally:
        FakeEngine.approximate = False
    r = client.post(f"/api/lessons/{first['lesson_id']}/complete", headers=h).json()
    assert r["passed"] and r["score"] == 80


def test_skip_unit_with_test(client):
    h = register(client, "carla@x.pt")
    unit1 = client.get("/api/path", headers=h).json()["units"][0]
    test_id = unit1["lessons"][-1]["lesson_id"]
    test = client.get(f"/api/lessons/{test_id}", headers=h).json()
    assert test["is_test"] and test["pass_mark"] == 80

    # chumbar: tudo errado
    for it in test["items"]:
        attempt(client, h, it["contentitem_id"], "m m")
    r = client.post(f"/api/lessons/{test_id}/complete", headers=h).json()
    assert not r["passed"] and not r["unit_completed"]
    assert client.get("/api/path", headers=h).json()["units"][1]["status"] == "locked"

    # passar: salta a unidade 1 inteira
    for it in test["items"]:
        attempt(client, h, it["contentitem_id"], " ".join(it["sounds"]))
    r = client.post(f"/api/lessons/{test_id}/complete", headers=h).json()
    assert r["passed"] and r["unit_completed"]
    units = client.get("/api/path", headers=h).json()["units"]
    assert units[0]["status"] == "done" and units[1]["status"] == "current"
    assert all(l["status"] != "locked" for l in units[0]["lessons"])
    assert client.get("/api/me", headers=h).json()["current_level"] == 2


def test_audio_errors(client):
    h = register(client, "dina@x.pt")
    item = client.get("/api/path", headers=h).json()["units"][0]["lessons"][0]
    item_id = client.get(f"/api/lessons/{item['lesson_id']}", headers=h).json()["items"][0]["contentitem_id"]
    assert attempt(client, h, item_id, "p a", kind="silence").json()["code"] == "NO_SPEECH"
    assert attempt(client, h, item_id, "p a", kind="noise").json()["code"] == "TOO_NOISY"
    r = client.post("/api/attempts", headers=h, data={"contentitem_id": str(item_id)},
                    files={"audio": ("a.wav", b"isto nao e um wav", "audio/wav")})
    assert r.status_code == 422 and r.json()["code"] == "BAD_AUDIO"
    # unidade bloqueada
    locked_unit = client.get("/api/path", headers=h).json()["units"][2]["lessons"][0]
    assert client.get(f"/api/lessons/{locked_unit['lesson_id']}", headers=h).status_code == 403


def test_tutor_flow(client):
    tutor_h = register(client, "prof@x.pt", "Professora Rita")
    me = client.patch("/api/me", headers=tutor_h, json={"active_mode": "TUTOR"}).json()
    code = me["tutor_code"]
    assert me["active_mode"] == "TUTOR" and len(code) == 8

    # não se pode associar a si próprio
    assert client.post("/api/me/tutors", headers=tutor_h, json={"tutor_code": code, "display_name": "Rita"}).status_code == 400
    assert client.post("/api/me/tutors", headers=tutor_h, json={"tutor_code": "ZZZZZZZZ", "display_name": "x"}).status_code == 404

    kid = register(client, "joao@x.pt", "João")
    r = client.post("/api/me/tutors", headers=kid, json={"tutor_code": code.lower(), "display_name": "Joãozinho"})
    assert r.status_code == 200 and r.json()["status"] == "PENDING" and r.json()["tutor_name"] == "Professora Rita"
    # o mesmo tutor duas vezes não
    assert client.post("/api/me/tutors", headers=kid, json={"tutor_code": code, "display_name": "x"}).status_code == 409

    dash = client.get("/api/tutor", headers=tutor_h).json()
    assert dash["pending"][0]["name"] == "Joãozinho" and dash["students"] == []
    assert client.post(f"/api/tutor/requests/{dash['pending'][0]['association_id']}/approve", headers=tutor_h).json()["ok"]
    dash = client.get("/api/tutor", headers=tutor_h).json()
    kid_id = dash["students"][0]["learner_id"]

    # atribuir um exercício de uma unidade que o aluno ainda não desbloqueou
    content = client.get("/api/content?q=carro", headers=tutor_h).json()
    carro = next(c for c in content if c["learning_level"] == 3)
    assert client.post(f"/api/tutor/students/{kid_id}/assignments", headers=tutor_h,
                       json={"contentitem_ids": [carro["contentitem_id"]]}).json()["ok"]
    mine = client.get("/api/assignments", headers=kid).json()
    assert mine[0]["item"]["text"] == "carro" and not mine[0]["completed"]

    # sem a tarefa, o exercício está bloqueado; através da tarefa, pode fazer-se
    assert attempt(client, kid, carro["contentitem_id"], "k a ʁ u").status_code == 403
    r = attempt(client, kid, carro["contentitem_id"], "k a ɾ u", assignment_id=mine[0]["assignment_id"])
    assert r.json()["score"] == 75
    mine = client.get("/api/assignments", headers=kid).json()
    assert not mine[0]["completed"] and mine[0]["best_score"] == 75  # abaixo de 80%: ainda por fazer
    attempt(client, kid, carro["contentitem_id"], "k a ʁ u", assignment_id=mine[0]["assignment_id"])
    assert client.get("/api/assignments", headers=kid).json()[0]["completed"]

    detail = client.get(f"/api/tutor/students/{kid_id}", headers=tutor_h).json()
    assert detail["stats"]["total_attempts"] == 2 and detail["level"] == 1
    assert client.post(f"/api/tutor/students/{kid_id}/unlock-next", headers=tutor_h).json()["level"] == 2
    assert client.get("/api/path", headers=kid).json()["units"][1]["status"] == "current"

    # o aprendiz não vê dados do tutor
    assert client.get("/api/tutor", headers=kid).status_code == 403


def test_progress(client):
    h = register(client, "eva@x.pt")
    lesson = client.get("/api/path", headers=h).json()["units"][0]["lessons"][0]
    items = client.get(f"/api/lessons/{lesson['lesson_id']}", headers=h).json()["items"]
    attempt(client, h, items[0]["contentitem_id"], "ɐ")   # /a/ falha
    attempt(client, h, items[0]["contentitem_id"], "ɔ")   # /a/ falha
    attempt(client, h, items[1]["contentitem_id"], "ɛ")   # certo
    p = client.get("/api/progress", headers=h).json()
    assert p["total_attempts"] == 3 and p["average"] == round((0 + 0 + 100) / 3)
    assert p["weak_sounds"][0]["sound"] == "a" and p["weak_sounds"][0]["accuracy"] == 0
    assert p["days"][-1]["accuracy"] == p["average"] and len(p["days"]) == 7
    assert p["streak"] == 1


def test_admin(client):
    h = register(client, "naoadmin@x.pt")
    assert client.get("/api/admin/lessons", headers=h).status_code == 403
    tok = client.post("/api/auth/login", json={"email": "admin@makemespeak.pt", "password": "admin123"}).json()["token"]
    a = {"Authorization": f"Bearer {tok}"}
    lessons = client.get("/api/admin/lessons", headers=a).json()
    target = next(l for l in lessons if l["unit_level"] == 3 and not l["is_test"])
    new = client.post("/api/admin/content", headers=a, json={
        "text": "escola", "expected_ipa": "/ɨʃˈkɔlɐ/", "content_type": "WORD", "lesson_id": target["lesson_id"], "difficulty": 2,
    }).json()
    assert new["learning_level"] == 3 and new["sounds"] == ["ɨ", "ʃ", "k", "ɔ", "l", "ɐ"]
    upd = client.put(f"/api/admin/content/{new['contentitem_id']}", headers=a, json={
        "text": "Escola", "expected_ipa": "/ɨʃˈkɔlɐ/", "content_type": "WORD", "lesson_id": target["lesson_id"], "difficulty": 3,
    }).json()
    assert upd["text"] == "Escola" and upd["difficulty"] == 3
    assert client.delete(f"/api/admin/content/{new['contentitem_id']}", headers=a).json()["ok"]


def test_admin_sentence_limit(client):
    """FR-23: frases com mais de 12 palavras são recusadas."""
    tok = client.post("/api/auth/login", json={"email": "admin@makemespeak.pt", "password": "admin123"}).json()["token"]
    a = {"Authorization": f"Bearer {tok}"}
    lesson = next(l for l in client.get("/api/admin/lessons", headers=a).json() if l["unit_level"] == 4)
    body = {"expected_ipa": "/a/", "content_type": "SENTENCE", "lesson_id": lesson["lesson_id"], "difficulty": 3}
    twelve = "um dois três quatro cinco seis sete oito nove dez onze doze."
    ok = client.post("/api/admin/content", headers=a, json={**body, "text": twelve})
    assert ok.status_code == 200
    r = client.post("/api/admin/content", headers=a, json={**body, "text": twelve + " treze"})
    assert r.status_code == 422 and "13 palavras" in r.json()["detail"]
    r = client.put(f"/api/admin/content/{ok.json()['contentitem_id']}", headers=a, json={**body, "text": twelve + " treze"})
    assert r.status_code == 422
    # uma palavra comprida não é frase: o limite só se aplica a frases
    assert client.post("/api/admin/content", headers=a, json={**body, "content_type": "WORD", "text": twelve + " treze"}).status_code == 200


def test_recording_limit():
    """FR-03: 2 s para símbolo ou letra; 1 s por letra (mín. 2, máx. 10) para palavras e frases."""
    from app.models import ContentType as T
    from app.services.rules import max_recording_seconds as limit

    assert limit("cha", T.IPA_SYMBOL) == 2 and limit("R", T.LETTER) == 2
    assert limit("pá", T.WORD) == 2 and limit("carro", T.WORD) == 5
    assert limit("Bom dia", T.SENTENCE) == 6  # o espaço não conta
    assert limit("O rato roeu a rolha", T.SENTENCE) == 10


def test_recording_too_long(client):
    h = register(client, "lia@x.pt")
    lesson = client.get("/api/path", headers=h).json()["units"][0]["lessons"][0]
    item = client.get(f"/api/lessons/{lesson['lesson_id']}", headers=h).json()["items"][0]
    assert item["max_seconds"] == 2
    r = attempt(client, h, item["contentitem_id"], "a", voice_seconds=3.0)  # 3,6 s > 2 s + folga
    assert r.status_code == 422 and r.json()["code"] == "TOO_LONG"


def test_several_tutors(client):
    """FR-25: um aprendiz pode estar associado a mais de um tutor."""
    codes = []
    for email, name in (("prof2@x.pt", "Professora"), ("terapeuta@x.pt", "Terapeuta")):
        th = register(client, email, name)
        codes.append((th, client.patch("/api/me", headers=th, json={"active_mode": "TUTOR"}).json()["tutor_code"]))
    kid = register(client, "rui@x.pt", "Rui")
    for _, code in codes:
        assert client.post("/api/me/tutors", headers=kid, json={"tutor_code": code, "display_name": "Rui"}).status_code == 200
    mine = client.get("/api/me/tutors", headers=kid).json()
    assert [t["tutor_name"] for t in mine] == ["Professora", "Terapeuta"]

    # cada tutor aprova o seu pedido e vê o aluno
    for th, _ in codes:
        req = client.get("/api/tutor", headers=th).json()["pending"][0]
        client.post(f"/api/tutor/requests/{req['association_id']}/approve", headers=th)
        assert client.get("/api/tutor", headers=th).json()["students"][0]["name"] == "Rui"

    # sair de um tutor não mexe no outro
    assert client.delete(f"/api/me/tutors/{mine[0]['association_id']}", headers=kid).json()["ok"]
    assert [t["tutor_name"] for t in client.get("/api/me/tutors", headers=kid).json()] == ["Terapeuta"]
    assert client.get("/api/tutor", headers=codes[0][0]).json()["students"] == []
    # não se pode apagar a associação de outra pessoa
    other = register(client, "intruso@x.pt")
    assert client.delete(f"/api/me/tutors/{mine[1]['association_id']}", headers=other).status_code == 404


def test_streak(client):
    """A chama da página inicial: dias seguidos com pelo menos um exercício."""
    from datetime import datetime, timedelta, timezone

    from app.database import SessionLocal
    from app.models import Attempt, User

    h = register(client, "chama@x.pt")
    assert client.get("/api/progress", headers=h).json()["streak"] == 0

    path = client.get("/api/path", headers=h).json()
    lesson = client.get(f"/api/lessons/{path['units'][0]['lessons'][0]['lesson_id']}", headers=h).json()
    item_id = lesson["items"][0]["contentitem_id"]
    assert attempt(client, h, item_id, "a").status_code == 200
    prog = client.get("/api/progress", headers=h).json()
    assert prog["streak"] == 1  # treinou hoje
    assert prog["today_attempts"] == 1 and prog["days"][-1]["attempts"] == 1
    assert prog["today_completed"] == 1 and prog["days"][-1]["completed"] == 1
    attempt(client, h, item_id, "a")      # o mesmo exercício outra vez não conta a dobrar
    attempt(client, h, item_id, "ɔ")      # errado não conta
    prog = client.get("/api/progress", headers=h).json()
    assert prog["today_attempts"] == 3 and prog["today_completed"] == 1

    def set_days(days_ago: list[int]) -> int:
        """Põe as tentativas do aluno nos dias indicados (0 = hoje) e devolve a chama."""
        with SessionLocal() as db:
            uid = db.query(User).filter_by(email="chama@x.pt").one().user_id
            db.query(Attempt).filter_by(learner_id=uid).delete()
            now = datetime.now(timezone.utc)
            for d in days_ago:
                db.add(Attempt(learner_id=uid, contentitem_id=item_id, score=80, recognised_ipa="a",
                               attempted_at=now - timedelta(days=d)))
            db.commit()
        return client.get("/api/progress", headers=h).json()["streak"]

    assert set_days([0, 1, 2]) == 3        # hoje, ontem e anteontem
    assert set_days([1, 2]) == 2           # hoje ainda não treinou: a chama não se apaga logo
    assert set_days([0, 2, 3]) == 1        # falhou ontem: recomeça
    assert set_days([2, 3]) == 0           # passou um dia inteiro sem treinar
    assert set_days([0, 0, 1]) == 2        # vários exercícios no mesmo dia contam como 1 dia


def test_lesson_resume(client):
    """Sair a meio de uma lição: os exercícios certos ficam guardados e a lição retoma onde ficou."""
    h = register(client, "retoma@x.pt")
    first = client.get("/api/path", headers=h).json()["units"][0]["lessons"][0]
    assert first["items_done"] == 0
    lesson = client.get(f"/api/lessons/{first['lesson_id']}", headers=h).json()
    assert lesson["completed"] is False and not any(i["done"] for i in lesson["items"])
    a, b = lesson["items"][0], lesson["items"][1]
    attempt(client, h, a["contentitem_id"], a["expected_ipa"].strip("/").replace("ˈ", ""))  # certo
    attempt(client, h, b["contentitem_id"], "xyz")                                           # errado
    lesson = client.get(f"/api/lessons/{first['lesson_id']}", headers=h).json()
    assert [i["done"] for i in lesson["items"][:2]] == [True, False]
    assert client.get("/api/path", headers=h).json()["units"][0]["lessons"][0]["items_done"] == 1


def test_admin_practice(client):
    """O admin pratica qualquer exercício (mesmo de unidades bloqueadas) e nada fica guardado."""
    tok = client.post("/api/auth/login", json={"email": "admin@makemespeak.pt", "password": "admin123"}).json()["token"]
    admin = {"Authorization": f"Bearer {tok}"}
    items = client.get("/api/content", headers=admin).json()
    last = items[-1]  # uma frase da unidade 4
    FakeEngine.next_ipa = " ".join(last["sounds"])
    r = client.post("/api/admin/practice", headers=admin, data={"contentitem_id": str(last["contentitem_id"])},
                    files={"audio": ("a.wav", make_wav(), "audio/wav")})
    assert r.status_code == 200 and r.json()["score"] == 100 and r.json()["attempt_id"] is None
    # um aprendiz não pode usar a prática livre
    h = register(client, "pratica@x.pt")
    r = client.post("/api/admin/practice", headers=h, data={"contentitem_id": str(last["contentitem_id"])},
                    files={"audio": ("a.wav", make_wav(), "audio/wav")})
    assert r.status_code == 403


def test_sound_practice(client):
    """Alfabeto fonético: o aprendiz pratica qualquer som (mesmo de lições bloqueadas) e nada fica guardado."""
    h = register(client, "alfabeto@x.pt")
    sounds = client.get("/api/practice/sounds", headers=h).json()
    assert {"a", "ɛ", "ɐ̃", "j", "w", "p", "ʃ", "ʎ", "ɾ", "ʁ"} <= set(sounds) and len(sounds) == 35
    assert sounds["a"]["text"] == "á" and sounds["ʃ"]["text"] == "cha"  # consoantes com "a"
    cha = sounds["ʃ"]  # Unidade 2, ainda bloqueada
    FakeEngine.next_ipa = "ʃ a"
    r = client.post("/api/practice", headers=h, data={"contentitem_id": str(cha["contentitem_id"])},
                    files={"audio": ("a.wav", make_wav(), "audio/wav")})
    assert r.status_code == 200 and r.json()["score"] == 100 and r.json()["attempt_id"] is None
    assert client.get("/api/progress", headers=h).json()["streak"] == 0  # não contou como treino
    # só os exercícios dos sons: uma palavra da Unidade 3 não serve
    word = client.get("/api/content", headers={"Authorization": "Bearer " + client.post(
        "/api/auth/login", json={"email": "admin@makemespeak.pt", "password": "admin123"}).json()["token"]}).json()[-1]
    r = client.post("/api/practice", headers=h, data={"contentitem_id": str(word["contentitem_id"])},
                    files={"audio": ("a.wav", make_wav(), "audio/wav")})
    assert r.status_code == 404
