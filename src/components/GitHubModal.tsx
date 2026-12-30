import { useRef, useState } from 'react'
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Download,
  ExternalLink,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react'
import type { GitHubConfig, GitHubUser, TrackerDatabase } from '../types'
import { downloadJson } from '../utils/metrics'

interface GitHubModalProps {
  open: boolean
  onClose: () => void
  config: GitHubConfig
  user: GitHubUser | null
  syncState: 'idle' | 'syncing' | 'synced' | 'error'
  syncMessage: string
  db: TrackerDatabase
  onConnect: (token: string, nextConfig: GitHubConfig) => Promise<void>
  onDisconnect: () => void
  onPull: () => Promise<void>
  onPush: () => Promise<void>
  onUpdateConfig: (partial: Partial<GitHubConfig>) => void
  onImportDb: (db: TrackerDatabase) => void
}

export function GitHubModal({
  open,
  onClose,
  config,
  user,
  syncState,
  syncMessage,
  db,
  onConnect,
  onDisconnect,
  onPull,
  onPush,
  onUpdateConfig,
  onImportDb,
}: GitHubModalProps) {
  const [tokenInput, setTokenInput] = useState(config.token)
  const [owner, setOwner] = useState(config.owner)
  const [repo, setRepo] = useState(config.repo)
  const [branch, setBranch] = useState(config.branch)
  const [path, setPath] = useState(config.path)
  const [showGuide, setShowGuide] = useState(!user)
  const [localError, setLocalError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  if (!open) return null

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLocalError('')
    if (!tokenInput.trim()) {
      setLocalError('Lütfen bir GitHub Personal Access Token girin.')
      return
    }
    setBusy(true)
    try {
      await onConnect(tokenInput.trim(), {
        ...config,
        token: tokenInput.trim(),
        owner: owner.trim(),
        repo: repo.trim(),
        branch: branch.trim() || 'main',
        path: path.trim() || 'data/tracker.json',
      })
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Bağlantı başarısız oldu.')
    } finally {
      setBusy(false)
    }
  }

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as TrackerDatabase
        if (!Array.isArray(parsed.items)) {
          throw new Error('Geçersiz yedek dosyası formatı.')
        }
        onImportDb(parsed)
        setLocalError('')
      } catch {
        setLocalError('JSON dosyası okunamadı. Lütfen geçerli bir takip yedeği seçin.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div
      className="fey-overlay fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="fey-card w-full max-w-[560px] p-6 md:p-7 animate-in my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="fey-heading text-[24px] text-white">
              GitHub <span className="text-[#479ffa]">bağlantısı</span>.
            </h2>
            <p className="text-[13px] text-[#868f97] mt-1">
              GitHub hesabınla giriş yap ve verilerini hocanla ortak repoda canlı senkronize et.
            </p>
          </div>
          <button
            onClick={onClose}
            className="fey-pill flex h-8 w-8 items-center justify-center border border-white/10 text-[#868f97] hover:text-white cursor-pointer"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Connected User Banner */}
        {user && (
          <div className="fey-well flex items-center justify-between gap-3 p-3.5 mb-5">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={user.avatar_url}
                alt={user.login}
                className="h-10 w-10 rounded-full border border-white/15 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[14px] font-semibold text-white truncate">
                  {user.name || user.login}
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#4ebe96] shrink-0" />
                </div>
                <a
                  href={user.html_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#868f97] hover:text-[#479ffa]"
                >
                  @{user.login}
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
            </div>
            <button
              onClick={onDisconnect}
              className="fey-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-[11px] text-[#ffa16c] border-[#ffa16c]/30 hover:border-[#ffa16c]/60 cursor-pointer"
            >
              <LogOut className="h-3 w-3" />
              Çıkış
            </button>
          </div>
        )}

        {/* Sync Form */}
        <form onSubmit={handleLogin} className="space-y-3.5">
          {!user && (
            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                <KeyRound className="h-3 w-3 text-[#479ffa]" />
                GitHub Personal Access Token
              </label>
              <input
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="ghp_... veya github_pat_..."
                className="fey-input w-full px-3.5 py-2.5 text-[13px] font-mono"
              />
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#6f7780]">
                <ShieldCheck className="h-3 w-3 text-[#4ebe96]" />
                Token yalnızca tarayıcında (`localStorage`) saklanır, sunucuya gönderilmez.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                Repo Sahibi (Owner)
              </label>
              <input
                type="text"
                value={owner}
                onChange={(e) => {
                  setOwner(e.target.value)
                  if (user) onUpdateConfig({ owner: e.target.value })
                }}
                placeholder="fatihc07"
                className="fey-input w-full px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                Repo Adı
              </label>
              <input
                type="text"
                value={repo}
                onChange={(e) => {
                  setRepo(e.target.value)
                  if (user) onUpdateConfig({ repo: e.target.value })
                }}
                placeholder="TAKIP"
                className="fey-input w-full px-3 py-2 text-[13px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                Branch
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => {
                  setBranch(e.target.value)
                  if (user) onUpdateConfig({ branch: e.target.value })
                }}
                placeholder="main"
                className="fey-input w-full px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                Veri Dosyası Yolu
              </label>
              <input
                type="text"
                value={path}
                onChange={(e) => {
                  setPath(e.target.value)
                  if (user) onUpdateConfig({ path: e.target.value })
                }}
                placeholder="data/tracker.json"
                className="fey-input w-full px-3 py-2 text-[13px]"
              />
            </div>
          </div>

          {user && (
            <label className="flex items-center justify-between gap-3 rounded-[10px] border border-white/[0.08] bg-[#131313] px-3.5 py-2.5 cursor-pointer">
              <div>
                <div className="text-[12px] font-medium text-white">Otomatik senkronizasyon</div>
                <div className="text-[11px] text-[#868f97]">
                  Bir görev tiklediğinde veya not eklediğinde GitHub’a otomatik kaydet.
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.autoSync}
                onChange={(e) => onUpdateConfig({ autoSync: e.target.checked })}
                className="h-4 w-4 accent-[#4ebe96]"
              />
            </label>
          )}

          {/* Status / Error Feedback */}
          {(localError || syncMessage) && (
            <div
              className={`rounded-[10px] border px-3.5 py-2.5 text-[12px] ${
                localError || syncState === 'error'
                  ? 'border-[#ffa16c]/40 bg-[#ffa16c]/10 text-[#ffa16c]'
                  : syncState === 'synced'
                  ? 'border-[#4ebe96]/40 bg-[#4ebe96]/10 text-[#4ebe96]'
                  : 'border-white/10 bg-[#131313] text-[#cccccc]'
              }`}
            >
              {localError || syncMessage}
            </div>
          )}

          {/* Main actions */}
          {!user ? (
            <button
              type="submit"
              disabled={busy}
              className="fey-btn-primary w-full flex items-center justify-center gap-2 py-2.5 text-[13px] font-medium cursor-pointer disabled:opacity-60"
            >
              {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              {busy ? 'Doğrulanıyor...' : 'GitHub ile Giriş Yap & Bağlan'}
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void onPull()}
                disabled={syncState === 'syncing'}
                className="fey-btn-ghost flex items-center justify-center gap-2 py-2.5 text-[12px] font-medium cursor-pointer"
              >
                <CloudDownload className="h-4 w-4 text-[#479ffa]" />
                GitHub’dan Çek
              </button>
              <button
                type="button"
                onClick={() => void onPush()}
                disabled={syncState === 'syncing'}
                className="fey-btn-primary flex items-center justify-center gap-2 py-2.5 text-[12px] font-medium cursor-pointer"
              >
                <CloudUpload className="h-4 w-4 text-[#4ebe96]" />
                GitHub’a Kaydet
              </button>
            </div>
          )}
        </form>

        {/* 3-step guide */}
        <div className="mt-5 pt-4 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="text-[12px] font-medium text-[#cccccc] hover:text-white cursor-pointer"
          >
            {showGuide ? '▾' : '▸'} Hoca ve sen token’ı 30 saniyede nasıl alırsınız?
          </button>
          {showGuide && (
            <ol className="mt-2.5 space-y-1.5 text-[12px] text-[#868f97] list-decimal list-inside leading-relaxed">
              <li>
                <a
                  href="https://github.com/settings/tokens/new?description=Takip+Paneli&scopes=repo"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#479ffa] hover:underline"
                >
                  GitHub Token oluşturma sayfasını
                </a>{' '}
                aç (classic token, yalnızca <code className="text-[#cccccc]">repo</code> yetkisi yeterli).
              </li>
              <li>
                Token’ı kopyalayıp yukarıdaki alana yapıştır ve <strong className="text-white">Giriş Yap</strong>’a tıkla.
              </li>
              <li>
                Hocanı repona <em>Collaborator</em> olarak eklediğinde aynı repoya girip aynı tikleri ve notları canlı güncelleyebilir.
              </li>
            </ol>
          )}
        </div>

        {/* Local Backup */}
        <div className="mt-4 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[#6f7780]">Çevrimdışı yedekleme</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadJson(db)}
              className="fey-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-[11px] cursor-pointer"
            >
              <Download className="h-3 w-3" />
              JSON İndir
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="fey-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-[11px] cursor-pointer"
            >
              <Upload className="h-3 w-3" />
              JSON Yükle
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
    </div>
  )
}
