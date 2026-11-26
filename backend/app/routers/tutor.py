"""Associação aprendiz ↔ tutor e funcionalidades do tutor (atas 2 e 3, SRS FR-20)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    Assignment, AssociationStatus as St, ContentItem, ContentType, Learner, Lesson, Tutor, TutorLearnerAssociation, Unit, User,
)
from ..security import current_learner, current_tutor, current_user
from .learning import assignment_dict, item_dict, learner_stats

router = APIRouter(prefix="/api", tags=["tutor"])
ACTIVE = (St.PENDING, St.APPROVED)


# ---------------------------------------------------------------- lado do aprendiz

class TutorRequestIn(BaseModel):
    tutor_code: str = Field(min_length=8, max_length=8)
    display_name: str = Field(min_length=1, max_length=60)


def _tutor_dict(a: TutorLearnerAssociation) -> dict:
    return {"association_id": a.association_id, "status": a.status.value,
            "tutor_name": a.tutor.user.display_name, "requested_at": a.requested_at.isoformat() if a.requested_at else None}


@router.get("/me/tutors")
def my_tutors(learner: Learner = Depends(current_learner), db: Session = Depends(get_db)):
    """FR-25: um aprendiz pode ter vários tutores (professor, terapeuta da fala, pais…)."""
    rows = db.scalars(select(TutorLearnerAssociation).where(
        TutorLearnerAssociation.learner_id == learner.user_id, TutorLearnerAssociation.status.in_(ACTIVE),
    ).order_by(TutorLearnerAssociation.requested_at, TutorLearnerAssociation.association_id)).all()
    return [_tutor_dict(a) for a in rows]


@router.post("/me/tutors")
def request_tutor(body: TutorRequestIn, learner: Learner = Depends(current_learner), db: Session = Depends(get_db)):
    tutor = db.scalar(select(Tutor).where(Tutor.tutor_code == body.tutor_code.upper()))
    if tutor is None:
        raise HTTPException(404, "Não existe nenhum tutor com este código")
    if tutor.user_id == learner.user_id:
        raise HTTPException(400, "Não te podes associar a ti próprio")
    a = db.scalar(select(TutorLearnerAssociation).where(
        TutorLearnerAssociation.learner_id == learner.user_id, TutorLearnerAssociation.tutor_id == tutor.user_id))
    if a and a.status == St.BLOCKED:
        raise HTTPException(403, "Este tutor não aceita pedidos teus")
    if a and a.status in ACTIVE:
        raise HTTPException(409, "Já estás associado a este tutor ou tens um pedido pendente")
    if a is None:
        a = TutorLearnerAssociation(learner_id=learner.user_id, tutor_id=tutor.user_id)
        db.add(a)
    a.status, a.learner_display_name, a.is_notification_read = St.PENDING, body.display_name.strip(), False
    db.commit()
    return _tutor_dict(a)


@router.delete("/me/tutors/{association_id}")
def leave_tutor(association_id: int, learner: Learner = Depends(current_learner), db: Session = Depends(get_db)):
    """Cancela um pedido pendente ou sai de um tutor."""
    a = db.get(TutorLearnerAssociation, association_id)
    if a is None or a.learner_id != learner.user_id or a.status not in ACTIVE:
        raise HTTPException(404, "Associação não encontrada")
    a.status = St.REMOVED
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- lado do tutor

def _student(db: Session, tutor: Tutor, learner_id: int) -> TutorLearnerAssociation:
    a = db.scalar(select(TutorLearnerAssociation).where(
        TutorLearnerAssociation.tutor_id == tutor.user_id, TutorLearnerAssociation.learner_id == learner_id,
        TutorLearnerAssociation.status == St.APPROVED))
    if a is None:
        raise HTTPException(404, "Este aluno não está associado a ti")
    return a


@router.get("/tutor")
def tutor_dashboard(tutor: Tutor = Depends(current_tutor), db: Session = Depends(get_db)):
    rows = db.scalars(select(TutorLearnerAssociation).where(
        TutorLearnerAssociation.tutor_id == tutor.user_id, TutorLearnerAssociation.status.in_(ACTIVE))).all()
    students = []
    for a in rows:
        if a.status != St.APPROVED:
            continue
        stats = learner_stats(db, a.learner)
        students.append({"learner_id": a.learner_id, "name": a.learner_display_name,
                         "level": a.learner.current_learning_level, "average": stats["average"],
                         "attempts": stats["total_attempts"]})
    for a in rows:  # o tutor viu os pedidos novos
        a.is_notification_read = True
    db.commit()
    return {
        "tutor_code": tutor.tutor_code,
        "pending": [{"association_id": a.association_id, "name": a.learner_display_name,
                     "requested_at": a.requested_at.isoformat() if a.requested_at else None}
                    for a in rows if a.status == St.PENDING],
        "students": students,
    }


def _set_status(association_id: int, status: St, tutor: Tutor, db: Session):
    a = db.get(TutorLearnerAssociation, association_id)
    if a is None or a.tutor_id != tutor.user_id:
        raise HTTPException(404, "Pedido não encontrado")
    a.status = status
    db.commit()
    return {"ok": True}


@router.post("/tutor/requests/{association_id}/approve")
def approve(association_id: int, tutor: Tutor = Depends(current_tutor), db: Session = Depends(get_db)):
    return _set_status(association_id, St.APPROVED, tutor, db)


@router.post("/tutor/requests/{association_id}/block")
def block(association_id: int, tutor: Tutor = Depends(current_tutor), db: Session = Depends(get_db)):
    return _set_status(association_id, St.BLOCKED, tutor, db)


@router.get("/tutor/students/{learner_id}")
def student_detail(learner_id: int, tutor: Tutor = Depends(current_tutor), db: Session = Depends(get_db)):
    a = _student(db, tutor, learner_id)
    unit = db.scalar(select(Unit).where(Unit.learning_level == a.learner.current_learning_level))
    assignments = db.scalars(select(Assignment).where(
        Assignment.learner_id == learner_id, Assignment.tutor_id == tutor.user_id).order_by(Assignment.created_at.desc())).all()
    return {"learner_id": learner_id, "name": a.learner_display_name, "association_id": a.association_id,
            "level": a.learner.current_learning_level, "unit_title": unit.title if unit else None,
            "stats": learner_stats(db, a.learner), "assignments": [assignment_dict(x) for x in assignments]}


@router.post("/tutor/students/{learner_id}/remove")
def remove_student(learner_id: int, tutor: Tutor = Depends(current_tutor), db: Session = Depends(get_db)):
    a = _student(db, tutor, learner_id)
    a.status = St.REMOVED
    db.commit()
    return {"ok": True}


@router.post("/tutor/students/{learner_id}/unlock-next")
def unlock_next(learner_id: int, tutor: Tutor = Depends(current_tutor), db: Session = Depends(get_db)):
    """Ata 2: o tutor pode deixar o aluno avançar sem ter tudo a 100%."""
    a = _student(db, tutor, learner_id)
    if a.learner.current_learning_level >= 4:
        raise HTTPException(400, "O aluno já tem todas as unidades desbloqueadas")
    a.learner.current_learning_level += 1
    db.commit()
    return {"level": a.learner.current_learning_level}


class AssignIn(BaseModel):
    contentitem_ids: list[int] = Field(min_length=1, max_length=50)


@router.post("/tutor/students/{learner_id}/assignments")
def assign(learner_id: int, body: AssignIn, tutor: Tutor = Depends(current_tutor), db: Session = Depends(get_db)):
    _student(db, tutor, learner_id)
    for cid in body.contentitem_ids:
        if db.get(ContentItem, cid) is None:
            raise HTTPException(404, f"Exercício {cid} não existe")
        db.add(Assignment(tutor_id=tutor.user_id, learner_id=learner_id, contentitem_id=cid))
    db.commit()
    return {"ok": True}


@router.delete("/tutor/assignments/{assignment_id}")
def unassign(assignment_id: int, tutor: Tutor = Depends(current_tutor), db: Session = Depends(get_db)):
    a = db.get(Assignment, assignment_id)
    if a is None or a.tutor_id != tutor.user_id:
        raise HTTPException(404, "Exercício não encontrado")
    db.delete(a)
    db.commit()
    return {"ok": True}


@router.get("/tutor/assignments")
def tutor_assignments(tutor: Tutor = Depends(current_tutor), db: Session = Depends(get_db)):
    rows = db.scalars(select(Assignment).where(Assignment.tutor_id == tutor.user_id).order_by(Assignment.created_at.desc())).all()
    names = {a.learner_id: a.learner_display_name for a in db.scalars(select(TutorLearnerAssociation).where(
        TutorLearnerAssociation.tutor_id == tutor.user_id))}
    return [{**assignment_dict(a), "learner_id": a.learner_id, "learner_name": names.get(a.learner_id, "")} for a in rows]


# ---------------------------------------------------------------- catálogo (para escolher exercícios)

@router.get("/content")
def list_content(q: str = "", type: ContentType | None = None,
                 user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.tutor is None and not user.is_admin:
        raise HTTPException(403, "Só para tutores e administradores")
    stmt = select(ContentItem).join(Lesson, isouter=True).order_by(ContentItem.learning_level, Lesson.position, ContentItem.position)
    if q:
        stmt = stmt.where(ContentItem.item_text.ilike(f"%{q}%"))
    if type:
        stmt = stmt.where(ContentItem.content_type == type)
    out = []
    for i in db.scalars(stmt):
        d = item_dict(i)
        d["lesson_title"] = i.lesson.title if i.lesson else None
        out.append(d)
    return out
