"""
Modelo de dados do MakeMeSpeak.

Segue o modelo conceptual do grupo (MakeMeSpeak_CD.cdm, PowerDesigner):
os nomes das tabelas e colunas são os códigos desse modelo.

Ajustes ao .cdm, todos marcados com "AJUSTE" mais abaixo:
  1. user.role -> deixa de ter LEARNER/TUTOR (reunião 4: aprendiz e tutor
     são modos da app). Fica is_admin + active_mode.
  2. user.theme (reunião 4: tema escuro por omissão).
  3. tutor_learner_association.requested_at: existe no .cdm como data item,
     mas não estava ligado à entidade.
  4. Restrição: um aprendiz só tem uma associação com cada tutor.
  5. user.display_name (o ecrã de registo pede um nome de apresentação).
  6. Percurso (atas 1, 2 e 3): tabelas novas unit e lesson; contentitem passa
     a pertencer a uma lição (lesson_id, position, target_symbol).
     learning_level = n.º da unidade (1 IPA, 2 sons difíceis, 3 palavras, 4 frases).
  7. Tabelas novas learner_lesson_progress (lições feitas) e assignment
     (exercícios atribuídos pelo tutor — atas 2 e 3).

Learner e Tutor continuam a ser 1:1 dependentes de User ("IS" / "IS A"),
como no .cdm. Isto já permite que a mesma conta tenha os dois perfis.
"""
import enum
from datetime import datetime

