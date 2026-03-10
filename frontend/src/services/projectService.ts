import api from './api';
import { Project } from '../types';

export const getProjects = async (page = 1, pageSize = 12, title?: string, type?: string, asset_category_id?: string): Promise<{ items: Project[], total: number, page: number, page_size: number }> => {
  return api.get('/projects', { params: { page, page_size: pageSize, title, type, asset_category_id } });
};

export const createProject = async (data: { title: string; aspect_ratio: string; asset_category_id?: string; category_name?: string; type?: string; description?: string }): Promise<Project> => {
  return api.post('/projects', data);
};

export const getProject = async (id: string): Promise<Project> => {
  return api.get(`/projects/${id}`);
};

export const updateProject = async (id: string, data: Partial<Project>): Promise<Project> => {
  return api.put(`/projects/${id}`, data);
};

export const checkProjectTitle = async (title: string): Promise<boolean> => {
  return api.get('/projects/check-title', { params: { title } });
};

export const deleteProject = async (id: string): Promise<void> => {
  return api.delete(`/projects/${id}`);
};
