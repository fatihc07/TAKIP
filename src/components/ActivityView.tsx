import {
  AlertCircle,
  Calendar,
  Clock,
  FileText,
  FolderKanban,
  MessageSquareText,
  Plus,
  Shield,
} from 'lucide-react'
import type { ActivityEvent, TrackedItem } from '../types'
import { formatDateTimeTR, formatDateTR } from '../utils/metrics'

interface ActivityViewProps {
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

export function ActivityView({ activity, items, onOpenItem }: ActivityViewProps) {
  const itemMap = new Map(items.map((i) => [i.id, i]))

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
    <div className="animate-in space-y-8">
      <div>
        <div className="inline-flex items-center gap-1.5 fey-pill border border-[#479ffa]/35 bg-[#479ffa]/10 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-[#479ffa] mb-3">
          <Shield className="h-3 w-3" />
          Yalnızca Admin
        </div>
        <h1 className="fey-display text-[34px] md:text-[44px] text-white mb-2.5">
          Hareket <span className="text-[#4ebe96]">geçmişi</span>.
        </h1>
        <p className="text-[14px] text-[#868f97] max-w-[600px]">
          Tüm makale ve projelerdeki ekleme, silme, tikleme ve dergi süreci kayıtları tarih ve saatle burada listelenir.
        </p>
      </div>

      {sortedDays.length === 0 ? (
        <div className="fey-card p-10 text-center">
          <Clock className="mx-auto h-6 w-6 text-[#525252] mb-2" />
          <p className="text-[13px] text-[#cccccc]">Henüz kayıtlı bir hareket yok.</p>
          <p className="text-[12px] text-[#868f97] mt-1">
            Bir görev tiklendiğinde veya değişiklik yapıldığında burada görünecek.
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
                            <p className="text-[13px] text-[#e6e6e6] break-words">{ev.message}</p>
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
    </div>
  )
}
