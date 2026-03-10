from uuid import UUID
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form
from sqlalchemy.orm import Session, selectinload

from app.api.v1.auth import get_current_user, get_db
from app.models.asset import Asset, AssetTag, AssetCategory
from app.models.user import User
from app.schemas.asset import (
    AssetRead,
    AssetCategoryRead,
    AssetGenerateRequest,
    AssetUpdateRequest,
    AssetRegenerateRequest,
    TagRead,
    TagAddRequest,
    AssetImportRequest,
)
from app.services.image_service import generate_image_via_bailian
from app.services.storage_service import StorageService
from app.services.scene_analysis_service import SceneAnalysisService
from app.services.prompt_service import build_asset_generation_prompt
from app.services.log_service import LogService
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/assets", tags=["assets"])


@router.post("/import", response_model=AssetRead)
async def import_asset(
    file: UploadFile = File(..., description="图像文件"),
    prompt: str = Form(..., description="素材描述"),
    category: str | None = Form(None, description="素材分类"),
    asset_type: str = Form("character", description="素材类型"),
    tags: str | None = Form(None, description="标签列表，逗号分隔"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AssetRead:
    """
    导入图像到素材库
    """
    logger.info(f"=== Import asset request ===")
    logger.info(f"Tags received: {tags}")
    logger.info(f"Tags type: {type(tags)}")
    try:
        # 验证文件类型
        if not file.content_type or not file.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail="只支持图像文件")
        
        # 读取文件内容
        file_data = await file.read()
        
        # 生成唯一文件名
        import uuid
        file_ext = file.filename.split(".")[-1] if file.filename else "png"
        file_name = f"imported-{uuid.uuid4().hex}.{file_ext}"
        
        # 上传到 Minio
        image_url = StorageService.upload_file(
            file_data=file_data,
            file_name=file_name,
            content_type=file.content_type
        )
        
        if not image_url:
            raise HTTPException(status_code=500, detail="文件上传失败")
        
        # 创建素材记录
        asset = Asset(
            user_id=user.id,
            image_url=image_url,
            prompt=prompt,
            category=category,
            asset_type=asset_type
        )
        db.add(asset)
        db.flush()
        
        # 添加标签
        logger.info(f"Processing tags: {tags}")
        if tags:
            tag_list = [tag.strip() for tag in tags.split(",") if tag.strip()]
            logger.info(f"Tag list to save: {tag_list}")
            for tag_text in tag_list:
                tag = AssetTag(
                    user_id=user.id,
                    asset_id=asset.id,
                    text=tag_text
                )
                db.add(tag)
                logger.info(f"Added tag: {tag_text}")
        
        db.commit()
        
        # 重新加载 asset 并包含 tags 关系
        asset_with_tags = db.query(Asset).options(selectinload(Asset.tags)).filter(Asset.id == asset.id).first()
        
        # 使缓存失效
        SceneAnalysisService.invalidate_user_cache(str(user.id))
        
        logger.info(f"Successfully imported asset {asset.id} for user {user.id}")
        logger.info(f"Asset tags returned: {[{'id': str(t.id), 'text': t.text} for t in asset_with_tags.tags]}")
        
        # 记录操作日志
        LogService.create_user_log(
            db=db,
            user_id=str(user.id),
            username=user.username,
            action_type="create",
            action_content="导入素材",
            ip_address="",
            status="success",
            details={"asset_id": str(asset.id), "asset_type": asset_type, "category": category}
        )
        
        return asset_with_tags
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to import asset: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"导入失败: {str(e)}")


