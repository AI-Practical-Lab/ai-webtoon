import os
import logging
from typing import Optional
from app.core.config import settings

logger = logging.getLogger(__name__)

# Cache for prompt templates
_prompt_cache = {}

def load_prompt_template(prompt_name: str) -> str:
    """Load a prompt template from the core directory."""
    if prompt_name in _prompt_cache:
        return _prompt_cache[prompt_name]
    
    # Get the directory of this file
    current_dir = os.path.dirname(os.path.abspath(__file__))
    core_dir = os.path.join(os.path.dirname(current_dir), "core")
    
    file_path = os.path.join(core_dir, f"{prompt_name}.md")
    
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
            _prompt_cache[prompt_name] = content
            return content
    except FileNotFoundError:
        logger.error(f"Prompt template not found: {file_path}")
        raise
    except Exception as e:
        logger.error(f"Error loading prompt template {prompt_name}: {e}")
        raise


def build_scene_frame_prompt(
    frame_type: str,
    style: str,
    frame_description: str,
    shot_type: str,
    character_info: str,
    visual_effect: Optional[str] = None,
    use_reference: bool = False,
    scene_frame_description: Optional[str] = None
) -> str:
    """
    Build a prompt for scene frame image generation using the template.
    
    Args:
        frame_type: 'first' or 'last'
        style: Art style (e.g., 'Q版国风', '3D皮克斯')
        frame_description: Frame description (contains all visual elements including lighting, environment, atmosphere)
        shot_type: Shot type (全景/中景/近景/特写)
        character_info: Character information
        visual_effect: Visual effect description
        use_reference: Whether to use a reference image for character consistency
        scene_frame_description: General scene frame description
    
    Returns:
        The generated prompt string
    """
    try:
        # Load the template
        template = load_prompt_template("scene_frame_image_generation_prompt")
        
        # Extract the system prompt (between ## 系统提示词 and ## 用户提示词模板)
        system_start = template.find("## 系统提示词")
        system_end = template.find("## 用户提示词模板")
        
        if system_start == -1 or system_end == -1:
            logger.warning("Could not find system prompt section in template, using fallback")
            return _build_fallback_prompt(
                style, frame_description, shot_type, character_info,
                camera_movement, visual_effect
            )
        
        system_prompt = template[system_start:system_end].strip()
        
        # Build the user prompt by replacing placeholders
        frame_type_text = "首帧" if frame_type == "first" else "尾帧"
        
        # Build character info text
        char_text = character_info if character_info else "无"
        
        # Build the final prompt
        # We use a simple approach: combine style with the frame description and other elements
        prompt_parts = [style]
        
        # Add frame description (contains all visual elements)
        if frame_description:
            prompt_parts.append(frame_description)
        
        # Add scene frame description if available
        if scene_frame_description and scene_frame_description != frame_description:
            prompt_parts.append(scene_frame_description)
        
        # Add character info if not already in description
        if character_info and character_info not in frame_description:
            prompt_parts.append(character_info)
        
        # Add visual effect
        if visual_effect:
            prompt_parts.append(f"特效: {visual_effect}")
        
        # Add shot type hint
        shot_type_hints = {
            "全景": "full body shot, wide angle",
            "中景": "medium shot, knee up",
            "近景": "close up, chest up",
            "特写": "extreme close up, face detail"
        }
        if shot_type and shot_type in shot_type_hints:
            prompt_parts.append(shot_type_hints[shot_type])
        
        # Add quality enhancement
        prompt_parts.extend([
            "high quality",
            "detailed",
            "masterpiece",
            "best quality"
        ])
        
        # Add reference image consistency prompt if using reference
        if use_reference:
            prompt_parts.extend([
                "based on reference image",
                "character must be 90% similar to reference",
                "same character appearance",
                "same character features",
                "consistent character design",
                "maintain character identity"
            ])
        
        final_prompt = ", ".join(prompt_parts)
        
        logger.info(f"Built prompt for {frame_type} frame: {final_prompt[:100]}...")
        return final_prompt
        
    except Exception as e:
        logger.error(f"Error building scene frame prompt: {e}")
        # Fallback to simple prompt
        return _build_fallback_prompt(
            style, frame_description, shot_type, character_info,
            visual_effect
        )


def _build_fallback_prompt(
    style: str,
    frame_description: str,
    shot_type: str,
    character_info: str,
    visual_effect: Optional[str] = None,
    use_reference: bool = False,
    scene_frame_description: Optional[str] = None
) -> str:
    """Build a fallback prompt when template loading fails."""
    prompt_parts = [style]
    
    if frame_description:
        prompt_parts.append(frame_description)
    
    # Add scene frame description if available
    if scene_frame_description and scene_frame_description != frame_description:
        prompt_parts.append(scene_frame_description)
    
    if character_info:
        prompt_parts.append(character_info)
    
    if visual_effect:
        prompt_parts.append(f"effect: {visual_effect}")
    
    prompt_parts.extend(["high quality", "detailed", "masterpiece"])
    
    # Add reference image consistency prompt if using reference
    if use_reference:
        prompt_parts.extend([
            "based on reference image",
            "character must be 90% similar to reference",
            "same character appearance",
            "same character features"
        ])
    
    return ", ".join(prompt_parts)


