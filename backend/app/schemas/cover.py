from pydantic import BaseModel, Field
from typing import Optional
from uuid import UUID
from datetime import datetime

class CoverBase(BaseModel):
    title: Optional[str] = Field(None, max_length=100)
    description: str = Field(..., max_length=500)
    resolution: str

class CoverCreate(CoverBase):
    pass

class CoverUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    resolution: Optional[str] = None

class CoverRead(CoverBase):
    id: UUID
    user_id: UUID
    image_url: Optional[str]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class CoverGenerateRequest(BaseModel):
    description: str
    resolution: str
    title: Optional[str] = None

class CoverOptimizeRequest(BaseModel):
    description: str
