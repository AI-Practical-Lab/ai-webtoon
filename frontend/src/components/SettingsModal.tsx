import React, { useState, useEffect } from 'react';
import { getUserSettings, updateUserSettings } from '../services/userService';
import useStore from '../store/useStore';

const SettingsModal: React.FC = () => {
  const { user, settingsModalOpen, setSettingsModalOpen } = useStore();
  const [dashscopeApiKey, setDashscopeApiKey] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  useEffect(() => {
    if (settingsModalOpen && user) {
      // 每次弹框打开时，重置为隐藏状态
      setShowApiKey(false);
      loadUserSettings();
    }
  }, [settingsModalOpen, user]);

  const loadUserSettings = async () => {
    try {
      setIsLoading(true);
      const settings = await getUserSettings();
      setDashscopeApiKey(settings.dashscope_api_key || '');
    } catch (err) {
      setError('加载设置失败');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsLoading(true);
      setError('');
      setSuccess('');
      await updateUserSettings({ dashscope_api_key: dashscopeApiKey });
      setSuccess('API Key 配置成功！');
    } catch (err) {
      setError('更新设置失败');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearApiKey = async () => {
    try {
      setIsLoading(true);
      setError('');
      setSuccess('');
      await updateUserSettings({ dashscope_api_key: '' });
      setDashscopeApiKey('');
      setSuccess('API Key 已清除！');
    } catch (err) {
      setError('清除 API Key 失败');
    } finally {
      setIsLoading(false);
    }
  };

  if (!settingsModalOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-semibold text-white">用户设置</h2>
          <button
            onClick={() => setSettingsModalOpen(false)}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {error && (
          <div className="bg-red-500/20 border border-red-500/30 rounded-lg p-4 mb-4 text-red-400">
            {error}
          </div>
        )}

        {success && (
          <div className="bg-green-500/20 border border-green-500/30 rounded-lg p-4 mb-4 text-green-400">
            {success}
          </div>
        )}

        <div className="mb-6 p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg">
          <h3 className="text-lg font-medium text-blue-400 mb-2">重要说明</h3>
          <p className="text-slate-300">API Key 是您的个人敏感信息，请妥善保管，填写的API Key 您随时可以清除</p>
        </div>

        {user?.role === 'admin' && (
          <div className="mb-6 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
            <h3 className="text-lg font-medium text-yellow-400 mb-2">管理员提示</h3>
            <p className="text-slate-300">
              作为管理员，您可以在 <a href="/admin" className="text-yellow-400 hover:underline">系统管理-模型配置</a> 中配置全局模型和自己的 API Key，无需在此页面配置。
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-6">
            <label className="block text-lg font-medium text-slate-300 mb-2">
              DashScope API Key
            </label>
            <div className="relative">
              <input
                type={showApiKey ? "text" : "password"}
                value={dashscopeApiKey}
                onChange={(e) => setDashscopeApiKey(e.target.value)}
                className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-white pr-12"
                placeholder="请输入您的 DashScope API Key"
              />
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
              >
                {showApiKey ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <div className="flex justify-between">
            {dashscopeApiKey && (
              <button
                type="button"
                onClick={handleClearApiKey}
                disabled={isLoading}
                className="px-6 py-3 bg-red-600 hover:bg-red-500 text-white rounded-lg font-medium transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              >
                清除 API Key
              </button>
            )}
            <button
              type="submit"
              disabled={isLoading}
              className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white rounded-lg font-medium transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? '保存中...' : '保存 API Key'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SettingsModal;