from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.v1.auth import get_current_user, get_db
from app.models.project import Project
from app.models.asset import AssetCategory
from app.schemas.project import ProjectCreate, ProjectRead, ProjectListResponse, ProjectUpdate
from app.services.storage_service import StorageService
from app.services.log_service import LogService


router = APIRouter(prefix="/projects", tags=["projects"])


from sqlalchemy.exc import IntegrityError

@router.post("", response_model=ProjectRead)
def create_project(payload: ProjectCreate, request: Request, db: Session = Depends(get_db), user=Depends(get_current_user)) -> ProjectRead:
    # Check if project with same title already exists for this user
    # Note: If allowing multiple video projects with same name, we need to relax this or append timestamp.
    # For now, strict uniqueness as per requirement.
    existing_project = db.query(Project).filter(
        Project.user_id == user.id,
        Project.title == payload.title,
        Project.type == payload.type # Unique per type? Or globally unique?
    ).first()
    
    if existing_project:
        # If it's a script library project, fail.
        # If it's a video project, fail (user should open existing).
        raise HTTPException(status_code=409, detail="项目名称已存在，请使用其他名称")

    # Handle asset category: use provided ID or find/create by title
    asset_category_id = payload.asset_category_id

    if not asset_category_id:
        # Use provided category name or extract from title
        category_name = payload.category_name
        
        if not category_name:
            # Extract top-level category from title (e.g. "Series/Ep1" -> "Series")
            category_name = payload.title.split('/')[0].strip()
            if not category_name:
                category_name = payload.title

        # Check if category with project title exists
        category = db.query(AssetCategory).filter(
            AssetCategory.user_id == user.id,
            AssetCategory.name == category_name
        ).first()
        
        if category:
            asset_category_id = category.id
        else:
            # Create new category if not exists to ensure project isolation
            # This aligns with the requirement to use script name as category
            try:
                # Use a nested transaction (savepoint) to handle potential race condition safely
                with db.begin_nested():
                    new_category = AssetCategory(user_id=user.id, name=category_name)
                    db.add(new_category)
                    db.flush() # Get ID
                asset_category_id = new_category.id
            except IntegrityError:
                # Race condition: Category was created by another request concurrently
                # Fetch the existing category
                category = db.query(AssetCategory).filter(
                    AssetCategory.user_id == user.id,
                    AssetCategory.name == category_name
                ).first()
                if category:
                    asset_category_id = category.id
                else:
                    # Should not happen if IntegrityError was due to duplicate name
                    raise HTTPException(status_code=500, detail="Failed to create or retrieve asset category")

    project = Project(
        user_id=user.id, 
        title=payload.title, 
        aspect_ratio=payload.aspect_ratio,
        asset_category_id=asset_category_id,
        type=payload.type,
        description=payload.description
    )
    db.add(project)
    try:
        db.commit()
        db.refresh(project)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="项目名称已存在，请使用其他名称")
    
    # Log creation
    import logging
    logger = logging.getLogger(__name__)
    
    # Get trace_id from request state (set by middleware)
    trace_id = getattr(request.state, "trace_id", "unknown")
    
    logger.info(f"[TraceID:{trace_id}] Created project {project.id} type={project.type} title='{project.title}' category={asset_category_id}")
    
    # Add ProjectLog
    from app.models.project_log import ProjectLog
    project_log = ProjectLog(
        project_id=project.id,
        stage="project_creation",
        status="success",
        content={
            "message": f"Project created with type {project.type}",
            "title": project.title,
            "category_id": str(asset_category_id) if asset_category_id else None,
            "creator_id": str(user.id),
            "trace_id": trace_id
        }
    )
    db.add(project_log)
    db.commit()
    
    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="create",
        action_content="创建项目",
        ip_address=request.client.host if request.client else "",
        status="success",
        details={"project_id": str(project.id), "title": project.title, "type": project.type}
    )
    
    return project


