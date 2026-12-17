import {
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Cpu,
  Database,
  ExternalLink,
  FileCode2,
  HardDrive,
  KeyRound,
  Loader2,
  LockKeyhole,
  PlugZap,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  WifiOff,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSystemStatus } from '../components/AppShell'
import { useToast } from '../components/Toast'
import { Skeleton } from '../components/ui'
import { api, ApiError } from '../lib/api'
import type { ConnectionStatus, LocalSettings } from '../types'

export function Settings() {
  const [settings, setSettings] = useState<LocalSettings | null>(null)
  const [url, setUrl] = useState('http://127.0.0.1:1234/v1')
  const [chatModel, setChatModel] = useState('')
  const [embeddingModel, setEmbeddingModel] = useState('')
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testResult, setTestResult] = useState<ConnectionStatus | null>(null)
  const { showToast } = useToast()
  const { refreshStatus } = useSystemStatus()

  const load = async () => {
    try {
      const result = await api.settings()
      setSettings(result)
      setUrl(result.lm_studio_url)
      setChatModel(result.chat_model)
      setEmbeddingModel(result.embedding_model)
      setTestResult(result.connection)
    } catch {
      showToast('Imeshindikana kufungua mipangilio.', 'error')
    }
  }
  useEffect(() => { void load() }, [])

  const test = async () => {
    setTesting(true)
    try {
      const result = await api.testConnection(url)
      setTestResult(result)
      showToast(result.connected ? `LM Studio imepatikana kwa ${result.latency_ms ?? 0} ms.` : result.message, result.connected ? 'success' : 'error')
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Connection test imeshindwa.', 'error')
    } finally { setTesting(false) }
  }

  const save = async () => {
    setSaving(true)
    try {
      const result = await api.saveSettings({ lm_studio_url: url, chat_model: chatModel, embedding_model: embeddingModel })
      setTestResult(result.connection)
      showToast('Mipangilio imehifadhiwa kwenye kifaa hiki.', 'success')
      await refreshStatus()
      await load()
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Hifadhi imeshindwa.', 'error')
    } finally { setSaving(false) }
  }

  return (
    <div className="settings-page">
      <section className="page-intro"><div><span className="eyebrow">Local-first configuration</span><h2>Unganisha injini yako ya AI.</h2><p>Kioo inazungumza na LM Studio kupitia localhost pekee; hakuna API key au huduma ya cloud.</p></div></section>

      <div className="settings-grid">
        <div className="settings-main">
          <section className="panel settings-card">
            <header className="settings-card__header">
              <div className="settings-icon settings-icon--green"><Cpu size={20} /></div>
              <div><h3>LM Studio</h3><p>Model ya mazungumzo na embeddings</p></div>
              {testResult ? <span className={`connection-pill ${testResult.connected ? 'is-connected' : ''}`}><i /> {testResult.connected ? 'Imeunganishwa' : 'Haijaunganishwa'}</span> : <Skeleton style={{ width: 110, height: 28 }} />}
            </header>
            <div className="settings-card__body">
              <label className="field"><span>Local server URL</span><div className="input-with-icon"><Server size={16} /><input value={url} onChange={(event) => setUrl(event.target.value)} spellCheck={false} /></div><small>Kwa usalama, localhost/127.0.0.1 pekee inaruhusiwa.</small></label>
              <div className="form-grid form-grid--two">
                <label className="field"><span>Chat model</span>{testResult?.models.length ? <select value={chatModel} onChange={(event) => setChatModel(event.target.value)}><option value="">Chagua ya kwanza iliyopakiwa</option>{testResult.models.map((model) => <option key={model}>{model}</option>)}</select> : <input value={chatModel} onChange={(event) => setChatModel(event.target.value)} placeholder="Auto-detect" />}</label>
                <label className="field"><span>Embedding model</span><input value={embeddingModel} onChange={(event) => setEmbeddingModel(event.target.value)} placeholder="Auto-detect / loaded model" /></label>
              </div>
              {testResult && <div className={`connection-detail ${testResult.connected ? 'is-connected' : ''}`}>
                {testResult.connected ? <CheckCircle2 size={17} /> : <WifiOff size={17} />}
                <div><strong>{testResult.connected ? `Local server ipo tayari${testResult.latency_ms ? ` · ${testResult.latency_ms} ms` : ''}` : 'Local server haijapatikana'}</strong><span>{testResult.connected ? `${testResult.models.length} model(s) zimeonekana. Hakuna data iliyotumwa nje.` : 'Fungua LM Studio, pakia model, kisha washa Local Server.'}</span></div>
              </div>}
            </div>
            <footer className="settings-card__footer"><button className="button button--ghost" onClick={() => void test()} disabled={testing}>{testing ? <Loader2 className="spin" size={16} /> : <PlugZap size={16} />} Jaribu connection</button><button className="button button--primary" onClick={() => void save()} disabled={saving}>{saving ? <Loader2 className="spin" size={16} /> : <Save size={16} />} Hifadhi</button></footer>
          </section>

          <section className="panel settings-card">
            <header className="settings-card__header"><div className="settings-icon settings-icon--blue"><Database size={20} /></div><div><h3>Hifadhi ya maarifa</h3><p>Qdrant embedded na metadata ya SQLite</p></div><span className="connection-pill is-connected"><i /> Local</span></header>
            <div className="storage-rows">
              <div><span className="storage-row-icon"><HardDrive size={17} /></span><p><strong>Eneo la data</strong><small>{settings?.data_directory ?? 'Inapakia...'}</small></p><span className="mono-badge">LOCAL</span></div>
              <div><span className="storage-row-icon"><Database size={17} /></span><p><strong>Vector database</strong><small>{settings?.vector_store ?? 'Qdrant Embedded'}</small></p><Check size={17} className="success-icon" /></div>
              <div><span className="storage-row-icon"><FileCode2 size={17} /></span><p><strong>Aina za mafaili</strong><small>{settings?.supported_files.join(' · ') ?? 'PDF · DOCX · TXT · MD · CSV · XLSX'}</small></p><span className="muted-value">≤ {settings?.max_upload_mb ?? 40} MB</span></div>
            </div>
          </section>

          <section className="panel settings-card">
            <header className="settings-card__header"><div className="settings-icon settings-icon--amber"><ShieldCheck size={20} /></div><div><h3>Usalama na faragha</h3><p>Kanuni zinazotekelezwa na mfumo</p></div></header>
            <div className="security-checklist">
              <div><span><Check size={14} /></span><p><strong>Localhost pekee</strong><small>Endpoint za AI za nje zimezuiwa kwenye mipangilio.</small></p></div>
              <div><span><Check size={14} /></span><p><strong>Hakuna telemetry</strong><small>Frontend na backend hazitumii analytics wala trackers.</small></p></div>
              <div><span><Check size={14} /></span><p><strong>Traceable answers</strong><small>Kila dai linapaswa kurejea dondoo na nyaraka asili.</small></p></div>
              <div><span><Check size={14} /></span><p><strong>Fail-safe fallback</strong><small>Model ikikosekana, mfumo hautabuni; utatoa dondoo salama.</small></p></div>
            </div>
          </section>
        </div>

        <aside className="settings-aside">
          <section className="setup-card">
            <span className="setup-card__badge"><Bot size={16} /> QUICK START</span>
            <h3>Washa LM Studio kwa hatua 4</h3>
            <ol>
              <li><span>1</span><p><strong>Pakia chat model</strong><small>Chagua instruct model inayotoshea RAM yako.</small></p></li>
              <li><span>2</span><p><strong>Pakia embedding model</strong><small>Kwa retrieval yenye ubora zaidi.</small></p></li>
              <li><span>3</span><p><strong>Start Local Server</strong><small>Default port: 1234.</small></p></li>
              <li><span>4</span><p><strong>Jaribu connection</strong><small>Kioo itatambua model iliyopakiwa.</small></p></li>
            </ol>
            <div className="setup-tip"><CircleHelp size={15} /><p><strong>Model haipo?</strong> Kioo bado inaweza ku-index na kutafuta kwa fallback ya ndani, bila cloud.</p></div>
          </section>

          <section className="privacy-summary-card">
            <div className="privacy-shield"><LockKeyhole size={24} /></div>
            <h3>Data sovereignty</h3>
            <p>Nyaraka, vectors, historia na majibu vinabaki kwenye mashine hii.</p>
            <div><span>Cloud API calls</span><strong>0</strong></div>
            <div><span>API keys</span><strong>Hazihitajiki</strong></div>
            <div><span>Telemetry</span><strong>Imezimwa</strong></div>
          </section>
        </aside>
      </div>
    </div>
  )
}
