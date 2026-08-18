import { useEffect, useState } from "react"
import { getSupabaseErrorMessage, hasSupabaseConfig, supabase } from "../lib/supabaseClient"

export interface SupabaseQualificationType {
  id: string
  name: string
  level: "secondary" | "undergraduate" | "postgraduate"
  medium_of_instruction: "English" | "French" | "Bilingual" | "Other"
  grading_scale_id: string
}

export interface SupabaseCountry {
  id: string
  name: string
  iso_code: string
  region_bloc: string
  qualification_types: SupabaseQualificationType[]
}

export function useCountries() {
  const [countries, setCountries] = useState<SupabaseCountry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    async function load() {
      if (!hasSupabaseConfig || !supabase) {
        if (isMounted) {
          setCountries([])
          setError(null)
          setLoading(false)
        }
        return
      }

      setLoading(true)

      try {
        const { data, error } = await supabase
          .from("countries")
          .select(`
            id, name, iso_code, region_bloc,
            qualification_types ( id, name, level, medium_of_instruction, grading_scale_id )
          `)
          .order("name")

        if (!isMounted) return

        if (error) {
          const message = getSupabaseErrorMessage(error)
          console.warn("[Supabase] Countries data unavailable.", {
            code: error?.code,
            message,
            table: "countries",
          })
          setError(message)
          setCountries([])
        } else {
          setCountries((data ?? []) as SupabaseCountry[])
          setError(null)
        }
      } catch (caughtError) {
        if (!isMounted) return
        const message = getSupabaseErrorMessage(caughtError)
        console.warn("[Supabase] Countries request failed.", {
          message,
          table: "countries",
        })
        setError(message)
        setCountries([])
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    void load()

    return () => {
      isMounted = false
    }
  }, [])

  return { countries, loading, error }
}
