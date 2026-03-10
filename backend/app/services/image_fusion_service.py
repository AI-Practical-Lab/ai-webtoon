import logging
import time
import requests
from typing import Optional
from app.core.config import settings
from app.services.image_service import process_local_ref_img_to_base64
from app.models.user import User

logger = logging.getLogger(__name__)


def resolve_oss_url(url: str) -> str:
    """
    将 /oss 路径转换为完整的 MinIO URL
    """
    if url.startswith("/oss"):
        local_endpoint = settings.minio_endpoint
        if not local_endpoint.startswith("http"):
            local_endpoint = f"http://{local_endpoint}"
        return url.replace("/oss", local_endpoint, 1)
    return url


async def generate_image_fusion_prompt(
    fusion_requirement: str,
    asset_image_url: str,
    target_frame_url: str,
    frame_type: str,
    art_style: str,
    user: User = None
) -> str:
    """
    使用大模型生成图像融合提示词
    """
    try:
        # 读取提示词模板
        import os
        prompt_file = os.path.join(os.path.dirname(__file__), '..', 'core', 'image_fusion_prompt.md')
        with open(prompt_file, 'r', encoding='utf-8') as f:
            prompt_template = f.read()
        
        # 提取系统提示词和用户提示词模板
        system_prompt = ""
        user_template = ""
        
        lines = prompt_template.split('\n')
        in_system = False
        in_user = False
        system_lines = []
        user_lines = []
        
        for line in lines:
            if '## 系统提示词' in line:
                in_system = True
                in_user = False
                continue
            elif '## 用户提示词模板' in line:
                in_system = False
                in_user = True
                continue
            elif line.startswith('## '):
                in_system = False
                in_user = False
                continue
            
            if in_system:
                system_lines.append(line)
            elif in_user:
                user_lines.append(line)
        
        system_prompt = '\n'.join(system_lines).strip()
        user_template = '\n'.join(user_lines).strip()
        
        # 填充用户提示词
        user_prompt = user_template.format(
            fusion_requirement=fusion_requirement,
            asset_image_description="素材图像（待融合元素）",
            target_frame_description="目标帧图像（基础图像）",
            frame_type="首帧" if frame_type == 'first' else "尾帧",
            art_style=art_style
        )
        
        # 获取 API Key
        if user:
            api_key = user.dashscope_api_key
        else:
            api_key = None
        
        if not api_key:
            logger.warning("DashScope API Key not found")
            return f"{fusion_requirement}，{art_style}风格，高质量，细腻"
        
        # 调用大模型生成提示词
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json"
        }
        
        payload = {
            "model": settings.dashscope_script_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            "temperature": 0.7
        }
        
        response = requests.post(
            "https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation",
            headers=headers,
            json=payload,
            timeout=60
        )
        
        if response.status_code == 200:
            result = response.json()
            generated_prompt = result.get("output", {}).get("text", "").strip()
            if generated_prompt:
                logger.info(f"Generated fusion prompt: {generated_prompt[:100]}...")
                return generated_prompt
        
        # 如果生成失败，返回基础提示词
        logger.warning("Failed to generate fusion prompt, using basic prompt")
        return f"{fusion_requirement}，{art_style}风格，高质量，细腻"
        
    except Exception as e:
        logger.error(f"Error generating fusion prompt: {e}", exc_info=True)
        return f"{fusion_requirement}，{art_style}风格，高质量，细腻"


async def edit_image_via_bailian(
    base_image_url: str,
    ref_image_url: str,
    prompt: str,
    user: User = None
) -> Optional[str]:
    """
    使用通义万相进行图像编辑
    """
    # 获取 API Key
    if user:
        api_key = user.dashscope_api_key
    else:
        api_key = None
    
    if not api_key:
        logger.warning("DashScope API Key not found")
        return None
    
    try:
        # 转换 /oss 路径为完整 URL
        ref_image_url = resolve_oss_url(ref_image_url)
        base_image_url = resolve_oss_url(base_image_url)
        
        # 处理参考图像为base64
        ref_img_base64 = process_local_ref_img_to_base64(ref_image_url)
        if not ref_img_base64:
            logger.error("Failed to process reference image")
            return None
        
        # 处理基础图像为base64
        base_img_base64 = process_local_ref_img_to_base64(base_image_url)
        if not base_img_base64:
            logger.error("Failed to process base image")
            return None
        
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "X-DashScope-Async": "enable"
        }

        # 使用图生图模型（wan2.5-i2i-preview）
        # 按照官网API格式：images数组传入两张图片，prompt描述融合要求
        payload = {
            "model": "wan2.5-i2i-preview",
            "input": {
                "prompt": prompt,
                "images": [
                    ref_img_base64,   # 图1：素材图像（要融合的元素）
                    base_img_base64   # 图2：目标帧图像（基础画面）
                ]
            },
            "parameters": {
                "n": 1
            }
        }

        logger.info(f"Starting image fusion with prompt: {prompt[:100]}...")

        # 提交任务 - 使用图生图API端点
        response = requests.post(
            "https://dashscope.aliyuncs.com/api/v1/services/aigc/image2image/image-synthesis",
            headers=headers,
            json=payload,
            timeout=60
        )
        
        if response.status_code != 200:
            logger.error(f"Image edit API error: {response.status_code}, {response.text}")
            return None
        
        result = response.json()
        
        # 检查是否是异步任务
        if "output" in result and "task_id" in result["output"]:
            task_id = result["output"]["task_id"]
            logger.info(f"Image edit task submitted: {task_id}")
            
            # 轮询任务结果
            max_retries = 60
            for i in range(max_retries):
                time.sleep(3)  # 增加轮询间隔到3秒

                try:
                    task_response = requests.get(
                        f"https://dashscope.aliyuncs.com/api/v1/tasks/{task_id}",
                        headers={
                            "Authorization": f"Bearer {api_key}",
                            "Connection": "close"  # 防止SSL连接复用问题
                        },
                        timeout=30
                    )

                    if task_response.status_code == 200:
                        task_result = task_response.json()
                        task_status = task_result.get("output", {}).get("task_status")

                        if task_status == "SUCCEEDED":
                            image_url = task_result.get("output", {}).get("results", [{}])[0].get("url")
                            if image_url:
                                logger.info(f"Image fusion completed: {image_url}")
                                return image_url
                            else:
                                logger.error("No image URL in successful response")
                                return None
                        elif task_status == "FAILED":
                            error_msg = task_result.get("output", {}).get("message", "Unknown error")
                            logger.error(f"Image edit task failed: {error_msg}")
                            return None
                        # PENDING 或 RUNNING 继续轮询
                    else:
                        logger.error(f"Task query failed: {task_response.status_code}")
                except requests.exceptions.SSLError as e:
                    logger.warning(f"SSL error during task polling (retry {i+1}/{max_retries}): {e}")
                    continue
                except requests.exceptions.RequestException as e:
                    logger.warning(f"Request error during task polling (retry {i+1}/{max_retries}): {e}")
                    continue

            logger.error("Image edit task timeout")
            return None
        
        # 同步返回结果
        elif "output" in result and "results" in result["output"]:
            image_url = result["output"]["results"][0].get("url")
            if image_url:
                logger.info(f"Image fusion completed: {image_url}")
                return image_url
        
        logger.error(f"Unexpected response format: {result}")
        return None
        
    except Exception as e:
        logger.error(f"Error editing image: {e}", exc_info=True)
        return None
