import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Download,
  File,
  FileSpreadsheet,
  FileStack,
  FileText,
  Filter,
  Grid2X2,
  List,
  Loader2,
  MoreHorizontal,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { UploadModal } from '../components/UploadModal'
import { useToast } from '../components/Toast'
import { EmptyState, Modal, Skeleton } from '../components/ui'
import { api } from '../lib/api'
import { formatBytes, formatDate, formatNumber } from '../lib/format'
import type { DocumentItem, DocumentStats } from '../types'

function FileIcon({ type }: { type: string }) {
  if (['CSV', 'XLSX'].includes(type)) return <FileSpreadsheet size={21} />
  if (['TXT', 'MD'].includes(type)) return <FileText size={21} />
  return <File size={21} />
}

export function Documents() {
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [stats, setStats] = useState<DocumentStats>({ total: 0, ready: 0, errors: 0, chunks: 0, bytes: 0 })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [classification, setClassification] = useState('Zote')
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const { showToast } = useToast()

  const load = async () => {
    setLoading(true)
    try {
      const result = await api.documents()
      setDocuments(result.items)
      setStats(result.stats)
    } catch {
      showToast('Imeshindikana kufungua maktaba.', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const filtered = useMemo(() => documents.filter((document) => {
    const query = search.toLowerCase().trim()
    const matchesSearch = !query || document.name.toLowerCase().includes(query) || document.ministry.toLowerCase().includes(query)
    const matchesClass = classification === 'Zote' || document.classification === classification
    return matchesSearch && matchesClass
  }), [documents, search, classification])

  const remove = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.deleteDocument(deleteTarget.id)
      showToast('Nyaraka na vectors zake zimeondolewa.', 'success')
      setDeleteTarget(null)
      await load()
    } catch {
      showToast('Imeshindikana kuondoa nyaraka.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const seed = async () => {
    setSeeding(true)
    try {
      await api.seedDemo()
      showToast('Nyaraka za mfano zimeongezwa.', 'success')
      await load()
    } catch {
      showToast('Imeshindikana kuongeza mfano.', 'error')
    } finally {
      setSeeding(false)
    }
  }

  return (
    <div className="documents-page">
      <section className="page-intro">
        <div>
          <span className="eyebrow">Hazina ya maarifa · Qdrant</span>
          <h2>Nyaraka zako, tayari kwa maamuzi.</h2>
          <p>Pakia, ainisha na tafuta ripoti zote zinazochakatwa ndani ya kompyuta hii.</p>
        </div>
        <button className="button button--primary" onClick={() => setUploadOpen(true)}><Plus size={17} /> Ongeza nyaraka</button>
      </section>

      <section className="library-stats">
        <div><span className="library-stat-icon library-stat-icon--green"><FileStack size={19} /></span><p><span>Nyaraka zote</span><strong>{formatNumber(stats.total)}</strong></p></div>
        <i />
        <div><span className="library-stat-icon library-stat-icon--blue"><Sparkles size={19} /></span><p><span>Vipande vya maana</span><strong>{formatNumber(stats.chunks)}</strong></p></div>
        <i />
        <div><span className="library-stat-icon library-stat-icon--amber"><Shield size={19} /></span><p><span>Hifadhi iliyotumika</span><strong>{formatBytes(stats.bytes)}</strong></p></div>
        <i />
        <div><span className="library-stat-icon library-stat-icon--purple"><CheckCircle2 size={19} /></span><p><span>Tayari kuulizwa</span><strong>{formatNumber(stats.ready)}</strong></p></div>
      </section>

      <section className="panel library-panel">
        <div className="library-toolbar">
          <div className="search-field">
            <Search size={17} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tafuta jina au taasisi..." />
            {search && <button onClick={() => setSearch('')}><XCircle size={15} /></button>}
          </div>
          <div className="toolbar-spacer" />
          <label className="select-filter"><Filter size={15} /><select value={classification} onChange={(event) => setClassification(event.target.value)}><option>Zote</option><option>Wazi</option><option>Ndani</option><option>Siri</option><option>Siri Kuu</option><option>Mfano</option></select><ChevronDown size={14} /></label>
          <div className="view-toggle">
            <button className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')} aria-label="Orodha"><List size={17} /></button>
            <button className={view === 'grid' ? 'is-active' : ''} onClick={() => setView('grid')} aria-label="Kadi"><Grid2X2 size={16} /></button>
          </div>
        </div>

        {loading ? (
          <div className="document-loading">{[1, 2, 3, 4, 5].map((item) => <Skeleton className="skeleton--document" key={item} />)}</div>
        ) : filtered.length === 0 && documents.length > 0 ? (
          <EmptyState icon={<Search size={26} />} title="Hakuna matokeo" description="Badilisha neno la utafutaji au uainishaji." />
        ) : documents.length === 0 ? (
          <div className="library-empty">
            <div className="library-empty__art">
              <FileStack size={34} />
              <span><Sparkles size={16} /></span>
            </div>
            <h3>Maktaba yako bado ni tupu</h3>
            <p>Ongeza ripoti ya kwanza ili Kioo iweze kutafuta, kulinganisha na kutoa majibu yenye marejeo.</p>
            <div>
              <button className="button button--primary" onClick={() => setUploadOpen(true)}><Upload size={16} /> Pakia nyaraka</button>
              <button className="button button--ghost" onClick={() => void seed()} disabled={seeding}>{seeding && <Loader2 className="spin" size={16} />} Tumia mfano salama</button>
            </div>
          </div>
        ) : view === 'list' ? (
          <div className="document-table-wrap">
            <table className="document-table">
              <thead><tr><th>Nyaraka</th><th>Taasisi</th><th>Uainishaji</th><th>Maarifa</th><th>Iliongezwa</th><th>Hali</th><th aria-label="Vitendo" /></tr></thead>
              <tbody>
                {filtered.map((document) => (
                  <tr key={document.id}>
                    <td>
                      <a className="document-name" href={`/api/documents/${document.id}/download`}>
                        <span className={`document-icon document-icon--${document.file_type.toLowerCase()}`}><FileIcon type={document.file_type} /><small>{document.file_type}</small></span>
                        <p><strong>{document.name}</strong><span>{formatBytes(document.size_bytes)} · {document.page_count} {document.page_count === 1 ? 'ukurasa' : 'kurasa'}</span></p>
                      </a>
                    </td>
                    <td><span className="table-primary">{document.ministry}</span></td>
                    <td><span className={`classification classification--${document.classification.toLowerCase().replace(/\s+/g, '-')}`}><Shield size={12} /> {document.classification}</span></td>
                    <td><span className="chunk-count"><Sparkles size={13} /> {formatNumber(document.chunk_count)} chunks</span></td>
                    <td><span className="table-primary">{formatDate(document.uploaded_at)}</span></td>
                    <td>{document.status === 'ready' ? <span className="ready-label"><i /> Tayari</span> : document.status === 'error' ? <span className="error-label" title={document.error ?? ''}><i /> Hitilafu</span> : <span className="processing-label"><i /> Inachakata</span>}</td>
                    <td>
                      <div className="row-actions">
                        <a href={`/api/documents/${document.id}/download`} className="icon-button icon-button--small" title="Pakua"><Download size={15} /></a>
                        <button className="icon-button icon-button--small icon-button--danger" onClick={() => setDeleteTarget(document)} title="Ondoa"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="document-grid">
            {filtered.map((document) => (
              <article className="document-card" key={document.id}>
                <div className="document-card__top">
                  <span className={`document-icon document-icon--${document.file_type.toLowerCase()}`}><FileIcon type={document.file_type} /><small>{document.file_type}</small></span>
                  <button className="icon-button icon-button--small" aria-label="Zaidi"><MoreHorizontal size={17} /></button>
                </div>
                <h3>{document.name}</h3>
                <p>{document.ministry}</p>
                <div className="document-card__tags"><span className="classification"><Shield size={11} /> {document.classification}</span><span><Sparkles size={11} /> {document.chunk_count} chunks</span></div>
                <footer><span><CheckCircle2 size={13} /> {document.status === 'ready' ? 'Tayari' : document.status}</span><time>{formatDate(document.uploaded_at, { day: 'numeric', month: 'short' })}</time></footer>
              </article>
            ))}
          </div>
        )}
        {documents.length > 0 && <footer className="library-footer"><span>Inaonyesha {filtered.length} kati ya nyaraka {documents.length}</span><span><Shield size={13} /> Zote zimehifadhiwa ndani ya kifaa</span></footer>}
      </section>

      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={() => void load()} />
      <Modal open={Boolean(deleteTarget)} onClose={() => !deleting && setDeleteTarget(null)} title="Ondoa nyaraka?" eyebrow="Hatua haiwezi kurudishwa" width="460px">
        <div className="delete-confirm">
          <div className="delete-confirm__icon"><Trash2 size={22} /></div>
          <p>Nyaraka <strong>{deleteTarget?.name}</strong>, metadata na vectors zake zote zitaondolewa kwenye kifaa hiki.</p>
          <div className="modal-actions">
            <button className="button button--ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>Ghairi</button>
            <button className="button button--danger" onClick={() => void remove()} disabled={deleting}>{deleting ? <Loader2 className="spin" size={16} /> : <Trash2 size={16} />} Ondoa kabisa</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
