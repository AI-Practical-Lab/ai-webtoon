import time
import requests
import logging
import uuid
import mimetypes
import base64
import io
from PIL import Image
from typing import Optional
from app.core.config import settings
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from app.services.dashscope_service import get_dashscope_upload_policy, upload_file_to_oss

logger = logging.getLogger(__name__)

def process_local_ref_img_to_base64(ref_img_url: str) -> Optional[str]:
    """
    Download local ref_img, resize/compress to meet DashScope size limits (<60KB Base64),
    and return as Base64 string.
    """
    try:
        # Resolve internal URL if needed
        from app.services.video_service import resolve_internal_url
        target_url = resolve_internal_url(ref_img_url)
        if target_url != ref_img_url:
            logger.info(f"Resolved ref_img URL: {ref_img_url} -> {target_url}")
        else:
            target_url = ref_img_url
        
        logger.info(f"Processing local ref_img: {target_url}")
        resp = requests.get(target_url, timeout=30)
        if resp.status_code != 200:
            logger.error(f"Failed to download ref_img: {resp.status_code}")
            return None
            
        # Open image with PIL
        img = Image.open(io.BytesIO(resp.content))
        
        # Convert to RGB if necessary (e.g. RGBA -> RGB for JPEG)
        if img.mode in ('RGBA', 'P'):
            img = img.convert('RGB')
            
        # Target: Base64 string length < 61440.
        # Base64 length = 4 * ceil(n / 3). So n < 61440 * 3 / 4 = 46080 bytes.
        # UPDATE: Tested wan2.2-t2i-plus/flash supports much larger Base64 (>500KB).
        # Increasing limit to 3MB to preserve details.
        MAX_BYTES = 3 * 1024 * 1024 
        
        # Strategy: Resize + Compress
        # Start with a reasonable size
        img.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        
        output_buffer = io.BytesIO()
        quality = 85
        
        while quality > 10:
            output_buffer.seek(0)
            output_buffer.truncate()
            img.save(output_buffer, format='JPEG', quality=quality)
            size = output_buffer.tell()
            
            if size < MAX_BYTES:
                break
            
            quality -= 10
            
        if size >= MAX_BYTES:
            # If still too big, strict resize
            img.thumbnail((256, 256), Image.Resampling.LANCZOS)
            output_buffer.seek(0)
            output_buffer.truncate()
            img.save(output_buffer, format='JPEG', quality=60)
            
        img_bytes = output_buffer.getvalue()
        base64_str = base64.b64encode(img_bytes).decode('utf-8')
        
        # Add Data URI scheme prefix required by DashScope
        # We always save as JPEG in the compression loop above
        final_base64 = f"data:image/jpeg;base64,{base64_str}"
        
        logger.info(f"Compressed ref_img: {len(img_bytes)} bytes, Base64 len: {len(final_base64)}")
        return final_base64

    except Exception as e:
        logger.error(f"Error processing ref_img: {e}", exc_info=True)
        return None

def upload_ref_img_to_dashscope(ref_img_url: str, model: str) -> Optional[str]:
    """Deprecated: Use process_local_ref_img_to_base64 for Wan2.2."""
    # Kept for compatibility if other models need OSS upload
    # ... (existing logic commented out or kept as fallback?)
    # For now, let's redirect to the new function if it's a local URL
    return process_local_ref_img_to_base64(ref_img_url)

from app.models.user import User

