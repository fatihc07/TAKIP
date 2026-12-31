export type ItemType = 'makale' | 'proje'

export type ItemStatus = 'aktif' | 'beklemede' | 'tamamlandi'

export type OwnerRole = string

export type Priority = 'normal' | 'yuksek' | 'kritik'

export interface MemberInfo {
  login: string
  name: string | null
  avatar_url: string
  lastSeenAt: string
}

export interface SubTask {
  id: string
  title: string
  done: boolean
  completedAt?: string
  completedBy?: string
}

export interface WordAttachment {
  id: string
  name: string
  size: number
  storagePath: string
  url: string
  uploadedAt: string
  uploadedBy: string
  versionNumber: number
}

export interface BranchFile {
  id: string
  name: string
  size: number
  mimeType: string
  storagePath: string
  url: string
  uploadedAt: string
  uploadedBy: string
  note?: string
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
  attachments?: WordAttachment[]
}

export interface Branch {
  id: string
  title: string
  description?: string
  owner: OwnerRole
  collapsed?: boolean
  completedAt?: string
  completedBy?: string
  targetDate?: string
  isRevision?: boolean
  revisionRound?: number
  tasks: TaskItem[]
  finalAttachment?: WordAttachment
  folderFiles?: BranchFile[]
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

export type JournalStatus = 'hazirlik' | 'bekleniyor' | 'revizyon' | 'yayinlandi'

export interface JournalEvent {
  id: string
  type: 'gonderildi' | 'cevap_revizyon' | 'tekrar_gonderildi' | 'yayinlandi' | 'reddedildi'
  journalName: string
  note?: string
  round: number
  date: string // YYYY-MM-DD or ISO
  actor: string
}

export interface JournalState {
  status: JournalStatus
  journalName: string
  journalInfo?: string
  round: number
  submittedAt?: string
  publishedAt?: string
  finalAttachment?: WordAttachment
  history: JournalEvent[]
}

export interface ActivityEvent {
  id: string
  itemId: string
  itemTitle: string
  type:
    | 'task_done'
    | 'task_undone'
    | 'branch_added'
    | 'note_added'
    | 'need_added'
    | 'need_resolved'
    | 'item_created'
    | 'status_changed'
    | 'journal_event'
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
  journal?: JournalState
  createdBy?: string
  lastUpdatedBy?: string
  lastUpdateMessage?: string
  createdAt: string
  updatedAt: string
}

export interface TrackerDatabase {
  version: number
  updatedAt: string
  updatedBy: string
  members?: MemberInfo[]
  items: TrackedItem[]
  activity: ActivityEvent[]
}

export interface GitHubUser {
  login: string
  name: string | null
  avatar_url: string
  html_url: string
}

export interface RoomInfo {
  id: string
  name: string
  invite_code: string
  created_by: string
  created_at: string
  member_count?: number
}

export interface RoomJoinRequest {
  id: string
  room_id: string
  room_name?: string
  requester_id: string
  requester_login: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
}

export type ActiveTab = 'genel' | 'makale' | 'proje' | 'zaman' | 'hareket'
