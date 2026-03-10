import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getAdminTaskDetail, TaskDetail as TaskDetailType } from '../services/taskService';

const TaskDetail: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const [detail, setDetail] = useState<TaskDetailType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!projectId) return;
    const fetchDetail = async () => {
      try {
        const data = await getAdminTaskDetail(projectId);
        setDetail(data);
      } catch (err) {
        setError('加载详情失败');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [projectId]);

  if (loading) return <div className="p-8 text-white text-center">加载中...</div>;
  if (error) return <div className="p-8 text-red-500 text-center">{error}</div>;
  if (!detail) return <div className="p-8 text-gray-500 text-center">未找到任务</div>;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex justify-between items-start glass-panel p-6 rounded-2xl bg-white/5 border border-white/10">
          <div>
            <h1 className="text-2xl font-bold mb-2">{detail.project_name}</h1>
            <div className="flex items-center gap-4 text-sm text-gray-400">
              <span>ID: <span className="font-mono select-all">{detail.project_id}</span></span>
              <span>用户: {detail.username}</span>
              <span>创建: {new Date(detail.created_at).toLocaleString()}</span>
            </div>
          </div>
          <div className="text-right">
            <div className={`text-xl font-bold mb-1 ${
              detail.status === 'completed' ? 'text-green-400' :
              detail.status === 'failed' ? 'text-red-400' :
              'text-blue-400'
            }`}>
              {detail.status.toUpperCase()}
            </div>
            <div className="text-sm text-gray-400">耗时: {detail.duration}</div>
          </div>
        </div>

        {/* Error Info if failed */}
        {detail.status === 'failed' && (
          <div className="bg-red-500/10 border border-red-500/30 p-6 rounded-2xl">
            <h3 className="text-red-400 font-bold mb-2">失败原因</h3>
            <div className="font-mono text-sm text-red-300 whitespace-pre-wrap">
              {detail.error_message || '未知错误'}
            </div>
            {detail.error_code && <div className="mt-2 text-xs text-red-500">Code: {detail.error_code}</div>}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left: Logs */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-xl font-bold">全链路日志</h3>
            <div className="glass-panel p-6 rounded-2xl bg-white/5 border border-white/10">
              <div className="space-y-6">
                {detail.logs.length === 0 ? (
                  <div className="text-center text-gray-500">暂无日志</div>
                ) : (
                  detail.logs.map((log) => (
                    <div key={log.id} className="relative pl-8 border-l border-gray-700 last:border-0 pb-6 last:pb-0">
                      <div className={`absolute left-[-5px] top-0 w-2.5 h-2.5 rounded-full ${
                        log.status === 'success' ? 'bg-green-500' :
                        log.status === 'failed' ? 'bg-red-500' :
                        log.status === 'running' ? 'bg-blue-500' : 'bg-gray-500'
                      }`} />
                      
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-bold text-sm text-gray-300">{log.stage}</span>
                        <span className="text-xs text-gray-500 font-mono">
                          {new Date(log.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      
                      <div className="text-sm text-gray-400 mb-2">
                        Status: <span className={
                          log.status === 'success' ? 'text-green-400' :
                          log.status === 'failed' ? 'text-red-400' : 'text-gray-300'
                        }>{log.status}</span>
                      </div>

                      {log.error_message && (
                        <div className="bg-black/30 p-2 rounded text-xs text-red-300 font-mono mb-2">
                          {log.error_message}
                        </div>
                      )}

                      {log.content && (
                        <pre className="bg-black/30 p-3 rounded text-xs text-gray-400 overflow-x-auto font-mono">
                          {JSON.stringify(log.content, null, 2)}
                        </pre>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right: Params */}
          <div className="space-y-4">
            <h3 className="text-xl font-bold">生成参数</h3>
            <div className="glass-panel p-6 rounded-2xl bg-white/5 border border-white/10">
              <pre className="text-xs text-gray-400 whitespace-pre-wrap font-mono overflow-x-auto">
                {JSON.stringify(detail.params || {}, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TaskDetail;
