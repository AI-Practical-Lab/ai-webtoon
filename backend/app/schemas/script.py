from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
import uuid
from datetime import datetime


class MainCharacter(BaseModel):
    name: str = Field(..., description="主角名称", min_length=1)
    gender: str = Field(..., description="性别", pattern="^(男|女|其他)$")
    age: int = Field(..., description="年龄", ge=1, le=100)
    personality: str = Field(..., description="性格", min_length=1)
    golden_finger: str = Field(..., description="金手指", min_length=1)


class Villain(BaseModel):
    name: str = Field(..., description="反派名称", min_length=1)
    identity: str = Field(..., description="身份", min_length=1)
    motivation: str = Field(..., description="动机", min_length=1)


class ScriptCreate(BaseModel):
    title: str = Field(..., description="剧本名", min_length=1, max_length=200)
    outline: str = Field(..., description="内容提纲", min_length=1)
    genre: str = Field(..., description="题材", min_length=1, max_length=100)
    chapter_count: int = Field(..., description="章节数", ge=1)
    main_character: MainCharacter = Field(..., description="主角信息")
    villains: List[Villain] = Field(..., description="反派信息", min_items=1)


class Chapter(BaseModel):
    id: Optional[str] = Field(None, description="章节ID")
    title: str = Field(..., description="章节标题")
    order: int = Field(..., description="章节顺序")
    content: Optional[str] = Field(None, description="章节内容")
    outline: Optional[str] = Field(None, description="章纲内容")
    highlight: Optional[str] = Field(None, description="爽点")
    ending_hook: Optional[str] = Field(None, description="结尾钩子")
    key_twist: Optional[str] = Field(None, description="关键反转")


class ScriptOut(BaseModel):
    id: str
    title: str
    outline: Optional[str] = None
    genre: Optional[str] = None
    chapter_count: int
    main_character: Optional[Dict[str, Any]] = None
    villains: Optional[List[Dict[str, Any]]] = None
    chapters: Optional[List[Chapter]] = None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class GenerateChaptersRequest(BaseModel):
    script_id: str = Field(..., description="剧本ID")
    chapter_count: int = Field(..., description="章节数", ge=1)


class GenerateChaptersResponse(BaseModel):
    chapters: List[Chapter]
    message: str


class GenerateChapterContentRequest(BaseModel):
    script_id: str = Field(..., description="剧本ID")
    chapter_order: int = Field(..., description="章节顺序", ge=1)


class GenerateChapterContentResponse(BaseModel):
    chapter_title: str
    chapter_content: str
    message: str


class UpdateChapterTitleRequest(BaseModel):
    title: str = Field(..., description="章节标题", min_length=1, max_length=200)


class UpdateChapterTitleResponse(BaseModel):
    message: str


class GenerateChapterOutlinesRequest(BaseModel):
    script_id: str = Field(..., description="剧本ID")


class ChapterOutline(BaseModel):
    chapter_order: int = Field(..., description="章节序号")
    chapter_title: str = Field(..., description="章节标题")
    outline: str = Field(..., description="章纲内容")
    highlight: str = Field(..., description="爽点")
    ending_hook: str = Field(..., description="结尾钩子")
    key_twist: str = Field(..., description="关键反转")


class GenerateChapterOutlinesResponse(BaseModel):
    chapter_outlines: List[ChapterOutline]
    message: str


class GenerateChapterContentFromOutlineRequest(BaseModel):
    script_id: str = Field(..., description="剧本ID")
    chapter_order: int = Field(..., description="章节顺序", ge=1)


class GenerateChapterContentFromOutlineResponse(BaseModel):
    chapter_content: str
    message: str


class UpdateChapterContentRequest(BaseModel):
    content: str = Field(..., description="章节内容")


class UpdateChapterContentResponse(BaseModel):
    message: str
