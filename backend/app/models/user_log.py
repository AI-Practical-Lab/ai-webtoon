import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, String, Text, DateTime, func, Index
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

class UserLog(Base):
    __tablename__ = "user_logs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    username: Mapped[str] = mapped_column(String(50), nullable=False)
    action_type: Mapped[str] = mapped_column(String(50), nullable=False)  # login, logout, create, update, delete, config, etc.
    action_content: Mapped[str] = mapped_column(Text, nullable=False)
    ip_address: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="success")  # success, failed
    details: Mapped[dict | None] = mapped_column(JSONB, nullable=True)  # Additional structured data
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped["User"] = relationship(back_populates="logs")

    # 添加索引以优化查询性能
    __table_args__ = (
        Index('idx_user_logs_created_at', 'created_at'),
        Index('idx_user_logs_user_id', 'user_id'),
        Index('idx_user_logs_action_type', 'action_type'),
    )
