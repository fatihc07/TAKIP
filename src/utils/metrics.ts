import type { Branch, TrackedItem, TrackerDatabase } from '../types'

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

export interface ProgressStats {
  done: number
  total: number
  percent: number
}

export function calcBranchProgress(branch: Branch): ProgressStats {
  let total = 0
  let done = 0
  for (const t of branch.tasks) {
    total += 1
    if (t.done) done += 1
    if (t.subTasks && t.subTasks.length > 0) {
      total += t.subTasks.length
      done += t.subTasks.filter((s) => s.done).length
    }
  }
  const percent = total === 0 ? 0 : Math.round((done / total) * 100)
  return { done, total, percent }
}

export function calcItemProgress(item: TrackedItem): ProgressStats {
  let total = 0
  let done = 0
  for (const b of item.branches) {
    const bp = calcBranchProgress(b)
    total += bp.total
    done += bp.done
  }
  const percent = total === 0 ? 0 : Math.round((done / total) * 100)
  return { done, total, percent }
}

export function calcPortfolioProgress(items: TrackedItem[]): ProgressStats {
  let total = 0
  let done = 0
  for (const item of items) {
    const ip = calcItemProgress(item)
    total += ip.total
    done += ip.done
  }
  const percent = total === 0 ? 0 : Math.round((done / total) * 100)
  return { done, total, percent }
}

export function getActiveBranch(item: TrackedItem): Branch | null {
  for (const b of item.branches) {
    const p = calcBranchProgress(b)
    if (p.total === 0 || p.done < p.total) return b
  }
  return item.branches[item.branches.length - 1] ?? null
}

export function countOpenNeeds(item: TrackedItem): number {
  return item.needs.filter((n) => !n.resolved).length
}

const MONTHS_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

export function formatDateTR(value?: string, withYear = false): string {
  if (!value) return '—'
  const date = value.length === 10 ? new Date(`${value}T12:00:00`) : new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const day = date.getDate()
  const month = MONTHS_TR[date.getMonth()]
  const year = date.getFullYear()
  return withYear ? `${day} ${month} ${year}` : `${day} ${month}`
}

export function formatDateTimeTR(value?: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const day = date.getDate()
  const month = MONTHS_TR[date.getMonth()]
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${day} ${month} · ${hh}:${mm}`
}

export function formatRelativeDate(value?: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const diffMs = Date.now() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return 'Az önce'
  if (diffMin < 60) return `${diffMin} dk önce`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr} sa önce`
  const diffDay = Math.floor(diffHr / 24)
  if (diffDay === 1) return 'Dün'
  if (diffDay < 7) return `${diffDay} gün önce`
  return formatDateTR(value, true)
}

export function daysRemaining(targetDate?: string): number | null {
  if (!targetDate) return null
  const target = new Date(`${targetDate}T23:59:59`)
  if (Number.isNaN(target.getTime())) return null
  const now = new Date()
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function downloadJson(data: TrackerDatabase, filename = 'akademik-takip-yedek.json') {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
