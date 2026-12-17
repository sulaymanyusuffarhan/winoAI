export interface DocumentItem {
  id: string
  name: string
  file_type: string
  size_bytes: number
  page_count: number
  chunk_count: number
  status: 'processing' | 'ready' | 'error' | string
  classification: string
  ministry: string
  is_sample: boolean | number
  error?: string | null
  uploaded_at: string
  indexed_at?: string | null
}

export interface DocumentStats {
  total: number
  chunks: number
  bytes: number
  ready: number
  errors: number
}

export interface Activity {
  id: string
  kind: string
  title: string
  detail: string
  created_at: string
}

export interface DeliveryItem {
  id: string
  document_id: string
  mda: string
  initiative: string
  indicator: string
  target: number
  actual: number
  unit: string
  status: 'on_track' | 'at_risk' | 'critical'
  due_date: string
  owner: string
  updated_at: string
  progress: number
  is_sample: boolean | number
}

export interface MdaPerformance {
  mda: string
  initiatives: number
  performance: number
  alerts: number
}

export interface DeliverySummary {
  total: number | null
  on_track: number | null
  at_risk: number | null
  critical: number | null
  average_progress: number | null
  by_mda: MdaPerformance[]
}

export interface DashboardData {
  documents: DocumentStats
  delivery: DeliverySummary
  recent_documents: DocumentItem[]
  recent_activity: Activity[]
  system: {
    ai_connected: boolean
    ai_model: string
    embedding_model: string
    vector_store: string
    offline: boolean
    latency_ms?: number | null
  }
  is_demo: boolean
}

export interface Source {
  id: string
  document_id: string
  document_name: string
  excerpt: string
  page?: number | null
  section?: string | null
  ministry?: string | null
  classification?: string | null
  score: number
}

export interface TraceStep {
  step: string
  title: string
  detail: string
  status: 'complete' | 'retry' | 'warning'
}

export interface ChatResponse {
  conversation_id: string
  answer: string
  sources: Source[]
  trace: TraceStep[]
  retrieval_attempts: number
  model: string
  used_local_fallback: boolean
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
  sources?: Source[]
  trace?: TraceStep[]
  model?: string
  used_local_fallback?: boolean
}

export interface Conversation {
  id: string
  title: string
  mode: string
  created_at: string
  updated_at: string
  message_count: number
}

export interface ConnectionStatus {
  connected: boolean
  base_url: string
  models: string[]
  chat_model: string
  embedding_model: string
  latency_ms?: number | null
  message: string
}

export interface LocalSettings {
  lm_studio_url: string
  chat_model: string
  embedding_model: string
  data_directory: string
  vector_store: string
  supported_files: string[]
  max_upload_mb: number
  connection: ConnectionStatus
}
