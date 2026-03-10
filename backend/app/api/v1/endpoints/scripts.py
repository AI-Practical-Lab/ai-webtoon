from uuid import UUID
from typing import List, Optional, Dict, Any
import re
import os
import logging
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from pydantic import BaseModel, Field

from app.api.v1.auth import get_db, get_current_user
from app.models.user import User
from app.models.script import Script
from app.models.chapter import Chapter
from app.services.llm_service import call_llm_text, call_llm_json

router = APIRouter()
logger = logging.getLogger(__name__)

class ScriptCreate(BaseModel):
    title: str
    outline: str
    genre: str
    chapter_count: int
    main_character: Dict[str, Any]
    villains: List[Dict[str, Any]]

class ScriptOut(BaseModel):
    id: str
    title: str
    outline: str
    genre: str
    chapter_count: int
    main_character: Dict[str, Any]
    villains: List[Dict[str, Any]]
    chapters: List[Dict[str, Any]]
    created_at: str
    updated_at: str

class GenerateChaptersRequest(BaseModel):
    script_id: str
    chapter_count: int

class GenerateChaptersResponse(BaseModel):
    chapters: List[Dict[str, Any]]
    message: str

class GenerateChapterContentFromOutlineRequest(BaseModel):
    script_id: str
    chapter_order: int
    chapter_outline: Optional[str] = None

class GenerateChapterContentFromOutlineResponse(BaseModel):
    chapter_content: str
    message: str

class UpdateChapterContentRequest(BaseModel):
    chapter_content: str

class UpdateChapterContentResponse(BaseModel):
    message: str
    chapter_content: str

class UpdateChapterTitleRequest(BaseModel):
    title: str

class UpdateChapterTitleResponse(BaseModel):
    message: str
    title: str

class GenerateChapterOutlinesRequest(BaseModel):
    script_id: str

class GenerateChapterOutlinesResponse(BaseModel):
    chapter_outlines: List[Dict[str, Any]]
    message: str

class ChapterOutlineRequest(BaseModel):
    script_id: str
    chapter_order: int

class ChapterOutlineResponse(BaseModel):
    chapter_outline: str
    message: str

def read_prompt_file(file_path: str) -> Dict[str, str]:
    """
    读取提示词文件
    """
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        # 解析文件内容
        lines = content.split('\n')
        result = {}
        current_section = None
        section_content = []
        
        for line in lines:
            line = line.strip()
            if line.startswith('## '):
                if current_section:
                    result[current_section] = '\n'.join(section_content).strip()
                current_section = line[3:]
                section_content = []
            elif line:
                section_content.append(line)
        
        if current_section:
            result[current_section] = '\n'.join(section_content).strip()
        
        # 转换键名，使其与代码中的期望一致
        converted_result = {}
        for key, value in result.items():
            if key == "系统提示词":
                converted_result["system_prompt"] = value
            elif key == "用户提示词模板":
                converted_result["user_prompt_template"] = value
        
        return converted_result
    except Exception as e:
        # 如果读取失败，返回默认提示词
        return {
            "system_prompt": "你是一个专业的剧本创作助手，擅长生成精彩的章节标题。",
            "user_prompt_template": "请为剧本《{title}》生成{chapter_count}个章节标题，类型为{genre}。\n\n剧本大纲：{outline}\n\n主角设定：{main_character_cheat}\n\n主角性格：{main_character_personality}\n\n反派设定：{villains_description}\n\n请生成{chapter_count}个吸引人的章节标题，每个标题占一行。"
        }

@router.post("/", response_model=ScriptOut)
def create_script(
    script_in: ScriptCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    创建新剧本
    """
    try:
        # 检查剧本名是否已存在
        existing_script = db.query(Script).filter(
            Script.user_id == current_user.id,
            Script.title == script_in.title
        ).first()
        
        if existing_script:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="剧本名已存在，请修改剧本名"
            )
        
        script = Script(
            user_id=current_user.id,
            title=script_in.title,
            outline=script_in.outline,
            genre=script_in.genre,
            chapter_count=script_in.chapter_count,
            main_character=script_in.main_character,
            villains=script_in.villains
        )
        db.add(script)
        db.commit()
        db.refresh(script)
        
        # 转换为ScriptOut格式
        return {
            "id": str(script.id),
            "title": script.title,
            "outline": script.outline,
            "genre": script.genre,
            "chapter_count": script.chapter_count,
            "main_character": script.main_character,
            "villains": script.villains,
            "chapters": [],
            "created_at": script.created_at.isoformat(),
            "updated_at": script.updated_at.isoformat()
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"创建剧本失败: {str(e)}"
        )

@router.get("/list", response_model=List[ScriptOut])
def list_scripts(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    获取用户的剧本列表
    """
    try:
        scripts = db.query(Script).options(
            joinedload(Script.chapters)
        ).filter(
            Script.user_id == current_user.id
        ).offset(skip).limit(limit).all()
        
        # 转换为ScriptOut格式
        result = []
        for script in scripts:
            chapters_data = []
            # 即使 script.chapters 是空列表，也遍历它
            for chapter in script.chapters:
                chapters_data.append({
                    "title": chapter.title,
                    "order": chapter.order,
                    "content": chapter.content,
                    "outline": chapter.outline,
                    "highlight": chapter.highlight,
                    "ending_hook": chapter.ending_hook,
                    "key_twist": chapter.key_twist
                })
            
            result.append({
                "id": str(script.id),
                "title": script.title,
                "outline": script.outline,
                "genre": script.genre,
                "chapter_count": script.chapter_count,
                "main_character": script.main_character,
                "villains": script.villains,
                "chapters": chapters_data,
                "created_at": script.created_at.isoformat(),
                "updated_at": script.updated_at.isoformat()
            })
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"获取剧本列表失败: {str(e)}"
        )

