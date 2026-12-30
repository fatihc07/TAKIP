export type ItemType = 'makale' | 'proje'

export type ItemStatus = 'aktif' | 'beklemede' | 'tamamlandi'

export type OwnerRole = 'Sen' | 'Hoca' | 'Ortak'

export type Priority = 'normal' | 'yuksek' | 'kritik'

export interface SubTask {
  id: string
  title: string
  done: boolean
  completedAt?: string
  completedBy?: string
}

export interface TaskItem {
  id: string
  title: string
  note?: string
  done: boolean
  completedAt?: string
  completedBy?: string
  dueDate?: string
  owner: OwnerRole
  priority: Priority
  subTasks: SubTask[]
}

export interface Branch {
  id: string
  title: string
  description?: string
  owner: OwnerRole
  collapsed?: boolean
  tasks: TaskItem[]
}

export interface NeedItem {
  id: string
  text: string
  owner: OwnerRole
  resolved: boolean
  createdAt: string
  resolvedAt?: string
  resolvedBy?: string
}

export interface MeetingNote {
  id: string
  date: string // YYYY-MM-DD or ISO
  topic: string
  decisions: string
  author: string
  createdAt: string
}

export interface ActivityEvent {
  id: string
  itemId: string
  itemTitle: string
  type: 'task_done' | 'task_undone' | 'branch_added' | 'note_added' | 'need_added' | 'need_resolved' | 'item_created' | 'status_changed'
  message: string
  actor: string
  timestamp: string
}

export interface TrackedItem {
  id: string
  type: ItemType
  title: string
  summary: string
  venue: string // e.g., IEEE Access, TÜBİTAK 1001, Lisans Bitirme
  advisor: string // e.g., Prof. Dr. Ahmet Yılmaz
  status: ItemStatus
  currentFocus: string // "Şu an neredeyiz?" single line
  startDate: string // YYYY-MM-DD
  targetDate: string // YYYY-MM-DD
  link?: string // Overleaf / GitHub / Drive link
  collaborators: string[]
  branches: Branch[]
  needs: NeedItem[]
  notes: MeetingNote[]
  createdAt: string
  updatedAt: string
}

export interface TrackerDatabase {
  version: number
  updatedAt: string
  updatedBy: string
  items: TrackedItem[]
  activity: ActivityEvent[]
}

export interface GitHubUser {
  login: string
  name: string | null
  avatar_url: string
  html_url: string
}

export interface GitHubConfig {
  token: string
  owner: string
  repo: string
  branch: string
  path: string
  autoSync: boolean
}

export type ActiveTab = 'genel' | 'makale' | 'proje' | 'zaman'
