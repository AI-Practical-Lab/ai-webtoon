import json
import dashscope
from dashscope import ImageSynthesis
from app.core.config import settings
import base64
import httpx
from typing import Optional
from app.models.user import User

def optimize_prompt(user_input: str, user: User = None) -> str:
    """
    Use DeepSeek-V3 (via DashScope) to optimize the cover description prompt.
    """
    try:
        # 获取 API Key
        if user:
            api_key = user.dashscope_api_key
        else:
            api_key = None
        
        if not api_key:
            return user_input
        
        messages = [
            {'role': 'system', 'content': f'你是一个专业的AI绘画提示词专家。请将用户的画面描述优化为适合AI生成的详细提示词（Prompt）。保持{settings.default_art_style}风格。直接返回优化后的提示词，不要包含其他解释。'},
            {'role': 'user', 'content': user_input}
        ]
        
        response = dashscope.Generation.call(
            model=settings.dashscope_script_model,
            messages=messages,
            result_format='message',
            api_key=api_key
        )
        
        if response.status_code == 200:
            return response.output.choices[0].message.content
        else:
            print(f"DeepSeek Optimization Failed: {response.code} - {response.message}")
            return user_input # Fallback to original
            
    except Exception as e:
        print(f"DeepSeek Optimization Error: {str(e)}")
        return user_input

def generate_image_via_bailian(
    prompt: str, 
    size: str = "1024*1024", 
    ref_img: Optional[str] = None, 
    seed: Optional[int] = None,
    style_strength: float = 0.7,
    user: User = None
) -> str | None:
    """
    Generate image using Wan2.1-T2I-Flash via DashScope.
    Returns the image URL.
    """
    try:
        # 获取 API Key
        if user:
            api_key = user.dashscope_api_key
        else:
            api_key = None
        
        if not api_key:
            return None
        
        kwargs = {
            "model": settings.dashscope_image_model,
            "prompt": prompt,
            "n": 1,
            "size": size,
            "style": "<auto>",
            "api_key": api_key
        }

        if seed is not None:
            kwargs["seed"] = seed

        if ref_img:
            try:
                # Handle URL (download and convert to base64)
                if ref_img.startswith("http"):
                    # Rewrite external MinIO URL to internal if needed
                    ext_endpoint = settings.minio_external_endpoint
                    if ext_endpoint and ref_img.startswith(ext_endpoint):
                        local_endpoint = settings.minio_endpoint
                        if not local_endpoint.startswith("http"):
                            local_endpoint = f"http://{local_endpoint}"
                        ref_img = ref_img.replace(ext_endpoint, local_endpoint, 1)
                        print(f"Rewriting external MinIO URL: {ref_img}")

                    with httpx.Client() as client:
                        response = client.get(ref_img, timeout=30.0)
                        response.raise_for_status()
                        image_content = response.content
                        b64_img = base64.b64encode(image_content).decode("utf-8")
                        # DashScope expects data URI for base64
                        # Determining mime type roughly (default to png if unknown, works for most)
                        mime_type = "image/png"
                        if ref_img.lower().endswith(".jpg") or ref_img.lower().endswith(".jpeg"):
                            mime_type = "image/jpeg"
                        elif ref_img.lower().endswith(".webp"):
                            mime_type = "image/webp"
                            
                        kwargs["ref_img"] = f"data:{mime_type};base64,{b64_img}"
                else:
                    # Assume it's already base64 or local path (not handled here based on memory constraints)
                    pass
                
                kwargs["style_strength"] = style_strength
                
            except Exception as e:
                print(f"Failed to process ref_img: {e}")
                # We continue without ref_img if processing fails, to at least get an image
        
        rsp = ImageSynthesis.call(**kwargs)
        
        if rsp.status_code == 200:
            # The result usually contains 'output' -> 'results' -> list of dicts with 'url'
            # Check DashScope SDK response structure carefully
            if rsp.output and rsp.output.results:
                return rsp.output.results[0].url
        else:
            print(f"Image Generation Failed: {rsp.code} - {rsp.message}")
            return None
            
    except Exception as e:
        print(f"Image Generation Error: {str(e)}")
        return None
