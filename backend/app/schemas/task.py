from uuid import UUID

from pydantic import BaseModel


class TaskStatus(BaseModel):
    id: UUID
    status: str
    progress: int
    result: dict | None = None
    error: str | None = None

