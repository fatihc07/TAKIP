import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  History,
  Loader2,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  deleteBackupSnapshot,
  listBackupSnapshots,
  saveBackupSnapshot,
  type BackupSnapshot,
} from '../services/supabase'
import type { TrackerDatabase } from '../types'
import { downloadJson, formatDateTimeTR } from '../utils/metrics'

interface BackupModalProps {
  open: boolean
  onClose: () => void
  db: TrackerDatabase
  actorName: string
  lastBackupAt: string | null
  onBackupCreated: (iso: string) => void
  onRestoreDb: (nextDb: TrackerDatabase, label: string) => void
}

export function BackupModal({
  open,
  onClose,
  db,
  actorName,
  lastBackupAt,
  onBackupCreated,
  onRestoreDb,
}: BackupModalProps) {
  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const list = await listBackupSnapshots(25)
      setSnapshots(list)
      if (list[0]?.created_at) {
        onBackupCreated(list[0].created_at)
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Yedek geçmişi okunamadı.'
      )
    } finally {
      setLoading(false)
    }
  }, [onBackupCreated])

  useEffect(() => {
    if (!open) return
    setMessage('')
    void refresh()
  }, [open, refresh])

  if (!open) return null

  const handleManualSnapshot = async () => {
    setSaving(true)
    setError('')
    setMessage('')
    try {
      await saveBackupSnapshot(db, actorName, `Manuel yedek (${db.items.length} çalışma)`)
      onBackupCreated(new Date().toISOString())
      setMessage('Anlık bulut yedeği alındı.')
      await refresh()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Yedek alınamadı.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleRestoreSnapshot = (snap: BackupSnapshot) => {
    const ok = window.confirm(
      `${formatDateTimeTR(snap.created_at)} tarihli yedeğe geri dönmek istediğine emin misin? Mevcut durum bu yedekle değiştirilecektir.`
    )
    if (!ok) return
    onRestoreDb(snap.data, `${formatDateTimeTR(snap.created_at)} yedeğinden geri yüklendi.`)
    setMessage('Yedek başarıyla geri yüklendi ve ortak veritabanına işlendi.')
  }

  const handleDeleteSnapshot = async (id: string) => {
    if (!window.confirm('Bu yedeği silmek istediğine emin misin?')) return
    try {
      await deleteBackupSnapshot(id)
      setSnapshots((prev) => prev.filter((s) => s.id !== id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yedek silinemedi.')
    }
  }

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as TrackerDatabase
        if (!Array.isArray(parsed.items)) {
          throw new Error('Geçersiz yedek formatı.')
        }
        onRestoreDb(parsed, `"${file.name}" dosyasından geri yüklendi.`)
        setMessage(`"${file.name}" başarıyla geri yüklendi.`)
        setError('')
      } catch {
        setError('JSON dosyası okunamadı. Lütfen geçerli bir takip yedeği seçin.')
      }
    }
    reader.readAsText(file)
  }

  const isMissingTable = error.toLowerCase().includes('tracker_backups') || error.toLowerCase().includes('does not exist') || error.toLowerCase().includes('schema cache')

  return (
    <div
      className="fey-overlay fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="fey-card w-full max-w-[600px] max-h-[90vh] overflow-y-auto p-5 sm:p-6 md:p-7 animate-in my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-white/10 bg-[#131313]">
              <DatabaseBackup className="h-5 w-5 text-[#4ebe96]" />
            </div>
            <div>
              <h2 className="fey-heading text-[22px] text-white">Yedekler ve Geri Yükleme</h2>
              <p className="text-[12.5px] text-[#868f97] mt-0.5">
                Her önemli değişiklik otomatik yedeklenir; istediğin an tek tıkla geri dönebilirsin.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="fey-pill flex h-8 w-8 items-center justify-center border border-white/10 text-[#868f97] hover:text-white cursor-pointer"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Last Backup Status Banner */}
        <div className="rounded-[12px] border border-[#4ebe96]/25 bg-[#4ebe96]/8 px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#4ebe96] font-medium">
              En Son Alınan Yedek
            </div>
            <div className="mt-0.5 text-[13px] font-medium text-white font-tnum">
              {snapshots[0]?.created_at
                ? `${formatDateTimeTR(snapshots[0].created_at)} · @${snapshots[0].created_by || 'sistem'}`
                : lastBackupAt
                ? formatDateTimeTR(lastBackupAt)
                : 'Henüz bulut yedeği alınmadı'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleManualSnapshot()}
            disabled={saving}
            className="fey-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-[11.5px] font-medium cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <DatabaseBackup className="h-3.5 w-3.5 text-[#4ebe96]" />}
            Manuel Yedek Al
          </button>
        </div>

        {/* Local JSON Backup & Restore (Google Drive / Computer) */}
        <div className="rounded-[12px] border border-white/[0.08] bg-[#131313] p-4 mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-white">Bilgisayar / Google Drive Yedeği (JSON)</div>
              <div className="text-[11.5px] text-[#868f97] mt-0.5">
                Tek tıkla indirip Drive’ına saklayabilir veya eski bir dosyayı anında geri yükleyebilirsin.
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadJson(db, `takip-yedek-${new Date().toISOString().slice(0, 10)}.json`)}
                className="fey-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11.5px] font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#4ebe96]" />
                JSON İndir
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="fey-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11.5px] font-medium cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-[#479ffa]" />
                Geri Yükle
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImportFile}
              />
            </div>
          </div>
        </div>

        {/* Feedback */}
        {message && (
          <div className="mb-4 rounded-[10px] border border-[#4ebe96]/35 bg-[#4ebe96]/10 px-3.5 py-2.5 text-[12px] text-[#4ebe96] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}
        {error && (
          <div className="mb-4 rounded-[10px] border border-[#ffa16c]/35 bg-[#ffa16c]/10 px-3.5 py-2.5 text-[12px] text-[#ffa16c] flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {isMissingTable
                ? 'Otomatik bulut yedek tablosu (tracker_backups) Supabase’de henüz oluşturulmadı. schema.sql içindeki SQL kodunu SQL Editor’de çalıştırınca aktif olur.'
                : error}
            </span>
          </div>
        )}

        {/* Cloud Snapshot History */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#cccccc]">
            <History className="h-3.5 w-3.5 text-[#479ffa]" />
            <span>Bulut Yedek Geçmişi (Supabase)</span>
          </div>
          <button
            type="button"
            onClick={() => void handleManualSnapshot()}
            disabled={saving}
            className="fey-btn-ghost inline-flex items-center gap-1.5 px-3 py-1 text-[11px] cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <DatabaseBackup className="h-3 w-3 text-[#4ebe96]" />}
            Şimdi Yedek Al
          </button>
        </div>

        <div className="max-h-[280px] overflow-y-auto rounded-[12px] border border-white/[0.08] bg-[#131313] divide-y divide-white/[0.06]">
          {loading ? (
            <div className="p-8 flex items-center justify-center text-[#868f97] gap-2 text-[12px]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Yedekler yükleniyor...
            </div>
          ) : snapshots.length === 0 ? (
            <div className="p-7 text-center text-[12px] text-[#868f97]">
              Henüz bulut yedeği yok. Bir değişiklik yaptığında veya "Şimdi Yedek Al"a bastığında burada listelenecek.
            </div>
          ) : (
            snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 hover:bg-white/[0.02] transition"
              >
                <div className="min-w-0">
                  <div className="text-[12.5px] text-white truncate">
                    {snap.summary || 'Otomatik yedek'}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#868f97] font-tnum">
                    <span>{formatDateTimeTR(snap.created_at)}</span>
                    <span>·</span>
                    <span className="text-[#479ffa]">@{snap.created_by || 'sistem'}</span>
                    <span>·</span>
                    <span>{snap.data?.items?.length ?? 0} çalışma</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRestoreSnapshot(snap)}
                    className="fey-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-[#4ebe96] border-[#4ebe96]/30 hover:border-[#4ebe96]/60 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Geri Yükle
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSnapshot(snap.id)}
                    className="text-[#6f7780] hover:text-[#ffa16c] p-1 cursor-pointer"
                    title="Yedeği sil"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
