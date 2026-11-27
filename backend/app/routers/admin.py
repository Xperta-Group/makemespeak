"""Manutenção do catálogo (SRS FR-13, FR-14) e prática livre do administrador."""
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Attempt, ContentItem, ContentType, Lesson, Unit, User
from ..security import current_admin
from ..seed import ensure_symbols
from ..services.rules import MAX_SENTENCE_WORDS, word_count
from ..services import assessment
from .learning import assess_upload, assessment_error, attempt_response, item_dict

router = APIRouter(prefix="/api/admin", tags=["admin"])


class ItemIn(BaseModel):
    text: str = Field(min_length=1, max_length=200)
    expected_ipa: str = Field(min_length=1, max_length=256)
    content_type: ContentType
    lesson_id: int
    difficulty: int = Field(ge=1, le=3)
    target_symbol: str | None = Field(default=None, max_length=16)


@router.get("/lessons")
def lessons(_: User = Depends(current_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(Lesson).join(Unit).order_by(Unit.learning_level, Lesson.position)).all()
    return [{"lesson_id": l.lesson_id, "title": l.title, "is_test": l.is_test,
             "unit_level": l.unit.learning_level, "unit_title": l.unit.title} for l in rows]


@router.get("/content/{item_id}")
def get_item(item_id: int, _: User = Depends(current_admin), db: Session = Depends(get_db)):
    item = db.get(ContentItem, item_id)
    if item is None:
        raise HTTPException(404, "Conteúdo não encontrado")
    return item_dict(item)


def _apply(item: ContentItem, body: ItemIn, db: Session) -> None:
    lesson = db.get(Lesson, body.lesson_id)
    if lesson is None:
        raise HTTPException(400, "Lição inválida")
    if body.content_type == ContentType.SENTENCE and (n := word_count(body.text)) > MAX_SENTENCE_WORDS:
        # FR-23: não cabe nos 10 s de gravação (FR-03)
        raise HTTPException(422, f"A frase tem {n} palavras. O máximo é {MAX_SENTENCE_WORDS}, "
                                 "para se conseguir dizer devagar em 10 segundos.")
    item.item_text, item.expected_ipa = body.text.strip(), body.expected_ipa.strip()
    item.content_type, item.difficulty_level = body.content_type, body.difficulty
    item.target_symbol = body.target_symbol or None
    if item.lesson_id != lesson.lesson_id:
        item.lesson_id = lesson.lesson_id
        item.position = (db.scalar(select(func.max(ContentItem.position)).where(ContentItem.lesson_id == lesson.lesson_id)) or 0) + 1
    item.learning_level = lesson.unit.learning_level
    ensure_symbols(db, item.expected_ipa)


@router.post("/content")
def create_item(body: ItemIn, _: User = Depends(current_admin), db: Session = Depends(get_db)):
    item = ContentItem(reference_audio_uri="tts", language="pt-PT")
    _apply(item, body, db)
    db.add(item)
    db.commit()
    return item_dict(item)


@router.put("/content/{item_id}")
def update_item(item_id: int, body: ItemIn, _: User = Depends(current_admin), db: Session = Depends(get_db)):
    item = db.get(ContentItem, item_id)
    if item is None:
        raise HTTPException(404, "Conteúdo não encontrado")
    _apply(item, body, db)
    db.commit()
    return item_dict(item)


@router.delete("/content/{item_id}")
def delete_item(item_id: int, _: User = Depends(current_admin), db: Session = Depends(get_db)):
    item = db.get(ContentItem, item_id)
    if item is None:
        raise HTTPException(404, "Conteúdo não encontrado")
    if db.scalar(select(func.count(Attempt.attempt_id)).where(Attempt.contentitem_id == item_id)):
        raise HTTPException(409, "Este conteúdo já tem tentativas de aprendizes; edita-o em vez de o apagar")
    db.delete(item)
    db.commit()
    return {"ok": True}


@router.post("/practice")
async def practice(
    contentitem_id: int = Form(...),
    audio: UploadFile = File(...),
    _: User = Depends(current_admin),
    db: Session = Depends(get_db),
):
    """O administrador experimenta qualquer exercício, sem níveis nem bloqueios.
    Não está a aprender: a avaliação não fica guardada nem conta para estatísticas."""
    item = db.get(ContentItem, contentitem_id)
    if item is None:
        raise HTTPException(404, "Exercício não encontrado")
    try:
        result = await assess_upload(item, audio)
    except assessment.AssessmentError as exc:
        return assessment_error(exc)
    return attempt_response(None, item, result)
