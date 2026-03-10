import json
import logging
import time
from http import HTTPStatus
from dashscope import Generation
from app.core.config import settings
from app.models.user import User

logger = logging.getLogger(__name__)

def _call_dashscope_with_retry(model, messages, api_key, result_format="message", response_format=None, max_retries=3):
    for attempt in range(max_retries):
        try:
            # 构建调用参数
            call_params = {
                "model": model,
                "messages": messages,
                "result_format": result_format,
                "api_key": api_key,
            }
            
            # 如果提供了response_format参数，添加到调用参数中
            if response_format:
                call_params["response_format"] = response_format
            
            return Generation.call(**call_params)
        except Exception as e:
            if attempt == max_retries - 1:
                raise
            
            error_str = str(e)
            # Retry on connection/SSL errors
            if "SSL" in error_str or "Connection" in error_str or "reset" in error_str or "timeout" in error_str.lower():
                logger.warning(f"DashScope call failed (attempt {attempt+1}/{max_retries}): {e}. Retrying...")
                time.sleep(2 * (attempt + 1))
            else:
                raise

def call_llm_json(system_prompt: str, user_prompt: str, model: str = None, user: User = None) -> dict:
    """
    Call LLM and parse JSON response.
    """
    if model is None:
        model = settings.dashscope_drama_model
    
    # 获取 API Key
    if user:
        api_key = user.dashscope_api_key
    else:
        api_key = None
    
    if not api_key:
        # 管理员用户也必须配置 API Key，从系统管理-模型设置中配置
        raise ValueError("DashScope API Key 未配置，请在用户设置中配置您的 API Key")

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
    
    try:
        response = _call_dashscope_with_retry(
            model=model,
            messages=messages,
            api_key=api_key,
            response_format={"type": "json_object"}
        )
        
        if response.status_code != HTTPStatus.OK:
            logger.error(f"LLM call failed: {response}")
            raise RuntimeError(f"LLM call failed: {response.message}")
            
        # 检查 response 对象的结构
        logger.info(f"Response object type: {type(response)}")
        logger.info(f"Response object: {response}")
        
        # 检查 output 属性
        if not hasattr(response, 'output'):
            logger.error(f"Response object has no 'output' attribute: {response}")
            raise ValueError(f"Response object has no 'output' attribute: {response}")
        
        logger.info(f"Output object type: {type(response.output)}")
        logger.info(f"Output object: {response.output}")
        
        # 检查 choices 属性
        if not hasattr(response.output, 'choices'):
            logger.error(f"Output object has no 'choices' attribute: {response.output}")
            raise ValueError(f"Output object has no 'choices' attribute: {response.output}")
        
        logger.info(f"Choices object type: {type(response.output.choices)}")
        logger.info(f"Choices object: {response.output.choices}")
        
        # 检查 choices 是否为空
        if not response.output.choices:
            logger.error(f"Choices list is empty: {response.output.choices}")
            raise ValueError(f"Choices list is empty: {response.output.choices}")
        
        # 检查第一个 choice
        first_choice = response.output.choices[0]
        logger.info(f"First choice type: {type(first_choice)}")
        logger.info(f"First choice: {first_choice}")
        
        # 检查 message 属性
        if "message" not in first_choice:
            logger.error(f"First choice has no 'message' key: {first_choice}")
            raise ValueError(f"First choice has no 'message' key: {first_choice}")
        
        message = first_choice["message"]
        logger.info(f"Message object type: {type(message)}")
        logger.info(f"Message object: {message}")
        
        # 检查 content 属性
        if "content" not in message:
            logger.error(f"Message has no 'content' key: {message}")
            raise ValueError(f"Message has no 'content' key: {message}")
        
        content = message["content"]
        logger.info(f"大模型原始响应: {content}")
        logger.info(f"大模型原始响应类型: {type(content)}")
        
        # Clean markdown code blocks if present
        if "```json" in content:
            content = content.replace("```json", "").replace("```", "")
        elif "```" in content:
             content = content.replace("```", "")
        
        try:
            # 清理内容，去除可能的空白字符和换行符
            content = content.strip()
            logger.info(f"清理后的响应: {content}")
            logger.info(f"清理后的响应长度: {len(content)}")
            
            result = json.loads(content)
            logger.info(f"解析后的结果类型: {type(result)}")
            logger.info(f"解析后的结果: {result}")
            
            return result
        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse LLM JSON response: {content[:200]}... {e}")
            # 尝试从文本中提取JSON
            try:
                # 尝试找到JSON格式的部分
                import re
                # 尝试匹配完整的JSON数组
                array_match = re.search(r'\[\s*\{[^\}]*\}\s*(,\s*\{[^\}]*\}\s*)*\]', content, re.DOTALL)
                if array_match:
                    array_str = array_match.group(0)
                    logger.info(f"找到JSON数组: {array_str[:200]}...")
                    try:
                        result = json.loads(array_str)
                        logger.info(f"从文本中提取并解析数组成功: {result}")
                        return result
                    except json.JSONDecodeError as array_error:
                        logger.error(f"解析提取的数组失败: {array_error}")
                
                # 尝试找到单个JSON对象
                json_match = re.search(r'\{[^}]*\}', content, re.DOTALL)
                if json_match:
                    json_str = json_match.group(0)
                    logger.info(f"找到JSON对象: {json_str[:200]}...")
                    try:
                        result = json.loads(json_str)
                        logger.info(f"从文本中提取并解析JSON成功: {result}")
                        return result
                    except json.JSONDecodeError as obj_error:
                        logger.error(f"解析提取的JSON对象失败: {obj_error}")
                
                # 如果无法提取JSON，返回一个包含原始文本的字典
                logger.warning(f"无法解析JSON，返回原始文本作为fallback")
                return {
                    "error": "Invalid JSON response",
                    "original_content": content
                }
            except Exception as extract_error:
                logger.error(f"尝试提取JSON失败: {extract_error}")
                import traceback
                logger.error(traceback.format_exc())
                # 最终fallback: 返回包含原始文本的字典
                return {
                    "error": "Invalid JSON response",
                    "original_content": content
                }
    except Exception as e:
        logger.error(f"LLM service error: {e}")
        # 确保函数不会因为异常而崩溃
        return {
            "error": f"LLM service error: {str(e)}"
        }

