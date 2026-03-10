import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, String, Text, DateTime, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

class ProjectLog(Base):
    __tablename__ = "project_logs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    
    stage: Mapped[str] = mapped_column(String(20), nullable=False)  # script, material, video, render
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")  # pending, running, success, failed
    content: Mapped[dict | None] = mapped_column(JSONB, nullable=True)  # Structured log data
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    project: Mapped["Project"] = relationship(back_populates="logs")
