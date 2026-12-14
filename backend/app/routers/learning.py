"""Percurso, lições, tentativas, progresso e exercícios atribuídos (aprendiz)."""
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    Assignment, Attempt, AttemptSoundDetail, ContentItem, IpaSymbol, Learner, LearnerLessonProgress, Lesson, Unit,
)
from ..security import current_learner
from ..services import assessment
from ..services.course import PASS_MARK
from ..services.phonetics import tokenize
from ..services.progress import build_path, item_unlocked, lesson_unlocked, passed_items
from ..services.rules import RECORDING_TOLERANCE_SECONDS, max_recording_seconds

router = APIRouter(prefix="/api", tags=["aprendizagem"])

MAX_UPLOAD = 15 * 1024 * 1024  # ~8 min de áudio a 16 kHz; só para evitar abusos


def item_dict(item: ContentItem) -> dict:
    return {
        "contentitem_id": item.contentitem_id,
        "text": item.item_text,
        "expected_ipa": item.expected_ipa,
        "sounds": tokenize(item.expected_ipa),
        "target_symbol": item.target_symbol,
        "content_type": item.content_type.value,
        "difficulty": item.difficulty_level,
        "learning_level": item.learning_level,
        "lesson_id": item.lesson_id,
        "max_seconds": max_recording_seconds(item.item_text, item.content_type),  # FR-03
    }


@router.get("/path")
def get_path(learner: Learner = Depends(current_learner), db: Session = Depends(get_db)):
    return build_path(db, learner)


@router.get("/lessons/{lesson_id}")
def get_lesson(lesson_id: int, learner: Learner = Depends(current_learner), db: Session = Depends(get_db)):
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(404, "Lição não encontrada")
    if not lesson_unlocked(db, learner, lesson):
        raise HTTPException(403, "Esta lição ainda está bloqueada")
    done = passed_items(db, learner)
    return {
        "lesson_id": lesson.lesson_id,
        "title": lesson.title,
        "is_test": lesson.is_test,
        "unit": {"level": lesson.unit.learning_level, "title": lesson.unit.title},
        "pass_mark": PASS_MARK,
        # já concluída alguma vez? (se não, a app retoma no primeiro exercício por acertar)
        "completed": db.get(LearnerLessonProgress, (learner.user_id, lesson.lesson_id)) is not None,
        "items": [{**item_dict(i), "done": i.contentitem_id in done} for i in lesson.items],
    }


async def assess_upload(item: ContentItem, audio: UploadFile) -> assessment.Assessment:
    """Lê a gravação, verifica-a e avalia-a. O áudio só vive em memória durante o pedido (SRS)."""
    data = await audio.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Gravação demasiado grande")
    samples = assessment.read_wav(data)
    del data
    try:
        # FR-03: a app para a gravação no limite; aqui só se recusa o que passar dele (com folga)
        limit = max_recording_seconds(item.item_text, item.content_type)
        seconds = len(samples) / assessment.SAMPLE_RATE
        if seconds > limit + RECORDING_TOLERANCE_SECONDS:
            raise assessment.AssessmentError("TOO_LONG", f"gravação com {seconds:.1f} s (máx. {limit} s)")
        assessment.check_audio(samples)
        # o motor demora (modelo local ou pedido ao Azure): corre fora do ciclo de eventos
        engine = await run_in_threadpool(assessment.get_engine)
        return await run_in_threadpool(engine.assess, samples, item.item_text, item.expected_ipa)
    finally:
        samples = None  # descartar o áudio (SRS: nunca guardar)


def assessment_error(exc: assessment.AssessmentError) -> JSONResponse:
    status = 503 if exc.code == "ENGINE_UNAVAILABLE" else 422
    return JSONResponse({"code": exc.code, "detail": str(exc)}, status_code=status)


def attempt_response(attempt_id: int | None, item: ContentItem, result: assessment.Assessment) -> dict:
    return {
        "attempt_id": attempt_id,
        "score": result.score,  # nota medida (nos sons aproximados, a guardada é pelo menos PASS_MARK)
        "approximate": result.approximate,
        "expected_ipa": item.expected_ipa,
        "recognised_ipa": result.recognised,
        "sounds": [
            {"expected": s.expected, "recognised": s.recognised, "match": s.match, "accuracy": s.accuracy,
             "uncertain": s.uncertain}
            for s in result.sounds
        ],
    }


# ---------------------------------------------------------------- prática livre no alfabeto fonético

# Unidades 1 (vogais) e 2 (consoantes): um exercício por som do alfabeto
SOUND_UNITS = (1, 2)


