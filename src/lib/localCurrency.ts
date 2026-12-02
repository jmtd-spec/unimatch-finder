const RATE_CACHE_KEY = "unimatch_eur_rates_v1"
const GEO_CACHE_KEY = "unimatch_visitor_country_v1"
const RATE_CACHE_TTL = 24 * 60 * 60 * 1000

export const COUNTRY_CURRENCIES: Readonly<Record<string, string>> = {
  GH: "GHS",
  NG: "NGN",
  CI: "XOF",
  SN: "XOF",
  BJ: "XOF",
  TG: "XOF",
  ML: "XOF",
  BF: "XOF",
  NE: "XOF",
  GW: "XOF",
  CM: "XAF",
  GA: "XAF",
  CG: "XAF",
  TD: "XAF",
  CF: "XAF",
  GQ: "XAF",
  KE: "KES",
  MA: "MAD",
  TN: "TND",
  DZ: "DZD",
  ZA: "ZAR",
  EG: "EGP",
  RW: "RWF",
  UG: "UGX",
  TZ: "TZS",
  ET: "ETB",
  CD: "CDF",
  MG: "MGA",
  MU: "MUR",
  CA: "CAD",
  GB: "GBP",
  US: "USD",
  CH: "CHF",
}

const TIMEZONE_COUNTRIES: Readonly<Record<string, string>> = {
  "Africa/Accra": "GH",
  "Africa/Lagos": "NG",
  "Africa/Abidjan": "CI",
  "Africa/Dakar": "SN",
  "Africa/Porto-Novo": "BJ",
  "Africa/Lome": "TG",
  "Africa/Bamako": "ML",
  "Africa/Ouagadougou": "BF",
  "Africa/Niamey": "NE",
  "Africa/Bissau": "GW",
  "Africa/Douala": "CM",
  "Africa/Libreville": "GA",
  "Africa/Brazzaville": "CG",
  "Africa/Ndjamena": "TD",
  "Africa/Bangui": "CF",
  "Africa/Malabo": "GQ",
  "Africa/Nairobi": "KE",
  "Africa/Casablanca": "MA",
  "Africa/Tunis": "TN",
  "Africa/Algiers": "DZ",
  "Africa/Johannesburg": "ZA",
  "Africa/Cairo": "EG",
  "Africa/Kigali": "RW",
  "Africa/Kampala": "UG",
  "Africa/Dar_es_Salaam": "TZ",
  "Africa/Addis_Ababa": "ET",
  "Africa/Kinshasa": "CD",
  "Africa/Lubumbashi": "CD",
  "Indian/Antananarivo": "MG",
  "Indian/Mauritius": "MU",
  "America/Toronto": "CA",
  "America/Montreal": "CA",
  "America/Vancouver": "CA",
  "America/Winnipeg": "CA",
  "America/Edmonton": "CA",
  "America/Regina": "CA",
  "America/Moncton": "CA",
  "America/Halifax": "CA",
  "America/St_Johns": "CA",
  "America/Iqaluit": "CA",
  "America/Rankin_Inlet": "CA",
  "America/Goose_Bay": "CA",
  "America/Whitehorse": "CA",
  "America/Yellowknife": "CA",
  "America/Dawson": "CA",
  "America/Dawson_Creek": "CA",
  "Europe/London": "GB",
  "Europe/Zurich": "CH",
  "America/New_York": "US",
  "America/Detroit": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Boise": "US",
  "America/Los_Angeles": "US",
  "America/Phoenix": "US",
  "America/Anchorage": "US",
  "America/Adak": "US",
  "Pacific/Honolulu": "US",
}

export type EuroRates = Record<string, number>

export function getCurrencyForCountry(countryCode: string | null | undefined): string | null {
  return countryCode ? COUNTRY_CURRENCIES[countryCode.toUpperCase()] ?? null : null
}

export function getTimezoneCountry(timeZone?: string): string | null {
  const resolvedTimeZone =
    timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  return TIMEZONE_COUNTRIES[resolvedTimeZone] ?? null
}

export async function detectVisitorCountry(): Promise<string | null> {
  const fallbackCountry = getTimezoneCountry()

  try {
    const cachedCountry = sessionStorage.getItem(GEO_CACHE_KEY)
    if (cachedCountry && /^[A-Z]{2}$/.test(cachedCountry)) return cachedCountry
  } catch (error) {
    console.warn("[local-currency] Unable to read the cached visitor country.", error)
  }

  try {
    const response = await fetch("https://ipapi.co/json/")
    if (!response.ok) throw new Error(`Geo-IP request failed with status ${response.status}`)
    const data: unknown = await response.json()
    const countryCode =
      typeof data === "object" && data !== null && "country_code" in data &&
      typeof data.country_code === "string" && /^[A-Za-z]{2}$/.test(data.country_code)
        ? data.country_code.toUpperCase()
        : null

    if (countryCode) {
      try {
        sessionStorage.setItem(GEO_CACHE_KEY, countryCode)
      } catch (error) {
        console.warn("[local-currency] Unable to cache the visitor country.", error)
      }
      return countryCode
    }

    throw new Error("Geo-IP response did not contain a valid country code")
  } catch (error) {
    console.warn("[local-currency] Geo-IP lookup failed; using the timezone fallback.", error)
    return fallbackCountry
  }
}

function isEuroRates(value: unknown): value is EuroRates {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((rate) => typeof rate === "number" && Number.isFinite(rate))
  )
}

export async function fetchEuroRates(): Promise<EuroRates> {
  try {
    const cached = localStorage.getItem(RATE_CACHE_KEY)
    if (cached) {
      const parsed: unknown = JSON.parse(cached)
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "cachedAt" in parsed &&
        typeof parsed.cachedAt === "number" &&
        Date.now() - parsed.cachedAt < RATE_CACHE_TTL &&
        "rates" in parsed &&
        isEuroRates(parsed.rates)
      ) {
        return parsed.rates
      }
    }
  } catch (error) {
    console.warn("[local-currency] Unable to read cached EUR exchange rates.", error)
  }

  const response = await fetch("https://open.er-api.com/v6/latest/EUR")
  if (!response.ok) throw new Error(`EUR exchange-rate request failed with status ${response.status}`)

  const data: unknown = await response.json()
  if (
    typeof data !== "object" ||
    data === null ||
    !("result" in data) ||
    data.result !== "success" ||
    !("rates" in data) ||
    !isEuroRates(data.rates)
  ) {
    throw new Error("EUR exchange-rate response was invalid")
  }

  try {
    localStorage.setItem(RATE_CACHE_KEY, JSON.stringify({ cachedAt: Date.now(), rates: data.rates }))
  } catch (error) {
    console.warn("[local-currency] Unable to cache EUR exchange rates.", error)
  }
  return data.rates
}

export function formatLocalPrice(
  euroAmount: number,
  currency: string,
  rate: number,
  locale: "en" | "fr",
): string {
  const amount = euroAmount * rate
  const wholeNumberCurrencies = new Set([
    "GHS", "NGN", "XOF", "XAF", "KES", "MAD", "TND", "DZD", "ZAR", "EGP",
    "RWF", "UGX", "TZS", "ETB", "CDF", "MGA", "MUR",
  ])
  const formattedAmount = new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    maximumFractionDigits: wholeNumberCurrencies.has(currency) ? 0 : 2,
  }).format(amount)
  return `${formattedAmount} ${currency}`
}
