import os
from pathlib import Path

from pydantic import BaseModel
from pydantic_settings import BaseSettings, SettingsConfigDict


def get_project_root() -> Path:
    """获取项目根目录（包含 .env 文件的目录）"""
    # 从当前文件所在目录向上查找，直到找到包含 .env 文件的目录
    current_file = Path(__file__).resolve()
    
    # 尝试不同的路径
    # 路径1: /app/app/core/config.py -> /app
    path1 = current_file.parent.parent.parent
    if (path1 / ".env").exists():
        return path1
    
    # 路径2: /app/app/core/config.py -> /
    path2 = current_file.parent.parent.parent.parent
    if (path2 / ".env").exists():
        return path2
    
    # 路径3: 当前工作目录
    path3 = Path.cwd()
    if (path3 / ".env").exists():
        return path3
    
    # 如果找不到，尝试从环境变量获取
    env_path = os.getenv("PROJECT_ROOT")
    if env_path:
        return Path(env_path)
    
    # 最后返回当前工作目录
    return Path.cwd()


class Settings(BaseSettings):
    app_name: str = "DaoYan Backend"
    environment: str = "development"
    secret_key: str = "change_me"
    database_dsn: str = "postgresql://postgres:password@localhost:5433/creation_platform"
    redis_url: str = "redis://localhost:6380/0"
    minio_endpoint: str = "localhost:9002"
    minio_access_key: str = "admin"
    minio_secret_key: str = "admin123"
    minio_bucket_assets: str = "assets"
    minio_external_endpoint: str = "http://localhost:9002"
    dashscope_api_key: str | None = None
    
    # Model Configuration
    dashscope_script_model: str = "qwen-plus"
    dashscope_drama_model: str = "qwen-plus"
    dashscope_image_model: str = "wan2.2-t2i-flash"
    dashscope_video_model: str = "wan2.2-i2v-flash"
    dashscope_image_edit_model: str = "wan2.2-i2v-flash"
    
    # Global Style Configuration
    default_art_style: str = "国风唯美赛璐珞风，7-7.5头身"

    # External Login Security
    # Default key for dev/test: 32 bytes hex string. Change in production!
    external_login_aes_key: str = "5f4dcc3b5aa765d61d8327deb882cf98"

    model_config = SettingsConfigDict(env_file=str(get_project_root() / ".env"), env_file_encoding="utf-8")


class AppConfig(BaseModel):
    settings: Settings


settings = Settings()
