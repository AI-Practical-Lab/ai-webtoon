import React, { useEffect, useState } from 'react'
import { useSearchParams, useLocation } from 'react-router-dom'
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { getProject, updateProject } from '../services/projectService'
import { getScenes, generateScript, generateSceneImages, generateSceneVideo, updateScene, createScene, deleteScene, reorderScenes, uploadSceneFrame } from '../services/sceneService'
import { getAssetCategories } from '../services/assetsService'
import { SortableSceneItem } from '../components/SortableSceneItem';
import { Project, Scene, AssetCategory } from '../types'

import { SceneZoomModal } from '../components/SceneZoomModal'

const StudioPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const projectId = searchParams.get('projectId')
  
  const [project, setProject] = useState<Project | null>(null)
  const [scenes, setScenes] = useState<Scene[]>([])
  const [categories, setCategories] = useState<AssetCategory[]>([])
  const [selectedScene, setSelectedScene] = useState<Scene | null>(null);
  const [selectedFrameType, setSelectedFrameType] = useState<'first' | 'last'>('first');
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [generatingImages, setGeneratingImages] = useState(false)
  const [regeneratingTarget, setRegeneratingTarget] = useState<'all' | string | null>(null)
  const [generatingSceneVideo, setGeneratingSceneVideo] = useState(false)
  
  const [topic, setTopic] = useState(location.state?.initialTopic || '')
  const [style, setStyle] = useState('Q版国风')
  const [duration, setDuration] = useState('10')
  const [resolution, setResolution] = useState('720*1280')
  const [refreshKey, setRefreshKey] = useState(0)
  const [zoomModalOpen, setZoomModalOpen] = useState(false)
  const [zoomScene, setZoomScene] = useState<Scene | null>(null)
  
  const [showVideoPreviewModal, setShowVideoPreviewModal] = useState(false)
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null)

  useEffect(() => {
    getAssetCategories().then(setCategories).catch(console.error)
  }, [])

  const handleCategoryChange = async (categoryId: string) => {
    if (!project) return
    try {
        // Optimistic update
        const oldCategory = project.asset_category_id
        setProject(prev => prev ? { ...prev, asset_category_id: categoryId } : null)

        try {
            await updateProject(project.id, { asset_category_id: categoryId })
        } catch (error) {
            // Revert on failure
            setProject(prev => prev ? { ...prev, asset_category_id: oldCategory } : null)
            throw error
        }
    } catch (error) {
        console.error('Failed to update category', error)
        alert('修改分类失败')
    }
  }

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0')
    const s = Math.floor(seconds % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }

  const totalDuration = scenes.reduce((acc, s) => acc + (s.shot_duration || 5), 0)

  useEffect(() => {
    if (projectId) {
      loadData(projectId)
    }
  }, [projectId])

  const loadData = async (id: string, showLoading: boolean = true) => {
    try {
      if (showLoading) setLoading(true)
      const [projData, scenesData] = await Promise.all([
        getProject(id),
        getScenes(id)
      ])
      setProject(projData)
      setScenes(scenesData)
      setRefreshKey(prev => prev + 1)

      // Update style from project params if available
      if (projData.params?.style) {
        setStyle(projData.params.style)
      }

      // Update selectedScene if it exists, otherwise select the first one
      if (selectedScene) {
        const updatedSelectedScene = scenesData.find(s => s.id === selectedScene.id)
        if (updatedSelectedScene) {
          setSelectedScene(updatedSelectedScene)
        }
      } else if (scenesData.length > 0) {
        // Auto-select the first scene if none is selected
        setSelectedScene(scenesData[0])
      }

      // Update zoomScene if modal is open
      if (zoomModalOpen && zoomScene) {
        const updatedZoomScene = scenesData.find(s => s.id === zoomScene.id)
        if (updatedZoomScene) {
          setZoomScene(updatedZoomScene)
        }
      }
    } catch (error) {
      console.error('Failed to load studio data', error)
    } finally {
      if (showLoading) setLoading(false)
    }
  }

  const handleGenerateScript = async () => {
    if (!projectId || !topic) return
    
    try {
      setGenerating(true)
      // 1. 生成剧本
      await generateScript(projectId, {
        topic,
        style,
        duration_target: duration,
        resolution
      })
      
      // 2. 重新加载数据
      await loadData(projectId)
    } catch (error: any) {
      console.error('Failed to generate script', error)
      const errorMsg = error?.response?.data?.detail || error?.message || ''
      if (errorMsg.includes('API KEY') || errorMsg.includes('模型设置')) {
        alert('模型配置缺失，请前往"系统设置-模型设置"页面配置 API KEY')
      } else {
        alert('生成失败，请重试')
      }
    } finally {
      setGenerating(false)
    }
  }

  const handleSceneUpdate = (field: keyof Scene, value: any) => {
    if (!selectedScene) return

    const updatedScene = { ...selectedScene, [field]: value }
    setSelectedScene(updatedScene)

    setScenes((prevScenes) =>
      prevScenes.map((s) => (s.id === updatedScene.id ? updatedScene : s))
    )
  }

  const handleGenerateImages = async (scene: Scene) => {
    if (!projectId) return
    try {
      setGeneratingImages(true)
      setRegeneratingTarget(scene.id)
      
      // 1. Update Scene Prompt & Attributes
      try {
        // Only update first_frame_description and last_frame_description if they have values
        // This allows the backend to use frame_description as fallback
        const updateData: any = {
          visual_prompt: scene.visual_prompt,
          shot_duration: scene.shot_duration,
          subtitle_text: scene.subtitle_text,
          narration_text: scene.narration_text,
          camera_movement: scene.camera_movement,
          visual_effect: scene.visual_effect,
          frame_description: scene.frame_description,
          first_frame_shot_type: scene.first_frame_shot_type,
          last_frame_shot_type: scene.last_frame_shot_type
        }
        
        // Only include first_frame_description and last_frame_description if they are not undefined
        if (scene.first_frame_description !== undefined) {
          updateData.first_frame_description = scene.first_frame_description
        }
        if (scene.last_frame_description !== undefined) {
          updateData.last_frame_description = scene.last_frame_description
        }
        
        await updateScene(projectId, scene.id, updateData)
      } catch (saveError) {
        console.error('Failed to save scene before generation', saveError)
        alert('保存属性设置失败，无法继续生成')
        setGeneratingImages(false)
        setRegeneratingTarget(null)
        return
      }
      
      // 2. Trigger Image Generation
      await generateSceneImages(projectId, [scene.id], true)
      
      // 3. Reload Data
      await loadData(projectId, false)
    } catch (error: any) {
      console.error('Failed to generate images', error)
      const errorMsg = error?.response?.data?.detail || error?.message || ''
      if (errorMsg.includes('API KEY') || errorMsg.includes('模型设置')) {
        alert('模型配置缺失，请前往"系统设置-模型设置"页面配置 API KEY')
      } else {
        alert('画面生成失败，请重试')
      }
    } finally {
      setGeneratingImages(false)
      setRegeneratingTarget(null)
    }
  }

  const handleZoomScene = (scene: Scene) => {
    setZoomScene(scene)
    setZoomModalOpen(true)
  }

  const handleSaveAndRegenerate = async (sceneId: string, updates: {
    first_frame_description?: string;
    last_frame_description?: string;
    first_frame_shot_type?: string;
    last_frame_shot_type?: string;
  }, frameType: 'first' | 'last') => {
    if (!projectId) return
    
    // 1. Save updates
    await updateScene(projectId, sceneId, updates)
    
    // 2. Reload data to reflect changes
    await loadData(projectId, false)
    
    // 3. Generate single frame image with frameType parameter
    try {
      await generateSceneImages(projectId, [sceneId], true, frameType)
      
      // 4. Reload data again to get new images
      await loadData(projectId, false)
    } catch (error) {
      console.error('Failed to regenerate frame:', error)
      throw error
    }
  }

  const handleUploadFrame = async (sceneId: string, frameType: 'first' | 'last', file: File) => {
    if (!projectId) return
    
    try {
      await uploadSceneFrame(projectId, sceneId, frameType, file)
      await loadData(projectId, false)
    } catch (error) {
      console.error('Failed to upload frame:', error)
      throw error
    }
  }

  const handleSaveScene = async () => {
    if (!projectId || !selectedScene) return
    try {
      await updateScene(projectId, selectedScene.id, {
        frame_description: selectedScene.frame_description,
        subtitle_text: selectedScene.subtitle_text,
        camera_movement: selectedScene.camera_movement,
        visual_effect: selectedScene.visual_effect,
        first_frame_description: selectedScene.first_frame_description,
        last_frame_description: selectedScene.last_frame_description
      })
      alert('保存成功')
      loadData(projectId, false)
    } catch (error) {
      console.error('Failed to save scene', error)
      alert('保存失败')
    }
  }

  const handleGenerateSceneVideo = async () => {
    if (!projectId || !selectedScene) return
    
    await generateVideo()
  }

  const generateVideo = async () => {
    if (!projectId || !selectedScene) return
    try {
      setGeneratingSceneVideo(true)
      const result = await generateSceneVideo(projectId, selectedScene.id, {
        narration_text: selectedScene.narration_text,
        visual_prompt: selectedScene.visual_prompt,
        subtitle_text: selectedScene.subtitle_text,
        visual_effect: selectedScene.visual_effect,
        shot_duration: 5,
        camera_movement: selectedScene.camera_movement,
      })
      if (result.status === 'success' && result.result?.video_url) {
        const hasExistingVideo = selectedScene.video_url && selectedScene.video_status === 'done'
        
        if (hasExistingVideo) {
          setPreviewVideoUrl(result.result.video_url)
          setShowVideoPreviewModal(true)
        } else {
          // 更新项目状态为completed
          try {
            await updateProject(projectId, { status: 'completed' })
          } catch (error) {
            console.error('Failed to update project status', error)
          }
          alert('分镜视频生成成功！项目状态已更新为已完成')
          loadData(projectId, false) // Refresh to get updated video URL and project status
        }
      } else {
        alert('生成失败: ' + (result.error || '未知错误'))
      }
    } catch (error) {
      console.error('Failed to generate scene video', error)
      alert('生成失败，请稍后重试')
    } finally {
      setGeneratingSceneVideo(false)
    }
  }

  const handleConfirmVideoReplacement = async () => {
    if (!previewVideoUrl || !projectId || !selectedScene) return
    
    try {
      // 乐观更新前端状态，让用户立即看到新视频
      const updatedScene = {
        ...selectedScene,
        video_url: previewVideoUrl,
        video_status: 'done'
      }
      
      // 更新 selectedScene 状态
      setSelectedScene(updatedScene)
      
      // 更新 scenes 状态中的对应场景
      setScenes(prevScenes => 
        prevScenes.map(s => s.id === updatedScene.id ? updatedScene : s)
      )
      
      // 关闭预览弹框
      setShowVideoPreviewModal(false)
      setPreviewVideoUrl(null)
      
      // 更新后端数据
      await updateScene(projectId, selectedScene.id, {
        video_url: previewVideoUrl,
        video_status: 'done'
      })
      
      // 更新项目状态为completed
      try {
        await updateProject(projectId, { status: 'completed' })
      } catch (error) {
        console.error('Failed to update project status', error)
      }
      
      alert('视频已更新！项目状态已更新为已完成')
      
      // 重新加载数据，确保状态与后端保持一致
      loadData(projectId, false)
    } catch (error) {
      console.error('Failed to update scene video', error)
      alert('更新视频失败')
      // 重新加载数据，恢复到原始状态
      loadData(projectId, false)
    }
  }

  const handleCancelVideoReplacement = () => {
    setShowVideoPreviewModal(false)
    setPreviewVideoUrl(null)
  }

  const sensors = useSensors(
    useSensor(PointerSensor, {
        activationConstraint: {
            distance: 8,
        },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (active.id !== over?.id) {
      setScenes((items) => {
        const oldIndex = items.findIndex((item) => item.id === active.id);
        const newIndex = items.findIndex((item) => item.id === over?.id);
        const newItems = arrayMove(items, oldIndex, newIndex);
        
        // Sync order to backend
        const sceneIds = newItems.map(s => s.id);
        if (projectId) {
            reorderScenes(projectId, sceneIds).catch(err => {
                console.error("Failed to reorder scenes:", err);
            });
        }
        
        return newItems;
      });
    }
  };

  const handleAddScene = async () => {
      if (!projectId) return;
      try {
          const newScene = await createScene(projectId, { narration_text: "新分镜" });
          setScenes(prev => [...prev, newScene]);
          // Scroll to bottom logic could be added here
          setSelectedScene(newScene);
      } catch (error) {
          console.error("Failed to create scene:", error);
          alert("添加分镜失败");
      }
  }

  const handleDeleteScene = async (e: React.MouseEvent, sceneId: string) => {
      e.stopPropagation(); 
      if (!projectId) return;
      if (!window.confirm("确定要删除这个分镜吗？")) return;
      
      try {
          await deleteScene(projectId, sceneId);
          setScenes(prev => prev.filter(s => s.id !== sceneId));
          if (selectedScene?.id === sceneId) {
              setSelectedScene(null);
          }
      } catch (error) {
          console.error("Failed to delete scene:", error);
          alert("删除分镜失败");
      }
  }

  if (loading) {
    return <div className="flex items-center justify-center h-screen text-white">加载中...</div>
  }

  if (!project) {
    return <div className="flex items-center justify-center h-screen text-white">项目不存在</div>
  }

  return (
    <div className="flex h-[calc(100vh-80px)] overflow-hidden">
      {/* Loading Modal */}
      {(generating || generatingImages || generatingSceneVideo) && (
        <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center">
          <div className="w-20 h-20 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-8 shadow-[0_0_30px_rgba(59,130,246,0.6)]" />
          <h3 className="text-2xl font-bold text-white mb-3 tracking-wide">
            {generatingImages ? (
              regeneratingTarget === 'all' ? '正在绘制分镜画面...' : 
              (selectedScene?.first_frame_image_url || selectedScene?.last_frame_image_url) ? '正在重绘当前分镜...' : '正在生成当前分镜...'
            ) : 
             generatingSceneVideo ? '正在生成分镜视频...' :
             '正在创作剧本...'}
          </h3>
          <p className="text-gray-400 text-base max-w-md text-center leading-relaxed px-4">
            {generatingImages ? (
              regeneratingTarget === 'all' ? 'AI 正在为每个分镜生成视觉图像，这可能需要一分钟左右，请耐心等待...' : 
              (selectedScene?.first_frame_image_url || selectedScene?.last_frame_image_url) ? 'AI 正在为当前分镜重新生成视觉图像，请耐心等待...' : 'AI 正在为当前分镜生成视觉图像，请耐心等待...'
            ) :
             generatingSceneVideo ? 'AI 正在为当前分镜生成视频，请耐心等待...' :
             'AI 正在根据您的主题构思剧情和分镜，即将完成...'}
          </p>
        </div>
      )}

      {/* 左侧面板：分镜列表 (Reference Style) */}
      <aside className="w-96 glass-panel border-r border-slate-800/50 flex flex-col shrink-0 z-20">
        <div className="h-14 px-4 border-b border-slate-800/50 flex items-center justify-between bg-slate-900/50">
          <div className="flex items-center space-x-3">
            <button className="text-slate-400 hover:text-white transition">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"></path>
              </svg>
            </button>
            <span className="font-bold text-slate-100">分镜列表</span>
          </div>
          <span className="text-xs font-medium text-slate-500 bg-slate-800 px-2 py-0.5 rounded-md border border-slate-700">
            {scenes.length}个镜头 · {formatDuration(totalDuration)}
          </span>
        </div>
        
        {/* Category Selector */}
        <div className="px-4 py-3 border-b border-slate-800/50 bg-slate-900/30">
            <label className="text-xs font-medium text-slate-500 mb-1.5 block uppercase tracking-wider">所属分类</label>
            <div className="relative">
                <select 
                    value={project?.asset_category_id || ''}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full input-field rounded-xl pl-3 pr-8 py-2 text-sm appearance-none cursor-pointer"
                >
                    <option value="" disabled className="bg-slate-900 text-slate-400">选择分类</option>
                    {categories.map(cat => (
                        <option key={cat.id} value={cat.id} className="bg-slate-900 text-slate-200">{cat.name}</option>
                    ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-slate-400">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                </div>
            </div>
        </div>
        
        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2">
          {scenes.length === 0 ? (
            <div className="p-4 space-y-6">
              
              <div className="space-y-2">
                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider">主题描述</label>
                <textarea
                  className="w-full input-field rounded-xl p-3 text-sm h-96 resize-none placeholder-slate-600"
                  placeholder="描述视频内容..."
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider">分辨率</label>
                <div className="flex gap-6">
                    <label className="flex flex-col items-center cursor-pointer group">
                        <input
                            type="radio"
                            name="resolution"
                            value="720*1280"
                            checked={resolution === "720*1280"}
                            onChange={() => setResolution("720*1280")}
                            className="sr-only"
                        />
                        <div className={`w-16 h-24 rounded-lg flex items-center justify-center transition-all ${resolution === "720*1280" ? 'bg-blue-500/20 border-2 border-blue-500' : 'bg-slate-800 border-2 border-slate-700 group-hover:border-slate-600'}`}>
                            <span className={`text-lg font-bold transition-colors ${resolution === "720*1280" ? 'text-blue-400' : 'text-slate-400 group-hover:text-slate-300'}`}>9:16</span>
                        </div>
                    </label>
                    <label className="flex flex-col items-center cursor-pointer group">
                        <input
                            type="radio"
                            name="resolution"
                            value="1280*720"
                            checked={resolution === "1280*720"}
                            onChange={() => setResolution("1280*720")}
                            className="sr-only"
                        />
                        <div className={`w-24 h-16 rounded-lg flex items-center justify-center transition-all ${resolution === "1280*720" ? 'bg-blue-500/20 border-2 border-blue-500' : 'bg-slate-800 border-2 border-slate-700 group-hover:border-slate-600'}`}>
                            <span className={`text-lg font-bold transition-colors ${resolution === "1280*720" ? 'text-blue-400' : 'text-slate-400 group-hover:text-slate-300'}`}>16:9</span>
                        </div>
                    </label>
                    <label className="flex flex-col items-center cursor-pointer group">
                        <input
                            type="radio"
                            name="resolution"
                            value="720*540"
                            checked={resolution === "720*540"}
                            onChange={() => setResolution("720*540")}
                            className="sr-only"
                        />
                        <div className={`w-20 h-15 rounded-lg flex items-center justify-center transition-all ${resolution === "720*540" ? 'bg-blue-500/20 border-2 border-blue-500' : 'bg-slate-800 border-2 border-slate-700 group-hover:border-slate-600'}`}>
                            <span className={`text-lg font-bold transition-colors ${resolution === "720*540" ? 'text-blue-400' : 'text-slate-400 group-hover:text-slate-300'}`}>4:3</span>
                        </div>
                    </label>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider">艺术风格</label>
                <div className="grid grid-cols-2 gap-3">
                    <label className={`flex items-center space-x-2 p-2 rounded-lg cursor-pointer transition-all ${style === "Q版国风" ? 'bg-blue-500/20 border border-blue-500' : 'bg-slate-800 border border-slate-700 hover:border-slate-600'}`}>
                        <input
                            type="radio"
                            name="style"
                            value="Q版国风"
                            checked={style === "Q版国风"}
                            onChange={() => setStyle("Q版国风")}
                            className="w-4 h-4 text-blue-500 bg-slate-800 border-slate-700 focus:ring-blue-500/50"
                        />
                        <span className="text-sm text-slate-300">Q版国风</span>
                    </label>
                    <label className={`flex items-center space-x-2 p-2 rounded-lg cursor-pointer transition-all ${style === "3D皮克斯" ? 'bg-blue-500/20 border border-blue-500' : 'bg-slate-800 border border-slate-700 hover:border-slate-600'}`}>
                        <input
                            type="radio"
                            name="style"
                            value="3D皮克斯"
                            checked={style === "3D皮克斯"}
                            onChange={() => setStyle("3D皮克斯")}
                            className="w-4 h-4 text-blue-500 bg-slate-800 border-slate-700 focus:ring-blue-500/50"
                        />
                        <span className="text-sm text-slate-300">3D皮克斯</span>
                    </label>
                    <label className={`flex items-center space-x-2 p-2 rounded-lg cursor-pointer transition-all ${style === "仙侠国风" ? 'bg-blue-500/20 border border-blue-500' : 'bg-slate-800 border border-slate-700 hover:border-slate-600'}`}>
                        <input
                            type="radio"
                            name="style"
                            value="仙侠国风"
                            checked={style === "仙侠国风"}
                            onChange={() => setStyle("仙侠国风")}
                            className="w-4 h-4 text-blue-500 bg-slate-800 border-slate-700 focus:ring-blue-500/50"
                        />
                        <span className="text-sm text-slate-300">仙侠国风</span>
                    </label>
                    <label className={`flex items-center space-x-2 p-2 rounded-lg cursor-pointer transition-all ${style === "唯美二次元" ? 'bg-blue-500/20 border border-blue-500' : 'bg-slate-800 border border-slate-700 hover:border-slate-600'}`}>
                        <input
                            type="radio"
                            name="style"
                            value="唯美二次元"
                            checked={style === "唯美二次元"}
                            onChange={() => setStyle("唯美二次元")}
                            className="w-4 h-4 text-blue-500 bg-slate-800 border-slate-700 focus:ring-blue-500/50"
                        />
                        <span className="text-sm text-slate-300">唯美二次元</span>
                    </label>
                    <label className={`flex items-center space-x-2 p-2 rounded-lg cursor-pointer transition-all ${style === "都市言情风" ? 'bg-blue-500/20 border border-blue-500' : 'bg-slate-800 border border-slate-700 hover:border-slate-600'}`}>
                        <input
                            type="radio"
                            name="style"
                            value="都市言情风"
                            checked={style === "都市言情风"}
                            onChange={() => setStyle("都市言情风")}
                            className="w-4 h-4 text-blue-500 bg-slate-800 border-slate-700 focus:ring-blue-500/50"
                        />
                        <span className="text-sm text-slate-300">都市言情风</span>
                    </label>
                    <label className={`flex items-center space-x-2 p-2 rounded-lg cursor-pointer transition-all ${style === "赛博朋克" ? 'bg-blue-500/20 border border-blue-500' : 'bg-slate-800 border border-slate-700 hover:border-slate-600'}`}>
                        <input
                            type="radio"
                            name="style"
                            value="赛博朋克"
                            checked={style === "赛博朋克"}
                            onChange={() => setStyle("赛博朋克")}
                            className="w-4 h-4 text-blue-500 bg-slate-800 border-slate-700 focus:ring-blue-500/50"
                        />
                        <span className="text-sm text-slate-300">赛博朋克</span>
                    </label>
                </div>
              </div>

               <div className="space-y-2">
                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider">分镜数量</label>
                <input
                    type="number"
                    className="w-full input-field rounded-xl p-2.5 text-sm text-slate-200 placeholder-slate-600"
                    placeholder="1-15"
                    value={duration}
                    onChange={(e) => {
                        const value = parseInt(e.target.value);
                        if (value >= 1 && value <= 15) {
                            setDuration(value.toString());
                        }
                    }}
                    min="1"
                    max="15"
                    step="1"
                />
              </div>

              <button
                onClick={handleGenerateScript}
                disabled={generating || !topic}
                className="btn-primary w-full py-3 rounded-xl shadow-lg shadow-blue-500/20 transition disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              >
                {generating ? '规划中...' : '开始规划分镜'}
              </button>
            </div>
          ) : (
             <DndContext 
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
            >
                <SortableContext 
                    items={scenes.map(s => s.id)}
                    strategy={verticalListSortingStrategy}
                >
                    <div className="space-y-3">
                        {scenes.map((scene, index) => (
                            <SortableSceneItem
                                key={scene.id}
                                scene={scene}
                                index={index}
                                isSelected={selectedScene?.id === scene.id}
                                refreshKey={refreshKey}
                                onClick={(scene, frameType) => {
                                    setSelectedScene(scene);
                                    if (frameType) {
                                        setSelectedFrameType(frameType);
                                    }
                                }}
                                onGenerateImages={handleGenerateImages}
                                onZoom={handleZoomScene}
                            />
                        ))}
                    </div>
                </SortableContext>
            </DndContext>
          )}
        </div>
        

      </aside>

      {/* 中间工作区：预览 & 轨道 */}
      <main className="flex-1 flex flex-col min-w-0 relative bg-black/20">
        <div className="h-14 border-b border-slate-800/50 flex items-center justify-between px-6 bg-slate-900/50">
            <div className="flex items-center gap-2 text-sm">
                <span className="text-slate-500">当前编辑:</span>
                <span className="text-slate-200 font-bold">{project?.title || '未命名项目'}</span>
                {style && (
                    <span className="text-slate-400 text-xs bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                        {style}
                    </span>
                )}
            </div>
            <div className="flex items-center gap-3">
                 {/* Removed icons per user request */}
            </div>
        </div>

        <div className="flex-1 relative flex items-center justify-center overflow-hidden bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px]">
          {selectedScene ? (
             <div className="relative w-full h-full overflow-hidden bg-black group">
                {selectedScene.video_url ? (
                    <video 
                        key={selectedScene.id}
                        src={selectedScene.video_url} 
                        className="w-full h-full object-contain" 
                        style={{ aspectRatio: '16/9' }}
                        controls 
                        autoPlay 
                    />
                ) : (
                    <> 
                        {selectedFrameType === 'first' && selectedScene.first_frame_image_url ? (
                            <img 
                                src={`${selectedScene.first_frame_image_url}${selectedScene.first_frame_image_url.includes('?') ? '&' : '?'}v=${refreshKey}`}
                                className="w-full h-full object-contain" 
                                style={{ aspectRatio: '16/9' }}
                                alt="首帧预览" 
                            />
                        ) : selectedFrameType === 'last' && selectedScene.last_frame_image_url ? (
                            <img 
                                src={`${selectedScene.last_frame_image_url}${selectedScene.last_frame_image_url.includes('?') ? '&' : '?'}v=${refreshKey}`}
                                className="w-full h-full object-contain" 
                                style={{ aspectRatio: '16/9' }}
                                alt="尾帧预览" 
                            />
                        ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 space-y-4 bg-slate-900/50">
                                <div className="w-20 h-20 rounded-full bg-slate-800 flex items-center justify-center">
                                    <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                                    </svg>
                                </div>
                                <div className="text-center">
                                    <p className="text-lg font-medium text-slate-400">暂无{selectedFrameType === 'first' ? '首帧' : '尾帧'}画面</p>
                                    <p className="text-sm text-slate-600 mt-1">请在右侧配置并生成画面</p>
                                </div>
                            </div>
                        )}
                        {generatingImages && (
                            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center flex-col space-y-4 z-50">
                                <div className="w-12 h-12 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin"></div>
                                <div className="text-blue-400 font-medium animate-pulse">
                                    {regeneratingTarget === 'all' 
                                        ? '正在批量生成画面...' 
                                        : regeneratingTarget === selectedScene.id 
                                            ? (selectedScene.first_frame_image_url || selectedScene.last_frame_image_url) ? '正在重新生成当前镜头...' : '正在生成当前镜头...' 
                                            : '正在生成...'}
                                </div>
                            </div>
                        )}
                    </>
                )}
             </div>
          ) : (
             <div className="text-center text-slate-500">
                <p className="text-xl font-medium mb-2">欢迎来到创作工作台</p>
             </div>
          )}
        </div>

        {/* 底部时间轴 */}
        <div className="h-48 border-t border-slate-800/50 bg-slate-900/80 flex flex-col shrink-0 backdrop-blur-md">
            <div className="h-10 border-b border-slate-800/50 flex items-center justify-between px-4">
                 <div className="flex items-center gap-2 text-xs text-slate-400">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    <span>时间轴</span>
                 </div>
                 <div className="font-mono text-xs text-slate-500">
                    <span className="text-white">00:00</span> / {formatDuration(totalDuration)}
                 </div>
            </div>
            {/* 分镜描述文本框 */}
            {selectedScene && (
                <div className="flex-1 p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                            {selectedFrameType === 'first' ? '首帧描述' : '尾帧描述'}
                        </span>
                        <span className="text-xs text-slate-500">
                            镜头 #{selectedScene.sequence_order} - {selectedFrameType === 'first' ? '首帧' : '尾帧'}
                        </span>
                    </div>
                    <textarea 
                        className="w-full h-24 bg-slate-800/50 border border-slate-700/50 rounded-lg p-2.5 text-sm text-slate-200 placeholder-slate-600 focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition resize-none leading-relaxed"
                        placeholder={`${selectedFrameType === 'first' ? '首帧' : '尾帧'}画面描述...`}
                        value={selectedFrameType === 'first' ? 
                            (selectedScene.first_frame_description || selectedScene.frame_description || selectedScene.visual_prompt || '') : 
                            (selectedScene.last_frame_description || selectedScene.frame_description || selectedScene.visual_prompt || '')
                        }
                        onChange={(e) => {
                            if (selectedFrameType === 'first') {
                                handleSceneUpdate('first_frame_description', e.target.value);
                            } else {
                                handleSceneUpdate('last_frame_description', e.target.value);
                            }
                        }}
                    />
                    <div className="mt-2 flex justify-between text-xs text-slate-400">
                        <div>
                            <span className="text-slate-500">景别:</span> {selectedFrameType === 'first' ? 
                                (selectedScene.first_frame_shot_type || '中景') : 
                                (selectedScene.last_frame_shot_type || '中景')
                            }
                        </div>
                    </div>
                </div>
            )}
        </div>
      </main>

      {/* 右侧面板：分镜设置 & 人物管理 */}
      <aside className="w-96 glass-panel border-l border-slate-800/50 flex flex-col shrink-0 z-20 bg-slate-900/50">
        {/* Header */}
        <div className="h-14 border-b border-slate-800/50 flex items-center px-6">
             <span className="font-bold text-slate-100">分镜设置</span>
        </div>

        {selectedScene ? (
            <>
                <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-6">
                    {/* Character Manager Section Removed as per user request */}


                    <div className="h-px bg-slate-800/50"></div>

                    {/* Scene Settings Fields */}
                    
                    {/* Character Settings Area */}
                    {/* 画面描述（含色彩和构图） */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium text-slate-400 uppercase tracking-wider">画面描述</label>
                        <textarea 
                            className="w-full h-72 bg-slate-800/50 border border-slate-700/50 rounded-lg p-2.5 text-sm text-slate-200 placeholder-slate-600 focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition resize-none leading-relaxed"
                            placeholder="描述画面内容，包括色彩和构图..."
                            value={selectedScene.frame_description || selectedScene.visual_prompt || ''}
                            onChange={(e) => handleSceneUpdate('frame_description', e.target.value)}
                        />
                    </div>



                    {/* 字幕/台词 */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium text-slate-400 uppercase tracking-wider">字幕/台词</label>
                        <textarea 
                            className="w-full h-16 bg-slate-800/50 border border-slate-700/50 rounded-lg p-2.5 text-sm text-slate-200 placeholder-slate-600 focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition resize-none leading-relaxed"
                            placeholder="输入字幕..."
                            value={selectedScene.subtitle_text || selectedScene.narration_text || ''}
                            onChange={(e) => handleSceneUpdate('subtitle_text', e.target.value)}
                            maxLength={50}
                        />
                    </div>

                    {/* 运镜 */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium text-slate-400 uppercase tracking-wider">运镜</label>
                        <div className="relative">
                            <select 
                                className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-2 text-sm text-slate-200 appearance-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition"
                                value={selectedScene.camera_movement || ''}
                                onChange={(e) => handleSceneUpdate('camera_movement', e.target.value)}
                            >
                                <option value="" className="bg-slate-900 text-slate-400">无特定运镜</option>
                                <option value="推镜头" className="bg-slate-900 text-slate-200">推镜头</option>
                                <option value="拉镜头" className="bg-slate-900 text-slate-200">拉镜头</option>
                                <option value="左平移" className="bg-slate-900 text-slate-200">左平移</option>
                                <option value="右平移" className="bg-slate-900 text-slate-200">右平移</option>
                                <option value="上下摇镜头" className="bg-slate-900 text-slate-200">上下摇镜头</option>
                                <option value="左右摇镜头" className="bg-slate-900 text-slate-200">左右摇镜头</option>
                                <option value="跟镜头" className="bg-slate-900 text-slate-200">跟镜头</option>
                                <option value="固定镜头" className="bg-slate-900 text-slate-200">固定镜头</option>
                                {selectedScene.camera_movement && !["推镜头", "拉镜头", "左平移", "右平移", "上下摇镜头", "左右摇镜头", "跟镜头", "固定镜头"].includes(selectedScene.camera_movement) && (
                                    <option value={selectedScene.camera_movement} className="bg-slate-900 text-slate-200">{selectedScene.camera_movement}</option>
                                )}
                            </select>
                        </div>
                    </div>

                    {/* 特效标注 */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium text-slate-400 uppercase tracking-wider">特效标注</label>
                        <textarea 
                            className="w-full h-24 bg-slate-800/50 border border-slate-700/50 rounded-lg p-2.5 text-sm text-slate-200 placeholder-slate-600 focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition resize-none leading-relaxed"
                            placeholder="标注特效..."
                            value={selectedScene.visual_effect || ''}
                            onChange={(e) => handleSceneUpdate('visual_effect', e.target.value)}
                        />
                    </div>
                </div>

                {/* Fixed Bottom Actions */}
                <div className="p-4 border-t border-slate-800/50 bg-slate-900/80 backdrop-blur-sm space-y-2 z-10">
                    <div className="flex gap-2">
                        <button
                            onClick={handleSaveScene}
                            className="flex-1 py-2.5 rounded-lg border border-slate-700 text-slate-400 text-sm font-medium hover:bg-slate-800 hover:text-white transition flex items-center justify-center gap-2"
                        >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"></path></svg>
                            <span>保存</span>
                        </button>
                        <button
                            onClick={handleGenerateSceneVideo}
                            disabled={generatingSceneVideo || !selectedScene}
                            className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 text-white text-sm font-bold shadow-lg shadow-green-500/20 hover:shadow-green-500/30 transition disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                            {generatingSceneVideo ? (
                                <>
                                    <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                    <span>生成中...</span>
                                </>
                            ) : (
                                <>
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>
                                    <span>{selectedScene.video_url && selectedScene.video_status === 'done' ? '重新生成当前分镜视频' : '生成当前分镜视频'}</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </>
        ) : (
             <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-4">
                 <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center">
                    <svg className="w-8 h-8 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h7"></path></svg>
                 </div>
                 <p className="text-sm font-medium text-slate-400">请选择一个分镜以开始编辑</p>
             </div>
        )}
      </aside>

      {/* Zoom Modal */}
      <SceneZoomModal
        scene={zoomScene}
        isOpen={zoomModalOpen}
        onClose={() => setZoomModalOpen(false)}
        onSaveAndRegenerate={handleSaveAndRegenerate}
        projectCategoryName={project?.category_name}
        onUploadFrame={handleUploadFrame}
        projectId={projectId || undefined}
        onUpdateScene={async (sceneId, data) => {
          if (!projectId) return
          await updateScene(projectId, sceneId, data)
          await loadData(projectId, false)
        }}
      />

      {/* Video Preview Modal */}
      {showVideoPreviewModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-[90vw] max-w-4xl max-h-[90vh] overflow-auto p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-white">预览新生成的视频</h2>
              <button
                onClick={handleCancelVideoReplacement}
                className="text-slate-400 hover:text-white transition text-2xl"
              >
                ×
              </button>
            </div>

            <div className="space-y-6">
              <div className="aspect-video bg-slate-800 rounded-lg overflow-hidden">
                <video
                  src={previewVideoUrl || undefined}
                  controls
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
                <p className="text-sm text-slate-300 mb-3">
                  确定要替换当前分镜的视频吗？此操作将覆盖原有的视频。
                </p>
                <div className="flex gap-3 justify-end">
                  <button
                    onClick={handleCancelVideoReplacement}
                    className="px-6 py-2.5 bg-slate-700 text-slate-200 rounded-lg hover:bg-slate-600 transition font-medium"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleConfirmVideoReplacement}
                    className="px-6 py-2.5 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-lg hover:from-green-500 hover:to-emerald-500 transition font-medium flex items-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
                    </svg>
                    确定替换
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default StudioPage
