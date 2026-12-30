import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, FileText, FolderKanban, Plus, Search } from 'lucide-react'
import { CreateItemModal } from './components/CreateItemModal'
import { DetailView } from './components/DetailView'
import { GitHubModal } from './components/GitHubModal'
import { ItemCard } from './components/ItemCard'
import { Navbar } from './components/Navbar'
import { TimelineView } from './components/TimelineView'
import { INITIAL_SEED_DATA, buildTemplateBranches } from './data/seed'
import {
  fetchGitHubUser,
  loadCachedUser,
  loadGitHubConfig,
  loadLocalDb,
  pullDatabaseFromGitHub,
  pushDatabaseToGitHub,
  saveCachedUser,
  saveGitHubConfig,
  saveLocalDb,
} from './services/github'
import type {
  ActiveTab,
  ActivityEvent,
  GitHubConfig,
  GitHubUser,
  ItemStatus,
  ItemType,
  OwnerRole,
  Priority,
  TrackedItem,
  TrackerDatabase,
} from './types'
import {
  calcPortfolioProgress,
  countOpenNeeds,
  formatDateTR,
  formatRelativeDate,
  uid,
} from './utils/metrics'

export default function App() {
  const [db, setDb] = useState<TrackerDatabase>(() => loadLocalDb() ?? INITIAL_SEED_DATA)
  const [activeTab, setActiveTab] = useState<ActiveTab>('genel')
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'hepsi' | ItemStatus>('hepsi')

  const [createOpen, setCreateOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<TrackedItem | null>(null)
  const [githubOpen, setGithubOpen] = useState(false)

  // GitHub auth & sync state
  const [ghConfig, setGhConfig] = useState<GitHubConfig>(() => loadGitHubConfig())
  const [ghUser, setGhUser] = useState<GitHubUser | null>(() => loadCachedUser())
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle')
  const [syncMessage, setSyncMessage] = useState('')
  const remoteShaRef = useRef<string | null>(null)
  const autoSyncTimerRef = useRef<number | null>(null)
  const skipNextAutoSyncRef = useRef(true)

  const actorName = ghUser?.login ?? 'Sen'

  // Persist DB locally on change
  useEffect(() => {
    saveLocalDb(db)
  }, [db])

  // Persist GitHub config locally
  useEffect(() => {
    saveGitHubConfig(ghConfig)
  }, [ghConfig])

  // Persist cached user
  useEffect(() => {
    saveCachedUser(ghUser)
  }, [ghUser])

  const pushToRemote = useCallback(
    async (targetDb: TrackerDatabase, cfg: GitHubConfig, user: GitHubUser) => {
      if (!cfg.token || !cfg.owner || !cfg.repo) return
      setSyncState('syncing')
      setSyncMessage('GitHub’a kaydediliyor...')
      try {
        const res = await pushDatabaseToGitHub(cfg, targetDb, user.login, remoteShaRef.current)
        remoteShaRef.current = res.sha
        setSyncState('synced')
        setSyncMessage(`Kaydedildi · ${new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`)
      } catch (err) {
        setSyncState('error')
        setSyncMessage(err instanceof Error ? err.message : 'Senkronizasyon hatası.')
      }
    },
    []
  )

  // Debounced auto-sync when db changes
  useEffect(() => {
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false
      return
    }
    if (!ghUser || !ghConfig.token || !ghConfig.autoSync) return
    if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current)
    autoSyncTimerRef.current = window.setTimeout(() => {
      void pushToRemote(db, ghConfig, ghUser)
    }, 1500)
    return () => {
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current)
    }
  }, [db, ghUser, ghConfig, pushToRemote])

  // Helper to commit DB changes + log activity
  const updateDb = useCallback(
    (updater: (prev: TrackerDatabase) => TrackerDatabase, activity?: Omit<ActivityEvent, 'id' | 'actor' | 'timestamp'>) => {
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
            ].slice(0, 120)
          : next.activity
        return {
          ...next,
          updatedAt: now,
          updatedBy: actorName,
          activity: nextActivity,
        }
      })
    },
    [actorName]
  )

  // GitHub modal handlers
  const handleConnectGitHub = async (token: string, nextConfig: GitHubConfig) => {
    const user = await fetchGitHubUser(token)
    setGhUser(user)
    setGhConfig(nextConfig)
    setSyncState('syncing')
    setSyncMessage('Repo kontrol ediliyor...')
    try {
      const pull = await pullDatabaseFromGitHub(nextConfig)
      remoteShaRef.current = pull.sha
      if (pull.exists && pull.db) {
        skipNextAutoSyncRef.current = true
        setDb(pull.db)
        setSyncState('synced')
        setSyncMessage(`@${user.login} olarak bağlandı · ${nextConfig.owner}/${nextConfig.repo} yüklendi.`)
      } else {
        setSyncState('synced')
        setSyncMessage(`@${user.login} olarak bağlandı. "GitHub'a Kaydet" ile ilk veri dosyasını oluşturabilirsin.`)
      }
    } catch (err) {
      setSyncState('error')
      setSyncMessage(err instanceof Error ? err.message : 'Repo okunamadı.')
    }
  }

  const handleDisconnectGitHub = () => {
    setGhUser(null)
    setGhConfig((prev) => ({ ...prev, token: '' }))
    remoteShaRef.current = null
    setSyncState('idle')
    setSyncMessage('GitHub oturumu kapatıldı. Yerel modda çalışıyorsun.')
  }

  const handlePullGitHub = async () => {
    if (!ghUser || !ghConfig.token) return
    setSyncState('syncing')
    setSyncMessage('GitHub’dan veri çekiliyor...')
    try {
      const pull = await pullDatabaseFromGitHub(ghConfig)
      remoteShaRef.current = pull.sha
      if (pull.exists && pull.db) {
        skipNextAutoSyncRef.current = true
        setDb(pull.db)
        setSyncState('synced')
        setSyncMessage(`Güncel veri yüklendi (${formatRelativeDate(pull.db.updatedAt)}).`)
      } else {
        setSyncState('idle')
        setSyncMessage(`"${ghConfig.path}" henüz repoda yok. Önce "GitHub'a Kaydet"e basın.`)
      }
    } catch (err) {
      setSyncState('error')
      setSyncMessage(err instanceof Error ? err.message : 'Veri çekilemedi.')
    }
  }

  const handlePushGitHub = async () => {
    if (!ghUser || !ghConfig.token) return
    await pushToRemote(db, ghConfig, ghUser)
  }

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
      if (statusFilter !== 'hepsi' && item.status !== statusFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const hay = `${item.title} ${item.summary} ${item.venue} ${item.advisor}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [db.items, activeTab, statusFilter, searchQuery])

  // Portfolio KPIs
  const portfolio = useMemo(() => calcPortfolioProgress(db.items), [db.items])
  const paperCount = useMemo(() => db.items.filter((i) => i.type === 'makale').length, [db.items])
  const projectCount = useMemo(() => db.items.filter((i) => i.type === 'proje').length, [db.items])
  const totalOpenNeeds = useMemo(
    () => db.items.reduce((sum, item) => sum + countOpenNeeds(item), 0),
    [db.items]
  )
  const latestDoneEvent = useMemo(
    () => db.activity.find((a) => a.type === 'task_done') ?? db.activity[0] ?? null,
    [db.activity]
  )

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
    activity?: Omit<ActivityEvent, 'id' | 'itemId' | 'itemTitle' | 'actor' | 'timestamp'>
  ) => {
    if (!selectedItem) return
    const now = new Date().toISOString()
    updateDb(
      (prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === selectedItem.id ? { ...fn(it, now), updatedAt: now } : it)),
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

  return (
    <div className="min-h-screen bg-[#0b0b0b] text-white flex flex-col">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenCreate={() => {
          setEditingItem(null)
          setCreateOpen(true)
        }}
        onOpenGitHub={() => setGithubOpen(true)}
        ghUser={ghUser}
        syncState={syncState}
        hasActiveItem={Boolean(selectedItem)}
        onBackHome={() => setSelectedItemId(null)}
      />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-8 md:px-6 md:py-12">
        {selectedItem ? (
          <DetailView
            item={selectedItem}
            actorName={actorName}
            onBack={() => setSelectedItemId(null)}
            onEditItem={() => {
              setEditingItem(selectedItem)
              setCreateOpen(true)
            }}
            onDeleteItem={() => {
              const id = selectedItem.id
              updateDb((prev) => ({
                ...prev,
                items: prev.items.filter((it) => it.id !== id),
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
              mutateSelectedItem((it) => ({ ...it, currentFocus: focus }))
            }
            onAddBranch={(title, description, owner: OwnerRole) =>
              mutateSelectedItem(
                (it) => ({
                  ...it,
                  branches: [...it.branches, { id: uid('br'), title, description, owner, tasks: [] }],
                }),
                { type: 'branch_added', message: `Yeni dal eklendi: "${title}"` }
              )
            }
            onDeleteBranch={(branchId) =>
              mutateSelectedItem((it) => ({
                ...it,
                branches: it.branches.filter((b) => b.id !== branchId),
              }))
            }
            onToggleBranchCollapse={(branchId) =>
              mutateSelectedItem((it) => ({
                ...it,
                branches: it.branches.map((b) =>
                  b.id === branchId ? { ...b, collapsed: !b.collapsed } : b
                ),
              }))
            }
            onAddTask={(branchId, title, owner: OwnerRole, priority: Priority, dueDate?: string) =>
              mutateSelectedItem((it) => ({
                ...it,
                branches: it.branches.map((b) =>
                  b.id === branchId
                    ? {
                        ...b,
                        tasks: [
                          ...b.tasks,
                          { id: uid('tk'), title, owner, priority, dueDate, done: false, subTasks: [] },
                        ],
                      }
                    : b
                ),
              }))
            }
            onToggleTask={(branchId, taskId) => {
              const branch = selectedItem.branches.find((b) => b.id === branchId)
              const task = branch?.tasks.find((t) => t.id === taskId)
              const nextDone = !(task?.done ?? false)
              mutateSelectedItem(
                (it, now) => ({
                  ...it,
                  branches: it.branches.map((b) =>
                    b.id === branchId
                      ? {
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
                      : b
                  ),
                }),
                task
                  ? {
                      type: nextDone ? 'task_done' : 'task_undone',
                      message: nextDone
                        ? `"${task.title}" tamamlandı.`
                        : `"${task.title}" yeniden açıldı.`,
                    }
                  : undefined
              )
            }}
            onDeleteTask={(branchId, taskId) =>
              mutateSelectedItem((it) => ({
                ...it,
                branches: it.branches.map((b) =>
                  b.id === branchId ? { ...b, tasks: b.tasks.filter((t) => t.id !== taskId) } : b
                ),
              }))
            }
            onAddSubTask={(branchId, taskId, title) =>
              mutateSelectedItem((it) => ({
                ...it,
                branches: it.branches.map((b) =>
                  b.id === branchId
                    ? {
                        ...b,
                        tasks: b.tasks.map((t) =>
                          t.id === taskId
                            ? { ...t, subTasks: [...t.subTasks, { id: uid('st'), title, done: false }] }
                            : t
                        ),
                      }
                    : b
                ),
              }))
            }
            onToggleSubTask={(branchId, taskId, subTaskId) => {
              const branch = selectedItem.branches.find((b) => b.id === branchId)
              const task = branch?.tasks.find((t) => t.id === taskId)
              const sub = task?.subTasks.find((s) => s.id === subTaskId)
              const nextDone = !(sub?.done ?? false)
              mutateSelectedItem(
                (it, now) => ({
                  ...it,
                  branches: it.branches.map((b) =>
                    b.id === branchId
                      ? {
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
                      : b
                  ),
                }),
                sub && nextDone
                  ? {
                      type: 'task_done',
                      message: `"${sub.title}" alt görevi tamamlandı.`,
                    }
                  : undefined
              )
            }}
            onDeleteSubTask={(branchId, taskId, subTaskId) =>
              mutateSelectedItem((it) => ({
                ...it,
                branches: it.branches.map((b) =>
                  b.id === branchId
                    ? {
                        ...b,
                        tasks: b.tasks.map((t) =>
                          t.id === taskId
                            ? { ...t, subTasks: t.subTasks.filter((s) => s.id !== subTaskId) }
                            : t
                        ),
                      }
                    : b
                ),
              }))
            }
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
            onDeleteNeed={(needId) =>
              mutateSelectedItem((it) => ({
                ...it,
                needs: it.needs.filter((n) => n.id !== needId),
              }))
            }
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
            onDeleteNote={(noteId) =>
              mutateSelectedItem((it) => ({
                ...it,
                notes: it.notes.filter((n) => n.id !== noteId),
              }))
            }
          />
        ) : activeTab === 'zaman' ? (
          <TimelineView
            activity={db.activity}
            items={db.items}
            onOpenItem={(id) => setSelectedItemId(id)}
          />
        ) : (
          <div className="animate-in space-y-10">
            {/* Hero Section */}
            <section className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div>
                <h1 className="fey-display text-[42px] md:text-[54px] text-white">
                  {activeTab === 'makale' ? (
                    <>
                      Akademik <span className="text-[#ffa16c]">makaleler</span>.
                    </>
                  ) : activeTab === 'proje' ? (
                    <>
                      Aktif <span className="text-[#479ffa]">projeler</span>.
                    </>
                  ) : (
                    <>
                      Araştırmada <span className="text-[#ffa16c]">neredeyiz</span>.
                    </>
                  )}
                </h1>
                <p className="mt-3 text-[14px] md:text-[15px] text-[#868f97] max-w-[560px] leading-relaxed">
                  Hoca ile yürütülen çalışmaların süreç dalları, tamamlanma yüzdeleri, beklenen ihtiyaçlar ve görüşme notları tek yerde.
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  onClick={() => setGithubOpen(true)}
                  className="fey-btn-ghost px-4 py-2 text-[12px] font-medium cursor-pointer"
                >
                  {ghUser ? 'Senkronize Et' : 'GitHub Bağla'}
                </button>
                <button
                  onClick={() => {
                    setEditingItem(null)
                    setCreateOpen(true)
                  }}
                  className="fey-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-[12px] font-medium cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {activeTab === 'makale'
                    ? 'Makale Oluştur'
                    : activeTab === 'proje'
                    ? 'Proje Oluştur'
                    : 'Yeni Çalışma'}
                </button>
              </div>
            </section>

            {/* KPI Ticker Strip */}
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

            {/* Search & Filter Toolbar */}
            <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-[380px]">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6f7780]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Başlık, hoca veya dergi ara..."
                  className="fey-input w-full rounded-full pl-9 pr-4 py-2 text-[13px]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                {(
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
      <footer className="border-t border-white/[0.05] mt-16">
        <div className="mx-auto flex max-w-[1200px] flex-col sm:flex-row items-center justify-between gap-2 px-5 py-6 md:px-6 text-[11px] text-[#6f7780]">
          <span>
            <strong className="text-[#cccccc] font-semibold">takip.</strong> — Akademik makale ve proje takip arayüzü
          </span>
          <span className="font-tnum">
            {ghUser
              ? `GitHub · ${ghConfig.owner}/${ghConfig.repo}`
              : 'Yerel Mod · Veriler bu tarayıcıda saklanır'}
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

      <GitHubModal
        open={githubOpen}
        onClose={() => setGithubOpen(false)}
        config={ghConfig}
        user={ghUser}
        syncState={syncState}
        syncMessage={syncMessage}
        db={db}
        onConnect={handleConnectGitHub}
        onDisconnect={handleDisconnectGitHub}
        onPull={handlePullGitHub}
        onPush={handlePushGitHub}
        onUpdateConfig={(partial) => setGhConfig((prev) => ({ ...prev, ...partial }))}
        onImportDb={(imported) => {
          setDb(imported)
          setSyncMessage('JSON yedeği başarıyla içe aktarıldı.')
          setSyncState('synced')
        }}
      />
    </div>
  )
}
