import type {
  ChatResponse,
  ConnectionStatus,
  Conversation,
  DashboardData,
  DeliveryItem,
  DeliverySummary,
  DocumentItem,
  DocumentStats,
  LocalSettings,
} from '../types'

export class ApiError extends Error {
  status: number
  details?: unknown

  constructor(message: string, status: number, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: options?.body instanceof FormData
      ? options.headers
      : { 'Content-Type': 'application/json', ...options?.headers },
  })
  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    // Some download/error responses are not JSON.
  }
  if (!response.ok) {
    const detail = typeof payload === 'object' && payload && 'detail' in payload
      ? String((payload as { detail: unknown }).detail)
      : `Ombi limeshindwa (${response.status})`
    throw new ApiError(detail, response.status, payload)
  }
  return payload as T
}

export const api = {
  dashboard: () => request<DashboardData>('/api/dashboard'),

  documents: (search = '') =>
    request<{ items: DocumentItem[]; count: number; stats: DocumentStats }>(
      `/api/documents${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    ),

  uploadDocuments: (files: File[], classification: string, ministry: string) => {
    const form = new FormData()
    files.forEach((file) => form.append('files', file))
    form.append('classification', classification)
    form.append('ministry', ministry)
    return request<{ items: DocumentItem[]; errors: Array<{ filename: string; error: string }> }>(
      '/api/documents',
      { method: 'POST', body: form },
    )
  },

  deleteDocument: (id: string) =>
    request<{ deleted: boolean; document: DocumentItem }>(`/api/documents/${id}`, { method: 'DELETE' }),

  seedDemo: () =>
    request<{ seeded: number; documents: DocumentItem[] }>('/api/demo/seed', { method: 'POST' }),

  delivery: () =>
    request<{ summary: DeliverySummary; items: DeliveryItem[] }>('/api/delivery'),

  chat: (payload: {
    question: string
    conversation_id?: string
    mode?: 'general' | 'policy' | 'delivery' | 'briefing'
    document_ids?: string[]
  }) => request<ChatResponse>('/api/chat', { method: 'POST', body: JSON.stringify(payload) }),

  conversations: () => request<{ items: Conversation[] }>('/api/conversations'),

  conversation: (id: string) => request<{
    conversation: Conversation
    messages: Array<{
      id: string
      role: 'user' | 'assistant'
      content: string
      sources: ChatResponse['sources']
      trace: ChatResponse['trace']
      created_at: string
    }>
  }>(`/api/conversations/${id}`),

  settings: () => request<LocalSettings>('/api/settings'),

  saveSettings: (payload: { lm_studio_url: string; chat_model: string; embedding_model: string }) =>
    request<{ saved: boolean; connection: ConnectionStatus }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testConnection: (lm_studio_url: string) =>
    request<ConnectionStatus>('/api/settings/test', {
      method: 'POST',
      body: JSON.stringify({ lm_studio_url }),
    }),
}
