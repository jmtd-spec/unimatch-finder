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

  // Branch-preview-only Canada fallback. No production Supabase data or
  // functions are modified; every non-Canada-preview invocation remains on
  // the original Supabase functions client.
  const originalInvoke = client.functions.invoke.bind(client.functions)

  client.functions.invoke = async <T = any>(functionName: string, options?: Parameters<typeof originalInvoke>[1]) => {
    if (shouldUseCanadaPreviewFallback(functionName, options)) {
      return getCanadaPreviewFallback(options) as unknown as Awaited<ReturnType<typeof client.functions.invoke<T>>>
    }

    return originalInvoke<T>(functionName, options)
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
