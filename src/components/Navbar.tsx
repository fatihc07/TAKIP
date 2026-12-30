import { Plus, RefreshCw } from 'lucide-react'
import type { ActiveTab, GitHubUser } from '../types'

interface NavbarProps {
  activeTab: ActiveTab
  onTabChange: (tab: ActiveTab) => void
  onOpenCreate: () => void
  onOpenGitHub: () => void
  ghUser: GitHubUser | null
  syncState: 'idle' | 'syncing' | 'synced' | 'error'
  lastSyncLabel?: string
  hasActiveItem: boolean
  onBackHome: () => void
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'genel', label: 'Genel Bakış' },
  { id: 'makale', label: 'Makaleler' },
  { id: 'proje', label: 'Projeler' },
  { id: 'zaman', label: 'Zaman Çizelgesi' },
]

export function Navbar({
  activeTab,
  onTabChange,
  onOpenCreate,
  onOpenGitHub,
  ghUser,
  syncState,
  lastSyncLabel,
  hasActiveItem,
  onBackHome,
}: NavbarProps) {
  return (
    <header className="w-full border-b border-white/[0.06] bg-[#0b0b0b]/90 backdrop-blur-md sticky top-0 z-30">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-4 md:px-6">
        {/* Brand */}
        <button
          onClick={() => {
            onBackHome()
            onTabChange('genel')
          }}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
          aria-label="Ana sayfa"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-white/15 bg-[#191919] transition group-hover:border-white/30">
            <span className="h-2.5 w-2.5 rounded-full bg-[#4ebe96]" />
          </span>
          <span className="text-[19px] font-bold tracking-[-0.06em] text-white">
            takip<span className="text-[#ffa16c]">.</span>
          </span>
        </button>

        {/* Center Nav */}
        <nav className="hidden md:flex items-center gap-2">
          {NAV_ITEMS.map((item) => {
            const isActive = !hasActiveItem && activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => {
                  onBackHome()
                  onTabChange(item.id)
                }}
                className={`fey-nav-link cursor-pointer ${isActive ? 'fey-nav-link-active' : ''}`}
              >
                {item.label}
              </button>
            )
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenGitHub}
            className="fey-pill flex items-center gap-2 border border-white/[0.12] bg-[#131313] px-3 py-1.5 text-[12px] font-medium text-[#cccccc] hover:border-white/25 hover:text-white cursor-pointer"
            title="GitHub ile Giriş ve Senkronizasyon"
          >
            {ghUser ? (
              <>
                <img
                  src={ghUser.avatar_url}
                  alt={ghUser.login}
                  className="h-4 w-4 rounded-full border border-white/20"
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
                  />
                )}
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current text-[#cccccc]" aria-hidden="true">
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
                <span className="hidden sm:inline">{lastSyncLabel ?? 'GitHub ile Giriş'}</span>
              </>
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

      {/* Mobile Nav */}
      <div className="flex md:hidden items-center gap-1 overflow-x-auto px-5 pb-3 border-t border-white/[0.04] pt-2">
        {NAV_ITEMS.map((item) => {
          const isActive = !hasActiveItem && activeTab === item.id
          return (
            <button
              key={item.id}
              onClick={() => {
                onBackHome()
                onTabChange(item.id)
              }}
              className={`fey-nav-link shrink-0 cursor-pointer ${isActive ? 'fey-nav-link-active' : ''}`}
            >
              {item.label}
            </button>
          )
        })}
      </div>
    </header>
  )
}