def sound_practice_items(db: Session) -> dict[str, ContentItem]:
    """O exercício de cada som (o primeiro das lições das Unidades 1 e 2, sem os testes)."""
    rows = db.scalars(
        select(ContentItem).join(Lesson).join(Unit)
        .where(Unit.learning_level.in_(SOUND_UNITS), Lesson.is_test.is_(False), ContentItem.target_symbol.is_not(None))
        .order_by(Unit.learning_level, Lesson.position, ContentItem.position)
    )
    items: dict[str, ContentItem] = {}
    for item in rows:
        items.setdefault(item.target_symbol, item)
    return items


@router.get("/practice/sounds")
def practice_sounds(_: Learner = Depends(current_learner), db: Session = Depends(get_db)):
    """Exercício para praticar cada som no alfabeto fonético, por símbolo IPA."""
    return {symbol: item_dict(item) for symbol, item in sound_practice_items(db).items()}


@router.post("/practice")
async def practice_sound(
    contentitem_id: int = Form(...),
    audio: UploadFile = File(...),
    _: Learner = Depends(current_learner),
    db: Session = Depends(get_db),
):
    """Prática livre de um som do alfabeto: qualquer som, mesmo de lições bloqueadas.
    É só treino: não fica guardada, não desbloqueia lições nem entra no Progresso."""
    item = db.get(ContentItem, contentitem_id)
    if item is None or item not in sound_practice_items(db).values():
        raise HTTPException(404, "Este som não está disponível para prática livre")
    try:
        result = await assess_upload(item, audio)
    except assessment.AssessmentError as exc:
        return assessment_error(exc)
    return attempt_response(None, item, result)


@router.post("/attempts")
async def create_attempt(
    contentitem_id: int = Form(...),
    assignment_id: int | None = Form(None),
    audio: UploadFile = File(...),
    learner: Learner = Depends(current_learner),
    db: Session = Depends(get_db),
):
    item = db.get(ContentItem, contentitem_id)
    if item is None:
        raise HTTPException(404, "Exercício não encontrado")
    assignment = None
    if assignment_id is not None:
        assignment = db.get(Assignment, assignment_id)
        if assignment is None or assignment.learner_id != learner.user_id or assignment.contentitem_id != item.contentitem_id:
            raise HTTPException(403, "Este exercício não te foi atribuído")
    elif not item_unlocked(db, learner, item):
        raise HTTPException(403, "Este exercício ainda está bloqueado")

    try:
        result = await assess_upload(item, audio)
    except assessment.AssessmentError as exc:
        return assessment_error(exc)

    sounds, score, recognised = result.sounds, result.score, result.recognised
    # Som que nenhum motor avalia com fiabilidade: mostra-se a nota medida, mas a tentativa
    # conta como passada para o aprendiz não ficar preso a uma nota aleatória.
    counted = max(score, PASS_MARK) if result.approximate else score

    symbols = {s.symbol_char: s.ipa_symbol_id for s in db.scalars(select(IpaSymbol))}

    def symbol_id(ch: str | None) -> int | None:
        if ch is None:
            return None
        if ch not in symbols:
            s = IpaSymbol(symbol_char=ch[:16])
            db.add(s)
            db.flush()
            symbols[ch] = s.ipa_symbol_id
        return symbols[ch]

    attempt = Attempt(learner_id=learner.user_id, contentitem_id=item.contentitem_id,
                      recognised_ipa=recognised, score=counted)
    for pos, s in enumerate(sounds, start=1):
        attempt.sounds.append(AttemptSoundDetail(
            sequence_order=pos, is_match=s.match,
            expected_symbol_id=symbol_id(s.expected), recognised_symbol_id=symbol_id(s.recognised),
        ))
    db.add(attempt)
    if assignment is not None:
        assignment.best_score = max(assignment.best_score or 0, counted)
        if assignment.completed_at is None and counted >= PASS_MARK:
            assignment.completed_at = datetime.now(timezone.utc)
    db.commit()

    return attempt_response(attempt.attempt_id, item, result)


@router.post("/lessons/{lesson_id}/complete")
def complete_lesson(lesson_id: int, learner: Learner = Depends(current_learner), db: Session = Depends(get_db)):
    """Fecha uma lição: a nota é a média da última tentativa de cada exercício."""
    lesson = db.get(Lesson, lesson_id)
    if lesson is None or not lesson_unlocked(db, learner, lesson):
        raise HTTPException(404, "Lição não encontrada")
    scores = []
    for item in lesson.items:
        last = db.scalar(
            select(Attempt.score).where(Attempt.learner_id == learner.user_id, Attempt.contentitem_id == item.contentitem_id)
            .order_by(Attempt.attempted_at.desc(), Attempt.attempt_id.desc()).limit(1)
        )
        if last is None:
            raise HTTPException(400, f"Falta fazer: {item.item_text}")
        scores.append(last)
    score = round(sum(scores) / len(scores))
    passed = score >= PASS_MARK  # 80% em todas as lições e testes

    p = db.get(LearnerLessonProgress, (learner.user_id, lesson.lesson_id))
    if p is None:
        p = LearnerLessonProgress(learner_id=learner.user_id, lesson_id=lesson.lesson_id, best_score=score, passed=passed)
        db.add(p)
    else:
        p.best_score = max(p.best_score, score)
        p.passed = p.passed or passed
        p.completed_at = datetime.now(timezone.utc)

    unit_completed = False
    if lesson.is_test and passed:
        unit_completed = True
        learner.current_learning_level = min(4, max(learner.current_learning_level, lesson.unit.learning_level + 1))
    db.commit()
    path = build_path(db, learner)
    return {"score": score, "passed": passed, "is_test": lesson.is_test, "pass_mark": PASS_MARK,
            "unit_completed": unit_completed, "next_lesson_id": path["next_lesson_id"]}