@router.get("/check-title", response_model=bool)
def check_project_title(title: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> bool:
    """
    Check if a project title already exists for the current user.
    Returns True if exists, False otherwise.
    """
    exists = db.query(Project).filter(
        Project.user_id == user.id,
        Project.title == title
    ).first() is not None
    return exists


@router.get("", response_model=ProjectListResponse)
def list_projects(
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
    title: str | None = Query(None, description="Project title search query"),
    type: str | None = Query(None, description="Project type filter (script/video)"),
    asset_category_id: str | None = Query(None, description="Filter by asset category ID"),
    db: Session = Depends(get_db),
    user=Depends(get_current_user)
) -> ProjectListResponse:
    query = db.query(Project).filter(Project.user_id == user.id)
    
    if title:
        query = query.filter(Project.title.ilike(f"%{title}%"))
    
    if type:
        query = query.filter(Project.type == type)

    if asset_category_id:
        query = query.filter(Project.asset_category_id == asset_category_id)
        
    total = query.count()
    items = query.order_by(Project.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return ProjectListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/{project_id}", response_model=ProjectRead)
def get_project(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> ProjectRead:
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")
    return project


@router.put("/{project_id}", response_model=ProjectRead)
def update_project(
    project_id: str,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
    user=Depends(get_current_user)
) -> ProjectRead:
    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")

    update_data = payload.dict(exclude_unset=True)

    # If updating title, check for uniqueness
    if "title" in update_data and update_data["title"] != project.title:
        existing = db.query(Project).filter(
            Project.user_id == user.id,
            Project.title == update_data["title"],
            Project.id != project.id
        ).first()
        if existing:
            raise HTTPException(status_code=409, detail="项目名称已存在")

    for key, value in update_data.items():
        setattr(project, key, value)

    db.add(project)
    try:
        db.commit()
        db.refresh(project)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="更新失败")

    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="update",
        action_content="更新项目",
        ip_address="",
        status="success",
        details={"project_id": str(project.id), "title": project.title, "updated_fields": list(update_data.keys())}
    )

    return project


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    from app.models.associations import ProjectScriptAssociation
    from app.models.scene import Scene
    import logging
    logger = logging.getLogger(__name__)

    project = db.get(Project, project_id)
    if not project or project.user_id != user.id:
        raise HTTPException(status_code=404, detail="项目不存在")

    # 记录项目信息用于日志
    project_info = {"project_id": str(project.id), "title": project.title, "type": project.type}

    try:
        # 1. 先删除 ProjectScriptAssociation（解除项目与剧本的关联，但不删除剧本）
        associations = db.query(ProjectScriptAssociation).filter(
            ProjectScriptAssociation.project_id == project.id
        ).all()

        for association in associations:
            logger.info(f"Removing ProjectScriptAssociation for Project {project.id} and Script {association.script_id}")
            db.delete(association)
            db.flush()

        # 2. 删除项目关联的所有分镜的 MinIO 文件
        scenes = db.query(Scene).filter(Scene.project_id == project.id).all()
        for scene in scenes:
            # 删除分镜图片
            if scene.image_url:
                try:
                    StorageService.delete_file(scene.image_url)
                    logger.info(f"Deleted scene image: {scene.image_url}")
                except Exception as e:
                    logger.error(f"Failed to delete scene image {scene.image_url}: {e}")
            # 删除首帧图片
            if scene.first_frame_image_url:
                try:
                    StorageService.delete_file(scene.first_frame_image_url)
                    logger.info(f"Deleted first frame image: {scene.first_frame_image_url}")
                except Exception as e:
                    logger.error(f"Failed to delete first frame image {scene.first_frame_image_url}: {e}")
            # 删除尾帧图片
            if scene.last_frame_image_url:
                try:
                    StorageService.delete_file(scene.last_frame_image_url)
                    logger.info(f"Deleted last frame image: {scene.last_frame_image_url}")
                except Exception as e:
                    logger.error(f"Failed to delete last frame image {scene.last_frame_image_url}: {e}")
            # 删除视频
            if scene.video_url:
                try:
                    StorageService.delete_file(scene.video_url)
                    logger.info(f"Deleted scene video: {scene.video_url}")
                except Exception as e:
                    logger.error(f"Failed to delete scene video {scene.video_url}: {e}")

        # 3. 删除项目的完整视频文件
        if project.video_url:
            try:
                StorageService.delete_file(project.video_url)
                logger.info(f"Deleted project video: {project.video_url}")
            except Exception as e:
                logger.error(f"Failed to delete project video {project.video_url}: {e}")

        # 4. Delete Project（级联删除会自动删除 Scene、Character、ProjectLog 等记录，但不删除 Script 和 Chapter）
        logger.info(f"Deleting Project {project.id}")
        db.delete(project)
        db.commit()

        # 记录操作日志
        LogService.create_user_log(
            db=db,
            user_id=str(user.id),
            username=user.username,
            action_type="delete",
            action_content="删除项目",
            ip_address="",
            status="success",
            details=project_info
        )

    except Exception as e:
        db.rollback()
        logger.error(f"Failed to delete project {project_id}: {e}")
        import traceback
        logger.error(traceback.format_exc())
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"删除项目失败: {str(e)}"
        )

