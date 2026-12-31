import { useMemo, useState } from 'react'
import { Check, Copy, FileText, Printer, X } from 'lucide-react'
import type { TrackedItem, TrackerDatabase } from '../types'
import {
  calcBranchProgress,
  calcItemProgress,
  calcPortfolioProgress,
  formatDateTimeTR,
  formatDateTR,
} from '../utils/metrics'

interface ReportModalProps {
  open: boolean
  onClose: () => void
  db: TrackerDatabase
  actorName: string
}

export function ReportModal({ open, onClose, db, actorName }: ReportModalProps) {
  const [scope, setScope] = useState<'all' | 'week' | string>('week')
  const [copied, setCopied] = useState(false)

  const reportItems: TrackedItem[] = useMemo(() => {
    if (scope === 'all' || scope === 'week') return db.items
    return db.items.filter((i) => i.id === scope)
  }, [db.items, scope])

  const portfolio = useMemo(() => calcPortfolioProgress(reportItems), [reportItems])

  const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000
  const recentCompletedTasks = useMemo(() => {
    const rows: { itemTitle: string; branchTitle: string; taskTitle: string; by?: string; at: string }[] = []
    for (const item of reportItems) {
      for (const b of item.branches) {
        for (const t of b.tasks) {
          if (t.done && t.completedAt) {
            const ms = new Date(t.completedAt).getTime()
            if (scope !== 'week' || ms >= weekAgoMs) {
              rows.push({
                itemTitle: item.title,
                branchTitle: b.title,
                taskTitle: t.title,
                by: t.completedBy,
                at: t.completedAt,
              })
            }
          }
        }
      }
    }
    return rows.sort((a, b) => b.at.localeCompare(a.at))
  }, [reportItems, scope, weekAgoMs])

  const openNeedsList = useMemo(() => {
    const rows: { itemTitle: string; text: string; owner: string; createdAt: string }[] = []
    for (const item of reportItems) {
      for (const n of item.needs) {
        if (!n.resolved) {
          rows.push({
            itemTitle: item.title,
            text: n.text,
            owner: n.owner,
            createdAt: n.createdAt,
          })
        }
      }
    }
    return rows
  }, [reportItems])

  const handleCopyText = async () => {
    const lines: string[] = [
      `takip. — ${scope === 'week' ? 'Haftalık Özet Rapor' : 'İlerleme Raporu'}`,
      `Tarih: ${formatDateTimeTR(new Date().toISOString())} · Hazırlayan: @${actorName}`,
      `Genel İlerleme: %${portfolio.percent} (${portfolio.done}/${portfolio.total} adım)`,
      '',
    ]
    for (const item of reportItems) {
      const p = calcItemProgress(item)
      lines.push(`• ${item.title} (${item.type === 'makale' ? 'Makale' : 'Proje'}) — %${p.percent}`)
      for (const b of item.branches) {
        const bp = calcBranchProgress(b)
        lines.push(`  - ${b.title}: %${bp.percent} (${bp.done}/${bp.total})${b.targetDate ? ` [Hedef: ${formatDateTR(b.targetDate, true)}]` : ''}`)
      }
      const openNeeds = item.needs.filter((n) => !n.resolved)
      if (openNeeds.length > 0) {
        lines.push(`  Açık İhtiyaçlar:`)
        for (const n of openNeeds) {
          lines.push(`    ! ${n.text} (${n.owner})`)
        }
      }
      lines.push('')
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  if (!open) return null

  return (
    <div
      className="fey-overlay fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto print-report-root"
      onClick={onClose}
    >
      <div
        className="fey-card w-full max-w-[820px] max-h-[90vh] overflow-y-auto p-5 sm:p-6 md:p-7 animate-in my-auto print-report-root"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Controls (hidden when printing to PDF) */}
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-white/[0.08]">
          <div>
            <h2 className="fey-heading text-[20px] text-white flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#479ffa]" />
              Haftalık Özet / PDF Rapor
            </h2>
            <p className="text-[12px] text-[#868f97] mt-0.5">
              Toplantıya girmeden önce temiz A4 PDF çıktısı al veya metin olarak kopyala.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="fey-input px-3 py-1.5 text-[12px]"
            >
              <option value="week">Son 7 Gün (Haftalık)</option>
              <option value="all">Tüm Geçmiş</option>
              {db.items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="fey-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#4ebe96]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="fey-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-medium cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-[#4ebe96]" />
              PDF / Yazdır
            </button>
            <button
              type="button"
              onClick={onClose}
              className="fey-pill flex h-8 w-8 items-center justify-center border border-white/10 text-[#868f97] hover:text-white cursor-pointer"
              aria-label="Kapat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Clean Printable A4 Report Sheet */}
        <div className="print-sheet rounded-[12px] bg-white text-[#111111] p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-black/15">
            <div>
              <div className="text-[11px] uppercase tracking-[0.1em] text-neutral-500 font-medium">
                takip. · Akademik İlerleme Raporu
              </div>
              <h1 className="text-[24px] font-bold tracking-[-0.03em] text-black mt-0.5">
                {scope === 'week'
                  ? 'Haftalık Özet Raporu'
                  : scope === 'all'
                  ? 'Genel Durum Raporu'
                  : reportItems[0]?.title ?? 'Rapor'}
              </h1>
            </div>
            <div className="text-right text-[11.5px] text-neutral-600 font-tnum">
              <div>Tarih: {formatDateTimeTR(new Date().toISOString())}</div>
              <div>Hazırlayan: @{actorName}</div>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 print-break-avoid">
            <div className="rounded-[10px] border border-black/10 bg-neutral-50 p-3">
              <div className="text-[10px] uppercase tracking-[0.06em] text-neutral-500">Genel İlerleme</div>
              <div className="text-[24px] font-bold font-tnum text-black mt-0.5">%{portfolio.percent}</div>
              <div className="text-[10.5px] text-neutral-500 font-tnum">{portfolio.done}/{portfolio.total} adım</div>
            </div>
            <div className="rounded-[10px] border border-black/10 bg-neutral-50 p-3">
              <div className="text-[10px] uppercase tracking-[0.06em] text-neutral-500">Çalışma Sayısı</div>
              <div className="text-[24px] font-bold font-tnum text-black mt-0.5">{reportItems.length}</div>
            </div>
            <div className="rounded-[10px] border border-black/10 bg-neutral-50 p-3">
              <div className="text-[10px] uppercase tracking-[0.06em] text-neutral-500">
                {scope === 'week' ? 'Son 7 Gün Biten' : 'Tamamlanan'}
              </div>
              <div className="text-[24px] font-bold font-tnum text-emerald-700 mt-0.5">
                {recentCompletedTasks.length}
              </div>
            </div>
            <div className="rounded-[10px] border border-black/10 bg-neutral-50 p-3">
              <div className="text-[10px] uppercase tracking-[0.06em] text-neutral-500">Açık İhtiyaç</div>
              <div className="text-[24px] font-bold font-tnum text-orange-600 mt-0.5">
                {openNeedsList.length}
              </div>
            </div>
          </div>

          {/* Per-item Breakdown */}
          <div className="space-y-4">
            {reportItems.map((item) => {
              const p = calcItemProgress(item)
              return (
                <section
                  key={item.id}
                  className="rounded-[10px] border border-black/12 p-4 space-y-3 print-break-avoid"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-black/10">
                    <div>
                      <span className="text-[10px] uppercase tracking-[0.08em] text-neutral-500 font-semibold">
                        {item.type === 'makale' ? 'Makale' : 'Proje'}
                        {item.journal?.journalName ? ` · ${item.journal.journalName}` : item.venue ? ` · ${item.venue}` : ''}
                      </span>
                      <h3 className="text-[16px] font-bold text-black">{item.title}</h3>
                    </div>
                    <div className="text-right font-tnum">
                      <span className="text-[18px] font-bold text-black">%{p.percent}</span>
                      {item.targetDate && (
                        <div className="text-[10.5px] text-neutral-500">
                          Hedef: {formatDateTR(item.targetDate, true)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Branches table */}
                  <div className="divide-y divide-black/6 text-[12px]">
                    {item.branches.map((b, i) => {
                      const bp = calcBranchProgress(b)
                      const done = bp.total > 0 && bp.done === bp.total
                      return (
                        <div key={b.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="font-medium text-neutral-900">
                            {String(i + 1).padStart(2, '0')}. {b.title}
                            {(b.folderFiles?.length ?? 0) > 0 && (
                              <span className="ml-2 text-[10.5px] font-normal text-neutral-500">
                                ({b.folderFiles?.length} dosya)
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 font-tnum text-[11px] text-neutral-600">
                            {b.targetDate && <span>Hedef: {formatDateTR(b.targetDate, true)}</span>}
                            {done && b.completedAt && (
                              <span className="text-emerald-700 font-medium">
                                ✓ {formatDateTR(b.completedAt, true)}
                              </span>
                            )}
                            <span className="font-semibold text-black min-w-[34px] text-right">
                              %{bp.percent}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>

          {/* Open Needs */}
          {openNeedsList.length > 0 && (
            <section className="space-y-2 print-break-avoid">
              <h3 className="text-[12px] uppercase tracking-[0.08em] font-bold text-orange-700">
                Açık İhtiyaçlar (Ne Lazım?)
              </h3>
              <ul className="space-y-1.5 text-[12px]">
                {openNeedsList.map((n, idx) => (
                  <li key={idx} className="flex items-start justify-between gap-2 rounded-[8px] border border-orange-200 bg-orange-50/70 px-3 py-2">
                    <span>
                      <strong>{n.itemTitle}:</strong> {n.text}
                    </span>
                    <span className="text-[10.5px] text-neutral-600 shrink-0 font-tnum">
                      {n.owner} · {formatDateTimeTR(n.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Recently Completed Tasks */}
          {recentCompletedTasks.length > 0 && (
            <section className="space-y-2 print-break-avoid">
              <h3 className="text-[12px] uppercase tracking-[0.08em] font-bold text-emerald-700">
                {scope === 'week' ? 'Son 7 Günde Tamamlanan Adımlar' : 'Tamamlanan Adımlar'}
              </h3>
              <div className="divide-y divide-black/10 border-t border-b border-black/10 text-[12px]">
                {recentCompletedTasks.slice(0, 20).map((r, idx) => (
                  <div key={idx} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      ✓ <strong>{r.taskTitle}</strong>{' '}
                      <span className="text-neutral-500">({r.branchTitle})</span>
                    </span>
                    <span className="text-[10.5px] text-neutral-600 font-tnum">
                      {formatDateTimeTR(r.at)}{r.by ? ` · @${r.by}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
