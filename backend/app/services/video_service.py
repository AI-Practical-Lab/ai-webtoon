import os
import time
import json
import logging
import tempfile
import subprocess
import requests
import uuid
from http import HTTPStatus
from typing import Optional, List
from urllib.parse import urlparse
from app.core.config import settings
from app.services.storage_service import StorageService
from app.services.dashscope_service import get_dashscope_upload_policy, upload_file_to_oss
import dashscope
from dashscope import VideoSynthesis
import socket

logger = logging.getLogger(__name__)

# Define a filter to suppress specific DashScope SSL errors
class DashScopeSSLErrorFilter(logging.Filter):
    def filter(self, record):
        # Filter out SSLError logs from dashscope (e.g. UNEXPECTED_EOF_WHILE_READING)
        msg = record.getMessage()
        if "SSLError" in msg and "UNEXPECTED_EOF_WHILE_READING" in msg:
            return False
        return True

# Suppress DashScope SDK info logs to avoid "RUNNING" spam
dashscope_logger = logging.getLogger("dashscope")
dashscope_logger.setLevel(logging.WARNING)
dashscope_logger.addFilter(DashScopeSSLErrorFilter())

# Check if 'minio' host is resolvable to decide whether to rewrite URLs
try:
    socket.gethostbyname("minio")
    HAS_MINIO_DNS = True
    logger.info("MinIO DNS resolution confirmed: Internal URL rewriting enabled.")
except socket.error:
    HAS_MINIO_DNS = False
    logger.info("MinIO DNS resolution failed: Internal URL rewriting disabled.")

def load_prompt_template(prompt_name: str) -> str:
    """Load a prompt template from the core directory."""
    # Get the directory of this file
    current_dir = os.path.dirname(os.path.abspath(__file__))
    core_dir = os.path.join(os.path.dirname(current_dir), "core")
    
    file_path = os.path.join(core_dir, f"{prompt_name}.md")
    
    if not os.path.exists(file_path):
        logger.error(f"Prompt template not found: {file_path}")
        return ""
    
    with open(file_path, 'r', encoding='utf-8') as f:
        return f.read()

def resolve_internal_url(url: str) -> str:
    """
    Resolve URL for internal access, handling relative paths and Docker network rewriting.
    """
    if not url:
        return url
        
    # Handle relative URLs starting with /oss/ (proxy path)
    # Convert /oss/bucket/key -> http://minio:9000/bucket/key
    if url.startswith("/oss/"):
        return f"http://{settings.minio_endpoint}{url[4:]}"
        
    # Handle other relative URLs (assume they are local paths if not starting with http)
    if not url.startswith("http"):
        # This might be a raw file path or other relative path
        return url

    # Handle internal MinIO URLs by replacing host if needed
    try:
        parsed = urlparse(url)
        if parsed.port in [9000, 9002, 9003] and HAS_MINIO_DNS:
            new_netloc = "minio:9000"
            return url.replace(parsed.netloc, new_netloc)
    except:
        pass
        
    return url

def download_file_to_temp(url: str, suffix: str = None) -> Optional[str]:
    try:
        target_url = resolve_internal_url(url)
        if target_url != url:
            logger.info(f"Resolved URL for download: {url} -> {target_url}")
        else:
            logger.info(f"Downloading video from: {target_url}")

        resp = requests.get(target_url, timeout=60, stream=True)
        resp.raise_for_status()
        
        if not suffix:
            parsed_path = urlparse(url).path
            suffix = os.path.splitext(parsed_path)[1]
            if not suffix:
                suffix = '.mp4'
            
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            for chunk in resp.iter_content(chunk_size=8192):
                tmp.write(chunk)
            return tmp.name
    except Exception as e:
        logger.error(f"Failed to download file from {url} (target: {target_url}): {e}")
        return None