def build_asset_generation_prompt(
    asset_type: str,
    user_prompt: str,
    art_style: str,
    character_details: Optional[dict] = None,
    view_type: Optional[str] = None
) -> str:
    """
    Build a prompt for asset image generation using the template.
    
    Args:
        asset_type: Type of asset ('character', 'scene', 'prop')
        user_prompt: User's description of the asset
        art_style: Art style to apply
        character_details: Character details dict (for character type)
        view_type: View type for character (front_full, head_shot, back_full, side_full)
    
    Returns:
        The enhanced prompt string for image generation
    """
    try:
        # Load the template
        template = load_prompt_template("asset_generation_prompt")
        
        # Extract the system prompt section to understand the rules
        system_start = template.find("## 系统提示词")
        user_start = template.find("## 用户提示词")
        
        if system_start == -1 or user_start == -1:
            logger.warning("Could not find prompt sections in template, using fallback")
            return _build_fallback_asset_prompt(asset_type, user_prompt, art_style, character_details, view_type)
        
        # Build enhanced prompt based on asset type
        if asset_type == "character" and character_details:
            # Character with multi-view support
            enhanced_prompt = _build_character_multi_view_prompt(art_style, character_details, view_type)
        elif asset_type == "character":
            # Character: white background, full body, standing pose (backward compatible)
            enhanced_prompt = f"{art_style}, {user_prompt}, 白底, 纯色背景, 无复杂背景, 人物立绘, 全身照"
        elif asset_type == "scene":
            # Scene: high quality environment, cinematic lighting
            enhanced_prompt = f"{art_style}, {user_prompt}, 高质量场景, 电影级光影, 细腻纹理, 氛围感强"
        elif asset_type == "prop":
            # Prop: high quality object, detailed material, product photography style
            enhanced_prompt = f"{art_style}, {user_prompt}, 高质量道具, 细腻材质, 立体感强, 专业产品摄影"
        else:
            # Default fallback
            enhanced_prompt = f"{art_style}, {user_prompt}"
        
        logger.info(f"Built asset prompt for type '{asset_type}': {enhanced_prompt[:100]}...")
        return enhanced_prompt
        
    except Exception as e:
        logger.error(f"Error building asset generation prompt: {e}")
        return _build_fallback_asset_prompt(asset_type, user_prompt, art_style, character_details, view_type)


def _build_character_multi_view_prompt(
    art_style: str,
    character_details: dict,
    view_type: Optional[str] = None
) -> str:
    """
    Build a multi-view prompt for character generation.
    
    Args:
        art_style: Art style to apply
        character_details: Dict containing character details
        view_type: View type (front_full, head_shot, back_full, side_full)
    
    Returns:
        The enhanced prompt string for image generation
    """
    # Part 1: System prefix
    system_prefix = "高品质，高清，干净线条，平涂配色，同一个人物，外貌不变，服装不变，发型不变，白色背景"
    
    # Part 2: Character details from user input
    details_parts = [
        character_details.get("gender", ""),
        character_details.get("age", ""),
        character_details.get("appearance", ""),
        character_details.get("hairstyle", ""),
        character_details.get("clothing", ""),
        character_details.get("temperament", ""),
        character_details.get("expression", ""),
        character_details.get("body_type", "")
    ]
    character_details_string = "，".join([part for part in details_parts if part])
    
    # Part 3: View-specific suffix
    view_suffixes = {
        "front_full": "全身像，正面视角，正面对着观众，站姿端正，双手自然下摆，front view, full body",
        "head_shot": "头部特写，正面视角，脸部特写，直视镜头，headshot, close up, face detail",
        "back_full": "全身像，背面视角，背对观众，背部细节完整，双手自然下摆，back view, rear view, from behind",
        "side_full": "全身像，侧面视角，侧面对着观众，轮廓清晰，侧脸完整，side view, profile view, from side"
    }
    view_suffix = view_suffixes.get(view_type, view_suffixes.get("front_full", ""))
    
    # Combine all parts
    enhanced_prompt = f"{art_style}, {system_prefix}, {character_details_string}, {view_suffix}"
    
    logger.info(f"=== Character Multi-View Prompt Builder ===")
    logger.info(f"Art Style: {art_style}")
    logger.info(f"View Type: {view_type}")
    logger.info(f"Character Details: {character_details}")
    logger.info(f"Character Details String: {character_details_string}")
    logger.info(f"View Suffix: {view_suffix}")
    logger.info(f"Final Prompt: {enhanced_prompt}")
    
    return enhanced_prompt


def _build_fallback_asset_prompt(
    asset_type: str,
    user_prompt: str,
    art_style: str,
    character_details: Optional[dict] = None,
    view_type: Optional[str] = None
) -> str:
    """Build a fallback prompt when template loading fails."""
    if asset_type == "character" and character_details:
        return _build_character_multi_view_prompt(art_style, character_details, view_type)
    elif asset_type == "character":
        return f"{art_style}, {user_prompt}, 白底, 纯色背景, 无复杂背景, 人物立绘, 全身照"
    elif asset_type == "scene":
        return f"{art_style}, {user_prompt}, 高质量场景, 电影级光影, 细腻纹理, 氛围感强"
    elif asset_type == "prop":
        return f"{art_style}, {user_prompt}, 高质量道具, 细腻材质, 立体感强, 专业产品摄影"
    else:
        return f"{art_style}, {user_prompt}"
