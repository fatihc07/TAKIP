import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, FileText, FolderKanban, Loader2, Plus, Search } from 'lucide-react'
import { ActivityView } from './components/ActivityView'
import { BackupModal } from './components/BackupModal'
import { CreateItemModal } from './components/CreateItemModal'
import { DetailView } from './components/DetailView'
import { ItemCard } from './components/ItemCard'
import { LoginPage } from './components/LoginPage'
import { Navbar } from './components/Navbar'
import { ReportModal } from './components/ReportModal'
import { RoomsModal } from './components/RoomsModal'
import { TimelineView } from './components/TimelineView'
import { isAdminUser } from './config'
import { INITIAL_SEED_DATA, buildTemplateBranches } from './data/seed'
import {
  getExistingPushSubscription,
  registerServiceWorker,
  sendPushEvent,
  subscribeToPush,
  unsubscribeFromPush,
} from './services/push'
import {
  approveRoomRequest,
  createRoom,
  deleteRoom,
  deleteWordFile,
  extractGitHubUser,
  fetchSharedWorkspace,
  isSupabaseConfigured,
  listBackupSnapshots,
  listIncomingRoomRequests,
  listUserRooms,
  rejectRoomRequest,
  requestJoinRoomByCode,
  saveBackupSnapshot,
  saveSharedWorkspace,
  signOutUser,
  subscribeSharedWorkspace,
  supabase,
  uploadBranchFile,
  uploadWordFile,
} from './services/supabase'
import type {
  ActiveTab,
  ActivityEvent,
  Branch,
  GitHubUser,
  ItemStatus,
  ItemType,
  MemberInfo,
  OwnerRole,
  Priority,
  RoomInfo,
  RoomJoinRequest,
  TrackedItem,
  TrackerDatabase,
} from './types'
import {
  calcBranchProgress,
  calcPortfolioProgress,
  countOpenNeeds,
  formatDateTR,
  formatRelativeDate,
  uid,
} from './utils/metrics'

function stampBranchCompletion(branch: Branch, now: string, actor: string): Branch {
  const bp = calcBranchProgress(branch)
  if (bp.total > 0 && bp.done === bp.total) {
    return {
      ...branch,
      completedAt: branch.completedAt ?? now,
      completedBy: branch.completedBy ?? actor,
    }
  }
  return {
    ...branch,
    completedAt: undefined,
    completedBy: undefined,
  }
}

const OLD_TEMPLATE_NAMES = new Set([
  'Literatür Taraması',
  'Literatür & Araştırma Sorusu',
  'Veri & Yöntem Tasarımı',
  'Materyal ve Metot',
  'Deneyler & Bulgular',
  'Yazım & Taslak',
  'Yazım',
  'Gönderim & Hakem Süreci',
])

