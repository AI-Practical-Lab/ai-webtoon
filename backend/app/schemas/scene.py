from uuid import UUID

from pydantic import BaseModel


class SceneRead(BaseModel):
    id: UUID
    project_id: UUID
    sequence_order: int
    narration_text: str
    visual_prompt: str | None = None
    image_url: str | None = None
    first_frame_image_url: str | None = None
    last_frame_image_url: str | None = None
    video_url: str | None = None
    video_status: str | None = None
    visual_effect: str | None = None
    shot_duration: float | None = None
    camera_movement: str | None = None
    frame_description: str | None = None
    first_frame_description: str | None = None
    first_frame_shot_type: str | None = None
    last_frame_description: str | None = None
    last_frame_shot_type: str | None = None
    subtitle_text: str | None = None

    class Config:
        from_attributes = True


class SceneCreateRequest(BaseModel):
    narration_text: str = "新分镜"
    visual_prompt: str | None = None
    subtitle_text: str | None = None
    
class SceneReorderRequest(BaseModel):
    scene_ids: list[UUID]


from app.core.config import settings

class ScriptGenerateRequest(BaseModel):
    topic: str
    style: str = settings.default_art_style
    duration_target: str = "30"
    resolution: str | None = None


class ScenesGenerateImagesRequest(BaseModel):
    scene_ids: list[UUID] | None = None
    force_regenerate: bool = False
    use_advanced_generation: bool = True
    frame_type: str | None = None  # 'first', 'last', or None for both


class SceneUpdateRequest(BaseModel):
    narration_text: str | None = None
    visual_prompt: str | None = None
    subtitle_text: str | None = None
    visual_effect: str | None = None
    shot_duration: float | None = None
    camera_movement: str | None = None
    frame_description: str | None = None
    first_frame_description: str | None = None
    first_frame_shot_type: str | None = None
    first_frame_image_url: str | None = None
    last_frame_description: str | None = None
    last_frame_shot_type: str | None = None
    last_frame_image_url: str | None = None
    video_url: str | None = None
    video_status: str | None = None


class ImageFusionRequest(BaseModel):
    asset_image_url: str
    target_frame_url: str
    frame_type: str  # 'first' 或 'last'
    fusion_requirement: str
