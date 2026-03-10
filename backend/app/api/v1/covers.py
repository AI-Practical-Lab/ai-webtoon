from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import uuid

from app.api.v1.auth import get_db, get_current_user
from app.models.user import User
from app.models.cover import Cover
from app.schemas.cover import CoverRead, CoverGenerateRequest, CoverOptimizeRequest
from app.services.ai_service import optimize_prompt
from app.services.image_service import generate_image_via_bailian
from app.services.storage_service import StorageService
from app.services.log_service import LogService
from app.core.config import settings

router = APIRouter(prefix="/covers", tags=["covers"])

@router.get("", response_model=List[CoverRead])
def get_covers(
    skip: int = 0,
    limit: int = 100,
    search: str = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
) -> List[Cover]:
    query = db.query(Cover).filter(Cover.user_id == user.id)
    if search:
        query = query.filter(Cover.description.contains(search) | Cover.title.contains(search))
    return query.offset(skip).limit(limit).all()

@router.post("/optimize")
def optimize_cover_prompt(
    payload: CoverOptimizeRequest,
    user: User = Depends(get_current_user)
):
    optimized = optimize_prompt(payload.description)
    return {"optimized_description": optimized}

@router.post("/generate", response_model=CoverRead)
def generate_cover(
    payload: CoverGenerateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
) -> CoverRead:
    # 1. Optimize prompt implicitly or use as is? 
    # The requirement says "DeepSeek optimization" is a separate button, so here we assume payload.description is final.
    # But we might want to ensure style consistency.
    full_prompt = f"{payload.description}, {settings.default_art_style}, 杰作, 高质量"
    
    # Map resolution to pixel dimensions
    res_map = {
        "9:16": "720*1280",
        "16:9": "1280*720",
        "1:1": "1024*1024",
        "3:4": "960*1280",
        "4:3": "1280*960"
    }
    size_str = res_map.get(payload.resolution, "1024*1024")

    # 2. Generate Image
    try:
        image_url = generate_image_via_bailian(full_prompt, size=size_str, user=user)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    
    if not image_url:
        raise HTTPException(status_code=500, detail="封面生成失败")

    # 3. Save to DB
    cover = Cover(
        user_id=user.id,
        title=payload.title,
        description=payload.description,
        resolution=payload.resolution,
        image_url=image_url
    )
    db.add(cover)
    db.commit()
    db.refresh(cover)
    
    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="create",
        action_content="生成封面",
        ip_address="",
        status="success",
        details={"cover_id": str(cover.id), "title": cover.title, "resolution": cover.resolution}
    )
    
    return cover

@router.delete("/{cover_id}")
def delete_cover(
    cover_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    cover = db.query(Cover).filter(Cover.id == cover_id, Cover.user_id == user.id).first()
    if not cover:
        raise HTTPException(status_code=404, detail="封面不存在")
    
    # 记录封面信息用于日志
    cover_info = {"cover_id": str(cover.id), "title": cover.title, "resolution": cover.resolution}
    
    # 删除 MinIO 中的封面图片文件
    if cover.image_url:
        StorageService.delete_file(cover.image_url)
    
    db.delete(cover)
    db.commit()
    
    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="delete",
        action_content="删除封面",
        ip_address="",
        status="success",
        details=cover_info
    )
    
    return {"success": True}
