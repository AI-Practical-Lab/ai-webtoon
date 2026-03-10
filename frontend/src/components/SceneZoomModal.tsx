import React, { useState, useEffect } from 'react';
import { Scene, Asset, AssetCategory } from '../types';
import { getAssets, getAssetCategories } from '../services/assetsService';
import { imageFusion } from '../services/sceneService';

interface SceneZoomModalProps {
  scene: Scene | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveAndRegenerate: (sceneId: string, updates: {
    first_frame_description?: string;
    last_frame_description?: string;
    first_frame_shot_type?: string;
    last_frame_shot_type?: string;
  }, frameType: 'first' | 'last') => Promise<void>;
  projectCategoryName?: string;
  onUploadFrame?: (sceneId: string, frameType: 'first' | 'last', file: File) => Promise<void>;
  projectId?: string;
  onUpdateScene?: (sceneId: string, data: Partial<Scene>) => Promise<void>;
}

const shotTypeOptions = ['全景', '中景', '近景', '特写'];

export const SceneZoomModal: React.FC<SceneZoomModalProps> = ({
  scene,
  isOpen,
  onClose,
  onSaveAndRegenerate,
  projectCategoryName,
  onUploadFrame,
  projectId,
  onUpdateScene,
}) => {
  const [firstFrameDesc, setFirstFrameDesc] = useState('');
  const [lastFrameDesc, setLastFrameDesc] = useState('');
  const [firstFrameShotType, setFirstFrameShotType] = useState('中景');
  const [lastFrameShotType, setLastFrameShotType] = useState('中景');
  const [regeneratingFrame, setRegeneratingFrame] = useState<'first' | 'last' | null>(null);
  const [uploadingFrame, setUploadingFrame] = useState<'first' | 'last' | null>(null);
  
  // Asset library state
  const [assets, setAssets] = useState<Asset[]>([]);
  const [categories, setCategories] = useState<AssetCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedAssetType, setSelectedAssetType] = useState<string>('character');
  const [searchTag, setSearchTag] = useState<string>('');
  const [loadingAssets, setLoadingAssets] = useState(false);
  
  // Image fusion state
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [selectedFrameType, setSelectedFrameType] = useState<'first' | 'last' | null>(null);
  const [showFusionModal, setShowFusionModal] = useState(false);
  const [fusionRequirement, setFusionRequirement] = useState('');
  const [fusing, setFusing] = useState(false);
  const [fusionResult, setFusionResult] = useState<{edited_image_url: string; fusion_prompt: string} | null>(null);

  useEffect(() => {
    if (scene) {
      setFirstFrameDesc(scene.first_frame_description || '');
      setLastFrameDesc(scene.last_frame_description || '');
      setFirstFrameShotType(scene.first_frame_shot_type || '中景');
      setLastFrameShotType(scene.last_frame_shot_type || '中景');
    }
  }, [scene]);

  // Load assets and categories when modal opens
  useEffect(() => {
    if (isOpen) {
      loadAssets();
      loadCategories();
    }
  }, [isOpen, selectedCategory, selectedAssetType]);

  // Set default category to project's category when modal opens
  useEffect(() => {
    if (isOpen && projectCategoryName) {
      setSelectedCategory(projectCategoryName);
    }
  }, [isOpen, projectCategoryName]);

  const loadAssets = async () => {
    setLoadingAssets(true);
    try {
      const data = await getAssets(1, 50, selectedAssetType || undefined);
      // Filter by category if selected
      let filtered = data;
      if (selectedCategory) {
        filtered = data.filter(a => a.category === selectedCategory);
      }
      // Filter by tag if search entered
      if (searchTag) {
        filtered = filtered.filter(a => 
          a.tags?.some(t => t.text.toLowerCase().includes(searchTag.toLowerCase()))
        );
      }
      setAssets(filtered);
    } catch (error) {
      console.error('Failed to load assets:', error);
    } finally {
      setLoadingAssets(false);
    }
  };

  const loadCategories = async () => {
    try {
      const data = await getAssetCategories();
      setCategories(data);
    } catch (error) {
      console.error('Failed to load categories:', error);
    }
  };

  if (!isOpen || !scene) return null;

  const handleRegenerateFirst = async () => {
    setRegeneratingFrame('first');
    try {
      await onSaveAndRegenerate(scene.id, {
        first_frame_description: firstFrameDesc,
        last_frame_description: lastFrameDesc,
        first_frame_shot_type: firstFrameShotType,
        last_frame_shot_type: lastFrameShotType,
      }, 'first');
      onClose();
    } catch (error) {
      console.error('Failed to regenerate first frame:', error);
      alert('首帧重新生成失败，请重试');
    } finally {
      setRegeneratingFrame(null);
    }
  };

  const handleRegenerateLast = async () => {
    setRegeneratingFrame('last');
    try {
      await onSaveAndRegenerate(scene.id, {
        first_frame_description: firstFrameDesc,
        last_frame_description: lastFrameDesc,
        first_frame_shot_type: firstFrameShotType,
        last_frame_shot_type: lastFrameShotType,
      }, 'last');
      onClose();
    } catch (error) {
      console.error('Failed to regenerate last frame:', error);
      alert('尾帧重新生成失败，请重试');
    } finally {
      setRegeneratingFrame(null);
    }
  };

  const handleUploadFirst = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadFrame) return;
    
    setUploadingFrame('first');
    try {
      await onUploadFrame(scene.id, 'first', file);
      onClose();
    } catch (error) {
      console.error('Failed to upload first frame:', error);
      alert('首帧上传失败，请重试');
    } finally {
      setUploadingFrame(null);
    }
  };

  const handleUploadLast = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadFrame) return;
    
    setUploadingFrame('last');
    try {
      await onUploadFrame(scene.id, 'last', file);
      onClose();
    } catch (error) {
      console.error('Failed to upload last frame:', error);
      alert('尾帧上传失败，请重试');
    } finally {
      setUploadingFrame(null);
    }
  };

  // Image fusion handlers
  const handleAssetSelect = (asset: Asset) => {
    setSelectedAsset(asset);
  };

  const handleFrameTypeSelect = (frameType: 'first' | 'last') => {
    setSelectedFrameType(frameType);
  };

  const handleOpenFusionModal = () => {
    if (!selectedAsset) {
      alert('请先选择一个素材');
      return;
    }
    if (!selectedFrameType) {
      alert('请先选择要融合的首帧或尾帧');
      return;
    }
    setShowFusionModal(true);
    setFusionRequirement('');
    setFusionResult(null);
  };

  const handleFusion = async () => {
    if (!projectId || !scene || !selectedAsset || !selectedFrameType) return;
    if (!fusionRequirement.trim()) {
      alert('请输入图像融合要求');
      return;
    }

    const assetImageUrl = selectedAsset.image_url;
    const targetFrameUrl = selectedFrameType === 'first' 
      ? scene.first_frame_image_url 
      : scene.last_frame_image_url;
    
    if (!assetImageUrl) {
      alert('选中的素材没有图像，请选择其他素材');
      return;
    }
    
    if (!targetFrameUrl) {
      alert('选中的帧还没有图像，请先生成或上传');
      return;
    }

    setFusing(true);
    try {
      const result = await imageFusion(projectId, scene.id, {
        asset_image_url: assetImageUrl,
        target_frame_url: targetFrameUrl,
        frame_type: selectedFrameType,
        fusion_requirement: fusionRequirement,
      });
      setFusionResult(result);
    } catch (error) {
      console.error('Image fusion failed:', error);
      alert('图像融合失败，请重试');
    } finally {
      setFusing(false);
    }
  };

  const handleApplyFusionResult = async () => {
    if (!fusionResult || !scene || !selectedFrameType || !onUpdateScene || !fusionResult.edited_image_url) {
      console.error('Missing required data for fusion result application');
      alert('应用融合结果失败：缺少必要数据');
      return;
    }
    
    try {
      await onUpdateScene(scene.id, {
        [selectedFrameType === 'first' ? 'first_frame_image_url' : 'last_frame_image_url']: fusionResult.edited_image_url,
        image_url: fusionResult.edited_image_url, // 同时更新 image_url 字段，确保视频生成使用最新图像
      });
      setShowFusionModal(false);
      setFusionResult(null);
      setFusionRequirement('');
      setSelectedAsset(null);
      setSelectedFrameType(null);
    } catch (error) {
      console.error('Failed to apply fusion result:', error);
      alert('应用融合结果失败');
    }
  };

  const handleCancelFusion = () => {
    setShowFusionModal(false);
    setFusionResult(null);
    setFusionRequirement('');
  };

  const handleDownloadImage = async (imageUrl: string | null, frameType: 'first' | 'last') => {
    if (!imageUrl) {
      alert('暂无图像可下载');
      return;
    }

    try {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `scene_${scene.sequence_order}_${frameType}_frame.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to download image:', error);
      alert('下载失败，请重试');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-[95vw] max-w-7xl max-h-[90vh] overflow-auto p-6">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-semibold text-white">
            分镜 #{scene.sequence_order} - 首尾帧详情
          </h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition text-2xl"
          >
            ×
          </button>
        </div>

        {/* Main Content - 3 Columns */}
        <div className="grid grid-cols-3 gap-6">
          {/* Left Column - First Frame */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-white">首帧</h3>
            {/* Image - 16:9 aspect ratio, smaller size */}
            <div 
              className={`bg-slate-800 rounded-lg overflow-hidden border mx-auto cursor-pointer transition ${
                selectedFrameType === 'first' 
                  ? 'border-blue-500 ring-2 ring-blue-500/30' 
                  : 'border-slate-700 hover:border-slate-500'
              }`}
              style={{ aspectRatio: '16/9', maxWidth: '320px' }}
              onClick={() => handleFrameTypeSelect('first')}
            >
              {scene.first_frame_image_url ? (
                <img
                  src={scene.first_frame_image_url}
                  alt="首帧"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-500">
                  暂无图像
                </div>
              )}
            </div>
            {selectedFrameType === 'first' && (
              <p className="text-xs text-blue-400 text-center">已选中首帧</p>
            )}
            
            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                首帧画面描述
              </label>
              <textarea
                value={firstFrameDesc}
                onChange={(e) => setFirstFrameDesc(e.target.value)}
                className="w-full h-36 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 resize-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition"
                placeholder="输入首帧画面描述..."
              />
            </div>
            
            {/* Shot Type */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                首帧景别
              </label>
              <select
                value={firstFrameShotType}
                onChange={(e) => setFirstFrameShotType(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition"
              >
                {shotTypeOptions.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            
            {/* Button Group */}
            <div className="flex gap-2">
              {/* Regenerate Button */}
              <button
                onClick={handleRegenerateFirst}
                disabled={regeneratingFrame !== null || uploadingFrame !== null}
                className="flex-1 px-3 py-2 bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-xs font-medium rounded-lg hover:from-blue-500 hover:to-cyan-500 transition shadow-lg shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
              >
                {regeneratingFrame === 'first' ? (
                  <>
                    <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24">
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                        fill="none"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    生成中...
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
                    </svg>
                    {scene.first_frame_image_url ? '重新生成' : '生成'}
                  </>
                )}
              </button>
              
              {/* Upload Button */}
              <div className="relative flex-1">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadFirst}
                  disabled={uploadingFrame !== null || regeneratingFrame !== null}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
                <button
                  disabled={uploadingFrame !== null || regeneratingFrame !== null}
                  className="w-full px-3 py-2 bg-slate-700 text-white text-xs font-medium rounded-lg hover:bg-slate-600 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {uploadingFrame === 'first' ? (
                    <>
                      <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24">
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                          fill="none"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                      </svg>
                      上传中...
                    </>
                  ) : (
                    <>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path>
                      </svg>
                      上传图片
                    </>
                  )}
                </button>
              </div>

              {/* Download Button */}
              <button
                onClick={() => handleDownloadImage(scene.first_frame_image_url || null, 'first')}
                disabled={!scene.first_frame_image_url}
                className="flex-1 px-3 py-2 bg-purple-600 text-white text-xs font-medium rounded-lg hover:bg-purple-500 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                </svg>
                下载图片
              </button>
            </div>
          </div>

          {/* Middle Column - Last Frame */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-white">尾帧</h3>
            {/* Image - 16:9 aspect ratio, smaller size */}
            <div 
              className={`bg-slate-800 rounded-lg overflow-hidden border mx-auto cursor-pointer transition ${
                selectedFrameType === 'last' 
                  ? 'border-green-500 ring-2 ring-green-500/30' 
                  : 'border-slate-700 hover:border-slate-500'
              }`}
              style={{ aspectRatio: '16/9', maxWidth: '320px' }}
              onClick={() => handleFrameTypeSelect('last')}
            >
              {scene.last_frame_image_url ? (
                <img
                  src={scene.last_frame_image_url}
                  alt="尾帧"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-500">
                  暂无图像
                </div>
              )}
            </div>
            {selectedFrameType === 'last' && (
              <p className="text-xs text-green-400 text-center">已选中尾帧</p>
            )}
            
            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                尾帧画面描述
              </label>
              <textarea
                value={lastFrameDesc}
                onChange={(e) => setLastFrameDesc(e.target.value)}
                className="w-full h-36 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 resize-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition"
                placeholder="输入尾帧画面描述..."
              />
            </div>
            
            {/* Shot Type */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                尾帧景别
              </label>
              <select
                value={lastFrameShotType}
                onChange={(e) => setLastFrameShotType(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition"
              >
                {shotTypeOptions.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            
            {/* Button Group */}
            <div className="flex gap-2">
              {/* Regenerate Button */}
              <button
                onClick={handleRegenerateLast}
                disabled={regeneratingFrame !== null || uploadingFrame !== null}
                className="flex-1 px-3 py-2 bg-gradient-to-r from-green-600 to-emerald-600 text-white text-xs font-medium rounded-lg hover:from-green-500 hover:to-emerald-500 transition shadow-lg shadow-green-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
              >
                {regeneratingFrame === 'last' ? (
                  <>
                    <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24">
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                        fill="none"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    生成中...
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
                    </svg>
                    {scene.last_frame_image_url ? '重新生成' : '生成'}
                  </>
                )}
              </button>
              
              {/* Upload Button */}
              <div className="relative flex-1">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadLast}
                  disabled={uploadingFrame !== null || regeneratingFrame !== null}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
                <button
                  disabled={uploadingFrame !== null || regeneratingFrame !== null}
                  className="w-full px-3 py-2 bg-slate-700 text-white text-xs font-medium rounded-lg hover:bg-slate-600 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {uploadingFrame === 'last' ? (
                    <>
                      <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24">
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                          fill="none"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                      </svg>
                      上传中...
                    </>
                  ) : (
                    <>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path>
                      </svg>
                      上传图片
                    </>
                  )}
                </button>
              </div>

              {/* Download Button */}
              <button
                onClick={() => handleDownloadImage(scene.last_frame_image_url || null, 'last')}
                disabled={!scene.last_frame_image_url}
                className="flex-1 px-3 py-2 bg-purple-600 text-white text-xs font-medium rounded-lg hover:bg-purple-500 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                </svg>
                下载图片
              </button>
            </div>
          </div>

          {/* Right Column - Asset Library */}
          <div className="space-y-4 border-l border-slate-700 pl-6">
            <h3 className="text-lg font-medium text-white">素材库</h3>
            
            {/* Filters */}
            <div className="space-y-3">
              {/* Asset Type */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">素材类型</label>
                <div className="flex gap-2">
                  {[
                    { value: 'character', label: '人物' },
                    { value: 'scene', label: '场景' },
                    { value: 'prop', label: '道具' }
                  ].map((type) => (
                    <button
                      key={type.value}
                      onClick={() => setSelectedAssetType(type.value)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        selectedAssetType === type.value
                          ? 'bg-gradient-to-r from-blue-500 to-purple-500 text-white'
                          : 'bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700'
                      }`}
                    >
                      {type.label}
                    </button>
                  ))}
                </div>
              </div>
              
              {/* Category */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">分类</label>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition"
                >
                  <option value="">全部分类</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              
              {/* Tag Search */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">标签搜索</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchTag}
                    onChange={(e) => setSearchTag(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && loadAssets()}
                    placeholder="输入标签..."
                    className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition"
                  />
                  <button
                    onClick={loadAssets}
                    className="px-3 py-2 bg-slate-700 text-slate-200 rounded-lg hover:bg-slate-600 transition"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
            
            {/* Asset Grid */}
            <div className="h-64 overflow-y-auto space-y-2 pr-2">
              {loadingAssets ? (
                <div className="flex items-center justify-center h-40 text-slate-500">
                  <svg className="animate-spin h-6 w-6 mr-2" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
                  </svg>
                  加载中...
                </div>
              ) : assets.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-40 text-slate-500">
                  <svg className="w-10 h-10 mb-2 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                  </svg>
                  <p className="text-sm">暂无素材</p>
                </div>
              ) : (
                assets.map((asset) => (
                  <div
                    key={asset.id}
                    onClick={() => handleAssetSelect(asset)}
                    className={`flex items-center gap-3 p-2 rounded-lg border transition cursor-pointer group ${
                      selectedAsset?.id === asset.id
                        ? 'bg-purple-500/20 border-purple-500'
                        : 'bg-slate-800/50 border-slate-700 hover:border-blue-500/50 hover:bg-slate-800'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-700 flex-shrink-0">
                      <img
                      src={asset.image_url || ''}
                      alt={asset.prompt}
                      className="w-full h-full object-cover"
                    />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-slate-300 truncate">{asset.prompt}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {asset.tags?.slice(0, 2).map((tag) => (
                          <span
                            key={tag.id}
                            className="text-[10px] px-1.5 py-0.5 bg-blue-500/20 text-blue-400 rounded-full"
                          >
                            {tag.text}
                          </span>
                        ))}
                        {asset.category && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-slate-700 text-slate-400 rounded-full">
                            {asset.category}
                          </span>
                        )}
                      </div>
                    </div>
                    {selectedAsset?.id === asset.id && (
                      <div className="px-2 py-1 bg-purple-600 text-white text-xs rounded">
                        已选
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
            
            {/* Image Fusion Button */}
            <div className="pt-3 border-t border-slate-700">
              <button
                disabled={!selectedAsset || !selectedFrameType || fusing}
                className="w-full px-4 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white text-sm font-medium rounded-lg hover:from-purple-500 hover:to-pink-500 transition shadow-lg shadow-purple-500/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={handleOpenFusionModal}
              >
                {fusing ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
                    </svg>
                    融合中...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"></path>
                    </svg>
                    图像融合
                  </>
                )}
              </button>
              {selectedAsset && selectedFrameType && (
                <p className="text-xs text-purple-400 text-center mt-2">
                  已选素材 + {selectedFrameType === 'first' ? '首帧' : '尾帧'}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Image Fusion Modal */}
      {showFusionModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-[90vw] max-w-4xl max-h-[90vh] overflow-auto p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-white">图像融合</h2>
              <button
                onClick={handleCancelFusion}
                className="text-slate-400 hover:text-white transition text-2xl"
              >
                ×
              </button>
            </div>

            {!fusionResult ? (
              <div className="space-y-6">
                {/* Preview */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <p className="text-sm text-slate-400">素材图像（图像1）</p>
                    <div className="aspect-video bg-slate-800 rounded-lg overflow-hidden">
                      <img
                        src={selectedAsset?.image_url}
                        alt="素材"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm text-slate-400">
                      目标帧图像（图像2）- {selectedFrameType === 'first' ? '首帧' : '尾帧'}
                    </p>
                    <div className="aspect-video bg-slate-800 rounded-lg overflow-hidden">
                      <img
                      src={selectedFrameType === 'first' ? scene.first_frame_image_url || '' : scene.last_frame_image_url || ''}
                      alt="目标帧"
                      className="w-full h-full object-contain"
                    />
                    </div>
                  </div>
                </div>

                {/* Fusion Requirement Input */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    图像融合要求
                  </label>
                  <textarea
                    value={fusionRequirement}
                    onChange={(e) => setFusionRequirement(e.target.value)}
                    className="w-full h-24 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 resize-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500/20 transition"
                    placeholder="描述如何将素材融合到目标帧中，例如：将素材中的魔法书添加到小女孩手中，书本发出柔和的蓝色光芒..."
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3 justify-end">
                  <button
                    onClick={handleCancelFusion}
                    className="px-4 py-2 bg-slate-700 text-slate-200 rounded-lg hover:bg-slate-600 transition"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleFusion}
                    disabled={fusing || !fusionRequirement.trim()}
                    className="px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg hover:from-purple-500 hover:to-pink-500 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {fusing ? (
                      <>
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
                        </svg>
                        融合中...
                      </>
                    ) : (
                      '开始融合'
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Result Preview */}
                <div className="space-y-2">
                  <p className="text-sm text-slate-400">融合结果</p>
                  <div className="aspect-video bg-slate-800 rounded-lg overflow-hidden">
                    <img
                      src={fusionResult.edited_image_url || ''}
                      alt="融合结果"
                      className="w-full h-full object-contain"
                    />
                  </div>
                </div>

                {/* Generated Prompt */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    生成的融合提示词
                  </label>
                  <div className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-400">
                    {fusionResult.fusion_prompt}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3 justify-end">
                  <button
                    onClick={handleCancelFusion}
                    className="px-4 py-2 bg-slate-700 text-slate-200 rounded-lg hover:bg-slate-600 transition"
                  >
                    弃用
                  </button>
                  <button
                    onClick={handleApplyFusionResult}
                    className="px-4 py-2 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-lg hover:from-green-500 hover:to-emerald-500 transition flex items-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
                    </svg>
                    应用结果
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
