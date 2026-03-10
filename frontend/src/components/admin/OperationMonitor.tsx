import React, { useState, useEffect } from 'react'
import api from '../../services/api'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

interface LogItem {
  id: string
  user_id: string
  username: string
  action_type: string
  action_content: string
  ip_address: string
  status: string
  details: any
  created_at: string
}

interface User {
  id: string
  username: string
}

const OperationMonitor: React.FC = () => {
  const [logs, setLogs] = useState<LogItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searchParams, setSearchParams] = useState({
    user_id: '',
    action_type: '',
    start_time: '',
    end_time: ''
  })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  
  // 登录时长统计相关状态
  const [users, setUsers] = useState<User[]>([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [days, setDays] = useState(7)
  const [loginDuration, setLoginDuration] = useState<Record<string, number>>({})
  const [loadingDuration, setLoadingDuration] = useState(false)
  const [errorDuration, setErrorDuration] = useState('')

  const loadLogs = async () => {
    setLoading(true)
    setError('')
    try {
      const params: any = {
        skip: (page - 1) * pageSize,
        limit: pageSize,
      }
      
      // 只添加非空参数
      if (searchParams.user_id) {
        params.user_id = searchParams.user_id
      }
      if (searchParams.action_type) {
        params.action_type = searchParams.action_type
      }
      if (searchParams.start_time) {
        // 将 datetime-local 格式转换为 ISO 8601 格式
        params.start_time = new Date(searchParams.start_time).toISOString()
      }
      if (searchParams.end_time) {
        // 将 datetime-local 格式转换为 ISO 8601 格式
        params.end_time = new Date(searchParams.end_time).toISOString()
      }
      
      const data = await api.get('/logs', { params }) as LogItem[]
      setLogs(data)
    } catch (err: any) {
      setError(err?.response?.data?.detail || '加载日志失败')
    } finally {
      setLoading(false)
    }
  }

  const loadUsers = async () => {
    try {
      const data = await api.get('/admin/users') as User[]
      setUsers(data)
    } catch (err) {
      console.error('加载用户列表失败', err)
    }
  }

  const loadLoginDuration = async () => {
    if (!selectedUserId) return
    
    setLoadingDuration(true)
    setErrorDuration('')
    try {
      const params = {
        user_id: selectedUserId,
        days: days
      }
      const data = await api.get('/logs/login-duration', { params }) as { duration: Record<string, number> }
      setLoginDuration(data.duration)
    } catch (err: any) {
      setErrorDuration(err?.response?.data?.detail || '加载登录时长失败')
    } finally {
      setLoadingDuration(false)
    }
  }

  useEffect(() => {
    loadLogs()
    loadUsers()
  }, [page, pageSize, searchParams])

  useEffect(() => {
    loadLoginDuration()
  }, [selectedUserId, days])

  const handleSearch = () => {
    setPage(1)
    loadLogs()
  }

  const handleReset = () => {
    setSearchParams({
      user_id: '',
      action_type: '',
      start_time: '',
      end_time: ''
    })
    setPage(1)
  }

  // 辅助函数：获取操作类型的样式类
  const getActionTypeClass = (actionType: string): string => {
    const classMap: Record<string, string> = {
      'login': 'bg-blue-500/20 text-blue-400',
      'logout': 'bg-orange-500/20 text-orange-400',
      'create': 'bg-green-500/20 text-green-400',
      'update': 'bg-purple-500/20 text-purple-400',
      'delete': 'bg-red-500/20 text-red-400',
      'config': 'bg-yellow-500/20 text-yellow-400'
    }
    return classMap[actionType] || 'bg-gray-500/20 text-gray-400'
  }

  // 辅助函数：获取操作类型的中文文本
  const getActionTypeText = (actionType: string): string => {
    const textMap: Record<string, string> = {
      'login': '登录',
      'logout': '登出',
      'create': '创建',
      'update': '更新',
      'delete': '删除',
      'config': '配置'
    }
    return textMap[actionType] || actionType
  }

  return (
    <div className="glass-panel rounded-2xl p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-white">操作监控</h2>
          <button
            className="text-sm text-gray-400 hover:text-white transition-colors"
            onClick={loadLogs}
          >
            刷新
          </button>
        </div>

        {/* 登录时长统计区域 */}
        <div className="bg-white/5 rounded-xl p-4 mb-6">
          <h3 className="text-lg font-medium text-white mb-4">用户登录时长统计</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-gray-400 text-sm mb-1">选择用户</label>
              <select
                className="w-full bg-black/30 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
              >
                <option value="">请选择用户</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.username}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-gray-400 text-sm mb-1">统计天数</label>
              <select
                className="w-full bg-black/30 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
              >
                <option value={7}>近7天</option>
                <option value={14}>近14天</option>
                <option value={30}>近30天</option>
              </select>
            </div>
          </div>
          
          {errorDuration && (
            <div className="mb-4 text-red-400 text-sm bg-red-500/10 p-3 rounded-lg border border-red-500/20">
              {errorDuration}
            </div>
          )}
          
          <div className="h-80">
            {loadingDuration ? (
              <div className="flex items-center justify-center h-full text-gray-400">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500 mr-2"></div>
                加载中...
              </div>
            ) : selectedUserId ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={Object.entries(loginDuration).map(([date, duration]) => ({ date, duration })).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                  <XAxis dataKey="date" stroke="rgba(255,255,255,0.7)" />
                  <YAxis stroke="rgba(255,255,255,0.7)" label={{ value: '登录时长 (分钟)', angle: -90, position: 'insideLeft', fill: 'rgba(255,255,255,0.7)' }} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'rgba(30,30,45,0.9)', borderColor: 'rgba(255,255,255,0.2)' }}
                    labelStyle={{ color: 'white' }}
                    itemStyle={{ color: '#6366f1' }}
                    formatter={(value: any) => [`${value.toFixed(2)} 分钟`, '登录时长']}
                  />
                  <Legend formatter={() => '登录时长'} />
                  <Line type="monotone" dataKey="duration" stroke="#6366f1" strokeWidth={2} activeDot={{ r: 8 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                请选择用户查看登录时长统计
              </div>
            )}
          </div>
        </div>

        {/* 搜索筛选区域 */}
        <div className="bg-white/5 rounded-xl p-4 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-gray-400 text-sm mb-1">用户ID</label>
              <input
                type="text"
                className="w-full bg-black/30 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                value={searchParams.user_id}
                onChange={(e) => setSearchParams({ ...searchParams, user_id: e.target.value })}
                placeholder="请输入用户ID"
              />
            </div>
            <div>
              <label className="block text-gray-400 text-sm mb-1">操作类型</label>
              <select
                className="w-full bg-black/30 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                value={searchParams.action_type}
                onChange={(e) => setSearchParams({ ...searchParams, action_type: e.target.value })}
              >
                <option value="">全部</option>
                <option value="login">登录</option>
                <option value="logout">登出</option>
                <option value="create">创建</option>
                <option value="update">更新</option>
                <option value="delete">删除</option>
                <option value="config">配置</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 text-sm mb-1">开始时间</label>
              <input
                type="datetime-local"
                className="w-full bg-black/30 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                value={searchParams.start_time}
                onChange={(e) => setSearchParams({ ...searchParams, start_time: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-gray-400 text-sm mb-1">结束时间</label>
              <input
                type="datetime-local"
                className="w-full bg-black/30 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                value={searchParams.end_time}
                onChange={(e) => setSearchParams({ ...searchParams, end_time: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button
              className="px-4 py-2 rounded-lg text-gray-400 hover:bg-white/5 transition-colors"
              onClick={handleReset}
            >
              重置
            </button>
            <button
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
              onClick={handleSearch}
            >
              搜索
            </button>
          </div>
        </div>

      {/* 错误信息 */}
      {error && (
        <div className="mb-4 text-red-400 text-sm bg-red-500/10 p-3 rounded-lg border border-red-500/20">
          {error}
        </div>
      )}

      {/* 日志列表 */}
      {loading ? (
        <div className="py-20 text-center text-gray-400">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
          加载中...
        </div>
      ) : (
        <div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-white/5">
                <tr>
                  <th className="px-4 py-3 text-left text-gray-300 font-medium">操作时间</th>
                  <th className="px-4 py-3 text-left text-gray-300 font-medium">用户</th>
                  <th className="px-4 py-3 text-left text-gray-300 font-medium">操作类型</th>
                  <th className="px-4 py-3 text-left text-gray-300 font-medium">操作内容</th>
                  <th className="px-4 py-3 text-left text-gray-300 font-medium">IP地址</th>
                  <th className="px-4 py-3 text-left text-gray-300 font-medium">状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/5 transition-colors">
                    <td className="px-4 py-3 text-gray-400">
                      {new Date(log.created_at).toLocaleString('zh-CN', { hour12: false })}
                    </td>
                    <td className="px-4 py-3 text-gray-200">{log.username}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded text-xs ${getActionTypeClass(log.action_type)}`}>
                        {getActionTypeText(log.action_type)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-200">{log.action_content}</td>
                    <td className="px-4 py-3 text-gray-400">{log.ip_address}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded text-xs ${log.status === 'success' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                        {log.status === 'success' ? '成功' : '失败'}
                      </span>
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-gray-500"
                    >
                      暂无操作日志
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* 分页 */}
          <div className="flex justify-between items-center mt-6">
            <div className="text-gray-400 text-sm">
              共 {logs.length} 条记录
            </div>
            <div className="flex gap-2">
              <button
                className={`px-3 py-1 rounded border ${page > 1 ? 'border-gray-600 text-gray-300 hover:border-gray-400' : 'border-gray-800 text-gray-600 cursor-not-allowed'}`}
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
              >
                上一页
              </button>
              <button
                className="px-3 py-1 rounded border border-gray-600 text-gray-300 hover:border-gray-400"
                onClick={() => setPage(page + 1)}
              >
                下一页
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default OperationMonitor