def merge_scene_videos(video_urls: List[str], project_id: str) -> Optional[str]:
    """
    Download videos, merge them using ffmpeg, upload result to MinIO.
    """
    temp_files = []
    list_file_path = None
    output_path = None
    
    try:
        # 1. Download all videos
        for url in video_urls:
            path = download_file_to_temp(url)
            if path:
                temp_files.append(path)
            else:
                logger.error(f"Failed to download video: {url}")
                # Abort if any video fails? Or skip?
                # For consistency, abort.
                raise Exception(f"Failed to download video: {url}")
        
        if not temp_files:
            return None

        # 2. Create ffmpeg list file
        with tempfile.NamedTemporaryFile(mode='w', delete=False, suffix='.txt') as f:
            list_file_path = f.name
            for path in temp_files:
                # Escape path for ffmpeg
                safe_path = path.replace("'", "'\\''")
                f.write(f"file '{safe_path}'\n")
        
        # 3. Run ffmpeg
        output_filename = f"merged_{project_id}_{uuid.uuid4()}.mp4"
        output_path = os.path.join(tempfile.gettempdir(), output_filename)
        
        # ffmpeg -f concat -safe 0 -i list.txt -c copy output.mp4
        # Re-encoding might be safer if formats differ, but copy is faster.
        # Assuming same format from same model.
        cmd = [
            "ffmpeg", "-y", 
            "-f", "concat", 
            "-safe", "0", 
            "-i", list_file_path, 
            "-c", "copy", 
            output_path
        ]
        
        logger.info(f"Running ffmpeg merge: {' '.join(cmd)}")
        result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        
        if result.returncode != 0:
            logger.error(f"FFmpeg failed: {result.stderr.decode()}")
            raise Exception("FFmpeg merge failed")
            
        # 4. Upload to MinIO
        object_name = f"projects/{project_id}/{output_filename}"
        with open(output_path, "rb") as f:
            file_data = f.read()
        minio_url = StorageService.upload_file(file_data, object_name, content_type="video/mp4")
        
        return minio_url

    except Exception as e:
        logger.error(f"Merge videos failed: {e}", exc_info=True)
        return None
    finally:
        # Cleanup
        for p in temp_files:
            if os.path.exists(p):
                try:
                    os.unlink(p)
                except:
                    pass
        if list_file_path and os.path.exists(list_file_path):
            try:
                os.unlink(list_file_path)
            except:
                pass
        if output_path and os.path.exists(output_path):
            try:
                os.unlink(output_path)
            except:
                pass

import mimetypes
import base64

def prepare_local_image_file(url: str) -> Optional[str]:
    """
    Download image from URL (handling local MinIO), convert to JPEG,
    save to a temporary file, and return the absolute path.
    Used for DashScope SDK local file upload.
    """
    try:
        target_url = resolve_internal_url(url)
        if target_url != url:
            logger.info(f"Resolved image URL for internal access: {url} -> {target_url}")
            
        # Download
        resp = requests.get(target_url, timeout=30)
        resp.raise_for_status()
        
        # Process Image (Resize & Convert)
        from PIL import Image
        import io
        
        img = Image.open(io.BytesIO(resp.content))
        
        # Convert to RGB (Strip Alpha) - Critical for Video Models
        if img.mode in ('RGBA', 'P'):
            img = img.convert('RGB')
            
        # Resize if too large (e.g. > 1920)
        max_dim = 1920
        if max(img.width, img.height) > max_dim:
            img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
            
        # Save to temp file
        # We use a named temporary file but keep it closed so SDK can open it
        with tempfile.NamedTemporaryFile(delete=False, suffix=".jpg") as tmp:
            img.save(tmp, format='JPEG', quality=95)
            tmp_path = tmp.name
            
        logger.info(f"Prepared local image file: {tmp_path}")
        return tmp_path

    except Exception as e:
        logger.error(f"Failed to prepare local image file from {url}: {e}")
        return None

from app.models.user import User

