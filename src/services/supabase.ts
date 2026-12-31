import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { BranchFile, GitHubUser, RoomInfo, RoomJoinRequest, TrackerDatabase, WordAttachment } from '../types'
import { uid } from '../utils/metrics'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || ''
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || ''

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function extractGitHubUser(session: Session | null): GitHubUser | null {
  if (!session?.user) return null
  const meta = session.user.user_metadata ?? {}
  const login =
    (typeof meta.user_name === 'string' && meta.user_name) ||
    (typeof meta.preferred_username === 'string' && meta.preferred_username) ||
    session.user.email?.split('@')[0] ||
    'kullanici'
  const name =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    null
  const avatar_url =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    `https://github.com/${encodeURIComponent(login)}.png`
  return {
    login,
    name,
    avatar_url,
    html_url: `https://github.com/${encodeURIComponent(login)}`,
  }
}

export async function signInWithGitHub(): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase henüz yapılandırılmadı.')
  }
  const redirectTo = `${window.location.origin}${window.location.pathname}`
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo,
    },
  })
  if (error) {
    throw new Error(error.message)
  }
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return
  await supabase.auth.signOut()
}

export async function fetchSharedWorkspace(roomId = 'shared'): Promise<TrackerDatabase | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('tracker_workspace')
    .select('data')
    .eq('id', roomId)
    .maybeSingle()

  if (error) {
    throw new Error(error.message)
  }
  if (!data?.data) return null
  return data.data as TrackerDatabase
}

export async function saveSharedWorkspace(
  db: TrackerDatabase,
  actorLogin: string,
  roomId = 'shared'
): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('tracker_workspace').upsert(
    {
      id: roomId,
      data: db,
      updated_at: new Date().toISOString(),
      updated_by: actorLogin,
    },
    { onConflict: 'id' }
  )
  if (error) {
    throw new Error(error.message)
  }
}

