from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.v1.auth import get_current_user, get_db
from app.models.user import User
from app.schemas.user import UserSettings, UserSettingsUpdate
from app.services.log_service import LogService

router = APIRouter(prefix="/user", tags=["user"])


@router.get("/settings", response_model=UserSettings)
def get_user_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> UserSettings:
    """获取用户设置"""
    return UserSettings(
        dashscope_api_key=current_user.dashscope_api_key
    )


@router.put("/settings", response_model=UserSettings)
def update_user_settings(
    user_settings: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> UserSettings:
    """更新用户设置"""
    try:
        # 判断是设置还是清空API Key
        action_content = ""
        if user_settings.dashscope_api_key is not None:
            if user_settings.dashscope_api_key == "":
                action_content = "清空API Key"
            else:
                action_content = "设置API Key"
            current_user.dashscope_api_key = user_settings.dashscope_api_key
        
        db.commit()
        db.refresh(current_user)
        
        # 记录操作日志
        if action_content:
            LogService.create_user_log(
                db=db,
                user_id=str(current_user.id),
                username=current_user.username,
                action_type="config",
                action_content=action_content,
                ip_address="",
                status="success",
                details={"action": action_content}
            )
        
        return UserSettings(
            dashscope_api_key=current_user.dashscope_api_key
        )
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail="更新用户设置失败")