@router.get("/{script_id}")
def get_script(
    script_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    获取剧本详情
    """
    try:
        script = db.query(Script).filter(
            Script.id == UUID(script_id),
            Script.user_id == current_user.id
        ).first()
        
        if not script:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="剧本不存在"
            )
        
        # 转换为ScriptOut格式
        chapters_data = []
        for chapter in script.chapters:
            chapters_data.append({
                "id": str(chapter.id),
                "title": chapter.title,
                "order": chapter.order,
                "content": chapter.content,
                "outline": chapter.outline,
                "highlight": chapter.highlight,
                "ending_hook": chapter.ending_hook,
                "key_twist": chapter.key_twist
            })
        
        result = {
            "id": str(script.id),
            "title": script.title,
            "outline": script.outline,
            "genre": script.genre,
            "chapter_count": script.chapter_count,
            "main_character": script.main_character,
            "villains": script.villains,
            "chapters": chapters_data,
            "created_at": script.created_at.isoformat(),
            "updated_at": script.updated_at.isoformat()
        }
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"获取剧本详情失败: {str(e)}"
        )

@router.get("/{script_id}/chapter/{chapter_order}")
def get_chapter(
    script_id: str,
    chapter_order: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    获取章节内容
    """
    try:
        script = db.query(Script).filter(
            Script.id == UUID(script_id),
            Script.user_id == current_user.id
        ).first()
        if not script:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="剧本不存在"
            )
        
        chapter = db.query(Chapter).filter(
            Chapter.script_id == script.id,
            Chapter.order == chapter_order
        ).first()
        if not chapter:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="章节不存在"
            )
        
        return {
            "id": str(chapter.id),
            "title": chapter.title,
            "order": chapter.order,
            "content": chapter.content,
            "outline": chapter.outline,
            "highlight": chapter.highlight,
            "ending_hook": chapter.ending_hook,
            "key_twist": chapter.key_twist
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"获取章节内容失败: {str(e)}"
        )

