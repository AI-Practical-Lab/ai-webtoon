from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict


class CharacterDetails(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    
    gender: str = Field(..., description="性别")
    age: str = Field(..., description="年龄")
    appearance: str = Field(..., description="外貌特征")
    hairstyle: str = Field(..., description="发型")
    clothing: str = Field(..., description="服装")
    temperament: str = Field(..., description="气质")
    expression: str = Field(..., description="表情")
    body_type: str = Field(..., description="体型")


class AssetCategoryRead(BaseModel):
    id: UUID
    name: str

    class Config:
        from_attributes = True


class TagRead(BaseModel):
    id: UUID
    text: str
    created_at: datetime

    class Config:
        from_attributes = True


class AssetRead(BaseModel):
    id: UUID
    image_url: str | None = None
    prompt: str
    category: str | None = None
    asset_type: str
    created_at: datetime
    tags: list[TagRead] = Field(default_factory=list, description="标签列表")

    class Config:
        from_attributes = True


class AssetGenerateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    
    prompt: str
    category: str | None = None
    asset_type: str = "character"
    art_style: str | None = None
    character_details: CharacterDetails | None = None
    tags: list[str] = Field(default_factory=list)


class AssetUpdateRequest(BaseModel):
    category: str | None = None


class AssetRegenerateRequest(BaseModel):
    prompt: str | None = None


class TagAddRequest(BaseModel):
    text: str


class AssetImportRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    
    prompt: str = Field(..., description="素材描述")
    category: str | None = Field(None, description="素材分类")
    asset_type: str = Field("character", description="素材类型")
    tags: list[str] = Field(default_factory=list, description="标签列表")
