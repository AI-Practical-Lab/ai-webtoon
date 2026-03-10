import api from './api';

export interface ScriptNode {
  id: string;
  project_id: string | null;
  script_id: string | null;
  parent_id: string | null;
  title: string;
  content: string | null;
  order_index: number;
  level: number;
  children: ScriptNode[];
}

export interface CreateScriptNodeData {
  project_id?: string | null;
  script_id?: string | null;
  parent_id?: string | null;
  title: string;
  content?: string;
  order_index?: number;
  level?: number;
}

export interface UpdateScriptNodeData {
  title?: string;
  content?: string;
  order_index?: number;
}

export const getProjectScriptNodes = async (projectId: string): Promise<ScriptNode[]> => {
  return api.get(`/scripts/${projectId}`);
};

export const getScriptNodes = async (scriptId: string): Promise<ScriptNode[]> => {
  return api.get(`/scripts/script/${scriptId}/nodes`);
};

export const createScriptNode = async (data: CreateScriptNodeData): Promise<ScriptNode> => {
  return api.post('/scripts/', data);
};

export const updateScriptNode = async (id: string, data: UpdateScriptNodeData): Promise<ScriptNode> => {
  return api.put(`/scripts/${id}`, data);
};

export const deleteScriptNode = async (id: string): Promise<void> => {
  return api.delete(`/scripts/${id}`);
};