@router.post("/generate-chapters", response_model=GenerateChaptersResponse)
def generate_chapters(
    request: GenerateChaptersRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    生成章节标题
    """
    try:
        script = db.query(Script).filter(
            Script.id == UUID(request.script_id),
            Script.user_id == current_user.id
        ).first()
        if not script:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="剧本不存在"
            )
        
        # 使用传入的章节数量生成章节标题
        chapter_count = request.chapter_count
        
        # 从文件中读取提示词
        prompt_file_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), 'core', 'generate_chapter_titles_prompt.md')
        prompt_data = read_prompt_file(prompt_file_path)
        
        # 生成用户提示词
        system_prompt = prompt_data["system_prompt"]
        user_prompt_template = prompt_data["user_prompt_template"]
        
        # 提取主角信息
        main_character_name = ""
        main_character_gender = ""
        main_character_age = ""
        main_character_cheat = ""
        main_character_personality = ""
        villains_description = ""
        
        if hasattr(script, 'main_character') and script.main_character:
            main_character = script.main_character
            if isinstance(main_character, dict):
                main_character_name = main_character.get('name', '')
                main_character_gender = main_character.get('gender', '')
                main_character_age = str(main_character.get('age', '')) if main_character.get('age') else ''
                main_character_cheat = main_character.get('golden_finger', '') or main_character.get('cheat', '')
                main_character_personality = main_character.get('personality', '')
            else:
                main_character_cheat = str(main_character)
        
        if hasattr(script, 'villains') and script.villains:
            villains = script.villains
            if isinstance(villains, list):
                # 处理多个反派
                villains_list = []
                for villain in villains:
                    if isinstance(villain, dict):
                        villain_info = []
                        if 'name' in villain:
                            villain_info.append(f"姓名：{villain['name']}")
                        if 'identity' in villain:
                            villain_info.append(f"身份：{villain['identity']}")
                        if 'motivation' in villain:
                            villain_info.append(f"动机：{villain['motivation']}")
                        elif 'motive' in villain:
                            villain_info.append(f"动机：{villain['motive']}")
                        if villain_info:
                            villains_list.append("\n".join(villain_info))
                    else:
                        villains_list.append(str(villain))
                if villains_list:
                    villains_description = "\n\n".join(villains_list)
            elif isinstance(villains, dict):
                # 处理单个反派（字典格式）
                villain_info = []
                if 'name' in villains:
                    villain_info.append(f"姓名：{villains['name']}")
                if 'identity' in villains:
                    villain_info.append(f"身份：{villains['identity']}")
                if 'motivation' in villains:
                    villain_info.append(f"动机：{villains['motivation']}")
                elif 'motive' in villains:
                    villain_info.append(f"动机：{villains['motive']}")
                if villain_info:
                    villains_description = "\n".join(villain_info)
            else:
                # 处理其他格式的反派信息
                villains_description = str(villains)
        
        user_prompt = user_prompt_template.format(
            title=script.title,
            chapter_count=chapter_count,
            genre=script.genre,
            outline=script.outline,
            main_character_name=main_character_name,
            main_character_gender=main_character_gender,
            main_character_age=main_character_age,
            main_character_cheat=main_character_cheat,
            main_character_personality=main_character_personality,
            villains_description=villains_description
        )
        
        # 检查用户是否配置了 API Key
        if not current_user.dashscope_api_key:
            raise HTTPException(
                status_code=400,
                detail="DashScope API Key 未配置，请在用户设置中配置您的 API Key"
            )

        # 调用大模型生成章节标题（返回文本格式）
        response = call_llm_text(system_prompt, user_prompt, user=current_user)

        # 检查是否是错误响应
        if response.startswith("Error:"):
            # 如果是 API Key 相关的错误，直接抛出异常
            if "API Key" in response or "api_key" in response:
                raise HTTPException(
                    status_code=400,
                    detail="DashScope API Key 未配置，请在用户设置中配置您的 API Key"
                )
            # 生成默认章节标题
            chapters = []
            for i in range(1, chapter_count + 1):
                chapters.append({
                    "title": f"第{i}章",
                    "order": i
                })
        else:
            # 解析章节标题
            chapter_titles = response.strip().split('\n')
            # 过滤空行
            chapter_titles = [title.strip() for title in chapter_titles if title.strip()]
            
            # 解析大模型返回的章节标题
            chapters = []
            for i, title in enumerate(chapter_titles, 1):
                if title.strip():
                    # 移除可能存在的**符号
                    title = title.strip().replace('**', '')
                    # 检查是否已经包含章节编号（如 "第1章" 或 "第一章"）
                    # 匹配 "第X章" 或 "第一章" 格式的章节编号
                    chapter_number_pattern = r'^第[0-9一二三四五六七八九十百千]+章'
                    if re.match(chapter_number_pattern, title):
                        # 如果已经包含章节编号，去掉后面的所有数字编号（如 "第1章 1.标题" -> "第1章 标题"）
                        # 匹配章节编号后面的数字编号（如 "1."、"1、" "1 "）
                        title = re.sub(r'(第[0-9一二三四五六七八九十百千]+章)\s*[0-9]+[\.\s]?', r'\1 ', title)
                        # 确保只有一个空格
                        title = re.sub(r'\s+', ' ', title).strip()
                    else:
                        # 如果没有章节编号，添加章节编号
                        title = f"第{i}章 {title}"
                    chapters.append({
                        "title": title,
                        "order": i
                    })
            
            # 确保生成的章节数量与要求一致
            if len(chapters) < chapter_count:
                # 如果生成的章节数量不足，补充生成
                for i in range(len(chapters) + 1, chapter_count + 1):
                    chapters.append({
                        "title": f"第{i}章",
                        "order": i
                    })
            elif len(chapters) > chapter_count:
                # 如果生成的章节数量过多，截取前chapter_count个
                chapters = chapters[:chapter_count]
        
        # 创建章节记录
        for chapter_data in chapters:
            chapter = Chapter(
                script_id=script.id,
                title=chapter_data["title"],
                order=chapter_data["order"]
            )
            db.add(chapter)
        
        db.commit()
        
        return GenerateChaptersResponse(
            chapters=chapters,
            message="章节标题生成成功"
        )
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"生成章节标题失败: {str(e)}"
        )

@router.post("/generate-chapter-content", response_model=GenerateChapterContentFromOutlineResponse)
def generate_chapter_content(
    request: GenerateChapterContentFromOutlineRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    生成章节内容
    """
    try:
        script = db.query(Script).filter(
            Script.id == UUID(request.script_id),
            Script.user_id == current_user.id
        ).first()
        if not script:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="剧本不存在"
            )
        
        # 获取章节信息
        chapter = db.query(Chapter).filter(
            Chapter.script_id == script.id,
            Chapter.order == request.chapter_order
        ).first()
        
        if not chapter:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="章节不存在"
            )
        
        # 使用请求中的章节大纲或章节的默认大纲
        chapter_outline = request.chapter_outline or chapter.outline
        if not chapter_outline:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="章节大纲不存在，请先生成章节大纲"
            )
        
        # 从文件中读取提示词
        prompt_file_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), 'core', 'generate_chapter_content_from_outline_prompt.md')
        prompt_data = read_prompt_file(prompt_file_path)
        
        # 生成用户提示词
        system_prompt = prompt_data["system_prompt"]
        user_prompt_template = prompt_data["user_prompt_template"]
        
        # 提取主角信息
        main_character_name = ""
        main_character_gender = ""
        main_character_age = ""
        main_character_cheat = ""
        main_character_personality = ""
        villains_description = ""
        
        if hasattr(script, 'main_character') and script.main_character:
            main_character = script.main_character
            if isinstance(main_character, dict):
                main_character_name = main_character.get('name', '')
                main_character_gender = main_character.get('gender', '')
                main_character_age = str(main_character.get('age', '')) if main_character.get('age') else ''
                main_character_cheat = main_character.get('golden_finger', '') or main_character.get('cheat', '')
                main_character_personality = main_character.get('personality', '')
            else:
                main_character_cheat = str(main_character)
        
        if hasattr(script, 'villains') and script.villains:
            villains = script.villains
            if isinstance(villains, list):
                # 处理多个反派
                villains_list = []
                for villain in villains:
                    if isinstance(villain, dict):
                        villain_info = []
                        if 'name' in villain:
                            villain_info.append(f"姓名：{villain['name']}")
                        if 'identity' in villain:
                            villain_info.append(f"身份：{villain['identity']}")
                        if 'motivation' in villain:
                            villain_info.append(f"动机：{villain['motivation']}")
                        elif 'motive' in villain:
                            villain_info.append(f"动机：{villain['motive']}")
                        if villain_info:
                            villains_list.append("\n".join(villain_info))
                    else:
                        villains_list.append(str(villain))
                if villains_list:
                    villains_description = "\n\n".join(villains_list)
            elif isinstance(villains, dict):
                # 处理单个反派（字典格式）
                villain_info = []
                if 'name' in villains:
                    villain_info.append(f"姓名：{villains['name']}")
                if 'identity' in villains:
                    villain_info.append(f"身份：{villains['identity']}")
                if 'motivation' in villains:
                    villain_info.append(f"动机：{villains['motivation']}")
                elif 'motive' in villains:
                    villain_info.append(f"动机：{villains['motive']}")
                if villain_info:
                    villains_description = "\n".join(villain_info)
            else:
                # 处理其他格式的反派信息
                villains_description = str(villains)
        
        user_prompt = user_prompt_template.format(
            title=script.title,
            genre=script.genre,
            chapter_title=chapter.title,
            chapter_outline=chapter_outline,
            main_character_name=main_character_name,
            main_character_gender=main_character_gender,
            main_character_age=main_character_age,
            main_character_cheat=main_character_cheat,
            main_character_personality=main_character_personality,
            villains_description=villains_description,
            chapter_order=request.chapter_order,
            outline=script.outline,
            chapter_highlight=chapter.highlight or "",
            chapter_ending_hook=chapter.ending_hook or "",
            chapter_key_twist=chapter.key_twist or ""
        )
        
        # 调用大模型生成章节内容
        response = call_llm_json(system_prompt, user_prompt, user=current_user)
        
        # 解析大模型返回的JSON响应
        chapter_content = ""
        if isinstance(response, dict) and "chapter_content" in response:
            chapter_content = response["chapter_content"]
        elif isinstance(response, dict) and "error" in response:
            logger.error(f"大模型返回错误: {response['error']}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"生成章节内容失败: {response['error']}"
            )
        else:
            logger.error(f"大模型返回格式错误: {response}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="生成章节内容失败: 大模型返回格式错误"
            )
        
        # 更新章节内容
        chapter.content = chapter_content
        if request.chapter_outline:
            chapter.outline = request.chapter_outline
        db.commit()
        
        return GenerateChapterContentFromOutlineResponse(
            chapter_content=chapter_content,
            message="章节内容生成成功"
        )
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"生成章节内容失败: {str(e)}"
        )

