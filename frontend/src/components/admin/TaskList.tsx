import React, { useEffect, useState, useRef } from 'react';
import { getAdminTasks, TaskItem } from '../../services/taskService';
import { Link } from 'react-router-dom';

const TaskList: React.FC = () => {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(false);
  
  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [usernameFilter, setUsernameFilter] = useState('');
  const [dateRange, setDateRange] = useState<{ start?: string; end?: string }>({});

  const STATUS_MAP: Record<string, string> = {
    draft: '草稿',
    processing: '生成中',
    completed: '已完成',
    failed: '失败'
  }

  const STATUS_STYLES: Record<string, string> = {
    draft: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    processing: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    completed: 'bg-green-500/10 text-green-400 border-green-500/20',
    failed: 'bg-red-500/10 text-red-400 border-red-500/20'
  }

  const wsRef = useRef<WebSocket | null>(null);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const params: any = {
        page,
        page_size: pageSize,
        username: usernameFilter || undefined,
        start_date: dateRange.start || undefined,
        end_date: dateRange.end || undefined,
      };
      // Handle status
      if (statusFilter) {
        params.status = [statusFilter];
      }

      const res = await getAdminTasks(params);
      setTasks(res.items);
      setTotal(res.total);
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [page, pageSize, statusFilter, usernameFilter, dateRange]); // Re-fetch when filters change

  // WebSocket for real-time updates
  useEffect(() => {
    // Determine WS protocol
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // Ideally use environment variable or derived from api base url
    // Assuming backend is on same host/port or proxied correctly in dev
    // In dev: backend is 8002, frontend 3000. Setup usually proxies /api to backend.
    // If not proxied, we need full URL.
    // Based on `vite.config.ts` (not seen but typical), /api is proxied.
    // But WS might need specific handling. 
    // Let's assume standard relative path if proxy handles WS, or hardcode/env if not.
    // Checking `setup` memory: Backend port 8002.
    
    // Let's try to construct URL. If in dev, we might need to point to 8002 directly if proxy doesn't support WS.
    // But usually we try relative first.
    // NOTE: In `api.ts`, we usually have baseURL.
    
    const wsUrl = process.env.NODE_ENV === 'development' 
      ? 'ws://localhost:8002/api/v1/tasks/ws' 
      : `${protocol}//${window.location.host}/api/v1/tasks/ws`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('TaskCenter WS Connected');
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'project_update') {
          // Update local state if project exists in current page
          setTasks(prev => prev.map(task => {
            if (task.project_id === data.project_id) {
              return { ...task, status: data.status };
            }
            return task;
          }));
        }
      } catch (e) {
        console.error('WS message parse error', e);
      }
    };

    return () => {
      ws.close();
    };
  }, []);

  return (
    <div className="glass-panel rounded-2xl p-6 min-h-[600px] flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-white">任务中心</h2>
        <button 
          onClick={fetchTasks}
          className="px-3 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-sm transition-colors"
        >
          刷新列表
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4 mb-6 p-4 bg-black/20 rounded-xl">
        <div className="flex items-center gap-2">
          <span className="text-gray-400 text-sm">状态:</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="bg-black/30 border border-gray-700 rounded-lg px-3 py-1 text-sm text-white focus:outline-none focus:border-purple-500 min-w-[120px]"
          >
            <option value="">全部状态</option>
            {Object.entries(STATUS_MAP).map(([key, label]) => (
              <option key={key} value={key} className="bg-slate-800 text-white">
                {label}
              </option>
            ))}
          </select>
        </div>
        
        <div className="flex items-center gap-2">
          <span className="text-gray-400 text-sm">用户:</span>
          <input 
            type="text" 
            value={usernameFilter}
            onChange={(e) => setUsernameFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
            placeholder="输入用户名回车..."
            className="bg-black/30 border border-gray-700 rounded-lg px-3 py-1 text-sm text-white focus:outline-none focus:border-purple-500 w-32"
          />
        </div>

        {/* Date filter could be added here */}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-x-auto">
        <table className="w-full text-left text-sm text-gray-300">
          <thead className="bg-white/5 text-gray-400 uppercase font-medium">
            <tr>
              <th className="p-3 rounded-l-lg">ID</th>
              <th className="p-3">项目名称</th>
              <th className="p-3">用户</th>
              <th className="p-3">状态</th>
              <th className="p-3">耗时</th>
              <th className="p-3">创建时间</th>
              <th className="p-3 rounded-r-lg">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {loading ? (
              <tr><td colSpan={7} className="p-8 text-center">加载中...</td></tr>
            ) : tasks.length === 0 ? (
              <tr><td colSpan={7} className="p-8 text-center text-gray-500">暂无任务</td></tr>
            ) : (
              tasks.map(task => (
                <tr key={task.project_id} className="hover:bg-white/5 transition-colors">
                  <td className="p-3 font-mono text-xs text-gray-500 max-w-[100px] truncate" title={task.project_id}>
                    {task.project_id.slice(0, 8)}...
                  </td>
                  <td className="p-3 font-medium text-white">{task.project_name}</td>
                  <td className="p-3">{task.username}</td>
                  <td className="p-3">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_STYLES[task.status] || STATUS_STYLES.draft}`}>
                      {STATUS_MAP[task.status] || task.status}
                    </span>
                  </td>
                  <td className="p-3 font-mono">{task.duration}</td>
                  <td className="p-3">{new Date(task.created_at).toLocaleString()}</td>
                  <td className="p-3">
                    <Link 
                      to={`/admin/tasks/${task.project_id}`} 
                      target="_blank"
                      className="text-purple-400 hover:text-purple-300"
                    >
                      详情
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex justify-between items-center mt-4 text-sm text-gray-400">
        <div>共 {total} 条记录</div>
        <div className="flex gap-2">
          <button 
            disabled={page === 1}
            onClick={() => setPage(p => p - 1)}
            className="px-3 py-1 rounded bg-white/5 hover:bg-white/10 disabled:opacity-50"
          >
            上一页
          </button>
          <span className="px-2 py-1">第 {page} 页</span>
          <button 
            disabled={page * pageSize >= total}
            onClick={() => setPage(p => p + 1)}
            className="px-3 py-1 rounded bg-white/5 hover:bg-white/10 disabled:opacity-50"
          >
            下一页
          </button>
        </div>
      </div>
    </div>
  );
};

export default TaskList;