def generate_video_via_bailian(
    image_url: str, 
    frame_description: str = None,
    visual_effect: str = None,
    shot_duration: float = None,
    camera_movement: str = None,
    user: User = None
) -> Optional[str]:
    """
    Generate video from image using Aliyun DashScope SDK.
    Uses local file path to allow SDK to handle upload (solving private network issue).
    """
    # 获取 API Key
    # 注意：现在所有用户调用大模型读取的 KEY 都是用户模型中添加的 dashscope_api_key 字段
    if user:
        # 所有用户都只能使用自己配置的 KEY
        api_key = user.dashscope_api_key
    else:
        # 未登录用户无法使用服务
        api_key = None
    
    if not api_key:
        # 管理员用户也必须配置 API Key，从系统管理-模型设置中配置
        raise ValueError("请先在设置中，配置DashScope API Key")
    
    # Configure SDK
    dashscope.api_key = api_key
    
    local_img_path = None
    try:
        # 1. Prepare Local Image File
        local_img_path = prepare_local_image_file(image_url)
        if not local_img_path:
            logger.error("Failed to prepare input image for video generation")
            return None

        # 2. Construct Prompt using frame_description and template
        # Load video generation prompt template
        template = load_prompt_template("video_generation_prompt")
        
        if not template:
            logger.warning("Video generation prompt template not found, using fallback")
            # Fallback: simple prompt construction
            final_prompt_parts = []
            
            # Frame description (Primary - contains all visual elements)
            if frame_description:
                final_prompt_parts.append(frame_description)
            
            # Camera Movement
            if camera_movement:
                final_prompt_parts.append(f"运镜:{camera_movement}")
                
            # Visual Effect
            if visual_effect:
                final_prompt_parts.append(f"视觉特效:{visual_effect}")
            
            # Fallback: If no frame description, use empty string
            if not final_prompt_parts:
                final_prompt_parts.append("Anime style video")
            
            final_prompt = " ".join(final_prompt_parts)
        else:
            # Use template-based prompt generation
            # Extract system and user prompt sections
            system_start = template.find("## 系统提示词")
            system_end = template.find("## 用户提示词模板")
            
            if system_start != -1 and system_end != -1:
                system_prompt = template[system_start:system_end].strip()
                
                # Build user prompt by replacing placeholders
                user_prompt = template.replace(
                    "画面描述：{frame_description}",
                    f"画面描述：{frame_description}" if frame_description else "画面描述："
                ).replace(
                    "运镜方式：{camera_movement}",
                    f"运镜方式：{camera_movement}" if camera_movement else "运镜方式："
                ).replace(
                    "视觉特效：{visual_effect}",
                    f"视觉特效：{visual_effect}" if visual_effect else "视觉特效："
                ).replace(
                    "艺术风格：{art_style}",
                    f"艺术风格：{settings.default_art_style}"
                )
                
                # Call LLM to generate video prompt
                try:
                    from app.services.llm_service import call_llm_text
                    llm_response = call_llm_text(system_prompt, user_prompt, user=user)
                    
                    # Extract video_prompt from JSON response
                    if "```json" in llm_response:
                        # Extract JSON part
                        json_start = llm_response.find("```json") + 7
                        json_end = llm_response.rfind("```")
                        if json_start < json_end:
                            json_str = llm_response[json_start:json_end].strip()
                            try:
                                import json
                                prompt_data = json.loads(json_str)
                                if "video_prompt" in prompt_data:
                                    final_prompt = prompt_data["video_prompt"]
                                else:
                                    final_prompt = llm_response
                            except json.JSONDecodeError:
                                final_prompt = llm_response
                    else:
                        final_prompt = llm_response
                except Exception as e:
                    logger.error(f"Failed to generate video prompt via LLM: {e}")
                    # Fallback to simple construction
                    final_prompt_parts = []
                    if frame_description:
                        final_prompt_parts.append(frame_description)
                    if camera_movement:
                        final_prompt_parts.append(f"运镜:{camera_movement}")
                    if visual_effect:
                        final_prompt_parts.append(f"视觉特效:{visual_effect}")
                    if not final_prompt_parts:
                        final_prompt_parts.append("Anime style video")
                    final_prompt = " ".join(final_prompt_parts)
            else:
                logger.warning("Could not find prompt sections in template, using fallback")
                final_prompt_parts = []
                if frame_description:
                    final_prompt_parts.append(frame_description)
                if camera_movement:
                    final_prompt_parts.append(f"运镜:{camera_movement}")
                if visual_effect:
                    final_prompt_parts.append(f"视觉特效:{visual_effect}")
                if not final_prompt_parts:
                    final_prompt_parts.append("Anime style video")
                final_prompt = " ".join(final_prompt_parts)

        # Enforce quality constraints and global default style in video generation
        final_prompt += f", {settings.default_art_style}, high quality, anatomatically correct, no deformity"

        # 打印生成的视频提示词
        logger.info(f"Generated video prompt: {final_prompt}")

        # Force use of configured model (wan2.2-i2v-flash)
        model = settings.dashscope_video_model
        if not model or "wan" not in model:
            model = "wan2.2-i2v-flash"

        # 3. Call SDK with retry logic
        logger.info(f"Submitting video task (Model: {model}) via SDK with local file...")
        
        # Using flattened arguments as verified in tests
        # img_url supports "file://" prefix for local files
        file_url = f"file://{local_img_path}"
        
        max_retries = 3
        retry_delay = 2
        rsp = None
        
        for attempt in range(max_retries):
            try:
                rsp = VideoSynthesis.call(
                    model=model,
                    prompt=final_prompt,
                    img_url=file_url,
                    duration=5,
                    ratio="9:16"
                )
                if rsp.status_code == 200:
                    break
                else:
                    logger.warning(f"Attempt {attempt+1} failed with status {rsp.code}: {rsp.message}")
            except Exception as e:
                logger.warning(f"Attempt {attempt+1} exception: {e}")
                if attempt == max_retries - 1:
                    logger.error("Max retries reached for video generation")
                    return None
            time.sleep(retry_delay * (2 ** attempt))
        
        if not rsp or rsp.status_code != 200:
            logger.error(f"Video generation failed: {rsp.code if rsp else 'No Response'} {rsp.message if rsp else ''}")
            return None

        # Wait for task completion (Polling)
        task_id = rsp.output.task_id
        logger.info(f"Video generation task submitted. Task ID: {task_id}. Waiting for completion...")
        
        start_time = time.time()
        timeout = 600 # 10 minutes timeout
        
        while True:
            try:
                task_resp = VideoSynthesis.fetch(task_id)
                if task_resp.status_code != 200:
                    logger.error(f"Failed to fetch task status: {task_resp.code} {task_resp.message}")
                    return None
                
                status = task_resp.output.task_status
                if status == "SUCCEEDED":
                    rsp = task_resp # Update rsp with final result
                    break
                elif status in ["FAILED", "CANCELED"]:
                    logger.error(f"Video generation task {status}: {task_resp.output.message if hasattr(task_resp.output, 'message') else ''}")
                    return None
                
                if time.time() - start_time > timeout:
                    logger.error(f"Video generation task timed out after {timeout}s")
                    return None
                
                time.sleep(5) # Poll every 5 seconds
            except Exception as e:
                logger.error(f"Exception during polling: {e}")
                # Don't give up immediately on polling errors
                time.sleep(5)
                if time.time() - start_time > timeout:
                     return None
            
        # Check output
        if rsp.output and rsp.output.task_status == "SUCCEEDED":
            logger.info(f"Video generation output keys: {list(rsp.output.keys()) if hasattr(rsp.output, 'keys') else 'No keys'}")
            
            video_url = None
            # Safe access to output fields
            if "results" in rsp.output and rsp.output["results"]:
                res = rsp.output["results"][0]
                if isinstance(res, dict):
                    video_url = res.get("url")
                else:
                    video_url = getattr(res, "url", None)
            elif "video_url" in rsp.output:
                video_url = rsp.output["video_url"]
                
            if video_url:
                logger.info(f"Video generation succeeded (DashScope URL): {video_url}")
                
                # Persist to MinIO
                try:
                    logger.info("Downloading video for persistence...")
                    v_resp = requests.get(video_url, timeout=300)
                    if v_resp.status_code == 200:
                        file_name = f"videos/{uuid.uuid4()}.mp4"
                        minio_url = StorageService.upload_file(v_resp.content, file_name, "video/mp4")
                        if minio_url:
                            logger.info(f"Persisted video to MinIO: {minio_url}")
                            return minio_url
                        else:
                            logger.error("Failed to upload video to MinIO, returning DashScope URL")
                    else:
                        logger.error(f"Failed to download video from DashScope: {v_resp.status_code}")
                except Exception as e:
                    logger.error(f"Error persisting video: {e}")
                
                return video_url
            else:
                logger.error(f"Succeeded but no video url found in output: {rsp.output}")
                return None
        else:
            # Handle failed or pending (though call should block for SUCCEEDED usually)
            logger.error(f"Video generation task ended with status: {rsp.output.task_status if rsp.output else 'Unknown'}")
            return None
                
    except Exception as e:
        logger.error(f"Video generation exception: {e}", exc_info=True)
        return None
    finally:
        # Cleanup local file
        if local_img_path and os.path.exists(local_img_path):
            try:
                os.unlink(local_img_path)
                logger.info(f"Cleaned up local image file: {local_img_path}")
            except Exception as e:
                logger.warning(f"Failed to cleanup local file {local_img_path}: {e}")


