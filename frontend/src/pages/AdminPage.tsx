import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'
import { User } from '../types'
import PromoVideoManager from '../components/admin/PromoVideoManager'
import TaskList from '../components/admin/TaskList'
import ModelSettings from '../components/admin/ModelSettings'
import OperationMonitor from '../components/admin/OperationMonitor'

type 左侧菜单 = '用户列表' | '宣传视频' | '任务中心' | '模型设置' | '操作监控'

const AdminPage: React.FC = () => {
  const navigate = useNavigate()
  const [当前菜单, 设置当前菜单] = useState<左侧菜单>('用户列表')
  const [用户列表数据, 设置用户列表数据] = useState<User[]>([])
  const [加载中, 设置加载中] = useState(false)
  const [错误信息, 设置错误信息] = useState('')
  
  // 修改密码相关状态
  const [修改密码模态框显示, 设置修改密码模态框显示] = useState(false)
  const [当前编辑用户, 设置当前编辑用户] = useState<User | null>(null)
  const [新密码, 设置新密码] = useState('')
  const [显示密码, 设置显示密码] = useState(false)

  useEffect(() => {
    const userStr = sessionStorage.getItem('user')
    if (!userStr) {
      navigate('/')
      return
    }
    try {
      const user = JSON.parse(userStr) as User
      if (user.role !== 'admin') {
        navigate('/')
        return
      }
    } catch {
      navigate('/')
      return
    }

    加载用户列表()
  }, [navigate])

  const 加载用户列表 = async () => {
    设置加载中(true)
    设置错误信息('')
    try {
      const data = await api.get<User[]>('/admin/users') as unknown as User[]
      设置用户列表数据(data)
    } catch (error) {
      console.error('加载用户列表失败', error)
      设置错误信息('加载用户列表失败，请稍后重试')
    } finally {
      设置加载中(false)
    }
  }

  const 处理删除用户 = async (user: User) => {
    if (user.role === 'admin') {
      alert('不能删除管理员账号')
      return
    }
    const 确认 = window.confirm(`确定要删除用户「${user.username}」吗？该操作不可恢复。`)
    if (!确认) return

    try {
      await api.delete(`/admin/users/${user.id}`)
      设置用户列表数据((列表) => 列表.filter((item) => item.id !== user.id))
    } catch (error: any) {
      const 消息 = error?.response?.data?.detail || '删除用户失败，请稍后重试'
      alert(消息)
    }
  }

  const 处理强制下线 = async (user: User) => {
    if (user.role === 'admin') return
    const 确认 = window.confirm(`确定要强制下线用户「${user.username}」吗？用户将需要重新登录。`)
    if (!确认) return

    try {
      await api.post(`/admin/users/${user.id}/force-logout`)
      alert('操作成功，用户已强制下线')
    } catch (error: any) {
      const 消息 = error?.response?.data?.detail || '强制下线失败'
      alert(消息)
    }
  }

  const 判断在线状态 = (user: User) => {
      if (!user.last_active_at) return false
      const lastActive = new Date(user.last_active_at).getTime()
      const now = new Date().getTime()
      // 5分钟内活跃视为在线
      return (now - lastActive) < 5 * 60 * 1000
  }

  const 打开修改密码模态框 = (user: User) => {
    设置当前编辑用户(user)
    设置新密码('')
    设置显示密码(false)
    设置修改密码模态框显示(true)
  }

  const 处理修改密码 = async () => {
    if (!当前编辑用户 || !新密码) return
    if (新密码.length < 6) {
      alert('密码长度至少需要6位')
      return
    }

    try {
      await api.post(`/admin/users/${当前编辑用户.id}/password`, { password: 新密码 })
      alert('密码修改成功')
      设置修改密码模态框显示(false)
      设置当前编辑用户(null)
      设置新密码('')
    } catch (error: any) {
      const 消息 = error?.response?.data?.detail || '修改密码失败'
      alert(消息)
    }
  }

  const 渲染主内容 = () => {
    if (当前菜单 === '宣传视频') {
      return <PromoVideoManager />
    }

    if (当前菜单 === '任务中心') {
      return <TaskList />
    }

    if (当前菜单 === '模型设置') {
      return <ModelSettings />
    }

    if (当前菜单 === '操作监控') {
      return <OperationMonitor />
    }

    if (当前菜单 === '用户列表') {
      return (
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold text-white">用户列表</h2>
            <button
              className="text-sm text-gray-400 hover:text-white transition-colors"
              onClick={加载用户列表}
            >
              刷新
            </button>
          </div>
          {错误信息 && (
            <div className="mb-4 text-red-400 text-sm bg-red-500/10 p-3 rounded-lg border border-red-500/20">
              {错误信息}
            </div>
          )}
          {加载中 ? (
            <div className="py-20 text-center text-gray-400">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
              加载中...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-white/5">
                  <tr>
                    <th className="px-4 py-3 text-left text-gray-300 font-medium">用户名</th>
                    <th className="px-4 py-3 text-left text-gray-300 font-medium">角色</th>
                    <th className="px-4 py-3 text-center text-gray-300 font-medium">项目数</th>
                    <th className="px-4 py-3 text-center text-gray-300 font-medium">状态</th>
                    <th className="px-4 py-3 text-left text-gray-300 font-medium">注册时间</th>
                    <th className="px-4 py-3 text-center text-gray-300 font-medium">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {用户列表数据.map((user) => (
                    <tr key={user.id} className="hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3 text-gray-200">{user.username}</td>
                      <td className="px-4 py-3 text-gray-200">
                        <span className={`px-2 py-1 rounded text-xs ${user.role === 'admin' ? 'bg-purple-500/20 text-purple-300' : 'bg-blue-500/20 text-blue-300'}`}>
                          {user.role === 'admin' ? '管理员' : '普通用户'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-gray-200">
                        {user.project_count || 0}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-1 rounded text-xs flex items-center justify-center gap-1 w-fit mx-auto ${判断在线状态(user) ? 'bg-green-500/20 text-green-400' : 'bg-slate-500/20 text-slate-400'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${判断在线状态(user) ? 'bg-green-400' : 'bg-slate-400'}`}></span>
                          {判断在线状态(user) ? '在线' : '离线'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-400">
                        {user.created_at
                          ? new Date(user.created_at).toLocaleString('zh-CN', { hour12: false })
                          : '-'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {user.role !== 'admin' && (
                            <>
                              <button
                                  className={`text-xs border px-2 py-1 rounded transition-colors ${
                                      判断在线状态(user)
                                          ? 'text-orange-400 hover:text-orange-300 border-orange-500/30 hover:bg-orange-500/10'
                                          : 'text-slate-600 border-slate-700 text-opacity-50 cursor-not-allowed'
                                  }`}
                                  onClick={() => 判断在线状态(user) && 处理强制下线(user)}
                                  disabled={!判断在线状态(user)}
                              >
                                  强制下线
                              </button>
                              <button
                                  className="text-red-400 hover:text-red-300 transition-colors text-xs border border-red-500/30 px-2 py-1 rounded hover:bg-red-500/10"
                                  onClick={() => 处理删除用户(user)}
                              >
                                  删除
                              </button>
                            </>
                          )}
                          <button
                              className="text-blue-400 hover:text-blue-300 transition-colors text-xs border border-blue-500/30 px-2 py-1 rounded hover:bg-blue-500/10"
                              onClick={() => 打开修改密码模态框(user)}
                          >
                              修改密码
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {用户列表数据.length === 0 && !加载中 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-12 text-center text-gray-500"
                      >
                        暂无用户数据
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )
    }

    return null
  }

  return (
    <div className="flex h-[calc(100vh-64px)]">
      <aside className="w-64 glass-panel border-r border-white/5 flex flex-col">
        <div className="px-6 py-6 border-b border-white/5 font-bold text-lg text-white">后台管理</div>
        <nav className="flex-1 py-4 px-3 space-y-1">
          <button
            onClick={() => 设置当前菜单('用户列表')}
            className={`w-full text-left px-4 py-3 rounded-xl transition-all duration-300 flex items-center gap-3 ${
              当前菜单 === '用户列表'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg'
                : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="text-xl">👥</span>
            <span className="font-medium">用户列表</span>
          </button>
          <button
            onClick={() => 设置当前菜单('宣传视频')}
            className={`w-full text-left px-4 py-3 rounded-xl transition-all duration-300 flex items-center gap-3 ${
              当前菜单 === '宣传视频'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg'
                : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="text-xl">🎬</span>
            <span className="font-medium">宣传视频</span>
          </button>
          <button
            onClick={() => 设置当前菜单('任务中心')}
            className={`w-full text-left px-4 py-3 rounded-xl transition-all duration-300 flex items-center gap-3 ${
              当前菜单 === '任务中心'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg'
                : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="text-xl">📊</span>
            <span className="font-medium">任务中心</span>
          </button>
          <button
            onClick={() => 设置当前菜单('模型设置')}
            className={`w-full text-left px-4 py-3 rounded-xl transition-all duration-300 flex items-center gap-3 ${
              当前菜单 === '模型设置'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg'
                : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="text-xl">⚙️</span>
            <span className="font-medium">模型设置</span>
          </button>
          <button
            onClick={() => 设置当前菜单('操作监控')}
            className={`w-full text-left px-4 py-3 rounded-xl transition-all duration-300 flex items-center gap-3 ${
              当前菜单 === '操作监控'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg'
                : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="text-xl">📋</span>
            <span className="font-medium">操作监控</span>
          </button>
        </nav>
      </aside>
      <main className="flex-1 p-8 overflow-auto">
        {渲染主内容()}
      </main>
      
      {/* 修改密码模态框 */}
      {修改密码模态框显示 && 当前编辑用户 && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[#1e1e2d] border border-white/10 rounded-xl p-6 w-96 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-4">修改密码 - {当前编辑用户.username}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-gray-400 text-sm mb-1">新密码</label>
                <div className="relative">
                  <input
                    type={显示密码 ? "text" : "password"}
                    className="w-full bg-black/30 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                    value={新密码}
                    onChange={(e) => 设置新密码(e.target.value)}
                    placeholder="请输入新密码"
                  />
                  <button
                    type="button"
                    onClick={() => 设置显示密码(!显示密码)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                  >
                    {显示密码 ? (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                      </svg>
                    ) : (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"></path>
                      </svg>
                    )}
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  className="px-4 py-2 rounded-lg text-gray-400 hover:bg-white/5 transition-colors"
                  onClick={() => {
                    设置修改密码模态框显示(false)
                    设置当前编辑用户(null)
                    设置新密码('')
                  }}
                >
                  取消
                </button>
                <button
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                  onClick={处理修改密码}
                >
                  确定修改
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminPage
