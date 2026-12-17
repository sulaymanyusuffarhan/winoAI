import {
  AlertOctagon,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Download,
  Filter,
  Flag,
  Gauge,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { UploadModal } from '../components/UploadModal'
import { useToast } from '../components/Toast'
import { EmptyState, Skeleton } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatNumber } from '../lib/format'
import type { DeliveryItem, DeliverySummary } from '../types'

const emptySummary: DeliverySummary = { total: 0, on_track: 0, at_risk: 0, critical: 0, average_progress: 0, by_mda: [] }

export function Delivery() {
  const [summary, setSummary] = useState<DeliverySummary>(emptySummary)
  const [items, setItems] = useState<DeliveryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [seeding, setSeeding] = useState(false)
  const { showToast } = useToast()
  const navigate = useNavigate()

  const load = async () => {
    setLoading(true)
    try {
      const result = await api.delivery()
      setSummary(result.summary)
      setItems(result.items)
    } catch {
      showToast('Imeshindikana kusoma delivery tracker.', 'error')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void load() }, [])

  const filtered = useMemo(() => items.filter((item) => {
    const term = search.toLowerCase()
    return (status === 'all' || item.status === status) && (!term || `${item.mda} ${item.initiative} ${item.indicator}`.toLowerCase().includes(term))
  }), [items, search, status])

  const seed = async () => {
    setSeeding(true)
    try { await api.seedDemo(); await load(); showToast('Delivery data ya mfano imeongezwa.', 'success') }
    catch { showToast('Imeshindikana kuongeza mfano.', 'error') }
    finally { setSeeding(false) }
  }

  const exportCsv = () => {
    const columns = ['MDA', 'Initiative', 'Indicator', 'Target', 'Actual', 'Unit', 'Status', 'Due Date', 'Owner']
    const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`
    const rows = filtered.map((item) => [item.mda, item.initiative, item.indicator, item.target, item.actual, item.unit, item.status, item.due_date, item.owner].map(escape).join(','))
    const blob = new Blob([[columns.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `kioo-delivery-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const total = summary.total ?? 0
  const onTrack = summary.on_track ?? 0
  const onTrackPercent = total ? Math.round((onTrack / total) * 100) : 0

  return (
    <div className="delivery-page">
      <section className="page-intro">
        <div><span className="eyebrow">Delivery Unit · real-time pulse</span><h2>Je, tunayafanya tuliyoahidi?</h2><p>Fuatilia malengo, mapengo na uwajibikaji wa utekelezaji kutoka sehemu moja.</p></div>
        <div className="page-intro__actions"><button className="button button--secondary" onClick={() => setUploadOpen(true)}><Upload size={16} /> Ingiza data</button><button className="button button--primary" onClick={() => navigate('/uliza', { state: { prompt: 'Andaa executive delivery brief: hali ya jumla, maeneo hatarini, vikwazo, na maamuzi yanayohitajika sasa.', mode: 'briefing' } })}><Sparkles size={16} /> Tengeneza briefing</button></div>
      </section>

      <section className="delivery-summary-grid">
        <article className="delivery-score-card">
          <div className="delivery-ring" style={{ '--progress': `${summary.average_progress ?? 0}%` } as React.CSSProperties}>
            <div><strong>{Math.round(summary.average_progress ?? 0)}%</strong><span>wastani</span></div>
          </div>
          <div><span>Delivery score</span><h3>Maendeleo ya jumla</h3><p>Wastani wa actual dhidi ya target kwa viashiria {total}.</p></div>
        </article>
        <article className="delivery-mini-card delivery-mini-card--green"><span className="delivery-mini-icon"><CheckCircle2 size={19} /></span><p><span>Vinaenda vizuri</span><strong>{formatNumber(onTrack)}</strong><small>{onTrackPercent}% ya viashiria</small></p><i><ArrowRight size={15} /></i></article>
        <article className="delivery-mini-card delivery-mini-card--amber"><span className="delivery-mini-icon"><AlertTriangle size={19} /></span><p><span>Viko hatarini</span><strong>{formatNumber(summary.at_risk)}</strong><small>Vinahitaji uangalizi</small></p><i><ArrowRight size={15} /></i></article>
        <article className="delivery-mini-card delivery-mini-card--red"><span className="delivery-mini-icon"><AlertOctagon size={19} /></span><p><span>Hatari kubwa</span><strong>{formatNumber(summary.critical)}</strong><small>Hatua ya haraka</small></p><i><ArrowRight size={15} /></i></article>
      </section>

      {loading ? <div className="delivery-chart-grid"><Skeleton className="skeleton--chart" /><Skeleton className="skeleton--chart" /></div> : items.length > 0 ? (
        <div className="delivery-chart-grid">
          <section className="panel mda-chart-panel">
            <header className="panel__header"><div><span className="panel-kicker">PERFORMANCE</span><h3>Maendeleo kwa taasisi</h3></div><span className="updated-label"><i /> Data ya ndani</span></header>
            <div className="mda-bars">
              {summary.by_mda.slice(0, 7).map((mda) => {
                const tone = mda.performance >= 75 ? 'good' : mda.performance >= 55 ? 'warn' : 'bad'
                return <div key={mda.mda}><span title={mda.mda}>{mda.mda}</span><div className="mda-bar"><i className={`mda-bar--${tone}`} style={{ width: `${mda.performance}%` }} /></div><strong>{Math.round(mda.performance)}%</strong></div>
              })}
            </div>
            <div className="chart-legend"><span><i className="legend-good" /> ≥75% vizuri</span><span><i className="legend-warn" /> 55–74% tahadhari</span><span><i className="legend-bad" /> &lt;55% hatari</span></div>
          </section>
          <section className="panel risk-panel">
            <header className="panel__header"><div><span className="panel-kicker">RISK DISTRIBUTION</span><h3>Mgawanyo wa hali</h3></div></header>
            <div className="risk-chart-body">
              <div className="risk-donut" style={{ background: `conic-gradient(var(--success) 0 ${onTrackPercent}%, var(--warning) ${onTrackPercent}% ${onTrackPercent + (total ? ((summary.at_risk ?? 0) / total) * 100 : 0)}%, var(--danger) 0)` }}><div><strong>{total}</strong><span>viashiria</span></div></div>
              <div className="risk-legend">
                <div><i className="legend-good" /><span>Vizuri<small>On track</small></span><strong>{onTrack}</strong></div>
                <div><i className="legend-warn" /><span>Hatarini<small>At risk</small></span><strong>{summary.at_risk ?? 0}</strong></div>
                <div><i className="legend-bad" /><span>Hatari kubwa<small>Critical</small></span><strong>{summary.critical ?? 0}</strong></div>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      <section className="panel tracker-panel">
        <header className="tracker-header">
          <div><span className="panel-kicker">ACTION TRACKER</span><h3>Viashiria na mipango</h3></div>
          <div className="tracker-actions">
            <div className="search-field search-field--small"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tafuta mpango..." /></div>
            <label className="select-filter"><Filter size={14} /><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">Hali zote</option><option value="on_track">Vizuri</option><option value="at_risk">Hatarini</option><option value="critical">Hatari kubwa</option></select><ChevronDown size={13} /></label>
            <button className="button button--compact button--ghost" onClick={exportCsv} disabled={!filtered.length}><Download size={15} /> Export</button>
          </div>
        </header>
        {loading ? <div className="document-loading">{[1, 2, 3, 4].map((item) => <Skeleton className="skeleton--document" key={item} />)}</div> : items.length ? (
          <div className="delivery-table-wrap"><table className="delivery-table"><thead><tr><th>Mpango / taasisi</th><th>Kiashiria</th><th>Maendeleo</th><th>Tarehe</th><th>Mhusika</th><th>Hali</th></tr></thead><tbody>{filtered.map((item) => {
            const progress = Math.min(item.progress, 100)
            return <tr key={item.id}><td><div className="initiative-cell"><span className={`initiative-flag initiative-flag--${item.status}`}><Flag size={14} /></span><p><strong>{item.initiative}</strong><small>{item.mda}</small></p></div></td><td><span className="indicator-name">{item.indicator}</span></td><td><div className="table-progress"><div><i className={`table-progress--${item.status}`} style={{ width: `${progress}%` }} /></div><span><strong>{formatNumber(item.actual)}</strong> / {formatNumber(item.target)} {item.unit}</span></div></td><td><span className="date-cell"><CalendarClock size={13} />{item.due_date ? formatDate(item.due_date, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</span></td><td><span className="owner-cell">{item.owner || '—'}</span></td><td><span className={`delivery-status delivery-status--${item.status}`}><i />{item.status === 'on_track' ? 'Vizuri' : item.status === 'at_risk' ? 'Hatarini' : 'Hatari kubwa'}</span></td></tr>
          })}</tbody></table>{!filtered.length && <EmptyState icon={<Search size={23} />} title="Hakuna matokeo" description="Badilisha utafutaji au kichujio cha hali." />}</div>
        ) : (
          <EmptyState icon={<Target size={28} />} title="Anza delivery tracker yako" description="Pakia CSV/XLSX yenye safu za MDA, Initiative, Indicator, Target na Actual. Kioo itatengeneza dashboard mara moja." action={<div className="empty-actions"><button className="button button--primary" onClick={() => setUploadOpen(true)}><Plus size={16} /> Ingiza data</button><button className="button button--ghost" onClick={() => void seed()} disabled={seeding}>{seeding && <Loader2 className="spin" size={15} />} Tumia mfano</button></div>} />
        )}
      </section>
      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={() => void load()} />
    </div>
  )
}
