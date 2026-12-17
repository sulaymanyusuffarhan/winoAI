import {
  ArrowRight,
  BarChart3,
  BookOpenText,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  FileText,
  FlaskConical,
  Lightbulb,
  Loader2,
  LockKeyhole,
  Scale,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react'
import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import type { ChatResponse } from '../types'
import { useToast } from '../components/Toast'

const presets = [
  { title: 'Mabadiliko ya kodi', description: 'Athari kwa mapato, wananchi na sekta', icon: Scale, tone: 'blue', prompt: 'Chambua athari za kubadilisha kiwango cha kodi' },
  { title: 'Uwekezaji wa huduma', description: 'Gharama, manufaa na utekelezaji', icon: TrendingUp, tone: 'green', prompt: 'Chambua kuongezwa kwa uwekezaji kwenye huduma za umma' },
  { title: 'Mabadiliko ya kanuni', description: 'Hatari, compliance na wadau', icon: ShieldAlert, tone: 'amber', prompt: 'Chambua athari za kanuni mpya' },
]

export function PolicyLab() {
  const [sector, setSector] = useState('Uchumi wa kidijitali')
  const [proposal, setProposal] = useState('')
  const [horizon, setHorizon] = useState('Miaka 5')
  const [assumptions, setAssumptions] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ChatResponse | null>(null)
  const { showToast } = useToast()
  const navigate = useNavigate()

  const analyse = async () => {
    if (!proposal.trim()) {
      showToast('Andika pendekezo la sera unalotaka kuchambua.', 'error')
      return
    }
    setLoading(true)
    setResult(null)
    const question = [
      `Fanya uchambuzi wa scenario ya sera katika sekta ya ${sector}.`,
      `Pendekezo: ${proposal}.`,
      `Muda wa tathmini: ${horizon}.`,
      assumptions.trim() ? `Mawazo ya awali: ${assumptions}.` : '',
      'Tumia ushahidi wa nyaraka pekee. Tenganisha ukweli, makisio, athari zinazowezekana, hatari, viashiria vya kupima, na mapengo ya data. Toa matukio matatu: hali ya chini, ya kati na ya juu bila kubuni namba zisizopo.',
    ].filter(Boolean).join('\n')
    try {
      setResult(await api.chat({ question, mode: 'policy' }))
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Uchambuzi umeshindwa.', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="policy-page">
      <section className="page-intro">
        <div>
          <span className="eyebrow">Evidence-grounded policy analysis</span>
          <h2>Jaribu hoja kabla haijawa uamuzi.</h2>
          <p>Chunguza athari, mawazo na vihatarishi dhidi ya ushahidi uliopo kwenye nyaraka zako.</p>
        </div>
        <div className="offline-badge"><LockKeyhole size={15} /><span><strong>Local analysis</strong>Hakuna data inayotoka nje</span></div>
      </section>

      <div className="policy-notice">
        <CircleHelp size={17} />
        <p><strong>Policy Lab si causal simulator kamili.</strong> Toleo hili ni uchambuzi wa scenario unaotegemea ushahidi. Namba hazitabuniwa; mapengo yatawekwa wazi.</p>
      </div>

      <div className="policy-layout">
        <section className="panel policy-builder">
          <header className="policy-builder__header">
            <div className="step-number">01</div>
            <div><span className="panel-kicker">DEFINE SCENARIO</span><h3>Weka pendekezo la sera</h3></div>
          </header>

          <div className="field">
            <span>Sekta / eneo la sera</span>
            <select value={sector} onChange={(event) => setSector(event.target.value)}>
              <option>Uchumi wa kidijitali</option><option>Afya</option><option>Elimu</option><option>Nishati</option><option>Kilimo</option><option>Fedha za umma</option><option>Miundombinu</option><option>Utawala</option>
            </select>
          </div>
          <label className="field">
            <span>Pendekezo unalotaka kujaribu</span>
            <textarea value={proposal} onChange={(event) => setProposal(event.target.value)} placeholder="Mf. Kuongeza upatikanaji wa huduma za serikali mtandao kutoka 42% hadi 75%..." rows={5} />
            <small>{proposal.length}/1,200</small>
          </label>
          <div className="form-grid form-grid--two">
            <label className="field"><span>Muda wa tathmini</span><select value={horizon} onChange={(event) => setHorizon(event.target.value)}><option>Mwaka 1</option><option>Miaka 3</option><option>Miaka 5</option><option>Miaka 10</option></select></label>
            <label className="field"><span>Lengo kuu</span><select><option>Matokeo kwa wananchi</option><option>Athari za kifedha</option><option>Uwezekano wa utekelezaji</option><option>Hatari na usawa</option></select></label>
          </div>
          <label className="field">
            <span>Mawazo ya awali <em>hiari</em></span>
            <input value={assumptions} onChange={(event) => setAssumptions(event.target.value)} placeholder="Mf. Bajeti haitabadilika; awamu inaanza mijini..." />
          </label>

          <div className="policy-presets">
            <span>Au anza na kiolezo</span>
            <div>{presets.map(({ title, description, icon: Icon, tone, prompt }) => <button key={title} onClick={() => setProposal(prompt)}><span className={`preset-icon preset-icon--${tone}`}><Icon size={17} /></span><p><strong>{title}</strong><small>{description}</small></p><ChevronRight size={15} /></button>)}</div>
          </div>

          <button className="button button--primary button--full policy-run" onClick={() => void analyse()} disabled={loading || !proposal.trim()}>
            {loading ? <><Loader2 className="spin" size={17} /> Inapima ushahidi...</> : <><FlaskConical size={17} /> Endesha uchambuzi</>}
          </button>
        </section>

        <section className="panel policy-result">
          <header className="policy-builder__header">
            <div className="step-number step-number--gold">02</div>
            <div><span className="panel-kicker">EVIDENCE &amp; IMPLICATIONS</span><h3>Matokeo ya uchambuzi</h3></div>
            {result && <span className="source-count"><FileText size={13} /> {result.sources.length} vyanzo</span>}
          </header>

          {loading ? (
            <div className="policy-loading">
              <div className="policy-loader"><BrainCircuit size={28} /><span /></div>
              <h4>Agent inachunguza scenario...</h4>
              <p>Inatafuta ushahidi, inakagua ubora na kutenganisha ukweli na mawazo.</p>
              <div className="policy-loading-steps"><span className="is-done"><CheckCircle2 size={14} /> Kutafsiri pendekezo</span><span className="is-active"><Sparkles size={14} /> Kutafuta nyaraka</span><span><Target size={14} /> Kupima athari</span></div>
            </div>
          ) : result ? (
            <div className="policy-answer">
              {result.used_local_fallback && <div className="fallback-note"><Lightbulb size={15} /> LM Studio haijaunganishwa; huu ni muhtasari wa dondoo, si synthesis kamili.</div>}
              <div className="markdown-answer"><ReactMarkdown>{result.answer}</ReactMarkdown></div>
              {result.sources.length > 0 && <div className="policy-sources"><span>Ushahidi</span>{result.sources.map((source) => <a key={source.id} href={`/api/documents/${source.document_id}/download`} target="_blank" rel="noreferrer"><b>{source.id}</b><p><strong>{source.document_name}</strong><small>{source.page ? `Ukurasa ${source.page}` : source.section}</small></p><ArrowRight size={14} /></a>)}</div>}
              <button className="button button--secondary button--full" onClick={() => navigate('/uliza', { state: { prompt: `Endeleza uchambuzi huu: ${proposal}`, mode: 'policy' } })}><Sparkles size={16} /> Endelea kwenye mazungumzo</button>
            </div>
          ) : (
            <div className="policy-result-empty">
              <div className="scenario-visual">
                <span className="scenario-node scenario-node--one"><BarChart3 size={18} /></span>
                <span className="scenario-node scenario-node--two"><ShieldAlert size={18} /></span>
                <span className="scenario-node scenario-node--three"><Target size={18} /></span>
                <div><BrainCircuit size={32} /></div>
                <i /><i /><i />
              </div>
              <h4>Matokeo yataonekana hapa</h4>
              <p>Uchambuzi utajumuisha matokeo yanayowezekana, utegemezi, hatari, usawa, viashiria na mapengo ya ushahidi.</p>
              <div className="result-pill-row"><span><TrendingUp size={13} /> Athari</span><span><ShieldAlert size={13} /> Hatari</span><span><Target size={13} /> KPIs</span></div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
