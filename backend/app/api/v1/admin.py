from uuid import UUID
import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.api.v1.auth import get_current_user, get_db, get_password_hash
from app.models.user import User
from app.models.project import Project
from app.models.scene import Scene
from app.models.script import Script
from app.models.character import Character
from app.models.cover import Cover
from app.schemas.user import UserRead, UserAdminRead, UserPasswordUpdate
from app.core.config import settings
from app.services.storage_service import StorageService


router = APIRouter(prefix="/admin", tags=["admin"])
logger = logging.getLogger(__name__)


def ensure_admin(user: User) -> None:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="无权限访问后台管理功能")


@router.get("/users", response_model=list[UserAdminRead])
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[UserAdminRead]:
    ensure_admin(current_user)
    users = db.query(User).order_by(User.created_at.desc()).all()
    
    # Calculate project count for each user
    for user in users:
        # Optimization: Could use a join query instead of N+1, but acceptable for small admin usage
        user.project_count = db.query(Project).filter(Project.user_id == user.id).count()
        
    return users


@router.post("/users/{user_id}/force-logout")
def force_logout(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    ensure_admin(current_user)
    
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
        
    if user.role == "admin":
        raise HTTPException(status_code=400, detail="不能强制下线管理员")
        
    # Increment token version to invalidate existing tokens
    user.token_version += 1
    db.add(user)
    db.commit()
    
    return {"detail": "用户已强制下线"}


@router.post("/users/{user_id}/password")
def update_user_password(
    user_id: UUID,
    password_data: UserPasswordUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    ensure_admin(current_user)
    
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
        
    if user.role == "admin" and user.id != current_user.id:
        # Allow admin to change their own password, but maybe check logic?
        # The prompt implies "admin managing users", so usually modifying other admins is sensitive.
        # Let's allow it for now as "Super Admin" isn't distinguished, but maybe with caution.
        # However, for safety, let's block modifying other admins unless we are sure.
        # But actually, if I lost my admin password, another admin should be able to reset it.
        # Let's just allow it for now.
        pass

    user.password_hash = get_password_hash(password_data.password)
    # Invalidate tokens
    user.token_version += 1
    
    db.add(user)
    db.commit()
    
    return {"detail": "密码修改成功"}


@router.delete("/users/{user_id}")
def delete_user(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    ensure_admin(current_user)

    if str(current_user.id) == str(user_id):
        raise HTTPException(status_code=400, detail="不能删除当前登录管理员账号")

    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    if user.role == "admin":
        raise HTTPException(status_code=400, detail="不能删除管理员账号")

    # 统计并删除该用户关联的所有数据，放在一个事务中执行
    projects = db.query(Project).filter(Project.user_id == user.id).all()
    project_ids = [p.id for p in projects]

    scene_count = 0
    character_count = 0
    script_count = 0

    if project_ids:
        # 1. 先删除所有项目关联的 MinIO 文件
        scenes = db.query(Scene).filter(Scene.project_id.in_(project_ids)).all()
        for scene in scenes:
            # 删除分镜图片
            if scene.image_url:
                StorageService.delete_file(scene.image_url)
            # 删除首帧图片
            if scene.first_frame_image_url:
                StorageService.delete_file(scene.first_frame_image_url)
            # 删除尾帧图片
            if scene.last_frame_image_url:
                StorageService.delete_file(scene.last_frame_image_url)
            # 删除视频
            if scene.video_url:
                StorageService.delete_file(scene.video_url)
        
        # 删除项目的完整视频文件
        for project in projects:
            if project.video_url:
                StorageService.delete_file(project.video_url)
        
        # 2. 删除用户的封面图片
        covers = db.query(Cover).filter(Cover.user_id == user.id).all()
        for cover in covers:
            if cover.image_url:
                StorageService.delete_file(cover.image_url)
        
        scene_count = db.query(Scene).filter(Scene.project_id.in_(project_ids)).count()
        character_count = db.query(Character).filter(Character.project_id.in_(project_ids)).count()
        script_count = db.query(Script).filter(Script.project_id.in_(project_ids)).count()

    project_count = len(project_ids)

    logger.info(
        "即将删除用户及其关联数据",
        extra={
            "user_id": str(user.id),
            "project_count": project_count,
            "scene_count": scene_count,
            "character_count": character_count,
            "script_count": script_count,
        },
    )

    # 先删除依赖最深的记录，再删除项目和用户，避免外键约束问题
    if project_ids:
        db.query(Scene).filter(Scene.project_id.in_(project_ids)).delete(synchronize_session=False)
        db.query(Character).filter(Character.project_id.in_(project_ids)).delete(synchronize_session=False)
        # 只删除关联到项目的剧本，不删除剧本库中的独立剧本
        db.query(Script).filter(Script.project_id.in_(project_ids)).delete(synchronize_session=False)
        db.query(Project).filter(Project.id.in_(project_ids)).delete(synchronize_session=False)

    db.delete(user)
    db.commit()

    logger.info(
        "用户及其关联数据删除完成",
        extra={
            "user_id": str(user.id),
            "project_deleted": project_count,
            "scene_deleted": scene_count,
            "character_deleted": character_count,
            "script_deleted": script_count,
        },
    )

    return {"detail": "删除成功"}


class ModelSettings(BaseModel):
    dashscope_script_model: str
    dashscope_drama_model: str
    dashscope_image_model: str
    dashscope_video_model: str
    dashscope_image_edit_model: str
    dashscope_api_key: str


@router.get("/model-settings", response_model=ModelSettings)
def get_model_settings(
    current_user: User = Depends(get_current_user),
) -> ModelSettings:
    ensure_admin(current_user)
    return ModelSettings(
        dashscope_script_model=settings.dashscope_script_model,
        dashscope_drama_model=settings.dashscope_drama_model,
        dashscope_image_model=settings.dashscope_image_model,
        dashscope_video_model=settings.dashscope_video_model,
        dashscope_image_edit_model=settings.dashscope_image_edit_model,
        dashscope_api_key=current_user.dashscope_api_key or ""
    )


@router.post("/model-settings")
def update_model_settings(
    model_settings: ModelSettings,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    ensure_admin(current_user)
    
    # Update settings in memory
    settings.dashscope_script_model = model_settings.dashscope_script_model
    settings.dashscope_drama_model = model_settings.dashscope_drama_model
    settings.dashscope_image_model = model_settings.dashscope_image_model
    settings.dashscope_video_model = model_settings.dashscope_video_model
    settings.dashscope_image_edit_model = model_settings.dashscope_image_edit_model
    
    # Update admin's API key
    current_user.dashscope_api_key = model_settings.dashscope_api_key
    db.commit()
    db.refresh(current_user)
    
    # Log the received data
    logger.info(f"Received model settings: Video Model='{model_settings.dashscope_video_model}', Image Edit Model='{model_settings.dashscope_image_edit_model}', API Key Set: {bool(model_settings.dashscope_api_key)}")
    
    # Persist settings to .env file
    from pathlib import Path
    # admin.py path: /backend/app/api/v1/admin.py
    # Need to go up 5 levels to get to project root: v1 -> api -> app -> backend -> creationPlatform -> project root
    env_path = Path(__file__).parent.parent.parent.parent.parent / ".env"
    logger.info(f"Updating .env file at: {env_path}, exists: {env_path.exists()}")
    
    if env_path.exists():
        try:
            # Read existing .env file
            with open(env_path, 'r', encoding='utf-8') as f:
                lines = f.readlines()
            logger.info(f"Read {len(lines)} lines from .env")
            
            # Update or add lines
            updated_lines = []
            settings_to_update = {
                "DASHSCOPE_SCRIPT_MODEL": model_settings.dashscope_script_model,
                "DASHSCOPE_DRAMA_MODEL": model_settings.dashscope_drama_model,
                "DASHSCOPE_IMAGE_MODEL": model_settings.dashscope_image_model,
                "DASHSCOPE_VIDEO_MODEL": model_settings.dashscope_video_model,
                "DASHSCOPE_IMAGE_EDIT_MODEL": model_settings.dashscope_image_edit_model
            }
            
            # Track which settings have been updated
            updated_keys = set()
            
            for line in lines:
                line = line.strip()
                if not line or line.startswith('#'):
                    updated_lines.append(line + '\n')
                    continue
                
                key, _, value = line.partition('=')
                key = key.strip()
                if key in settings_to_update:
                    updated_lines.append(f"{key}={settings_to_update[key]}\n")
                    updated_keys.add(key)
                elif key == "DASHSCOPE_API_KEY":
                    # Skip DASHSCOPE_API_KEY line
                    continue
                else:
                    updated_lines.append(line + '\n')
            
            # Add any new settings that weren't in the file
            for key, value in settings_to_update.items():
                if key not in updated_keys:
                    updated_lines.append(f"{key}={value}\n")
            
            # Write back to .env file
            with open(env_path, 'w', encoding='utf-8') as f:
                f.writelines(updated_lines)
            logger.info(f".env file updated successfully")
            
        except Exception as e:
            logger.error(f"Failed to update .env file: {e}")
            import traceback
            traceback.print_exc()
    else:
        logger.warning(f".env file not found at: {env_path}")
    
    return {"detail": "模型设置更新成功"}
