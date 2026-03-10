from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, UploadFile, File, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.api.v1.auth import get_current_user, get_db
from app.models.project import Project
from app.models.scene import Scene
from app.models.project_log import ProjectLog
from app.models.script import Script
from app.models.character import Character
from app.models.asset import AssetCategory
from app.schemas.scene import SceneRead, ScenesGenerateImagesRequest, ScriptGenerateRequest, SceneUpdateRequest, SceneCreateRequest, SceneReorderRequest, ImageFusionRequest
from app.schemas.task import TaskStatus
from app.services.script_service import create_script_and_scenes, generate_script_via_bailian
from app.services.image_service import generate_image_via_bailian
from app.services.video_service import generate_video_via_bailian, generate_video_from_two_images, merge_scene_videos
from app.services.scene_analysis_service import SceneAnalysisService
from app.services.scene_generation_service import generate_scenes_images
from app.services.storage_service import StorageService
from app.services.log_service import LogService
from app.db.session import SessionLocal
from app.core.websocket import manager
from app.core.config import settings
import logging

logger = logging.getLogger(__name__)


router = APIRouter(prefix="/projects/{project_id}", tags=["scenes"])


class SceneVideoGenerateRequest(BaseModel):
    narration_text: str
    visual_prompt: str | None = None
    subtitle_text: str | None = None
    visual_effect: str | None = None
    shot_duration: float | None = None
    transition_effect: str | None = None
    camera_movement: str | None = None
    motion_desc: str | None = None


