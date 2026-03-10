import uuid
from datetime import datetime
from sqlalchemy import ForeignKey, String, Text, Integer, DateTime, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Script(Base):
    __tablename__ = "scripts"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    project_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("projects.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=True)
    structure_json: Mapped[dict] = mapped_column(JSONB, nullable=True)
    outline: Mapped[str] = mapped_column(Text, nullable=True)
    genre: Mapped[str] = mapped_column(String(100), nullable=True)
    chapter_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    main_character: Mapped[dict] = mapped_column(JSONB, nullable=True)
    villains: Mapped[list[dict]] = mapped_column(JSONB, nullable=True, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), onupdate=func.now(), server_default=func.now())
    
    project = relationship("Project", back_populates="scripts")
    chapters = relationship("Chapter", back_populates="script", cascade="all, delete-orphan", order_by="Chapter.order")
