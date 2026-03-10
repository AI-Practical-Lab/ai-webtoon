import api from './api'

export interface Cover {
  id: string
  user_id: string
  title: string | null
  description: string
  resolution: string
  image_url: string | null
  created_at: string
  updated_at: string
}

export interface CoverGenerateRequest {
  description: string
  resolution: string
  title?: string
}

export const coverService = {
  getCovers: async (skip = 0, limit = 100, search?: string) => {
    const params: any = { skip, limit }
    if (search) params.search = search
    const response = await api.get<Cover[]>('/covers', { params })
    return response as unknown as Cover[]
  },

  optimizePrompt: async (description: string) => {
    const response = await api.post<{ optimized_description: string }>('/covers/optimize', { description })
    return response as unknown as { optimized_description: string }
  },

  generateCover: async (data: CoverGenerateRequest) => {
    const response = await api.post<Cover>('/covers/generate', data)
    return response as unknown as Cover
  },

  deleteCover: async (id: string) => {
    const response = await api.delete(`/covers/${id}`)
    return response
  }
}
