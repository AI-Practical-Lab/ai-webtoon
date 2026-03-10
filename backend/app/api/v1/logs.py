from datetime import datetime
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import LogResponse, LoginDurationResponse
from app.services.log_service import LogService
from app.api.v1.auth import get_current_user

router = APIRouter()

@router.get("/logs", response_model=List[LogResponse])
async def get_user_logs(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    user_id: Optional[str] = None,
    action_type: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """获取用户操作日志"""
    # 只有管理员可以查看所有日志
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="无权限访问此接口")
    
    logs = LogService.get_user_logs(
        db=db,
        skip=skip,
        limit=limit,
        user_id=user_id,
        action_type=action_type,
        start_time=start_time,
        end_time=end_time
    )
    
    return [
        LogResponse(
            id=str(log.id),
            user_id=str(log.user_id),
            username=log.username,
            action_type=log.action_type,
            action_content=log.action_content,
            ip_address=log.ip_address,
            status=log.status,
            details=log.details,
            created_at=log.created_at
        )
        for log in logs
    ]

@router.get("/logs/login-duration", response_model=LoginDurationResponse)
async def get_login_duration(
    user_id: str = Query(..., description="用户ID"),
    days: int = Query(7, ge=1, le=30, description="统计天数"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """获取用户登录时长统计"""
    # 只有管理员可以查看所有用户的登录时长
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="无权限访问此接口")
    
    duration = LogService.get_user_login_duration(
        db=db,
        user_id=user_id,
        days=days
    )
    
    return LoginDurationResponse(
        user_id=user_id,
        duration=duration
    )