def generate_video_from_two_images(
    first_image_url: str,
    last_image_url: str,
    frame_description: str = None,
    visual_effect: str = None,
    shot_duration: float = None,
    camera_movement: str = None,
    user: User = None
) -> Optional[str]:
    """
    Generate video from two images (first and last frame) using Aliyun DashScope HTTP API with Base64 encoded images.
    """
    # 获取 API Key
    # 注意：现在所有用户调用大模型读取的 KEY 都是用户模型中添加的 dashscope_api_key 字段
    if user:
        # 所有用户都只能使用自己配置的 KEY
        api_key = user.dashscope_api_key
    else:
        # 未登录用户无法使用服务
        api_key = None
    
    if not api_key:
        # 管理员用户也必须配置 API Key，从系统管理-模型设置中配置
        raise ValueError("请先在设置中，配置DashScope API Key")
    
    try:
        # 1. Prepare images as base64
        from app.services.image_service import process_local_ref_img_to_base64
        
        first_image_base64 = process_local_ref_img_to_base64(first_image_url)
        if not first_image_base64:
            logger.error("Failed to process first image")
            return None
        
        last_image_base64 = process_local_ref_img_to_base64(last_image_url)
        if not last_image_base64:
            logger.error("Failed to process last image")
            return None

        # 2. Construct Prompt
        # Load video generation prompt template
        template = load_prompt_template("video_generation_prompt")
        
        if not template:
            logger.warning("Video generation prompt template not found, using fallback")
            # Fallback: simple prompt construction
            final_prompt_parts = []
            
            # Frame description (Primary - contains all visual elements)
            if frame_description:
                final_prompt_parts.append(frame_description)
            
            # Camera Movement
            if camera_movement:
                final_prompt_parts.append(f"运镜:{camera_movement}")
                
            # Visual Effect
            if visual_effect:
                final_prompt_parts.append(f"视觉特效:{visual_effect}")
            
            # Fallback: If no frame description, use empty string
            if not final_prompt_parts:
                final_prompt_parts.append("Anime style video")
            
            final_prompt = " ".join(final_prompt_parts)
        else:
            # Use template-based prompt generation
            # Extract system and user prompt sections
            system_start = template.find("## 系统提示词")
            system_end = template.find("## 用户提示词模板")
            
            if system_start != -1 and system_end != -1:
                system_prompt = template[system_start:system_end].strip()
                
                # Build user prompt by replacing placeholders
                user_prompt = template.replace(
                    "画面描述：{frame_description}",
                    f"画面描述：{frame_description}" if frame_description else "画面描述："
                ).replace(
                    "运镜方式：{camera_movement}",
                    f"运镜方式：{camera_movement}" if camera_movement else "运镜方式："
                ).replace(
                    "视觉特效：{visual_effect}",
                    f"视觉特效：{visual_effect}" if visual_effect else "视觉特效："
                ).replace(
                    "艺术风格：{art_style}",
                    f"艺术风格：{settings.default_art_style}"
                )
                
                # Call LLM to generate video prompt
                try:
                    from app.services.llm_service import call_llm_text
                    llm_response = call_llm_text(system_prompt, user_prompt, user=user)
                    
                    # Extract video_prompt from JSON response
                    if "```json" in llm_response:
                        # Extract JSON part
                        json_start = llm_response.find("```json") + 7
                        json_end = llm_response.rfind("```")
                        if json_start < json_end:
                            json_str = llm_response[json_start:json_end].strip()
                            try:
                                import json
                                prompt_data = json.loads(json_str)
                                if "video_prompt" in prompt_data:
                                    final_prompt = prompt_data["video_prompt"]
                                else:
                                    final_prompt = llm_response
                            except json.JSONDecodeError:
                                final_prompt = llm_response
                    else:
                        final_prompt = llm_response
                except Exception as e:
                    logger.error(f"Failed to generate video prompt via LLM: {e}")
                    # Fallback to simple construction
                    final_prompt_parts = []
                    if frame_description:
                        final_prompt_parts.append(frame_description)
                    if camera_movement:
                        final_prompt_parts.append(f"运镜:{camera_movement}")
                    if visual_effect:
                        final_prompt_parts.append(f"视觉特效:{visual_effect}")
                    if not final_prompt_parts:
                        final_prompt_parts.append("Anime style video")
                    final_prompt = " ".join(final_prompt_parts)
            else:
                logger.warning("Could not find prompt sections in template, using fallback")
                final_prompt_parts = []
                if frame_description:
                    final_prompt_parts.append(frame_description)
                if camera_movement:
                    final_prompt_parts.append(f"运镜:{camera_movement}")
                if visual_effect:
                    final_prompt_parts.append(f"视觉特效:{visual_effect}")
                if not final_prompt_parts:
                    final_prompt_parts.append("Anime style video")
                final_prompt = " ".join(final_prompt_parts)

        # Enforce quality constraints and global default style in video generation
        final_prompt += f", {settings.default_art_style}, high quality, anatomically correct, no deformity"

        # 打印生成的视频提示词
        logger.info(f"Generated video prompt: {final_prompt}")

        # 3. Prepare HTTP request
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "X-DashScope-Async": "enable"
        }

        # Use configured video model, ensuring it's a kf2v model for two-image generation
        model = settings.dashscope_video_model
        if not model or "kf2v" not in model:
            # Fallback to default kf2v model if configured model doesn't support two-image generation
            model = "wan2.2-kf2v-flash"

        logger.info(f"Using model for two-image video generation: {model}")

        # 4. Build payload with Base64 encoded images
        # Use official API format with first_frame_url and last_frame_url
        payload = {
            "model": model,
            "input": {
                "prompt": final_prompt,
                "first_frame_url": first_image_base64,  # 首帧图像 (Base64编码)
                "last_frame_url": last_image_base64     # 尾帧图像 (Base64编码)
            },
            "parameters": {
                "duration": 5,
                "ratio": "9:16"
            }
        }

        logger.info(f"Starting video generation from two images with prompt: {final_prompt[:100]}...")

        # 5. Submit task
        # For kf2v model, use the correct API endpoint
        response = requests.post(
            "https://dashscope.aliyuncs.com/api/v1/services/aigc/image2video/video-synthesis",
            headers=headers,
            json=payload,
            timeout=60,
            verify=False  # Disable SSL verification temporarily to avoid EOF errors
        )
        
        if response.status_code != 200:
            logger.error(f"Video generation API error: {response.status_code}, {response.text}")
            return None
        
        result = response.json()
        
        # 6. Check if it's an async task
        if "output" in result and "task_id" in result["output"]:
            task_id = result["output"]["task_id"]
            logger.info(f"Video generation task submitted: {task_id}")
            
            # 7. Poll for task completion
            max_retries = 60
            for i in range(max_retries):
                time.sleep(3)

                try:
                    task_response = requests.get(
                        f"https://dashscope.aliyuncs.com/api/v1/tasks/{task_id}",
                        headers={
                            "Authorization": f"Bearer {api_key}",
                            "Connection": "close"  # Prevent SSL connection reuse issues
                        },
                        timeout=30,
                        verify=False  # Disable SSL verification temporarily to avoid EOF errors
                    )

                    if task_response.status_code == 200:
                        task_result = task_response.json()
                        task_status = task_result.get("output", {}).get("task_status")

                        if task_status == "SUCCEEDED":
                            # Get video URL from output.video_url field as per official API
                            video_url = task_result.get("output", {}).get("video_url")
                            
                            # Fallback to results[0].url if video_url not found
                            if not video_url:
                                video_url = task_result.get("output", {}).get("results", [{}])[0].get("url")
                            
                            if video_url:
                                logger.info(f"Video generation completed: {video_url}")
                                
                                # 8. Persist to MinIO
                                try:
                                    logger.info("Downloading video for persistence...")
                                    v_resp = requests.get(video_url, timeout=300)
                                    if v_resp.status_code == 200:
                                        file_name = f"videos/{uuid.uuid4()}.mp4"
                                        minio_url = StorageService.upload_file(v_resp.content, file_name, "video/mp4")
                                        if minio_url:
                                            logger.info(f"Persisted video to MinIO: {minio_url}")
                                            return minio_url
                                        else:
                                            logger.error("Failed to upload video to MinIO, returning DashScope URL")
                                    else:
                                        logger.error(f"Failed to download video from DashScope: {v_resp.status_code}")
                                except Exception as e:
                                    logger.error(f"Error persisting video: {e}")
                                
                                return video_url
                            else:
                                logger.error(f"No video URL in successful response: {task_result}")
                                return None
                        elif task_status == "FAILED":
                            error_msg = task_result.get("output", {}).get("message", "Unknown error")
                            logger.error(f"Video generation task failed: {error_msg}")
                            return None
                        # PENDING or RUNNING, continue polling
                    else:
                        logger.error(f"Task query failed: {task_response.status_code}")
                except requests.exceptions.SSLError as e:
                    logger.warning(f"SSL error during task polling (retry {i+1}/{max_retries}): {e}")
                    continue
                except requests.exceptions.RequestException as e:
                    logger.warning(f"Request error during task polling (retry {i+1}/{max_retries}): {e}")
                    continue

            logger.error("Video generation task timeout")
            return None
        
        # 9. Handle synchronous response (unlikely)
        elif "output" in result and "results" in result["output"]:
            video_url = result["output"]["results"][0].get("url")
            if video_url:
                logger.info(f"Video generation completed: {video_url}")
                return video_url
        
        logger.error(f"Unexpected response format: {result}")
        return None
        
    except Exception as e:
        logger.error(f"Error generating video from two images: {e}", exc_info=True)
        return None