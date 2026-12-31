const ADMIN_LOGINS = new Set(['fatihc07'])

export function isAdminUser(login?: string | null): boolean {
  if (!login) return false
  return ADMIN_LOGINS.has(login.toLowerCase())
}
