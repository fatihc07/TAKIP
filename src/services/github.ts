import type { GitHubConfig, GitHubUser, TrackerDatabase } from '../types'

const STORAGE_DB_KEY = 'takip_database_v1'
const STORAGE_GH_CONFIG_KEY = 'takip_github_config_v1'
const STORAGE_GH_USER_KEY = 'takip_github_user_v1'

export function detectRepoFromLocation(): { owner: string; repo: string } {
  if (typeof window === 'undefined') return { owner: 'fatihc07', repo: 'TAKIP' }
  const host = window.location.hostname
  const pathParts = window.location.pathname.split('/').filter(Boolean)
  if (host.endsWith('.github.io')) {
    const owner = host.replace('.github.io', '')
    const repo = pathParts[0] || `${owner}.github.io`
    return { owner, repo }
  }
  return { owner: 'fatihc07', repo: 'TAKIP' }
}

export function loadLocalDb(): TrackerDatabase | null {
  try {
    const raw = localStorage.getItem(STORAGE_DB_KEY)
    if (!raw) return null
    return JSON.parse(raw) as TrackerDatabase
  } catch {
    return null
  }
}

export function saveLocalDb(db: TrackerDatabase): void {
  try {
    localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db))
  } catch {
    // ignore storage quota issues
  }
}

export function loadGitHubConfig(): GitHubConfig {
  const detected = detectRepoFromLocation()
  const fallback: GitHubConfig = {
    token: '',
    owner: detected.owner,
    repo: detected.repo,
    branch: 'main',
    path: 'data/tracker.json',
    autoSync: true,
  }
  try {
    const raw = localStorage.getItem(STORAGE_GH_CONFIG_KEY)
    if (!raw) return fallback
    return { ...fallback, ...(JSON.parse(raw) as Partial<GitHubConfig>) }
  } catch {
    return fallback
  }
}

export function saveGitHubConfig(config: GitHubConfig): void {
  try {
    localStorage.setItem(STORAGE_GH_CONFIG_KEY, JSON.stringify(config))
  } catch {
    // ignore
  }
}

export function loadCachedUser(): GitHubUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_GH_USER_KEY)
    if (!raw) return null
    return JSON.parse(raw) as GitHubUser
  } catch {
    return null
  }
}

export function saveCachedUser(user: GitHubUser | null): void {
  try {
    if (!user) {
      localStorage.removeItem(STORAGE_GH_USER_KEY)
    } else {
      localStorage.setItem(STORAGE_GH_USER_KEY, JSON.stringify(user))
    }
  } catch {
    // ignore
  }
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '')
  const binary = atob(clean)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

function ghHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

export async function fetchGitHubUser(token: string): Promise<GitHubUser> {
  const res = await fetch('https://api.github.com/user', {
    headers: ghHeaders(token),
  })
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('Token geçersiz veya süresi dolmuş. Lütfen kontrol edin.')
    }
    throw new Error(`GitHub kullanıcı bilgisi alınamadı (HTTP ${res.status}).`)
  }
  const data = await res.json()
  return {
    login: data.login,
    name: data.name ?? null,
    avatar_url: data.avatar_url,
    html_url: data.html_url,
  }
}

export interface PullResult {
  db: TrackerDatabase | null
  sha: string | null
  exists: boolean
}

export async function pullDatabaseFromGitHub(config: GitHubConfig): Promise<PullResult> {
  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${config.path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}?ref=${encodeURIComponent(config.branch)}`

  const res = await fetch(url, {
    headers: ghHeaders(config.token),
    cache: 'no-store',
  })

  if (res.status === 404) {
    return { db: null, sha: null, exists: false }
  }

  if (!res.ok) {
    throw new Error(`Veri dosyası okunamadı (HTTP ${res.status}). Repo adını ve token yetkisini kontrol edin.`)
  }

  const json = await res.json()
  if (!json.content) {
    return { db: null, sha: json.sha ?? null, exists: true }
  }

  const decoded = decodeBase64Utf8(json.content)
  const db = JSON.parse(decoded) as TrackerDatabase
  return { db, sha: json.sha ?? null, exists: true }
}

export async function pushDatabaseToGitHub(
  config: GitHubConfig,
  db: TrackerDatabase,
  actorLogin: string,
  knownSha?: string | null
): Promise<{ sha: string }> {
  let sha = knownSha ?? null

  if (!sha) {
    const latest = await pullDatabaseFromGitHub(config)
    sha = latest.sha
  }

  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${config.path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`

  const body: Record<string, unknown> = {
    message: `chore(takip): güncelleme (${actorLogin} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')})`,
    content: encodeBase64Utf8(JSON.stringify(db, null, 2)),
    branch: config.branch,
  }
  if (sha) body.sha = sha

  let res = await fetch(url, {
    method: 'PUT',
    headers: {
      ...ghHeaders(config.token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  // Retry once on SHA conflict by fetching latest sha
  if (res.status === 409) {
    const fresh = await pullDatabaseFromGitHub(config)
    if (fresh.sha) {
      body.sha = fresh.sha
      res = await fetch(url, {
        method: 'PUT',
        headers: {
          ...ghHeaders(config.token),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`GitHub'a kaydedilemedi (HTTP ${res.status}). ${errText.slice(0, 140)}`)
  }

  const json = await res.json()
  return { sha: json.content?.sha ?? '' }
}