from sqlalchemy import (
    CheckConstraint, DateTime, Enum, ForeignKey, Integer, String, Text, UniqueConstraint, func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


# ---------------------------------------------------------------- domínios

class Mode(str, enum.Enum):          # AJUSTE 1
    LEARNER = "LEARNER"
    TUTOR = "TUTOR"


class Theme(str, enum.Enum):         # AJUSTE 2
    DARK = "DARK"
    LIGHT = "LIGHT"


class AssociationStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REMOVED = "REMOVED"
    BLOCKED = "BLOCKED"


class ContentType(str, enum.Enum):
    IPA_SYMBOL = "IPA_SYMBOL"
    LETTER = "LETTER"
    WORD = "WORD"
    SENTENCE = "SENTENCE"


# ---------------------------------------------------------------- utilizadores

class User(Base):
    __tablename__ = "user"

    user_id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    display_name: Mapped[str] = mapped_column(String(60), default="")  # AJUSTE 5
    # AJUSTE 1: no .cdm era role ∈ {LEARNER, TUTOR, ADMIN}
    is_admin: Mapped[bool] = mapped_column(default=False)
    active_mode: Mapped[Mode] = mapped_column(Enum(Mode, name="mode"), default=Mode.LEARNER)
    # AJUSTE 2
    theme: Mapped[Theme] = mapped_column(Enum(Theme, name="theme"), default=Theme.DARK)

    learner: Mapped["Learner | None"] = relationship(back_populates="user")
    tutor: Mapped["Tutor | None"] = relationship(back_populates="user")


class Learner(Base):
    """IS (1,1) User. Criado no registo."""

    __tablename__ = "learner"
    __table_args__ = (CheckConstraint("current_learning_level BETWEEN 1 AND 4"),)

    user_id: Mapped[int] = mapped_column(ForeignKey("user.user_id", ondelete="CASCADE"), primary_key=True)
    current_learning_level: Mapped[int] = mapped_column(Integer, default=1)

    user: Mapped[User] = relationship(back_populates="learner")
    associations: Mapped[list["TutorLearnerAssociation"]] = relationship(back_populates="learner")
    attempts: Mapped[list["Attempt"]] = relationship(back_populates="learner")


class Tutor(Base):
    """IS A (1,1) User. Criado da primeira vez que o utilizador muda para o modo tutor."""

    __tablename__ = "tutor"

    user_id: Mapped[int] = mapped_column(ForeignKey("user.user_id", ondelete="CASCADE"), primary_key=True)
    tutor_code: Mapped[str] = mapped_column(String(8), unique=True, index=True)

    user: Mapped[User] = relationship(back_populates="tutor")
    associations: Mapped[list["TutorLearnerAssociation"]] = relationship(back_populates="tutor")


class TutorLearnerAssociation(Base):
    """Learner Requests (0,n) / Tutor Receives (0,n)."""

    __tablename__ = "tutor_learner_association"
    __table_args__ = (UniqueConstraint("learner_id", "tutor_id"),)  # AJUSTE 4

    association_id: Mapped[int] = mapped_column(primary_key=True)
    learner_id: Mapped[int] = mapped_column(ForeignKey("learner.user_id", ondelete="CASCADE"))
    tutor_id: Mapped[int] = mapped_column(ForeignKey("tutor.user_id", ondelete="CASCADE"))
    learner_display_name: Mapped[str] = mapped_column(Text)
    status: Mapped[AssociationStatus] = mapped_column(
        Enum(AssociationStatus, name="association_status"), default=AssociationStatus.PENDING
    )
    is_notification_read: Mapped[bool] = mapped_column(default=False)
    # AJUSTE 3
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Regra (validada na API): learner_id != tutor_id — ninguém se associa a si próprio.

    learner: Mapped[Learner] = relationship(back_populates="associations")
    tutor: Mapped[Tutor] = relationship(back_populates="associations")


# ---------------------------------------------------------------- conteúdo

class ContentItem(Base):
    __tablename__ = "contentitem"
    __table_args__ = (CheckConstraint("learning_level BETWEEN 1 AND 4"),)

    contentitem_id: Mapped[int] = mapped_column(primary_key=True)
    # AJUSTE 6: posição no percurso
    lesson_id: Mapped[int | None] = mapped_column(ForeignKey("lesson.lesson_id", ondelete="CASCADE"), index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    target_symbol: Mapped[str | None] = mapped_column(String(16))  # som em foco (lições de IPA e sons difíceis)
    item_text: Mapped[str] = mapped_column(Text)
    expected_ipa: Mapped[str] = mapped_column(String(256))
    content_type: Mapped[ContentType] = mapped_column(Enum(ContentType, name="content_type"))
    learning_level: Mapped[int] = mapped_column(Integer)
    difficulty_level: Mapped[int] = mapped_column(Integer)
    # "tts" = a app gera o áudio de referência com a voz do dispositivo (pt-PT)
    reference_audio_uri: Mapped[str] = mapped_column(String(1000), default="tts")
    language: Mapped[str] = mapped_column(Text, default="pt-PT")

    lesson: Mapped["Lesson | None"] = relationship(back_populates="items")


# ---------------------------------------------------------------- percurso (AJUSTE 6 e 7)

class Unit(Base):
    """Etapa do percurso comum: 1 Alfabeto fonético, 2 Sons difíceis, 3 Palavras, 4 Frases."""

    __tablename__ = "unit"

    unit_id: Mapped[int] = mapped_column(primary_key=True)
    learning_level: Mapped[int] = mapped_column(Integer, unique=True)
    title: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text, default="")

    lessons: Mapped[list["Lesson"]] = relationship(back_populates="unit", order_by="Lesson.position")


class Lesson(Base):
    """Lição de uma unidade. is_test = teste geral da unidade (obrigatório para passar à seguinte;
    quem passar logo à partida salta a unidade — ata 3)."""

    __tablename__ = "lesson"

    lesson_id: Mapped[int] = mapped_column(primary_key=True)
    unit_id: Mapped[int] = mapped_column(ForeignKey("unit.unit_id", ondelete="CASCADE"))
    position: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(100))
    is_test: Mapped[bool] = mapped_column(default=False)

    unit: Mapped[Unit] = relationship(back_populates="lessons")
    items: Mapped[list[ContentItem]] = relationship(back_populates="lesson", order_by="ContentItem.position")


