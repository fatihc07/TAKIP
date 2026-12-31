import { useState } from 'react'
import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import type { RoomInfo, RoomJoinRequest } from '../types'

interface RoomsModalProps {
  open: boolean
  onClose: () => void
  rooms: RoomInfo[]
  incomingRequests: RoomJoinRequest[]
  activeRoomId: string
  actorName: string
  isAdmin: boolean
  setupMissing: boolean
  onSelectRoom: (roomId: string) => void
  onCreateRoom: (name: string) => Promise<void>
  onRequestJoinRoom: (code: string) => Promise<string>
  onApproveRequest: (requestId: string) => Promise<void>
  onRejectRequest: (requestId: string) => Promise<void>
  onDeleteRoom: (room: RoomInfo) => Promise<void>
}

export function RoomsModal({
  open,
  onClose,
  rooms,
  incomingRequests,
  activeRoomId,
  actorName,
  isAdmin,
  setupMissing,
  onSelectRoom,
  onCreateRoom,
  onRequestJoinRoom,
  onApproveRequest,
  onRejectRequest,
  onDeleteRoom,
}: RoomsModalProps) {
  const [newName, setNewName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  if (!open) return null

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    setBusy(true)
    setError('')
    try {
      await onCreateRoom(newName.trim())
      setNewName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Oda oluşturulamadı.')
    } finally {
      setBusy(false)
    }
  }

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!joinCode.trim()) return
    setBusy(true)
    setError('')
    setSuccessMsg('')
    try {
      const msg = await onRequestJoinRoom(joinCode.trim())
      setJoinCode('')
      setSuccessMsg(msg)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Katılma isteği gönderilemedi.')
    } finally {
      setBusy(false)
    }
  }

  const copyCode = async (room: RoomInfo) => {
    try {
      await navigator.clipboard.writeText(room.invite_code)
      setCopiedId(room.id)
      window.setTimeout(() => setCopiedId(null), 1800)
    } catch {
      // ignore
    }
  }

  return (
    <div
      className="fey-overlay fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="fey-card w-full max-w-[560px] max-h-[90vh] overflow-y-auto p-5 sm:p-6 md:p-7 animate-in my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="fey-heading text-[22px] text-white flex items-center gap-2">
              <Users className="h-5 w-5 text-[#479ffa]" />
              Odalar (İzole Çalışma Alanları)
            </h2>
            <p className="text-[12.5px] text-[#868f97] mt-1">
              Her oda birbirinden tamamen izoledir. Bir odaya davet koduyla giren hoca yalnızca o odadaki makale ve projeleri görür.
            </p>
          </div>
          <button
            onClick={onClose}
            className="fey-pill flex h-8 w-8 items-center justify-center border border-white/10 text-[#868f97] hover:text-white cursor-pointer shrink-0"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {setupMissing && (
          <div className="mb-4 rounded-[10px] border border-[#ffa16c]/35 bg-[#ffa16c]/10 px-3.5 py-2.5 text-[12px] text-[#ffa16c] flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Çoklu oda tabloları Supabase’de henüz kurulmadı. <code>supabase/rooms_migration.sql</code> dosyasını Supabase SQL Editor’de bir kez çalıştırınca aktif olur.
            </span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-[10px] border border-[#ffa16c]/35 bg-[#ffa16c]/10 px-3.5 py-2.5 text-[12px] text-[#ffa16c]">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="mb-4 rounded-[10px] border border-[#4ebe96]/35 bg-[#4ebe96]/10 px-3.5 py-2.5 text-[12px] text-[#4ebe96]">
            {successMsg}
          </div>
        )}

        {/* Incoming Pending Join Requests (only for room owners) */}
        {incomingRequests.length > 0 && (
          <div className="mb-5 rounded-[12px] border border-[#ffa16c]/35 bg-[#ffa16c]/8 p-4 space-y-2.5">
            <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#ffa16c]">
              Gelen Katılma İstekleri ({incomingRequests.length})
            </div>
            <div className="space-y-2">
              {incomingRequests.map((req) => {
                const roomName = rooms.find((r) => r.id === req.room_id)?.name || 'Oda'
                return (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-white/[0.08] bg-[#131313] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-white">
                        @{req.requester_login || 'kullanici'}
                      </div>
                      <div className="text-[11px] text-[#868f97]">
                        <span className="text-[#cccccc]">{roomName}</span> odasına katılmak istiyor
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onApproveRequest(req.id)}
                        className="fey-pill bg-[#4ebe96]/20 border border-[#4ebe96]/50 px-3 py-1 text-[11px] font-medium text-[#4ebe96] hover:bg-[#4ebe96]/30 cursor-pointer"
                      >
                        Kabul Et
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRejectRequest(req.id)}
                        className="fey-pill border border-white/[0.12] px-3 py-1 text-[11px] text-[#868f97] hover:text-[#ffa16c] hover:border-[#ffa16c]/40 cursor-pointer"
                      >
                        Reddet
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Active Room List */}
        <div className="space-y-2 mb-5">
          <div className="text-[10.5px] uppercase tracking-[0.08em] text-[#868f97] px-1">
            Odalarım
          </div>

          {/* Existing default room (visible only to admin so new advisors never see it) */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                onSelectRoom('shared')
                onClose()
              }}
              className={`w-full text-left flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 transition cursor-pointer ${
                activeRoomId === 'shared'
                  ? 'border-[#479ffa] bg-[#479ffa]/10'
                  : 'border-white/[0.08] bg-[#131313] hover:border-white/20'
              }`}
            >
              <div>
                <div className="text-[13.5px] font-semibold text-white">Ana Oda (Mevcut)</div>
                <div className="text-[11px] text-[#868f97]">Önceki ortak çalışmalar</div>
              </div>
              {activeRoomId === 'shared' && (
                <span className="fey-pill bg-[#479ffa]/20 px-2.5 py-0.5 text-[10px] font-medium text-[#479ffa]">
                  Aktif
                </span>
              )}
            </button>
          )}

          {!isAdmin && rooms.length === 0 && (
            <div className="rounded-[12px] border border-dashed border-white/[0.12] px-4 py-4 text-center text-[12px] text-[#868f97]">
              Henüz bir odan yok. Aşağıdan kendi odanı oluşturabilir veya davet koduyla katılabilirsin.
            </div>
          )}

          {rooms.map((room) => {
            const isActive = activeRoomId === room.id
            const canDelete = room.created_by.toLowerCase() === actorName.toLowerCase()
            return (
              <div
                key={room.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-[12px] border px-4 py-3 transition ${
                  isActive
                    ? 'border-[#4ebe96]/70 bg-[#4ebe96]/10'
                    : 'border-white/[0.08] bg-[#131313] hover:border-white/20'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectRoom(room.id)
                    onClose()
                  }}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-white truncate">
                      {room.name}
                    </span>
                    {isActive && (
                      <span className="fey-pill bg-[#4ebe96]/20 px-2 py-0.5 text-[10px] font-medium text-[#4ebe96]">
                        Aktif
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#868f97] font-tnum flex items-center gap-1.5">
                    <Lock className="h-2.5 w-2.5" />
                    @{room.created_by}
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void copyCode(room)}
                    className="fey-pill inline-flex items-center gap-1 border border-white/[0.12] bg-[#0b0b0b] px-2.5 py-1 text-[11px] font-mono text-[#e6e6e6] hover:border-[#479ffa]/50 cursor-pointer"
                    title="Davet kodunu kopyala"
                  >
                    {copiedId === room.id ? (
                      <Check className="h-3 w-3 text-[#4ebe96]" />
                    ) : (
                      <Copy className="h-3 w-3 text-[#868f97]" />
                    )}
                    {room.invite_code}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`"${room.name}" odasını kalıcı olarak silmek istediğine emin misin?`)) {
                          void onDeleteRoom(room)
                        }
                      }}
                      className="p-1.5 text-[#6f7780] hover:text-[#ffa16c] cursor-pointer"
                      title="Odayı sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Create New Room */}
        <form onSubmit={handleCreate} className="rounded-[12px] border border-white/[0.08] bg-[#131313] p-4 space-y-2.5 mb-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#cccccc] flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5 text-[#4ebe96]" />
            Yeni Özel Oda Oluştur
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Örn: Zeynep Hoca ile Makaleler"
              className="fey-input flex-1 px-3 py-2 text-[13px]"
            />
            <button
              type="submit"
              disabled={busy || !newName.trim()}
              className="fey-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[12px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Oluştur
            </button>
          </div>
        </form>

        {/* Join Room with Invite Code */}
        <form onSubmit={handleJoin} className="rounded-[12px] border border-white/[0.08] bg-[#131313] p-4 space-y-2.5">
          <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#cccccc] flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5 text-[#479ffa]" />
            Davet Koduyla Odaya Katıl
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Örn: TK-7K2M"
              className="fey-input flex-1 px-3 py-2 text-[13px] font-mono uppercase"
            />
            <button
              type="submit"
              disabled={busy || !joinCode.trim()}
              className="fey-btn-ghost inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[12px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
            >
              İstek Gönder
            </button>
          </div>
          <p className="text-[11px] text-[#6f7780]">
            Oda sahibi isteğini kabul ettiğinde oda listende görünür.
          </p>
        </form>
      </div>
    </div>
  )
}
