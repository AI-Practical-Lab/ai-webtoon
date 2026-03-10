import json
import uuid
import logging
import os

from http import HTTPStatus

from dashscope import Generation
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.project import Project
from app.models.scene import Scene
from app.models.script import Script
from app.models.user import User

logger = logging.getLogger(__name__)


def load_prompt_template(file_path):
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()
    # 提取系统提示词和用户提示词
    lines = content.split('\n')
    system_prompt = []
    user_prompt = []
    current_section = None
    
    for line in lines:
        if line.strip() == '## 系统提示词':
            current_section = 'system'
        elif line.strip() == '## 用户提示词':
            current_section = 'user'
        elif line.strip().startswith('## '):
            current_section = None
        elif current_section and line.strip():
            if current_section == 'system':
                system_prompt.append(line)
            elif current_section == 'user':
                user_prompt.append(line)
    
    return '\n'.join(system_prompt), '\n'.join(user_prompt)


def generate_script_via_bailian(topic: str, style: str, duration: str, resolution: str = "960*1696", user: User = None) -> dict:
    # Use user selected style or default if not provided
    final_style = style or settings.default_art_style
    
    # 加载提示词模板
    prompt_file = os.path.join(os.path.dirname(__file__), '..', 'core', 'script_generation_prompt.md')
    system_template, user_template = load_prompt_template(prompt_file)
    
    # 替换变量
    shot_count = int(duration)  # duration 现在表示分镜数量
    system_prompt = system_template.format(
        final_style=final_style,
        resolution=resolution
    )
    user_prompt = user_template.format(
        topic=topic,
        shot_count=shot_count
    )
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
    
    logger.info(f"Generating script with model: {settings.dashscope_script_model}, resolution: {resolution}")
    
    # 获取 API Key
    if user:
        api_key = user.dashscope_api_key
    else:
        api_key = None
    
    if not api_key:
        raise ValueError("请先在设置中，配置DashScope API Key")
    
    response = Generation.call(
        model=settings.dashscope_script_model,
        messages=messages,
        result_format="message",
        api_key=api_key,
    )
    if response.status_code != HTTPStatus.OK:
        raise RuntimeError(str(response))
    content = response.output.choices[0]["message"]["content"]
    
    logger.info(f"Raw content length: {len(content)}, first 500 chars: {content[:500]}")
    
    # 检查原始内容中的控制字符
    control_chars = []
    for i, char in enumerate(content):
        if ord(char) < 32 and char not in '\t\n\r':
            control_chars.append((i, char, ord(char)))
    if control_chars:
        logger.warning(f"Found {len(control_chars)} control characters in raw content: {control_chars[:10]}")
    
    if "```json" in content:
        content = content.replace("```json", "").replace("```", "")
    elif "```" in content:
        content = content.replace("```", "")
    
    # 清理无效的控制字符（除了允许的空白字符）
    import re
    # 移除控制字符，但保留 \t \n \r
    content = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', content)
    
    # 替换中文引号为英文引号
    content = content.replace('"', '"').replace('"', '"').replace(''', "'").replace(''', "'")
    
    # 再次检查清理后的内容
    control_chars_after = []
    for i, char in enumerate(content):
        if ord(char) < 32 and char not in '\t\n\r':
            control_chars_after.append((i, char, ord(char)))
    if control_chars_after:
        logger.warning(f"Found {len(control_chars_after)} control characters after cleaning: {control_chars_after[:10]}")
    
    logger.info(f"Cleaned content length: {len(content)}, first 200 chars: {content[:200]}")
    
    # 尝试修复常见的 JSON 错误
    try:
        return json.loads(content)
    except json.JSONDecodeError as e:
        logger.error(f"JSON decode failed: {e}. Content length: {len(content)}")
        logger.error(f"Content around error position (char {e.pos}): {repr(content[max(0, e.pos-50):e.pos+50])}")
        # 尝试修复：如果是因为多余的字符在 JSON 之后
        try:
            json_end = content.rfind('}')
            if json_end != -1:
                content = content[:json_end+1]
                return json.loads(content)
        except:
            pass
        raise e


def create_script_and_scenes(db: Session, project: Project, script_data: dict) -> Script:
    # script_data expects {'video_meta': ..., 'shots': ...}
    
    # 定义允许的景别列表
    allowed_shot_types = ["全景", "中景", "近景", "特写"]
    # 定义允许的运镜列表
    allowed_camera_movements = ["推镜头", "拉镜头", "左平移", "右平移", "上下摇镜头", "左右摇镜头", "跟镜头", "固定镜头"]
        
    # Extract data
    video_meta = script_data.get("video_meta", {})
    shots = script_data.get("shots", [])
    if not shots and isinstance(script_data, list): # Fallback for old list format
        shots = script_data
        script_data = {"video_meta": {}, "shots": shots}

    # Generate content summary for Script model
    script_text = "\n".join(shot.get("subtitle", "") or shot.get("narration", "") for shot in shots)
    
    # Save script with structure_json containing full data
    script = Script(
        project_id=project.id, 
        user_id=project.user_id, 
        title=project.title,
        content=script_text, 
        structure_json=script_data
    )
    db.add(script)
    
    # Delete existing scenes
    db.query(Scene).filter(Scene.project_id == project.id).delete()
    
    # Limit scenes to 15 (Dynamic range 6-15)
    if len(shots) > 15:
        shots = shots[:15]

    scenes: list[Scene] = []
    for index, shot in enumerate(shots, start=1):
        # Handle both new and old format keys if necessary, or just new
        narration = shot.get("subtitle", "") or shot.get("narration", "") or " "
        visual = shot.get("image_prompt", "") or shot.get("visual_description", "")
        
        # Force 5 seconds duration as per requirement
        forced_duration = 5.0
        
        # 确保运镜在允许的列表中
        camera_movement = shot.get("camera_movement", "推镜头")
        if camera_movement not in allowed_camera_movements:
            camera_movement = "推镜头"
        
        # 确保首帧和尾帧景别在允许的列表中
        first_frame_shot_type = shot.get("first_frame_shot_type", "中景")
        if first_frame_shot_type not in allowed_shot_types:
            first_frame_shot_type = "中景"
        
        last_frame_shot_type = shot.get("last_frame_shot_type", "中景")
        if last_frame_shot_type not in allowed_shot_types:
            last_frame_shot_type = "中景"
        
        scene = Scene(
            id=uuid.uuid4(),
            project_id=project.id,
            sequence_order=index,
            narration_text=narration,
            subtitle_text=shot.get("subtitle", "") or narration,
            visual_prompt=visual,
            visual_negative_prompt="低分辨率，低画质，肢体畸形，手指畸形，画面过饱和，蜡像感，人脸无细节，过度光滑，画面具有AI感。构图混乱，淫秽。文字模糊，扭曲，错别字，乱码。",
            image_status="pending",
            visual_effect=shot.get("visual_effect"),
            shot_duration=forced_duration,
            camera_movement=camera_movement,
            frame_description=shot.get("frame_description"),
            first_frame_description=shot.get("first_frame_description"),
            first_frame_shot_type=first_frame_shot_type,
            last_frame_description=shot.get("last_frame_description"),
            last_frame_shot_type=last_frame_shot_type
        )
        
        scenes.append(scene)
        db.add(scene)
    
    db.commit()
    db.refresh(script)
    return script
