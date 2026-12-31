import { Bell, BellOff, DatabaseBackup, FileText, LogOut, Plus, RefreshCw, Users } from 'lucide-react'
import type { ActiveTab, GitHubUser } from '../types'
import { formatDateTimeTR } from '../utils/metrics'
import { APP_VERSION } from '../version'

interface NavbarProps {
  activeTab: ActiveTab
  onTabChange: (tab: ActiveTab) => void
  onOpenCreate: () => void
  onOpenBackup: () => void
  onOpenReport: () => void
  onOpenRooms: () => void
  activeRoomName: string
  pendingRequestsCount?: number
  onTogglePush: () => void
  pushSubscribed: boolean
  lastBackupAt?: string | null
  onSignOut: () => void
  ghUser: GitHubUser | null
  isAdmin: boolean
  syncState: 'idle' | 'syncing' | 'synced' | 'error'
  hasActiveItem: boolean
  onBackHome: () => void
}

const BASE_NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'genel', label: 'Genel Bakış' },
  { id: 'makale', label: 'Makaleler' },
  { id: 'proje', label: 'Projeler' },
  { id: 'zaman', label: 'Zaman Çizelgesi' },
]

export function Navbar({
  activeTab,
  onTabChange,
  onOpenCreate,
  onOpenBackup,
  onOpenReport,
  onOpenRooms,
  activeRoomName,
  pendingRequestsCount = 0,
  onTogglePush,
  pushSubscribed,
  lastBackupAt,
  onSignOut,
  ghUser,
  isAdmin,
  syncState,
  hasActiveItem,
  onBackHome,
}: NavbarProps) {
  const navItems = isAdmin
    ? [...BASE_NAV_ITEMS, { id: 'hareket' as ActiveTab, label: 'Hareketler' }]
    : BASE_NAV_ITEMS
  return (
    <header className="no-print w-full border-b border-white/[0.06] bg-[#0b0b0b]/90 backdrop-blur-md sticky top-0 z-30">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2 sm:gap-4 px-3.5 py-3 sm:px-5 sm:py-4 md:px-6">
        {/* Brand + Room Switcher */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <button
            onClick={() => {
              onBackHome()
              onTabChange('genel')
            }}
            className="flex items-center gap-2 text-left group cursor-pointer shrink-0"
            aria-label="Ana sayfa"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-white/15 bg-[#191919] transition group-hover:border-white/30">
              <span className="h-2.5 w-2.5 rounded-full bg-[#4ebe96]" />
            </span>
            <span className="text-[19px] font-bold tracking-[-0.06em] text-white">
              takip<span className="text-[#ffa16c]">.</span>
            </span>
            <span className="fey-pill border border-white/[0.1] bg-[#131313] px-1.5 py-0.5 text-[9.5px] font-tnum font-medium text-[#868f97]">
              {APP_VERSION}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenRooms}
            className="fey-pill inline-flex items-center gap-1.5 border border-white/[0.1] bg-[#131313] px-2.5 py-1 text-[11px] font-medium text-[#cccccc] hover:border-[#479ffa]/50 hover:text-white cursor-pointer max-w-[140px] sm:max-w-[190px]"
            title="Oda değiştir / katılma istekleri / yeni oda oluştur"
          >
            <Users className="h-3 w-3 text-[#479ffa] shrink-0" />
            <span className="truncate">{activeRoomName}</span>
            {pendingRequestsCount > 0 && (
              <span className="fey-pill bg-[#ffa16c] text-[#0b0b0b] px-1.5 py-0.2 text-[9.5px] font-bold font-tnum shrink-0">
                {pendingRequestsCount}
              </span>
            )}
          </button>
        </div>

        {/* Center Nav (single-line, moves to second row cleanly on narrow/tablet/split widths) */}
        <nav className="hidden xl:flex items-center gap-1 shrink-0">
          {navItems.map((item) => {
            const isActive = !hasActiveItem && activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => {
                  onBackHome()
                  onTabChange(item.id)
                }}
                className={`fey-nav-link whitespace-nowrap cursor-pointer ${isActive ? 'fey-nav-link-active' : ''}`}
              >
                {item.label}
              </button>
            )
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2.5">
          {ghUser && (
            <div className="fey-pill flex items-center gap-2 border border-white/[0.12] bg-[#131313] pl-2.5 pr-1.5 py-1 text-[12px] font-medium text-[#cccccc]">
              <img
                src={ghUser.avatar_url}
                alt={ghUser.login}
                className="h-4.5 w-4.5 rounded-full border border-white/20"
              />
              <span className="hidden sm:inline">@{ghUser.login}</span>
              {syncState === 'syncing' ? (
                <RefreshCw className="h-3 w-3 animate-spin text-[#479ffa]" />
              ) : (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    syncState === 'error'
                      ? 'bg-[#ffa16c]'
                      : syncState === 'synced'
                      ? 'bg-[#4ebe96]'
                      : 'bg-[#868f97]'
                  }`}
                  title={
                    syncState === 'error'
                      ? 'Senkronizasyon hatası'
                      : syncState === 'synced'
                      ? 'Ortak veritabanı ile senkronize'
                      : 'Hazır'
                  }
                />
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="fey-pill ml-0.5 flex h-6 w-6 items-center justify-center text-[#868f97] hover:bg-white/[0.06] hover:text-[#ffa16c] cursor-pointer"
                title="Çıkış Yap"
                aria-label="Çıkış Yap"
              >
                <LogOut className="h-3 w-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onTogglePush}
            className={`fey-btn-ghost flex items-center justify-center p-1.5 cursor-pointer ${
              pushSubscribed ? 'border-[#4ebe96]/50 text-[#4ebe96]' : 'text-[#868f97]'
            }`}
            title={
              pushSubscribed
                ? 'Sistem bildirimleri açık (kapatmak için tıkla)'
                : 'Sistem bildirimlerini aç'
            }
            aria-label="Bildirim ayarı"
          >
            {pushSubscribed ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenReport}
            className="fey-btn-ghost flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium cursor-pointer"
            title="Haftalık Özet / PDF Rapor"
            aria-label="Rapor"
          >
            <FileText className="h-3.5 w-3.5 text-[#479ffa]" />
            <span className="hidden sm:inline">Rapor</span>
          </button>

          <button
            type="button"
            onClick={onOpenBackup}
            className="fey-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium cursor-pointer"
            title={
              lastBackupAt
                ? `Son yedek: ${formatDateTimeTR(lastBackupAt)} (açmak için tıkla)`
                : 'Yedekler ve Geri Yükleme'
            }
          >
            <DatabaseBackup className="h-3.5 w-3.5 text-[#4ebe96]" />
            <span className="hidden sm:inline">Yedek</span>
            {lastBackupAt && (
              <span className="hidden 2xl:inline text-[10px] font-tnum text-[#868f97]">
                {formatDateTimeTR(lastBackupAt)}
              </span>
            )}
          </button>

          <button
            onClick={onOpenCreate}
            className="fey-btn-primary flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-medium cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Yeni</span>
          </button>
        </div>
      </div>

      {/* Secondary Row Nav (Mobile, Tablet & Split-screen Desktop) */}
      <div className="flex xl:hidden items-center gap-1 overflow-x-auto px-3.5 sm:px-5 pb-2.5 border-t border-white/[0.04] pt-2">
        {navItems.map((item) => {
          const isActive = !hasActiveItem && activeTab === item.id
          return (
            <button
              key={item.id}
              onClick={() => {
                onBackHome()
                onTabChange(item.id)
              }}
              className={`fey-nav-link whitespace-nowrap shrink-0 cursor-pointer ${isActive ? 'fey-nav-link-active' : ''}`}
            >
              {item.label}
            </button>
          )
        })}
      </div>
    </header>
  )
}
