import { useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { isSupabaseConfigured, signInWithGitHub } from '../services/supabase'
import { APP_VERSION } from '../version'

export function LoginPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleGitHubLogin = async () => {
    setError('')
    setLoading(true)
    try {
      await signInWithGitHub()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş başlatılamadı.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0b0b0b] text-white flex items-center justify-center p-5">
      <div className="fey-card w-full max-w-[420px] p-8 md:p-9 text-center animate-in">
        {/* Brand Mark */}
        <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-[12px] border border-white/15 bg-[#131313]">
          <span className="h-3.5 w-3.5 rounded-full bg-[#4ebe96]" />
        </div>

        <h1 className="fey-display text-[36px] text-white mb-2 flex items-center justify-center gap-2">
          <span>
            takip<span className="text-[#ffa16c]">.</span>
          </span>
          <span className="fey-pill border border-white/[0.1] bg-[#131313] px-2 py-0.5 text-[10px] font-tnum font-medium tracking-normal text-[#868f97]">
            {APP_VERSION}
          </span>
        </h1>
        <p className="text-[13.5px] leading-relaxed text-[#868f97] mb-8">
          Ortak makale ve proje dashboard’una bağlanmak için GitHub hesabınla giriş yap.
        </p>

        {/* Single One-Click GitHub OAuth Button */}
        <button
          type="button"
          onClick={() => void handleGitHubLogin()}
          disabled={loading || !isSupabaseConfigured}
          className="fey-btn-primary w-full flex items-center justify-center gap-2.5 py-3 px-5 text-[13.5px] font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#cccccc]" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current text-white" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
          )}
          <span>{loading ? 'GitHub’a yönlendiriliyor...' : 'GitHub ile Giriş'}</span>
        </button>

        {/* Honest status when Supabase env vars aren't wired yet */}
        {!isSupabaseConfigured && (
          <div className="mt-5 rounded-[10px] border border-[#ffa16c]/30 bg-[#ffa16c]/10 px-3.5 py-2.5 text-left text-[11.5px] leading-relaxed text-[#ffa16c] flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Tek tıkla GitHub OAuth girişi için Supabase proje bilgileri (`VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY`) henüz eklenmedi.
            </span>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-[10px] border border-[#ffa16c]/30 bg-[#ffa16c]/10 px-3.5 py-2.5 text-[12px] text-[#ffa16c]">
            {error}
          </div>
        )}

        <p className="mt-7 text-[11px] text-[#6f7780]">
          Token gerekmez · Tarayıcıdaki açık GitHub oturumuyla bağlanır
        </p>
      </div>
    </div>
  )
}
