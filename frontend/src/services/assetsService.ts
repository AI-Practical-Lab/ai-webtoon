import api from './api';
import { Asset, Tag, AssetCategory, CharacterDetails } from '../types';

export const getAssets = async (page = 1, pageSize = 20, assetType?: string): Promise<Asset[]> => {
  const url = `/assets?page=${page}&page_size=${pageSize}${assetType ? `&asset_type=${assetType}` : ''}`;
  return api.get(url);
};

export const generateAsset = async (
  prompt: string,
  category?: string,
  assetType: string = 'character',
  artStyle?: string,
  characterDetails?: CharacterDetails,
  tags?: string[]
): Promise<Asset[]> => {
  const requestBody = { 
    prompt, 
    category, 
    asset_type: assetType, 
    art_style: artStyle,
    character_details: characterDetails,
    tags: tags
  };
  console.log('=== API Request Body ===', JSON.stringify(requestBody, null, 2));
  return api.post('/assets/generate', requestBody);
};

export const getAssetCategories = async (): Promise<AssetCategory[]> => {
  return api.get('/assets/categories');
};

export const deleteAssetCategory = async (name: string): Promise<void> => {
  return api.delete(`/assets/categories/${encodeURIComponent(name)}`);
};

export const deleteAsset = async (id: string): Promise<void> => {
  return api.delete(`/assets/${id}`);
};

export const updateAsset = async (id: string, category: string): Promise<Asset> => {
  return api.put(`/assets/${id}`, { category });
};

export const regenerateAsset = async (id: string, prompt?: string): Promise<Asset> => {
  return api.post(`/assets/${id}/regenerate`, { prompt });
};

export const getTags = async (assetId: string): Promise<Tag[]> => {
  return api.get(`/assets/${assetId}/tags`);
};

export const addTag = async (assetId: string, text: string): Promise<Tag> => {
  return api.post(`/assets/${assetId}/tags`, { text });
};

export const removeTag = async (assetId: string, tagId: string): Promise<void> => {
  return api.delete(`/assets/${assetId}/tags/${tagId}`);
};

export const importAsset = async (
  file: File,
  prompt: string,
  category?: string,
  assetType: string = 'character',
  tags?: string[]
): Promise<Asset> => {
  console.log('=== importAsset called ===');
  console.log('Tags received:', tags);
  console.log('Tags type:', typeof tags);
  console.log('Tags length:', tags?.length);
  
  const formData = new FormData();
  formData.append('file', file);
  formData.append('prompt', prompt);
  if (category) formData.append('category', category);
  formData.append('asset_type', assetType);
  if (tags && tags.length > 0) {
    const tagsString = tags.join(',');
    console.log('Adding tags to FormData:', tagsString);
    formData.append('tags', tagsString);
  } else {
    console.log('No tags to add');
  }
  
  // Log FormData contents
  console.log('FormData entries:');
  for (const [key, value] of formData.entries()) {
    console.log(`  ${key}:`, value);
  }
  
  return api.post('/assets/import', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
};
