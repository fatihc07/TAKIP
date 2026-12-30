import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  FileText,
  FolderKanban,
  GitBranch,
  MessageSquareText,
  Plus,
} from 'lucide-react'
import type { ActivityEvent, Branch, TrackedItem } from '../types'
import {
  calcBranchProgress,
  daysRemaining,
  formatDateTimeTR,
  formatDateTR,
} from '../utils/metrics'

interface TimelineViewProps {
  activity: ActivityEvent[]
  items: TrackedItem[]
  onOpenItem: (id: string) => void
}

function getEventDot(type: ActivityEvent['type']): string {
  switch (type) {
    case 'task_done':
    case 'need_resolved':
      return 'bg-[#4ebe96]'
    case 'need_added':
      return 'bg-[#ffa16c]'
    case 'note_added':
    case 'branch_added':
    case 'journal_event':
      return 'bg-[#479ffa]'
    default:
      return 'bg-[#868f97]'
  }
}

interface ScheduledMilestone {
  item: TrackedItem
  branch: Branch
  targetDate: string
  percent: number
  done: number
  total: number
  isDone: boolean
  remaining: number | null
}

export function TimelineView({ activity, items, onOpenItem }: TimelineViewProps) {
  const itemMap = new Map(items.map((i) => [i.id, i]))

  // Collect all branches that have an estimated completion date (targetDate)
  const milestones: ScheduledMilestone[] = []
  for (const item of items) {
    for (const branch of item.branches) {
      if (!branch.targetDate) continue
      const bp = calcBranchProgress(branch)
      milestones.push({
        item,
        branch,
        targetDate: branch.targetDate,
        percent: bp.percent,
        done: bp.done,
        total: bp.total,
        isDone: bp.total > 0 && bp.done === bp.total,
        remaining: daysRemaining(branch.targetDate),
      })
    }
  }
  milestones.sort((a, b) => a.targetDate.localeCompare(b.targetDate))

  // Group activity events by date YYYY-MM-DD
  const groups = new Map<string, ActivityEvent[]>()
  for (const ev of activity) {
    const dayKey = ev.timestamp.slice(0, 10)
    const list = groups.get(dayKey) ?? []
    list.push(ev)
    groups.set(dayKey, list)
  }

  const sortedDays = Array.from(groups.keys()).sort((a, b) => (a < b ? 1 : -1))

  return (
    <div className="animate-in space-y-10">
      <div>
        <h1 className="fey-display text-[36px] md:text-[44px] text-white mb-2.5">
          Zaman <span className="text-[#479ffa]">çizelgesi</span>.
        </h1>
        <p className="text-[14px] text-[#868f97] max-w-[600px]">
          Süreç dallarına verdiğin tahmini bitirme tarihleri ve gerçekleşen hareketler tek akışta senkron olarak listelenir.
        </p>
      </div>

      {/* Synced Planned Branch Schedule */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#cccccc]">
            <GitBranch className="h-3.5 w-3.5 text-[#479ffa]" />
            <span>Planlanan Süreç Takvimi</span>
            <span className="fey-pill bg-white/[0.06] px-2 py-0.5 text-[10px] font-tnum text-[#868f97]">
              {milestones.length} dal
            </span>
          </div>
        </div>

        {milestones.length === 0 ? (
          <div className="fey-card p-7 text-center">
            <Calendar className="mx-auto h-6 w-6 text-[#525252] mb-2" />
            <p className="text-[13px] text-[#cccccc]">Henüz tahmini bitirme tarihi verilmiş bir dal yok.</p>
            <p className="text-[12px] text-[#868f97] mt-1">
              Bir makale veya proje içindeki dallara <strong>Tahmini Bitiş</strong> tarihi girdiğinde takvim burada otomatik oluşur.
            </p>
          </div>
        ) : (
          <div className="fey-card divide-y divide-white/[0.06] overflow-hidden">
            {milestones.map((m) => {
              const overdue = !m.isDone && m.remaining !== null && m.remaining < 0
              const soon = !m.isDone && m.remaining !== null && m.remaining >= 0 && m.remaining <= 7
              return (
                <button
                  key={`${m.item.id}-${m.branch.id}`}
                  onClick={() => onOpenItem(m.item.id)}
                  className="w-full text-left flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-4 transition hover:bg-white/[0.025] cursor-pointer"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    {/* Date Pill */}
                    <div
                      className={`shrink-0 min-w-[96px] rounded-[10px] border px-2.5 py-1.5 text-center font-tnum ${
                        m.isDone
                          ? 'border-[#4ebe96]/35 bg-[#4ebe96]/10 text-[#4ebe96]'
                          : overdue
                          ? 'border-[#ffa16c]/45 bg-[#ffa16c]/10 text-[#ffa16c]'
                          : soon
                          ? 'border-[#ffa16c]/30 bg-[#131313] text-[#ffa16c]'
                          : 'border-white/[0.1] bg-[#131313] text-white'
                      }`}
                    >
                      <div className="text-[12px] font-semibold leading-tight">
                        {formatDateTR(m.targetDate, true)}
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        {m.isDone
                          ? 'Tamamlandı'
                          : m.remaining === null
                          ? '—'
                          : m.remaining > 0
                          ? `${m.remaining} gün kaldı`
                          : m.remaining === 0
                          ? 'Bugün'
                          : `${Math.abs(m.remaining)} gün geçti`}
                      </div>
                    </div>

                    {/* Branch & Item Info */}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-semibold text-white">
                          {m.branch.title}
                        </span>
                        {m.branch.isRevision && (
                          <span className="fey-pill border border-[#ffa16c]/40 bg-[#ffa16c]/10 px-2 py-0.5 text-[10px] text-[#ffa16c]">
                            Revizyon
                          </span>
                        )}
                        {m.isDone && m.branch.completedAt && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-tnum text-[#4ebe96]">
                            <Check className="h-3 w-3 stroke-[3]" />
                            {formatDateTR(m.branch.completedAt, true)}
                            {m.branch.completedBy ? ` · @${m.branch.completedBy}` : ''}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#868f97]">
                        {m.item.type === 'makale' ? (
                          <FileText className="h-3 w-3 text-[#ffa16c]" />
                        ) : (
                          <FolderKanban className="h-3 w-3 text-[#479ffa]" />
                        )}
                        <span className="text-[#cccccc]">{m.item.title}</span>
                      </div>
                    </div>
                  </div>

                  {/* Branch Progress */}
                  <div className="flex items-center gap-3 shrink-0 w-full md:w-auto justify-end pt-1 md:pt-0">
                    <div className="flex-1 md:flex-none md:w-24 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${m.percent}%`,
                          backgroundColor: m.isDone ? '#4ebe96' : overdue ? '#ffa16c' : '#479ffa',
                        }}
                      />
                    </div>
                    <span className="font-tnum text-[12px] font-semibold text-white min-w-[34px] text-right">
                      {m.percent}%
                    </span>
                    <span className="font-tnum text-[11px] text-[#868f97]">
                      {m.done}/{m.total}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Activity Feed */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#cccccc] px-1">
          <Clock className="h-3.5 w-3.5 text-[#4ebe96]" />
          <span>Hareket Geçmişi</span>
        </div>

        {sortedDays.length === 0 ? (
          <div className="fey-card p-8 text-center">
            <Clock className="mx-auto h-6 w-6 text-[#525252] mb-2" />
            <p className="text-[13px] text-[#cccccc]">Henüz kayıtlı bir hareket yok.</p>
            <p className="text-[12px] text-[#868f97] mt-1">
              Bir görevi tiklediğinde veya not eklediğinde burada tarih ve saatle görünecek.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {sortedDays.map((day) => {
              const events = groups.get(day) ?? []
              return (
                <section key={day} className="space-y-2">
                  <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#868f97] px-1">
                    <Calendar className="h-3.5 w-3.5 text-[#525252]" />
                    <span>{formatDateTR(day, true)}</span>
                  </div>
                  <div className="fey-card divide-y divide-white/[0.06] overflow-hidden">
                    {events.map((ev) => {
                      const target = itemMap.get(ev.itemId)
                      return (
                        <div
                          key={ev.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 transition hover:bg-white/[0.02]"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${getEventDot(ev.type)}`} />
                            <div className="min-w-0">
                              <p className="text-[13px] text-[#e6e6e6]">{ev.message}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#868f97]">
                                {target ? (
                                  <button
                                    onClick={() => onOpenItem(target.id)}
                                    className="inline-flex items-center gap-1 text-[#cccccc] hover:text-[#479ffa] cursor-pointer"
                                  >
                                    {target.type === 'makale' ? (
                                      <FileText className="h-3 w-3 text-[#ffa16c]" />
                                    ) : (
                                      <FolderKanban className="h-3 w-3 text-[#479ffa]" />
                                    )}
                                    <span>{target.title}</span>
                                  </button>
                                ) : (
                                  <span>{ev.itemTitle}</span>
                                )}
                                <span>·</span>
                                <span className="inline-flex items-center gap-1">
                                  {ev.type === 'note_added' && <MessageSquareText className="h-3 w-3" />}
                                  {ev.type === 'need_added' && <AlertCircle className="h-3 w-3" />}
                                  {ev.type === 'branch_added' && <Plus className="h-3 w-3" />}
                                  @{ev.actor}
                                </span>
                              </div>
                            </div>
                          </div>
                          <span className="font-tnum text-[11px] text-[#6f7780] shrink-0 pl-5 sm:pl-0">
                            {formatDateTimeTR(ev.timestamp)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
