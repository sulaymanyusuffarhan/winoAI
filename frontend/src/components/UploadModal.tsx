import { CheckCircle2, FileSpreadsheet, FileText, Loader2, ShieldCheck, UploadCloud, X } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { api, ApiError } from '../lib/api'
import { formatBytes } from '../lib/format'
import { useToast } from './Toast'
import { Modal } from './ui'

const ACCEPTED = ['.pdf', '.docx', '.txt', '.md', '.csv', '.xlsx']

export function UploadModal({ open, onClose, onUploaded }: { open: boolean; onClose: () => void; onUploaded: () => void }) {
  const [files, setFiles] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const [classification, setClassification] = useState('Ndani')
  const [ministry, setMinistry] = useState('')
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { showToast } = useToast()

  const addFiles = (incoming: File[]) => {
    const accepted = incoming.filter((file) => ACCEPTED.some((extension) => file.name.toLowerCase().endsWith(extension)))
    const unique = accepted.filter((file) => !files.some((existing) => existing.name === file.name && existing.size === file.size))
    setFiles((current) => [...current, ...unique].slice(0, 12))
    if (accepted.length !== incoming.length) showToast('Baadhi ya mafaili hayakuwa katika aina inayokubalika.', 'error')
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    addFiles(Array.from(event.dataTransfer.files))
  }

  const submit = async () => {
    if (!files.length) return
    setUploading(true)
    try {
      const result = await api.uploadDocuments(files, classification, ministry.trim() || 'Haijabainishwa')
      if (result.items.length) showToast(`Nyaraka ${result.items.length} zimehifadhiwa na kuorodheshwa.`, 'success')
      result.errors.forEach((error) => showToast(`${error.filename}: ${error.error}`, 'error'))
      if (result.items.length) {
        setFiles([])
        setMinistry('')
        onUploaded()
        onClose()
      }
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Upakiaji umeshindwa.', 'error')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Modal open={open} onClose={uploading ? () => undefined : onClose} title="Ongeza nyaraka kwenye Kioo" eyebrow="Ingestion ya ndani" width="660px">
      <div
        className={`upload-dropzone ${dragging ? 'is-dragging' : ''}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => event.key === 'Enter' && inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED.join(',')}
          onChange={(event) => addFiles(Array.from(event.target.files ?? []))}
          hidden
        />
        <div className="upload-dropzone__icon"><UploadCloud size={27} /></div>
        <strong>Buruta mafaili hapa, au bofya kuchagua</strong>
        <span>PDF, DOCX, TXT, MD, CSV au XLSX · hadi 40 MB kila faili</span>
      </div>

      {files.length > 0 && (
        <div className="upload-file-list">
          {files.map((file) => {
            const spreadsheet = /\.(csv|xlsx)$/i.test(file.name)
            const Icon = spreadsheet ? FileSpreadsheet : FileText
            return (
              <div className="upload-file" key={`${file.name}-${file.size}`}>
                <div className={`file-type-icon ${spreadsheet ? 'file-type-icon--sheet' : ''}`}><Icon size={19} /></div>
                <div className="upload-file__copy">
                  <strong>{file.name}</strong>
                  <span>{formatBytes(file.size)} · tayari kuchakatwa</span>
                </div>
                <CheckCircle2 className="upload-file__check" size={18} />
                <button onClick={() => setFiles((current) => current.filter((item) => item !== file))} aria-label={`Ondoa ${file.name}`}>
                  <X size={17} />
                </button>
              </div>
            )
          })}
        </div>
      )}

      <div className="form-grid form-grid--two">
        <label className="field">
          <span>Wizara / taasisi</span>
          <input value={ministry} onChange={(event) => setMinistry(event.target.value)} placeholder="Mf. Wizara ya Afya" />
        </label>
        <label className="field">
          <span>Uainishaji wa usalama</span>
          <select value={classification} onChange={(event) => setClassification(event.target.value)}>
            <option>Wazi</option>
            <option>Ndani</option>
            <option>Siri</option>
            <option>Siri Kuu</option>
          </select>
        </label>
      </div>

      <div className="local-assurance">
        <ShieldCheck size={18} />
        <p><strong>Uchakataji wa ndani pekee.</strong> Faili litasomwa, kugawanywa kisemantiki na kuwekwa Qdrant kwenye kifaa hiki.</p>
      </div>

      <div className="modal-actions">
        <button className="button button--ghost" onClick={onClose} disabled={uploading}>Ghairi</button>
        <button className="button button--primary" onClick={() => void submit()} disabled={!files.length || uploading}>
          {uploading ? <><Loader2 className="spin" size={17} /> Inachakata...</> : <><UploadCloud size={17} /> Pakia na orodhesha</>}
        </button>
      </div>
    </Modal>
  )
}
