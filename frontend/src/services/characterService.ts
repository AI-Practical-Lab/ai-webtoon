import api from './api';

export interface Character {
  id: string;
  project_id: string;
  name: string;
  description: string;
  face_features?: string;
  clothing_features?: string;
  hair_features?: string;
  tag_word?: string;
  reference_image_url?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreateCharacterData {
  name: string;
  description: string;
  face_features?: string;
  clothing_features?: string;
  hair_features?: string;
  tag_word?: string;
  reference_image_url?: string;
}

export interface UpdateCharacterData {
  name?: string;
  description?: string;
  face_features?: string;
  clothing_features?: string;
  hair_features?: string;
  tag_word?: string;
  reference_image_url?: string;
}

export const getCharacters = async (projectId: string): Promise<Character[]> => {
  return api.get(`/characters/project/${projectId}`);
};

export const createCharacter = async (projectId: string, data: CreateCharacterData): Promise<Character> => {
  return api.post(`/characters/project/${projectId}`, data);
};

export const updateCharacter = async (characterId: string, data: UpdateCharacterData): Promise<Character> => {
  return api.put(`/characters/${characterId}`, data);
};

export const deleteCharacter = async (characterId: string): Promise<void> => {
  return api.delete(`/characters/${characterId}`);
};
