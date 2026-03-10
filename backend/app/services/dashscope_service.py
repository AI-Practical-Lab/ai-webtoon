import requests
import logging
from urllib.parse import urlparse
from app.core.config import settings
from app.models.user import User

logger = logging.getLogger(__name__)

def get_dashscope_upload_policy(model: str, user: User = None):
    """Get upload policy/certificate from DashScope."""
    # 获取 API Key
    if user:
        api_key = user.dashscope_api_key
    else:
        api_key = None
    
    if not api_key:
        return None
    
    url = "https://dashscope.aliyuncs.com/api/v1/uploads"
    headers = {"Authorization": f"Bearer {api_key}"}
    params = {"action": "getPolicy", "model": model}
    
    try:
        resp = requests.get(url, headers=headers, params=params, timeout=10)
        if resp.status_code == 200:
            return resp.json()['data']
        else:
            logger.error(f"Failed to get upload policy: {resp.status_code} {resp.text}")
            return None
    except Exception as e:
        logger.error(f"Error getting upload policy: {e}")
        return None

def upload_file_to_oss(policy_data: dict, file_content: bytes, file_name: str, content_type: str):
    """Upload file to Aliyun OSS using the policy."""
    try:
        upload_host = policy_data['upload_host']
        access_id = policy_data['oss_access_key_id']
        signature = policy_data['signature']
        policy = policy_data['policy']
        upload_dir = policy_data['upload_dir']
        
        key = f"{upload_dir}/{file_name}"
        
        # Aliyun OSS requires 'file' to be the LAST field in the form
        # We use a list of tuples for 'files' to strictly control the order
        files_payload = [
            ('OSSAccessKeyId', (None, access_id)),
            ('Signature', (None, signature)),
            ('policy', (None, policy)),
            ('key', (None, key)),
            ('x-oss-object-acl', (None, policy_data['x_oss_object_acl'])),
            ('x-oss-forbid-overwrite', (None, policy_data['x_oss_forbid_overwrite'])),
            ('success_action_status', (None, "200")),
            ('x-oss-content-type', (None, content_type)),
            ('file', (file_name, file_content, content_type)) # Must be last
        ]
        
        resp = requests.post(upload_host, files=files_payload, timeout=60)
        if resp.status_code == 200:
            # Construct oss:// URL which is required for wan2.1-i2v-plus
            # We need to include the bucket name in the OSS URL: oss://bucket/key
            # The bucket name can be extracted from the upload_host or policy if available.
            
            try:
                parsed_host = urlparse(upload_host)
                # host is like: bucket.oss-region.aliyuncs.com
                bucket = parsed_host.netloc.split('.')[0]
                oss_url = f"oss://{bucket}/{key}"
            except Exception as e:
                logger.warning(f"Failed to extract bucket from host {upload_host}, falling back to oss://key: {e}")
                oss_url = f"oss://{key}"
                
            logger.info(f"Constructed OSS URL: {oss_url}")
            return oss_url
        else:
            logger.error(f"Failed to upload to OSS: {resp.status_code} {resp.text}")
            return None
    except Exception as e:
        logger.error(f"Error uploading to OSS: {e}")
        return None
