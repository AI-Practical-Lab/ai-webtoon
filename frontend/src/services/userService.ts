import api from './api';
import { UserSettings, UserSettingsUpdate } from '../types';

export const getUserSettings = async (): Promise<UserSettings> => {
  const response = await api.get('/user/settings');
  return response as UserSettings;
};

export const updateUserSettings = async (settings: UserSettingsUpdate): Promise<UserSettings> => {
  const response = await api.put('/user/settings', settings);
  return response as UserSettings;
};