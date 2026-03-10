from uuid import UUID
from datetime import datetime
from pydantic import BaseModel


class UserCreate(BaseModel):
    username: str
    password: str


class UserExternalLogin(BaseModel):
    encrypted_username: str


class UserRead(BaseModel):
    id: UUID
    username: str
    role: str
    created_at: datetime
    last_active_at: datetime | None = None

    class Config:
        from_attributes = True


class UserAdminRead(UserRead):
    project_count: int = 0


class UserPasswordUpdate(BaseModel):
    password: str



class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class UserSettings(BaseModel):
    """用户设置"""
    dashscope_api_key: str | None = None


class UserSettingsUpdate(BaseModel):
    """用户设置更新"""
    dashscope_api_key: str | None = None
