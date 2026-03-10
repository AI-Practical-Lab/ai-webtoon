from pydantic import BaseModel, ConfigDict
from typing import Optional
from datetime import datetime
from uuid import UUID

class PromoVideoBase(BaseModel):
    title: str
    is_active: bool = False

class PromoVideoCreate(PromoVideoBase):
    pass

class PromoVideoUpdate(BaseModel):
    title: Optional[str] = None
    is_active: Optional[bool] = None

class PromoVideoResponse(PromoVideoBase):
    id: UUID
    filename: str
    url: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