@router.post("/chapter-outline", response_model=ChapterOutlineResponse)
def generate_chapter_outline(
    request: ChapterOutlineRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    生成章节大纲
    """
    try:
        script = db.query(Script).filter(
            Script.id == UUID(request.script_id),
            Script.user_id == current_user.id
        ).first()
        if not script:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="剧本不存在"
            )
        
        # 获取章节信息
        chapter = db.query(Chapter).filter(
            Chapter.script_id == script.id,
            Chapter.order == request.chapter_order
        ).first()
        
        if not chapter:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="章节不存在"
            )
        
        # 从文件中读取提示词
        prompt_file_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), 'core', 'generate_chapter_outline_prompt.md')
        prompt_data = read_prompt_file(prompt_file_path)
        
        # 生成用户提示词
        system_prompt = prompt_data["system_prompt"]
        user_prompt_template = prompt_data["user_prompt_template"]
        
        # 提取主角信息
        main_character_cheat = ""
        main_character_personality = ""
        villains_description = ""
        
        if hasattr(script, 'main_character') and script.main_character:
            main_character = script.main_character
            if isinstance(main_character, dict):
                main_character_cheat = main_character.get('cheat', '')
                main_character_personality = main_character.get('personality', '')
            else:
                main_character_cheat = str(main_character)
        
        if hasattr(script, 'villains') and script.villains:
            villains = script.villains
            if isinstance(villains, list):
                # 处理多个反派
                villains_list = []
                for villain in villains:
                    if isinstance(villain, dict):
                        villain_info = []
                        if 'name' in villain:
                            villain_info.append(f"姓名：{villain['name']}")
                        if 'identity' in villain:
                            villain_info.append(f"身份：{villain['identity']}")
                        if 'motive' in villain:
                            villain_info.append(f"动机：{villain['motive']}")
                        if villain_info:
                            villains_list.append("\n".join(villain_info))
                    else:
                        villains_list.append(str(villain))
                if villains_list:
                    villains_description = "\n\n".join(villains_list)
            elif isinstance(villains, dict):
                # 处理单个反派（字典格式）
                villain_info = []
                if 'name' in villains:
                    villain_info.append(f"姓名：{villains['name']}")
                if 'identity' in villains:
                    villain_info.append(f"身份：{villains['identity']}")
                if 'motive' in villains:
                    villain_info.append(f"动机：{villains['motive']}")
                if villain_info:
                    villains_description = "\n".join(villain_info)
            else:
                # 处理其他格式的反派信息
                villains_description = str(villains)
        
        user_prompt = user_prompt_template.format(
            title=script.title,
            genre=script.genre,
            chapter_title=chapter.title,
            script_outline=script.outline,
            main_character_cheat=main_character_cheat,
            main_character_personality=main_character_personality,
            villains_description=villains_description
        )
        
        # 调用大模型生成章节大纲
        chapter_outline = call_llm_text(system_prompt, user_prompt, user=current_user)
        
        # 检查是否是错误响应
        if chapter_outline.startswith("Error:"):
            # 生成默认章节大纲
            chapter_outline = f"本章主要讲述了{chapter.title}的相关内容。"

        # 更新章节大纲
        chapter.outline = chapter_outline
        db.commit()
        
        return ChapterOutlineResponse(
            chapter_outline=chapter_outline,
            message="章节大纲生成成功"
        )
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"生成章节大纲失败: {str(e)}"
        )

@router.post("/generate-chapter-outlines", response_model=GenerateChapterOutlinesResponse)
def generate_chapter_outlines(
    request: GenerateChapterOutlinesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    生成全部章节大纲
    """
    try:
        script = db.query(Script).filter(
            Script.id == UUID(request.script_id),
            Script.user_id == current_user.id
        ).first()
        if not script:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="剧本不存在"
            )
        
        # 获取剧本的所有章节
        chapters = db.query(Chapter).filter(
            Chapter.script_id == script.id
        ).order_by(Chapter.order).all()
        
        if not chapters:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="剧本没有章节"
            )
        
        # 打印数据库中的章节信息
        logger.info("=" * 80)
        logger.info("【数据库中的章节信息】")
        for ch in chapters:
            logger.info(f"  order={ch.order}, title={ch.title}, id={ch.id}")
        logger.info("=" * 80)
        
        # 从文件中读取提示词
        prompt_file_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), 'core', 'generate_chapter_outlines_prompt.md')
        logger.info(f"提示词文件路径: {prompt_file_path}")
        
        # 检查文件是否存在
        if not os.path.exists(prompt_file_path):
            logger.error(f"提示词文件不存在: {prompt_file_path}")
        else:
            logger.info(f"提示词文件存在: {prompt_file_path}")
            logger.info(f"文件大小: {os.path.getsize(prompt_file_path)} bytes")
        
        prompt_data = read_prompt_file(prompt_file_path)
        logger.info(f"读取的提示词数据: {prompt_data}")
        
        # 生成用户提示词
        system_prompt = prompt_data["system_prompt"]
        user_prompt_template = prompt_data["user_prompt_template"]
        logger.info(f"系统提示词: {system_prompt[:100]}...")
        logger.info(f"用户提示词模板: {user_prompt_template[:100]}...")
        
        # 提取主角信息
        main_character_name = ""
        main_character_gender = ""
        main_character_age = ""
        main_character_cheat = ""
        main_character_personality = ""
        villains_description = ""
        
        if hasattr(script, 'main_character') and script.main_character:
            main_character = script.main_character
            if isinstance(main_character, dict):
                main_character_name = main_character.get('name', '')
                main_character_gender = main_character.get('gender', '')
                main_character_age = str(main_character.get('age', '')) if main_character.get('age') else ''
                main_character_cheat = main_character.get('golden_finger', '') or main_character.get('cheat', '')
                main_character_personality = main_character.get('personality', '')
            else:
                main_character_cheat = str(main_character)
        
        if hasattr(script, 'villains') and script.villains:
            villains = script.villains
            if isinstance(villains, list):
                # 处理多个反派
                villains_list = []
                for villain in villains:
                    if isinstance(villain, dict):
                        villain_info = []
                        if 'name' in villain:
                            villain_info.append(f"姓名：{villain['name']}")
                        if 'identity' in villain:
                            villain_info.append(f"身份：{villain['identity']}")
                        if 'motivation' in villain:
                            villain_info.append(f"动机：{villain['motivation']}")
                        elif 'motive' in villain:
                            villain_info.append(f"动机：{villain['motive']}")
                        if villain_info:
                            villains_list.append("\n".join(villain_info))
                    else:
                        villains_list.append(str(villain))
                if villains_list:
                    villains_description = "\n\n".join(villains_list)
            elif isinstance(villains, dict):
                # 处理单个反派（字典格式）
                villain_info = []
                if 'name' in villains:
                    villain_info.append(f"姓名：{villains['name']}")
                if 'identity' in villains:
                    villain_info.append(f"身份：{villains['identity']}")
                if 'motivation' in villains:
                    villain_info.append(f"动机：{villains['motivation']}")
                elif 'motive' in villains:
                    villain_info.append(f"动机：{villains['motive']}")
                if villain_info:
                    villains_description = "\n".join(villain_info)
            else:
                # 处理其他格式的反派信息
                villains_description = str(villains)
        
        # 生成章节标题列表
        chapter_titles = [chapter.title for chapter in chapters]
        chapter_titles_str = "\n".join([f"{i+1}. {title}" for i, title in enumerate(chapter_titles)])
        
        # 检查script对象的属性
        logger.info(f"Script对象属性: {dir(script)}")
        logger.info(f"Script标题: {script.title}")
        logger.info(f"Script题材: {script.genre}")
        logger.info(f"Script大纲: {script.outline}")
        logger.info(f"Script章节数量: {len(chapters)}")
        logger.info(f"章节标题字符串: {chapter_titles_str}")
        logger.info(f"主角姓名: {main_character_name}")
        logger.info(f"主角性别: {main_character_gender}")
        logger.info(f"主角年龄: {main_character_age}")
        logger.info(f"主角金手指: {main_character_cheat}")
        logger.info(f"主角性格: {main_character_personality}")
        logger.info(f"反派信息: {villains_description}")
        
        try:
            user_prompt = user_prompt_template.format(
                title=script.title,
                genre=script.genre,
                chapter_count=len(chapters),
                chapter_titles=chapter_titles_str,
                outline=script.outline,
                main_character_name=main_character_name,
                main_character_gender=main_character_gender,
                main_character_age=main_character_age,
                main_character_cheat=main_character_cheat,
                main_character_personality=main_character_personality,
                villains_description=villains_description
            )
            logger.info(f"生成的用户提示词: {user_prompt[:200]}...")
        except Exception as e:
            logger.error(f"生成用户提示词失败: {e}")
            import traceback
            logger.error(traceback.format_exc())
            raise
        
        # 调用大模型生成全部章节大纲
        response = call_llm_json(system_prompt, user_prompt, user=current_user)
        
        # 记录大模型返回的原始内容，用于调试
        logger.info("=" * 80)
        logger.info("【大模型返回的章节大纲原始内容开始】")
        logger.info(str(response))
        logger.info("【大模型返回的章节大纲原始内容结束】")
        logger.info("=" * 80)
        
        # 解析大模型返回的章节大纲
        chapter_outlines = []

        logger.info(f"开始解析章节大纲")

        try:
            # 检查响应是否包含错误
            if isinstance(response, dict) and "error" in response:
                logger.error(f"大模型返回错误: {response['error']}")
                if "original_content" in response:
                    logger.error(f"原始内容: {response['original_content'][:500]}...")
                # 尝试从原始内容中提取JSON
                if "original_content" in response:
                    import json
                    try:
                        chapter_data = json.loads(response['original_content'])
                        logger.info(f"成功从原始内容中解析JSON，找到 {len(chapter_data)} 个章节")
                    except json.JSONDecodeError:
                        logger.error("无法从原始内容中解析JSON，尝试从Markdown格式提取")
                        # 尝试从Markdown格式中提取章节内容
                        chapter_data = extract_chapters_from_markdown(response['original_content'])
                else:
                    chapter_data = []
            else:
                # 直接使用解析后的响应
                chapter_data = response
                logger.info(f"成功获取解析后的JSON，找到 {len(chapter_data)} 个章节")

            # 确保chapter_data是列表
            if not isinstance(chapter_data, list):
                logger.error(f"解析结果不是列表，类型: {type(chapter_data)}")
                chapter_data = []

            for i, chapter in enumerate(chapter_data):
                # 确保chapter是字典
                if not isinstance(chapter, dict):
                    logger.error(f"章节数据不是字典，类型: {type(chapter)}")
                    continue

                chapter_title = chapter.get("chapter_title", "")
                outline = chapter.get("outline", "")
                highlight = chapter.get("highlight", "")
                ending_hook = chapter.get("ending_hook", "")
                key_twist = chapter.get("key_twist", "")

                logger.info(f"处理章节 {i+1}: {chapter_title}")
                logger.info(f"  章纲内容: {outline[:50]}...")
                logger.info(f"  爽点: {highlight[:50]}...")
                logger.info(f"  结尾钩子: {ending_hook[:50]}...")
                logger.info(f"  关键反转: {key_twist[:50]}...")

                # 使用索引来确定章节序号，而不是依赖大模型返回的序号
                # 这样可以确保章纲内容与数据库中的章节一一对应
                if i < len(chapters):
                    chapter_obj = chapters[i]
                    chapter_order = chapter_obj.order

                    # 保存章纲内容到数据库
                    chapter_obj.outline = outline
                    chapter_obj.highlight = highlight
                    chapter_obj.ending_hook = ending_hook
                    chapter_obj.key_twist = key_twist

                    chapter_outlines.append({
                        "chapter_order": chapter_obj.order,
                        "outline": chapter_obj.outline,
                        "highlight": chapter_obj.highlight,
                        "ending_hook": chapter_obj.ending_hook,
                        "key_twist": chapter_obj.key_twist
                    })
                else:
                    # 如果超出章节数量，跳过
                    logger.warning(f"警告：章节索引 {i} 超出章节数量 {len(chapters)}，跳过")
                    continue
        except Exception as e:
            # 如果解析失败，记录错误
            logger.error(f"解析章节大纲失败: {e}")
            import traceback
            logger.error(traceback.format_exc())

        # 记录解析后的章节大纲，用于调试
        logger.info("=" * 80)
        logger.info("【解析后的章节大纲结果】")
        for outline in chapter_outlines:
            logger.info(f"  chapter_order={outline['chapter_order']}")
            logger.info(f"    outline={outline['outline'][:100] if outline['outline'] else 'None'}...")
            logger.info(f"    highlight={outline['highlight'][:50] if outline['highlight'] else 'None'}...")
        logger.info("=" * 80)
        
        db.commit()

        # 自动生成所有章节的内容
        logger.info("=" * 80)
        logger.info("【开始自动生成所有章节内容】")
        
        # 从文件中读取章节内容生成提示词
        content_prompt_file_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), 'core', 'generate_chapter_content_from_outline_prompt.md')
        content_prompt_data = read_prompt_file(content_prompt_file_path)
        content_system_prompt = content_prompt_data["system_prompt"]
        content_user_prompt_template = content_prompt_data["user_prompt_template"]
        
        # 提取主角信息（如果尚未提取）
        if not main_character_cheat or not main_character_personality or not main_character_name:
            if hasattr(script, 'main_character') and script.main_character:
                main_character = script.main_character
                if isinstance(main_character, dict):
                    main_character_name = main_character.get('name', '')
                    main_character_gender = main_character.get('gender', '')
                    main_character_age = str(main_character.get('age', '')) if main_character.get('age') else ''
                    main_character_cheat = main_character.get('golden_finger', '') or main_character.get('cheat', '')
                    main_character_personality = main_character.get('personality', '')
                else:
                    main_character_cheat = str(main_character)
        
        if not villains_description:
            if hasattr(script, 'villains') and script.villains:
                villains = script.villains
                if isinstance(villains, list):
                    # 处理多个反派
                    villains_list = []
                    for villain in villains:
                        if isinstance(villain, dict):
                            villain_info = []
                            if 'name' in villain:
                                villain_info.append(f"姓名：{villain['name']}")
                            if 'identity' in villain:
                                villain_info.append(f"身份：{villain['identity']}")
                            if 'motivation' in villain:
                                villain_info.append(f"动机：{villain['motivation']}")
                            elif 'motive' in villain:
                                villain_info.append(f"动机：{villain['motive']}")
                            if villain_info:
                                villains_list.append("\n".join(villain_info))
                        else:
                            villains_list.append(str(villain))
                    if villains_list:
                        villains_description = "\n\n".join(villains_list)
                elif isinstance(villains, dict):
                    # 处理单个反派（字典格式）
                    villain_info = []
                    if 'name' in villains:
                        villain_info.append(f"姓名：{villains['name']}")
                    if 'identity' in villains:
                        villain_info.append(f"身份：{villains['identity']}")
                    if 'motivation' in villains:
                        villain_info.append(f"动机：{villains['motivation']}")
                    elif 'motive' in villains:
                        villain_info.append(f"动机：{villains['motive']}")
                    if villain_info:
                        villains_description = "\n".join(villain_info)
                else:
                    # 处理其他格式的反派信息
                    villains_description = str(villains)
        
        # 使用统一的事务管理
        try:
            # 生成每个章节的内容
            generated_chapters = []
            for chapter_obj in chapters:
                logger.info(f"开始生成第 {chapter_obj.order} 章《{chapter_obj.title}》的内容")
                
                # 生成用户提示词
                content_user_prompt = content_user_prompt_template.format(
                    title=script.title,
                    genre=script.genre,
                    chapter_title=chapter_obj.title,
                    chapter_outline=chapter_obj.outline,
                    main_character_name=main_character_name,
                    main_character_gender=main_character_gender,
                    main_character_age=main_character_age,
                    main_character_cheat=main_character_cheat,
                    main_character_personality=main_character_personality,
                    villains_description=villains_description,
                    chapter_order=chapter_obj.order,
                    outline=script.outline,
                    chapter_highlight=chapter_obj.highlight or "",
                    chapter_ending_hook=chapter_obj.ending_hook or "",
                    chapter_key_twist=chapter_obj.key_twist or ""
                )
                
                # 调用大模型生成章节内容
                content_response = call_llm_json(content_system_prompt, content_user_prompt, user=current_user)
                
                # 解析大模型返回的JSON响应
                chapter_content = ""
                if isinstance(content_response, dict):
                    if "chapter_content" in content_response:
                        chapter_content = content_response["chapter_content"]
                    elif "error" in content_response:
                        logger.error(f"生成第 {chapter_obj.order} 章内容失败: {content_response['error']}")
                        # 生成默认内容
                        chapter_content = f"本章内容：{chapter_obj.title}。{chapter_obj.outline}"
                    else:
                        logger.error(f"生成第 {chapter_obj.order} 章内容失败: 大模型返回格式错误")
                        # 生成默认内容
                        chapter_content = f"本章内容：{chapter_obj.title}。{chapter_obj.outline}"
                else:
                    logger.error(f"生成第 {chapter_obj.order} 章内容失败: 大模型返回格式错误")
                    # 生成默认内容
                    chapter_content = f"本章内容：{chapter_obj.title}。{chapter_obj.outline}"
                
                # 更新章节内容
                chapter_obj.content = chapter_content
                generated_chapters.append({
                    "chapter_order": chapter_obj.order,
                    "chapter_title": chapter_obj.title,
                    "chapter_content": chapter_content[:100] + "..." if len(chapter_content) > 100 else chapter_content
                })
                
                logger.info(f"第 {chapter_obj.order} 章内容生成成功")
            
            # 统一提交事务
            db.commit()
            
            logger.info("=" * 80)
            logger.info("【章节内容生成完成】")
            for chapter in generated_chapters:
                logger.info(f"  章节 {chapter['chapter_order']}《{chapter['chapter_title']}》: {chapter['chapter_content']}")
            logger.info("=" * 80)

            return GenerateChapterOutlinesResponse(
                chapter_outlines=chapter_outlines,
                message="章节大纲和内容生成成功"
            )
        except Exception as e:
            db.rollback()
            logger.error(f"生成章节内容失败: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"生成章节内容失败: {str(e)}"
            )
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        # 检查错误信息是否与章节内容生成相关
        error_msg = str(e)
        if 'chapter_content' in error_msg:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"生成章节内容失败: {error_msg}"
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"生成章节大纲失败: {error_msg}"
            )