class LearnerLessonProgress(Base):
    __tablename__ = "learner_lesson_progress"

    learner_id: Mapped[int] = mapped_column(ForeignKey("learner.user_id", ondelete="CASCADE"), primary_key=True)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lesson.lesson_id", ondelete="CASCADE"), primary_key=True)
    best_score: Mapped[int] = mapped_column(Integer, default=0)
    passed: Mapped[bool] = mapped_column(default=False)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Assignment(Base):
    """Exercício específico atribuído por um tutor a um aprendiz associado."""

    __tablename__ = "assignment"

    assignment_id: Mapped[int] = mapped_column(primary_key=True)
    tutor_id: Mapped[int] = mapped_column(ForeignKey("tutor.user_id", ondelete="CASCADE"))
    learner_id: Mapped[int] = mapped_column(ForeignKey("learner.user_id", ondelete="CASCADE"), index=True)
    contentitem_id: Mapped[int] = mapped_column(ForeignKey("contentitem.contentitem_id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    best_score: Mapped[int | None] = mapped_column(Integer)

    item: Mapped[ContentItem] = relationship()


# ---------------------------------------------------------------- tentativas

class Attempt(Base):
    """Learner Performs (0,n); ContentItem Is Practised In (0,n).
    O áudio nunca é guardado — só o IPA reconhecido."""

    __tablename__ = "attempt"

    attempt_id: Mapped[int] = mapped_column(primary_key=True)
    learner_id: Mapped[int] = mapped_column(ForeignKey("learner.user_id", ondelete="CASCADE"), index=True)
    contentitem_id: Mapped[int] = mapped_column(ForeignKey("contentitem.contentitem_id", ondelete="CASCADE"))
    recognised_ipa: Mapped[str] = mapped_column(Text)
    score: Mapped[int] = mapped_column(Integer)
    attempted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    learner: Mapped[Learner] = relationship(back_populates="attempts")
    item: Mapped[ContentItem] = relationship()
    sounds: Mapped[list["AttemptSoundDetail"]] = relationship(
        back_populates="attempt", order_by="AttemptSoundDetail.sequence_order",
        cascade="all, delete-orphan",
    )


class AttemptSoundDetail(Base):
    """Attempt Contains (1,n). Um registo por som: o esperado e o reconhecido."""

    __tablename__ = "attemptsounddetail"

    attempt_sound_id: Mapped[int] = mapped_column(primary_key=True)
    attempt_id: Mapped[int] = mapped_column(ForeignKey("attempt.attempt_id", ondelete="CASCADE"))
    sequence_order: Mapped[int] = mapped_column(Integer)
    is_match: Mapped[bool]
    # Expected Sound (1,1)
    expected_symbol_id: Mapped[int] = mapped_column(ForeignKey("ipasymbol.ipa_symbol_id"))
    # Recognised Sound (0,1) — vazio se o som não foi dito
    recognised_symbol_id: Mapped[int | None] = mapped_column(ForeignKey("ipasymbol.ipa_symbol_id"))

    attempt: Mapped[Attempt] = relationship(back_populates="sounds")
    expected_symbol: Mapped["IpaSymbol"] = relationship(foreign_keys=[expected_symbol_id])
    recognised_symbol: Mapped["IpaSymbol | None"] = relationship(foreign_keys=[recognised_symbol_id])


# ---------------------------------------------------------------- fonética

class IpaSymbol(Base):
    __tablename__ = "ipasymbol"

    ipa_symbol_id: Mapped[int] = mapped_column(primary_key=True)
    symbol_char: Mapped[str] = mapped_column(String(16), unique=True)

    property_values: Mapped[list["SymbolPropertyValue"]] = relationship(back_populates="symbol")


class ArticulatoryProperty(Base):
    __tablename__ = "articulatoryproperty"
    __table_args__ = (CheckConstraint("min_scale < max_scale"),)

    property_id: Mapped[int] = mapped_column(primary_key=True)
    property_name: Mapped[str] = mapped_column(Text)
    min_scale: Mapped[int] = mapped_column(Integer, default=0)
    max_scale: Mapped[int] = mapped_column(Integer, default=10)
    hint_decrease_template: Mapped[str] = mapped_column(Text)
    hint_increase_template: Mapped[str] = mapped_column(Text)


class SymbolPropertyValue(Base):
    """IpaSymbol Has Value For (0,n) / ArticulatoryProperty Defines (0,n)."""

    __tablename__ = "symbolpropertyvalue"
    __table_args__ = (CheckConstraint("property_value BETWEEN 0 AND 10"),)

    ipa_symbol_id: Mapped[int] = mapped_column(ForeignKey("ipasymbol.ipa_symbol_id", ondelete="CASCADE"), primary_key=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("articulatoryproperty.property_id", ondelete="CASCADE"), primary_key=True)
    property_value: Mapped[int] = mapped_column(Integer)

    symbol: Mapped[IpaSymbol] = relationship(back_populates="property_values")
    property: Mapped[ArticulatoryProperty] = relationship()
