import React, { useEffect, useState } from 'react'
import { useNavigate, Link, useSearchParams } from 'react-router-dom'
import api from '../services/api'
import { getProjects, createProject, deleteProject, checkProjectTitle } from '../services/projectService'
import { getAssetCategories } from '../services/assetsService'
import { Project, AssetCategory } from '../types'
import useStore from '../store/useStore'

const HomePage: React.FC = () => {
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

  const [projects, setProjects] = useState<Project[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const pageSize = 8
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [newProjectTitle, setNewProjectTitle] = useState('')
  const [categories, setCategories] = useState<AssetCategory[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string>('')
  const [createError, setCreateError] = useState('')
  const [isCheckingTitle, setIsCheckingTitle] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [projectToDelete, setProjectToDelete] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [filterCategoryId, setFilterCategoryId] = useState<string>(searchParams.get('category') || '')
  const { user, setAuthModalOpen } = useStore()

  useEffect(() => {
    if (user) {
      const fetchCategories = async () => {
        try {
          const cats = await getAssetCategories()
          setCategories(cats)
        } catch (e) {
          console.error('Failed to load categories', e)
        }
      }
      fetchCategories()
    } else {
      setCategories([])
    }
  }, [user])

  useEffect(() => {
    if (user) {
      loadProjects(page, searchQuery, filterCategoryId)
    } else {
      setProjects([])
      setTotal(0)
      setInitialLoading(false)
    }
  }, [user, page, filterCategoryId])

  useEffect(() => {
    if (user) {
        // Debounce search
        const timer = setTimeout(() => {
            if (page === 1) {
                loadProjects(1, searchQuery, filterCategoryId)
            } else {
                setPage(1) // This will trigger the first useEffect
            }
        }, 300)
        return () => clearTimeout(timer)
    }
  }, [searchQuery])

  const loadProjects = async (currentPage: number, search?: string, categoryId?: string) => {
    try {
      // Don't set global loading state to avoid flashing the whole page, just list loading if needed
      // Or set loading(true) if we want to show loading state
      const data = await getProjects(currentPage, pageSize, searchQuery, undefined, categoryId)
      setProjects(data?.items || [])
      setTotal(data?.total || 0)
    } catch (error: any) {
      // Ignore 401 errors as they are handled by the interceptor (auto-logout)
      if (error.response && error.response.status === 401) {
        return
      }
      console.error('Failed to load projects', error)
      setProjects([])
    } finally {
      setInitialLoading(false)
    }
  }

  useEffect(() => {
    if (!isModalOpen || !newProjectTitle.trim()) {
        setCreateError('')
        return
    }

    const timer = setTimeout(async () => {
        setIsCheckingTitle(true)
        try {
            const exists = await checkProjectTitle(newProjectTitle.trim())
            if (exists) {
                setCreateError('项目名称已存在，请使用其他名称')
            } else {
                setCreateError('')
            }
        } catch (error) {
            console.error('Failed to check project title', error)
        } finally {
            setIsCheckingTitle(false)
        }
    }, 500)

    return () => clearTimeout(timer)
  }, [newProjectTitle, isModalOpen])

  const handleCategoryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newCategory = e.target.value
    setFilterCategoryId(newCategory)
    setPage(1)
    setSearchParams(prev => {
        if (newCategory) {
            prev.set('category', newCategory)
        } else {
            prev.delete('category')
        }
        return prev
    })
  }

  const handleOpenCreateModal = async () => {
    if (!user) {
      setAuthModalOpen(true)
      return
    }
    setNewProjectTitle('')
    setSelectedCategory('')
    setCreateError('')
    setIsModalOpen(true)
    
    try {
      const cats = await getAssetCategories()
      setCategories(cats)
    } catch (e) {
      console.error('Failed to load categories', e)
    }
  }

  const handleConfirmCreate = async () => {
    if (!newProjectTitle.trim()) {
      setCreateError('请输入项目名称')
      return
    }

    try {
      setLoading(true)
      setCreateError('')
      const newProject = await createProject({ 
        title: newProjectTitle, 
        aspect_ratio: '16:9',
        type: 'video',
        asset_category_id: selectedCategory || undefined
      })
      setIsModalOpen(false)
      navigate(`/studio?projectId=${newProject.id}`)
    } catch (error) {
      console.error('Failed to create project', error)
      setCreateError('创建项目失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteClick = (e: React.MouseEvent, projectId: string) => {
    e.preventDefault()
    e.stopPropagation()
    setProjectToDelete(projectId)
    setDeleteModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return

    try {
      await deleteProject(projectToDelete)
      setDeleteModalOpen(false)
      setProjectToDelete(null)
      loadProjects(page, searchQuery, filterCategoryId)
    } catch (error) {
      console.error('Failed to delete project', error)
      alert('删除失败，请重试')
    }
  }

  const handleCreateRole = () => {
    if (!user) {
      setAuthModalOpen(true)
      return
    }
    navigate('/assets')
  }

  const handleScriptWriting = () => {
    if (!user) {
      setAuthModalOpen(true)
      return
    }
    navigate('/script-writing')
  }

  const handleCoverDesign = () => {
    if (!user) {
      setAuthModalOpen(true)
      return
    }
    navigate('/cover-design')
  }

  const [promoUrl, setPromoUrl] = useState<string | undefined>((import.meta as any).env?.VITE_PROMO_VIDEO_URL as string | undefined)
  const [promoPlaying, setPromoPlaying] = useState(false)
  const videoRef = React.useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const fetchActivePromo = async () => {
      try {
        console.log('Fetching active promo video...');
        const video = await api.get<any, any>('/promo-videos/active');
        console.log('Fetched promo video:', video);
        if (video && video.url) {
          setPromoUrl(video.url);
          console.log('Set promo URL:', video.url);
        }
      } catch (error) {
        console.error('Error fetching promo video:', error);
        // Ignore error, keep default or undefined
      }
    }
    fetchActivePromo()

    // Cleanup function to handle component unmount
    return () => {
      // Clear the promo URL to stop any ongoing video loading
      setPromoUrl(undefined)
      // If there's a video element, pause and remove it
      if (videoRef.current) {
        videoRef.current.pause()
        videoRef.current.src = ''
      }
    }
  }, [])

  return (
    <div className="text-slate-100 overflow-x-hidden">
      
      {/* Navbar Removed - Handled by Layout */}
      
      <main className="relative z-10">
        {/* Hero Section */}
        <section className="w-full max-w-[1600px] mx-auto px-6 sm:px-8 lg:px-12 py-16 lg:py-20 min-h-[40vh] flex items-center">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center w-full">
            {/* Left Content */}
            <div className="space-y-8">
              <div className="inline-flex items-center px-4 py-1.5 rounded-full bg-[#0f172a] border border-blue-900/50 text-blue-200 text-sm font-medium space-x-2 shadow-lg shadow-blue-900/20">
                <span className="w-1.5 h-1.5 bg-blue-500 rounded-full"></span>
                <span>AI驱动的角色一致性视频创作</span>
              </div>
              
              <h1 className="text-5xl lg:text-7xl font-bold leading-tight tracking-tight">
                <span className="block mb-3">让文字起舞成画</span>
                <span className="block bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-600">让角色贯穿始终</span>
              </h1>
              
              <p className="text-slate-400 text-lg lg:text-xl leading-relaxed max-w-xl">
                先建立角色素材库，再创作系列视频。AI严格保持形象一致性，告别"变脸"问题，打造专业级AI影视内容。
              </p>
              
              <div className="flex items-center space-x-6 pt-4">
                <button 
                  onClick={handleOpenCreateModal}
                  className="btn-primary px-8 py-4 rounded-xl text-lg text-white font-medium flex items-center space-x-2 group shadow-lg shadow-blue-500/20"
                >
                  <span>进入创作工作台</span>
                  <svg className="w-5 h-5 transform group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7l5 5m0 0l-5 5m5-5H6"></path>
                  </svg>
                </button>
                <Link 
                  to="/doc"
                  className="px-8 py-4 rounded-xl text-lg text-slate-300 font-medium border border-slate-700 hover:border-slate-500 hover:text-white transition-all hover:bg-white/5 flex items-center justify-center text-center"
                >
                  查看文档
                </Link>
              </div>
            </div>

            {/* Right Video Card */}
            <div className="relative animate-float w-full max-w-2xl mx-auto lg:max-w-none">
              <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl blur-xl opacity-30 group-hover:opacity-50 transition duration-1000"></div>
              <div className="video-card-glow glass-card rounded-2xl overflow-hidden cursor-pointer group border border-white/10 shadow-2xl">
                <div className="aspect-video relative bg-slate-900">
                  {promoUrl && promoPlaying ? (
                    <video
                      ref={videoRef}
                      src={promoUrl}
                      className="w-full h-full object-cover shadow-lg"
                      controls
                      autoPlay
                      controlsList="nodownload noplaybackrate"
                      disablePictureInPicture
                      onContextMenu={(e) => e.preventDefault()}
                      onEnded={() => setPromoPlaying(false)}
                      onError={(e) => {
                        // Only log warning if it's not an abort error (which happens on navigation)
                        if ((e.target as HTMLVideoElement).error?.code !== MediaError.MEDIA_ERR_ABORTED) {
                            console.warn('Promo video failed to load:', e);
                            setPromoUrl(undefined);
                        }
                      }}
                    />
                  ) : (
                    <div 
                      className="w-full h-full relative cursor-pointer group"
                      onClick={() => promoUrl && setPromoPlaying(true)}
                    >
                      {/* Video Thumbnail (First frame) */}
                      {promoUrl && (
                        <video 
                          key={promoUrl}
                          src={promoUrl}
                          className="absolute inset-0 w-full h-full object-cover"
                          preload="metadata"
                          muted
                          playsInline
                          crossOrigin="anonymous"
                          onError={(e) => {
                            // Only log warning if it's not an abort error (which happens on navigation)
                            if ((e.target as HTMLVideoElement).error?.code !== MediaError.MEDIA_ERR_ABORTED) {
                                console.warn('Promo video thumbnail failed to load:', e);
                                setPromoUrl(undefined);
                            }
                          }}
                        />
                      )}
                      
                      {/* Overlay & Play Button */}
                      <div className="absolute inset-0 bg-black/40 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                        <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center border border-white/30 group-hover:scale-110 transition-transform duration-300 shadow-xl">
                          <svg className="w-6 h-6 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M8 5v14l11-7z"/>
                          </svg>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                <div className="p-4 space-y-2">
                  <h3 className="font-semibold text-slate-100 group-hover:text-blue-400 transition-colors">你只管创意，我来生成影视</h3>
                  <p className="text-sm text-slate-500">输入文字描述，AI自动生成专业级视频内容</p>
                </div>
              </div>
              
              {/* Decoration */}
              <div className="absolute -bottom-4 -right-4 w-24 h-24 bg-gradient-to-br from-blue-500/20 to-purple-500/20 rounded-full blur-2xl"></div>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="w-full max-w-[1600px] mx-auto px-6 sm:px-8 lg:px-12 pb-12">
          <div className="grid grid-cols-3 gap-5 lg:gap-8">
            <div 
              onClick={handleCreateRole}
              className="glass-card rounded-2xl p-6 text-center hover:border-blue-500/30 transition-colors cursor-pointer group active:scale-95 duration-200"
            >
              <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
                </svg>
              </div>
              <div className="text-lg font-bold text-slate-200 mb-1">创建素材</div>
              <div className="text-sm text-slate-500">建立素材库</div>
            </div>
            <div 
              onClick={handleScriptWriting}
              className="glass-card rounded-2xl p-6 text-center hover:border-purple-500/30 transition-colors cursor-pointer group active:scale-95 duration-200"
            >
              <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-purple-500/10 flex items-center justify-center text-purple-400 group-hover:scale-110 transition-transform">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path>
                </svg>
              </div>
              <div className="text-lg font-bold text-slate-200 mb-1">编写剧本</div>
              <div className="text-sm text-slate-500">建立剧本库</div>
            </div>
            <div 
              onClick={handleCoverDesign}
              className="glass-card rounded-2xl p-6 text-center hover:border-pink-500/30 transition-colors cursor-pointer group active:scale-95 duration-200"
            >
              <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-pink-500/10 flex items-center justify-center text-pink-400 group-hover:scale-110 transition-transform">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                </svg>
              </div>
              <div className="text-lg font-bold text-slate-200 mb-1">制作封面</div>
              <div className="text-sm text-slate-500">建立封面库</div>
            </div>
          </div>
        </section>

          {/* Projects Section - Always visible, shows login prompt if not authenticated */}
          <section id="my-projects" className="w-full max-w-[1600px] mx-auto px-6 sm:px-8 lg:px-12 py-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
              <div className="flex items-center">
                <div className="w-1 h-6 bg-purple-600 mr-3 rounded-full"></div>
                <h2 className="text-xl font-bold text-slate-100">我的项目</h2>
                {user && (
                  <span className="ml-2 w-6 h-6 rounded-full bg-slate-800 text-slate-400 text-xs flex items-center justify-center font-medium border border-slate-700">
                    {total}
                  </span>
                )}
              </div>
              
              <div className="flex items-center gap-3 w-full md:w-auto">
                  <div className="relative">
                    <select
                      value={filterCategoryId}
                      onChange={handleCategoryChange}
                      className="appearance-none bg-slate-800/50 border border-slate-700 text-slate-300 rounded-lg py-2 pl-4 pr-10 focus:outline-none focus:bg-slate-800 focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 sm:text-sm transition-all cursor-pointer h-[38px] w-40"
                    >
                      <option value="">所有分类</option>
                      {categories.map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>

                <div className="relative flex-1 md:w-64 group">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <svg className="h-4 w-4 text-slate-500 group-focus-within:text-blue-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <input
                    type="text"
                    className="block w-full pl-10 pr-3 py-2 border border-slate-700 rounded-lg leading-5 bg-slate-800/50 text-slate-300 placeholder-slate-500 focus:outline-none focus:bg-slate-800 focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 sm:text-sm transition-all"
                    placeholder="搜索项目名称..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                <button 
                  onClick={handleOpenCreateModal}
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-200 transition-colors border border-slate-700 hover:border-slate-600 flex items-center space-x-2 whitespace-nowrap"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path>
                  </svg>
                  <span>{loading ? '创建中...' : '新建项目'}</span>
                </button>
              </div>
            </div>

            {!user ? (
              <div className="w-full h-[300px] bg-[#0f172a]/50 rounded-2xl border border-slate-800 flex flex-col items-center justify-center">
                <p className="text-slate-400 mb-6 text-lg">登录后查看您的项目</p>
                <button 
                  onClick={() => setAuthModalOpen(true)}
                  className="px-8 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-medium shadow-lg shadow-blue-600/20 transition-all text-base"
                >
                  立即登录
                </button>
              </div>
            ) : initialLoading ? (
              <div className="flex justify-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
              </div>
            ) : total === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 glass-card rounded-2xl border-dashed border-2 border-slate-800 bg-slate-900/30">
                <div className="w-20 h-20 bg-slate-800/80 rounded-full flex items-center justify-center mb-6 shadow-xl shadow-blue-900/10">
                  <svg className="w-10 h-10 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path>
                  </svg>
                </div>
                <h3 className="text-xl font-medium text-slate-300 mb-2">快去创建你的项目吧</h3>
                <p className="text-slate-500 mb-8 max-w-sm text-center">
                  开始你的第一个AI视频创作之旅，让创意变为现实
                </p>
                <button 
                  onClick={handleOpenCreateModal}
                  className="btn-primary px-8 py-3 rounded-xl text-white font-medium flex items-center space-x-2 group hover:shadow-lg hover:shadow-blue-600/20 transition-all"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path>
                  </svg>
                  <span>立即创建项目</span>
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {projects.map((project) => (
                  <div
                    key={project.id}
                    onClick={() => navigate(`/studio?projectId=${project.id}`)}
                    className="bg-[#0f172a] rounded-xl p-6 border border-slate-800 hover:border-slate-600 transition-all group cursor-pointer relative overflow-hidden flex flex-col justify-between min-h-[200px]"
                  >
                    <button
                      onClick={(e) => handleDeleteClick(e, project.id)}
                      className="absolute top-4 right-4 z-10 text-slate-600 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                      title="删除项目"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>

                    <div>
                      <div className="flex items-start justify-between mb-4">
                        <div className="w-12 h-12 rounded-xl bg-[#6366f1]/10 border border-[#6366f1]/20 flex items-center justify-center">
                          <svg className="w-6 h-6 text-[#6366f1]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z"></path>
                          </svg>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_STYLES[project.status || 'draft'] || STATUS_STYLES.draft}`}>
                          {STATUS_MAP[project.status || 'draft'] || project.status || '草稿'}
                        </span>
                      </div>
                      
                      <h3 className="text-lg font-bold text-white mb-1 truncate pr-8">{project.title}</h3>
                    <div className="flex items-center gap-2 mt-1">
                      {project.category_name && (
                        <span 
                          className="inline-block px-2.5 py-0.5 rounded text-xs font-medium bg-slate-700/50 text-slate-300 border border-slate-700/50 truncate max-w-[120px]"
                          title={project.category_name}
                        >
                          {project.category_name}
                        </span>
                      )}
                      <span className="text-sm text-slate-500">
                        {project.created_at ? new Date(project.created_at).toLocaleDateString() : '未知'}
                      </span>
                    </div>
                    </div>
                    
                    <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-800/50">
                      <div className="flex -space-x-2">
                        <div className="w-8 h-8 rounded-full bg-slate-700 border-2 border-[#0f172a]"></div>
                        <div className="w-8 h-8 rounded-full bg-slate-600 border-2 border-[#0f172a]"></div>
                      </div>
                      <div className="flex items-center text-blue-500 hover:text-blue-400 text-sm font-medium transition-colors">
                        <span>进入工作台</span>
                        <svg className="w-4 h-4 ml-1 transform group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 8l4 4m0 0l-4 4m4-4H3"></path>
                        </svg>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              
              {/* Pagination */}
              {total > pageSize && (
                <div className="flex justify-center mt-8 space-x-2">
                  <button
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-700 transition-colors border border-slate-700"
                  >
                    上一页
                  </button>
                  <span className="px-4 py-2 text-slate-400 flex items-center font-medium">
                    {page} / {Math.ceil(total / pageSize)}
                  </span>
                  <button
                    onClick={() => setPage(p => Math.min(Math.ceil(total / pageSize), p + 1))}
                    disabled={page >= Math.ceil(total / pageSize)}
                    className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-700 transition-colors border border-slate-700"
                  >
                    下一页
                  </button>
                </div>
              )}
              </>
            )}
          </section>
      </main>

      {/* Create Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="glass-panel p-8 rounded-3xl w-[32rem] border border-white/10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 to-purple-500"></div>
            
            <h2 className="text-2xl font-bold text-white mb-6">新建项目</h2>
            
            {createError && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm flex items-center gap-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                {createError}
              </div>
            )}
            
            <div className="mb-6">
              <label className="block text-gray-400 text-sm font-medium mb-3">
                项目名称
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={newProjectTitle}
                  onChange={(e) => setNewProjectTitle(e.target.value)}
                  placeholder="给你的大作起个名字..."
                  className={`w-full input-field rounded-xl p-4 text-base focus:ring-2 focus:ring-blue-500/50 placeholder-gray-600 mb-2 ${createError ? 'border-red-500/50 focus:border-red-500' : ''}`}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !createError && !isCheckingTitle) handleConfirmCreate()
                  }}
                />
                {isCheckingTitle && (
                  <div className="absolute right-4 top-1/2 -translate-y-1/2">
                    <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                )}
              </div>
            </div>
            
            <div className="mb-8">
              <label className="block text-gray-400 text-sm font-medium mb-3">
                素材分类 (可选)
              </label>
              <div className="relative">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full input-field rounded-xl p-4 text-base focus:ring-2 focus:ring-blue-500/50 placeholder-gray-600 appearance-none bg-[#0f172a]"
                >
                  <option value="" className="text-gray-500">不限制 (使用所有素材)</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-500">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                  </svg>
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                选择后，该项目的画面生成将优先使用指定分类下的角色素材
              </p>
            </div>
            
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-6 py-3 text-gray-400 hover:text-white hover:bg-white/5 rounded-xl transition"
                disabled={loading}
              >
                取消
              </button>
              <button
                onClick={handleConfirmCreate}
                disabled={loading || !newProjectTitle.trim() || !!createError || isCheckingTitle}
                className="px-8 py-3 brand-gradient text-white font-medium rounded-xl hover:shadow-lg hover:shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition transform active:scale-95"
              >
                {loading ? '创建中...' : '开始创作'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="glass-panel p-8 rounded-3xl w-96 border border-white/10">
            <h2 className="text-xl font-bold text-white mb-4">确认删除</h2>
            <p className="text-gray-400 mb-8 leading-relaxed">确定要删除这个项目吗？<br/>此操作无法撤销，所有数据将永久丢失。</p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setDeleteModalOpen(false)}
                className="px-5 py-2.5 text-gray-400 hover:text-white hover:bg-white/5 rounded-xl transition"
              >
                取消
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-5 py-2.5 bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500 hover:text-white rounded-xl transition"
              >
                删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default HomePage
