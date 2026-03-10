import React, { useState, useEffect } from 'react';
import api from '../../services/api';

interface ModelSettingsData {
  dashscope_script_model: string;
  dashscope_drama_model: string;
  dashscope_image_model: string;
  dashscope_video_model: string;
  dashscope_image_edit_model: string;
  dashscope_api_key: string;
}

const ModelSettings: React.FC = () => {
  const [modelSettings, setModelSettings] = useState<ModelSettingsData>({
    dashscope_script_model: '',
    dashscope_drama_model: '',
    dashscope_image_model: '',
    dashscope_video_model: '',
    dashscope_image_edit_model: '',
    dashscope_api_key: ''
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  const fetchModelSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<any, ModelSettingsData>('/admin/model-settings');
      setModelSettings(data);
    } catch (err: any) {
      console.error('Error fetching model settings:', err);
      if (err.response && err.response.status === 401) {
        // 未授权，跳转到登录页面
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('refresh_token');
        sessionStorage.removeItem('user');
        alert('登录已过期，请重新登录');
        window.location.href = '/';
      } else {
        setError(err.message || '加载模型设置失败');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModelSettings();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      await api.post('/admin/model-settings', modelSettings);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || '保存模型设置失败');
    } finally {
      setSaving(false);
    }
  };

  const handleInputChange = (field: keyof ModelSettingsData, value: string) => {
    setModelSettings(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const modelCards = [
    {
      key: 'dashscope_api_key' as keyof ModelSettingsData,
      title: 'API密钥',
      icon: '🔑',
      description: 'DashScope API密钥，用于调用AI服务',
      placeholder: '例如: sk-xxxxxxxxxxxxxxxx'
    },
    {
      key: 'dashscope_script_model' as keyof ModelSettingsData,
      title: '脚本生成模型',
      icon: '📝',
      description: '用于生成工作台分镜描述AI模型',
      placeholder: '例如: qwen-plus'
    },
    {
      key: 'dashscope_drama_model' as keyof ModelSettingsData,
      title: '剧本生成模型',
      icon: '📚',
      description: '用于生成剧本内容的AI模型',
      placeholder: '例如: qwen-plus'
    },
    {
      key: 'dashscope_image_model' as keyof ModelSettingsData,
      title: '图片生成模型',
      icon: '🎨',
      description: '用于生成图片和场景的AI模型',
      placeholder: '例如: wan2.2-t2i-flash'
    },
    {
      key: 'dashscope_image_edit_model' as keyof ModelSettingsData,
      title: '图片编辑模型',
      icon: '✏️',
      description: '用于编辑和修改图片的AI模型',
      placeholder: '例如: wan2.2-i2v-flash'
    },
    {
      key: 'dashscope_video_model' as keyof ModelSettingsData,
      title: '视频生成模型',
      icon: '🎬',
      description: '用于生成视频的AI模型',
      placeholder: '例如: wan2.2-i2v-flash'
    }
  ];

  return (
    <div className="glass-panel rounded-2xl p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-white">模型设置</h2>
        <div className="flex items-center space-x-4">
          <button
            className="text-sm text-gray-400 hover:text-white transition-colors"
            onClick={fetchModelSettings}
            disabled={loading}
          >
            刷新
          </button>
          <button
            className={`px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors ${saving ? 'opacity-50 cursor-not-allowed' : ''}`}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? '保存中...' : '保存设置'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 text-red-400 text-sm bg-red-500/10 p-3 rounded-lg border border-red-500/20">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 text-green-400 text-sm bg-green-500/10 p-3 rounded-lg border border-green-500/20">
          模型设置保存成功
        </div>
      )}

      {loading ? (
        <div className="py-20 text-center text-gray-400">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
          加载中...
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-6">
          {modelCards.map((card) => (
            <div
              key={card.key}
              className="bg-white/5 border border-white/10 rounded-xl p-6 hover:bg-white/10 transition-all duration-300"
            >
              <div className="flex items-center mb-4">
                <span className="text-3xl mr-3">{card.icon}</span>
                <h3 className="text-lg font-semibold text-white">{card.title}</h3>
              </div>
              <p className="text-gray-400 text-sm mb-4">{card.description}</p>
              <div>
                <label className="block text-gray-300 text-sm mb-2">{card.key === 'dashscope_api_key' ? 'API密钥' : '模型名称'}</label>
                <div className="relative">
                  <input
                    type={card.key === 'dashscope_api_key' ? (showApiKey ? 'text' : 'password') : 'text'}
                    className="w-full bg-black/30 border border-gray-700 rounded-lg px-4 py-3 pr-12 text-white focus:outline-none focus:border-blue-500 transition-colors"
                    value={modelSettings[card.key]}
                    onChange={(e) => handleInputChange(card.key, e.target.value)}
                    placeholder={card.placeholder}
                  />
                  {card.key === 'dashscope_api_key' && (
                    <button
                      type="button"
                      onClick={() => setShowApiKey(!showApiKey)}
                      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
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
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ModelSettings;