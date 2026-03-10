import logging
import concurrent.futures
import random
import re
from typing import List, Optional

from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.config import settings
from app.db.session import SessionLocal
from app.models.project import Project
from app.models.scene import Scene
from app.models.script import Script
from app.models.asset import Asset, AssetTag, AssetCategory
from app.models.user import User
from app.services.image_service import generate_image_via_bailian
from app.services.scene_analysis_service import SceneAnalysisService
from app.services.prompt_service import build_scene_frame_prompt

logger = logging.getLogger(__name__)


def extract_character_name_from_description(description: str) -> Optional[str]:
    """
    从画面描述中提取人物名称。
    优先提取用方括号"[]"标记的人物名称。
    返回找到的第一个人物名称，如果没有找到则返回None。
    """
    if not description:
        return None
    
    # 1. 优先提取 [] 中的人物名称
    bracket_pattern = r'\[([^\]]+)\]'
    bracket_matches = re.findall(bracket_pattern, description)
    if bracket_matches:
        # 返回第一个 [] 中的内容作为人物名称
        logger.info(f"Extracted character from brackets: {bracket_matches[0]}")
        return bracket_matches[0]
    
    # 2. 如果没有 [], 使用正则表达式提取
    patterns = [
        r'([\u4e00-\u9fa5]{2,4})(?=[，。、：；！？\s]|站在|坐在|躺在|站在|看着|望着|抱着|拿着|穿着|披着|戴着|表情|神色|眼神)',  # 中文人名/称谓
        r'(小女孩|小男孩|少女|少年|男子|女子|老人|老翁|老妇|青年|姑娘|少年|将军|士兵|皇帝|皇后|公主|王子|大臣|商人|农夫|渔夫|书生|侠客|仙女|妖魔|神仙|佛祖|观音|关羽|张飞|赵云|马超|黄忠|曹操|刘备|孙权|诸葛亮|周瑜|吕布|貂蝉|王昭君|杨贵妃|西施|貂蝉|嫦娥|女娲|盘古|后羿|大禹|鲧|禹|纣王|妲己|哪吒|孙悟空|猪八戒|唐僧|沙僧|白龙马|红孩儿|牛魔王|铁扇公主|蜘蛛精|白骨精|玉兔精|金角大王|银角大王|黄袍怪|黑熊精|黄风怪|蝎子精|蜈蚣精|蜘蛛精|狐狸精|蛇精|树精|花妖|狐妖|猫妖|狗妖|狼妖|虎妖|狮妖|豹妖|熊妖|鹿妖|鹤妖|龟妖|鱼妖|虾妖|蟹妖|蚌妖|螺妖|贝妖|珊瑚妖|海藻妖|水母妖|章鱼妖|鱿鱼妖|鲨鱼妖|鲸鱼妖|海豚妖|海豹妖|海狮妖|海象妖|海牛妖|海马妖|海星妖|海胆妖|海参妖|海葵妖|海草妖|海带妖|紫菜妖|裙带菜妖|石花菜妖|龙须菜妖|麒麟菜妖|江蓠菜妖|紫菜|海带|裙带菜|石花菜|龙须菜|麒麟菜|江蓠菜|紫菜|海带|裙带菜|石花菜|龙须菜|麒麟菜|江蓠菜)',  # 常见角色
    ]
    
    for pattern in patterns:
        match = re.search(pattern, description)
        if match:
            name = match.group(1)
            # 过滤掉一些常见的非人名词
            non_name_words = ['画面', '场景', '镜头', '背景', '前景', '中景', '远景', '特写', '全景', '中景', '近景', '俯视', '仰视', '平视', '侧视', '背视', '正视', '左侧', '右侧', '上方', '下方', '前面', '后面', '中间', '周围', '附近', '旁边', '上面', '下面', '里面', '外面', '内部', '外部', '中央', '边缘', '角落', '中心', '焦点', '重点', '亮点', '暗点', '光点', '影点', '色点', '彩点', '斑点', '污点', '痕迹', '印记', '标记', '符号', '图案', '图形', '形状', '形态', '姿态', '姿势', '动作', '表情', '神态', '神色', '神情', '心情', '情绪', '气氛', '氛围', '环境', '背景', '布景', '道具', '装饰', '点缀', '陪衬', '衬托', '对比', '呼应', '协调', '统一', '和谐', '平衡', '对称', '均衡', '节奏', '韵律', '动感', '静态', '张力', '压力', '重力', '浮力', '弹力', '摩擦力', '阻力', '动力', '电力', '磁力', '引力', '斥力', '合力', '分力', '主力', '助力', '阻力', '动力', '电力', '磁力', '引力', '斥力', '合力', '分力', '主力', '助力']
            if name not in non_name_words and len(name) >= 2:
                return name
    
    return None


