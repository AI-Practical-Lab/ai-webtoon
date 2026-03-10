import api from './api';

export interface TaskItem {
  project_id: string;
  project_name: string;
  username: string;
  status: string;
  duration: string;
  params: any;
  created_at: string;
}

export interface TaskListResponse {
  items: TaskItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface ProjectLog {
  id: string;
  stage: string;
  status: string;
  content?: any;
  error_message?: string;
  created_at: string;
}

export interface TaskDetail {
  project_id: string;
  project_name: string;
  username: string;
  status: string;
  created_at: string;
  completed_at?: string;
  duration: string;
  params: any;
  error_code?: string;
  error_message?: string;
  logs: ProjectLog[];
}

export const getAdminTasks = async (params: any): Promise<TaskListResponse> => {
  return api.get('/tasks/admin/list', { params });
};

export const getAdminTaskDetail = async (projectId: string): Promise<TaskDetail> => {
  return api.get(`/tasks/admin/${projectId}`);
};
