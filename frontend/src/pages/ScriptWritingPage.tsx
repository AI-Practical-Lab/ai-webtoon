import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainCharacter, Villain, Script, Chapter } from '../types';
import api from '../services/api';
import { isAuthenticated } from '../services/authService';

const ScriptWritingPage: React.FC = () => {
  const [scripts, setScripts] = useState<Script[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(1); // 1: 基本信息, 2: 人物设置
  const [formData, setFormData] = useState({
    title: '',
    outline: '',
    genre: '',
    chapterCount: 1
  });
  const [mainCharacter, setMainCharacter] = useState<MainCharacter>({
    name: '',
    gender: '男',
    age: 18,
    personality: '',
    golden_finger: ''
  });
  const [villains, setVillains] = useState<Villain[]>([
    {
      name: '',
      identity: '',
      motivation: ''
    }
  ]);
  const [errors, setErrors] = useState<{[key: string]: string}>({});
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [selectedScript, setSelectedScript] = useState<Script | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [expandedScripts, setExpandedScripts] = useState<Set<string>>(new Set());
  const [editingContent, setEditingContent] = useState<string>('');
  const [isEditing, setIsEditing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [editingChapterTitle, setEditingChapterTitle] = useState<{scriptId: string, chapterOrder: number, title: string} | null>(null);
  const [editingTitleInput, setEditingTitleInput] = useState<string>('');
  const [hasGeneratedOutlines, setHasGeneratedOutlines] = useState<Set<string>>(new Set());
  const [isGeneratingModalOpen, setIsGeneratingModalOpen] = useState(false);
  const [generatingProgress, setGeneratingProgress] = useState(0);
  
  const navigate = useNavigate();

  // 题材选项
  const genres = [
    '都市', '玄幻', '武侠', '科幻', '悬疑', '爱情', '喜剧', '悲剧',
    '历史', '奇幻', '冒险', '恐怖', '战争', '动画', '纪录片'
  ]

  useEffect(() => {
    if (isAuthenticated()) {
      loadScripts();
    } else {
      setScripts([]);
    }
  }, []);

  const loadScripts = async () => {
    if (!isAuthenticated()) return;
    
    try {
      setLoading(true);
      const response = await api.get('/scripts/list') as Script[];
      setScripts(response || []);
    } catch (error) {
      console.error('加载剧本失败', error);
    } finally {
      setLoading(false);
    }
  };

  const validateStep1 = (): boolean => {
    const newErrors: {[key: string]: string} = {};
    
    if (!formData.title.trim()) {
      newErrors.title = '请输入剧本名';
    }
    if (!formData.outline.trim()) {
      newErrors.outline = '请输入内容提纲';
    }
    if (!formData.genre) {
      newErrors.genre = '请选择题材';
    }
    if (formData.chapterCount < 1) {
      newErrors.chapterCount = '章节数至少为1';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep2 = (): boolean => {
    const newErrors: {[key: string]: string} = {};
    
    if (!mainCharacter.name.trim()) {
      newErrors.mainCharacterName = '请输入主角名称';
    }
    if (!mainCharacter.gender || !['男', '女', '其他'].includes(mainCharacter.gender)) {
      newErrors.mainCharacterGender = '请选择有效的性别';
    }
    if (mainCharacter.age < 1 || mainCharacter.age > 100) {
      newErrors.mainCharacterAge = '年龄必须在1-100之间';
    }
    if (!mainCharacter.personality.trim()) {
      newErrors.mainCharacterPersonality = '请输入主角性格';
    }
    if (!mainCharacter.golden_finger.trim()) {
      newErrors.mainCharacterGoldenFinger = '请输入主角金手指';
    }
    
    villains.forEach((villain, index) => {
      if (!villain.name.trim()) {
        newErrors[`villain${index}Name`] = `请输入反派${index + 1}名称`;
      }
      if (!villain.identity.trim()) {
        newErrors[`villain${index}Identity`] = `请输入反派${index + 1}身份`;
      }
      if (!villain.motivation.trim()) {
        newErrors[`villain${index}Motivation`] = `请输入反派${index + 1}动机`;
      }
    });
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateStep2()) return;
    
    try {
      setLoading(true);
      setGenerating(true);
      setIsGenerating(true);
      
      // 创建剧本
      const scriptData = {
        title: formData.title,
        outline: formData.outline,
        genre: formData.genre,
        chapter_count: formData.chapterCount,
        main_character: mainCharacter,
        villains: villains
      };
      
      const newScript = await api.post('/scripts/', scriptData) as Script;
      
      // 生成章节标题
      await api.post('/scripts/generate-chapters', {
        script_id: newScript.id,
        chapter_count: formData.chapterCount
      });
      
      // 重新加载剧本列表
      await loadScripts();
      
      // 选中新创建的剧本
      setSelectedScript(newScript);
      
      // 重置表单
      resetForm();
      
      // 关闭模态框
      setIsModalOpen(false);
      setIsGenerating(false);
      
    } catch (error: any) {
      console.error('创建剧本失败', error);
      setIsGenerating(false);
      // 优先使用后端返回的错误详情
      const errorMessage = error?.response?.data?.detail
        || (error instanceof Error ? error.message : '创建剧本失败，请稍后重试');
      alert(errorMessage);
    } finally {
      setLoading(false);
      setGenerating(false);
    }
  };

  const resetForm = () => {
    setFormData({
      title: '',
      outline: '',
      genre: '',
      chapterCount: 1
    });
    setMainCharacter({
      name: '',
      gender: '男',
      age: 18,
      personality: '',
      golden_finger: ''
    });
    setVillains([
      {
        name: '',
        identity: '',
        motivation: ''
      }
    ]);
    setErrors({});
    setCurrentStep(1);
  };

  const handleDeleteScript = async (scriptId: string) => {
    if (window.confirm('确定要删除这个剧本吗？')) {
      try {
        await api.delete(`/scripts/${scriptId}`);
        await loadScripts();
        if (selectedScript?.id === scriptId) {
          setSelectedScript(null);
        }
      } catch (error) {
        console.error('删除剧本失败', error);
      }
    }
  };

  const handleSelectScript = async (script: Script) => {
    try {
      const detailedScript = await api.get(`/scripts/${script.id}`) as Script;
      setSelectedScript(detailedScript);
      setSelectedChapter(null);
    } catch (error) {
      console.error('获取剧本详情失败', error);
    }
  };

  // 处理章节内容，去除不需要的内容，并保留换行格式
  const processChapterContent = (content: string | undefined) => {
    if (!content) return '';
    
    // 去除剧本名称和章节号（如 "**《测试剧本3》第一章 神秘金手指觉醒**"）
    let processedContent = content.replace(/^\*\*《.*?》第.*?章.*?\*\*/, '');
    
    // 去除章节标题（如 "**第一章 神秘金手指觉醒**"）
    processedContent = processedContent.replace(/^\*\*第.*?章.*?\*\*/, '');
    
    // 去除特殊符号（如 #、* 等）
    processedContent = processedContent.replace(/^[#*]+/gm, '');
    
    // 去除多余的空白行
    processedContent = processedContent.replace(/\n{3,}/g, '\n\n');
    
    // 去除首尾空白
    processedContent = processedContent.trim();
    
    // 将换行符替换为 <br> 标签
    return processedContent.replace(/\n/g, '<br>');
  };

  // 渲染处理后的章节内容
  const renderChapterContent = (content: string | undefined) => {
    const processedContent = processChapterContent(content);
    return { __html: processedContent || '章节内容尚未生成，请点击AI生成按钮生成内容' };
  };

  const handleSelectChapter = async (chapter: Chapter) => {
    if (!selectedScript) return;
    
    try {
      // 确保 chapter_order 是一个整数
      const chapterOrder = parseInt(chapter.order.toString());
      if (isNaN(chapterOrder)) {
        throw new Error('Invalid chapter order');
      }
      
      // 调用后端接口获取对应章节的内容
      const chapterData = await api.get(`/scripts/${selectedScript.id}/chapter/${chapterOrder}`) as Chapter;
      setSelectedChapter(chapterData);
      setEditingContent(chapterData.content || '');
      // 不要将 isEditing 状态设置为 false，这样即使章节有内容，也会显示在界面上
    } catch (error) {
      console.error('获取章节内容失败', error);
      // 如果获取失败，使用传入的章节对象
      setSelectedChapter(chapter);
      setEditingContent(chapter.content || '');
    }
  };

  const handleSaveChapter = async () => {
    if (!selectedScript || !selectedChapter) return;
    
    try {
      setLoading(true);
      await api.put(`/scripts/chapters/${selectedChapter.id}`, {
        chapter_content: editingContent
      });
      
      // 更新本地章节内容
      if (selectedScript.chapters) {
        const updatedChapters = selectedScript.chapters.map(ch => 
          ch.id === selectedChapter.id ? { ...ch, content: editingContent } : ch
        );
        setSelectedScript({ ...selectedScript, chapters: updatedChapters });
        setSelectedChapter({ ...selectedChapter, content: editingContent });
      }
      
      setIsEditing(false);
    } catch (error) {
      console.error('保存章节失败', error);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateOutlines = async () => {
    if (!selectedScript) return;
    
    try {
      setLoading(true);
      const response = await api.post('/scripts/generate-chapter-outlines', {
        script_id: selectedScript.id
      }) as any;
      
      // 重新从后端获取最新的剧本数据
      const updatedScriptResponse = await api.get(`/scripts/${selectedScript.id}`) as any;
      if (updatedScriptResponse) {
        const updatedScript = updatedScriptResponse;
        setScripts(scripts.map(s => s.id === selectedScript.id ? updatedScript : s));
        setSelectedScript(updatedScript);
        
        // 更新当前选中的章节
        if (selectedChapter) {
          const updatedChapter = updatedScript.chapters?.find((ch: any) => ch.order === selectedChapter.order);
          if (updatedChapter) {
            setSelectedChapter(updatedChapter);
          }
        }
      }
      
      // 标记已生成章纲
      setHasGeneratedOutlines(new Set([...hasGeneratedOutlines, selectedScript.id]));
    } catch (error) {
      console.error('生成章纲失败', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAIOptimize = async () => {
    if (!selectedScript || !selectedChapter) return;
    
    // 添加确认框提示
    if (!window.confirm('此功能将生成全部章节内容！是否确认？')) {
      return;
    }
    
    try {
      setIsGeneratingModalOpen(true);
      setGeneratingProgress(0);
      
      // 模拟生成进度
      const progressInterval = setInterval(() => {
        setGeneratingProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return prev;
          }
          return prev + 10;
        });
      }, 500);
      
      setLoading(true);
      
      // 总是重新生成章纲，确保章纲内容是最新的
      await handleGenerateOutlines();
      
      // 生成所有章节的内容
      if (selectedScript.chapters) {
        const updatedChapters = [...selectedScript.chapters];
        
        for (const chapter of updatedChapters) {
          // 生成章节内容
          const response = await api.post('/scripts/generate-chapter-content', {
            script_id: selectedScript.id,
            chapter_order: chapter.order
          }) as any;
          
          // 更新章节内容
          if (response && response.chapter_content) {
            const chapterIndex = updatedChapters.findIndex(ch => ch.order === chapter.order);
            if (chapterIndex !== -1) {
              updatedChapters[chapterIndex] = { ...updatedChapters[chapterIndex], content: response.chapter_content };
            }
          }
        }
        
        // 更新剧本和章节数据
        const updatedScript = { ...selectedScript, chapters: updatedChapters };
        setScripts(scripts.map(s => s.id === selectedScript.id ? updatedScript : s));
        setSelectedScript(updatedScript);
        
        // 更新当前选中的章节
        const updatedSelectedChapter = updatedChapters.find(ch => ch.order === selectedChapter.order);
        if (updatedSelectedChapter) {
          setSelectedChapter(updatedSelectedChapter);
          setEditingContent(updatedSelectedChapter.content || '');
          setIsEditing(true);
        }
      }
      
      // 完成进度
      clearInterval(progressInterval);
      setGeneratingProgress(100);
      
      // 延迟关闭模态框，让用户看到完成状态
      setTimeout(() => {
        setIsGeneratingModalOpen(false);
      }, 500);
    } catch (error) {
      console.error('AI生成失败', error);
      setIsGeneratingModalOpen(false);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateVideo = async () => {
    if (!selectedScript || !selectedChapter) return;
    
    try {
      setLoading(true);
      await api.post('/scripts/generate-video', {
        chapter_id: selectedChapter.id
      });
      alert('视频生成任务已提交，请稍后查看');
    } catch (error) {
      console.error('生成视频失败', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEditChapterTitle = (scriptId: string, chapterOrder: number, title: string) => {
    setEditingChapterTitle({ scriptId, chapterOrder, title });
    setEditingTitleInput(title);
  };

  const handleSaveChapterTitle = async () => {
    if (!editingChapterTitle) return;
    
    try {
      setLoading(true);
      await api.put(`/scripts/${editingChapterTitle.scriptId}/chapters/${editingChapterTitle.chapterOrder}`, {
        title: editingTitleInput
      });
      
      // 更新本地章节标题
      const script = scripts.find(s => s.id === editingChapterTitle.scriptId);
      if (script && script.chapters) {
        const updatedChapters = script.chapters.map(ch => 
          ch.order === editingChapterTitle.chapterOrder ? { ...ch, title: editingTitleInput } : ch
        );
        const updatedScript = { ...script, chapters: updatedChapters };
        setScripts(scripts.map(s => s.id === editingChapterTitle.scriptId ? updatedScript : s));
        
        if (selectedScript?.id === editingChapterTitle.scriptId) {
          setSelectedScript(updatedScript);
        }
        
        if (selectedChapter?.order === editingChapterTitle.chapterOrder) {
          setSelectedChapter({ ...selectedChapter, title: editingTitleInput });
        }
      }
      
      setEditingChapterTitle(null);
      setEditingTitleInput('');
    } catch (error) {
      console.error('保存章节标题失败', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelEditChapterTitle = () => {
    setEditingChapterTitle(null);
    setEditingTitleInput('');
  };

  if (!isAuthenticated()) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-white mb-4">请先登录</h2>
          <button 
            onClick={() => navigate('/')}
            className="px-8 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-medium"
          >
            立即登录
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="text-slate-100 min-h-[80vh]">
      <div className="max-w-7xl mx-auto px-6 py-12">
        {/* 页面标题和创建按钮 */}
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-600">
            剧本库
          </h1>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-8 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-medium hover:from-blue-700 hover:to-purple-700 transition-all"
          >
            创建剧本
          </button>
        </div>

        {/* 剧本列表和详情 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* 左侧剧本列表 */}
          <div className="lg:col-span-1">
            <div className="bg-slate-800 rounded-2xl p-6 h-[70vh] overflow-y-auto">
              <h2 className="text-2xl font-semibold mb-6">我的剧本</h2>
              {loading ? (
                <div className="flex justify-center items-center py-12">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
                </div>
              ) : scripts.length === 0 ? (
                <div className="text-center py-12 text-slate-400">
                  <p>还没有创建剧本</p>
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="mt-4 px-6 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 transition-colors"
                  >
                    立即创建
                  </button>
                </div>
              ) : (
                <ul className="space-y-2">
                  {scripts.map((script) => (
                    <li key={script.id} className="space-y-1">
                      {/* 剧本标题 */}
                      <div
                        onClick={() => handleSelectScript(script)}
                        className={`cursor-pointer p-3 rounded-lg transition-all ${selectedScript?.id === script.id && !selectedChapter ? 'bg-blue-900/30 border border-blue-500' : 'hover:bg-slate-700'}`}
                      >
                        <div className="flex justify-between items-center">
                          <div className="flex items-center">
                            {/* 展开/收起按钮 */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                const newExpanded = new Set(expandedScripts);
                                if (newExpanded.has(script.id)) {
                                  newExpanded.delete(script.id);
                                } else {
                                  newExpanded.add(script.id);
                                }
                                setExpandedScripts(newExpanded);
                              }}
                              className="mr-2 text-slate-400 hover:text-white"
                            >
                              <svg 
                                xmlns="http://www.w3.org/2000/svg" 
                                width="16" 
                                height="16" 
                                viewBox="0 0 24 24" 
                                fill="none" 
                                stroke="currentColor" 
                                strokeWidth="2" 
                                strokeLinecap="round" 
                                strokeLinejoin="round"
                                className={`transition-transform ${expandedScripts.has(script.id) ? 'rotate-90' : ''}`}
                              >
                                <path d="M9 18l6-6-6-6"/>
                              </svg>
                            </button>
                            <h3 className="font-medium">{script.title}</h3>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteScript(script.id)
                            }}
                            className="text-red-400 hover:text-red-300"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M3 6h18"/>
                              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                            </svg>
                          </button>
                        </div>
                        <p className="text-slate-400 text-sm mt-1 ml-6">{script.genre} · {script.chapter_count}章</p>
                      </div>
                      
                      {/* 章节列表 */}
                      {expandedScripts.has(script.id) && script.chapters && script.chapters.length > 0 && (
                        <ul className="pl-6 space-y-1 mt-1">
                          {script.chapters.map((chapter) => (
                            <li
                              key={chapter.order}
                              className={`p-2 rounded-lg transition-all ${selectedChapter?.order === chapter.order && selectedScript?.id === script.id ? 'bg-blue-800/30 border border-blue-500' : 'hover:bg-slate-700'}`}
                            >
                              {editingChapterTitle?.scriptId === script.id && editingChapterTitle?.chapterOrder === chapter.order ? (
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={editingTitleInput}
                                    onChange={(e) => setEditingTitleInput(e.target.value)}
                                    className="flex-1 bg-slate-700 text-white px-2 py-1 rounded text-sm"
                                    autoFocus
                                  />
                                  <button
                                    onClick={handleSaveChapterTitle}
                                    disabled={loading}
                                    className="px-2 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700 disabled:opacity-50"
                                  >
                                    保存
                                  </button>
                                  <button
                                    onClick={handleCancelEditChapterTitle}
                                    className="px-2 py-1 bg-slate-600 text-white text-xs rounded hover:bg-slate-700"
                                  >
                                    取消
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between">
                                  <div 
                                    className="flex items-center cursor-pointer flex-1"
                                    onClick={async () => {
                                      // 确保 selectedScript 状态被正确设置
                                      setSelectedScript(script);
                                      await handleSelectChapter(chapter);
                                    }}
                                  >
                                    <span className="text-sm">{chapter.title}</span>
                                  </div>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleEditChapterTitle(script.id, chapter.order, chapter.title);
                                    }}
                                    className="px-2 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 ml-2"
                                  >
                                    编辑
                                  </button>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* 右侧剧本详情 */}
          <div className="lg:col-span-2">
            {selectedScript ? (
              selectedChapter ? (
                <div className="bg-slate-800 rounded-2xl p-6 h-[70vh] overflow-y-auto">
                  <div className="flex justify-between items-center mb-6">
                    <div className="flex space-x-3">
                      <button 
                        onClick={handleAIOptimize}
                        disabled={loading}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {loading ? '生成中...' : 'AI生成'}
                      </button>

                      <button 
                        onClick={() => alert('素材提取功能开发中')}
                        disabled={loading || !selectedChapter?.content}
                        className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        提取素材
                      </button>
                      <button 
                        onClick={handleGenerateVideo}
                        disabled={loading || !selectedChapter?.content}
                        className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        生成视频
                      </button>
                    </div>
                  </div>
                  <div className="bg-slate-700 rounded-lg p-6 flex flex-col h-[calc(100%-6rem)]">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-xl font-medium">章节内容</h3>
                      <button 
                        onClick={() => {
                          if (isEditing) {
                            handleSaveChapter();
                          } else {
                            setEditingContent(selectedChapter.content || '');
                            setIsEditing(true);
                          }
                        }}
                        disabled={isEditing && loading}
                        className={`px-3 py-1 rounded-lg transition-colors text-sm ${isEditing ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'} ${isEditing && loading ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        {isEditing ? (loading ? '保存中...' : '保存') : '编辑'}
                      </button>
                    </div>
                    {isEditing ? (
                      <div className="flex-1">
                        <textarea
                          value={editingContent}
                          onChange={(e) => {
                            setEditingContent(e.target.value);
                            setIsEditing(true);
                          }}
                          className="w-full bg-slate-600 rounded-lg p-4 text-white h-full resize-none"
                          placeholder="请输入章节内容"
                        />
                      </div>
                    ) : (
                      <div className="flex-1 overflow-y-auto">
                        <div className="text-slate-300 leading-relaxed" dangerouslySetInnerHTML={renderChapterContent(selectedChapter.content)} />
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-slate-800 rounded-2xl p-6 h-[70vh] overflow-y-auto">
                  <h2 className="text-2xl font-semibold mb-6">{selectedScript.title}</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    <div>
                      <p className="text-slate-400 mb-2">题材</p>
                      <p>{selectedScript.genre}</p>
                    </div>
                    <div>
                      <p className="text-slate-400 mb-2">章节数</p>
                      <p>{selectedScript.chapter_count}章</p>
                    </div>
                  </div>
                  
                  <div className="mb-8">
                    <h3 className="text-xl font-medium mb-4">内容提纲</h3>
                    <p className="text-slate-300 leading-relaxed">{selectedScript.outline}</p>
                  </div>
                  
                  <div className="mb-8">
                    <h3 className="text-xl font-medium mb-4">核心人物</h3>
                    <div className="mb-4">
                      <h4 className="font-medium mb-2">主角</h4>
                      <div className="bg-slate-700 rounded-lg p-4">
                        <p><span className="text-slate-400">姓名：</span>{selectedScript.main_character.name}</p>
                        <p><span className="text-slate-400">性别：</span>{selectedScript.main_character.gender}</p>
                        <p><span className="text-slate-400">年龄：</span>{selectedScript.main_character.age}</p>
                        <p><span className="text-slate-400">性格：</span>{selectedScript.main_character.personality}</p>
                        <p><span className="text-slate-400">金手指：</span>{selectedScript.main_character.golden_finger}</p>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-medium mb-2">反派</h4>
                      {selectedScript.villains.map((villain, index) => (
                        <div key={index} className="bg-slate-700 rounded-lg p-4 mb-3">
                          <p><span className="text-slate-400">姓名：</span>{villain.name}</p>
                          <p><span className="text-slate-400">身份：</span>{villain.identity}</p>
                          <p><span className="text-slate-400">动机：</span>{villain.motivation}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )
            ) : (
              <div className="bg-slate-800 rounded-2xl p-6 h-[70vh] flex items-center justify-center">
                <div className="text-center text-slate-400">
                  <p className="text-xl mb-4">请选择一个剧本查看详情</p>
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="px-6 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 transition-colors"
                  >
                    创建新剧本
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 创建剧本模态框 */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 rounded-2xl p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold">创建剧本</h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {/* 步骤指示器 */}
            <div className="flex items-center justify-center mb-8">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold ${currentStep === 1 ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-400'}`}>
                1
              </div>
              <div className={`h-1 flex-grow mx-4 ${currentStep >= 2 ? 'bg-blue-600' : 'bg-slate-700'}`}></div>
              <div className={`w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold ${currentStep === 2 ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-400'}`}>
                2
              </div>
            </div>

            {/* 步骤1：基本信息 */}
            {currentStep === 1 && (
              <div>
                <h3 className="text-xl font-medium mb-6">基本信息</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-slate-300 mb-2">剧本名</label>
                    <input
                      type="text"
                      value={formData.title}
                      onChange={(e) => setFormData({...formData, title: e.target.value})}
                      className="w-full bg-slate-700 rounded-lg p-3 text-white"
                      placeholder="请输入剧本名"
                    />
                    {errors.title && <p className="text-red-400 text-sm mt-1">{errors.title}</p>}
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-2">内容提纲</label>
                    <textarea
                      value={formData.outline}
                      onChange={(e) => setFormData({...formData, outline: e.target.value})}
                      className="w-full bg-slate-700 rounded-lg p-3 text-white h-32"
                      placeholder="请输入内容提纲"
                    />
                    {errors.outline && <p className="text-red-400 text-sm mt-1">{errors.outline}</p>}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-300 mb-2">题材</label>
                      <select
                        value={formData.genre}
                        onChange={(e) => setFormData({...formData, genre: e.target.value})}
                        className="w-full bg-slate-700 rounded-lg p-3 text-white"
                      >
                        <option value="">请选择题材</option>
                        {genres.map((genre) => (
                          <option key={genre} value={genre}>{genre}</option>
                        ))}
                      </select>
                      {errors.genre && <p className="text-red-400 text-sm mt-1">{errors.genre}</p>}
                    </div>
                    <div>
                      <label className="block text-slate-300 mb-2">章节数</label>
                      <input
                        type="number"
                        value={formData.chapterCount}
                        onChange={(e) => setFormData({...formData, chapterCount: parseInt(e.target.value) || 1})}
                        className="w-full bg-slate-700 rounded-lg p-3 text-white"
                        min="1"
                      />
                      {errors.chapterCount && <p className="text-red-400 text-sm mt-1">{errors.chapterCount}</p>}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 步骤2：人物设置 */}
            {currentStep === 2 && (
              <div>
                <h3 className="text-xl font-medium mb-6">人物设置</h3>
                <div className="space-y-8">
                  {/* 主角设置 */}
                  <div className="bg-slate-700 rounded-lg p-6">
                    <h4 className="text-lg font-medium mb-4">主角</h4>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-slate-300 mb-2">姓名</label>
                        <input
                          type="text"
                          value={mainCharacter.name}
                          onChange={(e) => setMainCharacter({...mainCharacter, name: e.target.value})}
                          className="w-full bg-slate-600 rounded-lg p-3 text-white"
                          placeholder="请输入主角名称"
                        />
                        {errors.mainCharacterName && <p className="text-red-400 text-sm mt-1">{errors.mainCharacterName}</p>}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-slate-300 mb-2">性别</label>
                          <select
                            value={mainCharacter.gender}
                            onChange={(e) => setMainCharacter({...mainCharacter, gender: e.target.value})}
                            className="w-full bg-slate-600 rounded-lg p-3 text-white"
                          >
                            <option value="男">男</option>
                            <option value="女">女</option>
                            <option value="其他">其他</option>
                          </select>
                          {errors.mainCharacterGender && <p className="text-red-400 text-sm mt-1">{errors.mainCharacterGender}</p>}
                        </div>
                        <div>
                          <label className="block text-slate-300 mb-2">年龄</label>
                          <input
                            type="number"
                            value={mainCharacter.age}
                            onChange={(e) => setMainCharacter({...mainCharacter, age: parseInt(e.target.value) || 0})}
                            className="w-full bg-slate-600 rounded-lg p-3 text-white"
                            min="1"
                            max="100"
                          />
                          {errors.mainCharacterAge && <p className="text-red-400 text-sm mt-1">{errors.mainCharacterAge}</p>}
                        </div>
                      </div>
                      <div>
                        <label className="block text-slate-300 mb-2">性格</label>
                        <input
                          type="text"
                          value={mainCharacter.personality}
                          onChange={(e) => setMainCharacter({...mainCharacter, personality: e.target.value})}
                          className="w-full bg-slate-600 rounded-lg p-3 text-white"
                          placeholder="请输入主角性格"
                        />
                        {errors.mainCharacterPersonality && <p className="text-red-400 text-sm mt-1">{errors.mainCharacterPersonality}</p>}
                      </div>
                      <div>
                        <label className="block text-slate-300 mb-2">金手指</label>
                        <input
                          type="text"
                          value={mainCharacter.golden_finger}
                          onChange={(e) => setMainCharacter({...mainCharacter, golden_finger: e.target.value})}
                          className="w-full bg-slate-600 rounded-lg p-3 text-white"
                          placeholder="请输入主角金手指"
                        />
                        {errors.mainCharacterGoldenFinger && <p className="text-red-400 text-sm mt-1">{errors.mainCharacterGoldenFinger}</p>}
                      </div>
                    </div>
                  </div>

                  {/* 反派设置 */}
                  <div>
                    <h4 className="text-lg font-medium mb-4">反派</h4>
                    {villains.map((villain, index) => (
                      <div key={index} className="bg-slate-700 rounded-lg p-6 mb-4">
                        <div className="flex justify-between items-center mb-4">
                          <h5 className="font-medium">反派 {index + 1}</h5>
                          {index > 0 && (
                            <button
                              onClick={() => setVillains(villains.filter((_, i) => i !== index))}
                              className="text-red-400 hover:text-red-300"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3 6h18"/>
                                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                              </svg>
                            </button>
                          )}
                        </div>
                        <div className="space-y-4">
                          <div>
                            <label className="block text-slate-300 mb-2">姓名</label>
                            <input
                              type="text"
                              value={villain.name}
                              onChange={(e) => {
                                const newVillains = [...villains]
                                newVillains[index].name = e.target.value
                                setVillains(newVillains)
                              }}
                              className="w-full bg-slate-600 rounded-lg p-3 text-white"
                              placeholder="请输入反派名称"
                            />
                            {errors[`villain${index}Name`] && <p className="text-red-400 text-sm mt-1">{errors[`villain${index}Name`]}</p>}
                          </div>
                          <div>
                            <label className="block text-slate-300 mb-2">身份</label>
                            <input
                              type="text"
                              value={villain.identity}
                              onChange={(e) => {
                                const newVillains = [...villains]
                                newVillains[index].identity = e.target.value
                                setVillains(newVillains)
                              }}
                              className="w-full bg-slate-600 rounded-lg p-3 text-white"
                              placeholder="请输入反派身份"
                            />
                            {errors[`villain${index}Identity`] && <p className="text-red-400 text-sm mt-1">{errors[`villain${index}Identity`]}</p>}
                          </div>
                          <div>
                            <label className="block text-slate-300 mb-2">动机</label>
                            <input
                              type="text"
                              value={villain.motivation}
                              onChange={(e) => {
                                const newVillains = [...villains]
                                newVillains[index].motivation = e.target.value
                                setVillains(newVillains)
                              }}
                              className="w-full bg-slate-600 rounded-lg p-3 text-white"
                              placeholder="请输入反派动机"
                            />
                            {errors[`villain${index}Motivation`] && <p className="text-red-400 text-sm mt-1">{errors[`villain${index}Motivation`]}</p>}
                          </div>
                        </div>
                      </div>
                    ))}
                    <button
                      onClick={() => setVillains([...villains, { name: '', identity: '', motivation: '' }])}
                      className="w-full py-3 rounded-lg bg-slate-700 hover:bg-slate-600 transition-colors text-center"
                    >
                      添加反派
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 按钮 */}
            <div className="flex justify-between mt-8">
              {currentStep === 2 && (
                <button
                  onClick={() => setCurrentStep(1)}
                  className="px-6 py-3 rounded-lg bg-slate-700 hover:bg-slate-600 transition-colors"
                >
                  上一步
                </button>
              )}
              {currentStep === 1 ? (
                <button
                  onClick={() => {
                    if (validateStep1()) {
                      setCurrentStep(2)
                    }
                  }}
                  className="px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 transition-colors ml-auto"
                >
                  下一步
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  disabled={loading || generating}
                  className="px-8 py-3 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 text-white font-medium hover:from-blue-700 hover:to-purple-700 transition-all ml-auto disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {generating ? '生成中...' : loading ? '创建中...' : '确定'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 正在生成模态框 */}
      {isGenerating && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 rounded-2xl p-8 max-w-md w-full text-center">
            <div className="flex justify-center mb-6">
              <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500"></div>
            </div>
            <h2 className="text-2xl font-bold mb-4">正在生成剧本</h2>
            <p className="text-slate-400">正在为您生成章节标题，请稍候...</p>
          </div>
        </div>
      )}
      
      {/* AI生成进度模态框 */}
      {isGeneratingModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 rounded-2xl p-8 max-w-md w-full text-center">
            <h2 className="text-2xl font-bold mb-6">AI正在生成章节内容</h2>
            <div className="w-full bg-slate-700 rounded-full h-4 mb-4">
              <div 
                className="bg-blue-600 h-4 rounded-full transition-all duration-300" 
                style={{ width: `${generatingProgress}%` }}
              ></div>
            </div>
            <p className="text-slate-400 mb-6">{generatingProgress}%</p>
            <p className="text-slate-300">正在为您生成章节内容，请稍候...</p>
          </div>
        </div>
      )}
    </div>
  )
}

export default ScriptWritingPage