def find_asset_by_character_name(db: Session, character_name: str, user_id: str, category_name: Optional[str] = None) -> Optional[Asset]:
    """
    根据人物名称在素材库中查找匹配的素材。
    优先返回包含"正面全身"的素材。
    """
    if not character_name:
        return None
    
    # 清理人物名称
    c_name_clean = character_name.strip()
    
    # 在素材标签中查找匹配的人物名称
    query = (
        db.query(Asset)
        .join(AssetTag)
        .filter(
            func.lower(AssetTag.text) == c_name_clean.lower(),
            Asset.user_id == user_id,
            Asset.asset_type == "character"
        )
    )
    
    # 如果指定了分类，过滤分类
    if category_name:
        query = query.filter(Asset.category == category_name)
    
    matched_assets = query.all()
    
    if not matched_assets:
        return None
    
    # 优先查找包含"正面全身"的素材
    for asset in matched_assets:
        if "正面全身" in asset.prompt:
            logger.info(f"Found front_full view asset for character '{character_name}' (ID: {asset.id})")
            return asset
    
    # 如果没有找到正面全身，返回第一个
    return matched_assets[0]


def generate_frame_image(
    db: Session,
    scene_obj: Scene,
    frame_description: str,
    frame_shot_type: str,
    frame_type: str,  # 'first' or 'last'
    user_id: str,
    style: str,
    resolution: str,
    seed: int,
    use_advanced: bool = True
) -> Optional[str]:
    """
    生成单帧图像（首帧或尾帧）。
    从描述中提取人物，检索素材库作为参考图，然后生成图像。
    """
    if not frame_description:
        logger.warning(f"No {frame_type} frame description for scene {scene_obj.id}")
        return None
    
    # 1. 从描述中提取人物名称
    character_name = extract_character_name_from_description(frame_description)
    
    # 2. 在素材库中查找匹配的素材
    matched_asset = None
    if character_name:
        # 获取项目的分类名称
        project = db.query(Project).filter(Project.id == scene_obj.project_id).first()
        category_name = project.category_name if project else None
        
        matched_asset = find_asset_by_character_name(db, character_name, user_id, category_name)
        if matched_asset:
            logger.info(f"Scene {scene_obj.id} {frame_type} frame: Found asset for character '{character_name}' (ID: {matched_asset.id})")
    
    # 3. 构建提示词
    ref_img = None
    final_prompt = frame_description
    
    if matched_asset:
        # 直接使用素材作为参考图，不使用 LLM 提取人物特征
        ref_img = matched_asset.image_url
        logger.info(f"Scene {scene_obj.id} {frame_type} frame: Using asset {matched_asset.id} as reference")
    
    # 4. 使用 prompt_service 构建最终提示词
    # 匹配到素材时，只将素材图像作为参考图，不将素材的描述内容拼接到提示词中
    character_info = ""
    final_prompt = build_scene_frame_prompt(
        frame_type=frame_type,
        style=style,
        frame_description=frame_description,
        shot_type=frame_shot_type or "中景",
        character_info=character_info,
        use_reference=bool(matched_asset)
    )
    
    # 5. 生成图像
    logger.info(f"Generating {frame_type} frame for scene {scene_obj.id} with resolution: {resolution}, seed: {seed}")
    logger.info(f"Prompt for {frame_type} frame: {final_prompt}")
    # 获取用户对象
    user = db.query(User).filter(User.id == user_id).first()
    image_url = generate_image_via_bailian(final_prompt, ref_img=ref_img, size=resolution, seed=seed, user=user)
    
    return image_url