function migrateExistingPaperBranches(db: TrackerDatabase): { db: TrackerDatabase; changed: boolean } {
  let changed = false
  const nextItems = db.items.map((item) => {
    if (item.type !== 'makale') return item
    const core = item.branches.filter((b) => !b.isRevision)
    const revisions = item.branches.filter((b) => b.isRevision)
    const looksLikeOldTemplate = core.some((b) => OLD_TEMPLATE_NAMES.has(b.title))
    if (!looksLikeOldTemplate) return item

    let nextCore = [...core]
    if (nextCore.length === 4) {
      // 4-branch earlier template: insert "Sonuç" at index 3 so 5th remains submission
      const hasSonuc = nextCore.some((b) => b.title === 'Sonuç')
      if (!hasSonuc) {
        changed = true
        nextCore = [
          nextCore[0],
          { ...nextCore[1], title: 'Materyal Metot' },
          { ...nextCore[2], title: 'Deneyler ve Tartışma' },
          {
            id: uid('br'),
            title: 'Sonuç',
            description: 'Sonuç bölümü, özet, kaynakça ve taslak bütünlük kontrolü.',
            owner: 'Ortak',
            tasks: [
              { id: uid('tk'), title: 'Sonuç ve sınırlılıklar bölümünün yazımı', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [], attachments: [] },
              { id: uid('tk'), title: 'Özet (Abstract), başlık ve kaynakça kontrolü', done: false, owner: 'Ortak', priority: 'normal', subTasks: [], attachments: [] },
              { id: uid('tk'), title: 'Son taslak okuması ve düzeltmeler', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [], attachments: [] },
            ],
          },
          nextCore[3],
        ]
      }
    } else if (nextCore.length >= 5) {
      // Ensure 2nd = Materyal Metot, 3rd = Deneyler ve Tartışma, 4th = Sonuç; keep 5th untouched
      const desiredTitles: [number, string][] = [
        [1, 'Materyal Metot'],
        [2, 'Deneyler ve Tartışma'],
        [3, 'Sonuç'],
      ]
      for (const [idx, title] of desiredTitles) {
        if (nextCore[idx] && nextCore[idx].title !== title) {
          changed = true
          nextCore[idx] = { ...nextCore[idx], title }
        }
      }
    }

    if (!changed) return item
    return { ...item, branches: [...nextCore, ...revisions] }
  })

  if (!changed) return { db, changed: false }
  return {
    db: {
      ...db,
      items: nextItems,
      updatedAt: new Date().toISOString(),
    },
    changed: true,
  }
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)
  const [ghUser, setGhUser] = useState<GitHubUser | null>(null)

  const [db, setDb] = useState<TrackerDatabase>(INITIAL_SEED_DATA)
  const [activeTab, setActiveTab] = useState<ActiveTab>('genel')
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'hepsi' | ItemStatus>('hepsi')
  const [journalFilter, setJournalFilter] = useState<'hepsi' | 'hazirlik' | 'bekleniyor' | 'revizyon' | 'yayinlandi'>('hepsi')

  const [createOpen, setCreateOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<TrackedItem | null>(null)
  const [backupOpen, setBackupOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [roomsOpen, setRoomsOpen] = useState(false)
  const [rooms, setRooms] = useState<RoomInfo[]>([])
  const [incomingRequests, setIncomingRequests] = useState<RoomJoinRequest[]>([])
  const [roomsSetupMissing, setRoomsSetupMissing] = useState(false)
  const [activeRoomId, setActiveRoomId] = useState<string>(() => {
    try {
      return localStorage.getItem('takip_active_room_id') || 'shared'
    } catch {
      return 'shared'
    }
  })
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null)
  const [pushSubscribed, setPushSubscribed] = useState(false)
  const [pushNotice, setPushNotice] = useState('')

  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle')
  const [syncError, setSyncError] = useState('')
  const skipNextRemoteSaveRef = useRef(true)
  const loadedRoomIdRef = useRef<string | null>(null)
  const saveTimerRef = useRef<number | null>(null)
  const lastBackupAtRef = useRef<number>(0)

  const actorName = ghUser?.login ?? 'Sen'
  const isAdmin = isAdminUser(ghUser?.login)

  // Listen to Supabase Auth state (real GitHub OAuth session)
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }

    let mounted = true

    const applyUser = (next: GitHubUser | null) => {
      setGhUser((prev) => {
        if (!prev && !next) return prev
        if (prev && next && prev.login === next.login && prev.avatar_url === next.avatar_url && prev.name === next.name) {
          return prev
        }
        return next
      })
      setAuthLoading(false)
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return
      applyUser(extractGitHubUser(session))
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return
      applyUser(extractGitHubUser(session))
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const activeRoomName =
    activeRoomId === 'shared'
      ? 'Ana Oda'
      : rooms.find((r) => r.id === activeRoomId)?.name || 'Oda'

  const handleSelectRoom = (roomId: string) => {
    // Cancel any pending save from the previous room so it NEVER writes into the new room
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    loadedRoomIdRef.current = null
    skipNextRemoteSaveRef.current = true
    setSelectedItemId(null)
    setActiveRoomId(roomId)
    try {
      localStorage.setItem('takip_active_room_id', roomId)
    } catch {
      // ignore
    }
  }

  // Load user's private rooms & incoming pending join requests once signed in
  const refreshRoomsAndRequests = useCallback(async () => {
    if (!ghUser || !supabase) return
    try {
      const list = await listUserRooms()
      setRooms(list)
      setRoomsSetupMissing(false)
      if (!isAdminUser(ghUser.login) && activeRoomId === 'shared') {
        if (list.length > 0) {
          handleSelectRoom(list[0].id)
        } else {
          setRoomsOpen(true)
        }
      }
      // Fetch incoming requests only for rooms owned by current user
      const reqs = await listIncomingRoomRequests().catch(() => [] as RoomJoinRequest[])
      const ownedIds = new Set(
        list.filter((r) => r.created_by.toLowerCase() === ghUser.login.toLowerCase()).map((r) => r.id)
      )
      setIncomingRequests(reqs.filter((req) => ownedIds.has(req.room_id)))
    } catch {
      setRoomsSetupMissing(true)
    }
  }, [ghUser, activeRoomId])

  useEffect(() => {
    if (!ghUser || !supabase) return
    void refreshRoomsAndRequests()
    // Refresh pending join requests lightly while tab is open
    const id = window.setInterval(() => {
      void refreshRoomsAndRequests()
    }, 20_000)
    return () => window.clearInterval(id)
  }, [ghUser, refreshRoomsAndRequests])

  // Load active room workspace & subscribe to real-time updates
  useEffect(() => {
    if (!ghUser || !supabase) return

    let active = true
    loadedRoomIdRef.current = null
    skipNextRemoteSaveRef.current = true
    setSyncState('syncing')
    setSyncError('')

    const roomAtStart = activeRoomId

    fetchSharedWorkspace(roomAtStart)
      .then((remote) => {
        if (!active) return
        const base: TrackerDatabase =
          remote && Array.isArray(remote.items) ? remote : INITIAL_SEED_DATA
        const existingMembers: MemberInfo[] = Array.isArray(base.members) ? base.members : []
        const alreadyIn = existingMembers.some(
          (m) => m.login.toLowerCase() === ghUser.login.toLowerCase()
        )
        const now = new Date().toISOString()
        const nextMember: MemberInfo = {
          login: ghUser.login,
          name: ghUser.name,
          avatar_url: ghUser.avatar_url,
          lastSeenAt: now,
        }
        const nextMembers = alreadyIn
          ? existingMembers.map((m) =>
              m.login.toLowerCase() === ghUser.login.toLowerCase() ? nextMember : m
            )
          : [...existingMembers, nextMember]

        const rawDb: TrackerDatabase = {
          ...base,
          members: nextMembers,
        }
        const migrated = migrateExistingPaperBranches(rawDb)
        // Automatically prune orphaned activity entries from previously deleted items
        const validIds = new Set(migrated.db.items.map((i) => i.id))
        const prunedActivity = migrated.db.activity.filter((a) => validIds.has(a.itemId))
        const pruned = prunedActivity.length !== migrated.db.activity.length
        const finalDb: TrackerDatabase = pruned
          ? { ...migrated.db, activity: prunedActivity, updatedAt: new Date().toISOString() }
          : migrated.db

        // Mark this room as safely loaded BEFORE allowing any remote saves
        loadedRoomIdRef.current = roomAtStart
        skipNextRemoteSaveRef.current = true
        setDb(finalDb)
        setSyncState('synced')

        // If we added a new member or migrated/pruned, persist safely using the exact loaded data
        if (!alreadyIn || migrated.changed || pruned) {
          void saveSharedWorkspace(finalDb, ghUser.login, roomAtStart).catch(() => {})
        }
      })
      .catch((err) => {
        if (!active) return
        setSyncState('error')
        setSyncError(err instanceof Error ? err.message : 'Ortak veritabanı okunamadı.')
      })

    const unsubscribe = subscribeSharedWorkspace(roomAtStart, (nextRemote) => {
      if (!active) return
      setDb((current) => {
        // Ignore stale or duplicate snapshots (never overwrite newer local data with older empty state!)
        if (nextRemote.updatedAt === current.updatedAt) return current
        if (
          current.updatedAt &&
          nextRemote.updatedAt &&
          nextRemote.updatedAt < current.updatedAt
        ) {
          return current
        }
        skipNextRemoteSaveRef.current = true
        return nextRemote
      })
      // If currently opened item was deleted by the other user, return cleanly to list
      setSelectedItemId((currentId) => {
        if (!currentId) return null
        return nextRemote.items.some((i) => i.id === currentId) ? currentId : null
      })
      setSyncState('synced')
    })

    return () => {
      active = false
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      unsubscribe()
    }
  }, [ghUser?.login, activeRoomId])

  // Load latest backup timestamp & initialize Service Worker / push subscription status
  useEffect(() => {
    if (!ghUser || !supabase) return
    listBackupSnapshots(1)
      .then((list) => {
        if (list[0]?.created_at) setLastBackupAt(list[0].created_at)
      })
      .catch(() => {})

    void registerServiceWorker().then(() => {
      void getExistingPushSubscription().then((sub) => {
        setPushSubscribed(Boolean(sub))
      })
    })
  }, [ghUser])

  // Persist changes to shared Supabase Postgres workspace + local emergency backup + automatic cloud snapshots
  useEffect(() => {
    try {
      localStorage.setItem('takip_emergency_backup_v1', JSON.stringify(db))
    } catch {
      // ignore storage quota errors
    }

    if (!ghUser || !supabase) return
    // CRITICAL SAFETY GUARD: never save before THIS room has finished loading from Supabase
    if (loadedRoomIdRef.current !== activeRoomId) return
    if (skipNextRemoteSaveRef.current) {
      skipNextRemoteSaveRef.current = false
      return
    }

    const targetRoomId = activeRoomId
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
    setSyncState('syncing')
    saveTimerRef.current = window.setTimeout(() => {
      if (loadedRoomIdRef.current !== targetRoomId) return
      saveSharedWorkspace(db, actorName, targetRoomId)
        .then(() => {
          setSyncState('synced')
          setSyncError('')
          // Automatically save a versioned cloud backup snapshot (throttled to 30s to avoid duplicates)
          const nowMs = Date.now()
          if (nowMs - lastBackupAtRef.current > 30_000) {
            lastBackupAtRef.current = nowMs
            const latestMsg = db.activity[0]?.message || `Otomatik yedek (${db.items.length} çalışma)`
            void saveBackupSnapshot(db, actorName, latestMsg)
              .then(() => setLastBackupAt(new Date().toISOString()))
              .catch(() => {
                // Silent if tracker_backups table isn't created yet
              })
          }
        })
        .catch((err) => {
          setSyncState('error')
          setSyncError(err instanceof Error ? err.message : 'Kaydedilemedi.')
        })
    }, 150)

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
    }
  }, [db, ghUser?.login, actorName, activeRoomId])

  const handleSignOut = async () => {
    await signOutUser()
    setGhUser(null)
    setSelectedItemId(null)
    setDb(INITIAL_SEED_DATA)
    setSyncState('idle')
  }

  const handleTogglePush = async () => {
    setPushNotice('')
    try {
      if (pushSubscribed) {
        await unsubscribeFromPush()
        setPushSubscribed(false)
        setPushNotice('Sistem bildirimleri kapatıldı.')
      } else {
        await subscribeToPush(actorName)
        setPushSubscribed(true)
        setPushNotice('Sistem bildirimleri açıldı.')
      }
      window.setTimeout(() => setPushNotice(''), 3500)
    } catch (err) {
      setPushNotice(err instanceof Error ? err.message : 'Bildirim ayarı değiştirilemedi.')
      window.setTimeout(() => setPushNotice(''), 5000)
    }
  }

  // Helper to commit DB changes + log activity + trigger Web Push to other users
  const updateDb = useCallback(
    (
      updater: (prev: TrackerDatabase) => TrackerDatabase,
      activity?: Omit<ActivityEvent, 'id' | 'actor' | 'timestamp'>
    ) => {
      const now = new Date().toISOString()
      setDb((prev) => {
        const next = updater(prev)
        const nextActivity = activity
          ? [
              {
                ...activity,
                id: uid('act'),
                actor: actorName,
                timestamp: now,
              },
              ...next.activity,
            ].slice(0, 150)
          : next.activity
        return {
          ...next,
          updatedAt: now,
          updatedBy: actorName,
          activity: nextActivity,
        }
      })
      if (activity && ghUser) {
        void sendPushEvent({
          actorLogin: actorName,
          title: `takip. · ${activity.itemTitle}`,
          body: `@${actorName}: ${activity.message}`,
        })
      }
    },
    [actorName, ghUser]
  )

  // Selected item
  const selectedItem = useMemo(
    () => db.items.find((i) => i.id === selectedItemId) ?? null,
    [db.items, selectedItemId]
  )

  // Filtered list for overview / tabs
  const filteredItems = useMemo(() => {
    return db.items.filter((item) => {
      if (activeTab === 'makale' && item.type !== 'makale') return false
      if (activeTab === 'proje' && item.type !== 'proje') return false
      if (activeTab === 'makale' && journalFilter !== 'hepsi') {
        const jStatus = item.journal?.status ?? 'hazirlik'
        if (jStatus !== journalFilter) return false
      } else if (activeTab !== 'makale' && statusFilter !== 'hepsi' && item.status !== statusFilter) {
        return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const hay = `${item.title} ${item.summary} ${item.venue} ${item.advisor} ${item.journal?.journalName ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [db.items, activeTab, statusFilter, journalFilter, searchQuery])

  // Portfolio KPIs
  const portfolio = useMemo(() => calcPortfolioProgress(db.items), [db.items])
  const paperCount = useMemo(() => db.items.filter((i) => i.type === 'makale').length, [db.items])
  const projectCount = useMemo(() => db.items.filter((i) => i.type === 'proje').length, [db.items])
  const totalOpenNeeds = useMemo(
    () => db.items.reduce((sum, item) => sum + countOpenNeeds(item), 0),
    [db.items]
  )
  const latestDoneEvent = useMemo(() => {
    const validIds = new Set(db.items.map((i) => i.id))
    const validActivity = db.activity.filter((a) => validIds.has(a.itemId))
    return validActivity.find((a) => a.type === 'task_done') ?? validActivity[0] ?? null
  }, [db.activity, db.items])

  // CRUD handlers for Create/Edit Item
  const handleSaveItem = (payload: {
    id?: string
    type: ItemType
    title: string
    summary: string
    venue: string
    advisor: string
    status: ItemStatus
    currentFocus: string
    startDate: string
    targetDate: string
    link: string
    templateMode: 'template' | 'empty'
  }) => {
    const now = new Date().toISOString()
    if (payload.id) {
      updateDb((prev) => ({
        ...prev,
        items: prev.items.map((it) =>
          it.id === payload.id
            ? {
                ...it,
                type: payload.type,
                title: payload.title,
                summary: payload.summary,
                venue: payload.venue,
                advisor: payload.advisor,
                status: payload.status,
                currentFocus: payload.currentFocus || it.currentFocus,
                startDate: payload.startDate,
                targetDate: payload.targetDate,
                link: payload.link || undefined,
                updatedAt: now,
              }
            : it
        ),
      }))
      setEditingItem(null)
      return
    }

    const newItem: TrackedItem = {
      id: uid('item'),
      type: payload.type,
      title: payload.title,
      summary: payload.summary,
      venue: payload.venue,
      advisor: payload.advisor,
      status: payload.status,
      currentFocus:
        payload.currentFocus ||
        (payload.templateMode === 'template'
          ? 'İlk dal başlatıldı, adımlar planlanıyor.'
          : 'Süreç dalları oluşturulmayı bekliyor.'),
      startDate: payload.startDate,
      targetDate: payload.targetDate,
      link: payload.link || undefined,
      collaborators: [actorName],
      branches: buildTemplateBranches(payload.type, payload.templateMode),
      needs: [],
      notes: [],
      journal:
        payload.type === 'makale'
          ? {
              status: 'hazirlik',
              journalName: '',
              round: 0,
              history: [],
            }
          : undefined,
      createdBy: actorName,
      lastUpdatedBy: actorName,
      lastUpdateMessage: `Yeni ${payload.type === 'makale' ? 'makale' : 'proje'} oluşturuldu.`,
      createdAt: now,
      updatedAt: now,
    }

    updateDb(
      (prev) => ({
        ...prev,
        items: [newItem, ...prev.items],
      }),
      {
        itemId: newItem.id,
        itemTitle: newItem.title,
        type: 'item_created',
        message: `Yeni ${newItem.type === 'makale' ? 'makale' : 'proje'} oluşturuldu: "${newItem.title}"`,
      }
    )
    setSelectedItemId(newItem.id)
  }

  const mutateSelectedItem = (
    fn: (item: TrackedItem, now: string) => TrackedItem,
    activity?: Omit<ActivityEvent, 'id' | 'itemId' | 'itemTitle' | 'actor' | 'timestamp'>,
    updateSummary?: string
  ) => {
    if (!selectedItem) return
    const now = new Date().toISOString()
    const summaryText = updateSummary ?? activity?.message
    updateDb(
      (prev) => ({
        ...prev,
        items: prev.items.map((it) =>
          it.id === selectedItem.id
            ? {
                ...fn(it, now),
                updatedAt: now,
                lastUpdatedBy: actorName,
                lastUpdateMessage: summaryText ?? it.lastUpdateMessage,
              }
            : it
        ),
      }),
      activity
        ? {
            itemId: selectedItem.id,
            itemTitle: selectedItem.title,
            ...activity,
          }
        : undefined
    )
  }

  const defaultCreateType: ItemType = activeTab === 'proje' ? 'proje' : 'makale'

  // Loading auth state
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0b0b0b] flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#868f97]" />
      </div>
    )
  }

  // Always show LoginPage first until signed in with GitHub
  if (!ghUser) {
    return <LoginPage />
  }

  return (
    <div className="min-h-screen bg-[#0b0b0b] text-white flex flex-col">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenCreate={() => {
          setEditingItem(null)
          setCreateOpen(true)
        }}
        onOpenBackup={() => setBackupOpen(true)}
        onOpenReport={() => setReportOpen(true)}
        onOpenRooms={() => {
          void refreshRoomsAndRequests()
          setRoomsOpen(true)
        }}
        activeRoomName={activeRoomName}
        pendingRequestsCount={incomingRequests.length}
        onTogglePush={() => void handleTogglePush()}
        pushSubscribed={pushSubscribed}
        lastBackupAt={lastBackupAt}
        onSignOut={() => void handleSignOut()}
        ghUser={ghUser}
        isAdmin={isAdmin}
        syncState={syncState}
        hasActiveItem={Boolean(selectedItem)}
        onBackHome={() => setSelectedItemId(null)}
      />

      <main className="no-print mx-auto w-full max-w-[1200px] flex-1 px-3.5 py-6 sm:px-5 sm:py-8 md:px-6 md:py-10">
        {pushNotice && (
          <div className="mb-4 rounded-[12px] border border-white/[0.12] bg-[#191919] px-4 py-2.5 text-[12px] text-[#e6e6e6]">
            {pushNotice}
          </div>
        )}
        {syncError && (
          <div className="mb-5 rounded-[12px] border border-[#ffa16c]/40 bg-[#ffa16c]/10 px-4 py-2.5 text-[12px] text-[#ffa16c] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Senkronizasyon uyarısı: {syncError}</span>
          </div>
        )}

        {selectedItem ? (
          <DetailView
            item={selectedItem}
            actorName={actorName}
            members={db.members ?? []}
            onBack={() => setSelectedItemId(null)}
            onEditItem={() => {
              setEditingItem(selectedItem)
              setCreateOpen(true)
            }}
            onDeleteItem={() => {
              const creator = selectedItem.createdBy || selectedItem.collaborators?.[0]
              if (creator && creator.toLowerCase() !== actorName.toLowerCase()) {
                return
              }
              const id = selectedItem.id
              updateDb((prev) => ({
                ...prev,
                items: prev.items.filter((it) => it.id !== id),
                activity: prev.activity.filter((a) => a.itemId !== id),
              }))
              setSelectedItemId(null)
            }}
            onChangeStatus={(status) => {
              const label =
                status === 'aktif' ? 'Devam Ediyor' : status === 'beklemede' ? 'Beklemede' : 'Tamamlandı'
              mutateSelectedItem(
                (it) => ({ ...it, status }),
                { type: 'status_changed', message: `Durum güncellendi: ${label}` }
              )
            }}
            onUpdateCurrentFocus={(focus) =>
              mutateSelectedItem(
                (it) => ({ ...it, currentFocus: focus }),
                undefined,
                'Güncel durum notu düzenlendi.'
              )
            }
            onAddBranch={(title, description, owner: OwnerRole, targetDate?: string) =>
              mutateSelectedItem(
                (it) => {
                  const nextBranches = [
                    { id: uid('br'), title, description, owner, targetDate, tasks: [] },
                    ...it.branches,
                  ]
                  const latestTarget = nextBranches
                    .map((b) => b.targetDate)
                    .filter((d): d is string => Boolean(d))
                    .sort()
                    .pop()
                  const nextItemTarget =
                    latestTarget && (!it.targetDate || latestTarget > it.targetDate)
                      ? latestTarget
                      : it.targetDate
                  return {
                    ...it,
                    targetDate: nextItemTarget,
                    branches: nextBranches,
                  }
                },
                { type: 'branch_added', message: `Yeni dal eklendi: "${title}"` }
              )
            }
            onMoveBranch={(fromIndex, toIndex) => {
              if (
                fromIndex === toIndex ||
                fromIndex < 0 ||
                toIndex < 0 ||
                fromIndex >= selectedItem.branches.length ||
                toIndex >= selectedItem.branches.length
              ) {
                return
              }
              const moved = selectedItem.branches[fromIndex]
              mutateSelectedItem(
                (it) => {
                  const next = [...it.branches]
                  const [removed] = next.splice(fromIndex, 1)
                  next.splice(toIndex, 0, removed)
                  return { ...it, branches: next }
                },
                undefined,
                moved ? `"${moved.title}" dalının sırası güncellendi.` : 'Dal sıralaması güncellendi.'
              )
            }}
            onUpdateBranchTargetDate={(branchId, targetDate) => {
              const targetBranch = selectedItem.branches.find((b) => b.id === branchId)
              mutateSelectedItem(
                (it) => {
                  const nextBranches = it.branches.map((b) =>
                    b.id === branchId ? { ...b, targetDate: targetDate || undefined } : b
                  )
                  const latestTarget = nextBranches
                    .map((b) => b.targetDate)
                    .filter((d): d is string => Boolean(d))
                    .sort()
                    .pop()
                  const nextItemTarget =
                    latestTarget && (!it.targetDate || latestTarget > it.targetDate)
                      ? latestTarget
                      : it.targetDate
                  return {
                    ...it,
                    targetDate: nextItemTarget,
                    branches: nextBranches,
                  }
                },
                undefined,
                targetBranch
                  ? targetDate
                    ? `${targetBranch.title} tahmini bitiş tarihi ${formatDateTR(targetDate, true)} olarak ayarlandı.`
                    : `${targetBranch.title} tahmini bitiş tarihi kaldırıldı.`
                  : 'Dal tahmini bitiş tarihi güncellendi.'
              )
            }}
            onDeleteBranch={(branchId) => {
              const target = selectedItem.branches.find((b) => b.id === branchId)
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  branches: it.branches.filter((b) => b.id !== branchId),
                }),
                undefined,
                target ? `"${target.title}" dalı silindi.` : 'Bir dal silindi.'
              )
            }}
            onToggleBranchCollapse={(branchId) =>
              mutateSelectedItem((it) => ({
                ...it,
                branches: it.branches.map((b) =>
                  b.id === branchId ? { ...b, collapsed: !b.collapsed } : b
                ),
              }))
            }
            onAddTask={(branchId, title, owner: OwnerRole, priority: Priority, dueDate?: string) => {
              const branch = selectedItem.branches.find((b) => b.id === branchId)
              mutateSelectedItem(
                (it, now) => ({
                  ...it,
                  branches: it.branches.map((b) => {
                    if (b.id !== branchId) return b
                    const nextBranch: Branch = {
                      ...b,
                      tasks: [
                        ...b.tasks,
                        { id: uid('tk'), title, owner, priority, dueDate, done: false, subTasks: [] },
                      ],
                    }
                    return stampBranchCompletion(nextBranch, now, actorName)
                  }),
                }),
                undefined,
                branch
                  ? `${branch.title} dalına "${title}" görevi eklendi.`
                  : `"${title}" görevi eklendi.`
              )
            }}
            onToggleTask={(branchId, taskId) => {
              const branch = selectedItem.branches.find((b) => b.id === branchId)
              const task = branch?.tasks.find((t) => t.id === taskId)
              // Prevent toggling another user's completed tick
              if (
                task?.done &&
                task.completedBy &&
                task.completedBy.toLowerCase() !== actorName.toLowerCase()
              ) {
                return
              }
              const nextDone = !(task?.done ?? false)
              mutateSelectedItem(
                (it, now) => ({
                  ...it,
                  branches: it.branches.map((b) => {
                    if (b.id !== branchId) return b
                    const nextBranch: Branch = {
                      ...b,
                      tasks: b.tasks.map((t) =>
                        t.id === taskId
                          ? {
                              ...t,
                              done: nextDone,
                              completedAt: nextDone ? now : undefined,
                              completedBy: nextDone ? actorName : undefined,
                            }
                          : t
                      ),
                    }
                    return stampBranchCompletion(nextBranch, now, actorName)
                  }),
                }),
                task
                  ? {
                      type: nextDone ? 'task_done' : 'task_undone',
                      message: nextDone
                        ? `${branch ? `${branch.title}: ` : ''}"${task.title}" tiklendi.`
                        : `${branch ? `${branch.title}: ` : ''}"${task.title}" tiki kaldırıldı.`,
                    }
                  : undefined
              )
            }}
            onDeleteTask={(branchId, taskId) => {
              const branch = selectedItem.branches.find((b) => b.id === branchId)
              const task = branch?.tasks.find((t) => t.id === taskId)
              mutateSelectedItem(
                (it, now) => ({
                  ...it,
                  branches: it.branches.map((b) => {
                    if (b.id !== branchId) return b
                    const nextBranch: Branch = { ...b, tasks: b.tasks.filter((t) => t.id !== taskId) }
                    return stampBranchCompletion(nextBranch, now, actorName)
                  }),
                }),
                undefined,
                task
                  ? `${branch ? `${branch.title}: ` : ''}"${task.title}" görevi silindi.`
                  : 'Bir görev silindi.'
              )
            }}
            onAddSubTask={(branchId, taskId, title) =>
              mutateSelectedItem((it, now) => ({
                ...it,
                branches: it.branches.map((b) => {
                  if (b.id !== branchId) return b
                  const nextBranch: Branch = {
                    ...b,
                    tasks: b.tasks.map((t) =>
                      t.id === taskId
                        ? { ...t, subTasks: [...t.subTasks, { id: uid('st'), title, done: false }] }
                        : t
                    ),
                  }
                  return stampBranchCompletion(nextBranch, now, actorName)
                }),
              }))
            }
            onToggleSubTask={(branchId, taskId, subTaskId) => {
              const branch = selectedItem.branches.find((b) => b.id === branchId)
              const task = branch?.tasks.find((t) => t.id === taskId)
              const sub = task?.subTasks.find((s) => s.id === subTaskId)
              // Prevent toggling another user's completed sub-task tick
              if (
                sub?.done &&
                sub.completedBy &&
                sub.completedBy.toLowerCase() !== actorName.toLowerCase()
              ) {
                return
              }
              const nextDone = !(sub?.done ?? false)
              mutateSelectedItem(
                (it, now) => ({
                  ...it,
                  branches: it.branches.map((b) => {
                    if (b.id !== branchId) return b
                    const nextBranch: Branch = {
                      ...b,
                      tasks: b.tasks.map((t) =>
                        t.id === taskId
                          ? {
                              ...t,
                              subTasks: t.subTasks.map((s) =>
                                s.id === subTaskId
                                  ? {
                                      ...s,
                                      done: nextDone,
                                      completedAt: nextDone ? now : undefined,
                                      completedBy: nextDone ? actorName : undefined,
                                    }
                                  : s
                              ),
                            }
                          : t
                      ),
                    }
                    return stampBranchCompletion(nextBranch, now, actorName)
                  }),
                }),
                sub && nextDone
                  ? {
                      type: 'task_done',
                      message: `${branch ? `${branch.title}: ` : ''}"${sub.title}" alt görevi tiklendi.`,
                    }
                  : undefined
              )
            }}
            onDeleteSubTask={(branchId, taskId, subTaskId) =>
              mutateSelectedItem((it, now) => ({
                ...it,
                branches: it.branches.map((b) => {
                  if (b.id !== branchId) return b
                  const nextBranch: Branch = {
                    ...b,
                    tasks: b.tasks.map((t) =>
                      t.id === taskId
                        ? { ...t, subTasks: t.subTasks.filter((s) => s.id !== subTaskId) }
                        : t
                    ),
                  }
                  return stampBranchCompletion(nextBranch, now, actorName)
                }),
              }))
            }
            onUploadTaskWord={async (branchId, taskId, file) => {
              const branchIdx = selectedItem.branches.findIndex((b) => b.id === branchId)
              const branch = branchIdx >= 0 ? selectedItem.branches[branchIdx] : undefined
              const taskIdx = branch ? branch.tasks.findIndex((t) => t.id === taskId) : -1
              const task = branch && taskIdx >= 0 ? branch.tasks[taskIdx] : undefined

              // Build dynamic auto-name: "<Makale Adı> - 01 - 05.docx"
              const extMatch = file.name.match(/(\.[^.]+)$/)
              const ext = extMatch ? extMatch[1].toLowerCase() : '.docx'
              const brNum = String(Math.max(1, branchIdx + 1)).padStart(2, '0')
              const tkNum = String(Math.max(1, taskIdx + 1)).padStart(2, '0')
              const taskAttCount = task?.attachments?.length ?? 0
              const cleanTitle = selectedItem.title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
              const displayName =
                taskAttCount > 0
                  ? `${cleanTitle} - ${brNum} - ${tkNum} - v${taskAttCount + 1}${ext}`
                  : `${cleanTitle} - ${brNum} - ${tkNum}${ext}`

              const existingCount = selectedItem.branches.reduce(
                (sum, b) => sum + b.tasks.reduce((ts, t) => ts + (t.attachments?.length ?? 0), 0),
                0
              )
              const nextVersion = existingCount + 1
              const attachment = await uploadWordFile({
                file,
                displayName,
                roomId: activeRoomId,
                itemId: selectedItem.id,
                taskId,
                actorLogin: actorName,
                versionNumber: nextVersion,
              })
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  branches: it.branches.map((b) =>
                    b.id === branchId
                      ? {
                          ...b,
                          tasks: b.tasks.map((t) =>
                            t.id === taskId
                              ? { ...t, attachments: [...(t.attachments ?? []), attachment] }
                              : t
                          ),
                        }
                      : b
                  ),
                }),
                {
                  type: 'task_done',
                  message: `Word yüklendi: ${displayName}${branch ? ` · ${branch.title}` : ''}`,
                }
              )
            }}
            onDeleteTaskWord={async (branchId, taskId, attachment) => {
              if (
                attachment.uploadedBy &&
                attachment.uploadedBy.toLowerCase() !== actorName.toLowerCase()
              ) {
                return
              }
              await deleteWordFile(attachment.storagePath)
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  branches: it.branches.map((b) =>
                    b.id === branchId
                      ? {
                          ...b,
                          tasks: b.tasks.map((t) =>
                            t.id === taskId
                              ? {
                                  ...t,
                                  attachments: (t.attachments ?? []).filter(
                                    (a) => a.id !== attachment.id
                                  ),
                                }
                              : t
                          ),
                        }
                      : b
                  ),
                }),
                undefined,
                `Word dosyası silindi: "${attachment.name}"`
              )
            }}
            onUploadBranchFinalWord={async (branchId, file) => {
              const branchIdx = selectedItem.branches.findIndex((b) => b.id === branchId)
              const branch = branchIdx >= 0 ? selectedItem.branches[branchIdx] : undefined
              const extMatch = file.name.match(/(\.[^.]+)$/)
              const ext = extMatch ? extMatch[1].toLowerCase() : '.docx'
              const brNum = String(Math.max(1, branchIdx + 1)).padStart(2, '0')
              const cleanTitle = selectedItem.title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
              const displayName = `${cleanTitle} - ${brNum} - FINAL${ext}`

              const attachment = await uploadWordFile({
                file,
                displayName,
                roomId: activeRoomId,
                itemId: selectedItem.id,
                taskId: `branch_${branchId}_final`,
                actorLogin: actorName,
                versionNumber: 0,
              })
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  branches: it.branches.map((b) =>
                    b.id === branchId ? { ...b, finalAttachment: attachment } : b
                  ),
                }),
                {
                  type: 'task_done',
                  message: `Bölüm Final Word yüklendi: ${displayName}${branch ? ` (${branch.title})` : ''}`,
                }
              )
            }}
            onDeleteBranchFinalWord={async (branchId, attachment) => {
              if (
                attachment.uploadedBy &&
                attachment.uploadedBy.toLowerCase() !== actorName.toLowerCase()
              ) {
                return
              }
              await deleteWordFile(attachment.storagePath)
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  branches: it.branches.map((b) =>
                    b.id === branchId ? { ...b, finalAttachment: undefined } : b
                  ),
                }),
                undefined,
                `Bölüm final Word dosyası silindi: "${attachment.name}"`
              )
            }}
            onUploadPaperFinalWord={async (file) => {
              const extMatch = file.name.match(/(\.[^.]+)$/)
              const ext = extMatch ? extMatch[1].toLowerCase() : '.docx'
              const cleanTitle = selectedItem.title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
              // Final after peer review: NO version number, just "<Makale Adı> - FINAL.docx"
              const displayName = `${cleanTitle} - FINAL${ext}`

              const attachment = await uploadWordFile({
                file,
                displayName,
                roomId: activeRoomId,
                itemId: selectedItem.id,
                taskId: 'paper_final',
                actorLogin: actorName,
                versionNumber: 0,
              })
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  journal: it.journal
                    ? { ...it.journal, finalAttachment: attachment }
                    : {
                        status: 'yayinlandi',
                        journalName: it.venue || '',
                        round: 1,
                        publishedAt: new Date().toISOString().slice(0, 10),
                        finalAttachment: attachment,
                        history: [],
                      },
                }),
                {
                  type: 'journal_event',
                  message: `Makale FINAL Word yüklendi: ${displayName}`,
                }
              )
            }}
            onDeletePaperFinalWord={async (attachment) => {
              if (
                attachment.uploadedBy &&
                attachment.uploadedBy.toLowerCase() !== actorName.toLowerCase()
              ) {
                return
              }
              await deleteWordFile(attachment.storagePath)
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  journal: it.journal ? { ...it.journal, finalAttachment: undefined } : undefined,
                }),
                undefined,
                `Makale final Word dosyası silindi: "${attachment.name}"`
              )
            }}
            onUploadBranchFile={async (branchId, file, note) => {
              const branch = selectedItem.branches.find((b) => b.id === branchId)
              const uploaded = await uploadBranchFile({
                file,
                roomId: activeRoomId,
                itemId: selectedItem.id,
                branchId,
                actorLogin: actorName,
                note,
              })
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  branches: it.branches.map((b) =>
                    b.id === branchId
                      ? { ...b, folderFiles: [uploaded, ...(b.folderFiles ?? [])] }
                      : b
                  ),
                }),
                {
                  type: 'task_done',
                  message: `${branch ? `${branch.title} klasörüne` : 'Klasöre'} dosya eklendi: "${uploaded.name}"`,
                }
              )
            }}
            onDeleteBranchFile={async (branchId, file) => {
              if (
                file.uploadedBy &&
                file.uploadedBy.toLowerCase() !== actorName.toLowerCase()
              ) {
                return
              }
              await deleteWordFile(file.storagePath)
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  branches: it.branches.map((b) =>
                    b.id === branchId
                      ? {
                          ...b,
                          folderFiles: (b.folderFiles ?? []).filter((f) => f.id !== file.id),
                        }
                      : b
                  ),
                }),
                undefined,
                `Klasörden dosya silindi: "${file.name}"`
              )
            }}
            onAddNeed={(text, owner: OwnerRole) =>
              mutateSelectedItem(
                (it, now) => ({
                  ...it,
                  needs: [
                    { id: uid('need'), text, owner, resolved: false, createdAt: now },
                    ...it.needs,
                  ],
                }),
                { type: 'need_added', message: `Yeni ihtiyaç eklendi: "${text}"` }
              )
            }
            onToggleNeed={(needId) => {
              const target = selectedItem.needs.find((n) => n.id === needId)
              // Prevent toggling another user's resolved need tick
              if (
                target?.resolved &&
                target.resolvedBy &&
                target.resolvedBy.toLowerCase() !== actorName.toLowerCase()
              ) {
                return
              }
              const nextResolved = !(target?.resolved ?? false)
              mutateSelectedItem(
                (it, now) => ({
                  ...it,
                  needs: it.needs.map((n) =>
                    n.id === needId
                      ? {
                          ...n,
                          resolved: nextResolved,
                          resolvedAt: nextResolved ? now : undefined,
                          resolvedBy: nextResolved ? actorName : undefined,
                        }
                      : n
                  ),
                }),
                target && nextResolved
                  ? { type: 'need_resolved', message: `İhtiyaç çözüldü: "${target.text}"` }
                  : undefined
              )
            }}
            onDeleteNeed={(needId) => {
              const target = selectedItem.needs.find((n) => n.id === needId)
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  needs: it.needs.filter((n) => n.id !== needId),
                }),
                undefined,
                target ? `İhtiyaç silindi: "${target.text}"` : 'Bir ihtiyaç silindi.'
              )
            }}
            onAddNote={(topic, decisions, date) =>
              mutateSelectedItem(
                (it, now) => ({
                  ...it,
                  notes: [
                    { id: uid('note'), topic, decisions, date, author: actorName, createdAt: now },
                    ...it.notes,
                  ],
                }),
                { type: 'note_added', message: `Toplantı notu eklendi: "${topic}"` }
              )
            }
            onDeleteNote={(noteId) => {
              const target = selectedItem.notes.find((n) => n.id === noteId)
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  notes: it.notes.filter((n) => n.id !== noteId),
                }),
                undefined,
                target ? `Toplantı notu silindi: "${target.topic}"` : 'Bir toplantı notu silindi.'
              )
            }}
            // Journal submission & revision workflow
            onSubmitToJournal={(journalName, journalInfo, date, isResubmit) => {
              const dateIso = date.length === 10 ? `${date}T12:00:00.000Z` : date
              const nextRound = (selectedItem.journal?.round ?? 0) + 1
              mutateSelectedItem(
                (it) => {
                  // Auto-tick every branch, task, and sub-task above!
                  const completedBranches = it.branches.map((b) => ({
                    ...b,
                    completedAt: b.completedAt ?? dateIso,
                    completedBy: b.completedBy ?? actorName,
                    tasks: b.tasks.map((t) => ({
                      ...t,
                      done: true,
                      completedAt: t.completedAt ?? dateIso,
                      completedBy: t.completedBy ?? actorName,
                      subTasks: t.subTasks.map((s) => ({
                        ...s,
                        done: true,
                        completedAt: s.completedAt ?? dateIso,
                        completedBy: s.completedBy ?? actorName,
                      })),
                    })),
                  }))

                  const prevHistory = it.journal?.history ?? []
                  return {
                    ...it,
                    venue: journalName,
                    status: 'beklemede',
                    currentFocus: `Dergiye gönderildi (${journalName}), cevap bekleniyor.`,
                    branches: completedBranches,
                    journal: {
                      status: 'bekleniyor',
                      journalName,
                      journalInfo: journalInfo || it.journal?.journalInfo,
                      round: nextRound,
                      submittedAt: date,
                      history: [
                        {
                          id: uid('jev'),
                          type: isResubmit ? 'tekrar_gonderildi' : 'gonderildi',
                          journalName,
                          note: journalInfo || undefined,
                          round: nextRound,
                          date,
                          actor: actorName,
                        },
                        ...prevHistory,
                      ],
                    },
                  }
                },
                {
                  type: 'journal_event',
                  message: `${journalName} dergisine ${isResubmit ? 'tekrar ' : ''}gönderildi (${nextRound}. gönderim).`,
                }
              )
            }}
            onJournalRevision={(branchTitle, note, date) => {
              const currentRound = selectedItem.journal?.round ?? 1
              const currentJournalName = selectedItem.journal?.journalName || selectedItem.venue || 'Dergi'
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  status: 'aktif',
                  currentFocus: `Revizyon sürecinde: ${branchTitle}`,
                  branches: [
                    ...it.branches,
                    {
                      id: uid('br'),
                      title: branchTitle,
                      description: note || 'Dergi hakem cevabı sonrası eklenen revizyon alt süreci.',
                      owner: 'Ortak',
                      isRevision: true,
                      revisionRound: currentRound,
                      tasks: [],
                    },
                  ],
                  journal: {
                    status: 'revizyon',
                    journalName: currentJournalName,
                    journalInfo: it.journal?.journalInfo,
                    round: currentRound,
                    submittedAt: it.journal?.submittedAt,
                    history: [
                      {
                        id: uid('jev'),
                        type: 'cevap_revizyon',
                        journalName: currentJournalName,
                        note: note || branchTitle,
                        round: currentRound,
                        date,
                        actor: actorName,
                      },
                      ...(it.journal?.history ?? []),
                    ],
                  },
                }),
                {
                  type: 'journal_event',
                  message: `${currentJournalName} dergisinden cevap geldi — "${branchTitle}" alt süreci eklendi.`,
                }
              )
            }}
            onJournalPublished={(note, date) => {
              const currentRound = selectedItem.journal?.round ?? 1
              const currentJournalName = selectedItem.journal?.journalName || selectedItem.venue || 'Dergi'
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  status: 'tamamlandi',
                  currentFocus: `Yayınlandı (${currentJournalName}).`,
                  journal: {
                    status: 'yayinlandi',
                    journalName: currentJournalName,
                    journalInfo: note || it.journal?.journalInfo,
                    round: currentRound,
                    submittedAt: it.journal?.submittedAt,
                    publishedAt: date,
                    history: [
                      {
                        id: uid('jev'),
                        type: 'yayinlandi',
                        journalName: currentJournalName,
                        note: note || undefined,
                        round: currentRound,
                        date,
                        actor: actorName,
                      },
                      ...(it.journal?.history ?? []),
                    ],
                  },
                }),
                {
                  type: 'journal_event',
                  message: `Makale yayınlandı: ${currentJournalName}`,
                }
              )
            }}
            onJournalRejected={(note, date) => {
              const currentRound = selectedItem.journal?.round ?? 1
              const currentJournalName = selectedItem.journal?.journalName || selectedItem.venue || 'Dergi'
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  status: 'aktif',
                  currentFocus: `Yeni dergiye gönderim için hazırlanıyor.`,
                  journal: {
                    status: 'hazirlik',
                    journalName: '',
                    round: currentRound,
                    history: [
                      {
                        id: uid('jev'),
                        type: 'reddedildi',
                        journalName: currentJournalName,
                        note: note || undefined,
                        round: currentRound,
                        date,
                        actor: actorName,
                      },
                      ...(it.journal?.history ?? []),
                    ],
                  },
                }),
                {
                  type: 'journal_event',
                  message: `${currentJournalName} dergisinden ret cevabı kaydedildi.`,
                }
              )
            }}
          />
        ) : activeTab === 'zaman' ? (
          <TimelineView
            items={db.items}
            onOpenItem={(id) => setSelectedItemId(id)}
          />
        ) : activeTab === 'hareket' && isAdmin ? (
          <ActivityView
            activity={db.activity}
            items={db.items}
            onOpenItem={(id) => setSelectedItemId(id)}
          />
        ) : (
          <div className="animate-in space-y-7">
            {/* View-specific header: Overview keeps KPIs; Makaleler & Projeler get focused headers */}
            {activeTab === 'genel' ? (
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Overall Progress */}
                <div className="fey-card p-5">
                  <div className="text-[11px] uppercase tracking-[0.06em] text-[#868f97] mb-2">
                    Genel İlerleme
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-tnum text-[42px] font-bold leading-none tracking-[-0.07em] text-white">
                      {portfolio.percent}
                    </span>
                    <span className="font-tnum text-[16px] text-[#4ebe96]">%</span>
                  </div>
                  <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-[#4ebe96] transition-all duration-300"
                      style={{ width: `${portfolio.percent}%` }}
                    />
                  </div>
                  <div className="mt-2 font-tnum text-[11px] text-[#868f97]">
                    {portfolio.done} / {portfolio.total} adım tamamlandı
                  </div>
                </div>

                {/* Counts */}
                <div className="fey-card p-5">
                  <div className="text-[11px] uppercase tracking-[0.06em] text-[#868f97] mb-2">
                    Toplam Çalışma
                  </div>
                  <div className="font-tnum text-[42px] font-bold leading-none tracking-[-0.07em] text-white">
                    {db.items.length}
                  </div>
                  <div className="mt-4 flex items-center gap-3 text-[12px] text-[#cccccc]">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5 text-[#ffa16c]" />
                      {paperCount} makale
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FolderKanban className="h-3.5 w-3.5 text-[#479ffa]" />
                      {projectCount} proje
                    </span>
                  </div>
                </div>

                {/* Open Needs */}
                <div className="fey-card p-5">
                  <div className="text-[11px] uppercase tracking-[0.06em] text-[#868f97] mb-2">
                    Ne Lazım? (Açık)
                  </div>
                  <div
                    className={`font-tnum text-[42px] font-bold leading-none tracking-[-0.07em] ${
                      totalOpenNeeds > 0 ? 'text-[#ffa16c]' : 'text-[#4ebe96]'
                    }`}
                  >
                    {totalOpenNeeds}
                  </div>
                  <div className="mt-4 flex items-center gap-1.5 text-[12px] text-[#868f97]">
                    {totalOpenNeeds > 0 ? (
                      <>
                        <AlertCircle className="h-3.5 w-3.5 text-[#ffa16c]" />
                        <span>Çözüm bekleyen ihtiyaç</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#4ebe96]" />
                        <span>Bekleyen engel yok</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Last Activity */}
                <div className="fey-card p-5 flex flex-col justify-between">
                  <div className="text-[11px] uppercase tracking-[0.06em] text-[#868f97] mb-2">
                    Son Hareket
                  </div>
                  {latestDoneEvent ? (
                    <div>
                      <div className="text-[13px] font-medium text-white line-clamp-2 leading-snug">
                        {latestDoneEvent.message}
                      </div>
                      <div className="mt-2 font-tnum text-[11px] text-[#868f97]">
                        {formatDateTR(latestDoneEvent.timestamp, true)} · @{latestDoneEvent.actor}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[12px] text-[#6f7780]">Henüz hareket yok.</div>
                  )}
                </div>
              </section>
            ) : activeTab === 'makale' ? (
              <section className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#ffa16c]/30 bg-[#ffa16c]/10">
                    <FileText className="h-4 w-4 text-[#ffa16c]" />
                  </span>
                  <div>
                    <h1 className="fey-heading text-[22px] text-white">Makaleler</h1>
                    <p className="text-[12px] text-[#868f97] font-tnum">
                      {paperCount} makale · Dergi gönderim ve revizyon durumuna göre filtrele
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setEditingItem(null)
                    setCreateOpen(true)
                  }}
                  className="fey-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-medium cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Yeni Makale
                </button>
              </section>
            ) : (
              <section className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#479ffa]/30 bg-[#479ffa]/10">
                    <FolderKanban className="h-4 w-4 text-[#479ffa]" />
                  </span>
                  <div>
                    <h1 className="fey-heading text-[22px] text-white">Projeler</h1>
                    <p className="text-[12px] text-[#868f97] font-tnum">
                      {projectCount} proje · İş paketi ve teslim takibi
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setEditingItem(null)
                    setCreateOpen(true)
                  }}
                  className="fey-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-medium cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Yeni Proje
                </button>
              </section>
            )}

            {/* Search & View-specific Filter Toolbar */}
            <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-[380px]">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6f7780]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeTab === 'makale'
                      ? 'Makale veya dergi ara...'
                      : activeTab === 'proje'
                      ? 'Proje adı ara...'
                      : 'Başlık, hoca veya dergi ara...'
                  }
                  className="fey-input w-full rounded-full pl-9 pr-4 py-2 text-[13px]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                {activeTab === 'makale'
                  ? (
                      [
                        { id: 'hepsi', label: 'Tümü' },
                        { id: 'hazirlik', label: 'Hazırlık' },
                        { id: 'bekleniyor', label: 'Cevap Bekleniyor' },
                        { id: 'revizyon', label: 'Revizyonda' },
                        { id: 'yayinlandi', label: 'Yayınlandı' },
                      ] as const
                    ).map((f) => {
                      const active = journalFilter === f.id
                      return (
                        <button
                          key={f.id}
                          onClick={() => setJournalFilter(f.id)}
                          className={`fey-pill px-3.5 py-1.5 text-[12px] font-medium shrink-0 border cursor-pointer ${
                            active
                              ? 'border-[#ffa16c] bg-[#ffa16c]/10 text-white'
                              : 'border-white/[0.08] bg-transparent text-[#868f97] hover:text-[#cccccc]'
                          }`}
                        >
                          {f.label}
                        </button>
                      )
                    })
                  : (
                      [
                        { id: 'hepsi', label: 'Tümü' },
                        { id: 'aktif', label: 'Devam Eden' },
                        { id: 'beklemede', label: 'Beklemede' },
                        { id: 'tamamlandi', label: 'Tamamlanan' },
                      ] as const
                    ).map((f) => {
                      const active = statusFilter === f.id
                      return (
                        <button
                          key={f.id}
                          onClick={() => setStatusFilter(f.id)}
                          className={`fey-pill px-3.5 py-1.5 text-[12px] font-medium shrink-0 border cursor-pointer ${
                            active
                              ? 'border-[#479ffa] bg-[#479ffa]/10 text-white'
                              : 'border-white/[0.08] bg-transparent text-[#868f97] hover:text-[#cccccc]'
                          }`}
                        >
                          {f.label}
                        </button>
                      )
                    })}
              </div>
            </section>

            {/* Cards Grid */}
            {filteredItems.length === 0 ? (
              <div className="fey-card p-12 text-center">
                <p className="text-[15px] text-[#e6e6e6] mb-1">
                  Bu filtrede gösterilecek çalışma bulunamadı.
                </p>
                <p className="text-[13px] text-[#868f97] mb-5">
                  Yeni bir makale veya proje oluşturarak süreç dallarını takip etmeye başlayabilirsin.
                </p>
                <button
                  onClick={() => {
                    setEditingItem(null)
                    setCreateOpen(true)
                  }}
                  className="fey-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-[12px] font-medium cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  İlk Çalışmayı Oluştur
                </button>
              </div>
            ) : (
              <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredItems.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    onOpen={(id) => setSelectedItemId(id)}
                  />
                ))}
              </section>
            )}
          </div>
        )}
      </main>

      {/* Subtle Footer */}
      <footer className="no-print border-t border-white/[0.05] mt-16">
        <div className="mx-auto flex max-w-[1200px] flex-col sm:flex-row items-center justify-between gap-2 px-5 py-6 md:px-6 text-[11px] text-[#6f7780]">
          <span>
            <strong className="text-[#cccccc] font-semibold">takip.</strong> — Ortak makale ve proje takip arayüzü
          </span>
          <span className="font-tnum">
            {syncState === 'synced'
              ? 'Canlı senkronize'
              : syncState === 'syncing'
              ? 'Kaydediliyor...'
              : 'Bağlı'}
            {' · '}Son güncelleme: {formatRelativeDate(db.updatedAt)}
          </span>
        </div>
      </footer>

      {/* Modals */}
      <CreateItemModal
        open={createOpen}
        initialItem={editingItem}
        defaultType={defaultCreateType}
        onClose={() => {
          setCreateOpen(false)
          setEditingItem(null)
        }}
        onSave={handleSaveItem}
      />

      <RoomsModal
        open={roomsOpen}
        onClose={() => setRoomsOpen(false)}
        rooms={rooms}
        incomingRequests={incomingRequests}
        activeRoomId={activeRoomId}
        actorName={actorName}
        isAdmin={isAdmin}
        setupMissing={roomsSetupMissing}
        onSelectRoom={handleSelectRoom}
        onCreateRoom={async (name) => {
          const room = await createRoom(name, actorName)
          setRooms((prev) => [room, ...prev])
          handleSelectRoom(room.id)
        }}
        onRequestJoinRoom={async (code) => {
          const res = await requestJoinRoomByCode(code, actorName)
          if (res.status === 'already_member') {
            await refreshRoomsAndRequests()
            handleSelectRoom(res.room_id)
            return `"${res.room_name}" odasına zaten üyesin.`
          }
          return `"${res.room_name}" odası için katılma isteğin oda sahibine gönderildi.`
        }}
        onApproveRequest={async (requestId) => {
          await approveRoomRequest(requestId)
          setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId))
        }}
        onRejectRequest={async (requestId) => {
          await rejectRoomRequest(requestId)
          setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId))
        }}
        onDeleteRoom={async (room) => {
          await deleteRoom(room.id)
          setRooms((prev) => prev.filter((r) => r.id !== room.id))
          if (activeRoomId === room.id) {
            handleSelectRoom(isAdmin ? 'shared' : rooms.find((r) => r.id !== room.id)?.id || 'shared')
          }
        }}
      />

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        db={db}
        actorName={actorName}
      />

      <BackupModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        db={db}
        actorName={actorName}
        lastBackupAt={lastBackupAt}
        onBackupCreated={(iso) => setLastBackupAt(iso)}
        onRestoreDb={(nextDb, label) => {
          const now = new Date().toISOString()
          const restored: TrackerDatabase = {
            ...nextDb,
            updatedAt: now,
            updatedBy: actorName,
            activity: [
              {
                id: uid('act'),
                itemId: nextDb.items[0]?.id ?? 'system',
                itemTitle: 'Yedek Geri Yükleme',
                type: 'status_changed' as const,
                message: label,
                actor: actorName,
                timestamp: now,
              },
              ...(nextDb.activity ?? []),
            ].slice(0, 150),
          }
          setSelectedItemId(null)
          setDb(restored)
          void saveBackupSnapshot(restored, actorName, `Geri yükleme öncesi/sonrası: ${label}`).catch(() => {})
        }}
      />
    </div>
  )
}
