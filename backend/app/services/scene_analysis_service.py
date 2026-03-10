import json
import logging
import time
from difflib import SequenceMatcher
from typing import List, Optional, Tuple, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.models.asset import Asset, AssetTag
from app.models.user import User
from app.services.llm_service import call_llm_json, call_llm_text
from app.core.config import settings

logger = logging.getLogger(__name__)

class SceneAnalysisService:
    _cache: Dict[str, Tuple[float, List[Dict]]] = {} # Key: user_id, Value: (timestamp, asset_data_list)
    CACHE_TTL = 300 # 5 minutes

    # Keywords to remove from asset prompt to avoid contaminating scene background
    KEYWORDS_TO_REMOVE = [
        "standing", "sitting", "running", "walking", "jumping", "sleeping", "lying",
        "pose", "gesture", "action", "looking",
        "站立", "坐着", "奔跑", "跑步", "行走", "跳跃", "睡觉", "躺着",
        "姿势", "动作", "看向",
        # Background
        "background", "white background", "simple background",
        "背景", "白底", "纯色", "纯白", "无复杂背景", "白色背景"
    ]

    @staticmethod
    def clean_asset_prompt(prompt: str) -> str:
        """
        Physically remove action and background keywords from asset prompt.
        """
        if not prompt:
            return ""
            
        cleaned = prompt
        import re
        for kw in SceneAnalysisService.KEYWORDS_TO_REMOVE:
            # Case insensitive replacement
            pattern = re.compile(re.escape(kw), re.IGNORECASE)
            cleaned = pattern.sub("", cleaned)
        
        # Clean up commas and spaces
        cleaned = re.sub(r',\s*,', ',', cleaned)
        cleaned = re.sub(r'^\s*,\s*', '', cleaned)
        cleaned = re.sub(r'\s*,\s*$', '', cleaned)
        return cleaned.strip()

    @staticmethod
    def invalidate_user_cache(user_id: str):
        """
        Invalidate the asset cache for a specific user.
        Call this when assets or tags are modified.
        """
        if user_id in SceneAnalysisService._cache:
            del SceneAnalysisService._cache[user_id]
            logger.info(f"Invalidated asset cache for user {user_id}")

    @staticmethod
    def _get_user_assets_cached(db: Session, user_id: str) -> List[Dict]:
        now = time.time()
        if user_id in SceneAnalysisService._cache:
            ts, data = SceneAnalysisService._cache[user_id]
            if now - ts < SceneAnalysisService.CACHE_TTL:
                return data
        
        # Fetch assets with eager loading of tags would be better, but loop is fine for now
        assets = db.query(Asset).filter(Asset.user_id == user_id).all()
        
        asset_data = []
        for asset in assets:
            tags = {t.text.lower() for t in asset.tags}
            asset_data.append({
                "id": asset.id,
                "tags": tags,
                "prompt": asset.prompt,
                "image_url": asset.image_url,
                "category": asset.category,
                "asset_type": asset.asset_type
            })
        
        SceneAnalysisService._cache[user_id] = (now, asset_data)
        return asset_data

    @staticmethod
    def analyze_scene_description(description: str, character_name_hint: str = None) -> Dict[str, Any]:
        """
        Analyze scene description to extract character info, actions, and environment.
        """
        hint_prompt = ""
        if character_name_hint:
             hint_prompt = f"Note: The character name is likely '{character_name_hint}'."

        system_prompt = (
            "You are an expert AI art director. Analyze the given scene description.\n"
            "Return a JSON object with the following fields:\n"
            "- has_character (bool): True if any character is present.\n"
            "- character_tags (list[str]): List of ONLY the character's NAME or MAIN ROLE (e.g. 'Shang Yang', 'King'). Do NOT include adjectives, actions, or emotions. Return in the SAME LANGUAGE as input.\n"
            "- action_description (str): The specific action being performed (e.g., 'running', 'smiling').\n"
            "- environment_description (str): The background/environment description.\n"
            "- character_description (str): The full description of the character(s) appearance.\n"
            "Ensure 'action_description' contains NO physical appearance details, only movement/pose.\n"
            "Ensure 'character_description' contains NO action details, only physical appearance.\n"
            f"{hint_prompt}"
        )
        
        try:
            result = call_llm_json(system_prompt, description)
            return result
        except Exception as e:
            logger.error(f"Scene analysis failed: {e}")
            # Fallback: assume no character or simple parse
            return {
                "has_character": False,
                "character_tags": [],
                "action_description": description,
                "environment_description": "",
                "character_description": ""
            }

    @staticmethod
    def find_best_matching_asset(
        db: Session, 
        user_id: str, 
        character_tags: List[str], 
        threshold: float = 0.6,
        category_name: str | None = None,
        asset_type: str | None = None,
        prefer_front_full: bool = False
    ) -> Optional[Tuple[Any, float]]:
        """
        Find the best matching asset from the user's library based on tags.
        Only matches if the tag exists in the asset's tags (exact or case-insensitive match).
        
        Args:
            db: Database session
            user_id: User ID
            character_tags: List of tags to match
            threshold: Minimum match score (default 0.6)
            category_name: Optional category filter
            asset_type: Optional asset type filter ('character', 'scene', 'prop')
            prefer_front_full: If True, prioritize assets with '正面全身' in prompt (for character type)
        """
        if not character_tags:
            return None

        # Use cached assets
        assets_data = SceneAnalysisService._get_user_assets_cached(db, user_id)
        
        # Filter by asset_type if provided
        if asset_type:
            assets_data = [a for a in assets_data if a.get('asset_type') == asset_type]
            if not assets_data:
                logger.info(f"No assets found with type '{asset_type}'")
                return None
        
        # Filter by category if provided
        if category_name:
            assets_data = [a for a in assets_data if a.get('category') == category_name]
            if not assets_data:
                logger.info(f"No assets found in category '{category_name}'")
                return None
        
        best_match = None
        best_score = 0.0
        
        target_tags = [t.lower() for t in character_tags]
        
        # First pass: find all assets that meet the threshold
        matching_assets = []
        
        for asset in assets_data:
            # Get asset tags
            asset_tags = asset['tags'] # Set of strings
            
            matched_count = 0
            for t_tag in target_tags:
                # Strictly match only tags
                if t_tag in asset_tags:
                    matched_count += 1
            
            if len(target_tags) > 0:
                score = matched_count / len(target_tags)
            else:
                score = 0
            
            if score >= threshold:
                matching_assets.append((asset, score))
        
        if not matching_assets:
            return None
        
        # If prefer_front_full is True and asset_type is character, prioritize front_full view
        if prefer_front_full and asset_type == 'character':
            # Sort by: 1. Has '正面全身' in prompt, 2. Score
            matching_assets.sort(
                key=lambda x: (
                    '正面全身' in x[0].get('prompt', ''),
                    x[1]
                ),
                reverse=True
            )
            best_match, best_score = matching_assets[0]
            if '正面全身' in best_match.get('prompt', ''):
                logger.info(f"Selected front_full view asset {best_match['id']} for character")
        else:
            # Just get the highest score match
            best_match, best_score = max(matching_assets, key=lambda x: x[1])
        
        # Convert dict to object for compatibility
        from types import SimpleNamespace
        return SimpleNamespace(**best_match), best_score

    @staticmethod
    def extract_features_from_asset(asset: Asset) -> Dict[str, str]:
        """
        Extract standardized feature parameters from asset.
        """
        # In a real VLM scenario, we would analyze the image.
        # Here, we parse the asset's prompt or tags.
        # We'll assume the prompt is comma separated or descriptive.
        
        # Simple heuristic extraction
        prompt = asset.prompt
        features = {
            "full_description": prompt,
            "face": "",
            "clothing": "",
            "body": "",
            "other": ""
        }
        
        # This is a placeholder for "Standardized Extraction Interface"
        # We just return the prompt as the source of truth for now, 
        # as separating "Face" from "Clothing" without an LLM/NLP parser is brittle.
        # But we can try to find keywords.
        
        return features

    @staticmethod
    def extract_character_features(description: str, user: Optional[User] = None) -> str:
        """
        Extract ONLY the physical character features from a description, 
        stripping away background, action, and style.
        """
        system_prompt = (
            "You are a precise data extractor. Your task is to extract ONLY the physical appearance of the character from the input text.\n"
            "Rules:\n"
            "1. KEEP: Face (eyes, mouth, nose, skin), hair (color, style, length), clothing (outfit, accessories, shoes, colors), body type, age, gender.\n"
            "2. REMOVE: All background/environment info (e.g. 'in a forest', 'white background').\n"
            "3. REMOVE: All actions/poses (e.g. 'running', 'standing', 'looking back').\n"
            "4. REMOVE: All artistic style keywords (e.g. 'Q-version', '3D render', 'cinematic lighting').\n"
            "5. OUTPUT: Return a comprehensive description of physical traits in the SAME LANGUAGE as the input. DO NOT SUMMARIZE. Copy detailed adjectives verbatim.\n"
        )
        
        # Pre-clean the description to remove obvious background keywords
        cleaned_desc = SceneAnalysisService.clean_asset_prompt(description)
        
        try:
            return call_llm_text(system_prompt, cleaned_desc, user=user)
        except Exception as e:
            logger.error(f"Feature extraction failed: {e}")
            return cleaned_desc # Fallback to cleaned description

    @staticmethod
    def combine_features_with_style(
        asset_features: Dict[str, str], 
        action_desc: str, 
        env_desc: str,
        style: str | None = None
    ) -> str:
        """
        Combine features and action with enforced style.
        Priority: Style > Face > Clothes > Body > Others
        
        Conflict Detection:
        1. Remove pose/action related words from asset features.
        2. Remove background related words from asset features.
        3. Remove realistic style related words from asset features to avoid conflict with Q-version.
        """
        # Default style if not provided
        if not style:
            style = settings.default_art_style

        # Base: Asset's visual description (Features)
        base_features = asset_features["full_description"]
        
        # 1. Clean Feature Description using shared logic
        cleaned_features = SceneAnalysisService.clean_asset_prompt(base_features)
        
        # 2. Construct Final Prompt
        # Structure: Style, Character Features, Action, Environment
        final_prompt = f"{style}, {cleaned_features}, {action_desc}, {env_desc}"
        
        return final_prompt

    @staticmethod
    def merge_asset_into_scene_prompt(
        scene_description: str, 
        asset_description: str, 
        shot_type: str = "medium shot",
        style: str | None = None,
        user: Optional[User] = None
    ) -> str:
        """
        Merge asset character features into scene description using LLM.
        Retains scene action/environment, injects asset appearance.
        """
        # Default style if not provided
        if not style:
            style = settings.default_art_style

        # CRITICAL: Clean asset description to remove background/action noise
        # This prevents "white background" from leaking into the scene
        cleaned_asset_desc = SceneAnalysisService.clean_asset_prompt(asset_description)

        system_prompt = (
            "You are an expert AI art director. Your task is to generate a highly accurate image generation prompt by merging a [Scene Description] and an [Character Reference].\n"
            "Rules:\n"
            "1. MASTER STRUCTURE (NARRATIVE): The [Scene Description] is the ABSOLUTE TRUTH for:\n"
            "   - Character's ACTION (running, sleeping, fighting, hand gestures)\n"
            "   - Character's EXPRESSION (happy, angry, crying, serious)\n"
            "   - Environment & Background (forest, room, space)\n"
            "   - Lighting & Atmosphere (dark, sunny, cinematic)\n"
            "   - Props & Objects\n"
            "2. VISUAL DNA (CONSISTENCY): The [Character Reference] is the source for physical traits. YOU MUST STRICTLY ADHERE TO IT:\n"
            "   - GENDER PRIORITY: IF [Scene Description] EXPLICITLY mentions gender (e.g. 'man', 'male', 'boy', 'woman', 'female', 'girl'), THIS IS A CORRECTION. YOU MUST USE THE GENDER FROM [Scene Description]. Otherwise, use the gender from [Character Reference].\n"
            "   - GENDER TAGS: You MUST include strong gender tags (e.g., '1boy, male' OR '1girl, female') at the beginning of the character description.\n"
            "   - FACE: Use the EXACT eyes, nose, mouth, skin tone from [Character Reference].\n"
            "   - HAIRSTYLE: Use the EXACT hair color, length, and style from [Character Reference].\n"
            "   - CLOTHING: Use the EXACT outfit, colors, and accessories from [Character Reference]. IGNORE any clothing description in [Scene Description] unless it explicitly says 'wearing a disguise'.\n"
            "   - BODY TYPE: Use the body type from [Character Reference].\n"
            "   - YOU MUST IGNORE any physical description (hair, clothes, face) in the [Scene Description] if it conflicts with the [Character Reference], UNLESS it is a gender correction.\n"
            "3. SYNTHESIS ALGORITHM:\n"
            "   - Step 1: Determine GENDER. Check [Scene Description] for explicit gender overrides. If none, use [Character Reference].\n"
            "   - Step 2: Extract 'Visual DNA' from [Character Reference]. COPY ALL ADJECTIVES AND DETAILS VERBATIM. DO NOT SUMMARIZE. DO NOT CHANGE COLORS.\n"
            "   - Step 3: Extract 'Narrative Context' from [Scene Description].\n"
            "   - Step 4: Combine them into the 'Target Composition'.\n"
            "4. CONFLICT RESOLUTION:\n"
            "   - IF [Scene Description] specifies an action/expression -> USE IT.\n"
            "   - IF [Character Reference] has a conflicting pose/expression -> IGNORE IT.\n"
            "   - IF [Scene Description] is silent on expression -> Use 'neutral' or infer from action.\n"
            "   - IF [Scene Description] describes clothing -> OVERRIDE IT with [Character Reference] clothing (Reference is King).\n"
            "   - IF [Scene Description] EXPLICITLY specifies gender -> OVERRIDE [Character Reference] gender. This is a user correction.\n"
            "   - IF [Scene Description] is silent on gender -> Use [Character Reference] gender.\n"
            "5. COMPOSITION & SCALE:\n"
            "   - Adhere to the requested Shot Type: {shot_type}\n"
            "   - FORCED STYLE: {style}\n"
            "6. FINAL FORMAT:\n"
            "   [Style] -> [Shot Type] -> [GENDER TAGS: 1boy/1girl, male/female] + [Character Visual DNA (Face + Hair + Clothes)] + [Expression] + [Action] -> [Environment & Props] -> [Lighting]\n"
            "   - IMPORTANT: The [Style] section MUST strictly use the FORCED STYLE provided above.\n"
            "   Example: 'Q-version, 3D render, close-up, cute boy with red hat and blue jacket (DNA) crying loudly (Expression) holding a broken toy (Action), in a messy bedroom (Env), dim lighting'\n"
            "7. OUTPUT: Return ONLY the final merged prompt string. No explanations.\n"
            "8. LANGUAGE: The output prompt should be in the same language as the [Scene Description].\n"
            "9. TEXT RULES: IF [Scene Description] requires text, use format 'text \"content\", simplified chinese text'. DO NOT allow traditional chinese or misspellings."
        )
        
        user_content = f"[Scene Description]: {scene_description}\n[Character Reference]: {cleaned_asset_desc}\n[Shot Type]: {shot_type}\n[Style]: {style}"
        
        try:
            return call_llm_text(system_prompt, user_content, user=user)
        except Exception as e:
            logger.error(f"Failed to merge prompts: {e}")
            # Fallback to simple concatenation if LLM fails
            return f"{style}, {shot_type}, {cleaned_asset_desc}, {scene_description}"

