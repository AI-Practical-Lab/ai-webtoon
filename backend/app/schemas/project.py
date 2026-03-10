from uuid import UUID
from datetime import datetime

from pydantic import BaseModel


class ProjectCreate(BaseModel):
    title: str
    aspect_ratio: str = "16:9"
    type: str = "video" # script, video
    asset_category_id: UUID | None = None
    category_name: str | None = None
    description: str | None = None


class ProjectUpdate(BaseModel):
    title: str | None = None
    aspect_ratio: str | None = None
    asset_category_id: UUID | None = None
    status: str | None = None
    video_url: str | None = None
    description: str | None = None


class ProjectRead(BaseModel):
    id: UUID
    title: str
    aspect_ratio: str
    type: str
    status: str
    video_url: str | None = None
    asset_category_id: UUID | None = None
    category_name: str | None = None
    description: str | None = None
    params: dict | None = None
    created_at: datetime

    class Config:
        from_attributes = True


class ProjectListResponse(BaseModel):
    items: list[ProjectRead]
    total: int
    page: int
    page_size: int

