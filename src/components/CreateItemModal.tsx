import { useEffect, useState } from 'react'
import { FileText, FolderKanban, Layers, Sparkles, X } from 'lucide-react'
import type { ItemStatus, ItemType, TrackedItem } from '../types'
import { todayISO } from '../utils/metrics'

interface CreateItemModalProps {
  open: boolean
  initialItem?: TrackedItem | null
  defaultType?: ItemType
  onClose: () => void
  onSave: (payload: {
    id?: string
    type: ItemType
    title: string
    summary: string
    venue: string
    advisor: string
    status: ItemStatus
    currentFocus: string
    startDate: string
    targetDate: string
    link: string
    templateMode: 'template' | 'empty'
  }) => void
}

export function CreateItemModal({
  open,
  initialItem,
  defaultType = 'makale',
  onClose,
  onSave,
}: CreateItemModalProps) {
  const [type, setType] = useState<ItemType>(defaultType)
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [venue, setVenue] = useState('')
  const [advisor, setAdvisor] = useState('')
  const [status, setStatus] = useState<ItemStatus>('aktif')
  const [currentFocus, setCurrentFocus] = useState('')
  const [startDate, setStartDate] = useState(todayISO())
  const [targetDate, setTargetDate] = useState('')
  const [link, setLink] = useState('')
  const [templateMode, setTemplateMode] = useState<'template' | 'empty'>('template')

  useEffect(() => {
    if (!open) return
    if (initialItem) {
      setType(initialItem.type)
      setTitle(initialItem.title)
      setSummary(initialItem.summary)
      setVenue(initialItem.venue)
      setAdvisor(initialItem.advisor)
      setStatus(initialItem.status)
      setCurrentFocus(initialItem.currentFocus)
      setStartDate(initialItem.startDate)
      setTargetDate(initialItem.targetDate)
      setLink(initialItem.link ?? '')
      setTemplateMode('empty')
    } else {
      setType(defaultType)
      setTitle('')
      setSummary('')
      setVenue('')
      setAdvisor('')
      setStatus('aktif')
      setCurrentFocus('')
      setStartDate(todayISO())
      setTargetDate('')
      setLink('')
      setTemplateMode('template')
    }
  }, [open, initialItem, defaultType])

  if (!open) return null

  const isEditing = Boolean(initialItem)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    onSave({
      id: initialItem?.id,
      type,
      title: title.trim(),
      summary: isEditing ? summary.trim() : '',
      venue: isEditing ? venue.trim() : '',
      advisor: isEditing ? advisor.trim() : '',
      status: isEditing ? status : 'aktif',
      currentFocus: isEditing ? currentFocus.trim() : '',
      startDate: isEditing ? startDate : todayISO(),
      targetDate: targetDate,
      link: isEditing ? link.trim() : '',
      templateMode,
    })
    onClose()
  }

  return (
    <div
      className="fey-overlay fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="fey-card w-full max-w-[500px] max-h-[90vh] overflow-y-auto p-5 sm:p-6 md:p-7 animate-in my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="fey-heading text-[22px] text-white">
              {isEditing ? 'Çalışmayı düzenle.' : 'Yeni çalışma oluştur.'}
            </h2>
            <p className="text-[12.5px] text-[#868f97] mt-1">
              {isEditing
                ? 'Çalışma bilgilerini güncelleyebilirsin.'
                : 'Başlığı gir ve şablonu seç.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="fey-pill flex h-8 w-8 items-center justify-center border border-white/10 text-[#868f97] hover:text-white hover:border-white/25 cursor-pointer"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Type selector */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setType('makale')}
              className={`flex items-center justify-center gap-2 rounded-[12px] border px-4 py-2.5 text-[13px] font-medium transition cursor-pointer ${
                type === 'makale'
                  ? 'border-[#ffa16c]/60 bg-[#ffa16c]/10 text-white'
                  : 'border-white/[0.08] bg-[#131313] text-[#868f97] hover:text-[#cccccc]'
              }`}
            >
              <FileText className={`h-4 w-4 ${type === 'makale' ? 'text-[#ffa16c]' : ''}`} />
              Makale
            </button>
            <button
              type="button"
              onClick={() => setType('proje')}
              className={`flex items-center justify-center gap-2 rounded-[12px] border px-4 py-2.5 text-[13px] font-medium transition cursor-pointer ${
                type === 'proje'
                  ? 'border-[#479ffa]/60 bg-[#479ffa]/10 text-white'
                  : 'border-white/[0.08] bg-[#131313] text-[#868f97] hover:text-[#cccccc]'
              }`}
            >
              <FolderKanban className={`h-4 w-4 ${type === 'proje' ? 'text-[#479ffa]' : ''}`} />
              Proje
            </button>
          </div>

          {/* Title (required) */}
          <div>
            <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
              Başlık *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'makale'
                  ? 'Örn: Düşük Işıkta Görüntü İyileştirme'
                  : 'Örn: Akıllı Kampüs Enerji İzleme Sistemi'
              }
              className="fey-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          {/* Target date on Create */}
          {!isEditing && (
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                Tahmini Bitiş Tarihi
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                min={todayISO()}
                className="fey-input w-full px-3.5 py-2.5 text-[13px] font-tnum"
              />
              <p className="mt-1 text-[11px] text-[#6f7780]">
                Zaman çizelgesinde bu tarihe göre sayı doğrusu ve süre takibi otomatik çizilir.
              </p>
            </div>
          )}

          {/* Template selector on Create */}
          {!isEditing && (
            <div className="pt-1">
              <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-2">
                Şablon
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTemplateMode('template')}
                  className={`flex items-start gap-2.5 rounded-[12px] border p-3 text-left transition cursor-pointer ${
                    templateMode === 'template'
                      ? 'border-[#4ebe96]/50 bg-[#4ebe96]/10'
                      : 'border-white/[0.08] bg-[#131313] hover:border-white/20'
                  }`}
                >
                  <Sparkles className={`h-4 w-4 shrink-0 mt-0.5 ${templateMode === 'template' ? 'text-[#4ebe96]' : 'text-[#868f97]'}`} />
                  <div>
                    <div className="text-[12.5px] font-medium text-white">Hazır şablon</div>
                    <div className="text-[11px] text-[#868f97] mt-0.5 leading-snug">
                      {type === 'makale'
                        ? '5 dal · Literatür, Materyal, Deney, Sonuç, Gönderim'
                        : '5 dal · 16 proje adımı'}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setTemplateMode('empty')}
                  className={`flex items-start gap-2.5 rounded-[12px] border p-3 text-left transition cursor-pointer ${
                    templateMode === 'empty'
                      ? 'border-white/40 bg-white/[0.06]'
                      : 'border-white/[0.08] bg-[#131313] hover:border-white/20'
                  }`}
                >
                  <Layers className="h-4 w-4 shrink-0 mt-0.5 text-[#868f97]" />
                  <div>
                    <div className="text-[12.5px] font-medium text-white">Boş başlat</div>
                    <div className="text-[11px] text-[#868f97] mt-0.5 leading-snug">
                      Dallarını kendin ekle
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Extra fields only when editing an existing item */}
          {isEditing && (
            <>
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                  Kısa Özet
                </label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Çalışma özeti..."
                  className="fey-input w-full px-3.5 py-2 text-[13px] resize-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                    Danışman / Hoca
                  </label>
                  <input
                    type="text"
                    value={advisor}
                    onChange={(e) => setAdvisor(e.target.value)}
                    placeholder="Prof. Dr. ..."
                    className="fey-input w-full px-3 py-2 text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                    {type === 'makale' ? 'Dergi / Konferans' : 'Destek / Program'}
                  </label>
                  <input
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder={type === 'makale' ? 'Dergi adı...' : 'TÜBİTAK...'}
                    className="fey-input w-full px-3 py-2 text-[13px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                    Başlangıç Tarihi
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="fey-input w-full px-3 py-2 text-[13px] font-tnum"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                    Hedef Tarihi
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="fey-input w-full px-3 py-2 text-[13px] font-tnum"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                    Durum
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ItemStatus)}
                    className="fey-input w-full px-3 py-2 text-[13px]"
                  >
                    <option value="aktif">Devam Ediyor</option>
                    <option value="beklemede">Beklemede</option>
                    <option value="tamamlandi">Tamamlandı</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1.5">
                    Bağlantı
                  </label>
                  <input
                    type="url"
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    placeholder="https://..."
                    className="fey-input w-full px-3 py-2 text-[13px]"
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={onClose}
              className="fey-btn-ghost px-4 py-2 text-[12px] font-medium cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="fey-btn-primary px-5 py-2 text-[12px] font-medium cursor-pointer"
            >
              {isEditing ? 'Değişiklikleri Kaydet' : 'Oluştur'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