# 从Markdown格式中提取章节内容
def extract_chapters_from_markdown(content):
    """
    从Markdown格式的内容中提取章节信息
    """
    import re
    logger.info("开始从Markdown格式中提取章节内容")
    
    # 匹配章节标题，格式如 "### 第一章：标题"
    chapter_pattern = r'###\s*([^\n]+)'
    chapter_titles = re.findall(chapter_pattern, content)
    
    logger.info(f"从Markdown中找到 {len(chapter_titles)} 个章节标题")
    
    chapters = []
    for i, title in enumerate(chapter_titles):
        # 提取章节内容
        # 找到当前章节标题的位置
        title_pos = content.find(f"### {title}")
        if title_pos == -1:
            continue
        
        # 找到下一个章节标题的位置
        next_title_pos = content.find("### ", title_pos + 1)
        if next_title_pos == -1:
            chapter_content = content[title_pos:]
        else:
            chapter_content = content[title_pos:next_title_pos]
        
        # 提取核心情节、冲突发展、剧情亮点等信息
        outline = ""
        highlight = ""
        ending_hook = ""
        key_twist = ""
        
        # 尝试提取核心情节
        core_pattern = r'核心情节：\s*([^\n]+)'
        core_match = re.search(core_pattern, chapter_content)
        if core_match:
            outline += core_match.group(1).strip() + "\n"
        
        # 尝试提取冲突发展
        conflict_pattern = r'冲突发展：\s*([^\n]+)'
        conflict_match = re.search(conflict_pattern, chapter_content, re.DOTALL)
        if conflict_match:
            outline += "冲突发展：" + conflict_match.group(1).strip() + "\n"
        
        # 尝试提取剧情亮点
        highlight_pattern = r'剧情亮点：\s*([^\n]+)'
        highlight_match = re.search(highlight_pattern, chapter_content, re.DOTALL)
        if highlight_match:
            highlight = highlight_match.group(1).strip()
        
        # 尝试提取结尾钩子
        ending_pattern = r'结尾钩子：\s*([^\n]+)'
        ending_match = re.search(ending_pattern, chapter_content)
        if ending_match:
            ending_hook = ending_match.group(1).strip()
        
        # 尝试提取关键反转
        twist_pattern = r'关键反转：\s*([^\n]+)'
        twist_match = re.search(twist_pattern, chapter_content)
        if twist_match:
            key_twist = twist_match.group(1).strip()
        
        # 如果没有提取到outline，使用整个章节内容
        if not outline:
            outline = chapter_content.strip()
        
        # 构建章节对象
        chapter = {
            "chapter_title": title.strip(),
            "outline": outline,
            "highlight": highlight,
            "ending_hook": ending_hook,
            "key_twist": key_twist
        }
        
        chapters.append(chapter)
        logger.info(f"从Markdown中提取章节 {i+1}: {title.strip()}")
    
    logger.info(f"成功从Markdown中提取 {len(chapters)} 个章节")
    return chapters

