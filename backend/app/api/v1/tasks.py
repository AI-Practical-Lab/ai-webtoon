from uuid import UUID
from datetime import datetime
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.api.v1.auth import get_db, get_current_user
from app.models.project import Project
from app.models.user import User
from app.models.project_log import ProjectLog
from app.schemas.task import TaskStatus
from app.schemas.admin_task import AdminTaskListResponse, AdminTaskItem, AdminTaskDetail, ProjectLogItem
from app.core.websocket import manager

router = APIRouter(prefix="/tasks", tags=["tasks"])

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: Optional[str] = Query(None)):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)

@router.get("/admin/list", response_model=AdminTaskListResponse)
def list_admin_tasks(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: List[str] = Query(None),
    username: str = Query(None),
    start_date: datetime = Query(None),
    end_date: datetime = Query(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
) -> AdminTaskListResponse:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Permission denied")
        
    query = db.query(Project).join(User)
    
    if status:
        query = query.filter(Project.status.in_(status))
    if username:
        query = query.filter(User.username.ilike(f"%{username}%"))
    if start_date:
        query = query.filter(Project.created_at >= start_date)
    if end_date:
        query = query.filter(Project.created_at <= end_date)
        
    total = query.count()
    projects = query.order_by(Project.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    
    items = []
    for p in projects:
        duration_str = "-"
        if p.completed_at:
            delta = p.completed_at - p.created_at
            total_seconds = int(delta.total_seconds())
            h = total_seconds // 3600
            m = (total_seconds % 3600) // 60
            s = total_seconds % 60
            duration_str = f"{h:02}:{m:02}:{s:02}"
        
        items.append(AdminTaskItem(
            project_id=p.id,
            project_name=p.title,
            username=p.user.username,
            status=p.status,
            duration=duration_str,
            params=p.params,
            created_at=p.created_at
        ))
        
    return AdminTaskListResponse(items=items, total=total, page=page, page_size=page_size)

@router.get("/admin/{project_id}", response_model=AdminTaskDetail)
def get_admin_task_detail(
    project_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
) -> AdminTaskDetail:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Permission denied")
        
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
        
    logs = db.query(ProjectLog).filter(ProjectLog.project_id == project.id).order_by(ProjectLog.created_at.desc()).all()
    
    duration_str = "-"
    if project.completed_at:
        delta = project.completed_at - project.created_at
        total_seconds = int(delta.total_seconds())
        h = total_seconds // 3600
        m = (total_seconds % 3600) // 60
        s = total_seconds % 60
        duration_str = f"{h:02}:{m:02}:{s:02}"

    return AdminTaskDetail(
        project_id=project.id,
        project_name=project.title,
        username=project.user.username,
        status=project.status,
        created_at=project.created_at,
        completed_at=project.completed_at,
        duration=duration_str,
        params=project.params,
        error_code=project.error_code,
        error_message=project.error_message,
        logs=[ProjectLogItem.model_validate(log) for log in logs]
    )

@router.get("/{task_id}", response_model=TaskStatus)
def get_task(task_id: UUID) -> TaskStatus:
    return TaskStatus(id=task_id, status="success", progress=100, result=None, error=None)
