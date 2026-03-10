import axios from 'axios';

const API_URL = '/api/v1/scripts';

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
    level: number;
}

export interface Script {
    id: string;
    title: string;
    content: string | null;
}

export interface CreateScriptData {
    title: string;
    content?: string;
}

export interface UpdateScriptNodeData {
    title?: string;
    content?: string;
    order_index?: number;
}

export interface AIGenerateRequest {
    project_id?: string;
    script_id?: string;
    prompt: string;
    context?: string;
    type: 'polish';
}

export interface CharacterInfo {
    name: string;
    gender: string;
    age: string;
    description: string;
    face_features?: string;
    clothing_features?: string;
    hair_features?: string;
}

export interface ExtractCharacterRequest {
    project_id?: string;
    script_id?: string;
    content: string;
}

export const getProjectScriptNodes = async (projectId: string): Promise<ScriptNode[]> => {
    const response = await axios.get(`${API_URL}/${projectId}`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export const getScriptNodes = async (scriptId: string): Promise<ScriptNode[]> => {
    const response = await axios.get(`${API_URL}/script/${scriptId}/nodes`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export const listScripts = async (): Promise<Script[]> => {
    const response = await axios.get(`${API_URL}/list`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export const createScript = async (data: CreateScriptData): Promise<Script> => {
    const response = await axios.post(`${API_URL}/create`, data, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export const deleteScript = async (scriptId: string): Promise<void> => {
    await axios.delete(`${API_URL}/library/${scriptId}`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
};

export const createScriptNode = async (data: CreateScriptNodeData): Promise<ScriptNode> => {
    const response = await axios.post(`${API_URL}/`, data, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export const updateScriptNode = async (nodeId: string, data: UpdateScriptNodeData): Promise<ScriptNode> => {
    const response = await axios.put(`${API_URL}/${nodeId}`, data, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export const deleteScriptNode = async (nodeId: string): Promise<void> => {
    await axios.delete(`${API_URL}/${nodeId}`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
};

export const generateAIContent = async (data: AIGenerateRequest): Promise<{ content: string }> => {
    const response = await axios.post(`${API_URL}/ai/generate`, data, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export const extractCharacters = async (data: ExtractCharacterRequest): Promise<CharacterInfo[]> => {
    const response = await axios.post(`${API_URL}/ai/extract-characters`, data, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export interface CreateMaterialResponse {
    status: string;
    success: number;
    skipped: number;
    failed: number;
}

export const createCharacterMaterials = async (
    ids: { project_id?: string | null; script_id?: string | null }, 
    characters: CharacterInfo[]
): Promise<CreateMaterialResponse> => {
    const response = await axios.post(`${API_URL}/ai/create-character-materials`, {
        ...ids,
        characters
    }, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export const deleteCharacterMaterials = async (projectId: string, characterName: string): Promise<{ status: string, deleted: number }> => {
    const response = await axios.delete(`${API_URL}/ai/character-materials`, {
        data: { project_id: projectId, character_name: characterName },
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};

export const updateCharacterTag = async (projectId: string, oldName: string, newName: string): Promise<{ status: string, updated: number }> => {
    const response = await axios.put(`${API_URL}/ai/character-materials/tag`, {
        project_id: projectId,
        old_name: oldName,
        new_name: newName
    }, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` }
    });
    return response.data;
};
