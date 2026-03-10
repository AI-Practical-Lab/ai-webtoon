import api from './api';
import { Scene, ScriptGenerateRequest, TaskStatus } from '../types';

export const generateScript = async (projectId: string, data: ScriptGenerateRequest): Promise<TaskStatus> => {
  return api.post(`/projects/${projectId}/script/generate`, data);
};

export const getScenes = async (projectId: string): Promise<Scene[]> => {
  return api.get(`/projects/${projectId}/scenes`, {
    params: { t: Date.now() } // Prevent caching
  });
};

export const generateSceneImages = async (
  projectId: string, 
  sceneIds?: string[], 
  forceRegenerate: boolean = false,
  frameType?: 'first' | 'last',
  useAdvancedGeneration: boolean = true
): Promise<TaskStatus> => {
  return api.post(`/projects/${projectId}/scenes/generate-images`, {
    scene_ids: sceneIds,
    force_regenerate: forceRegenerate,
    frame_type: frameType,
    use_advanced_generation: useAdvancedGeneration,
  });
};

export const updateScene = async (projectId: string, sceneId: string, data: Partial<Scene>): Promise<Scene> => {
  return api.put(`/projects/${projectId}/scenes/${sceneId}`, data);
};

export const generateSceneVideo = async (
  projectId: string,
  sceneId: string,
  data: { 
    narration_text: string; 
    visual_prompt?: string;
    subtitle_text?: string;
    visual_effect?: string;
    shot_duration?: number;
    camera_movement?: string;
  }
): Promise<TaskStatus> => {
  return api.post(`/projects/${projectId}/scenes/${sceneId}/generate-video`, data);
};

export const generateFullVideo = async (projectId: string): Promise<TaskStatus> => {
  return api.post(`/projects/${projectId}/generate-full-video`);
};

export const createScene = async (projectId: string, data: { narration_text?: string, visual_prompt?: string } = {}): Promise<Scene> => {
  return api.post(`/projects/${projectId}/scenes`, data);
};

export const deleteScene = async (projectId: string, sceneId: string): Promise<void> => {
  return api.delete(`/projects/${projectId}/scenes/${sceneId}`);
};

export const reorderScenes = async (projectId: string, sceneIds: string[]): Promise<void> => {
  return api.post(`/projects/${projectId}/scenes/reorder`, { scene_ids: sceneIds });
};

export const uploadSceneFrame = async (
  projectId: string,
  sceneId: string,
  frameType: 'first' | 'last',
  file: File
): Promise<Scene> => {
  const formData = new FormData();
  formData.append('file', file);
  return api.post(`/projects/${projectId}/scenes/${sceneId}/upload-frame?frame_type=${frameType}`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
};

export const imageFusion = async (
  projectId: string,
  sceneId: string,
  data: {
    asset_image_url: string;
    target_frame_url: string;
    frame_type: 'first' | 'last';
    fusion_requirement: string;
  }
): Promise<{ success: boolean; edited_image_url: string; fusion_prompt: string }> => {
  return api.post(`/projects/${projectId}/scenes/${sceneId}/image-fusion`, {
    ...data
  });
};
