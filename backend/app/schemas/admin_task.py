from uuid import UUID
from datetime import datetime
from pydantic import BaseModel
from typing import List, Dict, Any, Optional

class AdminTaskItem(BaseModel):
    project_id: UUID
    project_name: str
    username: str
    status: str
    duration: Optional[str] = None
    params: Optional[Dict[str, Any]] = None
    created_at: datetime

class AdminTaskListResponse(BaseModel):
    items: List[AdminTaskItem]
    total: int
    page: int
    page_size: int

class ProjectLogItem(BaseModel):
    id: UUID
    stage: str
    status: str
    content: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

class AdminTaskDetail(BaseModel):
    project_id: UUID
    project_name: str
    username: str
    status: str
    created_at: datetime
    completed_at: Optional[datetime] = None
    duration: Optional[str] = None
    params: Optional[Dict[str, Any]] = None
    error_code: Optional[str] = None
    error_message: Optional[str] = None
    logs: List[ProjectLogItem]

    class Config:
        from_attributes = True
