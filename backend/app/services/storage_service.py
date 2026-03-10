import io
import logging
from typing import Optional
from minio import Minio
from minio.error import S3Error
from app.core.config import settings

logger = logging.getLogger(__name__)

class StorageService:
    _client: Optional[Minio] = None

    @classmethod
    def get_client(cls) -> Minio:
        if cls._client is None:
            # Check if endpoint starts with http/https, if not, assume http for local, or handle secure=False
            # Minio client expects endpoint without protocol, secure=True/False determines protocol
            endpoint = settings.minio_endpoint
            secure = False
            if endpoint.startswith("https://"):
                endpoint = endpoint.replace("https://", "")
                secure = True
            elif endpoint.startswith("http://"):
                endpoint = endpoint.replace("http://", "")
                secure = False
                
            cls._client = Minio(
                endpoint,
                access_key=settings.minio_access_key,
                secret_key=settings.minio_secret_key,
                secure=secure
            )
        return cls._client

    @classmethod
    def ensure_bucket_exists(cls, bucket_name: str):
        client = cls.get_client()
        try:
            if not client.bucket_exists(bucket_name):
                client.make_bucket(bucket_name)
                # Set bucket policy to public read if needed, or handle via presigned URLs
                # For this project, we might want public read for assets
                policy = f'''{{
                    "Version": "2012-10-17",
                    "Statement": [
                        {{
                            "Effect": "Allow",
                            "Principal": {{ "AWS": ["*"] }},
                            "Action": ["s3:GetObject"],
                            "Resource": ["arn:aws:s3:::{bucket_name}/*"]
                        }}
                    ]
                }}'''
                client.set_bucket_policy(bucket_name, policy)
        except S3Error as e:
            logger.error(f"Minio bucket error: {e}")

    @classmethod
    def upload_file(cls, file_data: bytes, file_name: str, content_type: str = "image/png") -> Optional[str]:
        """
        Uploads file to Minio and returns the public URL.
        """
        client = cls.get_client()
        bucket_name = settings.minio_bucket_assets
        
        try:
            cls.ensure_bucket_exists(bucket_name)
            
            # Use BytesIO for the data
            data_stream = io.BytesIO(file_data)
            
            client.put_object(
                bucket_name,
                file_name,
                data_stream,
                length=len(file_data),
                content_type=content_type
            )
            
            # Construct URL using /oss prefix for frontend proxy
            # Frontend vite.config.ts proxies /oss to Minio
            return f"/oss/{bucket_name}/{file_name}"
            
        except S3Error as e:
            logger.error(f"Failed to upload to Minio: {e}")
            return None
        except Exception as e:
            logger.error(f"Storage error: {e}")
            return None

    @classmethod
    def delete_file(cls, file_url: str) -> bool:
        """
        Deletes file from Minio based on URL.
        """
        client = cls.get_client()
        bucket_name = settings.minio_bucket_assets
        
        try:
            # Extract object name from URL
            # URL format: http://endpoint/bucket_name/object_name
            # We need to handle both full URL and relative path if stored that way
            
            if not file_url:
                return False
                
            # Basic parsing logic
            # If URL contains bucket name, split by it
            if f"/{bucket_name}/" in file_url:
                parts = file_url.split(f"/{bucket_name}/")
                if len(parts) >= 2:
                    object_name = parts[1]
                    client.remove_object(bucket_name, object_name)
                    return True
            
            return False
            
        except S3Error as e:
            logger.error(f"Failed to delete from Minio: {e}")
            return False
        except Exception as e:
            logger.error(f"Error during Minio deletion: {e}")
            return False
