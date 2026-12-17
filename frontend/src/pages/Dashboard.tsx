import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clock3,
  Database,
  FileCheck2,
  FileStack,
  Gauge,
  HardDrive,
  LockKeyhole,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UploadModal } from '../components/UploadModal'
import { useToast } from '../components/Toast'
import { EmptyState, Skeleton } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatNumber, relativeTime, truncate } from '../lib/format'
import type { DashboardData, DeliveryItem } from '../types'

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  loading,
}: {
  label: string
  value: string
  detail: string
  icon: typeof FileStack
  tone: string
  loading: boolean
}) {
  return (
    <article className="metric-card">
      <div className={`metric-card__icon metric-card__icon--${tone}`}><Icon size={20} /></div>
      <div className="metric-card__copy">
        <span>{label}</span>
        {loading ? <Skeleton className="skeleton--metric" /> : <strong>{value}</strong>}
        <small>{detail}</small>
      </div>
      <svg viewBox="0 0 92 34" className={`metric-spark metric-spark--${tone}`} aria-hidden="true">
        <path d="M2 29 C12 28, 16 22, 25 24 S39 14, 48 19 S63 8, 72 12 S82 5, 90 7" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M2 29 C12 28, 16 22, 25 24 S39 14, 48 19 S63 8, 72 12 S82 5, 90 7 L90 34 L2 34 Z" fill="currentColor" opacity=".08" />
      </svg>
    </article>
  )
}

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [deliveryItems, setDeliveryItems] = useState<DeliveryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const { showToast } = useToast()
  const navigate = useNavigate()

  const load = async () => {
    setLoading(true)
    try {
      const [dashboard, delivery] = await Promise.all([api.dashboard(), api.delivery()])
      setData(dashboard)
      setDeliveryItems(delivery.items)
    } catch {
      showToast('Imeshindikana kusoma muhtasari wa ndani.', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const seed = async () => {
    setSeeding(true)
    try {
      await api.seedDemo()
      showToast('Data salama za mfano zimeongezwa.', 'success')
      await load()
    } catch {
      showToast('Imeshindikana kuweka data za mfano.', 'error')
    } finally {
      setSeeding(false)
    }
  }

  const delivery = data?.delivery
  const alerts = (delivery?.at_risk ?? 0) + (delivery?.critical ?? 0)
  const topMdas = delivery?.by_mda.slice(0, 6) ?? []
  const urgentItems = deliveryItems.filter((item) => item.status !== 'on_track').slice(0, 4)
  const topRisk = urgentItems[0]

  const today = useMemo(() => new Intl.DateTimeFormat('sw-TZ', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date()), [])

  return (
    <div className="dashboard-page">
      <section className="page-intro dashboard-intro">
        <div>
          <span className="eyebrow">{today}</span>
          <h2>Habari, karibu kwenye Kituo cha Uamuzi.</h2>
          <p>Picha moja ya sera, maagizo na utekelezaji — kutoka kwenye data inayobaki ndani ya kifaa.</p>
        </div>
        <div className="page-intro__actions">
          <button className="button button--secondary" onClick={() => setUploadOpen(true)}><Upload size={17} /> Ongeza nyaraka</button>
          <button className="button button--primary" onClick={() => navigate('/uliza')}><Sparkles size={17} /> Uliza Kioo</button>
        </div>
      </section>

      {data?.is_demo && (
        <div className="demo-banner">
          <span><Sparkles size={15} /> Hali ya maonyesho</span>
          <p>Takwimu zinazoonekana ni za kubuni kwa majaribio; si taarifa rasmi.</p>
          <Link to="/nyaraka">Tazama nyaraka <ArrowRight size={14} /></Link>
        </div>
      )}

      {!loading && data?.documents.total === 0 && (
        <section className="onboarding-banner">
          <div className="onboarding-banner__visual" aria-hidden="true">
            <div className="orbit orbit--one"><FileStack size={18} /></div>
            <div className="orbit orbit--two"><BarChart3 size={17} /></div>
            <div className="orbit-center"><Bot size={29} /></div>
          </div>
          <div className="onboarding-banner__copy">
            <span className="eyebrow eyebrow--light">Anza hapa · dakika 2</span>
            <h3>Geuza ripoti zako kuwa maarifa yanayoweza kuulizwa.</h3>
            <p>Pakia PDF, Word au jedwali. Kioo itagawa kwa maana, itaweka marejeo, na kukupa majibu yenye ushahidi.</p>
            <div className="onboarding-actions">
              <button className="button button--white" onClick={() => setUploadOpen(true)}><Plus size={16} /> Pakia nyaraka yako</button>
              <button className="button button--dark-ghost" onClick={() => void seed()} disabled={seeding}>
                {seeding ? <RefreshCw className="spin" size={16} /> : <Sparkles size={16} />} Tumia data za mfano
              </button>
            </div>
          </div>
          <div className="onboarding-steps">
            <div><span>01</span><p><strong>Pakia</strong>Nyaraka zako</p></div>
            <i />
            <div><span>02</span><p><strong>Chakata</strong>Ndani ya kifaa</p></div>
            <i />
            <div><span>03</span><p><strong>Uliza</strong>Pata ushahidi</p></div>
          </div>
        </section>
      )}

      <section className="metric-grid">
        <MetricCard label="Nyaraka hai" value={formatNumber(data?.documents.ready)} detail={`${formatNumber(data?.documents.chunks)} vipande vya maarifa`} icon={FileCheck2} tone="green" loading={loading} />
        <MetricCard label="Wastani wa utekelezaji" value={`${Math.round(delivery?.average_progress ?? 0)}%`} detail={`${formatNumber(delivery?.on_track)} vinaenda vizuri`} icon={Gauge} tone="blue" loading={loading} />
        <MetricCard label="Vinavyohitaji hatua" value={formatNumber(alerts)} detail={`${formatNumber(delivery?.critical)} vya hatari kubwa`} icon={CircleAlert} tone="amber" loading={loading} />
        <MetricCard label="Hazina ya vectors" value={formatNumber(data?.documents.chunks)} detail="Qdrant · hifadhi ya ndani" icon={Database} tone="purple" loading={loading} />
      </section>

      <div className="dashboard-grid dashboard-grid--main">
        <section className="panel performance-panel">
          <header className="panel__header">
            <div>
              <span className="panel-kicker">DELIVERY PULSE</span>
              <h3>Utendaji kwa taasisi</h3>
            </div>
            <Link className="text-link" to="/utekelezaji">Tazama yote <ChevronRight size={15} /></Link>
          </header>
          {loading ? (
            <div className="performance-list">{[1, 2, 3, 4, 5].map((item) => <Skeleton key={item} className="skeleton--row" />)}</div>
          ) : topMdas.length ? (
            <div className="performance-list">
              <div className="performance-list__head"><span>Taasisi</span><span>Maendeleo</span><span>Hali</span></div>
              {topMdas.map((item) => {
                const tone = item.performance >= 75 ? 'good' : item.performance >= 55 ? 'warn' : 'bad'
                return (
                  <div className="performance-row" key={item.mda}>
                    <div className="mda-name"><span>{item.mda.split(' ').slice(0, 2).map((word) => word[0]).join('')}</span><strong>{item.mda}</strong></div>
                    <div className="progress-cell">
                      <div className="progress-track"><i className={`progress-fill progress-fill--${tone}`} style={{ width: `${Math.min(item.performance, 100)}%` }} /></div>
                      <strong>{Math.round(item.performance)}%</strong>
                    </div>
                    <span className={`status-chip status-chip--${tone}`}>{tone === 'good' ? 'Vizuri' : tone === 'warn' ? 'Tahadhari' : 'Hatari'}</span>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState icon={<BarChart3 size={25} />} title="Hakuna viashiria bado" description="Pakia CSV au XLSX yenye MDA, Initiative, Indicator, Target na Actual." action={<button className="button button--small button--secondary" onClick={() => setUploadOpen(true)}>Pakia jedwali</button>} />
          )}
        </section>

        <section className="panel insight-panel">
          <header className="panel__header">
            <div>
              <span className="panel-kicker panel-kicker--ai"><Sparkles size={12} /> KIOO INSIGHT</span>
              <h3>Jambo la kuangalia</h3>
            </div>
            <Bot size={20} className="muted-icon" />
          </header>
          {topRisk ? (
            <div className="insight-content">
              <div className={`insight-severity insight-severity--${topRisk.status}`}><AlertTriangle size={16} /> {topRisk.status === 'critical' ? 'Hatari kubwa' : 'Inahitaji uangalizi'}</div>
              <h4>{topRisk.initiative}</h4>
              <p><strong>{topRisk.mda}</strong> imefikia {Math.round(topRisk.progress)}% ya lengo la “{topRisk.indicator}”.</p>
              <div className="insight-numbers">
                <div><span>Halisi</span><strong>{formatNumber(topRisk.actual)} {topRisk.unit}</strong></div>
                <ArrowRight size={17} />
                <div><span>Lengo</span><strong>{formatNumber(topRisk.target)} {topRisk.unit}</strong></div>
              </div>
              <button className="button button--full button--ai" onClick={() => navigate('/uliza', { state: { prompt: `Chambua hali, vikwazo na hatua zinazopendekezwa kuhusu ${topRisk.initiative} ya ${topRisk.mda}.`, mode: 'delivery' } })}>
                <Sparkles size={16} /> Chunguza kwa nyaraka
              </button>
              <small className="insight-footnote"><ShieldCheck size={13} /> Ufafanuzi hutumia ushahidi uliopo tu</small>
            </div>
          ) : (
            <EmptyState icon={<Sparkles size={24} />} title="Insight itatokea hapa" description="Kioo itaonyesha kipaumbele chenye pengo kubwa baada ya kupakia data ya utekelezaji." />
          )}
        </section>
      </div>

      <div className="dashboard-grid dashboard-grid--lower">
        <section className="panel priority-panel">
          <header className="panel__header">
            <div><span className="panel-kicker">ACTION TRACKER</span><h3>Yanayohitaji hatua</h3></div>
            <Link className="text-link" to="/utekelezaji">Fungua tracker <ChevronRight size={15} /></Link>
          </header>
          {urgentItems.length ? (
            <div className="priority-list">
              {urgentItems.map((item) => (
                <div className="priority-item" key={item.id}>
                  <span className={`priority-dot priority-dot--${item.status}`} />
                  <div className="priority-item__main">
                    <strong>{item.initiative}</strong>
                    <span>{item.mda} · {item.indicator}</span>
                  </div>
                  <div className="priority-item__meta">
                    <strong>{Math.round(item.progress)}%</strong>
                    <span><Clock3 size={12} /> {item.due_date ? formatDate(item.due_date, { day: 'numeric', month: 'short' }) : 'Bila tarehe'}</span>
                  </div>
                  <ChevronRight size={17} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={<CheckCircle2 size={25} />} title="Hakuna tahadhari zilizosajiliwa" description="Viashiria vilivyo hatarini vitaonekana hapa." />
          )}
        </section>

        <section className="panel activity-panel">
          <header className="panel__header"><div><span className="panel-kicker">LOCAL AUDIT</span><h3>Shughuli za hivi karibuni</h3></div></header>
          {data?.recent_activity.length ? (
            <div className="activity-list">
              {data.recent_activity.slice(0, 5).map((activity) => (
                <div className="activity-item" key={activity.id}>
                  <div className={`activity-icon activity-icon--${activity.kind}`}>
                    {activity.kind === 'chat' ? <Bot size={15} /> : activity.kind === 'error' ? <AlertTriangle size={15} /> : <FileStack size={15} />}
                  </div>
                  <div><strong>{truncate(activity.title, 50)}</strong><span>{activity.detail ? truncate(activity.detail, 55) : 'Shughuli ya ndani'}</span></div>
                  <time>{relativeTime(activity.created_at)}</time>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={<HardDrive size={24} />} title="Audit log iko tayari" description="Shughuli zako za ndani zitaonekana hapa." />
          )}
          <div className="system-strip">
            <span className={data?.system.ai_connected ? 'system-ok' : 'system-warn'}><i /> LM Studio {data?.system.ai_connected ? 'ipo tayari' : 'haijaunganishwa'}</span>
            <span><LockKeyhole size={13} /> Cloud calls: 0</span>
          </div>
        </section>
      </div>

      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={() => void load()} />
    </div>
  )
}