def generate_scenes_images(
    project_id: str, 
    user_id: str, 
    scene_ids: Optional[List[str]] = None, 
    force_regenerate: bool = False, 
    use_advanced_generation: bool = True,
    frame_type: Optional[str] = None  # 'first', 'last', or None for both
):
    """
    Generate images for scenes in a project.
    Can be called synchronously or as a background task.
    """
    db = SessionLocal()
    try:
        project = db.get(Project, project_id)
        if not project or str(project.user_id) != str(user_id):
            logger.error(f"Project {project_id} not found or user mismatch during background generation")
            return

        scenes_query = db.query(Scene).filter(Scene.project_id == project.id)
        if scene_ids:
            # Convert string IDs to UUID objects for proper filtering
            from uuid import UUID
            try:
                scene_uuid_ids = [UUID(sid) for sid in scene_ids]
                scenes_query = scenes_query.filter(Scene.id.in_(scene_uuid_ids))
            except ValueError as e:
                logger.error(f"Invalid scene IDs: {e}")
                return
        
        scenes = scenes_query.all()
        generated_count = 0
        
        # Filter scenes that need generation
        scenes_to_process = []
        for scene in scenes:
            needs_generation = False
            if frame_type == 'first':
                needs_generation = not scene.first_frame_image_url or force_regenerate or scene.image_status == "pending"
            elif frame_type == 'last':
                needs_generation = not scene.last_frame_image_url or force_regenerate or scene.image_status == "pending"
            else:
                needs_generation = not scene.first_frame_image_url or not scene.last_frame_image_url or force_regenerate or scene.image_status == "pending"
            
            if needs_generation:
                # Use frame_description as fallback if first_frame_description or last_frame_description is missing
                if not scene.first_frame_description:
                    scene.first_frame_description = scene.frame_description or scene.visual_prompt or scene.narration_text
                if not scene.last_frame_description:
                    scene.last_frame_description = scene.frame_description or scene.visual_prompt or scene.narration_text
                
                # Only process if descriptions exist for the requested frames
                if (frame_type != 'last' and scene.first_frame_description) or (frame_type != 'first' and scene.last_frame_description):
                    scene.image_status = "generating"
                    scenes_to_process.append(scene)
        
        if not scenes_to_process:
            logger.info(f"No scenes to process for project {project_id}")
            return

        # Save initial status
        db.commit()

        # Parallel execution
        def process_scene(scene_id, first_frame_prompt, last_frame_prompt, user_id, use_advanced=True, seed=None, frame_type=None):
            db_inner = SessionLocal()
            try:
                # Get scene and script for resolution/style
                scene_obj = db_inner.get(Scene, scene_id)
                resolution = "1024*1024"  # Default
                style = settings.default_art_style
                
                if scene_obj:
                    script = db_inner.query(Script).filter(Script.project_id == scene_obj.project_id).first()
                    if script and script.structure_json:
                        meta = script.structure_json.get("video_meta", {})
                        resolution = meta.get("resolution", "1024*1024")
                        if "style" in meta:
                            style = meta.get("style")
                
                # Check resolution limits
                try:
                    w, h = map(int, resolution.split('*'))
                    if w < 256 or h < 256:
                        logger.warning(f"Resolution too small {resolution}, fallback to 1024*1024")
                        resolution = "1024*1024"
                except:
                    resolution = "1024*1024"

                logger.info(f"Processing scene {scene_id} with resolution: {resolution}, seed: {seed}, frame_type: {frame_type}")

                # Process first frame (skip if frame_type is 'last')
                first_frame_url = None
                if first_frame_prompt and frame_type != 'last':
                    first_frame_url = generate_frame_image(
                        db=db_inner,
                        scene_obj=scene_obj,
                        frame_description=first_frame_prompt,
                        frame_shot_type=scene_obj.first_frame_shot_type,
                        frame_type='first',
                        user_id=user_id,
                        style=style,
                        resolution=resolution,
                        seed=seed,
                        use_advanced=use_advanced
                    )
                
                # Process last frame (skip if frame_type is 'first')
                last_frame_url = None
                if last_frame_prompt and frame_type != 'first':
                    # Use a different seed for last frame to ensure variation
                    last_seed = seed + 1 if seed else random.randint(0, 2147483647)
                    last_frame_url = generate_frame_image(
                        db=db_inner,
                        scene_obj=scene_obj,
                        frame_description=last_frame_prompt,
                        frame_shot_type=scene_obj.last_frame_shot_type,
                        frame_type='last',
                        user_id=user_id,
                        style=style,
                        resolution=resolution,
                        seed=last_seed,
                        use_advanced=use_advanced
                    )
                
                return scene_id, first_frame_url, last_frame_url, seed
            except Exception as e:
                logger.error(f"Error processing scene {scene_id}: {e}", exc_info=True)
                return scene_id, None, None, seed
            finally:
                db_inner.close()

        # Execute
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
            future_to_scene = {}
            for scene in scenes_to_process:
                seed = random.randint(0, 2147483647)
                future = executor.submit(
                    process_scene, 
                    scene.id, 
                    scene.first_frame_description, 
                    scene.last_frame_description, 
                    str(user_id), 
                    use_advanced_generation, 
                    seed, 
                    frame_type
                )
                future_to_scene[future] = scene
            
            first_frame_results = {}
            last_frame_results = {}
            seeds = {}
            for future in concurrent.futures.as_completed(future_to_scene):
                scene_id, first_frame_url, last_frame_url, used_seed = future.result()
                first_frame_results[scene_id] = first_frame_url
                last_frame_results[scene_id] = last_frame_url
                seeds[scene_id] = used_seed

        # Update database based on frame_type
        for scene in scenes_to_process:
            first_frame_url = first_frame_results.get(scene.id)
            last_frame_url = last_frame_results.get(scene.id)
            
            success = False
            if frame_type == 'first':
                if first_frame_url:
                    scene.first_frame_image_url = first_frame_url
                    scene.image_url = first_frame_url  # Update image_url to point to first frame
                    success = True
            elif frame_type == 'last':
                if last_frame_url:
                    scene.last_frame_image_url = last_frame_url
                    success = True
            else:
                # Both frames
                if first_frame_url and last_frame_url:
                    scene.first_frame_image_url = first_frame_url
                    scene.last_frame_image_url = last_frame_url
                    scene.image_url = first_frame_url  # Update image_url to point to first frame
                    success = True
            
            if success:
                scene.image_status = "done"
                scene.image_seed = seeds.get(scene.id)
                generated_count += 1
            else:
                scene.image_status = "failed"
            db.add(scene)
            
        db.commit()
        logger.info(f"Generated {generated_count} images for project {project_id}")

    except Exception as e:
        logger.error(f"Error in generate_scenes_images: {e}", exc_info=True)
    finally:
        db.close()
