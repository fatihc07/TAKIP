import { useState } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpenCheck,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Folder,
  FolderKanban,
  FolderOpen,
  GitBranch,
  GripVertical,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  User,
} from 'lucide-react'
import { openSignedFile } from '../services/supabase'
import type { BranchFile, ItemStatus, MemberInfo, OwnerRole, Priority, TaskItem, TrackedItem, WordAttachment } from '../types'
import {
  calcBranchProgress,
  calcItemProgress,
  daysRemaining,
  formatDateTimeTR,
  formatDateTR,
  formatFileSize,
  todayISO,
} from '../utils/metrics'

interface DetailViewProps {
  item: TrackedItem
  actorName: string
  members: MemberInfo[]
  onBack: () => void
  onEditItem: () => void
  onDeleteItem: () => void
  onChangeStatus: (status: ItemStatus) => void
  onUpdateCurrentFocus: (focus: string) => void
  // Branches
  onAddBranch: (title: string, description: string, owner: OwnerRole, targetDate?: string) => void
  onUpdateBranchTargetDate: (branchId: string, targetDate: string) => void
  onMoveBranch: (fromIndex: number, toIndex: number) => void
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
  // Word file attachments per task, branch final, and paper final
  onUploadTaskWord: (branchId: string, taskId: string, file: File) => Promise<void>
  onDeleteTaskWord: (branchId: string, taskId: string, attachment: WordAttachment) => Promise<void>
  onUploadBranchFinalWord: (branchId: string, file: File) => Promise<void>
  onDeleteBranchFinalWord: (branchId: string, attachment: WordAttachment) => Promise<void>
  onUploadPaperFinalWord: (file: File) => Promise<void>
  onDeletePaperFinalWord: (attachment: WordAttachment) => Promise<void>
  // Branch folder / bohça (any file: PDF, Word, PPTX, etc.)
  onUploadBranchFile: (branchId: string, file: File, note?: string) => Promise<void>
  onDeleteBranchFile: (branchId: string, file: BranchFile) => Promise<void>
  // Needs
  onAddNeed: (text: string, owner: OwnerRole) => void
  onToggleNeed: (needId: string) => void
  onDeleteNeed: (needId: string) => void
  // Meeting notes
  onAddNote: (topic: string, decisions: string, date: string) => void
  onDeleteNote: (noteId: string) => void
  // Journal workflow
  onSubmitToJournal: (journalName: string, journalInfo: string, date: string, isResubmit: boolean) => void
  onJournalRevision: (branchTitle: string, note: string, date: string) => void
  onJournalPublished: (note: string, date: string) => void
  onJournalRejected: (note: string, date: string) => void
}

const PRIORITY_DOT: Record<Priority, string> = {
  normal: 'bg-[#525252]',
  yuksek: 'bg-[#479ffa]',
  kritik: 'bg-[#ffa16c]',
}

function formatOwnerLabel(owner: string): string {
  if (!owner || owner === 'Ortak') return 'Ortak'
  return owner.startsWith('@') ? owner : `@${owner}`
}

function isLockedByOther(done: boolean, completedBy: string | undefined, actorName: string): boolean {
  if (!done || !completedBy) return false
  return completedBy.toLowerCase() !== actorName.toLowerCase()
}

