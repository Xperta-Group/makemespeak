"""Conteúdo inicial: percurso, símbolos IPA e conta de administrador.
Corre automaticamente no arranque da API e só insere o que ainda não existe."""
import logging

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from .config import settings
from .models import (
    Assignment, Attempt, AttemptSoundDetail, ContentItem, ContentType, IpaSymbol, Learner, LearnerLessonProgress,
    Lesson, Unit, User,
)
from .security import hash_password
from .services.course import COURSE
from .services.phonetics import tokenize

log = logging.getLogger(__name__)


def ensure_symbols(db: Session, ipa: str) -> None:
    existing = set(db.scalars(select(IpaSymbol.symbol_char)))
    for t in tokenize(ipa):
        if t not in existing:
            db.add(IpaSymbol(symbol_char=t))
            existing.add(t)


def _course_outline() -> list[tuple[str, list[str]]]:
    return [(u["title"], [t for t, _ in u["lessons"]] + ["Teste geral"]) for u in COURSE]


def _db_outline(db: Session) -> list[tuple[str, list[str]]]:
    units = db.scalars(select(Unit).order_by(Unit.learning_level)).all()
    return [(u.title, [l.title for l in u.lessons]) for u in units]


def _remove_course(db: Session) -> None:
    """Apaga o percurso antigo (e o progresso nele), para o criar de novo com a estrutura atual.
    Os exercícios criados pelo administrador fora das lições ficam."""
    items = select(ContentItem.contentitem_id).where(ContentItem.lesson_id.is_not(None))
    attempts = select(Attempt.attempt_id).where(Attempt.contentitem_id.in_(items))
    db.execute(delete(AttemptSoundDetail).where(AttemptSoundDetail.attempt_id.in_(attempts)))
    db.execute(delete(Attempt).where(Attempt.contentitem_id.in_(items)))
    db.execute(delete(Assignment).where(Assignment.contentitem_id.in_(items)))
    db.execute(delete(LearnerLessonProgress))
    db.execute(delete(ContentItem).where(ContentItem.lesson_id.is_not(None)))
    db.execute(delete(Lesson))
    db.execute(delete(Unit))
    db.execute(update(Learner).values(current_learning_level=1))
    db.flush()


def _create_course(db: Session) -> None:
    for level, u in enumerate(COURSE, start=1):
        unit = Unit(learning_level=level, title=u["title"], description=u["description"])
        db.add(unit)
        lessons = [(t, items, False) for t, items in u["lessons"]] + [("Teste geral", u["test"], True)]
        for pos, (title, items, is_test) in enumerate(lessons, start=1):
            lesson = Lesson(position=pos, title=title, is_test=is_test, unit=unit)
            db.add(lesson)
            for i, (text, ipa, target, difficulty) in enumerate(items, start=1):
                lesson.items.append(ContentItem(
                    position=i, item_text=text, expected_ipa=ipa, target_symbol=target,
                    content_type=ContentType(u["type"]), learning_level=level,
                    difficulty_level=difficulty, reference_audio_uri="tts", language="pt-PT",
                ))
                ensure_symbols(db, ipa)
                db.flush()


def _sync_items(db: Session) -> int:
    """Mesmas unidades e lições, mas exercícios diferentes numa lição: troca só os dessa lição
    (o progresso nas outras lições fica). Devolve quantas lições foram atualizadas."""
    changed = 0
    units = db.scalars(select(Unit).order_by(Unit.learning_level)).all()
    for level, (unit, u) in enumerate(zip(units, COURSE), start=1):
        wanted_lessons = [items for _, items in u["lessons"]] + [u["test"]]
        for lesson, wanted in zip(unit.lessons, wanted_lessons):
            current = [(i.item_text, i.expected_ipa, i.target_symbol, i.difficulty_level) for i in lesson.items]
            if current == list(wanted):
                continue
            ids = [i.contentitem_id for i in lesson.items]
            attempts = select(Attempt.attempt_id).where(Attempt.contentitem_id.in_(ids))
            db.execute(delete(AttemptSoundDetail).where(AttemptSoundDetail.attempt_id.in_(attempts)))
            db.execute(delete(Attempt).where(Attempt.contentitem_id.in_(ids)))
            db.execute(delete(Assignment).where(Assignment.contentitem_id.in_(ids)))
            db.execute(delete(LearnerLessonProgress).where(LearnerLessonProgress.lesson_id == lesson.lesson_id))
            db.execute(delete(ContentItem).where(ContentItem.contentitem_id.in_(ids)))
            db.flush()
            db.expire(lesson)
            for i, (text, ipa, target, difficulty) in enumerate(wanted, start=1):
                db.add(ContentItem(
                    lesson_id=lesson.lesson_id, position=i, item_text=text, expected_ipa=ipa, target_symbol=target,
                    content_type=ContentType(u["type"]), learning_level=level,
                    difficulty_level=difficulty, reference_audio_uri="tts", language="pt-PT",
                ))
                ensure_symbols(db, ipa)
            db.flush()
            changed += 1
    return changed


def seed(db: Session) -> None:
    if db.scalar(select(func.count(Unit.unit_id))) == 0:
        _create_course(db)
        log.info("Percurso inicial criado (%d unidades)", len(COURSE))
    elif _db_outline(db) != _course_outline():
        # O percurso mudou (unidades ou lições novas): recria-o. O progresso no percurso antigo perde-se.
        log.warning("O percurso mudou: a recriar as unidades e lições (o progresso antigo no percurso é apagado)")
        _remove_course(db)
        _create_course(db)
    else:
        n = _sync_items(db)
        if n:
            log.warning("Exercícios atualizados em %d lição(ões) (o progresso nessas lições foi apagado)", n)

    if settings.admin_email and db.scalar(select(User).where(User.email == settings.admin_email)) is None:
        db.add(User(email=settings.admin_email, password_hash=hash_password(settings.admin_password),
                    display_name="Administrador", is_admin=True))
        log.info("Conta de administrador criada: %s", settings.admin_email)
    db.commit()