export function subscribeSharedWorkspace(
  roomId: string,
  onUpdate: (db: TrackerDatabase) => void
): () => void {
  if (!supabase) return () => {}
  const channel = supabase
    .channel(`takip_room_${roomId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'tracker_workspace',
        filter: `id=eq.${roomId}`,
      },
      (payload) => {
        const next = (payload.new as { data?: TrackerDatabase } | null)?.data
        if (next && Array.isArray(next.items)) {
          onUpdate(next)
        }
      }
    )
    .subscribe()

  return () => {
    void supabase.removeChannel(channel)
  }
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 4; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return `TK-${out}`
}

export async function listUserRooms(): Promise<RoomInfo[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('tracker_rooms')
    .select('id, name, invite_code, created_by, created_at')
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(error.message)
  }
  return (data ?? []) as RoomInfo[]
}

export async function createRoom(name: string, actorLogin: string): Promise<RoomInfo> {
  if (!supabase) throw new Error('Supabase bağlantısı aktif değil.')
  const invite_code = generateInviteCode()
  const { data, error } = await supabase
    .from('tracker_rooms')
    .insert({ name: name.trim(), invite_code, created_by: actorLogin })
    .select('id, name, invite_code, created_by, created_at')
    .single()

  if (error) throw new Error(error.message)

  // Add creator to room members
  const { error: memErr } = await supabase.from('tracker_room_members').insert({
    room_id: data.id,
    user_login: actorLogin,
  })
  if (memErr) throw new Error(memErr.message)

  // Initialize empty isolated workspace for this room
  await supabase.from('tracker_workspace').upsert(
    {
      id: data.id,
      data: {
        version: 2,
        updatedAt: new Date().toISOString(),
        updatedBy: actorLogin,
        members: [],
        items: [],
        activity: [],
      },
      updated_at: new Date().toISOString(),
      updated_by: actorLogin,
    },
    { onConflict: 'id' }
  )

  return data as RoomInfo
}

export async function requestJoinRoomByCode(
  code: string,
  actorLogin: string
): Promise<{ status: 'pending' | 'already_member'; room_id: string; room_name: string }> {
  if (!supabase) throw new Error('Supabase bağlantısı aktif değil.')
  const { data, error } = await supabase.rpc('request_join_room_by_code', {
    p_code: code.trim(),
    p_login: actorLogin,
  })
  if (error) throw new Error(error.message)
  return data as { status: 'pending' | 'already_member'; room_id: string; room_name: string }
}

export async function listIncomingRoomRequests(): Promise<RoomJoinRequest[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('tracker_room_requests')
    .select('id, room_id, requester_id, requester_login, status, created_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)
  return (data ?? []) as RoomJoinRequest[]
}

export async function approveRoomRequest(requestId: string): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.rpc('approve_room_request', { p_request_id: requestId })
  if (error) throw new Error(error.message)
}

export async function rejectRoomRequest(requestId: string): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.rpc('reject_room_request', { p_request_id: requestId })
  if (error) throw new Error(error.message)
}

export async function deleteRoom(roomId: string): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('tracker_rooms').delete().eq('id', roomId)
  if (error) throw new Error(error.message)
}

export const WORD_BUCKET = 'takip-docs'

function sanitizeFileName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120)
}

export async function getSignedFileUrl(
  storagePath: string,
  downloadName?: string
): Promise<string> {
  if (!supabase) {
    throw new Error('Supabase bağlantısı aktif değil.')
  }
  const { data, error } = await supabase.storage
    .from(WORD_BUCKET)
    .createSignedUrl(
      storagePath,
      300, // 5 dakika geçerli güvenli bağlantı
      downloadName ? { download: downloadName } : undefined
    )

  if (error || !data?.signedUrl) {
    throw new Error(
      `Güvenli indirme bağlantısı alınamadı: ${error?.message ?? 'Yetkisiz erişim veya dosya bulunamadı.'}`
    )
  }
  return data.signedUrl
}

export async function openSignedFile(storagePath: string, downloadName?: string): Promise<void> {
  const url = await getSignedFileUrl(storagePath, downloadName)
  const a = document.createElement('a')
  a.href = url
  a.target = '_blank'
  a.rel = 'noreferrer'
  if (downloadName) a.download = downloadName
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export async function uploadWordFile(params: {
  file: File
  displayName: string
  roomId: string
  itemId: string
  taskId: string
  actorLogin: string
  versionNumber: number
}): Promise<WordAttachment> {
  if (!supabase) {
    throw new Error('Supabase bağlantısı aktif değil.')
  }
  const safeName = sanitizeFileName(params.displayName)
  // Scope path by roomId so Storage RLS enforces strict room membership isolation
  const storagePath = `${params.roomId}/${params.itemId}/${params.taskId}/v${params.versionNumber}_${Date.now()}_${safeName}`

  const { error } = await supabase.storage
    .from(WORD_BUCKET)
    .upload(storagePath, params.file, {
      upsert: true,
      contentType:
        params.file.type ||
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })

  if (error) {
    throw new Error(
      `Dosya yüklenemedi: ${error.message}. (Supabase'de "${WORD_BUCKET}" bucket'ının ve RLS izinlerinin ayarlı olduğundan emin olun.)`
    )
  }

  return {
    id: uid('doc'),
    name: params.displayName,
    size: params.file.size,
    storagePath,
    url: '', // Private bucket: always fetched dynamically via short-lived signed URL
    uploadedAt: new Date().toISOString(),
    uploadedBy: params.actorLogin,
    versionNumber: params.versionNumber,
  }
}

export async function deleteWordFile(storagePath: string): Promise<void> {
  if (!supabase) return
  await supabase.storage.from(WORD_BUCKET).remove([storagePath])
}

export async function uploadBranchFile(params: {
  file: File
  roomId: string
  itemId: string
  branchId: string
  actorLogin: string
  note?: string
}): Promise<BranchFile> {
  if (!supabase) {
    throw new Error('Supabase bağlantısı aktif değil.')
  }
  const safeName = sanitizeFileName(params.file.name)
  // Scope path by roomId so Storage RLS enforces strict room membership isolation
  const storagePath = `${params.roomId}/${params.itemId}/folder_${params.branchId}/${Date.now()}_${safeName}`

  const { error } = await supabase.storage
    .from(WORD_BUCKET)
    .upload(storagePath, params.file, {
      upsert: true,
      contentType: params.file.type || 'application/octet-stream',
    })

  if (error) {
    throw new Error(
      `Dosya yüklenemedi: ${error.message}. (Supabase'de "${WORD_BUCKET}" bucket'ının ve RLS izinlerinin ayarlı olduğundan emin olun.)`
    )
  }

  return {
    id: uid('fld'),
    name: params.file.name,
    size: params.file.size,
    mimeType: params.file.type || 'application/octet-stream',
    storagePath,
    url: '', // Private bucket: always fetched dynamically via short-lived signed URL
    uploadedAt: new Date().toISOString(),
    uploadedBy: params.actorLogin,
    note: params.note?.trim() || undefined,
  }
}

export interface BackupSnapshot {
  id: string
  summary: string
  created_by: string
  created_at: string
  data: TrackerDatabase
}

export async function saveBackupSnapshot(
  db: TrackerDatabase,
  actorLogin: string,
  summary: string
): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('tracker_backups').insert({
    data: db,
    summary: summary || 'Otomatik yedek',
    created_by: actorLogin,
  })
  if (error) {
    // Non-fatal if table isn't created yet; surfaced clearly in BackupModal
    throw new Error(error.message)
  }
}

export async function listBackupSnapshots(limit = 25): Promise<BackupSnapshot[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('tracker_backups')
    .select('id, summary, created_by, created_at, data')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    throw new Error(error.message)
  }
  return (data ?? []) as BackupSnapshot[]
}

export async function deleteBackupSnapshot(id: string): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('tracker_backups').delete().eq('id', id)
  if (error) {
    throw new Error(error.message)
  }
}
