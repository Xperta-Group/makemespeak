"""Conteúdo inicial: percurso, símbolos IPA e conta de administrador.
Corre automaticamente no arranque da API e só insere o que ainda não existe."""
import logging

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import settings
from .models import ContentItem, ContentType, IpaSymbol, Lesson, Unit, User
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


def seed(db: Session) -> None:
    if db.scalar(select(func.count(Unit.unit_id))) == 0:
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
        log.info("Percurso inicial criado (%d unidades)", len(COURSE))

    if settings.admin_email and db.scalar(select(User).where(User.email == settings.admin_email)) is None:
        db.add(User(email=settings.admin_email, password_hash=hash_password(settings.admin_password),
                    display_name="Administrador", is_admin=True))
        log.info("Conta de administrador criada: %s", settings.admin_email)
    db.commit()