@router.delete("/{script_id}")
def delete_script(
    script_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    删除剧本
    """
    try:
        # 查找剧本
        script = db.query(Script).filter(
            Script.id == UUID(script_id),
            Script.user_id == current_user.id
        ).first()
        if not script:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="剧本不存在"
            )
        
        # 删除剧本关联的所有章节
        db.query(Chapter).filter(Chapter.script_id == script.id).delete(synchronize_session=False)
        
        # 删除剧本
        db.delete(script)
        db.commit()
        
        return {"message": "剧本删除成功"}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"删除剧本失败: {str(e)}"
        )

@router.put("/{script_id}/chapters/{chapter_order}", response_model=UpdateChapterTitleResponse)
def update_chapter_title(
    script_id: str,
    chapter_order: int,
    request: UpdateChapterTitleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    更新章节标题
    """
    try:
        # 查找剧本
        script = db.query(Script).filter(
            Script.id == UUID(script_id),
            Script.user_id == current_user.id
        ).first()
        if not script:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="剧本不存在"
            )
        
        # 查找章节
        chapter = db.query(Chapter).filter(
            Chapter.script_id == script.id,
            Chapter.order == chapter_order
        ).first()
        if not chapter:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="章节不存在"
            )
        
        # 更新章节标题
        chapter.title = request.title
        db.commit()
        
        return UpdateChapterTitleResponse(
            message="章节标题更新成功",
            title=chapter.title
        )
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"更新章节标题失败: {str(e)}"
        )

@router.put("/chapters/{chapter_id}", response_model=UpdateChapterContentResponse)
def update_chapter_content(
    chapter_id: str,
    request: UpdateChapterContentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    更新章节内容
    """
    try:
        # 查找章节
        chapter = db.query(Chapter).filter(Chapter.id == UUID(chapter_id)).first()
        if not chapter:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="章节不存在"
            )
        
        # 验证剧本所有权
        script = db.query(Script).filter(
            Script.id == chapter.script_id,
            Script.user_id == current_user.id
        ).first()
        if not script:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="无权限操作此章节"
            )
        
        # 更新章节内容
        chapter.content = request.chapter_content
        db.commit()
        
        return UpdateChapterContentResponse(
            message="章节内容更新成功",
            chapter_content=chapter.content
        )
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"更新章节内容失败: {str(e)}"
        )
