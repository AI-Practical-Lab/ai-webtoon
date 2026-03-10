import React, { useState, useEffect } from 'react';
import api from '../../services/api';

interface PromoVideo {
  id: string;
  title: string;
  filename: string;
  url: string;
  is_active: boolean;
  created_at: string;
}

const PromoVideoManager: React.FC = () => {
  const [videos, setVideos] = useState<PromoVideo[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchVideos = async () => {
    setLoading(true);
    try {
      const data = await api.get<any, PromoVideo[]>('/promo-videos');
      setVideos(data);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch videos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVideos();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    
    const file = e.target.files[0];
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', file.name);

    setUploading(true);
    setError(null);
    try {
      await api.post('/promo-videos/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      fetchVideos();
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('确认删除该视频吗？')) return;
    try {
      await api.delete(`/promo-videos/${id}`);
      fetchVideos();
    } catch (err: any) {
      alert('删除失败: ' + err.message);
    }
  };

  const handleEnable = async (id: string) => {
    try {
      await api.post(`/promo-videos/${id}/enable`);
      fetchVideos();
    } catch (err: any) {
      alert('启用失败: ' + err.message);
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-white">宣传视频管理</h2>
        <div className="flex items-center space-x-4">
            <label className={`cursor-pointer px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors ${uploading ? 'opacity-50 cursor-not-allowed' : ''}`}>
                {uploading ? '上传中...' : '上传视频'}
                <input 
                    type="file" 
                    accept="video/*" 
                    className="hidden" 
                    onChange={handleUpload}
                    disabled={uploading}
                />
            </label>
            <button
              className="text-sm text-gray-400 hover:text-white transition-colors"
              onClick={fetchVideos}
            >
              刷新
            </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 text-red-400 text-sm bg-red-500/10 p-3 rounded-lg border border-red-500/20">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-20 text-center text-gray-400">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
          加载中...
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-white/5">
              <tr>
                <th className="px-4 py-3 text-left text-gray-300 font-medium">预览</th>
                <th className="px-4 py-3 text-left text-gray-300 font-medium">标题</th>
                <th className="px-4 py-3 text-left text-gray-300 font-medium">状态</th>
                <th className="px-4 py-3 text-left text-gray-300 font-medium">上传时间</th>
                <th className="px-4 py-3 text-right text-gray-300 font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {videos.map((video) => (
                <tr key={video.id} className="hover:bg-white/5 transition-colors">
                  <td className="px-4 py-3">
                    <video src={video.url} className="w-24 h-16 object-cover rounded bg-black" />
                  </td>
                  <td className="px-4 py-3 text-white">{video.title}</td>
                  <td className="px-4 py-3">
                    {video.is_active ? (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-500/20 text-green-400 border border-green-500/30">
                            已启用
                        </span>
                    ) : (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-slate-500/20 text-slate-400 border border-slate-500/30">
                            未启用
                        </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-400">
                    {new Date(video.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {!video.is_active && (
                        <button 
                            onClick={() => handleEnable(video.id)}
                            className="text-blue-400 hover:text-blue-300 transition-colors"
                        >
                            启用
                        </button>
                    )}
                    <button 
                        onClick={() => handleDelete(video.id)}
                        className="text-red-400 hover:text-red-300 transition-colors"
                    >
                        删除
                    </button>
                  </td>
                </tr>
              ))}
              {videos.length === 0 && (
                <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-gray-500">
                        暂无宣传视频
                    </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default PromoVideoManager;