@router.get("", response_model=List[AssetRead])
def list_assets(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    category: str | None = Query(None),
    tag: str | None = Query(None),
    asset_type: str | None = Query(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> List[AssetRead]:
    q = db.query(Asset).filter(Asset.user_id == user.id).options(selectinload(Asset.tags))
    
    if category:
        q = q.filter(Asset.category == category)
        
    if tag:
        q = q.join(AssetTag).filter(AssetTag.text == tag)
        
    if asset_type:
        q = q.filter(Asset.asset_type == asset_type)
        
    q = q.order_by(Asset.created_at.desc())
    items = q.offset((page - 1) * page_size).limit(page_size).all()
    return items


@router.post("/generate", response_model=List[AssetRead])
def generate_asset(payload: AssetGenerateRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> List[AssetRead]:
    logger.info(f"=== Generate asset request ===")
    logger.info(f"Parsed payload dict: {payload.model_dump()}")
    logger.info(f"Asset type: {payload.asset_type}")
    logger.info(f"Tags from payload: {payload.tags}")
    logger.info(f"Tags type: {type(payload.tags)}")
    logger.info(f"Character details: {payload.character_details}")
    
    # Use existing consistency reference if available
    ref_img = user.consistency_ref_img
    
    # Pre-check: If ref_img is local, DashScope cannot access it. Skip to avoid failure.
    if ref_img and any(host in ref_img for host in ["localhost", "127.0.0.1", "0.0.0.0", "minio", "192.168.", "10."]):
        logger.info(f"Skipping consistency reference {ref_img} as it appears to be a local URL.")
        ref_img = None
    
    from app.core.config import settings
    # Build enhanced prompt using the prompt service
    # This supports different asset types: character, scene, prop
    # Use user-selected art style if provided, otherwise use default
    art_style = payload.art_style if payload.art_style else settings.default_art_style
    
    # Handle character multi-view generation
    if payload.asset_type == "character" and payload.character_details:
        return _generate_character_multi_view(payload, db, user, art_style)
    
    # Single asset generation for scene, prop, or character without details
    enhanced_prompt = build_asset_generation_prompt(
        asset_type=payload.asset_type,
        user_prompt=payload.prompt,
        art_style=art_style
    )
    
    image_url = generate_image_via_bailian(enhanced_prompt, ref_img=ref_img)
    
    # Fallback: If generation failed and we used a reference image, it might be expired/invalid.
    if not image_url and ref_img:
        logger.warning(f"Generation failed with ref_img {ref_img}. Clearing invalid reference and retrying...")
        user.consistency_ref_img = None
        db.add(user)
        db.commit()
        
        # Retry generation without reference image
        image_url = generate_image_via_bailian(enhanced_prompt, ref_img=None)
    
    if not image_url:
        raise HTTPException(status_code=500, detail="素材生成失败，请重试")

    asset = Asset(user_id=user.id, prompt=payload.prompt, image_url=image_url, category=payload.category, asset_type=payload.asset_type)
    db.add(asset)
    db.flush()  # Flush to get asset.id
    
    # Add tags to the asset if provided
    if payload.tags:
        for tag_text in payload.tags:
            tag = AssetTag(user_id=user.id, asset_id=asset.id, text=tag_text)
            db.add(tag)
    
    # Save category if it's new
    if payload.category:
        try:
            existing_cat = db.query(AssetCategory).filter(
                AssetCategory.user_id == user.id, 
                AssetCategory.name == payload.category
            ).first()
            if not existing_cat:
                new_cat = AssetCategory(user_id=user.id, name=payload.category)
                db.add(new_cat)
        except Exception as e:
            logger.error(f"Failed to save category {payload.category}: {e}")
    
    # If successful and no reference exists, save this as the consistency reference (Feature Extraction)
    if image_url and not user.consistency_ref_img:
        user.consistency_ref_img = image_url
        db.add(user)
        
    db.commit()
    db.refresh(asset)
    
    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="create",
        action_content="生成素材",
        ip_address="",
        status="success",
        details={"asset_id": str(asset.id), "asset_type": payload.asset_type, "category": payload.category}
    )
    
    # Invalidate cache so new asset is available for scene generation
    SceneAnalysisService.invalidate_user_cache(str(user.id))
    
    return [asset]


def _generate_character_multi_view(
    payload: AssetGenerateRequest,
    db: Session,
    user: User,
    art_style: str
) -> List[AssetRead]:
    """
    Generate character assets in four views: front_full, head_shot, back_full, side_full.
    
    Args:
        payload: Asset generation request with character details
        db: Database session
        user: Current user
        art_style: Art style to apply
    
    Returns:
        List of generated assets (4 views)
    """
    assets = []
    view_types = [
        ("front_full", "正面全身"),
        ("head_shot", "头部特写"),
        ("back_full", "背面全身"),
        ("side_full", "侧面全身")
    ]
    
    logger.info(f"=== Multi-view generation with tags: {payload.tags}")
    
    # Convert character_details to dict
    character_details_dict = payload.character_details.dict() if payload.character_details else {}
    
    # Build character description string for prompt
    details_parts = [
        character_details_dict.get("gender", ""),
        character_details_dict.get("age", ""),
        character_details_dict.get("appearance", ""),
        character_details_dict.get("hairstyle", ""),
        character_details_dict.get("clothing", ""),
        character_details_dict.get("temperament", ""),
        character_details_dict.get("expression", ""),
        character_details_dict.get("body_type", "")
    ]
    character_description = "，".join([part for part in details_parts if part])
    
    # Generate each view
    reference_image = None
    for view_type, view_name in view_types:
        # Build prompt for this view
        enhanced_prompt = build_asset_generation_prompt(
            asset_type="character",
            user_prompt=character_description,
            art_style=art_style,
            character_details=character_details_dict,
            view_type=view_type
        )
        
        # Log the prompt for debugging
        logger.info(f"=== Generating {view_name} view ===")
        logger.info(f"Prompt: {enhanced_prompt}")
        logger.info(f"Reference image: {reference_image}")
        
        # Generate image
        image_url = generate_image_via_bailian(enhanced_prompt, ref_img=reference_image)
        
        # Fallback if generation failed with reference image
        if not image_url and reference_image:
            logger.warning(f"Generation failed for {view_name} with reference, retrying without reference...")
            image_url = generate_image_via_bailian(enhanced_prompt, ref_img=None)
        
        if not image_url:
            logger.error(f"Failed to generate {view_name} view")
            continue
        
        # Create asset with view info in prompt
        prompt_with_view = f"{character_description} ({view_name})"
        asset = Asset(
            user_id=user.id,
            prompt=prompt_with_view,
            image_url=image_url,
            category=payload.category,
            asset_type=payload.asset_type
        )
        db.add(asset)
        db.flush()  # Flush to get asset.id
        assets.append(asset)
        
        # Add tags to the asset if provided
        if payload.tags:
            for tag_text in payload.tags:
                tag = AssetTag(user_id=user.id, asset_id=asset.id, text=tag_text)
                db.add(tag)
        
        # Use the first generated image (front_full) as reference for subsequent views
        if reference_image is None:
            reference_image = image_url
    
    # Save category if it's new
    if payload.category:
        try:
            existing_cat = db.query(AssetCategory).filter(
                AssetCategory.user_id == user.id, 
                AssetCategory.name == payload.category
            ).first()
            if not existing_cat:
                new_cat = AssetCategory(user_id=user.id, name=payload.category)
                db.add(new_cat)
        except Exception as e:
            logger.error(f"Failed to save category {payload.category}: {e}")
    
    # Commit all assets and tags
    db.commit()
    for asset in assets:
        db.refresh(asset)
    
    # Invalidate cache
    SceneAnalysisService.invalidate_user_cache(str(user.id))
    
    return assets


@router.get("/categories", response_model=List[AssetCategoryRead])
def list_categories(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> List[AssetCategoryRead]:
    # Fetch categories from AssetCategory table
    categories = db.query(AssetCategory).filter(
        AssetCategory.user_id == user.id
    ).order_by(AssetCategory.created_at.desc()).all()
    
    return categories


@router.get("/tags", response_model=List[str])
def list_all_tags(
    category: str | None = Query(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> List[str]:
    """
    Get all unique tags, optionally filtered by category.
    """
    query = db.query(AssetTag.text).join(Asset).filter(AssetTag.user_id == user.id)
    
    if category:
        query = query.filter(Asset.category == category)
        
    tags = query.distinct().all()
    return [t[0] for t in tags]


@router.delete("/categories/{name:path}", status_code=204)
def delete_category(
    name: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    # Check if category exists
    category = db.query(AssetCategory).filter(
        AssetCategory.user_id == user.id,
        AssetCategory.name == name
    ).first()
    
    if not category:
        raise HTTPException(status_code=404, detail="分类不存在")
    
    # Check for associated assets
    asset_count = db.query(Asset).filter(
        Asset.user_id == user.id,
        Asset.category == name
    ).count()
    
    if asset_count > 0:
        raise HTTPException(status_code=400, detail=f"该分类下有 {asset_count} 个素材，无法删除")
    
    # Check for associated projects
    from app.models.project import Project
    projects = db.query(Project).filter(
        Project.asset_category_id == category.id
    ).all()

    if projects:
        project_names = ", ".join([p.title for p in projects[:3]])
        if len(projects) > 3:
            project_names += f" 等 {len(projects)} 个项目"
        raise HTTPException(status_code=400, detail=f"该分类正在被以下项目使用，无法删除：{project_names}。请先删除相关项目。")
        
    db.delete(category)
    db.commit()


@router.delete("/{asset_id}", status_code=204)
def delete_asset(asset_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    asset = db.get(Asset, asset_id)
    if not asset or asset.user_id != user.id:
        raise HTTPException(status_code=404, detail="素材不存在")
    
    # 记录素材信息用于日志
    asset_info = {"asset_id": str(asset.id), "asset_type": asset.asset_type, "category": asset.category}
    
    # Try to delete from Minio if it's a Minio URL
    if asset.image_url:
        StorageService.delete_file(asset.image_url)
        
    # Explicitly delete tags to avoid constraint errors if cascade is missing in DB
    db.query(AssetTag).filter(AssetTag.asset_id == asset.id).delete()
    
    db.delete(asset)
    db.commit()
    
    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="delete",
        action_content="删除素材",
        ip_address="",
        status="success",
        details=asset_info
    )
    
    # Invalidate cache
    SceneAnalysisService.invalidate_user_cache(str(user.id))


@router.put("/{asset_id}", response_model=AssetRead)
def update_asset(
    asset_id: UUID,
    payload: AssetUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AssetRead:
    asset = db.get(Asset, asset_id)
    if not asset or asset.user_id != user.id:
        raise HTTPException(status_code=404, detail="素材不存在")
    
    # Update category
    if payload.category is not None:
        asset.category = payload.category
        
        # Save category if it's new and not empty
        if payload.category:
            try:
                existing_cat = db.query(AssetCategory).filter(
                    AssetCategory.user_id == user.id, 
                    AssetCategory.name == payload.category
                ).first()
                if not existing_cat:
                    new_cat = AssetCategory(user_id=user.id, name=payload.category)
                    db.add(new_cat)
            except Exception as e:
                logger.error(f"Failed to save category {payload.category}: {e}")
    
    db.add(asset)
    db.commit()
    db.refresh(asset)
    
    # 记录操作日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="update",
        action_content="更新素材",
        ip_address="",
        status="success",
        details={"asset_id": str(asset.id), "category": payload.category}
    )
    
    # Invalidate cache
    SceneAnalysisService.invalidate_user_cache(str(user.id))
    
    return asset


@router.post("/{asset_id}/regenerate", response_model=AssetRead)
def regenerate_asset(
    asset_id: UUID,
    payload: AssetRegenerateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AssetRead:
    asset = db.get(Asset, asset_id)
    if not asset or asset.user_id != user.id:
        raise HTTPException(status_code=404, detail="素材不存在")
    new_prompt = payload.prompt or asset.prompt
    
    # Build enhanced prompt using the prompt service
    # Use the asset's stored asset_type for regeneration
    from app.core.config import settings
    
    # For character assets, extract view type from the prompt if available
    view_type = None
    character_details = None
    reference_image = None
    
    if asset.asset_type == "character":
        # Try to extract view type from the prompt (e.g., "... (正面全身)")
        view_type = _extract_view_type_from_prompt(asset.prompt)
        # Try to extract character details from the prompt
        character_details = _extract_character_details_from_prompt(asset.prompt)
        
        # If not front_full view, find front_full reference image from same category and tags
        if view_type and view_type != "front_full":
            reference_image = _find_front_full_reference_image(asset, db)
    
    enhanced_prompt = build_asset_generation_prompt(
        asset_type=asset.asset_type,
        user_prompt=new_prompt,
        art_style=settings.default_art_style,
        character_details=character_details,
        view_type=view_type
    )
    image_url = generate_image_via_bailian(enhanced_prompt, ref_img=reference_image)
    
    asset.prompt = new_prompt
    asset.image_url = image_url
    # Removed explicit tag deletion to preserve user-defined tags during regeneration
    # db.query(AssetTag).filter(AssetTag.asset_id == asset.id).delete()
    db.add(asset)
    db.commit()
    db.refresh(asset)
    
    # Invalidate cache
    SceneAnalysisService.invalidate_user_cache(str(user.id))
    
    return asset


def _extract_view_type_from_prompt(prompt: str) -> str | None:
    """Extract view type from the prompt string."""
    if "(正面全身)" in prompt or "正面全身" in prompt:
        return "front_full"
    elif "(头部特写)" in prompt or "头部特写" in prompt:
        return "head_shot"
    elif "(背面全身)" in prompt or "背面全身" in prompt:
        return "back_full"
    elif "(侧面全身)" in prompt or "侧面全身" in prompt:
        return "side_full"
    return None


def _extract_character_details_from_prompt(prompt: str) -> dict | None:
    """Extract character details from the prompt string."""
    # This is a simplified extraction - in production, you might want to store
    # character_details in the database when generating
    # For now, we'll return None and let the prompt itself carry the information
    return None


def _find_front_full_reference_image(asset: Asset, db: Session) -> str | None:
    """Find a front_full reference image from the same category and tags."""
    # Get all tags for this asset
    asset_tags = db.query(AssetTag.text).filter(AssetTag.asset_id == asset.id).all()
    tag_texts = [t[0] for t in asset_tags]
    
    if not tag_texts:
        logger.warning(f"No tags found for asset {asset.id}, cannot find reference image")
        return None
    
    # Find front_full assets with the same tags
    from app.models.asset import Asset
    front_full_assets = db.query(Asset).filter(
        Asset.user_id == asset.user_id,
        Asset.asset_type == "character",
        Asset.category == asset.category,
        Asset.id != asset.id
    ).all()
    
    # Filter by tags - find assets that share at least one tag
    candidates = []
    for candidate in front_full_assets:
        candidate_tags = db.query(AssetTag.text).filter(AssetTag.asset_id == candidate.id).all()
        candidate_tag_texts = [t[0] for t in candidate_tags]
        
        # Check if they share at least one tag
        if set(tag_texts) & set(candidate_tag_texts):
            # Check if it's a front_full view
            if _extract_view_type_from_prompt(candidate.prompt) == "front_full":
                candidates.append(candidate)
    
    if candidates:
        # Return the most recent one
        reference = max(candidates, key=lambda a: a.created_at)
        logger.info(f"Found reference image for asset {asset.id}: {reference.image_url}")
        return reference.image_url
    
    logger.warning(f"No front_full reference image found for asset {asset.id}")
    return None


@router.get("/{asset_id}/tags", response_model=List[TagRead])
def list_tags(asset_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> List[TagRead]:
    asset = db.get(Asset, asset_id)
    if not asset or asset.user_id != user.id:
        raise HTTPException(status_code=404, detail="素材不存在")
    tags = db.query(AssetTag).filter(AssetTag.asset_id == asset.id).order_by(AssetTag.created_at.asc()).all()
    return tags


@router.post("/{asset_id}/tags", response_model=TagRead)
def add_tag(asset_id: UUID, payload: TagAddRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> TagRead:
    asset = db.get(Asset, asset_id)
    if not asset or asset.user_id != user.id:
        raise HTTPException(status_code=404, detail="素材不存在")
    existing = db.query(AssetTag).filter(AssetTag.asset_id == asset.id, AssetTag.text == payload.text).first()
    if existing:
        raise HTTPException(status_code=400, detail="标签已存在，请使用其他标签")
    tag = AssetTag(user_id=user.id, asset_id=asset.id, text=payload.text)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    
    # Invalidate cache so new tag is searchable
    SceneAnalysisService.invalidate_user_cache(str(user.id))
    
    return tag


@router.delete("/{asset_id}/tags/{tag_id}", status_code=204)
def remove_tag(asset_id: UUID, tag_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    asset = db.get(Asset, asset_id)
    if not asset or asset.user_id != user.id:
        raise HTTPException(status_code=404, detail="素材不存在")
    tag = db.get(AssetTag, tag_id)
    if not tag or tag.asset_id != asset.id or tag.user_id != user.id:
        raise HTTPException(status_code=404, detail="标签不存在")
    db.delete(tag)
    db.commit()

    # Invalidate cache
    SceneAnalysisService.invalidate_user_cache(str(user.id))
