import uuid
from datetime import datetime

from sqlalchemy import String, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    username: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str | None] = mapped_column(String(100), nullable=True)
    role: Mapped[str] = mapped_column(String(20), default="user", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    last_active_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    token_version: Mapped[int] = mapped_column(default=0, nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    consistency_ref_img: Mapped[str | None] = mapped_column(String(500), nullable=True)
    dashscope_api_key: Mapped[str | None] = mapped_column(String(255), nullable=True)

    projects: Mapped[list["Project"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    assets: Mapped[list["Asset"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    covers: Mapped[list["Cover"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    asset_categories: Mapped[list["AssetCategory"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    logs: Mapped[list["UserLog"]] = relationship(back_populates="user", cascade="all, delete-orphan")
