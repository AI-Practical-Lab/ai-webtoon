import React, { useEffect, useMemo, useState } from 'react'
import { getAssets, generateAsset, deleteAsset, regenerateAsset, getTags, addTag, removeTag, getAssetCategories, deleteAssetCategory, updateAsset, importAsset } from '../services/assetsService'
import { Asset, Tag, AssetCategory, CharacterDetails } from '../types'
import BreadcrumbNav, { BreadcrumbItem } from '../components/BreadcrumbNav'

const AssetsPage: React.FC = () => {
  // Asset Type State
  const [selectedAssetType, setSelectedAssetType] = useState('character')
  
  // State
  const [assets, setAssets] = useState<Asset[]>([])
  const [loading, setLoading] = useState(false)
  
  // Filter/Search State
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [categories, setCategories] = useState<AssetCategory[]>([])
  
  // Selection State (Visual matching for reference)
  const [selectedAssetIds, setSelectedAssetIds] = useState<Set<string>>(new Set())

  // Generation State (Modal)
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false)
  const [generatePrompt, setGeneratePrompt] = useState('')
  const [generateCategory, setGenerateCategory] = useState('')
  const [generateArtStyle, setGenerateArtStyle] = useState('Q版国风')
  const [generateTags, setGenerateTags] = useState<string[]>([])
  const [newTagInput, setNewTagInput] = useState('')
  const [characterDetails, setCharacterDetails] = useState<CharacterDetails>({
    gender: '',
    age: '',
    appearance: '',
    hairstyle: '',
    clothing: '',
    temperament: '',
    expression: '无表情',
    body_type: ''
  })
  const [generating, setGenerating] = useState(false)
  const [isAddingCategory, setIsAddingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  
  // Import State (Modal)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importPrompt, setImportPrompt] = useState('')
  const [importCategory, setImportCategory] = useState('')
  const [importTags, setImportTags] = useState<string[]>([])
  const [importNewTagInput, setImportNewTagInput] = useState('')
  const [importing, setImporting] = useState(false)
  const [importViewType, setImportViewType] = useState<'front_full' | 'side_full' | 'head' | 'back_full'>('front_full')
  
  const [formErrors, setFormErrors] = useState<{
    prompt?: string
    category?: string
    newCategory?: string
    gender?: string
    age?: string
    appearance?: string
    hairstyle?: string
    clothing?: string
    temperament?: string
    expression?: string
    body_type?: string
  }>({})
  
  // Category Management State (Modal)
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [categoryAsset, setCategoryAsset] = useState<Asset | null>(null)
  const [newCategoryValue, setNewCategoryValue] = useState('')
  const [isAddingNewCategory, setIsAddingNewCategory] = useState(false)
  const [customCategoryName, setCustomCategoryName] = useState('')

  // Tag Management State (Modal)
  const [tagModalOpen, setTagModalOpen] = useState(false)
  const [tagAsset, setTagAsset] = useState<Asset | null>(null)
  const [tags, setTags] = useState<Tag[]>([])
  const [newTagText, setNewTagText] = useState('')
  const [tagError, setTagError] = useState<string | null>(null)
  
  // Edit/Regenerate State
  const [editAsset, setEditAsset] = useState<Asset | null>(null)
  const [editPrompt, setEditPrompt] = useState('')
  const [editCharacterDetails, setEditCharacterDetails] = useState<CharacterDetails | null>(null)
  const [editing, setEditing] = useState(false)

  // Derived State
  const filteredAssets = useMemo(() => {
    return assets.filter(asset => {
      const matchesSearch = searchQuery ? asset.prompt.toLowerCase().includes(searchQuery.toLowerCase()) : true
      const matchesCategory = selectedCategory ? asset.category === selectedCategory : true
      const matchesTag = selectedTag ? asset.tags?.some(t => t.text === selectedTag) : true
      return matchesSearch && matchesCategory && matchesTag
    })
  }, [assets, searchQuery, selectedCategory, selectedTag])

  // Dynamically calculate available tags based on current assets and selected category
  const availableTags = useMemo(() => {
    // Filter assets by category only (ignore search and tag selection for the tag list itself)
    const assetsByCategory = selectedCategory 
      ? assets.filter(a => a.category === selectedCategory)
      : assets;
      
    // Collect unique tags
    const tagSet = new Set<string>();
    assetsByCategory.forEach(asset => {
      asset.tags?.forEach(tag => tagSet.add(tag.text));
    });
    
    return tagSet;
  }, [assets, selectedCategory]);

  const tagColors = useMemo(
    () => [
      'bg-red-500/10 text-red-400 border-red-500/20',
      'bg-orange-500/10 text-orange-400 border-orange-500/20',
      'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
      'bg-green-500/10 text-green-400 border-green-500/20',
      'bg-teal-500/10 text-teal-400 border-teal-500/20',
      'bg-blue-500/10 text-blue-400 border-blue-500/20',
      'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
      'bg-purple-500/10 text-purple-400 border-purple-500/20',
    ],
    []
  )
  const tagColorClass = (i: number) => tagColors[i % tagColors.length]

  // Initial Load
  useEffect(() => {
    loadAssets()
    loadCategories()
  }, [])

  // Reload assets when asset type changes
  useEffect(() => {
    loadAssets()
  }, [selectedAssetType])

  const loadAssets = async () => {
    setLoading(true)
    try {
      const list = await getAssets(1, 100, selectedAssetType)
      const tagLists = await Promise.all(list.map(a => getTags(a.id).catch(() => [] as Tag[])))
      
      const listWithTags = list.map((a, i) => ({ ...a, tags: tagLists[i] || [] }))
      setAssets(listWithTags)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const loadCategories = async () => {
    try {
      const cats = await getAssetCategories()
      setCategories(cats)
    } catch (e) {
      console.error(e)
    }
  }

  // Handlers
  const handleDownload = async (e: React.MouseEvent, asset: Asset) => {
    e.stopPropagation();
    if (!asset.image_url) return;
    
    try {
        const response = await fetch(asset.image_url);
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const filename = `asset-${asset.id.slice(0, 8)}.png`; 
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    } catch (error) {
        console.error("Download failed", error);
        window.open(asset.image_url, '_blank');
    }
  }

  const toggleSelect = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    const newSet = new Set(selectedAssetIds)
    if (newSet.has(id)) {
      newSet.delete(id)
    } else {
      newSet.add(id)
    }
    setSelectedAssetIds(newSet)
  }

  const validateForm = () => {
    const errors: typeof formErrors = {}
    let isValid = true

    if (!generatePrompt.trim()) {
      errors.prompt = '请输入素材描述'
      isValid = false
    } else if (generatePrompt.length > 500) {
      errors.prompt = '素材描述不能超过500个字符'
      isValid = false
    }

    if (!generateCategory && !isAddingCategory) {
      errors.category = '请选择分类'
      isValid = false
    }

    if (isAddingCategory) {
      if (!newCategoryName.trim()) {
        errors.newCategory = '请输入分类名称'
        isValid = false
      } else if (newCategoryName.length > 15) {
        errors.newCategory = '分类名称不能超过15个字符'
        isValid = false
      }
    }

    // Validate character details for character type
    if (selectedAssetType === 'character') {
      if (!characterDetails.gender.trim()) {
        errors.gender = '请输入性别'
        isValid = false
      }
      if (!characterDetails.age.trim()) {
        errors.age = '请输入年龄'
        isValid = false
      }
      if (!characterDetails.appearance.trim()) {
        errors.appearance = '请输入外貌特征'
        isValid = false
      }
      if (!characterDetails.hairstyle.trim()) {
        errors.hairstyle = '请输入发型'
        isValid = false
      }
      if (!characterDetails.clothing.trim()) {
        errors.clothing = '请输入服装'
        isValid = false
      }
      if (!characterDetails.temperament.trim()) {
        errors.temperament = '请输入气质'
        isValid = false
      }
      if (!characterDetails.expression.trim()) {
        errors.expression = '请输入表情'
        isValid = false
      }
      if (!characterDetails.body_type.trim()) {
        errors.body_type = '请输入体型'
        isValid = false
      }
    }

    setFormErrors(errors)
    return isValid
  }

  const handleAddNewCategory = () => {
    if (!newCategoryName.trim()) {
        setFormErrors(prev => ({ ...prev, newCategory: '请输入分类名称' }))
        return
    }
    if (newCategoryName.length > 15) {
        setFormErrors(prev => ({ ...prev, newCategory: '分类名称不能超过15个字符' }))
        return
    }
    
    const newCat = newCategoryName.trim()
    // Optimistic update - Add temporary category to list so it can be selected
    if (!categories.some(c => c.name === newCat)) {
        const tempCategory: AssetCategory = {
            id: `temp-${Date.now()}`,
            name: newCat
        }
        setCategories(prev => [...prev, tempCategory])
    }
    setGenerateCategory(newCat)
    setIsAddingCategory(false)
    setNewCategoryName('')
    setFormErrors(prev => ({ ...prev, newCategory: undefined, category: undefined }))
  }

  const handleDeleteCategory = async () => {
    if (!generateCategory) return
    if (!window.confirm(`确定删除分类 "${generateCategory}" 吗？`)) return

    // Check if it's a temp category
    const catObj = categories.find(c => c.name === generateCategory)
    if (catObj && catObj.id.startsWith('temp-')) {
        setCategories(prev => prev.filter(c => c.name !== generateCategory))
        setGenerateCategory('')
        return
    }

    try {
      await deleteAssetCategory(generateCategory)
      setCategories(prev => prev.filter(c => c.name !== generateCategory))
      setGenerateCategory('')
    } catch (e: any) {
      alert(e?.response?.data?.detail || '删除失败')
    }
  }

  const handleGenerate = async () => {
    if (!validateForm()) return
    
    setGenerating(true)
    try {
      let finalCategory = generateCategory
      if (isAddingCategory) {
          finalCategory = newCategoryName.trim()
      }

      console.log('=== Generating asset with tags ===', generateTags)
      
      const assets = await generateAsset(
        generatePrompt.trim(), 
        finalCategory, 
        selectedAssetType, 
        generateArtStyle,
        selectedAssetType === 'character' ? characterDetails : undefined,
        generateTags
      )
      setAssets(prev => [...assets, ...prev])
      
      // Reset form
      setGeneratePrompt('')
      setGenerateCategory('')
      setGenerateArtStyle('Q版国风')
      setGenerateTags([])
      setNewTagInput('')
      setCharacterDetails({
        gender: '',
        age: '',
        appearance: '',
        hairstyle: '',
        clothing: '',
        temperament: '',
        expression: '无表情',
        body_type: ''
      })
      setNewCategoryName('')
      setIsAddingCategory(false)
      setFormErrors({})
      setIsGenerateModalOpen(false)
      loadCategories()
    } catch (e: any) {
      alert(e?.response?.data?.detail || '生成失败')
    } finally {
      setGenerating(false)
    }
  }

  const handleImport = async () => {
    if (!importFile) {
      alert('请选择要导入的图像文件')
      return
    }
    if (!importPrompt.trim()) {
      alert('请输入素材描述')
      return
    }
    
    console.log('=== handleImport called ===')
    console.log('importTags before import:', importTags)
    console.log('importTags length:', importTags.length)
    
    setImporting(true)
    try {
      // 构建提示词，包含视图类型信息
      let finalPrompt = importPrompt.trim()
      if (selectedAssetType === 'character') {
        const viewTypeMap = {
          'front_full': '正面全身',
          'side_full': '侧面全身',
          'head': '头部特写',
          'back_full': '背面全身'
        }
        finalPrompt = `${viewTypeMap[importViewType]}，${finalPrompt}`
      }
      
      console.log('Calling importAsset with tags:', importTags)
      
      const asset = await importAsset(
        importFile,
        finalPrompt,
        importCategory || undefined,
        selectedAssetType,
        importTags
      )
      setAssets(prev => [asset, ...prev])
      
      // Reset form
      setImportFile(null)
      setImportPrompt('')
      setImportCategory('')
      setImportTags([])
      setImportNewTagInput('')
      setImportViewType('front_full')
      setFormErrors({})
      setIsImportModalOpen(false)
      loadCategories()
    } catch (e: any) {
      const errorDetail = e?.response?.data?.detail
      let errorMessage = '导入失败'
      if (errorDetail) {
        if (typeof errorDetail === 'string') {
          errorMessage = errorDetail
        } else if (typeof errorDetail === 'object') {
          errorMessage = JSON.stringify(errorDetail)
        }
      }
      alert(errorMessage)
    } finally {
      setImporting(false)
    }
  }

  const handleAddImportTag = () => {
    const tag = importNewTagInput.trim()
    console.log('=== handleAddImportTag called ===')
    console.log('Tag to add:', tag)
    console.log('Current importTags:', importTags)
    if (!tag) return
    if (importTags.includes(tag)) {
      alert('标签已存在')
      return
    }
    if (importTags.length >= 5) {
      alert('最多添加5个标签')
      return
    }
    const newTags = [...importTags, tag]
    console.log('New importTags:', newTags)
    setImportTags(newTags)
    setImportNewTagInput('')
  }

  const handleRemoveImportTag = (tag: string) => {
    setImportTags(importTags.filter(t => t !== tag))
  }

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    if (!window.confirm('确定删除该素材吗？')) return
    try {
      await deleteAsset(id)
      setAssets(prev => prev.filter(a => a.id !== id))
      if (selectedAssetIds.has(id)) {
        const newSet = new Set(selectedAssetIds)
        newSet.delete(id)
        setSelectedAssetIds(newSet)
      }
    } catch (e) {
      alert('删除失败')
    }
  }

  const handleOpenCategoryModal = (e: React.MouseEvent, asset: Asset) => {
    e.stopPropagation()
    setCategoryAsset(asset)
    setNewCategoryValue(asset.category || '')
    setIsAddingNewCategory(false)
    setCustomCategoryName('')
    setCategoryModalOpen(true)
  }

  const handleUpdateCategory = async () => {
    if (!categoryAsset) return
    
    let finalCategory = newCategoryValue
    if (newCategoryValue === 'new') {
        if (!customCategoryName.trim()) {
            alert('请输入新分类名称')
            return
        }
        finalCategory = customCategoryName.trim()
    }

    try {
      const updated = await updateAsset(categoryAsset.id, finalCategory)
      setAssets(prev => prev.map(a => a.id === updated.id ? { ...updated, tags: a.tags } : a))
      
      // Refresh categories
      loadCategories()
      
      setCategoryModalOpen(false)
      setCategoryAsset(null)
    } catch (e) {
      alert('更新分类失败')
    }
  }

  const handleOpenTagModal = (e: React.MouseEvent, asset: Asset) => {
    e.stopPropagation()
    setTagAsset(asset)
    setTags(asset.tags || [])
    setTagModalOpen(true)
  }

  const handleAddTag = async () => {
    if (!newTagText.trim() || !tagAsset) return
    try {
      const t = await addTag(tagAsset.id, newTagText.trim())
      const newTags = [...tags, t]
      setTags(newTags)
      setAssets(prev => prev.map(a => a.id === tagAsset.id ? { ...a, tags: newTags } : a))
      setNewTagText('')
    } catch (e) {
      setTagError('添加标签失败')
    }
  }

  const handleRemoveTag = async (tagId: string) => {
    if (!tagAsset) return
    try {
      await removeTag(tagAsset.id, tagId)
      const newTags = tags.filter(t => t.id !== tagId)
      setTags(newTags)
      setAssets(prev => prev.map(a => a.id === tagAsset.id ? { ...a, tags: newTags } : a))
    } catch (e) {
      setTagError('删除标签失败')
    }
  }

  const handleEdit = (e: React.MouseEvent, asset: Asset) => {
    e.stopPropagation()
    setEditAsset(asset)
    setEditPrompt(asset.prompt)
    
    // For character assets, try to parse character details from the prompt
    if (asset.asset_type === 'character') {
      const details = parseCharacterDetailsFromPrompt(asset.prompt)
      setEditCharacterDetails(details)
    } else {
      setEditCharacterDetails(null)
    }
  }
  
  // Helper function to parse character details from prompt
  const parseCharacterDetailsFromPrompt = (prompt: string): CharacterDetails => {
    // Default values
    const defaultDetails: CharacterDetails = {
      gender: '',
      age: '',
      appearance: '',
      hairstyle: '',
      clothing: '',
      temperament: '',
      expression: '无表情',
      body_type: ''
    }
    
    // Try to extract information from the prompt
    // The prompt format is: "character_description (view_name)"
    const match = prompt.match(/^(.*?)\s*\(([^)]+)\)$/)
    if (match) {
      const description = match[1]
      // Try to extract fields from description
      // This is a simple parser - you might want to enhance it
      const parts = description.split('，')
      if (parts.length >= 1) defaultDetails.gender = parts[0] || ''
      if (parts.length >= 2) defaultDetails.age = parts[1] || ''
      if (parts.length >= 3) defaultDetails.appearance = parts[2] || ''
      if (parts.length >= 4) defaultDetails.hairstyle = parts[3] || ''
      if (parts.length >= 5) defaultDetails.clothing = parts[4] || ''
      if (parts.length >= 6) defaultDetails.temperament = parts[5] || ''
      if (parts.length >= 7) defaultDetails.expression = parts[6] || '无表情'
      if (parts.length >= 8) defaultDetails.body_type = parts[7] || ''
    }
    
    return defaultDetails
  }
  
  // Helper function to extract view name from prompt
  const extractViewNameFromPrompt = (prompt: string): string => {
    const match = prompt.match(/\(([^)]+)\)$/)
    if (match) {
      return match[1]
    }
    return '正面全身'
  }

  const handleApplyEdit = async () => {
    if (!editAsset) return
    setEditing(true)
    try {
      // For character assets, build new prompt from character details
      let finalPrompt = editPrompt.trim()
      if (editAsset.asset_type === 'character' && editCharacterDetails) {
        const details = editCharacterDetails
        const parts = [
          details.gender,
          details.age,
          details.appearance,
          details.hairstyle,
          details.clothing,
          details.temperament,
          details.expression,
          details.body_type
        ].filter(Boolean)
        finalPrompt = parts.join('，')
        
        // Append view name if present in original prompt
        const viewMatch = editAsset.prompt.match(/\(([^)]+)\)$/)
        if (viewMatch) {
          finalPrompt += ` (${viewMatch[1]})`
        }
      }
      
      const updated = await regenerateAsset(editAsset.id, finalPrompt)
      setAssets(prev => prev.map(a => a.id === updated.id ? updated : a))
      setEditAsset(null)
      setEditCharacterDetails(null)
    } catch (e) {
      alert('重绘失败')
    } finally {
      setEditing(false)
    }
  }

  const handleRegenerate = async (e: React.MouseEvent, asset: Asset) => {
    e.stopPropagation()
    if (!window.confirm('确定要重新生成吗？')) return
    setEditing(true)
    try {
      const updated = await regenerateAsset(asset.id)
      setAssets(prev => prev.map(a => a.id === updated.id ? updated : a))
    } catch (e) {
      alert('重绘失败')
    } finally {
      setEditing(false)
    }
  }

  return (
    // Applied background from reference to root container
    <div className="min-h-screen pb-20 relative" style={{
        backgroundColor: '#020617',
        backgroundImage: `
            radial-gradient(circle at 20% 30%, rgba(59, 130, 246, 0.08) 0%, transparent 50%),
            radial-gradient(circle at 80% 70%, rgba(139, 92, 246, 0.05) 0%, transparent 50%)
        `
    }}>
      <style>{`
        .line-clamp-2 {
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }

        /* Glassmorphism & Utility Styles from docs/assetsPage */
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
        
        .input-glass:hover {
            border-color: rgba(255, 255, 255, 0.15);
            background: rgba(15, 23, 42, 0.8);
        }
        
        .input-glass:focus {
            outline: none;
            border-color: rgba(59, 130, 246, 0.5);
            box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
        }
        
        .select-wrapper {
            position: relative;
        }
        
        .select-wrapper::after {
            content: '';
            position: absolute;
            right: 12px;
            top: 50%;
            transform: translateY(-50%);
            width: 0;
            height: 0;
            border-left: 4px solid transparent;
            border-right: 4px solid transparent;
            border-top: 5px solid rgba(148, 163, 184, 0.8);
            pointer-events: none;
        }
        
        .btn-gradient {
            background: linear-gradient(135deg, #3B82F6 0%, #8B5CF6 100%);
            transition: all 0.3s ease;
        }
        
        .btn-gradient:hover {
            transform: translateY(-1px);
            box-shadow: 0 8px 30px -8px rgba(59, 130, 246, 0.5);
        }
        
        .btn-fab {
            width: 56px;
            height: 56px;
            border-radius: 50%;
            background: linear-gradient(135deg, #3B82F6 0%, #8B5CF6 100%);
            box-shadow: 0 8px 32px rgba(59, 130, 246, 0.4);
            transition: all 0.3s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            position: fixed;
            bottom: 40px;
            right: 40px;
            z-index: 50;
        }
        
        .btn-fab:hover {
            transform: scale(1.1) rotate(90deg);
            box-shadow: 0 12px 40px rgba(59, 130, 246, 0.6);
        }
        
        .btn-fab-import {
            width: 56px;
            height: 56px;
            border-radius: 50%;
            background: linear-gradient(135deg, #10B981 0%, #8B5CF6 100%);
            box-shadow: 0 8px 32px rgba(16, 185, 129, 0.4);
            transition: all 0.3s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            position: fixed;
            bottom: 40px;
            right: 110px;
            z-index: 50;
        }
        
        .btn-fab-import:hover {
            transform: scale(1.1) rotate(-90deg);
            box-shadow: 0 12px 40px rgba(16, 185, 129, 0.6);
        }

        /* Modal Styles */
        .modal-overlay {
            background: rgba(0, 0, 0, 0.8);
            backdrop-filter: blur(8px);
            transition: all 0.3s ease;
            position: fixed;
            inset: 0;
            z-index: 60;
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
        
        .tag {
            background: rgba(59, 130, 246, 0.15);
            border: 1px solid rgba(59, 130, 246, 0.2);
            color: #60a5fa;
            font-size: 11px;
            padding: 4px 10px;
            border-radius: 9999px;
            cursor: pointer;
            transition: all 0.2s;
            white-space: nowrap;
        }
        
        .tag:hover {
            background: rgba(59, 130, 246, 0.25);
            border-color: rgba(59, 130, 246, 0.4);
        }
        
        .tag.active {
            background: rgba(59, 130, 246, 0.4);
            border-color: rgba(59, 130, 246, 0.6);
            color: #fff;
            box-shadow: 0 0 12px rgba(59, 130, 246, 0.3);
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
        
        .btn-icon.warning:hover {
            background: rgba(245, 158, 11, 0.3);
            border-color: rgba(245, 158, 11, 0.5);
            color: #fbbf24;
        }
        
        .btn-icon.danger:hover {
            background: rgba(239, 68, 68, 0.3);
            border-color: rgba(239, 68, 68, 0.5);
            color: #fca5a5;
        }
        
        .image-container {
            position: relative;
            overflow: hidden;
            background: linear-gradient(135deg, rgba(30, 41, 59, 0.8), rgba(15, 23, 42, 0.9));
        }
        
        .custom-scrollbar::-webkit-scrollbar {
            width: 6px;
            height: 6px;
        }
        
        .custom-scrollbar::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.02);
            border-radius: 4px;
        }
        
        .custom-scrollbar::-webkit-scrollbar-thumb {
            background: rgba(255, 255, 255, 0.1);
            border-radius: 4px;
        }
        
        .selected {
            border-color: rgba(59, 130, 246, 0.6);
            box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2);
        }
        
        .selected-badge {
            position: absolute;
            top: 6px;
            right: 6px;
            width: 18px;
            height: 18px;
            background: linear-gradient(135deg, #3B82F6, #8B5CF6);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 10px;
            z-index: 10;
            box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
        }
      `}</style>

      {/* 面包屑导航 */}
      <div className="max-w-[1480px] mx-auto px-4 pt-6 pb-4">
        <BreadcrumbNav 
          items={[
            { label: '素材库', value: 'all', active: false },
            { label: selectedAssetType === 'character' ? '人物' : selectedAssetType === 'scene' ? '场景' : '道具', value: selectedAssetType, active: true }
          ]}
          onItemClick={(item) => {
            if (item.value !== 'all') {
              setSelectedAssetType(item.value)
            }
          }}
        />
      </div>

      {/* 搜索栏区域 - Sticky under Global Nav (Layout Nav is h-20, so sticky top-20) */}
      <div className="glass-panel border-b border-slate-800/50 sticky top-20 z-40">
        <div className="max-w-[1480px] mx-auto px-4 py-4">
          <div className="flex items-end space-x-3">
            {/* 描述搜索 */}
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-medium text-slate-500 ml-1">描述搜索</label>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                  </svg>
                </div>
                <input 
                  type="text" 
                  className="input-glass w-full rounded-lg pl-10 pr-4 py-2.5 text-sm placeholder-slate-600" 
                  placeholder="输入关键词搜索素材描述..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* 分类下拉 */}
            <div className="w-48 space-y-1.5">
              <label className="text-xs font-medium text-slate-500 ml-1">分类筛选</label>
              <div className="select-wrapper">
                <select 
                  className="input-glass w-full rounded-lg px-3 py-2.5 text-sm appearance-none cursor-pointer bg-transparent"
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value)
                    setSelectedTag(null)
                  }}
                >
                  <option value="" className="bg-slate-900">全部分类</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.name} className="bg-slate-900">{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* 素材类型切换 */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 ml-1">素材类型</label>
              <div className="flex space-x-2">
                <button
                  onClick={() => setSelectedAssetType('character')}
                  className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    selectedAssetType === 'character'
                      ? 'bg-gradient-to-r from-blue-500 to-purple-500 text-white shadow-lg shadow-blue-500/20'
                      : 'bg-slate-800/50 text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 border border-slate-700/50'
                  }`}
                >
                  人物
                </button>
                <button
                  onClick={() => setSelectedAssetType('scene')}
                  className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    selectedAssetType === 'scene'
                      ? 'bg-gradient-to-r from-blue-500 to-purple-500 text-white shadow-lg shadow-blue-500/20'
                      : 'bg-slate-800/50 text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 border border-slate-700/50'
                  }`}
                >
                  场景
                </button>
                <button
                  onClick={() => setSelectedAssetType('prop')}
                  className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    selectedAssetType === 'prop'
                      ? 'bg-gradient-to-r from-blue-500 to-purple-500 text-white shadow-lg shadow-blue-500/20'
                      : 'bg-slate-800/50 text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 border border-slate-700/50'
                  }`}
                >
                  道具
                </button>
              </div>
            </div>

{/* 搜索按钮已移除 */}

            {/* 重置按钮 */}
            <button 
              className="px-4 py-2.5 rounded-lg border border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500 text-sm transition-colors h-[42px]"
              onClick={() => {
                setSearchQuery('')
                setSelectedCategory('')
                setSelectedTag(null)
                setSelectedAssetType('character')
              }}
            >
              重置
            </button>
          </div>

          {/* 标签快速筛选 */}
          <div className="flex items-center space-x-2 mt-4 overflow-x-auto custom-scrollbar pb-1">
            <span className="text-xs text-slate-500 whitespace-nowrap">标签:</span>
            <button 
              className={`tag ${selectedTag === null ? 'active' : ''}`}
              onClick={() => setSelectedTag(null)}
            >
              全部
            </button>
            {Array.from(availableTags).map(tag => (
              <button 
                key={tag} 
                className={`tag ${selectedTag === tag ? 'active' : ''}`}
                onClick={() => setSelectedTag(tag === selectedTag ? null : tag)}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 素材网格 */}
      <div className="max-w-[1480px] mx-auto px-4 py-5">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
          </div>
        ) : filteredAssets.length === 0 ? (
          <div className="text-center py-20 text-slate-500">
            {searchQuery || selectedCategory || selectedTag ? '没有找到匹配的素材' : '暂无素材，请点击右下角按钮生成'}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 gap-6">
            {filteredAssets.map((asset, index) => (
              <div 
                key={asset.id} 
                className={`glass-card rounded-lg overflow-hidden cursor-pointer group ${selectedAssetIds.has(asset.id) ? 'selected' : ''}`}
                onClick={(e) => toggleSelect(e, asset.id)}
              >
                <div className="image-container aspect-square relative">
                  {asset.image_url ? (
                    <img src={asset.image_url} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" alt={asset.prompt} />
                  ) : (
                     <div className="w-full h-full flex items-center justify-center bg-slate-800 text-xs text-slate-500 p-2 text-center">
                        暂无图片
                     </div>
                  )}

                  {/* Category Badge */}
                  {asset.category && (
                    <div className="absolute top-2 left-2 bg-slate-900/80 backdrop-blur-sm text-slate-200 text-xs px-2 py-1 rounded border border-white/10 shadow-sm z-10 font-medium tracking-wide">
                        {asset.category}
                    </div>
                  )}
                  
                  {/* View Type Badge for Character Assets */}
                  {asset.asset_type === 'character' && (
                    <div className="absolute top-2 right-2 bg-blue-500/80 backdrop-blur-sm text-white text-xs px-2 py-1 rounded border border-white/20 shadow-sm z-10 font-medium">
                        {extractViewNameFromPrompt(asset.prompt)}
                    </div>
                  )}
                  
                  {/* Selected Badge */}
                  {selectedAssetIds.has(asset.id) && (
                    <div className="selected-badge">
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"></path>
                        </svg>
                    </div>
                  )}

                  {/* Hover Action Bar */}
                  <div className="action-bar">
                    <button className="btn-icon" onClick={(e) => handleOpenCategoryModal(e, asset)} title="分类">
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"></path></svg>
                        <span>分类</span>
                    </button>
                    <button className="btn-icon" onClick={(e) => handleOpenTagModal(e, asset)} title="标签">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14"></path></svg>
                      <span>标签</span>
                    </button>
                    <button className="btn-icon warning" onClick={(e) => handleEdit(e, asset)} title="改述">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                      <span>改述</span>
                    </button>
                    <button className="btn-icon" onClick={(e) => handleRegenerate(e, asset)} title="重绘">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
                      <span>重绘</span>
                    </button>
                    <button className="btn-icon danger" onClick={(e) => handleDelete(e, asset.id)} title="删除">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                      <span>删除</span>
                    </button>
                  </div>
                </div>
                
                <div className="p-4">
                  <h3 className="text-sm font-medium text-slate-200 line-clamp-2 mb-2" title={asset.prompt}>{asset.prompt}</h3>
                  <div className="flex items-center justify-between mt-1">
                    <div className="flex flex-wrap gap-1 h-6 overflow-hidden flex-1">
                      {asset.tags && asset.tags.length > 0 ? (
                        asset.tags.map((t, idx) => (
                          <span key={t.id} className={`text-xs px-2 py-0.5 rounded border ${tagColorClass(idx)}`}>
                            {t.text}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-600">无标签</span>
                      )}
                    </div>
                    {/* Download Button */}
                    <button 
                        className="text-slate-500 hover:text-blue-400 transition-colors ml-2 p-1 hover:bg-slate-700/50 rounded" 
                        onClick={(e) => handleDownload(e, asset)}
                        title="下载图片"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                        </svg>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Floating Action Button (New Generation) */}
      <div className="btn-fab" onClick={() => setIsGenerateModalOpen(true)} title="添加素材">
        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path>
        </svg>
      </div>

      {/* Floating Import Button */}
      <div className="btn-fab-import" onClick={() => setIsImportModalOpen(true)} title="导入素材">
        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
        </svg>
      </div>

      {/* Generation Modal */}
      {isGenerateModalOpen && (
        <div className="modal-overlay" onClick={() => !generating && setIsGenerateModalOpen(false)}>
          <div className="modal-content w-full max-w-lg rounded-2xl p-6" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-4">
              生成新{selectedAssetType === 'character' ? '人物' : selectedAssetType === 'scene' ? '场景' : '道具'}素材
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-1">
                  素材描述
                  <span className="float-right text-xs text-slate-500">{generatePrompt.length}/30</span>
                </label>
                <input 
                  type="text"
                  className={`input-glass w-full rounded-lg p-3 text-sm ${formErrors.prompt ? 'border-red-500/50' : ''}`}
                  placeholder={
                    selectedAssetType === 'character' 
                      ? "请输入人物的整体描述（例：一位温柔的女性角色）"
                      : selectedAssetType === 'scene'
                      ? "请描述场景特征（例：现代城市街道）"
                      : "请描述道具特征（例：复古相机）"
                  }
                  value={generatePrompt}
                  onChange={e => {
                    setGeneratePrompt(e.target.value)
                    if (formErrors.prompt) setFormErrors(prev => ({ ...prev, prompt: undefined }))
                  }}
                  maxLength={30}
                />
                {formErrors.prompt && <p className="text-red-400 text-xs mt-1">{formErrors.prompt}</p>}
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-1">
                  分类 <span className="text-red-500">*</span>
                </label>
                
                {isAddingCategory ? (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input 
                        type="text"
                        className={`input-glass flex-1 rounded-lg p-3 text-sm ${formErrors.newCategory ? 'border-red-500/50' : ''}`}
                        placeholder="输入新分类名称..."
                        value={newCategoryName}
                        onChange={e => {
                          setNewCategoryName(e.target.value)
                          if (formErrors.newCategory) setFormErrors(prev => ({ ...prev, newCategory: undefined }))
                        }}
                        maxLength={15}
                        autoFocus
                      />
                      <button 
                        className="btn-gradient px-4 rounded-lg text-white text-sm whitespace-nowrap"
                        onClick={handleAddNewCategory}
                      >
                        确认
                      </button>
                      <button 
                        className="px-4 rounded-lg border border-slate-700 text-slate-400 hover:text-slate-200 text-sm whitespace-nowrap"
                        onClick={() => {
                          setIsAddingCategory(false)
                          setNewCategoryName('')
                          setFormErrors(prev => ({ ...prev, newCategory: undefined }))
                        }}
                      >
                        取消
                      </button>
                    </div>
                    {formErrors.newCategory && <p className="text-red-400 text-xs">{formErrors.newCategory}</p>}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="flex gap-2">
                      <div className="select-wrapper flex-1">
                        <select 
                          className={`input-glass w-full rounded-lg px-3 py-3 text-sm appearance-none cursor-pointer bg-transparent ${formErrors.category ? 'border-red-500/50' : ''}`}
                          value={generateCategory}
                          onChange={e => {
                            setGenerateCategory(e.target.value)
                            if (formErrors.category) setFormErrors(prev => ({ ...prev, category: undefined }))
                          }}
                        >
                          <option value="" className="bg-slate-900 text-slate-400">请选择分类...</option>
                          {categories.map(c => (
                            <option key={c.id} value={c.name} className="bg-slate-900">{c.name}</option>
                          ))}
                        </select>
                      </div>
                      {generateCategory && (
                        <button 
                            className="px-3 py-2 rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 hover:border-red-500/40 transition-all flex items-center justify-center"
                            onClick={handleDeleteCategory}
                            title="删除当前分类"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                            </svg>
                        </button>
                      )}
                      <button 
                        className="px-3 py-2 rounded-lg border border-slate-700 text-slate-400 hover:text-blue-400 hover:border-blue-500/50 hover:bg-blue-500/10 transition-all flex items-center gap-1"
                        onClick={() => {
                            setIsAddingCategory(true)
                            setNewCategoryName('')
                        }}
                        title="新增分类"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path>
                        </svg>
                        <span className="text-sm whitespace-nowrap">新增</span>
                      </button>
                    </div>
                    {formErrors.category && <p className="text-red-400 text-xs">{formErrors.category}</p>}
                  </div>
                )}
              </div>

              {/* 艺术风格选择 */}
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-2">
                  艺术风格
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'Q版国风', label: 'Q版国风' },
                    { value: '3D皮克斯', label: '3D皮克斯' },
                    { value: '仙侠国风', label: '仙侠国风' },
                    { value: '唯美二次元', label: '唯美二次元' },
                    { value: '都市言情风', label: '都市言情风' },
                    { value: '赛博朋克', label: '赛博朋克' }
                  ].map((style) => (
                    <label
                      key={style.value}
                      className={`flex items-center space-x-2 p-2 rounded-lg cursor-pointer transition-all ${
                        generateArtStyle === style.value
                          ? 'bg-gradient-to-r from-blue-500/20 to-purple-500/20 border border-blue-500/50'
                          : 'bg-slate-800/50 border border-slate-700/50 hover:border-slate-600'
                      }`}
                    >
                      <input
                        type="radio"
                        name="artStyle"
                        value={style.value}
                        checked={generateArtStyle === style.value}
                        onChange={() => setGenerateArtStyle(style.value)}
                        className="w-4 h-4 text-blue-500 bg-slate-800 border-slate-700 focus:ring-blue-500/50"
                      />
                      <span className={`text-sm ${generateArtStyle === style.value ? 'text-white' : 'text-slate-300'}`}>
                        {style.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* 标签输入 */}
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-2">
                  标签
                </label>
                <div className="space-y-2">
                  {/* 已选标签展示 */}
                  {generateTags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {generateTags.map((tag, index) => (
                        <span 
                          key={index} 
                          className="bg-blue-500/20 text-blue-300 px-2 py-1 rounded text-xs flex items-center"
                        >
                          {tag}
                          <button 
                            onClick={() => setGenerateTags(prev => prev.filter((_, i) => i !== index))}
                            className="ml-1 hover:text-white"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  {/* 标签输入框 */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="input-glass flex-1 rounded-lg px-3 py-2 text-sm"
                      placeholder="输入标签后按回车添加..."
                      value={newTagInput}
                      onChange={e => setNewTagInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && newTagInput.trim()) {
                          e.preventDefault()
                          if (!generateTags.includes(newTagInput.trim())) {
                            setGenerateTags(prev => [...prev, newTagInput.trim()])
                          }
                          setNewTagInput('')
                        }
                      }}
                    />
                    <button
                      className="btn-gradient px-4 py-2 rounded-lg text-white text-sm"
                      onClick={() => {
                        if (newTagInput.trim() && !generateTags.includes(newTagInput.trim())) {
                          setGenerateTags(prev => [...prev, newTagInput.trim()])
                          setNewTagInput('')
                        }
                      }}
                    >
                      添加
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    {selectedAssetType === 'character' 
                      ? '人物素材的四张图像将使用相同的标签' 
                      : '为素材添加标签以便分类管理'}
                  </p>
                </div>
              </div>

              {/* 人物详细信息输入（仅人物类型显示） */}
              {selectedAssetType === 'character' && (
                <div className="space-y-3">
                  <label className="block text-sm font-medium text-slate-400">
                    人物详细信息 <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">性别</label>
                      <select
                        className={`input-glass w-full rounded-lg p-2 text-sm ${formErrors.gender ? 'border-red-500/50' : ''}`}
                        value={characterDetails.gender}
                        onChange={e => setCharacterDetails(prev => ({ ...prev, gender: e.target.value }))}
                      >
                        <option value="" className="bg-slate-900">请选择性别</option>
                        <option value="男" className="bg-slate-900">男</option>
                        <option value="女" className="bg-slate-900">女</option>
                      </select>
                      {formErrors.gender && <p className="text-red-400 text-xs mt-1">{formErrors.gender}</p>}
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">年龄</label>
                      <input
                        type="text"
                        className={`input-glass w-full rounded-lg p-2 text-sm ${formErrors.age ? 'border-red-500/50' : ''}`}
                        placeholder="例：18岁"
                        value={characterDetails.age}
                        onChange={e => setCharacterDetails(prev => ({ ...prev, age: e.target.value }))}
                      />
                      {formErrors.age && <p className="text-red-400 text-xs mt-1">{formErrors.age}</p>}
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">外貌特征</label>
                      <input
                        type="text"
                        className={`input-glass w-full rounded-lg p-2 text-sm ${formErrors.appearance ? 'border-red-500/50' : ''}`}
                        placeholder="例：杏眼，皮肤白皙"
                        value={characterDetails.appearance}
                        onChange={e => setCharacterDetails(prev => ({ ...prev, appearance: e.target.value }))}
                      />
                      {formErrors.appearance && <p className="text-red-400 text-xs mt-1">{formErrors.appearance}</p>}
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">发型</label>
                      <input
                        type="text"
                        className={`input-glass w-full rounded-lg p-2 text-sm ${formErrors.hairstyle ? 'border-red-500/50' : ''}`}
                        placeholder="例：黑长直"
                        value={characterDetails.hairstyle}
                        onChange={e => setCharacterDetails(prev => ({ ...prev, hairstyle: e.target.value }))}
                      />
                      {formErrors.hairstyle && <p className="text-red-400 text-xs mt-1">{formErrors.hairstyle}</p>}
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">服装</label>
                      <input
                        type="text"
                        className={`input-glass w-full rounded-lg p-2 text-sm ${formErrors.clothing ? 'border-red-500/50' : ''}`}
                        placeholder="例：白色连衣裙"
                        value={characterDetails.clothing}
                        onChange={e => setCharacterDetails(prev => ({ ...prev, clothing: e.target.value }))}
                      />
                      {formErrors.clothing && <p className="text-red-400 text-xs mt-1">{formErrors.clothing}</p>}
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">气质</label>
                      <input
                        type="text"
                        className={`input-glass w-full rounded-lg p-2 text-sm ${formErrors.temperament ? 'border-red-500/50' : ''}`}
                        placeholder="例：温柔"
                        value={characterDetails.temperament}
                        onChange={e => setCharacterDetails(prev => ({ ...prev, temperament: e.target.value }))}
                      />
                      {formErrors.temperament && <p className="text-red-400 text-xs mt-1">{formErrors.temperament}</p>}
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">表情</label>
                      <input
                        type="text"
                        className={`input-glass w-full rounded-lg p-2 text-sm ${formErrors.expression ? 'border-red-500/50' : ''}`}
                        placeholder="例：微笑"
                        value={characterDetails.expression}
                        onChange={e => setCharacterDetails(prev => ({ ...prev, expression: e.target.value }))}
                      />
                      {formErrors.expression && <p className="text-red-400 text-xs mt-1">{formErrors.expression}</p>}
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">体型</label>
                      <input
                        type="text"
                        className={`input-glass w-full rounded-lg p-2 text-sm ${formErrors.body_type ? 'border-red-500/50' : ''}`}
                        placeholder="例：瘦削"
                        value={characterDetails.body_type}
                        onChange={e => setCharacterDetails(prev => ({ ...prev, body_type: e.target.value }))}
                      />
                      {formErrors.body_type && <p className="text-red-400 text-xs mt-1">{formErrors.body_type}</p>}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-2">
                    人物素材将自动生成四视图：正面全身、头部特写、背面全身、侧面全身
                  </p>
                </div>
              )}

              <div className="flex justify-end space-x-3 mt-6">
                <button 
                  className="px-4 py-2 rounded-lg text-slate-400 hover:bg-white/5 transition-colors"
                  onClick={() => setIsGenerateModalOpen(false)}
                  disabled={generating}
                >
                  取消
                </button>
                <button 
                  className="btn-gradient px-6 py-2 rounded-lg text-white font-medium disabled:opacity-50"
                  onClick={handleGenerate}
                  disabled={generating}
                >
                  {generating ? '生成中...' : '开始生成'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Category Management Modal */}
      {categoryModalOpen && categoryAsset && (
        <div className="modal-overlay" onClick={() => setCategoryModalOpen(false)}>
          <div className="modal-content w-full max-w-md rounded-2xl p-6" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-white">修改分类</h3>
              <button 
                className="text-slate-400 hover:text-white"
                onClick={() => setCategoryModalOpen(false)}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-1">
                  选择分类
                </label>
                <select 
                  className="input-glass w-full rounded-lg p-3 text-sm appearance-none bg-slate-800"
                  value={newCategoryValue}
                  onChange={e => setNewCategoryValue(e.target.value)}
                >
                  <option value="">未分类</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                  <option value="new">+ 新建分类...</option>
                </select>
              </div>
              
              {newCategoryValue === 'new' && (
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">
                    新分类名称
                  </label>
                  <input 
                    type="text"
                    className="input-glass w-full rounded-lg p-3 text-sm"
                    placeholder="输入新分类名称..."
                    value={customCategoryName}
                    onChange={e => setCustomCategoryName(e.target.value)}
                    autoFocus
                  />
                </div>
              )}
              
              <div className="flex justify-end space-x-3 mt-6">
                <button 
                  className="px-4 py-2 rounded-lg text-slate-400 hover:bg-white/5 transition-colors"
                  onClick={() => setCategoryModalOpen(false)}
                >
                  取消
                </button>
                <button 
                  className="btn-gradient px-6 py-2 rounded-lg text-white font-medium"
                  onClick={handleUpdateCategory}
                >
                  保存修改
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tag Management Modal */}
      {tagModalOpen && tagAsset && (
        <div className="modal-overlay" onClick={() => setTagModalOpen(false)}>
          <div className="modal-content w-full max-w-md rounded-2xl p-6" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-white">管理标签</h3>
              <button 
                onClick={() => setTagModalOpen(false)}
                className="text-slate-400 hover:text-white transition-colors p-1 hover:bg-white/10 rounded-full"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
              </button>
            </div>
            
            <div className="flex flex-wrap gap-2 mb-4">
              {tags.map(t => (
                <span key={t.id} className="bg-blue-500/20 text-blue-300 px-2 py-1 rounded text-xs flex items-center">
                  {t.text}
                  <button onClick={() => handleRemoveTag(t.id)} className="ml-1 hover:text-white">×</button>
                </span>
              ))}
            </div>

            <div className="flex gap-2">
              <input 
                type="text" 
                className="input-glass flex-1 rounded-lg px-3 py-2 text-sm"
                placeholder="输入新标签..."
                value={newTagText}
                onChange={e => setNewTagText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAddTag()}
              />
              <button 
                className="btn-gradient px-4 py-2 rounded-lg text-white text-sm"
                onClick={handleAddTag}
              >
                添加
              </button>
            </div>
            {tagError && <p className="text-red-400 text-xs mt-2">{tagError}</p>}
          </div>
        </div>
      )}

      {/* Edit/Regenerate Modal */}
      {editAsset && (
        <div className="modal-overlay" onClick={() => !editing && setEditAsset(null)}>
          <div className="modal-content w-full max-w-lg rounded-2xl p-6" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-4">调整描述并重绘</h3>
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
              {editAsset.asset_type === 'character' && editCharacterDetails ? (
                // Character asset: show detailed form
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">性别</label>
                      <select
                        className="input-glass w-full rounded-lg px-3 py-2 text-sm"
                        value={editCharacterDetails.gender}
                        onChange={e => setEditCharacterDetails({...editCharacterDetails, gender: e.target.value})}
                      >
                        <option value="">请选择</option>
                        <option value="男">男</option>
                        <option value="女">女</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">年龄</label>
                      <input
                        type="text"
                        className="input-glass w-full rounded-lg px-3 py-2 text-sm"
                        placeholder="如：18岁"
                        value={editCharacterDetails.age}
                        onChange={e => setEditCharacterDetails({...editCharacterDetails, age: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">外貌特征</label>
                      <input
                        type="text"
                        className="input-glass w-full rounded-lg px-3 py-2 text-sm"
                        placeholder="如：杏眼，皮肤白皙"
                        value={editCharacterDetails.appearance}
                        onChange={e => setEditCharacterDetails({...editCharacterDetails, appearance: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">发型</label>
                      <input
                        type="text"
                        className="input-glass w-full rounded-lg px-3 py-2 text-sm"
                        placeholder="如：黑长直"
                        value={editCharacterDetails.hairstyle}
                        onChange={e => setEditCharacterDetails({...editCharacterDetails, hairstyle: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">服装</label>
                      <input
                        type="text"
                        className="input-glass w-full rounded-lg px-3 py-2 text-sm"
                        placeholder="如：白色连衣裙"
                        value={editCharacterDetails.clothing}
                        onChange={e => setEditCharacterDetails({...editCharacterDetails, clothing: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">气质</label>
                      <input
                        type="text"
                        className="input-glass w-full rounded-lg px-3 py-2 text-sm"
                        placeholder="如：温柔"
                        value={editCharacterDetails.temperament}
                        onChange={e => setEditCharacterDetails({...editCharacterDetails, temperament: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">表情</label>
                      <input
                        type="text"
                        className="input-glass w-full rounded-lg px-3 py-2 text-sm"
                        placeholder="如：无表情"
                        value={editCharacterDetails.expression}
                        onChange={e => setEditCharacterDetails({...editCharacterDetails, expression: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">体型</label>
                      <input
                        type="text"
                        className="input-glass w-full rounded-lg px-3 py-2 text-sm"
                        placeholder="如：瘦削"
                        value={editCharacterDetails.body_type}
                        onChange={e => setEditCharacterDetails({...editCharacterDetails, body_type: e.target.value})}
                      />
                    </div>
                  </div>
                  <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3">
                    <p className="text-xs text-blue-300">
                      <span className="font-medium">当前视图：</span>
                      {editAsset.prompt.match(/\(([^)]+)\)$/)?.[1] || '正面全身'}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">重绘将保持当前视图类型不变</p>
                  </div>
                </>
              ) : (
                // Scene/Prop asset: show simple textarea
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">素材描述</label>
                  <textarea 
                    className="input-glass w-full rounded-lg p-3 h-32 text-sm"
                    placeholder="请按照【五官+发型+服饰+体型】格式描述（例：杏眼, 黑长直, 白衣, 瘦削），严禁包含动作、表情或环境！"
                    value={editPrompt}
                    onChange={e => setEditPrompt(e.target.value)}
                  />
                  <p className="text-xs text-slate-500 mt-1">提示：仅输入静态视觉特征，如"黄色雨衣, 短发"，不要输入"穿着黄色雨衣在雨中奔跑"</p>
                </div>
              )}
              <div className="flex justify-end space-x-3 mt-6">
                <button 
                  className="px-4 py-2 rounded-lg text-slate-400 hover:bg-white/5 transition-colors"
                  onClick={() => setEditAsset(null)}
                  disabled={editing}
                >
                  取消
                </button>
                <button 
                  className="btn-gradient px-6 py-2 rounded-lg text-white font-medium disabled:opacity-50"
                  onClick={handleApplyEdit}
                  disabled={editing || (editAsset?.asset_type === 'character' 
                    ? !editCharacterDetails?.gender 
                    : !editPrompt.trim())}
                >
                  {editing ? '重绘中...' : '确认重绘'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Global Loading Modal */}
      {(generating || editing || importing) && (
        <div className="modal-overlay" style={{ zIndex: 70 }}>
          <div className="modal-content p-8 rounded-2xl flex flex-col items-center">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent mb-4"></div>
            <h3 className="text-xl font-bold text-white">
              {editing ? '正在重绘...' : generating ? '素材生成中...' : '正在导入...'}
            </h3>
            <p className="text-slate-400 mt-2 text-sm">正在为您处理素材，请稍候</p>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {isImportModalOpen && (
        <div className="modal-overlay" onClick={() => !importing && setIsImportModalOpen(false)}>
          <div className="modal-content w-full max-w-lg rounded-2xl p-6" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-4">
              导入{selectedAssetType === 'character' ? '人物' : selectedAssetType === 'scene' ? '场景' : '道具'}素材
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-1">
                  选择图像 <span className="text-red-500">*</span>
                </label>
                <div 
                  className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-all ${
                    importFile 
                      ? 'border-blue-500/50 bg-blue-500/5' 
                      : 'border-slate-700/50 hover:border-slate-600 hover:bg-slate-800/30'
                  }`}
                  onClick={() => document.getElementById('import-file-input')?.click()}
                >
                  {importFile ? (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <img 
                          src={URL.createObjectURL(importFile)} 
                          alt="Preview" 
                          className="h-16 w-16 object-cover rounded"
                        />
                        <div className="text-left">
                          <p className="text-sm text-slate-200">{importFile.name}</p>
                          <p className="text-xs text-slate-500">{(importFile.size / 1024).toFixed(2)} KB</p>
                        </div>
                      </div>
                      <button 
                        className="text-red-400 hover:text-red-300"
                        onClick={(e) => {
                          e.stopPropagation()
                          setImportFile(null)
                        }}
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center space-y-2">
                      <svg className="w-12 h-12 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                      </svg>
                      <p className="text-sm text-slate-400">点击或拖拽图像文件到此处</p>
                      <p className="text-xs text-slate-500">支持 PNG、JPG、WEBP 格式</p>
                    </div>
                  )}
                  <input
                    id="import-file-input"
                    type="file"
                    className="hidden"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) {
                        setImportFile(file)
                      }
                    }}
                  />
                </div>
              </div>

              {/* 人物视图类型选择（仅人物类型显示） */}
              {selectedAssetType === 'character' && (
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">
                    视图类型 <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { value: 'front_full', label: '正面全身' },
                      { value: 'side_full', label: '侧面全身' },
                      { value: 'head', label: '头部特写' },
                      { value: 'back_full', label: '背面全身' }
                    ].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setImportViewType(option.value as typeof importViewType)}
                        className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                          importViewType === option.value
                            ? 'bg-gradient-to-r from-blue-500 to-purple-500 text-white shadow-lg shadow-blue-500/20'
                            : 'bg-slate-800/50 text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 border border-slate-700/50'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-400 mb-1">
                  素材描述 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="input-glass w-full rounded-lg p-3 text-sm"
                  placeholder={
                    selectedAssetType === 'character'
                      ? "请输入人物的整体描述（例：一位温柔的女性角色）"
                      : selectedAssetType === 'scene'
                      ? "请描述场景特征（例：现代城市街道）"
                      : "请描述道具特征（例：复古相机）"
                  }
                  value={importPrompt}
                  onChange={(e) => setImportPrompt(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-400 mb-1">
                  分类
                </label>
                <div className="select-wrapper">
                  <select
                    className="input-glass w-full rounded-lg px-3 py-2.5 text-sm appearance-none cursor-pointer bg-transparent"
                    value={importCategory}
                    onChange={(e) => setImportCategory(e.target.value)}
                  >
                    <option value="" className="bg-slate-900">不分类</option>
                    {categories.map(c => (
                      <option key={c.id} value={c.name} className="bg-slate-900">{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-400 mb-1">
                  标签
                </label>
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {importTags.map((tag, index) => (
                      <span
                        key={index}
                        className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20"
                      >
                        {tag}
                        <button
                          className="ml-2 hover:text-red-400"
                          onClick={() => handleRemoveImportTag(tag)}
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
                          </svg>
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="input-glass flex-1 rounded-lg px-3 py-2 text-sm"
                      placeholder="输入标签后按回车添加..."
                      value={importNewTagInput}
                      onChange={(e) => setImportNewTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && importNewTagInput.trim()) {
                          e.preventDefault()
                          handleAddImportTag()
                        }
                      }}
                    />
                    <button
                      className="btn-gradient px-4 py-2 rounded-lg text-white text-sm"
                      onClick={handleAddImportTag}
                    >
                      添加
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    {selectedAssetType === 'character'
                      ? '人物素材的四张图像将使用相同的标签'
                      : '为素材添加标签以便分类管理'}
                  </p>
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  className="px-4 py-2 rounded-lg text-slate-400 hover:bg-white/5 transition-colors"
                  onClick={() => setIsImportModalOpen(false)}
                  disabled={importing}
                >
                  取消
                </button>
                <button
                  className="btn-gradient px-6 py-2 rounded-lg text-white font-medium disabled:opacity-50"
                  onClick={handleImport}
                  disabled={importing}
                >
                  {importing ? '导入中...' : '确认导入'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AssetsPage
