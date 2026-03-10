import React, { useState, useEffect, useCallback } from 'react'
import { message, Spin, Popconfirm, Empty, Modal } from 'antd'
import { 
  DeleteOutlined, 
  DownloadOutlined, 
  PlusOutlined, 
  SearchOutlined, 
  ThunderboltOutlined, 
  SaveOutlined,
  ReloadOutlined,
  RobotOutlined
} from '@ant-design/icons'
import { coverService, Cover } from '../services/coverService'

const RESOLUTIONS = [
  { label: '9:16 (720x1280)', value: '9:16', w: 720, h: 1280 },
  { label: '16:9 (1280x720)', value: '16:9', w: 1280, h: 720 },
  { label: '1:1 (1080x1080)', value: '1:1', w: 1080, h: 1080 },
  { label: '3:4 (960x1280)', value: '3:4', w: 960, h: 1280 },
  { label: '4:3 (1280x960)', value: '4:3', w: 1280, h: 960 },
]

const CoverDesignPage: React.FC = () => {
  // State
  const [covers, setCovers] = useState<Cover[]>([])
  const [loading, setLoading] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  
  // Modal Form State
  const [formDescription, setFormDescription] = useState('')
  const [formTitle, setFormTitle] = useState('')
  const [formResolution, setFormResolution] = useState('9:16')
  const [generatedImage, setGeneratedImage] = useState<string | null>(null)
  const [isOptimizing, setIsOptimizing] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  
  // Optimization Modal State
  const [optimizeModalVisible, setOptimizeModalVisible] = useState(false)
  const [optimizePromptInput, setOptimizePromptInput] = useState('')
  const [optimizeResult, setOptimizeResult] = useState('')

  // Fetch covers
  const fetchCovers = useCallback(async (search?: string) => {
    setLoading(true)
    try {
      const data = await coverService.getCovers(0, 100, search)
      setCovers(data || [])
    } catch (error) {
      message.error('获取封面列表失败')
      setCovers([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCovers()
  }, [fetchCovers])

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCovers(searchText)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchText, fetchCovers])

  // Handlers
  const openOptimizeModal = () => {
    if (!formDescription.trim()) {
        message.warning('请先输入初步的画面描述')
        return
    }
    setOptimizePromptInput(formDescription)
    setOptimizeResult('')
    setOptimizeModalVisible(true)
  }

  const handlePerformOptimize = async () => {
    if (!optimizePromptInput.trim()) return
    setIsOptimizing(true)
    try {
      const res = await coverService.optimizePrompt(optimizePromptInput)
      setOptimizeResult(res.optimized_description)
    } catch (error) {
      message.error('优化失败')
    } finally {
      setIsOptimizing(false)
    }
  }

  const handleApplyOptimize = () => {
    if (!optimizeResult) return
    setFormDescription(optimizeResult)
    setOptimizeModalVisible(false)
    message.success('已应用优化结果')
  }

  const handleGenerate = async () => {
    if (!formDescription.trim()) return message.warning('请输入画面描述')
    setIsGenerating(true)
    try {
      const cover = await coverService.generateCover({
        description: formDescription,
        resolution: formResolution,
        title: formTitle
      })
      setGeneratedImage(cover.image_url)
      message.success('生成成功')
      fetchCovers(searchText) // Refresh list
    } catch (error) {
      message.error('生成失败')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await coverService.deleteCover(id)
      message.success('删除成功')
      setCovers(prev => prev.filter(c => c.id !== id))
    } catch (error) {
      message.error('删除失败')
    }
  }

  const handleDownload = async (url: string, title: string) => {
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      const blobUrl = window.URL.createObjectURL(blob)
      
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = `cover-${title || 'untitled'}.png`
      document.body.appendChild(link)
      link.click()
      
      document.body.removeChild(link)
      window.URL.revokeObjectURL(blobUrl)
    } catch (error) {
      console.error('Download failed:', error)
      message.error('下载图片失败，请重试')
    }
  }

  const openModal = () => {
    setFormDescription('')
    setFormTitle('')
    setFormResolution('9:16')
    setGeneratedImage(null)
    setIsModalOpen(true)
  }

  // Helper to get aspect ratio style
  const getAspectRatioStyle = (resValue: string) => {
    const res = RESOLUTIONS.find(r => r.value === resValue)
    if (!res) return { aspectRatio: '9/16' }
    return { aspectRatio: `${res.w}/${res.h}` }
  }

  return (
    <div className="h-screen flex flex-col bg-[#0f172a] p-8 text-white">
      <style>{`
        .glass-panel {
            background: rgba(30, 41, 59, 0.4);
            backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.06);
        }
        .glass-card {
            background: rgba(30, 41, 59, 0.6);
            backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.08);
            box-shadow: 0 4px 24px 0 rgba(0, 0, 0, 0.3);
            transition: all 0.3s ease;
            position: relative;
            overflow: hidden;
        }
        .glass-card:hover {
            border-color: rgba(96, 165, 250, 0.3);
            box-shadow: 0 8px 32px 0 rgba(59, 130, 246, 0.15);
            transform: translateY(-2px);
        }
        .input-glass {
            background: rgba(15, 23, 42, 0.6);
            border: 1px solid rgba(255, 255, 255, 0.08);
            color: #e2e8f0;
            transition: all 0.3s ease;
        }
        .input-glass:focus {
            border-color: #8B5CF6;
            box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.2);
            outline: none;
        }
        .btn-gradient {
            background: linear-gradient(135deg, #3B82F6 0%, #8B5CF6 100%);
            transition: all 0.3s ease;
            color: white;
            border: none;
        }
        .btn-gradient:hover {
            opacity: 0.9;
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);
        }
        .modal-overlay {
            background: rgba(0, 0, 0, 0.8);
            backdrop-filter: blur(8px);
            transition: all 0.3s ease;
            position: fixed;
            inset: 0;
            z-index: 1000;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .modal-content {
            background: rgba(30, 41, 59, 0.95);
            backdrop-filter: blur(20px);
            border: 1px solid rgba(255, 255, 255, 0.1);
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
            transition: all 0.3s ease;
        }
        .action-bar {
            position: absolute;
            bottom: 0;
            left: 0;
            right: 0;
            background: linear-gradient(to top, rgba(15, 23, 42, 0.95), rgba(15, 23, 42, 0.8), transparent);
            padding: 8px;
            transform: translateY(100%);
            transition: transform 0.3s ease;
            display: flex;
            flex-wrap: wrap;
            gap: 4px;
            justify-content: center;
            z-index: 10;
        }
        .glass-card:hover .action-bar {
            transform: translateY(0);
        }
        .btn-icon {
            background: rgba(51, 65, 85, 0.8);
            border: 1px solid rgba(255, 255, 255, 0.1);
            color: #e2e8f0;
            transition: all 0.2s ease;
            padding: 4px 8px;
            border-radius: 6px;
            font-size: 10px;
            display: flex;
            align-items: center;
            gap: 3px;
            backdrop-filter: blur(4px);
        }
        .btn-icon:hover {
            background: rgba(59, 130, 246, 0.3);
            border-color: rgba(59, 130, 246, 0.5);
            transform: translateY(-1px);
        }
        .btn-icon.danger:hover {
            background: rgba(239, 68, 68, 0.3);
            border-color: rgba(239, 68, 68, 0.5);
            color: #fca5a5;
        }
        .line-clamp-2 {
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }
        .custom-scrollbar::-webkit-scrollbar {
            width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
            background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
            background: rgba(255, 255, 255, 0.1);
            border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
            background: rgba(255, 255, 255, 0.2);
        }
      `}</style>

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4 flex-shrink-0">
        <div>
          <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-500">
            封面设计库
          </h1>
          <p className="text-slate-400 mt-1">管理和创作您的作品封面</p>
        </div>
        
        <div className="flex items-center gap-4 w-full md:w-auto">
          <div className="relative w-full md:w-64">
            <SearchOutlined className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input 
              type="text"
              placeholder="搜索作品描述..." 
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              className="input-glass w-full rounded-lg py-2.5 pl-10 pr-4 text-sm"
            />
          </div>
          <button 
            onClick={openModal}
            className="btn-gradient flex items-center gap-2 px-6 py-2.5 rounded-lg text-white font-medium shadow-lg shadow-blue-900/20"
          >
            <PlusOutlined />
            新增封面
          </button>
        </div>
      </div>

      {/* Grid Content */}
      <div className="flex-1 w-full min-h-0 overflow-y-auto custom-scrollbar">
        {loading && (!covers || covers.length === 0) ? (
          <div className="flex justify-center items-center h-full">
            <Spin size="large" />
          </div>
        ) : (!covers || covers.length === 0) ? (
          <div className="flex justify-center items-center h-full">
            <Empty description={<span className="text-slate-500">暂无封面，快去创建吧</span>} />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6 p-1 pb-20">
            {covers.map((cover) => (
              <div 
                key={cover.id} 
                className="glass-card rounded-xl group"
              >
                {/* Image Area */}
                <div className="aspect-[1/1] w-full relative overflow-hidden bg-slate-900">
                  {cover.image_url ? (
                    <img 
                      src={cover.image_url} 
                      alt={cover.title || 'Cover'} 
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600">
                      图片加载失败
                    </div>
                  )}
                  
                  {/* Action Bar */}
                  <div className="action-bar justify-center w-full">
                    <button 
                      className="btn-icon" 
                      onClick={() => cover.image_url && handleDownload(cover.image_url, cover.title || '')}
                      title="下载"
                    >
                        <DownloadOutlined />
                        <span>下载</span>
                    </button>
                    
                    <Popconfirm 
                        title="确定删除这张封面吗？" 
                        onConfirm={() => handleDelete(cover.id)}
                        okText="删除"
                        cancelText="取消"
                        okButtonProps={{ danger: true }}
                    >
                        <button className="btn-icon danger" title="删除">
                            <DeleteOutlined />
                            <span>删除</span>
                        </button>
                    </Popconfirm>
                  </div>
                </div>

                {/* Footer Info */}
                <div className="p-3 bg-slate-900/40 border-t border-white/5">
                  <p className="text-sm font-medium text-white truncate" title={cover.title || undefined}>
                    {cover.title || '未命名作品'}
                  </p>
                  <p className="text-xs text-slate-400 line-clamp-2 opacity-80 mt-1" title={cover.description || undefined}>
                    {cover.description || '无描述'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Loading Modal */}
      {isGenerating && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-800 p-8 rounded-2xl flex flex-col items-center gap-4 border border-slate-700 shadow-2xl">
            <Spin size="large" />
            <div className="text-white text-lg font-medium">AI 正在绘制您的封面...</div>
            <div className="text-slate-400 text-sm">预计需要 15-30 秒</div>
          </div>
        </div>
      )}

      {/* Optimization Modal */}
      {optimizeModalVisible && (
        <div className="modal-overlay" style={{ zIndex: 1100 }} onClick={() => setOptimizeModalVisible(false)}>
          <div className="modal-content w-full max-w-2xl rounded-2xl p-6 flex flex-col" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                <ThunderboltOutlined className="text-purple-500"/>
                AI 画面描述优化
            </h3>
            
            <div className="space-y-4">
                {/* Input Area */}
                <div>
                    <label className="block text-sm font-medium text-slate-400 mb-2">原始描述</label>
                    <textarea 
                        className="input-glass w-full rounded-lg p-3 text-sm h-32 resize-none"
                        placeholder="请输入您想要的画面描述..."
                        value={optimizePromptInput}
                        onChange={e => setOptimizePromptInput(e.target.value)}
                    />
                </div>

                {/* Result Area */}
                {optimizeResult && (
                    <div className="bg-purple-900/20 p-4 rounded-lg border border-purple-500/30 animate-fade-in">
                        <div className="text-xs text-purple-400 mb-2 uppercase tracking-wider flex justify-between">
                            <span>优化结果</span>
                            <span className="text-slate-500 cursor-pointer hover:text-white" onClick={() => {
                                navigator.clipboard.writeText(optimizeResult)
                                message.success('已复制')
                            }}>复制</span>
                        </div>
                        <p className="text-slate-200 text-sm whitespace-pre-wrap leading-relaxed">
                            {optimizeResult}
                        </p>
                    </div>
                )}
            </div>

            <div className="flex justify-end space-x-3 mt-6 pt-4 border-t border-white/5">
                <button 
                  className="px-4 py-2 rounded-lg text-slate-400 hover:bg-white/5 transition-colors"
                  onClick={() => setOptimizeModalVisible(false)}
                >
                  取消
                </button>
                
                {!optimizeResult ? (
                    <button 
                        className="btn-gradient px-6 py-2 rounded-lg text-white font-medium flex items-center gap-2"
                        onClick={handlePerformOptimize}
                        disabled={isOptimizing || !optimizePromptInput.trim()}
                    >
                        {isOptimizing && <Spin size="small" />}
                        {isOptimizing ? '优化中...' : '开始优化'}
                    </button>
                ) : (
                    <>
                        <button 
                            className="px-4 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                            onClick={handlePerformOptimize}
                            disabled={isOptimizing}
                        >
                           {isOptimizing ? '重试中...' : '重新优化'}
                        </button>
                        <button 
                            className="btn-gradient px-6 py-2 rounded-lg text-white font-medium"
                            onClick={handleApplyOptimize}
                        >
                            使用此描述
                        </button>
                    </>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div 
            className="modal-content rounded-2xl overflow-hidden w-[1000px] h-[80vh] flex" 
            onClick={e => e.stopPropagation()}
          >
            {/* Left Config Panel (40%) */}
            <div className="w-[40%] p-6 border-r border-slate-700/50 overflow-y-auto custom-scrollbar flex flex-col gap-6 bg-slate-900/50">
              <h2 className="text-xl font-bold text-white mb-2">新建封面</h2>
              
              {/* Title Input */}
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-2">作品名称</label>
                <input 
                  type="text"
                  placeholder="例如：我的第一部短剧" 
                  maxLength={20}
                  value={formTitle}
                  onChange={e => setFormTitle(e.target.value)}
                  className="input-glass w-full rounded-lg p-3 text-sm"
                />
              </div>

              {/* Description Input */}
              <div className="flex-1 flex flex-col">
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-sm font-medium text-slate-400">
                    画面描述 <span className="text-red-500">*</span>
                  </label>
                  <button 
                    onClick={openOptimizeModal}
                    disabled={isOptimizing || !formDescription}
                    className="text-purple-400 hover:text-purple-300 text-sm flex items-center gap-1 disabled:opacity-50"
                  >
                    {isOptimizing ? <Spin size="small" /> : <ThunderboltOutlined />}
                    AI 优化
                  </button>
                </div>
                <textarea
                  placeholder="描述画面主体、环境、光影等细节..."
                  value={formDescription}
                  onChange={e => setFormDescription(e.target.value)}
                  maxLength={200}
                  className="input-glass w-full rounded-lg p-3 text-sm flex-1 resize-none"
                  style={{ minHeight: '120px' }}
                />
              </div>

              {/* Resolution Select */}
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-2">分辨率</label>
                <div className="relative">
                  <select
                    value={formResolution}
                    onChange={e => setFormResolution(e.target.value)}
                    className="input-glass w-full rounded-lg p-3 text-sm appearance-none"
                  >
                    {RESOLUTIONS.map(res => (
                      <option key={res.value} value={res.value} className="bg-slate-800">
                        {res.label}
                      </option>
                    ))}
                  </select>
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
              </div>

              {/* Generate Button */}
              <div className="mt-auto pt-4">
                <button
                  onClick={handleGenerate}
                  disabled={isGenerating || !formDescription}
                  className="btn-gradient w-full py-3 rounded-lg text-lg font-medium shadow-lg shadow-purple-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isGenerating && <Spin size="small" />}
                  {isGenerating ? '正在制作封面...' : '开始制作'}
                </button>
              </div>
            </div>

            {/* Right Preview Panel (60%) */}
            <div className="w-[60%] bg-[#0f172a] p-8 flex flex-col items-center justify-center relative">
              <div className="absolute top-4 left-4 text-slate-500 text-sm">
                预览区域
              </div>

              {/* Canvas Area */}
              <div 
                className="relative shadow-2xl shadow-black/50 transition-all duration-500 bg-slate-800 rounded-lg overflow-hidden flex items-center justify-center"
                style={{
                  height: '70%',
                  ...getAspectRatioStyle(formResolution),
                  maxWidth: '100%'
                }}
              >
                {generatedImage ? (
                  <img 
                    src={generatedImage} 
                    alt="Preview" 
                    className="w-full h-full object-cover" 
                  />
                ) : (
                  <div className="text-center p-6">
                    <div className="w-16 h-16 mx-auto bg-slate-700/50 rounded-full flex items-center justify-center mb-4">
                      <SaveOutlined className="text-3xl text-slate-500" />
                    </div>
                    <p className="text-slate-400">配置参数后点击制作生成预览</p>
                  </div>
                )}
                
                {/* Floating Text Preview */}
                {generatedImage && (formTitle || formDescription) && (
                  <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent">
                    {formTitle && <p className="text-white font-bold text-lg drop-shadow-md">{formTitle}</p>}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              {generatedImage && (
                <div className="flex gap-4 mt-8">
                  <button 
                    onClick={() => {
                      setIsModalOpen(false)
                      fetchCovers(searchText)
                    }}
                    className="px-6 py-2.5 rounded-lg bg-green-600 hover:bg-green-500 text-white font-medium transition-colors flex items-center gap-2"
                  >
                    <SaveOutlined />
                    完成保存
                  </button>
                  <button 
                    onClick={handleGenerate}
                    disabled={isGenerating}
                    className="px-6 py-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-medium transition-colors flex items-center gap-2"
                  >
                    <ReloadOutlined />
                    重新生成
                  </button>
                  <button 
                    onClick={() => handleDownload(generatedImage, formTitle)}
                    className="px-6 py-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-medium transition-colors flex items-center gap-2"
                  >
                    <DownloadOutlined />
                    下载
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CoverDesignPage