def call_llm_text(system_prompt: str, user_prompt: str, model: str = None, user: User = None) -> str:
    """
    Call LLM and return text response.
    """
    if model is None:
        model = settings.dashscope_drama_model
    
    # 获取 API Key
    if user:
        api_key = user.dashscope_api_key
    else:
        api_key = None
    
    if not api_key:
        # 管理员用户也必须配置 API Key，从系统管理-模型设置中配置
        raise ValueError("DashScope API Key 未配置，请在用户设置中配置您的 API Key")

    logger.info(f"Calling LLM ({model}) text with system_prompt: {system_prompt[:100]}... and user_prompt: {user_prompt[:100]}...")

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
    
    try:
        response = _call_dashscope_with_retry(
            model=model,
            messages=messages,
            api_key=api_key,
        )
        
        if response.status_code != HTTPStatus.OK:
            logger.error(f"LLM call failed: {response}")
            raise RuntimeError(f"LLM call failed: {response.message}")
            
        # 检查 response 对象的结构
        logger.info(f"Response object type: {type(response)}")
        logger.info(f"Response object: {response}")
        
        # 检查 output 属性
        if not hasattr(response, 'output'):
            logger.error(f"Response object has no 'output' attribute: {response}")
            raise ValueError(f"Response object has no 'output' attribute: {response}")
        
        logger.info(f"Output object type: {type(response.output)}")
        logger.info(f"Output object: {response.output}")
        
        # 检查 choices 属性
        if not hasattr(response.output, 'choices'):
            logger.error(f"Output object has no 'choices' attribute: {response.output}")
            raise ValueError(f"Output object has no 'choices' attribute: {response.output}")
        
        logger.info(f"Choices object type: {type(response.output.choices)}")
        logger.info(f"Choices object: {response.output.choices}")
        
        # 检查 choices 是否为空
        if not response.output.choices:
            logger.error(f"Choices list is empty: {response.output.choices}")
            raise ValueError(f"Choices list is empty: {response.output.choices}")
        
        # 检查第一个 choice
        first_choice = response.output.choices[0]
        logger.info(f"First choice type: {type(first_choice)}")
        logger.info(f"First choice: {first_choice}")
        
        # 检查 message 属性
        if "message" not in first_choice:
            logger.error(f"First choice has no 'message' key: {first_choice}")
            raise ValueError(f"First choice has no 'message' key: {first_choice}")
        
        message = first_choice["message"]
        logger.info(f"Message object type: {type(message)}")
        logger.info(f"Message object: {message}")
        
        # 检查 content 属性
        if "content" not in message:
            logger.error(f"Message has no 'content' key: {message}")
            raise ValueError(f"Message has no 'content' key: {message}")
        
        content = message["content"]
        logger.info(f"LLM response text: {content[:200]}...")
        return content.strip()
        
    except Exception as e:
        logger.error(f"LLM service error: {e}")
        # 确保函数不会因为异常而崩溃
        return f"Error: {str(e)}"
