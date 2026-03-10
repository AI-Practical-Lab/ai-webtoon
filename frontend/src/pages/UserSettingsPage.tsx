import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getUserSettings, updateUserSettings } from '../services/userService'
import { isAuthenticated } from '../services/authService'
import useStore from '../store/useStore'

const UserSettingsPage: React.FC = () => {
  const navigate = useNavigate()
  const { user } = useStore()
  const [dashscopeApiKey, setDashscopeApiKey] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [showClearConfirm, setShowClearConfirm] = useState(false)

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate('/')
      return
    }
    
    // 加载用户设置
    const loadUserSettings = async () => {
      try {
        setIsLoading(true)
        const settings = await getUserSettings()
        setDashscopeApiKey(settings.dashscope_api_key || '')
      } catch (err) {
        setError('加载用户设置失败')
      } finally {
        setIsLoading(false)
      }
    }
    
    loadUserSettings()
  }, [navigate])

  const handleSaveApiKey = async () => {
    try {
      setIsLoading(true)
      setError('')
      setSuccess('')
      await updateUserSettings({ dashscope_api_key: dashscopeApiKey })
      setSuccess('API Key 保存成功！')
    } catch (err) {
      setError('保存 API Key 失败')
    } finally {
      setIsLoading(false)
    }
  }

  const handleClearApiKey = async () => {
    try {
      setIsLoading(true)
      setError('')
      setSuccess('')
      await updateUserSettings({ dashscope_api_key: '' })
      setDashscopeApiKey('')
      setSuccess('API Key 已清除！')
      setShowClearConfirm(false)
    } catch (err) {
      setError('清除 API Key 失败')
      setShowClearConfirm(false)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-3xl">
      <h1 className="text-2xl font-bold text-slate-100 mb-6">用户设置</h1>

      {/* 管理员提示 */}
      {user?.role === 'admin' && (
        <div className="mb-6 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
          <h3 className="text-lg font-medium text-yellow-400 mb-2">管理员提示</h3>
          <p className="text-slate-300">
            作为管理员，您可以在 <a href="/admin" className="text-yellow-400 hover:underline">系统管理-模型配置</a> 中配置全局模型和自己的 API Key，无需在此页面配置。
          </p>
        </div>
      )}

      {/* API Key 配置 */}
      <div className="bg-slate-800 rounded-lg p-6 mb-8">
        <h2 className="text-xl font-semibold text-slate-100 mb-4">DashScope API Key 配置</h2>
        <p className="text-slate-400 mb-4">
          请输入您的 DashScope API Key，用于调用 AI 模型服务。
          <br />
          <a 
            href="https://dashscope.console.aliyun.com/apiKey" 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-blue-400 hover:underline"
          >
            点击获取 API Key
          </a>
        </p>
        
        <div className="mb-4">
          <label htmlFor="apiKey" className="block text-slate-300 mb-2">API Key</label>
          <input
            id="apiKey"
            type="text"
            value={dashscopeApiKey}
            onChange={(e) => setDashscopeApiKey(e.target.value)}
            className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="sk-xxxxxxxxxxxxxxxx"
          />
        </div>
        
        <div className="flex gap-4">
          <button
            onClick={handleSaveApiKey}
            disabled={isLoading}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? '保存中...' : '保存'}
          </button>
          {dashscopeApiKey && (
            <button
              onClick={() => setShowClearConfirm(true)}
              disabled={isLoading}
              className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              清除
            </button>
          )}
        </div>
        
        {error && (
          <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400">
            {error}
          </div>
        )}
        
        {success && (
          <div className="mt-4 p-3 bg-green-500/10 border border-green-500/20 rounded-lg text-green-400">
            {success}
          </div>
        )}
      </div>

      {/* 清除确认弹窗 */}
      {showClearConfirm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-slate-800 rounded-lg p-6 max-w-md w-full">
            <h3 className="text-xl font-semibold text-slate-100 mb-4">确认清除</h3>
            <p className="text-slate-300 mb-6">
              确定要清除已配置的 API Key 吗？
            </p>
            <div className="flex gap-4 justify-end">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="px-6 py-2 bg-slate-600 hover:bg-slate-700 text-white rounded-lg font-medium transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleClearApiKey}
                disabled={isLoading}
                className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? '清除中...' : '确认清除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default UserSettingsPage
