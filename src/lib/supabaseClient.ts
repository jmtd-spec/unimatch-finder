import { createClient } from '@supabase/supabase-js'
import { preferredLanguageFetch } from '../preferredStudyLanguages'
import {
  getCanadaPreviewFallback,
  shouldUseCanadaPreviewFallback,
} from './canadaPreviewFallback'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const hasSupabaseConfig = Boolean(supabaseUrl && supabasePublishableKey)

const createUniMatchClient = () => {
  if (!hasSupabaseConfig) return null

  const client = createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: preferredLanguageFetch,
    },
  })

  // The Canada catalogue branch must be testable end-to-end without deploying
  // branch code or fixture rows into production Supabase. On Vercel branch
  // previews only, a Canada-only preview request is answered from the vetted
  // pilot fixture. EU, all-destination, paid and production requests continue
  // through the real Supabase client unchanged.
  const originalInvoke = client.functions.invoke.bind(client.functions)
  ;(client.functions as unknown as { invoke: typeof originalInvoke }).invoke = async (
    functionName,
    options,
  ) => {
    if (shouldUseCanadaPreviewFallback(functionName, options)) {
      return getCanadaPreviewFallback(options) as Awaited<ReturnType<typeof originalInvoke>>
    }

    return originalInvoke(functionName, options)
  }

  return client
}

export const supabase = createUniMatchClient()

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
