import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { platform } from './platform'

let client: SupabaseClient | null | undefined

export function isSupabaseConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_SUPABASE_URL?.trim() &&
      import.meta.env.VITE_SUPABASE_ANON_KEY?.trim(),
  )
}

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) {
    client = null
    return client
  }
  try {
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Each platform keeps its own session. Signing into the owner console
        // never signs the same browser into the customer storefront or rider app.
        storageKey: `sabzi-auth-${platform}`,
      },
    })
  } catch {
    client = null
  }
  return client
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  return fallback
}

export async function functionErrorMessage(
  error: unknown,
  fallback: string,
): Promise<string> {
  const context = (error as { context?: unknown }).context
  if (context instanceof Response) {
    try {
      const body = (await context.json()) as { error?: string; message?: string }
      if (body.error || body.message) return body.error ?? body.message ?? fallback
    } catch {
      // Fall through to the SDK message.
    }
  }
  return errorMessage(error, fallback)
}
