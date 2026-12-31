import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { BranchFile, GitHubUser, TrackerDatabase, WordAttachment } from '../types'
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

export async function fetchSharedWorkspace(): Promise<TrackerDatabase | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('tracker_workspace')
    .select('data')
    .eq('id', 'shared')
    .maybeSingle()

  if (error) {
    throw new Error(error.message)
  }
  if (!data?.data) return null
  return data.data as TrackerDatabase
}

export async function saveSharedWorkspace(
  db: TrackerDatabase,
  actorLogin: string
): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('tracker_workspace').upsert(
    {
      id: 'shared',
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
  onUpdate: (db: TrackerDatabase) => void
): () => void {
  if (!supabase) return () => {}
  const channel = supabase
    .channel('takip_shared_workspace')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'tracker_workspace',
        filter: 'id=eq.shared',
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

export const WORD_BUCKET = 'takip-docs'

function sanitizeFileName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120)
}

export async function uploadWordFile(params: {
  file: File
  displayName: string
  itemId: string
  taskId: string
  actorLogin: string
  versionNumber: number
}): Promise<WordAttachment> {
  if (!supabase) {
    throw new Error('Supabase bağlantısı aktif değil.')
  }
  const safeName = sanitizeFileName(params.displayName)
  const storagePath = `${params.itemId}/${params.taskId}/v${params.versionNumber}_${Date.now()}_${safeName}`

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
      `Dosya yüklenemedi: ${error.message}. (Supabase'de "${WORD_BUCKET}" bucket'ının oluşturulduğundan emin olun.)`
    )
  }

  const { data: pubData } = supabase.storage.from(WORD_BUCKET).getPublicUrl(storagePath)

  return {
    id: uid('doc'),
    name: params.displayName,
    size: params.file.size,
    storagePath,
    url: pubData.publicUrl,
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
  itemId: string
  branchId: string
  actorLogin: string
  note?: string
}): Promise<BranchFile> {
  if (!supabase) {
    throw new Error('Supabase bağlantısı aktif değil.')
  }
  const safeName = sanitizeFileName(params.file.name)
  const storagePath = `${params.itemId}/folder_${params.branchId}/${Date.now()}_${safeName}`

  const { error } = await supabase.storage
    .from(WORD_BUCKET)
    .upload(storagePath, params.file, {
      upsert: true,
      contentType: params.file.type || 'application/octet-stream',
    })

  if (error) {
    throw new Error(
      `Dosya yüklenemedi: ${error.message}. (Supabase'de "${WORD_BUCKET}" bucket'ının oluşturulduğundan emin olun.)`
    )
  }

  const { data: pubData } = supabase.storage.from(WORD_BUCKET).getPublicUrl(storagePath)

  return {
    id: uid('fld'),
    name: params.file.name,
    size: params.file.size,
    mimeType: params.file.type || 'application/octet-stream',
    storagePath,
    url: pubData.publicUrl,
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