export function DetailView({
  item,
  actorName,
  members,
  onBack,
  onEditItem,
  onDeleteItem,
  onChangeStatus,
  onUpdateCurrentFocus,
  onAddBranch,
  onUpdateBranchTargetDate,
  onMoveBranch,
  onDeleteBranch,
  onToggleBranchCollapse,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddSubTask,
  onToggleSubTask,
  onDeleteSubTask,
  onUploadTaskWord,
  onDeleteTaskWord,
  onUploadBranchFinalWord,
  onDeleteBranchFinalWord,
  onUploadPaperFinalWord,
  onDeletePaperFinalWord,
  onUploadBranchFile,
  onDeleteBranchFile,
  onAddNeed,
  onToggleNeed,
  onDeleteNeed,
  onSubmitToJournal,
  onJournalRevision,
  onJournalPublished,
  onJournalRejected,
}: DetailViewProps) {
  const progress = calcItemProgress(item)
  const remaining = daysRemaining(item.targetDate)
  const openNeeds = item.needs.filter((n) => !n.resolved)
  const allBranchesDone = progress.total > 0 && progress.done === progress.total
  const journal = item.journal
  const creator = item.createdBy || item.collaborators?.[0] || ''
  const canDeleteItem = !creator || creator.toLowerCase() === actorName.toLowerCase()

  // Build live owner list from real GitHub members (no hardcoded "Sen" / "Hoca")
  const ownerOptions: string[] = Array.from(
    new Set([
      actorName,
      ...members.map((m) => m.login),
      'Ortak',
    ])
  ).filter(Boolean)

  // Local UI state for quick forms
  const [editingFocus, setEditingFocus] = useState(false)
  const [focusDraft, setFocusDraft] = useState(item.currentFocus)

  const [showNewBranch, setShowNewBranch] = useState(false)
  const [branchTitle, setBranchTitle] = useState('')
  const [branchDesc, setBranchDesc] = useState('')
  const [branchOwner, setBranchOwner] = useState<OwnerRole>('Ortak')
  const [branchTargetDate, setBranchTargetDate] = useState('')

  const [taskInputs, setTaskInputs] = useState<Record<string, string>>({})
  const [taskOwners, setTaskOwners] = useState<Record<string, OwnerRole>>({})
  const [taskPriorities, setTaskPriorities] = useState<Record<string, Priority>>({})
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null)
  const [subTaskInputs, setSubTaskInputs] = useState<Record<string, string>>({})
  const [uploadingTaskId, setUploadingTaskId] = useState<string | null>(null)
  const [uploadingBranchFinalId, setUploadingBranchFinalId] = useState<string | null>(null)
  const [uploadingPaperFinal, setUploadingPaperFinal] = useState(false)
  const [openFolderIds, setOpenFolderIds] = useState<Record<string, boolean>>({})
  const [uploadingFolderId, setUploadingFolderId] = useState<string | null>(null)
  const [folderNotes, setFolderNotes] = useState<Record<string, string>>({})
  const [uploadError, setUploadError] = useState('')
  const [dragBranchIdx, setDragBranchIdx] = useState<number | null>(null)
  const [dragOverBranchIdx, setDragOverBranchIdx] = useState<number | null>(null)
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null)
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null)

  const [needText, setNeedText] = useState('')
  const [needOwner, setNeedOwner] = useState<OwnerRole>(actorName)

  // Journal form states
  const [journalName, setJournalName] = useState(journal?.journalName ?? item.venue ?? '')
  const [journalInfo, setJournalInfo] = useState(journal?.journalInfo ?? '')
  const [journalDate, setJournalDate] = useState(todayISO())
  const [showResponsePanel, setShowResponsePanel] = useState(false)
  const [responseAction, setResponseAction] = useState<'revizyon' | 'yayinlandi' | 'reddedildi'>('revizyon')
  const [revisionTitle, setRevisionTitle] = useState(`Revizyon #${(journal?.round ?? 1)}`)
  const [responseNote, setResponseNote] = useState('')
  const [responseDate, setResponseDate] = useState(todayISO())

  const uploadWordDirect = async (branchId: string, taskId: string, file: File) => {
    setUploadError('')
    setUploadingTaskId(taskId)
    try {
      await onUploadTaskWord(branchId, taskId, file)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Word dosyası yüklenemedi.')
    } finally {
      setUploadingTaskId(null)
    }
  }

  const handleSecureDownload = async (storagePath: string, fileName: string) => {
    setUploadError('')
    try {
      await openSignedFile(storagePath, fileName)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Dosya indirilemedi.')
    }
  }

  const handleWordFilePick = async (branchId: string, taskId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    await uploadWordDirect(branchId, taskId, file)
  }

  const uploadFolderDirect = async (branchId: string, file: File) => {
    setUploadError('')
    setUploadingFolderId(branchId)
    try {
      await onUploadBranchFile(branchId, file, folderNotes[branchId])
      setFolderNotes((prev) => ({ ...prev, [branchId]: '' }))
      setOpenFolderIds((prev) => ({ ...prev, [branchId]: true }))
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Dosya klasöre yüklenemedi.')
    } finally {
      setUploadingFolderId(null)
    }
  }

  const handleBranchFinalPick = async (branchId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadError('')
    setUploadingBranchFinalId(branchId)
    try {
      await onUploadBranchFinalWord(branchId, file)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Bölüm final Word dosyası yüklenemedi.')
    } finally {
      setUploadingBranchFinalId(null)
    }
  }

  const handleFolderFilePick = async (branchId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    await uploadFolderDirect(branchId, file)
  }

  const getFileTypeBadge = (name: string): { label: string; cls: string } => {
    const ext = name.split('.').pop()?.toLowerCase() ?? ''
    if (ext === 'pdf') return { label: 'PDF', cls: 'border-[#ffa16c]/40 bg-[#ffa16c]/10 text-[#ffa16c]' }
    if (ext === 'doc' || ext === 'docx' || ext === 'odt') {
      return { label: 'DOC', cls: 'border-[#479ffa]/40 bg-[#479ffa]/10 text-[#479ffa]' }
    }
    if (ext === 'ppt' || ext === 'pptx' || ext === 'key') {
      return { label: 'PPT', cls: 'border-[#ffa16c]/40 bg-[#ffa16c]/10 text-[#ffa16c]' }
    }
    if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') {
      return { label: 'XLS', cls: 'border-[#4ebe96]/40 bg-[#4ebe96]/10 text-[#4ebe96]' }
    }
    if (['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)) {
      return { label: 'IMG', cls: 'border-[#4ebe96]/40 bg-[#4ebe96]/10 text-[#4ebe96]' }
    }
    return { label: (ext || 'FILE').toUpperCase().slice(0, 4), cls: 'border-white/15 bg-white/[0.06] text-[#cccccc]' }
  }

  const handlePaperFinalPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadError('')
    setUploadingPaperFinal(true)
    try {
      await onUploadPaperFinalWord(file)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Final Word dosyası yüklenemedi.')
    } finally {
      setUploadingPaperFinal(false)
    }
  }

  // Collect all Word versions across the paper/project
  const taskWordVersions = item.branches
    .flatMap((b, bIdx) =>
      b.tasks.flatMap((t) =>
        (t.attachments ?? []).map((att) => ({
          ...att,
          kind: 'task' as const,
          badgeLabel: `v${att.versionNumber}`,
          branchId: b.id,
          branchTitle: b.title,
          branchNum: String(bIdx + 1).padStart(2, '0'),
          taskId: t.id,
          taskTitle: t.title,
        }))
      )
    )
    .sort((a, b) => b.versionNumber - a.versionNumber || b.uploadedAt.localeCompare(a.uploadedAt))

  const branchFinalVersions = item.branches
    .map((b, bIdx) =>
      b.finalAttachment
        ? {
            ...b.finalAttachment,
            kind: 'branch_final' as const,
            badgeLabel: `${String(bIdx + 1).padStart(2, '0')} FINAL`,
            branchId: b.id,
            branchTitle: b.title,
            branchNum: String(bIdx + 1).padStart(2, '0'),
            taskId: '',
            taskTitle: 'Bölüm Final Sürümü',
          }
        : null
    )
    .filter((v): v is NonNullable<typeof v> => v !== null)
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))

  const paperFinalVersion = journal?.finalAttachment
    ? {
        ...journal.finalAttachment,
        kind: 'paper_final' as const,
        badgeLabel: 'FINAL',
        branchId: '',
        branchTitle: 'Makale Final',
        branchNum: '',
        taskId: '',
        taskTitle: 'Yayın / Hakem Sonrası Nihai Dosya',
      }
    : null

  const allWordVersions = [
    ...(paperFinalVersion ? [paperFinalVersion] : []),
    ...branchFinalVersions,
    ...taskWordVersions,
  ]

  const submitBranch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!branchTitle.trim()) return
    onAddBranch(branchTitle.trim(), branchDesc.trim(), branchOwner, branchTargetDate || undefined)
    setBranchTitle('')
    setBranchDesc('')
    setBranchOwner('Ortak')
    setBranchTargetDate('')
    setShowNewBranch(false)
  }

  const submitTask = (branchId: string) => {
    const val = (taskInputs[branchId] ?? '').trim()
    if (!val) return
    onAddTask(
      branchId,
      val,
      taskOwners[branchId] ?? actorName,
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

  const handleSaveFocus = () => {
    onUpdateCurrentFocus(focusDraft.trim())
    setEditingFocus(false)
  }

  const handleJournalSubmit = (e: React.FormEvent, isResubmit: boolean) => {
    e.preventDefault()
    if (!journalName.trim()) return
    onSubmitToJournal(journalName.trim(), journalInfo.trim(), journalDate, isResubmit)
    setJournalDate(todayISO())
  }

  const handleResponseSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (responseAction === 'revizyon') {
      onJournalRevision(
        revisionTitle.trim() || `Revizyon #${journal?.round ?? 1}`,
        responseNote.trim(),
        responseDate
      )
      setRevisionTitle(`Revizyon #${(journal?.round ?? 1) + 1}`)
    } else if (responseAction === 'yayinlandi') {
      onJournalPublished(responseNote.trim(), responseDate)
    } else {
      onJournalRejected(responseNote.trim(), responseDate)
      setJournalName('')
      setJournalInfo('')
    }
    setResponseNote('')
    setResponseDate(todayISO())
    setShowResponsePanel(false)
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
          {canDeleteItem ? (
            <button
              onClick={() => {
                if (window.confirm(`"${item.title}" çalışmasını silmek istediğine emin misin?`)) {
                  onDeleteItem()
                }
              }}
              className="fey-btn-ghost inline-flex items-center justify-center p-2 text-[#868f97] hover:text-[#ffa16c] hover:border-[#ffa16c]/40 cursor-pointer"
              title="Çalışmayı sil"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span
              className="fey-pill inline-flex items-center gap-1 border border-white/[0.08] bg-[#131313] px-2.5 py-1.5 text-[11px] text-[#6f7780] cursor-not-allowed"
              title={`Yalnızca oluşturan (@${creator}) bu çalışmayı silebilir.`}
            >
              <Lock className="h-3 w-3" />
              <span className="hidden sm:inline">@{creator}</span>
            </span>
          )}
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
              {(journal?.journalName || item.venue) && (
                <span className="fey-pill border border-white/[0.08] px-2.5 py-1 text-[11px] text-[#868f97]">
                  {journal?.journalName || item.venue}
                </span>
              )}
              {journal?.status === 'bekleniyor' && (
                <span className="fey-pill border border-[#ffa16c]/40 bg-[#ffa16c]/10 px-2.5 py-1 text-[11px] text-[#ffa16c]">
                  Dergiden cevap bekleniyor
                </span>
              )}
              {journal?.status === 'yayinlandi' && (
                <span className="fey-pill border border-[#4ebe96]/40 bg-[#4ebe96]/10 px-2.5 py-1 text-[11px] text-[#4ebe96]">
                  Yayınlandı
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

            <h1 className="fey-display text-[26px] sm:text-[32px] md:text-[40px] text-white mb-2.5 break-words">
              {item.title}
            </h1>
            {item.summary && (
              <p className="text-[14px] leading-relaxed text-[#868f97] max-w-[680px]">
                {item.summary}
              </p>
            )}

            {/* Inline "Şu an neredeyiz?" */}
            <div className="mt-5 rounded-[12px] border border-white/[0.08] bg-[#131313] p-3.5 max-w-[680px]">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#ffa16c]">
                  Güncel Durum Notu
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
                  {item.currentFocus || 'Henüz güncel durum notu yazılmadı.'}
                </p>
              )}
            </div>
          </div>

          {/* Big Terminal Progress Block */}
          <div className="lg:text-right shrink-0 w-full lg:w-auto lg:min-w-[210px] rounded-[14px] border border-white/[0.08] bg-[#131313] p-4 sm:p-5">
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
          <div className="w-full pt-2 border-t border-white/[0.04] flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-[#868f97]">
            <span className="text-[#6f7780]">Son güncelleme:</span>
            <span className="font-tnum text-[#cccccc]">{formatDateTimeTR(item.updatedAt)}</span>
            {item.lastUpdatedBy && (
              <>
                <span className="text-[#525252]">·</span>
                <span className="text-[#479ffa] font-medium">@{item.lastUpdatedBy}</span>
              </>
            )}
            {item.lastUpdateMessage && (
              <>
                <span className="text-[#525252]">·</span>
                <span className="text-[#cccccc]">{item.lastUpdateMessage}</span>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Ne Lazım? (Full-width Card) */}
      <div>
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
              item.needs.map((need) => {
                const locked = isLockedByOther(need.resolved, need.resolvedBy, actorName)
                return (
                  <div
                    key={need.id}
                    className="group flex items-start justify-between gap-2.5 rounded-[10px] border border-white/[0.06] bg-[#131313] px-3 py-2.5"
                  >
                    <button
                      onClick={() => !locked && onToggleNeed(need.id)}
                      disabled={locked}
                      title={
                        locked
                          ? `@${need.resolvedBy} tarafından tamamlandı — değiştirilemez.`
                          : need.resolved
                          ? 'Tiki kaldır'
                          : 'Çözüldü olarak işaretle'
                      }
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                        locked
                          ? 'border-[#4ebe96]/70 bg-[#4ebe96]/70 text-[#0b0b0b] cursor-not-allowed'
                          : need.resolved
                          ? 'border-[#4ebe96] bg-[#4ebe96] text-[#0b0b0b] cursor-pointer'
                          : 'border-[#525252] hover:border-[#ffa16c] cursor-pointer'
                      }`}
                    >
                      {need.resolved && (locked ? <Lock className="h-2.5 w-2.5 stroke-[2.5]" /> : <Check className="h-2.5 w-2.5 stroke-[3]" />)}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-[12.5px] leading-snug ${
                          need.resolved ? 'line-through text-[#6f7780]' : 'text-[#e6e6e6]'
                        }`}
                      >
                        {need.text}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#868f97]">
                        <span>{formatOwnerLabel(need.owner)}</span>
                        <span>·</span>
                        <span className="font-tnum">
                          {need.resolved && need.resolvedAt ? (
                            <span className="text-[#4ebe96]/90">
                              ✓ {formatDateTimeTR(need.resolvedAt)}
                              {need.resolvedBy ? ` · @${need.resolvedBy}` : ''}
                            </span>
                          ) : (
                            formatDateTimeTR(need.createdAt)
                          )}
                        </span>
                      </div>
                    </div>
                    {!locked && (
                      <button
                        onClick={() => onDeleteNeed(need.id)}
                        className="opacity-0 group-hover:opacity-100 text-[#6f7780] hover:text-[#ffa16c] cursor-pointer transition"
                        title="Sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )
              })
            )}
          </div>

          <form onSubmit={submitNeed} className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-white/[0.06]">
            <input
              type="text"
              value={needText}
              onChange={(e) => setNeedText(e.target.value)}
              placeholder="Eksik belge, veri, hoca onayı ekle..."
              className="fey-input flex-1 w-full px-3 py-2 sm:py-1.5 text-[12px]"
            />
            <div className="flex items-center gap-2">
              <select
                value={needOwner}
                onChange={(e) => setNeedOwner(e.target.value as OwnerRole)}
                className="fey-input flex-1 sm:flex-none px-2.5 py-2 sm:py-1.5 text-[11px]"
              >
                {ownerOptions.map((o) => (
                  <option key={o} value={o}>{formatOwnerLabel(o)}</option>
                ))}
              </select>
              <button
                type="submit"
                className="fey-btn-ghost px-4 py-2 sm:px-3 sm:py-1.5 text-[12px] cursor-pointer hover:text-white shrink-0"
              >
                Ekle
              </button>
            </div>
          </form>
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
              {ownerOptions.map((o) => (
                <option key={o} value={o}>Sorumlu: {formatOwnerLabel(o)}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={branchDesc}
              onChange={(e) => setBranchDesc(e.target.value)}
              placeholder="Kısa açıklama (opsiyonel)"
              className="fey-input sm:col-span-2 px-3.5 py-2 text-[12.5px]"
            />
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#868f97] shrink-0">Tahmini:</span>
              <input
                type="date"
                value={branchTargetDate}
                onChange={(e) => setBranchTargetDate(e.target.value)}
                className="fey-input flex-1 px-2.5 py-2 text-[12px] font-tnum"
                title="Tahmini bitirme tarihi"
              />
            </div>
          </div>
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

      {/* Upload error alert */}
      {uploadError && (
        <div className="rounded-[12px] border border-[#ffa16c]/40 bg-[#ffa16c]/10 px-4 py-2.5 text-[12px] text-[#ffa16c] flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {uploadError}
          </span>
          <button
            type="button"
            onClick={() => setUploadError('')}
            className="text-[11px] underline cursor-pointer shrink-0"
          >
            Kapat
          </button>
        </div>
      )}

      {/* Branches List */}
      <div className="space-y-4">
        {item.branches.length === 0 ? (
          <div className="fey-card p-10 text-center">
            <GitBranch className="mx-auto h-7 w-7 text-[#525252] mb-2.5" />
            <p className="text-[14px] text-[#cccccc]">Bu çalışmada henüz süreç dalı yok.</p>
            <p className="text-[12px] text-[#868f97] mt-1">
              "Yeni Dal Ekle" ile aşamaları oluşturup adımlarını tiklemeye başla.
            </p>
          </div>
        ) : (
          item.branches.map((branch, idx) => {
            const bp = calcBranchProgress(branch)
            const isComplete = bp.total > 0 && bp.done === bp.total
            const branchRem = daysRemaining(branch.targetDate)
            return (
              <section
                key={branch.id}
                draggable
                onDragStart={(e) => {
                  // Only start branch drag when not dragging a file from OS
                  if (e.dataTransfer.types.includes('Files')) return
                  setDragBranchIdx(idx)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => {
                  if (dragBranchIdx === null || dragBranchIdx === idx) return
                  e.preventDefault()
                  setDragOverBranchIdx(idx)
                }}
                onDragLeave={() => {
                  if (dragOverBranchIdx === idx) setDragOverBranchIdx(null)
                }}
                onDrop={(e) => {
                  if (dragBranchIdx === null || dragBranchIdx === idx) return
                  e.preventDefault()
                  onMoveBranch(dragBranchIdx, idx)
                  setDragBranchIdx(null)
                  setDragOverBranchIdx(null)
                }}
                onDragEnd={() => {
                  setDragBranchIdx(null)
                  setDragOverBranchIdx(null)
                }}
                className={`fey-card overflow-hidden transition ${
                  dragOverBranchIdx === idx ? 'border-[#479ffa] ring-1 ring-[#479ffa]/40' : ''
                } ${dragBranchIdx === idx ? 'opacity-65' : ''}`}
              >
                {/* Branch Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-white/[0.015]">
                  <button
                    onClick={() => onToggleBranchCollapse(branch.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <GripVertical className="h-3.5 w-3.5 text-[#525252] shrink-0 hidden sm:block cursor-grab" />
                    {branch.collapsed ? (
                      <ChevronRight className="h-4 w-4 text-[#868f97] shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#868f97] shrink-0" />
                    )}
                    <span className="font-tnum text-[11px] text-[#525252] shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="fey-heading text-[16px] text-white">{branch.title}</h3>
                        <span className="fey-pill border border-white/[0.08] px-2 py-0.5 text-[10px] text-[#868f97]">
                          {formatOwnerLabel(branch.owner)}
                        </span>
                        {branch.isRevision && (
                          <span className="fey-pill border border-[#ffa16c]/40 bg-[#ffa16c]/10 px-2 py-0.5 text-[10px] text-[#ffa16c]">
                            Revizyon Alt Süreci
                          </span>
                        )}
                        {isComplete && (
                          <span className="fey-pill bg-[#4ebe96]/15 px-2.5 py-0.5 text-[10px] font-medium text-[#4ebe96] font-tnum inline-flex items-center gap-1">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                            Tamamlandı
                            {branch.completedAt ? ` · ${formatDateTR(branch.completedAt, true)}` : ''}
                            {branch.completedBy ? ` · @${branch.completedBy}` : ''}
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

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 sm:gap-3 w-full sm:w-auto shrink-0 pt-1 sm:pt-0">
                    {/* Branch Folder / Bohça toggle pill */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpenFolderIds((prev) => ({ ...prev, [branch.id]: !prev[branch.id] }))
                      }}
                      className={`fey-pill inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition ${
                        openFolderIds[branch.id]
                          ? 'border-[#479ffa]/60 bg-[#479ffa]/12 text-white'
                          : (branch.folderFiles?.length ?? 0) > 0
                          ? 'border-white/[0.18] bg-[#131313] text-[#e6e6e6] hover:border-white/30'
                          : 'border-white/[0.08] bg-transparent text-[#868f97] hover:text-white'
                      }`}
                      title="Bu dalın dosya klasörünü (bohçasını) aç: PDF, Word, sunum, görsel vb."
                    >
                      {openFolderIds[branch.id] ? (
                        <FolderOpen className="h-3 w-3 text-[#479ffa]" />
                      ) : (
                        <Folder className="h-3 w-3 text-[#ffa16c]" />
                      )}
                      <span>Klasör</span>
                      <span className="font-tnum text-[10px] opacity-80">
                        {branch.folderFiles?.length ?? 0}
                      </span>
                    </button>

                    {/* Branch Final Word badge/upload */}
                    {item.type === 'makale' && (
                      <div className="flex items-center gap-1.5">
                        {branch.finalAttachment ? (
                          <span className="fey-pill inline-flex items-center gap-1.5 border border-[#4ebe96]/40 bg-[#4ebe96]/12 pl-2.5 pr-1.5 py-1 text-[10.5px] text-[#4ebe96]">
                            <button
                              type="button"
                              onClick={() =>
                                void handleSecureDownload(
                                  branch.finalAttachment!.storagePath,
                                  branch.finalAttachment!.name
                                )
                              }
                              className="hover:underline font-medium cursor-pointer"
                              title={branch.finalAttachment.name}
                            >
                              {String(idx + 1).padStart(2, '0')} Final Word
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleSecureDownload(
                                  branch.finalAttachment!.storagePath,
                                  branch.finalAttachment!.name
                                )
                              }
                              className="p-0.5 hover:text-white cursor-pointer"
                              title="Güvenli İndir"
                            >
                              <Download className="h-3 w-3" />
                            </button>
                            {(!branch.finalAttachment.uploadedBy ||
                              branch.finalAttachment.uploadedBy.toLowerCase() === actorName.toLowerCase()) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`"${branch.finalAttachment?.name}" dosyasını silmek istediğine emin misin?`)) {
                                    void onDeleteBranchFinalWord(branch.id, branch.finalAttachment!)
                                  }
                                }}
                                className="p-0.5 text-[#868f97] hover:text-[#ffa16c] cursor-pointer"
                                title="Sil"
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </span>
                        ) : (
                          isComplete && (
                            <label
                              className={`fey-pill inline-flex items-center gap-1 border border-[#4ebe96]/40 bg-[#4ebe96]/10 px-2.5 py-1 text-[10.5px] font-medium text-[#4ebe96] hover:bg-[#4ebe96]/20 cursor-pointer transition ${
                                uploadingBranchFinalId === branch.id ? 'opacity-60 pointer-events-none' : ''
                              }`}
                              title={`Otomatik ad: ${item.title} - ${String(idx + 1).padStart(2, '0')} - FINAL.docx`}
                            >
                              {uploadingBranchFinalId === branch.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <FileUp className="h-3 w-3" />
                              )}
                              <span>{String(idx + 1).padStart(2, '0')} Final Yükle</span>
                              <input
                                type="file"
                                accept=".doc,.docx,.odt,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                className="hidden"
                                onChange={(e) => void handleBranchFinalPick(branch.id, e)}
                              />
                            </label>
                          )
                        )}
                      </div>
                    )}

                    {/* Estimated completion date picker (syncs with Zaman Çizelgesi) */}
                    <label
                      className={`fey-pill flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-tnum cursor-pointer transition ${
                        !isComplete && branchRem !== null && branchRem < 0
                          ? 'border-[#ffa16c]/40 bg-[#ffa16c]/10 text-[#ffa16c]'
                          : branch.targetDate
                          ? 'border-white/[0.12] bg-[#131313] text-[#cccccc]'
                          : 'border-white/[0.08] bg-transparent text-[#6f7780] hover:text-[#cccccc]'
                      }`}
                      title="Tahmini bitirme tarihi (Zaman Çizelgesi ile senkron)"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Calendar className="h-3 w-3 shrink-0" />
                      <input
                        type="date"
                        value={branch.targetDate ?? ''}
                        onChange={(e) => onUpdateBranchTargetDate(branch.id, e.target.value)}
                        className="bg-transparent outline-none text-[11px] font-tnum w-[108px] cursor-pointer"
                      />
                    </label>
                    <div className="hidden sm:block w-20 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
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
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveBranch(idx, idx - 1)}
                        className="p-1 text-[#6f7780] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed transition"
                        title="Yukarı taşı"
                        aria-label="Yukarı taşı"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === item.branches.length - 1}
                        onClick={() => onMoveBranch(idx, idx + 1)}
                        className="p-1 text-[#6f7780] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed transition"
                        title="Aşağı taşı"
                        aria-label="Aşağı taşı"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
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

                {/* Branch Folder / Bohça Panel (PDF, Word, Sunum, Excel, Görsel, vb.) — Drag & Drop enabled */}
                {openFolderIds[branch.id] && (
                  <div
                    onDragOver={(e) => {
                      if (!e.dataTransfer.types.includes('Files')) return
                      e.preventDefault()
                      e.stopPropagation()
                      setDragOverFolderId(branch.id)
                    }}
                    onDragLeave={(e) => {
                      e.stopPropagation()
                      if (dragOverFolderId === branch.id) setDragOverFolderId(null)
                    }}
                    onDrop={(e) => {
                      if (!e.dataTransfer.files?.length) return
                      e.preventDefault()
                      e.stopPropagation()
                      setDragOverFolderId(null)
                      const file = e.dataTransfer.files[0]
                      if (file) void uploadFolderDirect(branch.id, file)
                    }}
                    className={`border-t px-4 sm:px-5 py-4 space-y-3 animate-in transition ${
                      dragOverFolderId === branch.id
                        ? 'border-[#479ffa] bg-[#479ffa]/10 ring-1 ring-inset ring-[#479ffa]/40'
                        : 'border-white/[0.06] bg-[#131313]/90'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 text-[12px] font-medium text-white">
                        <FolderOpen className="h-4 w-4 text-[#ffa16c]" />
                        <span>{branch.title} — Dosya Klasörü</span>
                        <span className="fey-pill bg-white/[0.06] px-2 py-0.5 text-[10px] font-tnum text-[#868f97]">
                          {branch.folderFiles?.length ?? 0} dosya
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={folderNotes[branch.id] ?? ''}
                          onChange={(e) =>
                            setFolderNotes((prev) => ({ ...prev, [branch.id]: e.target.value }))
                          }
                          placeholder="Kısa not (opsiyonel)..."
                          className="fey-input px-2.5 py-1.5 text-[11.5px] sm:w-[190px]"
                        />
                        <label
                          className={`fey-btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-[11.5px] font-medium cursor-pointer shrink-0 ${
                            uploadingFolderId === branch.id ? 'opacity-60 pointer-events-none' : ''
                          }`}
                        >
                          {uploadingFolderId === branch.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#479ffa]" />
                          ) : (
                            <FileUp className="h-3.5 w-3.5 text-[#ffa16c]" />
                          )}
                          <span>Dosya Ekle</span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => void handleFolderFilePick(branch.id, e)}
                          />
                        </label>
                      </div>
                    </div>

                    {!branch.folderFiles || branch.folderFiles.length === 0 ? (
                      <div className="rounded-[10px] border border-dashed border-white/[0.12] px-4 py-4 text-center text-[12px] text-[#868f97]">
                        Bu dalın klasörü boş. PDF, Word, sunum (PPTX), Excel veya görseli buraya <strong>sürükleyip bırakabilir</strong> ya da <strong>Dosya Ekle</strong>’ye basabilirsin.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {branch.folderFiles.map((f) => {
                          const badge = getFileTypeBadge(f.name)
                          const canDeleteFile =
                            !f.uploadedBy ||
                            f.uploadedBy.toLowerCase() === actorName.toLowerCase()
                          return (
                            <div
                              key={f.id}
                              className="flex items-start justify-between gap-2.5 rounded-[10px] border border-white/[0.08] bg-[#191919] px-3 py-2.5"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <span
                                  className={`fey-pill shrink-0 border px-1.5 py-0.5 text-[9.5px] font-tnum font-semibold mt-0.5 ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => void handleSecureDownload(f.storagePath, f.name)}
                                    className="block text-left text-[12.5px] font-medium text-white hover:text-[#479ffa] break-all sm:truncate cursor-pointer max-w-full"
                                    title={f.name}
                                  >
                                    {f.name}
                                  </button>
                                  {f.note && (
                                    <p className="text-[11px] text-[#cccccc] mt-0.5 break-words">
                                      {f.note}
                                    </p>
                                  )}
                                  <div className="mt-0.5 text-[10px] text-[#868f97] font-tnum">
                                    {formatFileSize(f.size)} · {formatDateTimeTR(f.uploadedAt)} · @{f.uploadedBy}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleSecureDownload(f.storagePath, f.name)}
                                  className="p-1 text-[#479ffa] hover:text-white cursor-pointer"
                                  title="Güvenli İndir / Aç"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                                {canDeleteFile && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`"${f.name}" dosyasını klasörden silmek istediğine emin misin?`)) {
                                        void onDeleteBranchFile(branch.id, f)
                                      }
                                    }}
                                    className="p-1 text-[#6f7780] hover:text-[#ffa16c] cursor-pointer"
                                    title="Sil"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Branch Tasks */}
                {!branch.collapsed && (
                  <div className="border-t border-white/[0.06]">
                    <div className="divide-y divide-white/[0.05]">
                      {branch.tasks.map((task: TaskItem) => {
                        const isExpanded = expandedTaskId === task.id
                        const subDone = task.subTasks.filter((s) => s.done).length
                        const taskLocked = isLockedByOther(task.done, task.completedBy, actorName)
                        return (
                          <div
                            key={task.id}
                            onDragOver={(e) => {
                              if (!e.dataTransfer.types.includes('Files')) return
                              e.preventDefault()
                              e.stopPropagation()
                              setDragOverTaskId(task.id)
                            }}
                            onDragLeave={(e) => {
                              e.stopPropagation()
                              if (dragOverTaskId === task.id) setDragOverTaskId(null)
                            }}
                            onDrop={(e) => {
                              if (!e.dataTransfer.files?.length) return
                              e.preventDefault()
                              e.stopPropagation()
                              setDragOverTaskId(null)
                              const file = e.dataTransfer.files[0]
                              if (file) void uploadWordDirect(branch.id, task.id, file)
                            }}
                            className={`px-4 sm:px-5 py-3 transition ${
                              dragOverTaskId === task.id
                                ? 'bg-[#479ffa]/12 ring-1 ring-inset ring-[#479ffa]/50'
                                : 'hover:bg-white/[0.015]'
                            }`}
                          >
                            <div className="flex flex-wrap sm:flex-nowrap items-start gap-2.5 sm:gap-3">
                              {/* Check button */}
                              <button
                                onClick={() => !taskLocked && onToggleTask(branch.id, task.id)}
                                disabled={taskLocked}
                                title={
                                  taskLocked
                                    ? `@${task.completedBy} tarafından tamamlandı — değiştirilemez.`
                                    : task.done
                                    ? 'Tik kaldır'
                                    : 'Tamamlandı olarak işaretle'
                                }
                                className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition ${
                                  taskLocked
                                    ? 'border-[#4ebe96]/70 bg-[#4ebe96]/70 text-[#0b0b0b] cursor-not-allowed'
                                    : task.done
                                    ? 'border-[#4ebe96] bg-[#4ebe96] text-[#0b0b0b] cursor-pointer'
                                    : 'border-[#525252] hover:border-white cursor-pointer'
                                }`}
                                aria-label={task.done ? 'Tamamlandı' : 'Tamamlandı olarak işaretle'}
                              >
                                {task.done && (taskLocked ? <Lock className="h-2.5 w-2.5 stroke-[2.5]" /> : <Check className="h-3 w-3 stroke-[3]" />)}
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
                                  <span>{formatOwnerLabel(task.owner)}</span>
                                  {task.dueDate && !task.done && (
                                    <span className="font-tnum inline-flex items-center gap-1">
                                      · Hedef {formatDateTR(task.dueDate, true)}
                                    </span>
                                  )}
                                  {task.done && (task.completedAt || task.completedBy) && (
                                    <span className="font-tnum text-[#4ebe96]/95 inline-flex items-center gap-1">
                                      · ✓ {task.completedAt ? formatDateTR(task.completedAt, true) : ''}
                                      {task.completedBy ? ` · @${task.completedBy}` : ''}
                                      {taskLocked && <Lock className="h-2.5 w-2.5 opacity-70" />}
                                    </span>
                                  )}
                                  {task.note && (
                                    <span className="text-[#6f7780] truncate max-w-[340px]">
                                      · {task.note}
                                    </span>
                                  )}
                                </div>

                                {/* Uploaded Word files for this task */}
                                {task.attachments && task.attachments.length > 0 && (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {task.attachments.map((att) => {
                                      const canDeleteDoc =
                                        !att.uploadedBy ||
                                        att.uploadedBy.toLowerCase() === actorName.toLowerCase()
                                      return (
                                        <span
                                          key={att.id}
                                          className="fey-pill inline-flex items-center gap-1.5 border border-[#479ffa]/30 bg-[#479ffa]/10 pl-2.5 pr-1.5 py-1 text-[10.5px] text-[#e6e6e6] max-w-full"
                                        >
                                          <span className="font-tnum font-semibold text-[#479ffa] shrink-0">
                                            v{att.versionNumber}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => void handleSecureDownload(att.storagePath, att.name)}
                                            className="hover:underline truncate min-w-0 max-w-[160px] sm:max-w-[220px] cursor-pointer text-left"
                                            title={`${att.name} · ${formatFileSize(att.size)} · @${att.uploadedBy}`}
                                          >
                                            {att.name}
                                          </button>
                                          <span className="text-[#868f97] font-tnum hidden sm:inline">
                                            · {formatDateTR(att.uploadedAt, true)} · @{att.uploadedBy}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => void handleSecureDownload(att.storagePath, att.name)}
                                            className="text-[#479ffa] hover:text-white p-0.5 cursor-pointer"
                                            title="Güvenli İndir"
                                          >
                                            <Download className="h-3 w-3" />
                                          </button>
                                          {canDeleteDoc && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (window.confirm(`"${att.name}" dosyasını silmek istediğine emin misin?`)) {
                                                  void onDeleteTaskWord(branch.id, task.id, att)
                                                }
                                              }}
                                              className="text-[#868f97] hover:text-[#ffa16c] p-0.5 cursor-pointer"
                                              title="Dosyayı sil"
                                            >
                                              <Trash2 className="h-2.5 w-2.5" />
                                            </button>
                                          )}
                                        </span>
                                      )
                                    })}
                                  </div>
                                )}

                                {/* Sub-tasks expanded */}
                                {isExpanded && (
                                  <div className="mt-3 pl-3 border-l border-white/10 space-y-2">
                                    {task.subTasks.map((sub) => {
                                      const subLocked = isLockedByOther(sub.done, sub.completedBy, actorName)
                                      return (
                                        <div
                                          key={sub.id}
                                          className="group flex items-center justify-between gap-2 text-[12px]"
                                        >
                                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                                            <button
                                              onClick={() => !subLocked && onToggleSubTask(branch.id, task.id, sub.id)}
                                              disabled={subLocked}
                                              title={
                                                subLocked
                                                  ? `@${sub.completedBy} tarafından tamamlandı — değiştirilemez.`
                                                  : sub.done
                                                  ? 'Tik kaldır'
                                                  : 'Tamamlandı olarak işaretle'
                                              }
                                              className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition ${
                                                subLocked
                                                  ? 'border-[#4ebe96]/70 bg-[#4ebe96]/70 text-[#0b0b0b] cursor-not-allowed'
                                                  : sub.done
                                                  ? 'border-[#4ebe96] bg-[#4ebe96] text-[#0b0b0b] cursor-pointer'
                                                  : 'border-[#525252] hover:border-white cursor-pointer'
                                              }`}
                                            >
                                              {sub.done && (subLocked ? <Lock className="h-2 w-2 stroke-[2.5]" /> : <Check className="h-2.5 w-2.5 stroke-[3]" />)}
                                            </button>
                                            <span
                                              className={
                                                sub.done ? 'line-through text-[#6f7780]' : 'text-[#cccccc]'
                                              }
                                            >
                                              {sub.title}
                                            </span>
                                            {sub.done && (sub.completedAt || sub.completedBy) && (
                                              <span className="text-[10px] font-tnum text-[#4ebe96]/85 inline-flex items-center gap-1">
                                                ✓ {sub.completedAt ? formatDateTR(sub.completedAt, true) : ''}
                                                {sub.completedBy ? ` · @${sub.completedBy}` : ''}
                                              </span>
                                            )}
                                          </div>
                                          {!subLocked && (
                                            <button
                                              onClick={() => onDeleteSubTask(branch.id, task.id, sub.id)}
                                              className="opacity-0 group-hover:opacity-100 text-[#6f7780] hover:text-[#ffa16c] cursor-pointer"
                                            >
                                              <Trash2 className="h-3 w-3" />
                                            </button>
                                          )}
                                        </div>
                                      )
                                    })}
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
                                <label
                                  className={`fey-pill inline-flex items-center gap-1 border border-white/[0.1] bg-[#131313] px-2 py-0.5 text-[10px] text-[#cccccc] hover:border-[#479ffa]/50 hover:text-white cursor-pointer transition ${
                                    uploadingTaskId === task.id ? 'opacity-60 pointer-events-none' : ''
                                  }`}
                                  title="Bu adıma güncel Word (.docx / .doc) dosyası yükle"
                                >
                                  {uploadingTaskId === task.id ? (
                                    <Loader2 className="h-2.5 w-2.5 animate-spin text-[#479ffa]" />
                                  ) : (
                                    <FileUp className="h-2.5 w-2.5 text-[#479ffa]" />
                                  )}
                                  <span className="hidden sm:inline">Word</span>
                                  <input
                                    type="file"
                                    accept=".doc,.docx,.odt,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                    className="hidden"
                                    onChange={(e) => void handleWordFilePick(branch.id, task.id, e)}
                                  />
                                </label>
                                <button
                                  onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                                  className="fey-pill px-2 py-0.5 text-[10px] text-[#6f7780] hover:text-white cursor-pointer"
                                  title="Alt görev ekle / aç"
                                >
                                  {isExpanded ? 'Kapat' : '+ Alt'}
                                </button>
                                {!taskLocked && (
                                  <button
                                    onClick={() => onDeleteTask(branch.id, task.id)}
                                    className="text-[#525252] hover:text-[#ffa16c] cursor-pointer p-1"
                                    title="Görevi sil"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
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
                        value={taskOwners[branch.id] ?? actorName}
                        onChange={(e) =>
                          setTaskOwners((prev) => ({
                            ...prev,
                            [branch.id]: e.target.value as OwnerRole,
                          }))
                        }
                        className="fey-input px-2 py-1 text-[11px]"
                      >
                        {ownerOptions.map((o) => (
                          <option key={o} value={o}>{formatOwnerLabel(o)}</option>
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

      {/* Word Dosyası Sürüm Geçmişi (Güncel -> Eski) */}
      {item.type === 'makale' && (
        <section className="fey-card p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#479ffa]" />
              <h2 className="fey-heading text-[16px] text-white">Word Dosyası Sürümleri</h2>
              <span className="fey-pill bg-white/[0.06] px-2 py-0.5 text-[10px] font-tnum text-[#868f97]">
                {allWordVersions.length} sürüm
              </span>
            </div>
            <span className="text-[11px] text-[#6f7780]">
              Her görev satırındaki <strong>Word</strong> butonundan yeni sürüm yükleyebilirsin.
            </span>
          </div>

          {allWordVersions.length === 0 ? (
            <div className="rounded-[10px] border border-white/[0.06] bg-[#131313] px-4 py-5 text-center text-[12px] text-[#868f97]">
              Henüz Word dosyası yüklenmedi. Yukarıdaki adımları tikledikçe güncel <code className="text-[#cccccc]">.docx</code> sürümünü yükle; en güncel dosya her zaman en üstte görünür.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-[12px] border border-white/[0.08] bg-[#131313] overflow-hidden">
              {allWordVersions.map((doc, i) => (
                <div
                  key={doc.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 hover:bg-white/[0.02] transition"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`fey-pill px-2 py-0.5 text-[10px] font-tnum font-semibold ${
                          doc.kind === 'paper_final'
                            ? 'bg-[#4ebe96]/20 text-[#4ebe96] border border-[#4ebe96]/60'
                            : doc.kind === 'branch_final'
                            ? 'bg-[#479ffa]/15 text-[#479ffa] border border-[#479ffa]/40'
                            : i === 0
                            ? 'bg-[#4ebe96]/15 text-[#4ebe96] border border-[#4ebe96]/40'
                            : 'bg-white/[0.06] text-[#868f97]'
                        }`}
                      >
                        {doc.badgeLabel} {doc.kind === 'task' && i === 0 ? '· Güncel' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSecureDownload(doc.storagePath, doc.name)}
                        className="text-[13px] font-medium text-white hover:text-[#479ffa] break-all sm:truncate sm:max-w-[360px] text-left cursor-pointer"
                      >
                        {doc.name}
                      </button>
                      <span className="text-[11px] font-tnum text-[#6f7780]">
                        {formatFileSize(doc.size)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#868f97]">
                      <span>{doc.branchTitle}</span>
                      <span>→</span>
                      <span className="text-[#cccccc]">{doc.taskTitle}</span>
                      <span>·</span>
                      <span className="font-tnum">
                        {formatDateTimeTR(doc.uploadedAt)} · @{doc.uploadedBy}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleSecureDownload(doc.storagePath, doc.name)}
                      className="fey-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium cursor-pointer"
                    >
                      <Download className="h-3 w-3 text-[#479ffa]" />
                      İndir
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Dergi Gönderim & Revizyon Süreci (Only for Makale) */}
      {item.type === 'makale' && (
        <section className="fey-card p-6 space-y-5 border-white/[0.12]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BookOpenCheck
                className={`h-5 w-5 ${
                  journal?.status === 'yayinlandi'
                    ? 'text-[#4ebe96]'
                    : journal?.status === 'bekleniyor'
                    ? 'text-[#ffa16c]'
                    : 'text-[#479ffa]'
                }`}
              />
              <div>
                <h2 className="fey-heading text-[18px] text-white">Dergi Gönderim Süreci</h2>
                <p className="text-[12px] text-[#868f97]">
                  {journal?.status === 'bekleniyor'
                    ? `Dergiye gönderildi, cevap bekleniyor (${journal.round}. gönderim).`
                    : journal?.status === 'revizyon'
                    ? `Revizyon alt süreci açık — tamamlayınca tekrar gönderebilirsin.`
                    : journal?.status === 'yayinlandi'
                    ? `Makale yayınlandı.`
                    : allBranchesDone
                    ? 'Tüm adımlar tamamlandı — dergi bilgilerini girip gönderildi olarak işaretleyebilirsin.'
                    : 'Tüm aşamalar bittiğinde veya hazır olduğunda dergi bilgilerini girip gönderildi işaretleyebilirsin.'}
                </p>
              </div>
            </div>

            {journal?.status === 'bekleniyor' && (
              <span className="fey-pill inline-flex items-center gap-1.5 border border-[#ffa16c]/40 bg-[#ffa16c]/10 px-3 py-1 text-[11px] font-medium text-[#ffa16c]">
                <Clock className="h-3 w-3" />
                Cevap Bekleniyor
              </span>
            )}
            {journal?.status === 'yayinlandi' && (
              <span className="fey-pill inline-flex items-center gap-1.5 border border-[#4ebe96]/40 bg-[#4ebe96]/15 px-3 py-1 text-[11px] font-medium text-[#4ebe96]">
                <Check className="h-3 w-3 stroke-[3]" />
                Yayınlandı
                {journal.publishedAt ? ` · ${formatDateTR(journal.publishedAt, true)}` : ''}
              </span>
            )}
          </div>

          {/* State 1: Hazırlık (Initial submission) */}
          {(!journal || journal.status === 'hazirlik') && (
            <form
              onSubmit={(e) => handleJournalSubmit(e, false)}
              className="rounded-[12px] border border-white/[0.08] bg-[#131313] p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1">
                    Dergi Adı *
                  </label>
                  <input
                    type="text"
                    required
                    value={journalName}
                    onChange={(e) => setJournalName(e.target.value)}
                    placeholder="Örn: IEEE Access, Applied Sciences..."
                    className="fey-input w-full px-3.5 py-2 text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1">
                    Gönderim Tarihi
                  </label>
                  <input
                    type="date"
                    value={journalDate}
                    onChange={(e) => setJournalDate(e.target.value)}
                    className="fey-input w-full px-3 py-2 text-[13px] font-tnum"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1">
                  Dergi Bilgisi / Not (Opsiyonel)
                </label>
                <input
                  type="text"
                  value={journalInfo}
                  onChange={(e) => setJournalInfo(e.target.value)}
                  placeholder="Makale ID, editör adı, ISSN veya özel not..."
                  className="fey-input w-full px-3.5 py-2 text-[12.5px]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#6f7780]">
                  Bu butona basıldığında yukarıdaki tüm aşamalar otomatik tiklenir.
                </span>
                <button
                  type="submit"
                  className="fey-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-[12.5px] font-medium cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5 text-[#4ebe96]" />
                  Dergiye Gönderildi
                </button>
              </div>
            </form>
          )}

          {/* State 2: Dergiye Gönderildi, Cevap Bekleniyor */}
          {journal?.status === 'bekleniyor' && (
            <div className="space-y-3">
              <div className="rounded-[12px] border border-[#ffa16c]/25 bg-[#131313] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[15px] font-semibold text-white">{journal.journalName}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#868f97]">
                    <span className="font-tnum">
                      {journal.round}. Gönderim · {formatDateTR(journal.submittedAt, true)}
                    </span>
                    {journal.journalInfo && <span>· {journal.journalInfo}</span>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowResponsePanel((v) => !v)}
                  className="fey-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-medium cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#ffa16c]" />
                  Dergiden Cevap Geldi
                </button>
              </div>

              {showResponsePanel && (
                <form
                  onSubmit={handleResponseSubmit}
                  className="rounded-[12px] border border-white/[0.12] bg-[#131313] p-4 space-y-3 animate-in"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setResponseAction('revizyon')}
                      className={`rounded-[10px] border px-3 py-2 text-[12px] font-medium cursor-pointer transition ${
                        responseAction === 'revizyon'
                          ? 'border-[#479ffa] bg-[#479ffa]/10 text-white'
                          : 'border-white/[0.08] text-[#868f97] hover:text-white'
                      }`}
                    >
                      Revizyon / Alt Süreç Ekle
                    </button>
                    <button
                      type="button"
                      onClick={() => setResponseAction('yayinlandi')}
                      className={`rounded-[10px] border px-3 py-2 text-[12px] font-medium cursor-pointer transition ${
                        responseAction === 'yayinlandi'
                          ? 'border-[#4ebe96] bg-[#4ebe96]/10 text-white'
                          : 'border-white/[0.08] text-[#868f97] hover:text-white'
                      }`}
                    >
                      Yayınlandı
                    </button>
                    <button
                      type="button"
                      onClick={() => setResponseAction('reddedildi')}
                      className={`rounded-[10px] border px-3 py-2 text-[12px] font-medium cursor-pointer transition ${
                        responseAction === 'reddedildi'
                          ? 'border-[#ffa16c] bg-[#ffa16c]/10 text-white'
                          : 'border-white/[0.08] text-[#868f97] hover:text-white'
                      }`}
                    >
                      Reddedildi (Yeni Dergi)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {responseAction === 'revizyon' && (
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] uppercase tracking-[0.06em] text-[#868f97] mb-1">
                          Eklenecek Alt Süreç (Dal) Adı
                        </label>
                        <input
                          type="text"
                          value={revisionTitle}
                          onChange={(e) => setRevisionTitle(e.target.value)}
                          placeholder="Örn: Revizyon #1 — Hakem Yanıtları"
                          className="fey-input w-full px-3 py-2 text-[12.5px]"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[10px] uppercase tracking-[0.06em] text-[#868f97] mb-1">
                        Cevap Tarihi
                      </label>
                      <input
                        type="date"
                        value={responseDate}
                        onChange={(e) => setResponseDate(e.target.value)}
                        className="fey-input w-full px-3 py-2 text-[12.5px] font-tnum"
                      />
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={responseNote}
                    onChange={(e) => setResponseNote(e.target.value)}
                    placeholder={
                      responseAction === 'revizyon'
                        ? 'Hakemlerin istediği temel düzeltmeler / not...'
                        : responseAction === 'yayinlandi'
                        ? 'DOI, cilt/sayı bilgisi veya not...'
                        : 'Ret sebebi veya bir sonraki hedef dergi notu...'
                    }
                    className="fey-input w-full px-3 py-2 text-[12.5px] resize-none"
                  />

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowResponsePanel(false)}
                      className="fey-btn-ghost px-3.5 py-1.5 text-[12px] cursor-pointer"
                    >
                      İptal
                    </button>
                    <button
                      type="submit"
                      className="fey-btn-primary px-4 py-1.5 text-[12px] font-medium cursor-pointer"
                    >
                      {responseAction === 'revizyon'
                        ? 'Alt Süreç Ekle'
                        : responseAction === 'yayinlandi'
                        ? 'Yayınlandı Olarak İşaretle'
                        : 'Kaydet ve Yeni Dergi Aç'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* State 3: Revizyon Sürecinde -> Tekrar Gönder */}
          {journal?.status === 'revizyon' && (
            <form
              onSubmit={(e) => handleJournalSubmit(e, true)}
              className="rounded-[12px] border border-[#479ffa]/30 bg-[#131313] p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1">
                    Dergi Adı
                  </label>
                  <input
                    type="text"
                    required
                    value={journalName}
                    onChange={(e) => setJournalName(e.target.value)}
                    className="fey-input w-full px-3.5 py-2 text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium uppercase tracking-[0.06em] text-[#868f97] mb-1">
                    Tekrar Gönderim Tarihi
                  </label>
                  <input
                    type="date"
                    value={journalDate}
                    onChange={(e) => setJournalDate(e.target.value)}
                    className="fey-input w-full px-3 py-2 text-[13px] font-tnum"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#868f97]">
                  Revizyon adımlarını yukarıdaki yeni dalda tamamlayınca tekrar gönderebilirsin.
                </span>
                <button
                  type="submit"
                  className="fey-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-[12.5px] font-medium cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5 text-[#4ebe96]" />
                  Dergiye Tekrar Gönderildi
                </button>
              </div>
            </form>
          )}

          {/* State 4: Yayınlandı */}
          {journal?.status === 'yayinlandi' && (
            <div className="rounded-[12px] border border-[#4ebe96]/35 bg-[#4ebe96]/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[15px] font-semibold text-white">{journal.journalName}</div>
                <div className="mt-1 text-[12px] text-[#cccccc] font-tnum">
                  Yayın tarihi: {formatDateTR(journal.publishedAt, true)}
                  {journal.journalInfo ? ` · ${journal.journalInfo}` : ''}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {journal.finalAttachment ? (
                  <span className="fey-pill inline-flex items-center gap-1.5 border border-[#4ebe96]/60 bg-[#0b0b0b]/60 pl-3 pr-1.5 py-1.5 text-[11.5px] font-medium text-[#4ebe96]">
                    <button
                      type="button"
                      onClick={() =>
                        void handleSecureDownload(
                          journal.finalAttachment!.storagePath,
                          journal.finalAttachment!.name
                        )
                      }
                      className="hover:underline cursor-pointer"
                    >
                      {journal.finalAttachment.name}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSecureDownload(
                          journal.finalAttachment!.storagePath,
                          journal.finalAttachment!.name
                        )
                      }
                      className="p-0.5 hover:text-white cursor-pointer"
                      title="Güvenli İndir"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    {(!journal.finalAttachment.uploadedBy ||
                      journal.finalAttachment.uploadedBy.toLowerCase() === actorName.toLowerCase()) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`"${journal.finalAttachment?.name}" dosyasını silmek istediğine emin misin?`)) {
                            void onDeletePaperFinalWord(journal.finalAttachment!)
                          }
                        }}
                        className="p-0.5 text-[#868f97] hover:text-[#ffa16c] cursor-pointer"
                        title="Sil"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ) : (
                  <label
                    className={`fey-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-medium cursor-pointer ${
                      uploadingPaperFinal ? 'opacity-60 pointer-events-none' : ''
                    }`}
                    title={`Otomatik ad: ${item.title} - FINAL.docx`}
                  >
                    {uploadingPaperFinal ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4ebe96]" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5 text-[#4ebe96]" />
                    )}
                    <span>Final Word Yükle</span>
                    <input
                      type="file"
                      accept=".doc,.docx,.odt,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="hidden"
                      onChange={(e) => void handlePaperFinalPick(e)}
                    />
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Journal History Timeline */}
          {journal && journal.history.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06]">
              <div className="text-[10px] uppercase tracking-[0.08em] text-[#868f97] mb-2.5">
                Dergi Süreç Geçmişi
              </div>
              <div className="space-y-2">
                {journal.history.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-[10px] bg-[#131313] border border-white/[0.05] px-3.5 py-2.5 text-[12px]"
                  >
                    <div className="min-w-0">
                      <span
                        className={`font-medium ${
                          ev.type === 'yayinlandi'
                            ? 'text-[#4ebe96]'
                            : ev.type === 'reddedildi' || ev.type === 'cevap_revizyon'
                            ? 'text-[#ffa16c]'
                            : 'text-[#479ffa]'
                        }`}
                      >
                        {ev.type === 'gonderildi'
                          ? `${ev.round}. Gönderim`
                          : ev.type === 'tekrar_gonderildi'
                          ? `${ev.round}. Tekrar Gönderim`
                          : ev.type === 'cevap_revizyon'
                          ? 'Revizyon Cevabı'
                          : ev.type === 'yayinlandi'
                          ? 'Yayınlandı'
                          : 'Reddedildi'}
                      </span>
                      <span className="text-[#868f97]"> · {ev.journalName}</span>
                      {ev.note && <p className="text-[11.5px] text-[#cccccc] mt-0.5">{ev.note}</p>}
                    </div>
                    <span className="font-tnum text-[11px] text-[#868f97] shrink-0">
                      {formatDateTR(ev.date, true)} · @{ev.actor}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
