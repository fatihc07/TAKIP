import { useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderKanban,
  GitBranch,
  MessageSquareText,
  Pencil,
  Plus,
  Trash2,
  User,
} from 'lucide-react'
import type { ItemStatus, OwnerRole, Priority, TaskItem, TrackedItem } from '../types'
import {
  calcBranchProgress,
  calcItemProgress,
  daysRemaining,
  formatDateTimeTR,
  formatDateTR,
  todayISO,
} from '../utils/metrics'

interface DetailViewProps {
  item: TrackedItem
  actorName: string
  onBack: () => void
  onEditItem: () => void
  onDeleteItem: () => void
  onChangeStatus: (status: ItemStatus) => void
  onUpdateCurrentFocus: (focus: string) => void
  // Branches
  onAddBranch: (title: string, description: string, owner: OwnerRole) => void
  onDeleteBranch: (branchId: string) => void
  onToggleBranchCollapse: (branchId: string) => void
  // Tasks
  onAddTask: (branchId: string, title: string, owner: OwnerRole, priority: Priority, dueDate?: string) => void
  onToggleTask: (branchId: string, taskId: string) => void
  onDeleteTask: (branchId: string, taskId: string) => void
  // SubTasks
  onAddSubTask: (branchId: string, taskId: string, title: string) => void
  onToggleSubTask: (branchId: string, taskId: string, subTaskId: string) => void
  onDeleteSubTask: (branchId: string, taskId: string, subTaskId: string) => void
  // Needs
  onAddNeed: (text: string, owner: OwnerRole) => void
  onToggleNeed: (needId: string) => void
  onDeleteNeed: (needId: string) => void
  // Meeting notes
  onAddNote: (topic: string, decisions: string, date: string) => void
  onDeleteNote: (noteId: string) => void
}

const PRIORITY_DOT: Record<Priority, string> = {
  normal: 'bg-[#525252]',
  yuksek: 'bg-[#479ffa]',
  kritik: 'bg-[#ffa16c]',
}

const OWNER_OPTIONS: OwnerRole[] = ['Sen', 'Hoca', 'Ortak']

