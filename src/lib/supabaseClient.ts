import { createClient } from '@supabase/supabase-js'
import { preferredLanguageFetch } from '../preferredStudyLanguages'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const hasSupabaseConfig = Boolean(supabaseUrl && supabasePublishableKey)

export const supabase = hasSupabaseConfig
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: preferredLanguageFetch,
      },
    })
  : null

export const getSupabaseErrorMessage = (error: unknown) => {
  if (error && typeof error === 'object') {
    const candidate = error as {
      message?: string
      details?: string
      hint?: string
      code?: string
    }

    return candidate.message || candidate.details || candidate.hint || candidate.code || 'Supabase request failed.'
  }

  return 'Supabase request failed.'
}