def generate_image_via_bailian(prompt: str, ref_img: str | None = None, size: str = "1024*1024", seed: int | None = None, user: User = None) -> Optional[str]:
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

    # Validate size (DashScope limits: 512-1440)
    # If size exceeds 1440, we scale it down while maintaining aspect ratio
    try:
        w, h = map(int, size.split('*'))
        MAX_DIM = 1440
        MIN_DIM = 512
        
        if w > MAX_DIM or h > MAX_DIM:
            logger.warning(f"Resolution {size} exceeds limit {MAX_DIM}. Scaling down...")
            ratio = min(MAX_DIM / w, MAX_DIM / h)
            new_w = int(w * ratio)
            new_h = int(h * ratio)
            # Ensure multiple of 16 (common requirement for AI models)
            new_w = round(new_w / 16) * 16
            new_h = round(new_h / 16) * 16
            # Ensure min dimension
            if new_w < MIN_DIM: new_w = MIN_DIM
            if new_h < MIN_DIM: new_h = MIN_DIM
            
            size = f"{new_w}*{new_h}"
            logger.info(f"Scaled resolution to: {size}")
            
        elif w < MIN_DIM or h < MIN_DIM:
            logger.warning(f"Resolution {size} too small (min {MIN_DIM}). Scaling up...")
            ratio = max(MIN_DIM / w, MIN_DIM / h)
            new_w = int(w * ratio)
            new_h = int(h * ratio)
            new_w = round(new_w / 16) * 16
            new_h = round(new_h / 16) * 16
            size = f"{new_w}*{new_h}"
            logger.info(f"Scaled resolution to: {size}")

    except Exception as e:
        logger.warning(f"Malformed size {size}, fallback to 1024*1024. Error: {e}")
        size = "1024*1024"

    session = requests.Session()
    retries = Retry(total=5, backoff_factor=1, status_forcelist=[500, 502, 503, 504])
    session.mount('https://', HTTPAdapter(max_retries=retries))

    try:
        # 1. Submit Task
        url = "https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "X-DashScope-Async": "enable",
            "Connection": "close"  # Prevent SSLEOFError by disabling keep-alive
        }
        
        input_data = {
            "prompt": prompt,
            "negative_prompt": "photorealistic, realistic, real person, human photo, photograph, live action, 8k, raw photo, lowres, bad anatomy, bad hands, error, missing fingers, extra digit, fewer digits, cropped, worst quality, low quality, normal quality, jpeg artifacts, signature, watermark, username, blurry, artist name, bad spelling, malformed text, traditional chinese, korean, japanese, gibberish, unreadable text, wrong characters, deformed, distorted, disfigured, mutant, ugly, gross proportions, malformed limbs, extra limbs, fused fingers, too many fingers, long neck, 低分辨率，低画质，肢体畸形，手指畸形，画面过饱和，蜡像感，人脸无细节，过度光滑，画面具有AI感。构图混乱。文字模糊，扭曲，错别字，繁体字，乱码，拼写错误，写实，真人，真实照片，摄影，恐怖，血腥，淫秽。"
        }

        # Add random noise to negative_prompt to ensure uniqueness and bypass potential caches if seed is provided
        if seed is not None:
             input_data["negative_prompt"] += f", noise_{seed}"

        if ref_img:
            # For Wan2.2-t2i-plus/flash, we MUST use Base64 for ref_img to ensure consistency and avoid access issues.
            # Handle local /oss paths (MinIO)
            if ref_img.startswith("/oss"):
                try:
                    # Reconstruct local URL from settings
                    # /oss/bucket/file -> http://localhost:9002/bucket/file
                    # We assume /oss maps to the root of MinIO endpoint
                    local_endpoint = settings.minio_endpoint
                    if not local_endpoint.startswith("http"):
                        local_endpoint = f"http://{local_endpoint}"
                    
                    real_url = ref_img.replace("/oss", local_endpoint, 1)
                    logger.info(f"Resolving local OSS path {ref_img} to {real_url}")
                    
                    base64_img = process_local_ref_img_to_base64(real_url)
                    if base64_img:
                        ref_img = base64_img
                    else:
                        logger.warning(f"Failed to load local ref_img from {real_url}")
                except Exception as e:
                    logger.error(f"Error resolving local OSS path: {e}")

            elif ref_img.startswith("http"):
                # Handle private IPs or matching external endpoint
                ext_endpoint = settings.minio_external_endpoint
                
                # Check if it matches configured endpoint OR is a private/local IP
                is_local = False
                if ext_endpoint and ref_img.startswith(ext_endpoint):
                    is_local = True
                elif "localhost" in ref_img or "127.0.0.1" in ref_img or "192.168." in ref_img:
                    is_local = True
                
                if is_local:
                    # Logic to rewrite URL to internal MinIO endpoint if needed
                    # If the backend is running on the host, 192.168.x.x might be accessible directly.
                    # But if we want to be safe and use internal docker name (if in docker) or just use the IP (if on host).
                    # Current setup: Backend on host (uvicorn), MinIO on 192.168.2.198:9002 (via docker port mapping)
                    # So 192.168.2.198:9002 is accessible.
                    
                    # We just need to ensure we try to download it.
                    logger.info(f"Detected local/private URL for ref_img: {ref_img}. Converting to Base64 for DashScope.")
                    
                    # No rewrite needed if the URL is accessible from backend.
                    # If it was using 'localhost' from a container, we'd need 'host.docker.internal' or mapped IP.
                    # Since we are on host (mostly), let's try direct access first.
                    
                    base64_img = process_local_ref_img_to_base64(ref_img)
                    if base64_img: 
                        ref_img = base64_img
                    else:
                        logger.warning("Failed to convert local ref_img to Base64, attempting to use original URL (likely to fail externally)")


            input_data["ref_img"] = ref_img
            # Log length instead of content if base64
            if len(ref_img) > 1000:
                logger.info(f"Using reference image (Base64 length: {len(ref_img)})")
            else:
                logger.info(f"Using reference image: {ref_img}")

        parameters = {
            "size": size,
            "n": 1
        }
        
        if seed is not None:
            parameters["seed"] = seed
            logger.info(f"Using seed for generation: {seed}")

        data = {
            "model": settings.dashscope_image_model,
            "input": input_data,
            "parameters": parameters
        }
        
        # Log parameters (truncate ref_img if long)
        log_data = data.copy()
        if "input" in log_data and "ref_img" in log_data["input"]:
            ref_val = log_data["input"]["ref_img"]
            if len(ref_val) > 1000:
                log_data["input"] = log_data["input"].copy()
                log_data["input"]["ref_img"] = f"Base64 string ({len(ref_val)} chars)"
        
        logger.info(f"Generating image with model: {settings.dashscope_image_model}, parameters: {log_data}")

        if ref_img:
            # When using ref_img, we might want to adjust parameters like style_strength if available
            # wan2.2-t2i-plus/flash supports style_strength.
            # Set to 0.9 for stronger consistency with the reference character.
            parameters["style_strength"] = 0.9
        
        # Increased timeout for submission, with retry for 429
        response = None
        for attempt in range(3):
            try:
                response = session.post(url, headers=headers, json=data, timeout=30)
                if response.status_code == 429:
                    wait_time = (attempt + 1) * 2
                    logger.warning(f"DashScope rate limit hit (429), retrying in {wait_time}s...")
                    time.sleep(wait_time)
                    continue
                break
            except requests.exceptions.SSLError as e:
                logger.warning(f"SSL Error during submission: {e}, retrying...")
                time.sleep(1)
                continue
            except Exception as e:
                logger.warning(f"Request error during submission: {e}, retrying...")
                time.sleep(1)
                continue

        if response is None or response.status_code != 200:
            status_code = response.status_code if response is not None else 'No Response'
            error_text = response.text if response is not None else ''
            logger.error(f"DashScope submit failed: {status_code} {error_text}")
            return None
            
        task_id = response.json()['output']['task_id']
        logger.info(f"DashScope task submitted: {task_id}")

        # 2. Poll Status
        # Wait up to 180 seconds (90 * 2s) to be safe
        for _ in range(90):
            time.sleep(2)
            task_url = f"https://dashscope.aliyuncs.com/api/v1/tasks/{task_id}"
            
            try:
                # Use session and close connection
                resp = session.get(task_url, headers={"Authorization": f"Bearer {api_key}", "Connection": "close"}, timeout=10)
                
                if resp.status_code == 429:
                     logger.warning("DashScope poll rate limited (429), retrying...")
                     time.sleep(2)
                     continue

                if resp.status_code != 200:
                    logger.warning(f"DashScope poll failed: {resp.status_code} {resp.text}")
                    continue
                    
                task_data = resp.json()
                task_status = task_data['output']['task_status']
                
                if task_status == 'SUCCEEDED':
                    if 'results' in task_data['output'] and task_data['output']['results']:
                        image_url = task_data['output']['results'][0]['url']
                        logger.info(f"DashScope task succeeded: {image_url}")
                        
                        # Upload to Minio for persistence
                        try:
                            from app.services.storage_service import StorageService
                            
                            logger.info("Downloading image from DashScope to upload to Minio...")
                            # Use a new request for download to avoid session conflicts or reuse issues
                            img_resp = requests.get(image_url, timeout=30)
                            if img_resp.status_code == 200:
                                file_name = f"{uuid.uuid4()}.png"
                                minio_url = StorageService.upload_file(img_resp.content, file_name)
                                if minio_url:
                                    logger.info(f"Image uploaded to Minio: {minio_url}")
                                    return minio_url
                                else:
                                    logger.warning("Failed to upload to Minio, returning original URL")
                            else:
                                logger.warning(f"Failed to download image from DashScope: {img_resp.status_code}")
                        except Exception as e:
                            logger.error(f"Error during Minio upload: {e}", exc_info=True)
                            
                        return image_url
                    else:
                        logger.error("DashScope succeeded but no results found")
                        return None
                elif task_status == 'FAILED':
                    logger.error(f"DashScope task failed: {task_data}")
                    return None
                # If PENDING or RUNNING, continue loop
            except requests.exceptions.SSLError as e:
                 logger.warning(f"SSL Error during polling: {e}, retrying...")
                 continue
            except Exception as e:
                logger.warning(f"Error during polling: {e}, retrying...")
                continue

        logger.error(f"DashScope task timed out after 180s: {task_id}")
        return None

    except Exception as e:
        logger.error(f"Failed to generate image via bailian: {e}", exc_info=True)
        return None
    finally:
        session.close()
