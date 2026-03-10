export interface Project {
  id: string;
  title: string;
  aspect_ratio: string;
  status: string;
  video_url?: string;
  asset_category_id?: string;
  category_name?: string;
  description?: string;
  params?: {
    style?: string;
    topic?: string;
    duration_target?: string;
    resolution?: string;
  };
  created_at: string;
}

export interface Scene {
  id: string;
  project_id: string;
  sequence_order: number;
  narration_text: string;
  subtitle_text?: string;
  visual_prompt?: string;
  image_url?: string;
  first_frame_image_url?: string;
  last_frame_image_url?: string;
  video_url?: string;
  video_status?: string;
  visual_effect?: string;
  shot_duration?: number;
  camera_movement?: string;
  frame_description?: string;
  first_frame_description?: string;
  first_frame_shot_type?: string;
  last_frame_description?: string;
  last_frame_shot_type?: string;
}

export interface ScriptGenerateRequest {
  topic: string;
  style: string;
  duration_target: string;
  resolution?: string;
}

export interface TaskStatus {
  id: string;
  status: string;
  progress: number;
  result?: any;
  error?: string;
}

export interface User {
  id: string;
  username: string;
  role: string;
  created_at: string;
  email?: string;
  avatar_url?: string;
  last_active_at?: string;
  project_count?: number;
}

export interface Token {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface Asset {
  id: string;
  image_url?: string;
  prompt: string;
  category?: string;
  asset_type: string;
  created_at: string;
  tags?: Tag[];
}

export interface AssetCategory {
  id: string;
  name: string;
}

export interface Tag {
  id: string;
  text: string;
  created_at: string;
}

export interface CharacterDetails {
  gender: string;
  age: string;
  appearance: string;
  hairstyle: string;
  clothing: string;
  temperament: string;
  expression: string;
  body_type: string;
}

export interface MainCharacter {
  name: string;
  gender: string;
  age: number;
  personality: string;
  golden_finger: string;
}

export interface Villain {
  name: string;
  identity: string;
  motivation: string;
}

export interface Chapter {
  id: string;
  title: string;
  order: number;
  content?: string;
  outline?: string;
  highlight?: string;
  ending_hook?: string;
  key_twist?: string;
}

export interface Script {
  id: string;
  title: string;
  outline: string;
  genre: string;
  chapter_count: number;
  main_character: MainCharacter;
  villains: Villain[];
  chapters?: Chapter[];
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  dashscope_api_key?: string;
}

export interface UserSettingsUpdate {
  dashscope_api_key?: string;
}