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

const DAY_MS = 1000 * 60 * 60 * 24

function toMs(dateStr?: string): number | null {
  if (!dateStr) return null
  const normalized = dateStr.length === 10 ? `${dateStr}T12:00:00` : dateStr
  const t = new Date(normalized).getTime()
  return Number.isNaN(t) ? null : t
}

function diffDays(startMs: number, endMs: number): number {
  return Math.max(0, Math.round((endMs - startMs) / DAY_MS))
}

function formatSpanLabel(days: number): string {
  if (days >= 60) {
    const months = (days / 30).toFixed(1).replace(/\.0$/, '')
    return `${days} gün (~${months} ay)`
  }
  return `${days} gün`
}

interface ItemGanttProps {
  item: TrackedItem
  onOpenItem: (id: string) => void
}

function ItemGanttChart({ item, onOpenItem }: ItemGanttProps) {
  const nowMs = Date.now()
  const startMs = toMs(item.startDate) ?? toMs(item.createdAt) ?? nowMs

  // Collect all relevant end timestamps to define the number line range
  const branchTargets = item.branches
    .map((b) => toMs(b.targetDate))
    .filter((v): v is number => v !== null)
  const branchCompletions = item.branches
    .map((b) => toMs(b.completedAt))
    .filter((v): v is number => v !== null)

  const itemTargetMs =
    toMs(item.targetDate) ??
    (branchTargets.length > 0 ? Math.max(...branchTargets) : null)

  const maxCandidate = Math.max(
    startMs + 14 * DAY_MS,
    itemTargetMs ?? startMs + 30 * DAY_MS,
    ...branchTargets,
    ...branchCompletions
  )
  const totalSpanMs = Math.max(DAY_MS, maxCandidate - startMs)
  const plannedTotalDays = itemTargetMs ? diffDays(startMs, itemTargetMs) : null
  const elapsedDays = diffDays(startMs, nowMs)

  const pct = (ms: number) => Math.max(0, Math.min(100, ((ms - startMs) / totalSpanMs) * 100))
  const todayPct = pct(nowMs)
  const targetPct = itemTargetMs ? pct(itemTargetMs) : 100

  // Build 4-5 evenly spaced axis ticks
  const tickCount = 4
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
    const ms = startMs + (totalSpanMs * i) / tickCount
    return {
      pct: (i / tickCount) * 100,
      label: formatDateTR(new Date(ms).toISOString().slice(0, 10)),
    }
  })

  // Chain branch start windows sequentially when individual branch targets are provided
  let rollingStartMs = startMs
  const branchRows = item.branches.map((branch) => {
    const bp = calcBranchProgress(branch)
    const isDone = bp.total > 0 && bp.done === bp.total
    const taskDates = branch.tasks
      .map((t) => toMs(t.completedAt))
      .filter((v): v is number => v !== null)
    const bTargetMs = toMs(branch.targetDate)
    const bStartMs = rollingStartMs
    const bEndMs = isDone
      ? toMs(branch.completedAt) ?? (taskDates.length > 0 ? Math.max(...taskDates) : nowMs)
      : taskDates.length > 0
      ? Math.max(...taskDates)
      : nowMs

    const actualDurationDays = Math.max(isDone ? 1 : 0, diffDays(bStartMs, bEndMs))
    const plannedDurationDays = bTargetMs ? Math.max(1, diffDays(bStartMs, bTargetMs)) : null

    let deltaLabel = ''
    let tone: 'good' | 'warn' | 'active' = 'active'

    if (isDone) {
      tone = 'good'
      if (bTargetMs) {
        const diff = Math.round((bTargetMs - bEndMs) / DAY_MS)
        if (diff > 0) {
          deltaLabel = `✓ ${diff} gün erken (${actualDurationDays} günde bitti)`
        } else if (diff === 0) {
          deltaLabel = `✓ Tam zamanında (${actualDurationDays} günde bitti)`
        } else {
          tone = 'warn'
          deltaLabel = `! ${Math.abs(diff)} gün aşıldı (${actualDurationDays} günde bitti)`
        }
      } else {
        deltaLabel = `✓ ${actualDurationDays} günde tamamlandı`
      }
    } else if (bTargetMs && nowMs > bTargetMs) {
      tone = 'warn'
      const over = Math.max(1, Math.round((nowMs - bTargetMs) / DAY_MS))
      deltaLabel = `! ${over} gün aşıldı`
    } else if (bTargetMs) {
      const left = Math.max(0, Math.round((bTargetMs - nowMs) / DAY_MS))
      deltaLabel = `${left} gün kaldı`
    } else if (actualDurationDays > 0) {
      deltaLabel = `${actualDurationDays} gün geçti · %${bp.percent}`
    } else {
      deltaLabel = `%${bp.percent}`
    }

    // Advance rolling start pointer for next branch if this one finished or has a target
    if (bTargetMs && bTargetMs > rollingStartMs) {
      rollingStartMs = bTargetMs
    } else if (isDone && bEndMs > rollingStartMs) {
      rollingStartMs = bEndMs
    }

    return {
      branch,
      bp,
      isDone,
      bStartMs,
      bTargetMs,
      bEndMs,
      actualDurationDays,
      plannedDurationDays,
      deltaLabel,
      tone,
    }
  })

  // Overall item status vs planned target
  const isItemCompleted = item.status === 'tamamlandi' || item.journal?.status === 'yayinlandi'
  const itemOverdue = !isItemCompleted && itemTargetMs !== null && nowMs > itemTargetMs
  const itemDaysLeft = itemTargetMs ? Math.round((itemTargetMs - nowMs) / DAY_MS) : null

  return (
    <article className="fey-card p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          onClick={() => onOpenItem(item.id)}
          className="text-left group cursor-pointer min-w-0"
        >
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="fey-pill inline-flex items-center gap-1 border border-white/[0.12] bg-[#131313] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[#cccccc]">
              {item.type === 'makale' ? (
                <FileText className="h-3 w-3 text-[#ffa16c]" />
              ) : (
                <FolderKanban className="h-3 w-3 text-[#479ffa]" />
              )}
              {item.type === 'makale' ? 'Makale' : 'Proje'}
            </span>
            {plannedTotalDays !== null && (
              <span className="text-[11px] font-tnum text-[#868f97]">
                Tahmini süre: <strong className="text-white">{formatSpanLabel(plannedTotalDays)}</strong>
              </span>
            )}
          </div>
          <h3 className="fey-heading text-[18px] text-white group-hover:text-[#479ffa] transition break-words">
            {item.title}
          </h3>
        </button>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`fey-pill px-3 py-1 text-[11px] font-tnum font-medium border ${
              isItemCompleted
                ? 'border-[#4ebe96]/40 bg-[#4ebe96]/10 text-[#4ebe96]'
                : itemOverdue
                ? 'border-[#ffa16c]/45 bg-[#ffa16c]/10 text-[#ffa16c]'
                : 'border-white/[0.12] bg-[#131313] text-[#cccccc]'
            }`}
          >
            {isItemCompleted
              ? 'Tamamlandı'
              : itemDaysLeft === null
              ? `${elapsedDays} gün geçti`
              : itemDaysLeft > 0
              ? `${itemDaysLeft} gün kaldı`
              : itemDaysLeft === 0
              ? 'Son gün'
              : `${Math.abs(itemDaysLeft)} gün aşıldı`}
          </span>
        </div>
      </div>

      {/* Horizontal Number Line / Ruler */}
      <div className="rounded-[12px] border border-white/[0.08] bg-[#131313] p-4 space-y-4 overflow-x-auto">
        <div className="min-w-[460px] space-y-3.5">
          {/* Axis labels */}
          <div className="relative h-5 border-b border-white/[0.1] text-[10px] font-tnum text-[#868f97]">
            {ticks.map((t, i) => (
              <span
                key={i}
                className="absolute bottom-1 whitespace-nowrap"
                style={{
                  left: `${t.pct}%`,
                  transform:
                    i === 0 ? 'translateX(0)' : i === tickCount ? 'translateX(-100%)' : 'translateX(-50%)',
                }}
              >
                {t.label}
              </span>
            ))}
          </div>

          {/* Overall Planned Range Row */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#cccccc]">Genel Plan ({formatDateTR(item.startDate, true)} → {itemTargetMs ? formatDateTR(new Date(itemTargetMs).toISOString().slice(0, 10), true) : 'Açık'})</span>
              <span className="font-tnum text-[#868f97]">Geçen: {elapsedDays} gün</span>
            </div>
            <div className="relative h-3 w-full rounded-full bg-white/[0.05] overflow-hidden">
              {/* Planned span */}
              <div
                className="absolute top-0 bottom-0 rounded-full border border-white/20 bg-white/[0.06]"
                style={{ left: '0%', width: `${Math.max(4, targetPct)}%` }}
              />
              {/* Elapsed time bar */}
              <div
                className="absolute top-0 bottom-0 rounded-full transition-all duration-300"
                style={{
                  left: '0%',
                  width: `${Math.max(2, todayPct)}%`,
                  backgroundColor: itemOverdue ? '#ffa16c' : isItemCompleted ? '#4ebe96' : '#479ffa',
                  opacity: 0.55,
                }}
              />
              {/* Today vertical tick */}
              <div
                className="absolute top-0 bottom-0 w-[2px] bg-white"
                style={{ left: `${todayPct}%` }}
                title="Bugün"
              />
            </div>
          </div>

          {/* Individual Branch Bars */}
          <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
            {branchRows.map(({ branch, bp, isDone, bStartMs, bTargetMs, bEndMs, deltaLabel, tone }) => {
              const planLeft = pct(bStartMs)
              const planWidth = bTargetMs ? Math.max(2, pct(bTargetMs) - planLeft) : 0
              const actualLeft = pct(bStartMs)
              const actualWidth = Math.max(
                isDone || bp.done > 0 ? 2.5 : 0,
                pct(bEndMs) - actualLeft
              )
              const barColor =
                tone === 'good' ? '#4ebe96' : tone === 'warn' ? '#ffa16c' : '#479ffa'

              return (
                <div key={branch.id} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-white truncate max-w-[230px]">
                        {branch.title}
                      </span>
                      <span className="font-tnum text-[#6f7780]">{bp.percent}%</span>
                    </div>
                    <span
                      className={`font-tnum text-[10.5px] font-medium ${
                        tone === 'good'
                          ? 'text-[#4ebe96]'
                          : tone === 'warn'
                          ? 'text-[#ffa16c]'
                          : 'text-[#868f97]'
                      }`}
                    >
                      {deltaLabel}
                    </span>
                  </div>
                  <div className="relative h-2.5 w-full rounded-full bg-white/[0.04] overflow-hidden">
                    {/* Planned window outline */}
                    {planWidth > 0 && (
                      <div
                        className="absolute top-0 bottom-0 rounded-full border border-dashed border-white/25 bg-white/[0.03]"
                        style={{ left: `${planLeft}%`, width: `${planWidth}%` }}
                        title="Planlanan süre"
                      />
                    )}
                    {/* Actual progress / duration bar */}
                    {actualWidth > 0 && (
                      <div
                        className="absolute top-0 bottom-0 rounded-full transition-all duration-300"
                        style={{
                          left: `${actualLeft}%`,
                          width: `${Math.min(100 - actualLeft, actualWidth)}%`,
                          backgroundColor: barColor,
                        }}
                        title={deltaLabel}
                      />
                    )}
                    {/* Today marker */}
                    <div
                      className="absolute top-0 bottom-0 w-[1.5px] bg-white/45"
                      style={{ left: `${todayPct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-white/[0.05] text-[10px] text-[#868f97]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-[#4ebe96]" />
              Zamanında / erken bitti
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-[#479ffa]" />
              Devam ediyor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-[#ffa16c]" />
              Tahmini süre aşıldı
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full border border-dashed border-white/35" />
              Planlanan aralık
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-[2px] bg-white" />
              Bugün
            </span>
          </div>
        </div>
      </div>
    </article>
  )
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
        <h1 className="fey-display text-[34px] md:text-[44px] text-white mb-2.5">
          Zaman <span className="text-[#479ffa]">çizelgesi</span>.
        </h1>
        <p className="text-[14px] text-[#868f97] max-w-[640px]">
          Her çalışmanın tahmini bitiş süresini sayı doğrusunda gör; dalların erken mi bittiğini yoksa süreyi aşıp aşmadığını canlı izle.
        </p>
      </div>

      {/* Number Line / Gantt Charts per Paper & Project */}
      {items.length > 0 && (
        <section className="space-y-4">
          {items.map((item) => (
            <ItemGanttChart key={item.id} item={item} onOpenItem={onOpenItem} />
          ))}
        </section>
      )}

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
              Dallara <strong>Tahmini Bitiş</strong> tarihi girdiğinde planlanan aralıklar yukarıdaki sayı doğrusunda da işaretlenir.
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
