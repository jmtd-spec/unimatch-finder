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

  // Supabase exposes `functions` through an accessor. Mutating
  // `client.functions.invoke` directly can mutate only a temporary
  // FunctionsClient instance, so a later `client.functions.invoke(...)`
  // bypasses the preview interceptor. Pin one FunctionsClient instance on
  // branch previews, then override its invoke method.
  const functionsClient = client.functions
  const originalInvoke = functionsClient.invoke.bind(functionsClient)

  functionsClient.invoke = async <T = any>(functionName: string, options?: Parameters<typeof originalInvoke>[1]) => {
    if (shouldUseCanadaPreviewFallback(functionName, options)) {
      return getCanadaPreviewFallback(options) as unknown as Awaited<ReturnType<typeof originalInvoke<T>>>
    }

    return originalInvoke<T>(functionName, options)
  }

  Object.defineProperty(client, 'functions', {
    configurable: true,
    enumerable: true,
    value: functionsClient,
  })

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
