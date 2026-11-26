"""Regras do percurso (atas 2 e 3):
- as unidades desbloqueiam por ordem; learner.current_learning_level = unidade mais alta desbloqueada;
- uma lição (ou teste) só fica feita com nota ≥ PASS_MARK (80%); a seguinte desbloqueia quando a anterior
  ficou feita;
- o teste geral está sempre disponível numa unidade desbloqueada: passar (≥ 80%) conclui a unidade
  e desbloqueia a seguinte, mesmo sem fazer as lições (saltar a unidade — ata 3);
- o tutor também pode desbloquear a unidade seguinte (ata 2).
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Attempt, ContentItem, Learner, LearnerLessonProgress, Lesson, Unit
from .course import PASS_MARK


def progress_map(db: Session, learner: Learner) -> dict[int, LearnerLessonProgress]:
    rows = db.scalars(select(LearnerLessonProgress).where(LearnerLessonProgress.learner_id == learner.user_id))
    return {r.lesson_id: r for r in rows}


def lesson_passed(p: LearnerLessonProgress | None) -> bool:
    """Feita = melhor nota ≥ PASS_MARK (vale para lições e testes, também para registos antigos)."""
    return p is not None and p.best_score >= PASS_MARK


def unit_status(unit: Unit, learner: Learner, progress: dict[int, LearnerLessonProgress]) -> str:
    if unit.learning_level > learner.current_learning_level:
        return "locked"
    test = next((l for l in unit.lessons if l.is_test), None)
    if unit.learning_level < learner.current_learning_level or (
        test and lesson_passed(progress.get(test.lesson_id))
    ):
        return "done"
    return "current"


def passed_items(db: Session, learner: Learner) -> set[int]:
    """Exercícios em que o aprendiz já acertou a pronúncia (nota ≥ PASS_MARK) pelo menos uma vez."""
    return set(db.scalars(
        select(Attempt.contentitem_id).where(Attempt.learner_id == learner.user_id, Attempt.score >= PASS_MARK).distinct()
    ))


def build_path(db: Session, learner: Learner) -> dict:
    progress = progress_map(db, learner)
    passed = passed_items(db, learner)
    units = db.scalars(select(Unit).order_by(Unit.learning_level)).all()
    out, next_lesson = [], None
    for unit in units:
        u_status = unit_status(unit, learner, progress)
        lessons, previous_done = [], True
        for lesson in unit.lessons:
            p = progress.get(lesson.lesson_id)
            if u_status == "locked":
                status = "locked"
            elif lesson_passed(p):
                status = "done"
            elif lesson.is_test:
                status = "available"
            elif previous_done or u_status == "done":
                status = "available"
            else:
                status = "locked"
            if not lesson.is_test:
                previous_done = lesson_passed(p)
            if next_lesson is None and status == "available":
                next_lesson = lesson.lesson_id
            # Pré-visualização: os sons em foco (unidades 1–2) ou as primeiras palavras
            targets = list(dict.fromkeys(i.target_symbol for i in lesson.items if i.target_symbol))
            preview = targets[:5] if targets and not lesson.is_test else [i.item_text for i in lesson.items[:3]]
            lessons.append({
                "lesson_id": lesson.lesson_id,
                "preview": preview,
                "preview_is_ipa": bool(targets) and not lesson.is_test,
                "title": lesson.title,
                "is_test": lesson.is_test,
                "status": status,
                "best_score": p.best_score if p else None,
                "item_count": len(lesson.items),
                # exercícios já certos (para mostrar "2/5" e retomar a lição onde ficou)
                "items_done": sum(1 for i in lesson.items if i.contentitem_id in passed),
            })
        out.append({
            "unit_id": unit.unit_id,
            "level": unit.learning_level,
            "title": unit.title,
            "description": unit.description,
            "status": u_status,
            "lessons": lessons,
        })
    return {"units": out, "next_lesson_id": next_lesson}


def lesson_unlocked(db: Session, learner: Learner, lesson: Lesson) -> bool:
    path = build_path(db, learner)
    for unit in path["units"]:
        for l in unit["lessons"]:
            if l["lesson_id"] == lesson.lesson_id:
                return l["status"] != "locked"
    return False


def item_unlocked(db: Session, learner: Learner, item: ContentItem) -> bool:
    return item.lesson is not None and lesson_unlocked(db, learner, item.lesson)
