import { create } from 'zustand';

interface User {
  username: string;
  role?: string;
  [key: string]: any;
}

interface AppState {
  user: User | null;
  setUser: (user: User | null) => void;
  currentProject: any | null;
  setCurrentProject: (project: any) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  isRegisterMode: boolean;
  setIsRegisterMode: (isRegister: boolean) => void;
  settingsModalOpen: boolean;
  setSettingsModalOpen: (open: boolean) => void;
}

const getUserFromStorage = (): User | null => {
  try {
    const userStr = sessionStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  } catch {
    return null;
  }
};

const useStore = create<AppState>((set) => ({
  user: getUserFromStorage(),
  setUser: (user) => {
    if (user) {
      sessionStorage.setItem('user', JSON.stringify(user));
    } else {
      sessionStorage.removeItem('user');
    }
    set({ user });
  },
  currentProject: null,
  setCurrentProject: (project) => set({ currentProject: project }),
  authModalOpen: false,
  setAuthModalOpen: (open) => set({ authModalOpen: open }),
  isRegisterMode: false,
  setIsRegisterMode: (isRegister) => set({ isRegisterMode: isRegister }),
  settingsModalOpen: false,
  setSettingsModalOpen: (open) => set({ settingsModalOpen: open }),
}));

export default useStore;
