from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy import update
from typing import List
import uuid
import shutil
import os
from pathlib import Path

from app.api.v1.auth import get_current_user, get_db
from app.models.promo_video import PromoVideo
from app.models.user import User
from app.schemas.promo_video import PromoVideoResponse
from app.services.storage_service import StorageService
from app.services.log_service import LogService

router = APIRouter(prefix="/promo-videos", tags=["promo-videos"])

@router.post("/upload", response_model=PromoVideoResponse)
async def upload_promo_video(
    title: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Permission denied")
    
    # Save to temp file
    file_ext = os.path.splitext(file.filename)[1]
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    temp_path = Path(f"/tmp/{unique_filename}")
    
    try:
        with temp_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # Upload to MinIO
        # Using "promo-videos" as a folder prefix in the bucket
        object_name = f"promo-videos/{unique_filename}"
        with temp_path.open("rb") as f:
            file_data = f.read()
        url = StorageService.upload_file(file_data, object_name)
    finally:
        if temp_path.exists():
            temp_path.unlink()
            
    # Create DB record
    promo_video = PromoVideo(
        title=title,
        filename=file.filename,
        url=url,
        is_active=False
    )
    db.add(promo_video)
    db.commit()
    db.refresh(promo_video)
    
    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="create",
        action_content="上传宣传视频",
        ip_address="",
        status="success",
        details={"video_id": str(promo_video.id), "title": title, "filename": file.filename}
    )
    
    return promo_video

@router.get("", response_model=List[PromoVideoResponse])
def list_promo_videos(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Permission denied")
    videos = db.query(PromoVideo).order_by(PromoVideo.created_at.desc()).all()
    
    # Fix URLs for browser access via Nginx proxy
    # Replace absolute URLs (localhost:9000/9002) with relative /oss/ path
    for v in videos:
        if not v.url:
            continue
            
        # If already relative, skip
        if v.url.startswith("/oss/"):
            continue
            
        # Try to extract path after bucket name or port
        # Expected formats: 
        # http://localhost:9002/assets/...
        # http://minio:9000/assets/...
        
        # Simple replacement for known prefixes
        if "localhost:9002/" in v.url:
            v.url = v.url.replace("http://localhost:9002", "/oss")
        elif "localhost:9000/" in v.url:
            v.url = v.url.replace("http://localhost:9000", "/oss")
        elif "minio:9000/" in v.url:
             v.url = v.url.replace("http://minio:9000", "/oss")
             
    return videos

@router.delete("/{video_id}", status_code=204)
def delete_promo_video(
    video_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Permission denied")
    
    video = db.get(PromoVideo, video_id)
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    
    # 记录视频信息用于日志
    video_info = {"video_id": str(video.id), "title": video.title, "filename": video.filename}
    
    # Optional: Delete from MinIO (not implemented in StorageService wrapper, but good practice)
    
    db.delete(video)
    db.commit()
    
    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="delete",
        action_content="删除宣传视频",
        ip_address="",
        status="success",
        details=video_info
    )

@router.post("/{video_id}/enable", response_model=PromoVideoResponse)
def enable_promo_video(
    video_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Permission denied")
    
    video = db.get(PromoVideo, video_id)
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    
    # Disable all others
    db.execute(update(PromoVideo).values(is_active=False))
    
    # Enable this one
    video.is_active = True
    db.add(video) # Re-add to session just in case, though get() attaches it
    db.commit()
    db.refresh(video)
    
    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="update",
        action_content="启用宣传视频",
        ip_address="",
        status="success",
        details={"video_id": str(video.id), "title": video.title}
    )
    
    return video

@router.get("/active", response_model=PromoVideoResponse)
def get_active_promo_video(
    db: Session = Depends(get_db),
):
    # Public endpoint
    video = db.query(PromoVideo).filter(PromoVideo.is_active == True).first()
    if not video:
        raise HTTPException(status_code=404, detail="No active promo video")
    
    # Fix URL for browser access via Nginx proxy
    if video.url:
        if not video.url.startswith("/oss/"):
             if "localhost:9002/" in video.url:
                 video.url = video.url.replace("http://localhost:9002", "/oss")
             elif "localhost:9000/" in video.url:
                 video.url = video.url.replace("http://localhost:9000", "/oss")
             elif "minio:9000/" in video.url:
                 video.url = video.url.replace("http://minio:9000", "/oss")
        
    return video
