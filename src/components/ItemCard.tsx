import { AlertCircle, ArrowUpRight, Calendar, FileText, FolderKanban, User } from 'lucide-react'
import type { TrackedItem } from '../types'
import {
  calcBranchProgress,
  calcItemProgress,
  countOpenNeeds,
  daysRemaining,
  formatDateTR,
  formatRelativeDate,
  getActiveBranch,
} from '../utils/metrics'

interface ItemCardProps {
  item: TrackedItem
  onOpen: (id: string) => void
}

const STATUS_META = {
  aktif: { label: 'Devam Ediyor', dot: 'bg-[#479ffa]', text: 'text-[#cccccc]' },
  beklemede: { label: 'Beklemede', dot: 'bg-[#ffa16c]', text: 'text-[#ffa16c]' },
  tamamlandi: { label: 'Tamamlandı', dot: 'bg-[#4ebe96]', text: 'text-[#4ebe96]' },
}

function formatBranchChipLabel(title: string): string {
  const lower = title.toLowerCase()
  if (lower.includes('materyal') && lower.includes('metot')) {
    return 'Materyal Metot'
  }
  return title.split(' ')[0]
}

export function ItemCard({ item, onOpen }: ItemCardProps) {
  const progress = calcItemProgress(item)
  const openNeeds = countOpenNeeds(item)
  const latestOpenNeed = item.needs.find((n) => !n.resolved) ?? null
  const activeBranch = getActiveBranch(item)
  const statusMeta =
    item.journal?.status === 'yayinlandi'
      ? { label: 'Yayınlandı', dot: 'bg-[#4ebe96]', text: 'text-[#4ebe96]' }
      : item.journal?.status === 'bekleniyor'
      ? { label: 'Cevap Bekleniyor', dot: 'bg-[#ffa16c]', text: 'text-[#ffa16c]' }
      : item.journal?.status === 'revizyon'
      ? { label: 'Revizyonda', dot: 'bg-[#479ffa]', text: 'text-[#479ffa]' }
      : STATUS_META[item.status]
  const remaining = daysRemaining(item.targetDate)

  return (
    <article
      onClick={() => onOpen(item.id)}
      className="fey-card group flex flex-col justify-between p-5 md:p-6 cursor-pointer transition-all duration-200 hover:border-white/20 hover:bg-[#1c1c1c]"
    >
      {/* Top row: badges */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <span className="fey-pill inline-flex items-center gap-1.5 border border-white/[0.12] bg-[#131313] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#cccccc]">
              {item.type === 'makale' ? (
                <FileText className="h-3 w-3 text-[#ffa16c]" />
              ) : (
                <FolderKanban className="h-3 w-3 text-[#479ffa]" />
              )}
              {item.type === 'makale' ? 'Makale' : 'Proje'}
            </span>
            <span className={`fey-pill inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium ${statusMeta.text}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
              {statusMeta.label}
            </span>
          </div>
          <ArrowUpRight className="h-4 w-4 text-[#525252] transition group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>

        {/* Title & Summary */}
        <h3 className="fey-heading text-[19px] text-white mb-2 line-clamp-2">
          {item.title}
        </h3>
        {item.summary && (
          <p className="text-[13px] leading-relaxed text-[#868f97] line-clamp-2 mb-4">
            {item.summary}
          </p>
        )}

        {/* Latest Open Need (only rendered when one exists) */}
        {latestOpenNeed && (
          <div className="mb-4 rounded-[10px] border border-[#ffa16c]/25 bg-[#ffa16c]/8 px-3 py-2 text-[11.5px] leading-snug">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-3.5 w-3.5 text-[#ffa16c] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="text-[#ffa16c] font-medium">En son istenen: </span>
                <span className="text-[#e6e6e6] line-clamp-2">{latestOpenNeed.text}</span>
              </div>
            </div>
          </div>
        )}

        {/* Meta line */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[#868f97] mb-5">
          {item.advisor && (
            <span className="inline-flex items-center gap-1">
              <User className="h-3 w-3 text-[#525252]" />
              {item.advisor}
            </span>
          )}
          {item.venue && (
            <span className="text-[#cccccc]/80">· {item.venue}</span>
          )}
        </div>
      </div>

      {/* Bottom section: Progress + Branch Mini-pills + Footer */}
      <div className="pt-4 border-t border-white/[0.06]">
        {/* Percentage row */}
        <div className="flex items-end justify-between gap-3 mb-2.5">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#868f97] mb-0.5">
              Aktif Aşama
            </div>
            <div className="truncate text-[12px] font-medium text-[#e6e6e6]">
              {activeBranch ? activeBranch.title : 'Henüz dal eklenmedi'}
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="font-tnum text-[32px] font-bold leading-none tracking-[-0.06em] text-white">
              {progress.percent}
            </span>
            <span className="font-tnum text-[13px] font-medium text-[#868f97] ml-0.5">%</span>
          </div>
        </div>

        {/* Main Progress Bar */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08] mb-3.5">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${progress.percent}%`,
              backgroundColor: progress.percent === 100 ? '#4ebe96' : '#479ffa',
            }}
          />
        </div>

        {/* Branch Mini Progress Segments */}
        {item.branches.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {item.branches.slice(0, 5).map((branch) => {
              const bp = calcBranchProgress(branch)
              const isDone = bp.total > 0 && bp.done === bp.total
              return (
                <span
                  key={branch.id}
                  title={`${branch.title}: ${bp.done}/${bp.total} (${bp.percent}%)`}
                  className={`fey-pill inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-tnum border ${
                    isDone
                      ? 'border-[#4ebe96]/40 bg-[#4ebe96]/10 text-[#4ebe96]'
                      : bp.percent > 0
                      ? 'border-white/[0.12] bg-[#131313] text-[#cccccc]'
                      : 'border-white/[0.06] bg-transparent text-[#6f7780]'
                  }`}
                >
                  <span className="max-w-[120px] truncate">{formatBranchChipLabel(branch.title)}</span>
                  <span>{bp.percent}%</span>
                </span>
              )
            })}
            {item.branches.length > 5 && (
              <span className="fey-pill px-2 py-0.5 text-[10px] text-[#868f97]">
                +{item.branches.length - 5}
              </span>
            )}
          </div>
        )}

        {/* Footer metadata */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#868f97]">
          <div className="flex items-center gap-3">
            <span className="font-tnum">
              {progress.done}/{progress.total} adım
            </span>
            {openNeeds > 0 && (
              <span className="inline-flex items-center gap-1 text-[#ffa16c]">
                <AlertCircle className="h-3 w-3" />
                {openNeeds} ihtiyaç
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {item.targetDate ? (
              <span
                className={`inline-flex items-center gap-1 font-tnum ${
                  remaining !== null && remaining < 7 && item.status !== 'tamamlandi'
                    ? 'text-[#ffa16c]'
                    : 'text-[#868f97]'
                }`}
              >
                <Calendar className="h-3 w-3" />
                {formatDateTR(item.targetDate)}
              </span>
            ) : (
              <span>{formatRelativeDate(item.updatedAt)}</span>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
