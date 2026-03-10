import uuid

from sqlalchemy import Float, ForeignKey, Integer, String, Text, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Scene(Base):
    __tablename__ = "scenes"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    sequence_order: Mapped[int] = mapped_column(Integer, nullable=False)
    narration_text: Mapped[str] = mapped_column(Text, nullable=False)
    subtitle_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    visual_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    visual_negative_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_seed: Mapped[int | None] = mapped_column(Integer, nullable=True)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    first_frame_image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    last_frame_image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    image_status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    video_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    video_status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    audio_voice_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    audio_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    audio_duration: Mapped[float | None] = mapped_column(Float, nullable=True)
    camera_movement: Mapped[str] = mapped_column(String(50), nullable=False, default="zoom_in")
    visual_effect: Mapped[str | None] = mapped_column(String(100), nullable=True)
    shot_duration: Mapped[float | None] = mapped_column(Float, nullable=True)
    frame_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    first_frame_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    first_frame_shot_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    last_frame_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_frame_shot_type: Mapped[str | None] = mapped_column(String(50), nullable=True)

    project: Mapped["Project"] = relationship(back_populates="scenes")
