from uuid import UUID
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.api.v1.auth import get_db, get_current_user
from app.models.user import User
from app.models.character import Character
from app.models.project import Project

router = APIRouter()

class CharacterCreate(BaseModel):
    name: str = Field(..., max_length=15, min_length=1)
    description: str = Field(..., max_length=50, min_length=1)
    face_features: str | None = Field(None, max_length=500)
    clothing_features: str | None = Field(None, max_length=500)
    hair_features: str | None = Field(None, max_length=500)

class CharacterUpdate(BaseModel):
    name: str | None = Field(None, max_length=15, min_length=1)
    description: str | None = Field(None, max_length=50, min_length=1)
    face_features: str | None = Field(None, max_length=500)
    clothing_features: str | None = Field(None, max_length=500)
    hair_features: str | None = Field(None, max_length=500)

class CharacterResponse(BaseModel):
    id: UUID
    project_id: UUID
    name: str
    description: str | None
    face_features: str | None
    clothing_features: str | None
    hair_features: str | None
    
    class Config:
        from_attributes = True

@router.get("/project/{project_id}", response_model=List[CharacterResponse])
def get_characters(
    project_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    project = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    characters = db.query(Character).filter(Character.project_id == project_id).all()
    return characters

@router.post("/project/{project_id}", response_model=CharacterResponse)
def create_character(
    project_id: UUID,
    char_in: CharacterCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    project = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    # Check name uniqueness within project
    existing = db.query(Character).filter(
        Character.project_id == project_id,
        Character.name == char_in.name
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Character name already exists in this project")

    character = Character(
        project_id=project_id,
        name=char_in.name,
        description=char_in.description,
        face_features=char_in.face_features,
        clothing_features=char_in.clothing_features,
        hair_features=char_in.hair_features,
        tag_word=char_in.name, # Use name as default tag_word
        reference_image_url=None
    )
    db.add(character)
    db.commit()
    db.refresh(character)
    return character

@router.put("/{character_id}", response_model=CharacterResponse)
def update_character(
    character_id: UUID,
    char_in: CharacterUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    character = db.query(Character).join(Project).filter(
        Character.id == character_id,
        Project.user_id == current_user.id
    ).first()
    
    if not character:
        raise HTTPException(status_code=404, detail="Character not found")
    
    if char_in.name is not None:
        # Check uniqueness if name changed
        if char_in.name != character.name:
            existing = db.query(Character).filter(
                Character.project_id == character.project_id,
                Character.name == char_in.name
            ).first()
            if existing:
                raise HTTPException(status_code=400, detail="Character name already exists in this project")
        character.name = char_in.name
        character.tag_word = char_in.name
        
    if char_in.description is not None:
        character.description = char_in.description
    if char_in.face_features is not None:
        character.face_features = char_in.face_features
    if char_in.clothing_features is not None:
        character.clothing_features = char_in.clothing_features
    if char_in.hair_features is not None:
        character.hair_features = char_in.hair_features
    
    db.commit()
    db.refresh(character)
    return character

@router.delete("/{character_id}")
def delete_character(
    character_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    character = db.query(Character).join(Project).filter(
        Character.id == character_id,
        Project.user_id == current_user.id
    ).first()
    
    if not character:
        raise HTTPException(status_code=404, detail="Character not found")
        
    db.delete(character)
    db.commit()
    return {"status": "success"}
