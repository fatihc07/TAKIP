import { supabase } from './supabase'

const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || ''

export const isPushSupported =
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window

export const isVapidConfigured = Boolean(vapidPublicKey)

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length))
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported) return null
  try {
    return await navigator.serviceWorker.register('./sw.js', { scope: './' })
  } catch {
    return null
  }
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported) return null
  try {
    const reg = await navigator.serviceWorker.ready
    return await reg.pushManager.getSubscription()
  } catch {
    return null
  }
}

export async function subscribeToPush(userLogin: string): Promise<void> {
  if (!isPushSupported) {
    throw new Error('Bu tarayıcı sistem bildirimlerini desteklemiyor.')
  }
  if (!vapidPublicKey) {
    throw new Error('Web Push VAPID anahtarı (VITE_VAPID_PUBLIC_KEY) henüz tanımlanmadı.')
  }
  if (!supabase) {
    throw new Error('Supabase bağlantısı aktif değil.')
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Bildirim izni verilmedi. Tarayıcı ayarlarından izin verebilirsin.')
  }

  const reg = await registerServiceWorker()
  if (!reg) {
    throw new Error('Service Worker başlatılamadı.')
  }
  await navigator.serviceWorker.ready

  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    })
  }

  const subJson = sub.toJSON()
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      endpoint: sub.endpoint,
      user_login: userLogin,
      p256dh: subJson.keys?.p256dh ?? '',
      auth: subJson.keys?.auth ?? '',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' }
  )

  if (error) {
    throw new Error(error.message)
  }
}

export async function unsubscribeFromPush(): Promise<void> {
  const sub = await getExistingPushSubscription()
  if (!sub) return
  if (supabase) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  }
  await sub.unsubscribe()
}

export async function sendPushEvent(params: {
  actorLogin: string
  title: string
  body: string
  url?: string
}): Promise<void> {
  if (!supabase || !vapidPublicKey) return
  try {
    await supabase.functions.invoke('send-push', {
      body: {
        actorLogin: params.actorLogin,
        title: params.title,
        body: params.body,
        url: params.url ?? `${window.location.origin}${window.location.pathname}`,
      },
    })
  } catch {
    // Non-fatal: app keeps working even if Edge Function isn't deployed yet
  }
}