export function DetailView({
  item,
  onBack,
  onEditItem,
  onDeleteItem,
  onChangeStatus,
  onUpdateCurrentFocus,
  onAddBranch,
  onDeleteBranch,
  onToggleBranchCollapse,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddSubTask,
  onToggleSubTask,
  onDeleteSubTask,
  onAddNeed,
  onToggleNeed,
  onDeleteNeed,
  onAddNote,
  onDeleteNote,
}: DetailViewProps) {
  const progress = calcItemProgress(item)
  const remaining = daysRemaining(item.targetDate)
  const openNeeds = item.needs.filter((n) => !n.resolved)

  // Local UI state for quick forms
  const [editingFocus, setEditingFocus] = useState(false)
  const [focusDraft, setFocusDraft] = useState(item.currentFocus)

  const [showNewBranch, setShowNewBranch] = useState(false)
  const [branchTitle, setBranchTitle] = useState('')
  const [branchDesc, setBranchDesc] = useState('')
  const [branchOwner, setBranchOwner] = useState<OwnerRole>('Ortak')

  const [taskInputs, setTaskInputs] = useState<Record<string, string>>({})
  const [taskOwners, setTaskOwners] = useState<Record<string, OwnerRole>>({})
  const [taskPriorities, setTaskPriorities] = useState<Record<string, Priority>>({})
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null)
  const [subTaskInputs, setSubTaskInputs] = useState<Record<string, string>>({})

  const [needText, setNeedText] = useState('')
  const [needOwner, setNeedOwner] = useState<OwnerRole>('Hoca')

  const [showNoteForm, setShowNoteForm] = useState(false)
  const [noteTopic, setNoteTopic] = useState('')
  const [noteDecisions, setNoteDecisions] = useState('')
  const [noteDate, setNoteDate] = useState(todayISO())

  const submitBranch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!branchTitle.trim()) return
    onAddBranch(branchTitle.trim(), branchDesc.trim(), branchOwner)
    setBranchTitle('')
    setBranchDesc('')
    setBranchOwner('Ortak')
    setShowNewBranch(false)
  }

  const submitTask = (branchId: string) => {
    const val = (taskInputs[branchId] ?? '').trim()
    if (!val) return
    onAddTask(
      branchId,
      val,
      taskOwners[branchId] ?? 'Sen',
      taskPriorities[branchId] ?? 'normal'
    )
    setTaskInputs((prev) => ({ ...prev, [branchId]: '' }))
  }

  const submitNeed = (e: React.FormEvent) => {
    e.preventDefault()
    if (!needText.trim()) return
    onAddNeed(needText.trim(), needOwner)
    setNeedText('')
  }

  const submitNote = (e: React.FormEvent) => {
    e.preventDefault()
    if (!noteTopic.trim() || !noteDecisions.trim()) return
    onAddNote(noteTopic.trim(), noteDecisions.trim(), noteDate)
    setNoteTopic('')
    setNoteDecisions('')
    setNoteDate(todayISO())
    setShowNoteForm(false)
  }

  const handleSaveFocus = () => {
    onUpdateCurrentFocus(focusDraft.trim())
    setEditingFocus(false)
  }

  return (
    <div className="animate-in space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="fey-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Tüm Çalışmalar
        </button>

        <div className="flex items-center gap-2">
          <select
            value={item.status}
            onChange={(e) => onChangeStatus(e.target.value as ItemStatus)}
            className="fey-input px-3 py-1.5 text-[12px] font-medium rounded-full cursor-pointer"
          >
            <option value="aktif">● Devam Ediyor</option>
            <option value="beklemede">● Beklemede</option>
            <option value="tamamlandi">● Tamamlandı</option>
          </select>
          <button
            onClick={onEditItem}
            className="fey-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] cursor-pointer"
            title="Düzenle"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Düzenle</span>
          </button>
          <button
            onClick={() => {
              if (window.confirm(`"${item.title}" çalışmasını silmek istediğine emin misin?`)) {
                onDeleteItem()
              }
            }}
            className="fey-btn-ghost inline-flex items-center justify-center p-2 text-[#868f97] hover:text-[#ffa16c] hover:border-[#ffa16c]/40 cursor-pointer"
            title="Sil"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Hero Detail Card */}
      <section className="fey-card p-6 md:p-8">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="fey-pill inline-flex items-center gap-1.5 border border-white/[0.12] bg-[#131313] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#cccccc]">
                {item.type === 'makale' ? (
                  <FileText className="h-3 w-3 text-[#ffa16c]" />
                ) : (
                  <FolderKanban className="h-3 w-3 text-[#479ffa]" />
                )}
                {item.type === 'makale' ? 'Makale' : 'Proje'}
              </span>
              {item.venue && (
                <span className="fey-pill border border-white/[0.08] px-2.5 py-1 text-[11px] text-[#868f97]">
                  {item.venue}
                </span>
              )}
              {item.link && (
                <a
                  href={item.link}
                  target="_blank"
                  rel="noreferrer"
                  className="fey-pill inline-flex items-center gap-1 border border-white/[0.1] px-2.5 py-1 text-[11px] text-[#479ffa] hover:border-[#479ffa]/40"
                >
                  Dış Bağlantı
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>

            <h1 className="fey-display text-[30px] md:text-[40px] text-white mb-2.5">
              {item.title}
            </h1>
            {item.summary && (
              <p className="text-[14px] leading-relaxed text-[#868f97] max-w-[680px]">
                {item.summary}
              </p>
            )}

            {/* Inline "Şu an neredeyiz?" */}
            <div className="mt-5 f-well rounded-[12px] border border-white/[0.08] bg-[#131313] p-3.5 max-w-[680px]">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#ffa16c]">
                  Şu An Neredeyiz?
                </span>
                {!editingFocus && (
                  <button
                    onClick={() => {
                      setFocusDraft(item.currentFocus)
                      setEditingFocus(true)
                    }}
                    className="text-[11px] text-[#868f97] hover:text-white cursor-pointer"
                  >
                    Düzenle
                  </button>
                )}
              </div>
              {editingFocus ? (
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="text"
                    autoFocus
                    value={focusDraft}
                    onChange={(e) => setFocusDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveFocus()}
                    placeholder="Örn: Deneyler tamam, hoca yorumları bekleniyor..."
                    className="fey-input flex-1 px-3 py-1.5 text-[13px]"
                  />
                  <button
                    onClick={handleSaveFocus}
                    className="fey-btn-primary px-3 py-1.5 text-[11px] cursor-pointer"
                  >
                    Kaydet
                  </button>
                </div>
              ) : (
                <p className="text-[13px] text-[#e6e6e6]">
                  {item.currentFocus || 'Henüz güncel aşama özeti yazılmadı.'}
                </p>
              )}
            </div>
          </div>

          {/* Big Terminal Progress Block */}
          <div className="lg:text-right shrink-0 lg:min-w-[210px] rounded-[14px] border border-white/[0.08] bg-[#131313] p-5">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#868f97] mb-1">
              Tamamlanma Oranı
            </div>
            <div className="font-tnum text-[52px] font-bold leading-none tracking-[-0.07em] text-white">
              {progress.percent}
              <span className="text-[20px] font-medium text-[#868f97] ml-0.5">%</span>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progress.percent}%`,
                  backgroundColor: progress.percent === 100 ? '#4ebe96' : '#479ffa',
                }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between lg:justify-end gap-3 text-[11px] text-[#868f97] font-tnum">
              <span className="text-[#4ebe96]">{progress.done} bitti</span>
              <span>/</span>
              <span>{progress.total} toplam adım</span>
            </div>
          </div>
        </div>

        {/* Metadata strip */}
        <div className="mt-6 pt-5 border-t border-white/[0.06] flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] text-[#868f97]">
          {item.advisor && (
            <span className="inline-flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-[#525252]" />
              <span className="text-[#cccccc]">{item.advisor}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-tnum">
            <Calendar className="h-3.5 w-3.5 text-[#525252]" />
            Başlangıç: <span className="text-[#cccccc]">{formatDateTR(item.startDate, true)}</span>
          </span>
          {item.targetDate && (
            <span className="inline-flex items-center gap-1.5 font-tnum">
              <Calendar className="h-3.5 w-3.5 text-[#525252]" />
              Hedef: <span className="text-[#cccccc]">{formatDateTR(item.targetDate, true)}</span>
              {remaining !== null && item.status !== 'tamamlandi' && (
                <span className={remaining < 7 ? 'text-[#ffa16c]' : 'text-[#868f97]'}>
                  ({remaining >= 0 ? `${remaining} gün kaldı` : `${Math.abs(remaining)} gün geçti`})
                </span>
              )}
            </span>
          )}
          <span className="ml-auto text-[11px] text-[#6f7780] font-tnum">
            Son güncelleme: {formatDateTimeTR(item.updatedAt)}
          </span>
        </div>
      </section>

      {/* Two-column Context Cards: Ne Lazım? & Ne Konuda Geçtik? */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Needs / Blockers */}
        <section className="fey-card p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-[#ffa16c]" />
              <h2 className="fey-heading text-[16px] text-white">Ne Lazım?</h2>
              <span className="fey-pill bg-[#ffa16c]/15 px-2 py-0.5 text-[10px] font-tnum font-medium text-[#ffa16c]">
                {openNeeds.length} açık
              </span>
            </div>
          </div>

          <div className="space-y-2 flex-1 mb-4 max-h-[260px] overflow-y-auto pr-1">
            {item.needs.length === 0 ? (
              <p className="text-[12px] text-[#6f7780] py-4 text-center">
                Şu an bekleyen bir ihtiyaç veya engel yok.
              </p>
            ) : (
              item.needs.map((need) => (
                <div
                  key={need.id}
                  className="group flex items-start justify-between gap-2.5 rounded-[10px] border border-white/[0.06] bg-[#131313] px-3 py-2.5"
                >
                  <button
                    onClick={() => onToggleNeed(need.id)}
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition cursor-pointer ${
                      need.resolved
                        ? 'border-[#4ebe96] bg-[#4ebe96] text-[#0b0b0b]'
                        : 'border-[#525252] hover:border-[#ffa16c]'
                    }`}
                  >
                    {need.resolved && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-[12.5px] leading-snug ${
                        need.resolved ? 'line-through text-[#6f7780]' : 'text-[#e6e6e6]'
                      }`}
                    >
                      {need.text}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-[#868f97]">
                      <span>{need.owner}</span>
                      <span>·</span>
                      <span className="font-tnum">
                        {need.resolved && need.resolvedAt
                          ? `Çözüldü: ${formatDateTR(need.resolvedAt)}`
                          : formatDateTR(need.createdAt)}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => onDeleteNeed(need.id)}
                    className="opacity-0 group-hover:opacity-100 text-[#6f7780] hover:text-[#ffa16c] cursor-pointer transition"
                    title="Sil"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={submitNeed} className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
            <input
              type="text"
              value={needText}
              onChange={(e) => setNeedText(e.target.value)}
              placeholder="Eksik belge, veri, hoca onayı ekle..."
              className="fey-input flex-1 px-3 py-1.5 text-[12px]"
            />
            <select
              value={needOwner}
              onChange={(e) => setNeedOwner(e.target.value as OwnerRole)}
              className="fey-input px-2 py-1.5 text-[11px]"
            >
              {OWNER_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
            <button
              type="submit"
              className="fey-btn-ghost px-3 py-1.5 text-[12px] cursor-pointer hover:text-white"
            >
              Ekle
            </button>
          </form>
        </section>

        {/* Meeting Notes / Decisions ("Ne Konuda Geçtik?") */}
        <section className="fey-card p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-[#479ffa]" />
              <h2 className="fey-heading text-[16px] text-white">Ne Konuda Geçtik?</h2>
              <span className="fey-pill bg-white/[0.06] px-2 py-0.5 text-[10px] font-tnum text-[#868f97]">
                {item.notes.length} not
              </span>
            </div>
            <button
              onClick={() => setShowNoteForm((v) => !v)}
              className="fey-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-[11px] cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Not Ekle
            </button>
          </div>

          {showNoteForm && (
            <form
              onSubmit={submitNote}
              className="mb-3 rounded-[10px] border border-[#479ffa]/30 bg-[#131313] p-3 space-y-2"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={noteTopic}
                  onChange={(e) => setNoteTopic(e.target.value)}
                  placeholder="Görüşme konusu (örn: Yöntem Revizyonu)"
                  className="fey-input flex-1 px-3 py-1.5 text-[12px]"
                />
                <input
                  type="date"
                  value={noteDate}
                  onChange={(e) => setNoteDate(e.target.value)}
                  className="fey-input px-2 py-1.5 text-[11px] font-tnum"
                />
              </div>
              <textarea
                rows={2}
                required
                value={noteDecisions}
                onChange={(e) => setNoteDecisions(e.target.value)}
                placeholder="Alınan kararlar ve bir sonraki görüşmeye kadar yapılacaklar..."
                className="fey-input w-full px-3 py-1.5 text-[12px] resize-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNoteForm(false)}
                  className="text-[11px] text-[#868f97] hover:text-white px-2 py-1 cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="fey-btn-primary px-3 py-1 text-[11px] cursor-pointer"
                >
                  Notu Kaydet
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5 flex-1 max-h-[260px] overflow-y-auto pr-1">
            {item.notes.length === 0 ? (
              <p className="text-[12px] text-[#6f7780] py-4 text-center">
                Henüz toplantı notu eklenmedi. Hoca ile konuşulanları buraya kaydet.
              </p>
            ) : (
              item.notes.map((note) => (
                <article
                  key={note.id}
                  className="group rounded-[10px] border border-white/[0.06] bg-[#131313] p-3"
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="min-w-0">
                      <span className="text-[12.5px] font-semibold text-white">{note.topic}</span>
                      <span className="ml-2 text-[10px] font-tnum text-[#868f97]">
                        {formatDateTR(note.date, true)}
                      </span>
                    </div>
                    <button
                      onClick={() => onDeleteNote(note.id)}
                      className="opacity-0 group-hover:opacity-100 text-[#6f7780] hover:text-[#ffa16c] cursor-pointer transition"
                      title="Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-[12px] leading-relaxed text-[#cccccc]">{note.decisions}</p>
                  <div className="mt-1.5 text-[10px] text-[#6f7780]">— {note.author}</div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Process Branches Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2.5">
          <GitBranch className="h-4 w-4 text-[#4ebe96]" />
          <h2 className="fey-heading text-[22px] text-white">Süreçler ve Dallar</h2>
          <span className="fey-pill bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-tnum text-[#868f97]">
            {item.branches.length} dal
          </span>
        </div>
        <button
          onClick={() => setShowNewBranch((v) => !v)}
          className="fey-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-medium cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Yeni Dal Ekle
        </button>
      </div>

      {/* New Branch Inline Form */}
      {showNewBranch && (
        <form onSubmit={submitBranch} className="fey-card p-5 space-y-3 animate-in">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              autoFocus
              value={branchTitle}
              onChange={(e) => setBranchTitle(e.target.value)}
              placeholder="Dal adı (örn: Etik Kurul Süreci)"
              className="fey-input sm:col-span-2 px-3.5 py-2 text-[13px]"
            />
            <select
              value={branchOwner}
              onChange={(e) => setBranchOwner(e.target.value as OwnerRole)}
              className="fey-input px-3 py-2 text-[13px]"
            >
              {OWNER_OPTIONS.map((o) => (
                <option key={o} value={o}>Sorumlu: {o}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={branchDesc}
            onChange={(e) => setBranchDesc(e.target.value)}
            placeholder="Kısa açıklama (opsiyonel)"
            className="fey-input w-full px-3.5 py-2 text-[12.5px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewBranch(false)}
              className="fey-btn-ghost px-3.5 py-1.5 text-[12px] cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              className="fey-btn-primary px-4 py-1.5 text-[12px] cursor-pointer"
            >
              Dalı Oluştur
            </button>
          </div>
        </form>
      )}

      {/* Branches List */}
      <div className="space-y-4">
        {item.branches.length === 0 ? (
          <div className="fey-card p-10 text-center">
            <GitBranch className="mx-auto h-7 w-7 text-[#525252] mb-2.5" />
            <p className="text-[14px] text-[#cccccc]">Bu çalışmada henüz süreç dalı yok.</p>
            <p className="text-[12px] text-[#868f97] mt-1">
              "Yeni Dal Ekle" ile aşamaları (Literatür, Deney, Yazım vb.) oluşturup adımlarını tiklemeye başla.
            </p>
          </div>
        ) : (
          item.branches.map((branch, idx) => {
            const bp = calcBranchProgress(branch)
            const isComplete = bp.total > 0 && bp.done === bp.total
            return (
              <section key={branch.id} className="fey-card overflow-hidden">
                {/* Branch Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-white/[0.015]">
                  <button
                    onClick={() => onToggleBranchCollapse(branch.id)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    {branch.collapsed ? (
                      <ChevronRight className="h-4 w-4 text-[#868f97] shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#868f97] shrink-0" />
                    )}
                    <span className="font-tnum text-[11px] text-[#525252] shrink-0">
                      0{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="fey-heading text-[16px] text-white">{branch.title}</h3>
                        <span className="fey-pill border border-white/[0.08] px-2 py-0.5 text-[10px] text-[#868f97]">
                          {branch.owner}
                        </span>
                        {isComplete && (
                          <span className="fey-pill bg-[#4ebe96]/15 px-2 py-0.5 text-[10px] font-medium text-[#4ebe96]">
                            Tamamlandı
                          </span>
                        )}
                      </div>
                      {branch.description && (
                        <p className="text-[12px] text-[#868f97] mt-0.5 truncate">
                          {branch.description}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="hidden sm:block w-24 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${bp.percent}%`,
                          backgroundColor: isComplete ? '#4ebe96' : '#479ffa',
                        }}
                      />
                    </div>
                    <span className="font-tnum text-[13px] font-semibold text-white min-w-[40px] text-right">
                      {bp.percent}%
                    </span>
                    <span className="font-tnum text-[11px] text-[#868f97] hidden sm:inline">
                      {bp.done}/{bp.total}
                    </span>
                    <button
                      onClick={() => {
                        if (window.confirm(`"${branch.title}" dalını silmek istediğine emin misin?`)) {
                          onDeleteBranch(branch.id)
                        }
                      }}
                      className="text-[#525252] hover:text-[#ffa16c] cursor-pointer transition"
                      title="Dalı sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Branch Tasks */}
                {!branch.collapsed && (
                  <div className="border-t border-white/[0.06]">
                    <div className="divide-y divide-white/[0.05]">
                      {branch.tasks.map((task: TaskItem) => {
                        const isExpanded = expandedTaskId === task.id
                        const subDone = task.subTasks.filter((s) => s.done).length
                        return (
                          <div key={task.id} className="px-5 py-3 hover:bg-white/[0.015] transition">
                            <div className="flex items-start gap-3">
                              {/* Check button */}
                              <button
                                onClick={() => onToggleTask(branch.id, task.id)}
                                className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition cursor-pointer ${
                                  task.done
                                    ? 'border-[#4ebe96] bg-[#4ebe96] text-[#0b0b0b]'
                                    : 'border-[#525252] hover:border-white'
                                }`}
                                aria-label={task.done ? 'Tik kaldır' : 'Tamamlandı olarak işaretle'}
                              >
                                {task.done && <Check className="h-3 w-3 stroke-[3]" />}
                              </button>

                              {/* Content */}
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                                    className={`text-left text-[13.5px] leading-snug cursor-pointer ${
                                      task.done ? 'line-through text-[#6f7780]' : 'text-[#f0f0f0]'
                                    }`}
                                  >
                                    {task.title}
                                  </button>
                                  {task.priority !== 'normal' && !task.done && (
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[task.priority]}`}
                                      title={`Öncelik: ${task.priority}`}
                                    />
                                  )}
                                  {task.subTasks.length > 0 && (
                                    <button
                                      onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                                      className="fey-pill bg-white/[0.06] px-2 py-0.5 text-[10px] font-tnum text-[#868f97] hover:text-white cursor-pointer"
                                    >
                                      {subDone}/{task.subTasks.length} alt dal
                                    </button>
                                  )}
                                </div>

                                {/* Meta row */}
                                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#868f97]">
                                  <span>{task.owner}</span>
                                  {task.dueDate && !task.done && (
                                    <span className="font-tnum inline-flex items-center gap-1">
                                      · Hedef {formatDateTR(task.dueDate)}
                                    </span>
                                  )}
                                  {task.done && task.completedAt && (
                                    <span className="font-tnum text-[#4ebe96]/90">
                                      · ✓ {formatDateTR(task.completedAt)}
                                      {task.completedBy ? ` · @${task.completedBy}` : ''}
                                    </span>
                                  )}
                                  {task.note && (
                                    <span className="text-[#6f7780] truncate max-w-[340px]">
                                      · {task.note}
                                    </span>
                                  )}
                                </div>

                                {/* Sub-tasks expanded */}
                                {isExpanded && (
                                  <div className="mt-3 pl-3 border-l border-white/10 space-y-2">
                                    {task.subTasks.map((sub) => (
                                      <div
                                        key={sub.id}
                                        className="group flex items-center justify-between gap-2 text-[12px]"
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <button
                                            onClick={() => onToggleSubTask(branch.id, task.id, sub.id)}
                                            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition cursor-pointer ${
                                              sub.done
                                                ? 'border-[#4ebe96] bg-[#4ebe96] text-[#0b0b0b]'
                                                : 'border-[#525252] hover:border-white'
                                            }`}
                                          >
                                            {sub.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                                          </button>
                                          <span
                                            className={
                                              sub.done ? 'line-through text-[#6f7780]' : 'text-[#cccccc]'
                                            }
                                          >
                                            {sub.title}
                                          </span>
                                          {sub.done && sub.completedAt && (
                                            <span className="text-[10px] font-tnum text-[#4ebe96]/80">
                                              {formatDateTR(sub.completedAt)}
                                            </span>
                                          )}
                                        </div>
                                        <button
                                          onClick={() => onDeleteSubTask(branch.id, task.id, sub.id)}
                                          className="opacity-0 group-hover:opacity-100 text-[#6f7780] hover:text-[#ffa16c] cursor-pointer"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    ))}
                                    <div className="flex items-center gap-2 pt-1">
                                      <input
                                        type="text"
                                        value={subTaskInputs[task.id] ?? ''}
                                        onChange={(e) =>
                                          setSubTaskInputs((prev) => ({
                                            ...prev,
                                            [task.id]: e.target.value,
                                          }))
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault()
                                            const v = (subTaskInputs[task.id] ?? '').trim()
                                            if (!v) return
                                            onAddSubTask(branch.id, task.id, v)
                                            setSubTaskInputs((prev) => ({ ...prev, [task.id]: '' }))
                                          }
                                        }}
                                        placeholder="+ Alt görev ekle (Enter)"
                                        className="fey-input flex-1 max-w-[360px] px-2.5 py-1 text-[11.5px]"
                                      />
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Task actions */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                                  className="fey-pill px-2 py-0.5 text-[10px] text-[#6f7780] hover:text-white cursor-pointer"
                                  title="Alt görev ekle / aç"
                                >
                                  {isExpanded ? 'Kapat' : '+ Alt'}
                                </button>
                                <button
                                  onClick={() => onDeleteTask(branch.id, task.id)}
                                  className="text-[#525252] hover:text-[#ffa16c] cursor-pointer p-1"
                                  title="Görevi sil"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {/* Inline add task bar */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 px-5 py-3 bg-[#131313]/70 border-t border-white/[0.05]">
                      <Plus className="h-3.5 w-3.5 text-[#525252] shrink-0" />
                      <input
                        type="text"
                        value={taskInputs[branch.id] ?? ''}
                        onChange={(e) =>
                          setTaskInputs((prev) => ({ ...prev, [branch.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            submitTask(branch.id)
                          }
                        }}
                        placeholder="Bu dala yeni görev ekle ve Enter'a bas..."
                        className="flex-1 min-w-[180px] bg-transparent text-[12.5px] text-white placeholder:text-[#6f7780] outline-none"
                      />
                      <select
                        value={taskOwners[branch.id] ?? 'Sen'}
                        onChange={(e) =>
                          setTaskOwners((prev) => ({
                            ...prev,
                            [branch.id]: e.target.value as OwnerRole,
                          }))
                        }
                        className="fey-input px-2 py-1 text-[11px]"
                      >
                        {OWNER_OPTIONS.map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </select>
                      <select
                        value={taskPriorities[branch.id] ?? 'normal'}
                        onChange={(e) =>
                          setTaskPriorities((prev) => ({
                            ...prev,
                            [branch.id]: e.target.value as Priority,
                          }))
                        }
                        className="fey-input px-2 py-1 text-[11px]"
                      >
                        <option value="normal">Normal</option>
                        <option value="yuksek">Yüksek</option>
                        <option value="kritik">Kritik</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => submitTask(branch.id)}
                        className="fey-btn-ghost px-3 py-1 text-[11px] font-medium cursor-pointer"
                      >
                        Ekle
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )
          })
        )}
      </div>
    </div>
  )
}
