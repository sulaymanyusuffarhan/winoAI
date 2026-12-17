import {
  AlertTriangle,
  ArrowUp,
  Bot,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileSearch,
  FileText,
  History,
  Layers3,
  LockKeyhole,
  MessageSquarePlus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Quote,
  RotateCw,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import { useLocation } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import { formatDate, relativeTime, truncate } from '../lib/format'
import type { ChatMessage, Conversation, Source, TraceStep } from '../types'
import { useToast } from '../components/Toast'

const suggestions = [
  { icon: Layers3, title: 'Muhtasari wa kiutendaji', prompt: 'Nipe muhtasari wa kiutendaji wa mambo muhimu, maamuzi yanayohitajika na hatari zilizopo kwenye nyaraka zote.', tone: 'green' },
  { icon: AlertTriangle, title: 'Tambua vihatarishi', prompt: 'Ni utekelezaji gani uko hatarini, kwa nini, na ni hatua zipi tatu zinahitaji kuchukuliwa sasa?', tone: 'amber' },
  { icon: FileSearch, title: 'Linganisha ripoti', prompt: 'Linganisha malengo na matokeo yaliyoripotiwa. Onyesha mapengo na ushahidi wa kila hitimisho.', tone: 'blue' },
  { icon: BrainCircuit, title: 'Chambua sera', prompt: 'Chambua athari zinazotarajiwa za sera zilizopo, mawazo yaliyotumika, na mapengo ya ushahidi.', tone: 'purple' },
]

const modeLabels = {
  general: 'Uchambuzi wa kawaida',
  briefing: 'Executive brief',
  delivery: 'Delivery review',
  policy: 'Policy analysis',
}

type Mode = keyof typeof modeLabels

function CitationMarkdown({ content, onCitation }: { content: string; onCitation: (index: number) => void }) {
  const linked = content.replace(/\[(\d+)\]/g, '[$1](#source-$1)')
  return (
    <ReactMarkdown
      components={{
        a: ({ href, children }) => {
          const match = href?.match(/^#source-(\d+)$/)
          if (match) return <button className="citation-link" onClick={() => onCitation(Number(match[1]))}>{children}</button>
          return <a href={href} target="_blank" rel="noreferrer">{children}</a>
        },
      }}
    >
      {linked}
    </ReactMarkdown>
  )
}

function AgentThinking() {
  const [step, setStep] = useState(0)
  const steps = ['Naelewa hoja yako', 'Natafuta Qdrant', 'Nakagua ushahidi', 'Naandaa jibu']
  useEffect(() => {
    const timer = window.setInterval(() => setStep((value) => Math.min(value + 1, steps.length - 1)), 850)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <div className="chat-message chat-message--assistant">
      <div className="assistant-avatar"><Sparkles size={16} /></div>
      <div className="thinking-card">
        <div className="thinking-card__head"><span className="thinking-pulse"><i /><i /><i /></span><strong>Kioo inachambua ndani ya kifaa...</strong></div>
        <div className="thinking-steps">
          {steps.map((label, index) => <span key={label} className={index < step ? 'is-done' : index === step ? 'is-active' : ''}>{index < step ? <Check size={12} /> : <i />}{label}</span>)}
        </div>
      </div>
    </div>
  )
}

export function Chat() {
  const location = useLocation()
  const routeState = location.state as { prompt?: string; mode?: Mode } | null
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [conversationId, setConversationId] = useState<string | undefined>()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState(routeState?.prompt ?? '')
  const [mode, setMode] = useState<Mode>(routeState?.mode ?? 'general')
  const [sending, setSending] = useState(false)
  const [rightOpen, setRightOpen] = useState(() => window.innerWidth > 760)
  const [selectedSource, setSelectedSource] = useState<Source | null>(null)
  const [modeOpen, setModeOpen] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const { showToast } = useToast()

  const loadConversations = async () => {
    try {
      const result = await api.conversations()
      setConversations(result.items)
    } catch {
      // Conversation history is non-critical.
    }
  }

  useEffect(() => { void loadConversations() }, [])
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, sending])

  const latestAssistant = useMemo(() => [...messages].reverse().find((message) => message.role === 'assistant'), [messages])
  const visibleSources = latestAssistant?.sources ?? []
  const visibleTrace = latestAssistant?.trace ?? []

  const startNew = () => {
    setConversationId(undefined)
    setMessages([])
    setSelectedSource(null)
    setInput('')
  }

  const openConversation = async (id: string) => {
    try {
      const result = await api.conversation(id)
      setConversationId(id)
      setMode((result.conversation.mode as Mode) || 'general')
      setMessages(result.messages.map((message) => ({ ...message })))
      setSelectedSource(null)
    } catch {
      showToast('Mazungumzo hayajafunguka.', 'error')
    }
  }

  const submit = async (event?: FormEvent, prompt?: string) => {
    event?.preventDefault()
    const question = (prompt ?? input).trim()
    if (!question || sending) return
    const userMessage: ChatMessage = {
      id: `local-${Date.now()}`,
      role: 'user',
      content: question,
      created_at: new Date().toISOString(),
    }
    setMessages((current) => [...current, userMessage])
    setInput('')
    setSending(true)
    setSelectedSource(null)
    try {
      const response = await api.chat({ question, conversation_id: conversationId, mode })
      setConversationId(response.conversation_id)
      setMessages((current) => [...current, {
        id: `answer-${Date.now()}`,
        role: 'assistant',
        content: response.answer,
        sources: response.sources,
        trace: response.trace,
        model: response.model,
        used_local_fallback: response.used_local_fallback,
        created_at: new Date().toISOString(),
      }])
      if (response.sources.length) setSelectedSource(response.sources[0])
      void loadConversations()
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Uchambuzi umeshindwa.', 'error')
      setMessages((current) => current.filter((message) => message.id !== userMessage.id))
      setInput(question)
    } finally {
      setSending(false)
      textareaRef.current?.focus()
    }
  }

  const chooseCitation = (index: number, sources?: Source[]) => {
    const source = (sources ?? visibleSources).find((item) => Number(item.id) === index)
    if (source) {
      setSelectedSource(source)
      setRightOpen(true)
    }
  }

  return (
    <div className={`chat-workspace ${rightOpen ? '' : 'chat-workspace--right-closed'}`}>
      <aside className="conversation-sidebar">
        <button className="new-chat-button" onClick={startNew}><MessageSquarePlus size={17} /> Uchambuzi mpya</button>
        <div className="conversation-heading"><span>Historia</span><History size={14} /></div>
        <div className="conversation-list">
          {conversations.length ? conversations.map((conversation) => (
            <button key={conversation.id} className={conversation.id === conversationId ? 'is-active' : ''} onClick={() => void openConversation(conversation.id)}>
              <span className="conversation-icon"><Bot size={15} /></span>
              <span><strong>{truncate(conversation.title, 35)}</strong><small>{relativeTime(conversation.updated_at)}</small></span>
            </button>
          )) : <p className="conversation-empty">Historia yako ya ndani itaonekana hapa.</p>}
        </div>
        <div className="conversation-security"><LockKeyhole size={15} /><p><strong>Faragha kwa muundo</strong><span>Historia hii ipo kwenye kifaa hiki tu.</span></p></div>
      </aside>

      <section className="chat-center">
        <header className="chat-header">
          <div>
            <div className="chat-title-icon"><Sparkles size={17} /></div>
            <div><strong>{conversationId ? 'Uchambuzi unaoendelea' : 'Mazungumzo mapya'}</strong><span><i /> Local agent · Qdrant + LangGraph</span></div>
          </div>
          <div className="chat-header__actions">
            <div className="mode-select">
              <button onClick={() => setModeOpen((value) => !value)}><BrainCircuit size={15} /> {modeLabels[mode]} <ChevronDown size={14} /></button>
              {modeOpen && <div className="mode-menu">{(Object.keys(modeLabels) as Mode[]).map((item) => <button key={item} className={item === mode ? 'is-active' : ''} onClick={() => { setMode(item); setModeOpen(false) }}>{item === mode && <Check size={13} />}{modeLabels[item]}</button>)}</div>}
            </div>
            <button className="icon-button" onClick={() => setRightOpen((value) => !value)} title={rightOpen ? 'Funga ushahidi' : 'Fungua ushahidi'}>{rightOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}</button>
          </div>
        </header>

        <div className="chat-scroll" ref={scrollRef}>
          {!messages.length ? (
            <div className="chat-welcome">
              <div className="kioo-orb"><span><Sparkles size={25} /></span><i /><i /></div>
              <span className="eyebrow">Msaidizi wako wa sera na utekelezaji</span>
              <h2>Uliza nyaraka zako.<br /><em>Pata ushahidi, si makisio.</em></h2>
              <p>Nitatafuta, nitakagua ubora wa matokeo, na kujaribu tena kabla sijakujibu — yote ndani ya kifaa chako.</p>
              <div className="suggestion-grid">
                {suggestions.map(({ icon: Icon, title, prompt, tone }) => (
                  <button key={title} onClick={() => void submit(undefined, prompt)}>
                    <span className={`suggestion-icon suggestion-icon--${tone}`}><Icon size={18} /></span>
                    <span><strong>{title}</strong><small>{prompt}</small></span>
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
              <div className="chat-assurance"><ShieldCheck size={14} /><span>Hakuna API key</span><i /><span>Hakuna cloud</span><i /><span>Marejeo kwa kila jibu</span></div>
            </div>
          ) : (
            <div className="message-list">
              {messages.map((message) => message.role === 'user' ? (
                <div className="chat-message chat-message--user" key={message.id}>
                  <div className="user-bubble">{message.content}</div>
                  <div className="user-avatar">KM</div>
                </div>
              ) : (
                <div className="chat-message chat-message--assistant" key={message.id}>
                  <div className="assistant-avatar"><Sparkles size={16} /></div>
                  <div className="assistant-content">
                    <div className="assistant-label"><strong>Kioo</strong><span>· {formatDate(message.created_at, { hour: '2-digit', minute: '2-digit' })}</span></div>
                    <div className="markdown-answer"><CitationMarkdown content={message.content} onCitation={(index) => chooseCitation(index, message.sources)} /></div>
                    {message.sources && message.sources.length > 0 && (
                      <div className="inline-sources">
                        {message.sources.slice(0, 4).map((source) => <button key={source.id} onClick={() => { setSelectedSource(source); setRightOpen(true) }}><FileText size={13} /><span>{source.id}</span>{truncate(source.document_name, 28)}</button>)}
                      </div>
                    )}
                    <div className="answer-meta"><span><ShieldCheck size={13} /> {message.used_local_fallback ? 'Local fallback' : message.model || 'Local model'}</span><span><Quote size={13} /> {message.sources?.length ?? 0} vyanzo</span></div>
                  </div>
                </div>
              ))}
              {sending && <AgentThinking />}
            </div>
          )}
        </div>

        <footer className="chat-composer-wrap">
          <form className="chat-composer" onSubmit={(event) => void submit(event)}>
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => { setInput(event.target.value); event.target.style.height = 'auto'; event.target.style.height = `${Math.min(event.target.scrollHeight, 150)}px` }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void submit() }
              }}
              placeholder="Uliza kuhusu sera, ripoti, agizo au kiashiria..."
              rows={1}
              disabled={sending}
            />
            <button type="submit" disabled={!input.trim() || sending} aria-label="Tuma"><ArrowUp size={19} /></button>
          </form>
          <p><LockKeyhole size={12} /> Kioo inaweza kukosea. Hakiki uamuzi muhimu dhidi ya chanzo halisi.</p>
        </footer>
      </section>

      <aside className="evidence-panel">
        <header><div><span className="panel-kicker">AGENT TRACE</span><h3>Ushahidi &amp; mchakato</h3></div><button className="icon-button" onClick={() => setRightOpen(false)}><X size={17} /></button></header>
        {!latestAssistant ? (
          <div className="evidence-empty"><SearchCheck size={29} /><h4>Ushahidi utaonekana hapa</h4><p>Uliza swali ili uone hatua za agent, marejeo na dondoo zilizotumika.</p></div>
        ) : (
          <div className="evidence-scroll">
            <section className="trace-section">
              <div className="evidence-heading"><span>Jinsi nilivyofikia jibu</span><small>{visibleTrace.length} hatua</small></div>
              <div className="trace-list">
                {visibleTrace.map((trace: TraceStep, index) => (
                  <div className={`trace-item trace-item--${trace.status}`} key={`${trace.step}-${index}`}>
                    <div className="trace-line"><span>{trace.status === 'retry' ? <RotateCw size={12} /> : trace.status === 'warning' ? <AlertTriangle size={12} /> : <Check size={12} />}</span>{index < visibleTrace.length - 1 && <i />}</div>
                    <div><strong>{trace.title}</strong><p>{trace.detail}</p></div>
                  </div>
                ))}
              </div>
            </section>

            <section className="source-section">
              <div className="evidence-heading"><span>Vyanzo vilivyotumika</span><small>{visibleSources.length}</small></div>
              <div className="source-list">
                {visibleSources.map((source) => (
                  <button key={source.id} id={`source-${source.id}`} className={selectedSource?.id === source.id ? 'is-active' : ''} onClick={() => setSelectedSource(source)}>
                    <span className="source-number">{source.id}</span>
                    <span><strong>{truncate(source.document_name, 36)}</strong><small>{source.page ? `Ukurasa ${source.page}` : source.section || source.ministry} · {Math.round(source.score * 100)}% match</small></span>
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
            </section>

            {selectedSource && (
              <section className="source-preview">
                <div className="source-preview__top"><span><FileText size={14} /> Dondoo ya chanzo</span><span className="classification"><LockKeyhole size={10} /> {selectedSource.classification || 'Ndani'}</span></div>
                <blockquote>{selectedSource.excerpt}</blockquote>
                <div className="source-preview__meta"><span>{selectedSource.ministry}</span>{selectedSource.page && <span>Ukurasa {selectedSource.page}</span>}</div>
                <a href={`/api/documents/${selectedSource.document_id}/download`} target="_blank" rel="noreferrer">Fungua nyaraka asili <ChevronRight size={13} /></a>
              </section>
            )}
          </div>
        )}
      </aside>
    </div>
  )
}