@router.get("/progress")
def get_progress(learner: Learner = Depends(current_learner), db: Session = Depends(get_db)):
    return learner_stats(db, learner)


def learner_stats(db: Session, learner: Learner) -> dict:
    attempts = db.scalars(
        select(Attempt).where(Attempt.learner_id == learner.user_id).order_by(Attempt.attempted_at.desc())
    ).all()

    # Precisão média por dia, nos últimos 7 dias (FR-11)
    today = datetime.now(timezone.utc).date()
    by_day: dict = defaultdict(list)
    passed_by_day: dict = defaultdict(set)  # exercícios diferentes acertados (nota ≥ PASS_MARK) em cada dia
    for a in attempts:
        d = a.attempted_at.date() if a.attempted_at else today
        if (today - d).days < 7:
            by_day[d].append(a.score)
            if a.score >= PASS_MARK:
                passed_by_day[d].add(a.contentitem_id)
    days = []
    for back in range(6, -1, -1):
        d = today - timedelta(days=back)
        vals = by_day.get(d)
        days.append({"date": d.isoformat(), "accuracy": round(sum(vals) / len(vals)) if vals else None,
                     "attempts": len(vals) if vals else 0, "completed": len(passed_by_day.get(d, ()))})
    recent7 = [s for v in by_day.values() for s in v]

    # Dias seguidos a treinar (conta até hoje, ou até ontem se hoje ainda não treinou)
    trained = {a.attempted_at.date() for a in attempts if a.attempted_at}
    day = today if today in trained else today - timedelta(days=1)
    streak = 0
    while day in trained:
        streak += 1
        day -= timedelta(days=1)

    # Sons que mais falham (FR-12)
    per_sound: dict[str, list[bool]] = defaultdict(list)
    symbols = {s.ipa_symbol_id: s.symbol_char for s in db.scalars(select(IpaSymbol))}
    for a in attempts:
        for s in a.sounds:
            per_sound[symbols.get(s.expected_symbol_id, "?")].append(s.is_match)
    weak = sorted(
        ({"sound": k, "accuracy": round(100 * sum(v) / len(v)), "count": len(v)} for k, v in per_sound.items() if len(v) >= 2),
        key=lambda x: (x["accuracy"], -x["count"]),
    )
    weak = [w for w in weak if w["accuracy"] < 100][:5]

    # Precisão por exercício (FR-11)
    per_item: dict[int, list[Attempt]] = defaultdict(list)
    for a in attempts:
        per_item[a.contentitem_id].append(a)
    items = [{
        "contentitem_id": cid,
        "text": lst[0].item.item_text,
        "attempts": len(lst),
        "last_score": lst[0].score,
        "best_score": max(x.score for x in lst),
    } for cid, lst in list(per_item.items())[:10]]

    return {
        "total_attempts": len(attempts),
        "streak": streak,
        "today_attempts": len(by_day.get(today, [])),
        "today_completed": len(passed_by_day.get(today, ())),  # objetivo do dia: exercícios acertados hoje
        "average": round(sum(a.score for a in attempts) / len(attempts)) if attempts else None,
        "accuracy_7d": round(sum(recent7) / len(recent7)) if recent7 else None,
        "days": days,
        "weak_sounds": weak,
        "items": items,
        "recent": [{
            "text": a.item.item_text, "score": a.score, "date": a.attempted_at.isoformat() if a.attempted_at else None,
        } for a in attempts[:8]],
        "current_level": learner.current_learning_level,
    }


@router.get("/assignments")
def my_assignments(learner: Learner = Depends(current_learner), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Assignment).where(Assignment.learner_id == learner.user_id).order_by(Assignment.created_at.desc())
    ).all()
    return [assignment_dict(a) for a in rows]


def assignment_dict(a: Assignment) -> dict:
    return {
        "assignment_id": a.assignment_id,
        "item": item_dict(a.item),
        "created_at": a.created_at.isoformat() if a.created_at else None,
        # feito só com nota ≥ PASS_MARK (best_score cobre também registos antigos)
        "completed": (a.best_score or 0) >= PASS_MARK,
        "best_score": a.best_score,
    }
