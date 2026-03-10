from pydantic import BaseModel
from datetime import datetime
from typing import Dict, Any, Optional


class Message(BaseModel):
    code: int = 200
    message: str = "success"


class Response(BaseModel):
    code: int = 200
    message: str = "success"
    data: dict | None = None


class LogResponse(BaseModel):
    id: str
    user_id: str
    username: str
    action_type: str
    action_content: str
    ip_address: str
    status: str
    details: Optional[Dict[str, Any]] = None
    created_at: datetime


class LoginDurationResponse(BaseModel):
    user_id: str
    duration: Dict[str, float]