@router.post("/script/generate", response_model=TaskStatus)
async def generate_script(
    project_id: str, 
    payload: ScriptGenerateRequest, 
    db: Session = Depends(get_db), 
    user=Depends(get_current_user)
) -> TaskStatus:
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
    try:
        project.status = "processing"
        project.params = {
            "topic": payload.topic,
            "style": payload.style,
            "duration_target": payload.duration_target,
            "resolution": payload.resolution
        }
        db.add(project)
        
        # Log start
        log = ProjectLog(
            project_id=project.id, 
            stage="script_generation", 
            status="running", 
            content={"message": "Script generation started"}
        )
        db.add(log)
        db.commit()
        
        # Refresh project to ensure it's attached to session
        db.refresh(project)
        
        # Broadcast update
        await manager.broadcast({"type": "project_update", "project_id": str(project.id), "status": "processing"})

        blocks = generate_script_via_bailian(payload.topic, payload.style, payload.duration_target, payload.resolution or "1080*1920", user)
        create_script_and_scenes(db, project, blocks)
        
        project.status = "draft"
        
        # Log success
        log_success = ProjectLog(
            project_id=project.id, 
            stage="script_generation", 
            status="success", 
            content={"scene_count": len(blocks), "message": "Script generated successfully"}
        )
        db.add(log_success)
        db.add(project)
        db.commit()
        
        # Broadcast update
        await manager.broadcast({"type": "project_update", "project_id": str(project.id), "status": "draft"})
        
        return TaskStatus(id=project.id, status="success", progress=100, result=None, error=None)
    except ValueError as e:
        # API Key 未配置等客户端错误
        project.status = "failed"
        project.error_message = str(e)
        project.error_code = "API_KEY_MISSING"

        # Log failure
        log_fail = ProjectLog(
            project_id=project.id,
            stage="script_generation",
            status="failed",
            error_message=str(e),
            content={"message": "Script generation failed - API Key not configured"}
        )
        db.add(log_fail)
        db.add(project)
        db.commit()

        # Broadcast update
        await manager.broadcast({"type": "project_update", "project_id": str(project.id), "status": "failed"})

        logger.error(f"Script generation failed: {e}", exc_info=True)
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        project.status = "failed"
        project.error_message = str(e)
        project.error_code = "SCRIPT_GEN_FAILED"

        # Log failure
        log_fail = ProjectLog(
            project_id=project.id,
            stage="script_generation",
            status="failed",
            error_message=str(e),
            content={"message": "Script generation failed"}
        )
        db.add(log_fail)
        db.add(project)
        db.commit()

        # Broadcast update
        await manager.broadcast({"type": "project_update", "project_id": str(project.id), "status": "failed"})

        logger.error(f"Script generation failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"生成剧本失败: {str(e)}")


@router.get("/scenes", response_model=list[SceneRead])
def list_scenes(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> list[SceneRead]:
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
    scenes = db.query(Scene).filter(Scene.project_id == project.id).order_by(Scene.sequence_order.asc()).all()
    return scenes


@router.post("/scenes", response_model=SceneRead)
def create_scene(
    project_id: str,
    payload: SceneCreateRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> SceneRead:
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
    
    max_order = db.query(func.max(Scene.sequence_order)).filter(Scene.project_id == project.id).scalar() or 0
    
    new_scene = Scene(
        project_id=project.id,
        sequence_order=max_order + 1,
        narration_text=payload.narration_text,
        visual_prompt=payload.visual_prompt,
        subtitle_text=payload.subtitle_text,
        shot_duration=5.0,
        transition_effect="fade",
        camera_movement="zoom_in"
    )
    db.add(new_scene)
    db.commit()
    db.refresh(new_scene)

    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="create",
        action_content="创建分镜",
        ip_address="",
        status="success",
        details={"project_id": str(project.id), "scene_id": str(new_scene.id), "sequence_order": new_scene.sequence_order}
    )

    return new_scene


@router.delete("/scenes/{scene_id}")
def delete_scene(
    project_id: str,
    scene_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")

    scene = db.get(Scene, scene_id)
    if not scene or str(scene.project_id) != str(project.id):
        raise HTTPException(status_code=404, detail="分镜不存在")

    # 记录场景信息用于日志
    scene_info = {"project_id": str(project.id), "scene_id": str(scene.id), "sequence_order": scene.sequence_order}

    db.delete(scene)
    db.commit()

    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="delete",
        action_content="删除分镜",
        ip_address="",
        status="success",
        details=scene_info
    )

    return {"status": "success", "message": "分镜已删除"}


@router.post("/scenes/reorder")
def reorder_scenes(
    project_id: str,
    payload: SceneReorderRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
    
    scenes = db.query(Scene).filter(Scene.project_id == project.id).all()
    scene_map = {str(s.id): s for s in scenes}
    
    for index, scene_id in enumerate(payload.scene_ids):
        sid = str(scene_id)
        if sid in scene_map:
            scene_map[sid].sequence_order = index + 1
            db.add(scene_map[sid])
            
    db.commit()
    return {"status": "success", "message": "顺序已更新"}


@router.post("/scenes/generate-images", response_model=TaskStatus)
def generate_images(project_id: str, payload: ScenesGenerateImagesRequest, db: Session = Depends(get_db), user=Depends(get_current_user)) -> TaskStatus:
    try:
        project = db.get(Project, project_id)
        if not project or project.user_id != user.id:
            raise HTTPException(status_code=404, detail="项目不存在")

        # Save initial status
        project.status = "processing"
        db.add(project)
        db.commit()

        # Call the service function
        generate_scenes_images(
            project_id=str(project.id),
            user_id=str(user.id),
            scene_ids=[str(sid) for sid in payload.scene_ids] if payload.scene_ids else None,
            force_regenerate=payload.force_regenerate,
            use_advanced_generation=payload.use_advanced_generation,
            frame_type=payload.frame_type
        )
        
        project.status = "draft"
        db.add(project)
        db.commit()
        
        return TaskStatus(id=project.id, status="success", progress=100, result={"message": "Images generated"}, error=None)

    except Exception as e:
        logger.error(f"Image generation failed: {e}", exc_info=True)
        # Restore status
        if project:
            project.status = "failed"
            db.add(project)
            db.commit()
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/scenes/{scene_id}", response_model=SceneRead)
def update_scene(
    project_id: str,
    scene_id: str,
    payload: SceneUpdateRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> SceneRead:
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
    scene = db.get(Scene, scene_id)
    if not scene or str(scene.project_id) != str(project.id):
        raise HTTPException(status_code=404, detail="分镜不存在")
    
    if payload.narration_text is not None:
        scene.narration_text = payload.narration_text
    if payload.visual_prompt is not None:
        scene.visual_prompt = payload.visual_prompt
    if payload.subtitle_text is not None:
        scene.subtitle_text = payload.subtitle_text
    if payload.visual_effect is not None:
        scene.visual_effect = payload.visual_effect
    if payload.shot_duration is not None:
        scene.shot_duration = payload.shot_duration
    if payload.camera_movement is not None:
        scene.camera_movement = payload.camera_movement
    if payload.frame_description is not None:
        scene.frame_description = payload.frame_description
    if payload.first_frame_description is not None:
        scene.first_frame_description = payload.first_frame_description
    if payload.first_frame_shot_type is not None:
        scene.first_frame_shot_type = payload.first_frame_shot_type
    if payload.first_frame_image_url is not None:
        scene.first_frame_image_url = payload.first_frame_image_url
    if payload.last_frame_description is not None:
        scene.last_frame_description = payload.last_frame_description
    if payload.last_frame_shot_type is not None:
        scene.last_frame_shot_type = payload.last_frame_shot_type
    if payload.last_frame_image_url is not None:
        scene.last_frame_image_url = payload.last_frame_image_url
    if payload.video_url is not None:
        scene.video_url = payload.video_url
    if payload.video_status is not None:
        scene.video_status = payload.video_status

    db.add(scene)
    db.commit()
    db.refresh(scene)

    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="update",
        action_content="更新分镜",
        ip_address="",
        status="success",
        details={"project_id": str(project.id), "scene_id": str(scene.id), "sequence_order": scene.sequence_order}
    )

    return scene


@router.post("/scenes/{scene_id}/upload-frame")
async def upload_scene_frame(
    project_id: str,
    scene_id: str,
    frame_type: str = Query(..., description="帧类型: 'first' 或 'last'"),
    file: UploadFile = File(..., description="图像文件"),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> SceneRead:
    """
    上传分镜的首帧或尾帧图片
    """
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
    scene = db.get(Scene, scene_id)
    if not scene or str(scene.project_id) != str(project.id):
        raise HTTPException(status_code=404, detail="分镜不存在")
    
    if frame_type not in ['first', 'last']:
        raise HTTPException(status_code=400, detail="帧类型必须是 'first' 或 'last'")
    
    # 验证文件类型
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="只支持图像文件")
    
    try:
        # 读取文件内容
        file_data = await file.read()
        
        # 生成唯一文件名
        import uuid
        file_ext = file.filename.split(".")[-1] if file.filename else "png"
        file_name = f"scene-{scene_id}-{frame_type}-{uuid.uuid4().hex}.{file_ext}"
        
        # 上传到 MinIO
        image_url = StorageService.upload_file(
            file_data=file_data,
            file_name=file_name,
            content_type=file.content_type
        )
        
        if not image_url:
            raise HTTPException(status_code=500, detail="文件上传失败")
        
        # 更新分镜图片URL
        if frame_type == 'first':
            scene.first_frame_image_url = image_url
        else:
            scene.last_frame_image_url = image_url
        
        db.add(scene)
        db.commit()
        db.refresh(scene)
        
        return scene
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to upload scene frame: {e}")
        raise HTTPException(status_code=500, detail="上传失败")


@router.post("/scenes/{scene_id}/generate-video", response_model=TaskStatus)
def generate_scene_video(
    project_id: str,
    scene_id: str,
    payload: SceneVideoGenerateRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> TaskStatus:
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
    scene = db.get(Scene, scene_id)
    if not scene or str(scene.project_id) != str(project.id):
        raise HTTPException(status_code=404, detail="分镜不存在")
    scene.narration_text = payload.narration_text
    if payload.subtitle_text is not None:
        scene.subtitle_text = payload.subtitle_text
    elif payload.narration_text:
        scene.subtitle_text = payload.narration_text
        
    scene.visual_prompt = payload.visual_prompt
    
    if payload.visual_effect is not None:
        scene.visual_effect = payload.visual_effect
    if payload.shot_duration is not None:
        scene.shot_duration = payload.shot_duration
    if payload.transition_effect is not None:
        scene.transition_effect = payload.transition_effect
    if payload.camera_movement is not None:
        scene.camera_movement = payload.camera_movement
    if payload.motion_desc is not None:
        scene.motion_desc = payload.motion_desc
    
    db.add(scene)
    db.commit()

    # 检查图像是否存在
    if not scene.first_frame_image_url and not scene.last_frame_image_url and not scene.image_url:
        raise HTTPException(status_code=400, detail="分镜没有图片，无法生成视频")

    try:
        scene.video_status = "generating"
        db.commit()

        # 优先使用首尾帧图像生成视频
        if scene.first_frame_image_url and scene.last_frame_image_url:
            logger.info(f"Generating video from two images for scene {scene.id}")
            video_url = generate_video_from_two_images(
                first_image_url=scene.first_frame_image_url,
                last_image_url=scene.last_frame_image_url,
                frame_description=scene.frame_description,
                visual_effect=scene.visual_effect,
                shot_duration=scene.shot_duration,
                camera_movement=scene.camera_movement,
                user=user
            )
        else:
            # 回退到单图像生成
            if not scene.image_url:
                # 如果没有image_url，使用首帧或尾帧
                scene.image_url = scene.first_frame_image_url or scene.last_frame_image_url
                db.commit()
            
            logger.info(f"Generating video from single image for scene {scene.id}")
            video_url = generate_video_via_bailian(
                image_url=scene.image_url, 
                frame_description=scene.frame_description,
                visual_effect=scene.visual_effect,
                shot_duration=scene.shot_duration,
                camera_movement=scene.camera_movement,
                user=user
            )
        
        if video_url:
            scene.video_url = video_url
            scene.video_status = "done"
            db.commit()
            return TaskStatus(id=project.id, status="success", progress=100, result={"video_url": video_url}, error=None)
        else:
            scene.video_status = "failed"
            db.commit()
            raise HTTPException(status_code=500, detail="视频生成失败，请查看后台日志")
    except Exception as e:
        scene.video_status = "failed"
        db.commit()
        logger.error(f"Video generation failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"视频生成失败: {str(e)}")


@router.post("/generate-full-video", response_model=TaskStatus)
async def generate_full_video(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> TaskStatus:
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
        
    scenes = db.query(Scene).filter(Scene.project_id == project.id).order_by(Scene.sequence_order.asc()).all()
    if not scenes:
        raise HTTPException(status_code=400, detail="没有分镜")
        
    # 1. Generate missing videos
    scenes_to_process = []
    for scene in scenes:
        if not scene.video_url or scene.video_status != "done":
            if scene.image_url:
                scene.video_status = "generating"
                scenes_to_process.append(scene)
    
    if scenes_to_process:
        logger.info(f"Generating videos for {len(scenes_to_process)} scenes...")
        project.status = "processing"
        db.add(project)
        
        # Log synthesis start
        log_syn = ProjectLog(
            project_id=project.id,
            stage="video_synthesis",
            status="running",
            content={"message": f"Starting video generation for {len(scenes_to_process)} scenes"}
        )
        db.add(log_syn)
        db.commit()
        
        await manager.broadcast({"type": "project_update", "project_id": str(project.id), "status": "processing"})
        
        import concurrent.futures
        def process_scene_video(scene_id, first_frame_image_url, last_frame_image_url, image_url, frame_description, visual_effect, shot_duration, camera_movement):
            try:
                logger.info(f"Start generating video for scene {scene_id}")
                
                # 优先使用首尾帧图像生成视频
                if first_frame_image_url and last_frame_image_url:
                    url = generate_video_from_two_images(
                        first_image_url=first_frame_image_url,
                        last_image_url=last_frame_image_url,
                        frame_description=frame_description,
                        visual_effect=visual_effect,
                        shot_duration=shot_duration,
                        camera_movement=camera_movement,
                        user=user
                    )
                else:
                    # 回退到单图像生成
                    if not image_url:
                        image_url = first_frame_image_url or last_frame_image_url
                    
                    url = generate_video_via_bailian(
                        image_url=image_url, 
                        frame_description=frame_description, 
                        visual_effect=visual_effect, 
                        shot_duration=shot_duration,
                        camera_movement=camera_movement,
                        user=user
                    )
                
                logger.info(f"Finished generating video for scene {scene_id}: {url}")
                return scene_id, url
            except Exception as e:
                logger.error(f"Error generating video for scene {scene_id}: {e}", exc_info=True)
                return scene_id, None

        # Limit concurrency for video generation as it is resource intensive and rate limited
        # Increased to 2 workers to speed up slightly while respecting rate limits
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
             future_to_scene = {
                executor.submit(
                    process_scene_video, 
                    scene.id, 
                    scene.first_frame_image_url, 
                    scene.last_frame_image_url, 
                    scene.image_url, 
                    scene.frame_description, 
                    scene.visual_effect, 
                    scene.shot_duration, 
                    scene.camera_movement
                ) : scene for scene in scenes_to_process
             }
             
             results = {}
             for future in concurrent.futures.as_completed(future_to_scene):
                scene_id, url = future.result()
                results[scene_id] = url
        
        # Update DB
        for scene in scenes_to_process:
            url = results.get(scene.id)
            if url:
                scene.video_url = url
                scene.video_status = "done"
            else:
                scene.video_status = "failed"
            db.add(scene)
            
        # Log synthesis end
        success_count = sum(1 for url in results.values() if url)
        log_syn_end = ProjectLog(
            project_id=project.id,
            stage="video_synthesis",
            status="success" if success_count == len(scenes_to_process) else "partial_success",
            content={"total": len(scenes_to_process), "success": success_count, "failed": len(scenes_to_process) - success_count}
        )
        db.add(log_syn_end)
        db.commit()

    # 2. Collect all video URLs (re-fetch to get latest)
    scenes = db.query(Scene).filter(Scene.project_id == project.id).order_by(Scene.sequence_order.asc()).all()
    video_urls = [s.video_url for s in scenes if s.video_url and s.video_status == "done"]
    
    generated_count = len(video_urls)
    
    # 3. Merge videos (even if partial)
    if not video_urls:
         # Log failure
         log_fail = ProjectLog(
             project_id=project.id,
             stage="rendering",
             status="failed",
             error_message="No videos generated to merge"
         )
         db.add(log_fail)
         db.commit()
         return TaskStatus(id=project.id, status="failed", progress=0, result={"generated_count": 0, "merged_video_url": None}, error="没有生成任何视频，无法合并")

    # Update status to processing for merge phase if not already
    if project.status != "processing":
        project.status = "processing"
        db.add(project)
        db.commit()

    merge_status = "success"
    merge_error = None
    if len(video_urls) != len(scenes):
        merge_status = "partial_success"
        merge_error = f"部分分镜视频生成失败 ({len(video_urls)}/{len(scenes)})，仅合并成功部分"
        logger.warning(f"Project {project_id}: Merging partial videos ({len(video_urls)}/{len(scenes)})")
    
    # Log rendering start
    log_render = ProjectLog(
        project_id=project.id,
        stage="rendering",
        status="running",
        content={"message": f"Merging {len(video_urls)} videos"}
    )
    db.add(log_render)
    db.commit()

    try:
        from app.services.video_service import merge_scene_videos
        merged_url = merge_scene_videos(video_urls, project.id)
        if merged_url:
            project.video_url = merged_url
            project.status = "completed"
            from datetime import datetime
            project.completed_at = datetime.now()
            
            # Log rendering success
            log_render_success = ProjectLog(
                project_id=project.id,
                stage="rendering",
                status="success",
                content={"merged_url": merged_url}
            )
            db.add(log_render_success)
            db.add(project)
            db.commit()
            
            await manager.broadcast({"type": "project_update", "project_id": str(project.id), "status": "completed"})
            
            return TaskStatus(
                id=project.id, 
                status=merge_status, 
                progress=100, 
                result={"generated_count": generated_count, "merged_video_url": merged_url}, 
                error=merge_error
            )
        else:
            project.status = "failed"
            project.error_message = "Video merge returned no URL"
            project.error_code = "MERGE_FAILED"
            
            # Log rendering failure
            log_render_fail = ProjectLog(
                project_id=project.id,
                stage="rendering",
                status="failed",
                error_message="Video merge returned no URL"
            )
            db.add(log_render_fail)
            db.add(project)
            db.commit()
            
            await manager.broadcast({"type": "project_update", "project_id": str(project.id), "status": "failed"})
            
            return TaskStatus(id=project.id, status="failed", progress=100, result=None, error="视频合并失败")
    except Exception as e:
        logger.error(f"Merge failed: {e}")
        project.status = "failed"
        project.error_message = str(e)
        project.error_code = "MERGE_EXCEPTION"
        
        # Log rendering exception
        log_render_ex = ProjectLog(
            project_id=project.id,
            stage="rendering",
            status="failed",
            error_message=str(e)
        )
        db.add(log_render_ex)
        db.add(project)
        db.commit()
        
        await manager.broadcast({"type": "project_update", "project_id": str(project.id), "status": "failed"})
        
        return TaskStatus(id=project.id, status="failed", progress=100, result=None, error=f"视频合并失败: {str(e)}")


@router.post("/scenes/{scene_id}/image-fusion")
async def image_fusion(
    project_id: str,
    scene_id: str,
    payload: ImageFusionRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """
    图像融合：将素材图像融合到目标帧图像中
    """
    from app.services.image_fusion_service import generate_image_fusion_prompt, edit_image_via_bailian
    
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
    
    scene = db.get(Scene, scene_id)
    if not scene or str(scene.project_id) != str(project.id):
        raise HTTPException(status_code=404, detail="分镜不存在")
    
    try:
        # 1. 从项目参数中获取艺术风格
        art_style = settings.default_art_style
        if project.params and "style" in project.params:
            art_style = project.params["style"]
        
        # 生成图像融合提示词
        fusion_prompt = await generate_image_fusion_prompt(
            fusion_requirement=payload.fusion_requirement,
            asset_image_url=payload.asset_image_url,
            target_frame_url=payload.target_frame_url,
            frame_type=payload.frame_type,
            art_style=art_style,
            user=user
        )
        
        # 2. 调用图像编辑模型
        edited_image_url = await edit_image_via_bailian(
            base_image_url=payload.target_frame_url,
            ref_image_url=payload.asset_image_url,
            prompt=fusion_prompt,
            user=user
        )
        
        if not edited_image_url:
            raise HTTPException(status_code=500, detail="图像融合失败")
        
        return {
            "success": True,
            "edited_image_url": edited_image_url,
            "fusion_prompt": fusion_prompt
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Image fusion failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"图像融合失败: {str(e)}")
