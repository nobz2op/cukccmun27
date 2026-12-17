import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import Papa from 'papaparse'
import {
  PortfolioStatusContext,
} from './portfolioStatuses'
import type { PortfolioStatus } from './portfolioStatuses'

type PortfolioStatusMap = Map<string, PortfolioStatus>

const REFRESH_INTERVAL_MS = 30_000

const normalizeText = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')

const normalizePortfolioName = (value: string): string => {
  let normalized = normalizeText(value)

  const titlePrefixes = [
    'doctor',
    'dr',
    'ayatollah',
    'seyyed',
    'sayyid',
    'professor',
    'president',
    'prime minister',
    'mr',
    'mrs',
    'ms',
  ]

  for (const prefix of titlePrefixes) {
    if (normalized === prefix) return ''
    if (normalized.startsWith(`${prefix} `)) {
      normalized = normalized.slice(prefix.length).trim()
      break
    }
  }

  return normalized
    .replace(/\s+(junior|sr|jr)$/g, '')
    .trim()
}

const portfolioAliases: Record<string, string> = {
  'association of south east asian nations': 'association of southeast asian nations',
  'argentine republic': 'argentina',
  'federal democratic republic of nigeria': 'nigeria',
  'federal republic of germany': 'germany',
  'federal republic of nigeria': 'nigeria',
  'kingdom of belgium': 'belgium',
  'kingdom of spain': 'spain',
  'kingdom of sweden': 'sweden',
  'kingdom of saudi arabia': 'saudi arabia',
  'peoples republic of bangladesh': 'bangladesh',
  'peoples republic of china': 'china',
  'republic of austria': 'austria',
  'republic of chile': 'chile',
  'republic of colombia': 'colombia',
  'republic of cuba': 'cuba',
  'republic of ghana': 'ghana',
  'republic of india': 'india',
  'republic of indonesia': 'indonesia',
  'republic of kenya': 'kenya',
  'republic of korea': 'korea',
  'republic of peru': 'peru',
  'republic of poland': 'poland',
  'republic of senegal': 'senegal',
  'republic of south africa': 'south africa',
  'social republic of viet nam': 'vietnam',
  'state of israel': 'israel',
  'state of palestine': 'palestine',
  'swiss confederation': 'switzerland',
  'united kingdom of great britain and northern ireland': 'united kingdom',
  'united mexican states': 'mexico',
  'united states of america': 'united states',
  'kingdom of the netherlands': 'netherlands',
  'federative republic of brazil': 'brazil',
  'democratic republic of the congo': 'democratic republic of the congo',
  'republic of congo': 'congo',
  'independent state of papua new guinea': 'papua new guinea',
  'papua new guniea': 'papua new guinea',
  'independent state of papua new guniea': 'papua new guinea',
  'republic of the philippines': 'philippines',
  'commonwealth of australia': 'australia',

  'adolf hitler': 'hitler',
  'muhammad ali jinnah': 'ali jinnah',
  'subhas chandra bose': 'subhash chandra bose',
  'mustafa kemal ataturk': 'ataturk',
  'mikhail gorbachev': 'gorbachov',
  'benjamin netanyahu': 'netanyahu',
  'emmanuel macron': 'immaunael macron',
}

const canonicalPortfolioName = (value: string): string => {
  const normalized = normalizePortfolioName(value)
  return portfolioAliases[normalized] ?? normalized
}

const normalizeCommittee = (value: string): string => {
  const normalized = normalizeText(value)
  if (
    normalized === 'unga' ||
    normalized === 'united nations general assembly'
  ) {
    return 'unga'
  }
  if (
    normalized === 'wls' ||
    normalized === 'world leaders summit'
  ) {
    return 'wls'
  }
  return normalized
}

const statusKey = (committee: string, portfolio: string): string =>
  `${normalizeCommittee(committee)}::${canonicalPortfolioName(portfolio)}`

const parseStatus = (value: string): PortfolioStatus | undefined => {
  const normalized = normalizeText(value)
  if (normalized === 'allotted') return 'allotted'
  if (normalized === 'payment due') return 'payment-due'
  return undefined
}

const parseStatuses = (csvText: string): PortfolioStatusMap => {
  const parsed = Papa.parse<string[]>(csvText, {
    skipEmptyLines: 'greedy',
  })
  const statuses: PortfolioStatusMap = new Map()

  if (parsed.errors.length > 0) {
    throw new Error('The published portfolio CSV could not be parsed')
  }

  parsed.data.forEach((row, index) => {
    if (!row || row.length < 3) return

    const committee = String(row[0] ?? '').trim()
    const portfolio = String(row[1] ?? '').trim()
    const statusText = String(row[2] ?? '').trim()

    if (
      index === 0 &&
      normalizeText(committee) === 'committee' &&
      normalizeText(portfolio) === 'portfolio' &&
      normalizeText(statusText) === 'status'
    ) {
      return
    }

    if (!committee || !portfolio) return

    const status = parseStatus(statusText)
    const key = statusKey(committee, portfolio)
    if (status) {
      statuses.set(key, status)
    } else {
      statuses.delete(key)
    }
  })

  return statuses
}

export function PortfolioStatusProvider({ children }: { children: ReactNode }) {
  const [statuses, setStatuses] = useState<PortfolioStatusMap>(() => new Map())
  const fetchInProgressRef = useRef(false)

  useEffect(() => {
    const csvUrl = import.meta.env.VITE_PORTFOLIO_STATUS_CSV_URL
    if (!csvUrl) return

    const fetchStatuses = async () => {
      if (fetchInProgressRef.current) return
      fetchInProgressRef.current = true

      try {
        const response = await fetch(csvUrl, { cache: 'no-store' })
        if (!response.ok) {
          throw new Error(`Portfolio status request failed (${response.status})`)
        }

        const csvText = await response.text()
        const nextStatuses = parseStatuses(csvText)
        setStatuses(nextStatuses)
      } catch {
        // Keep the last successful dataset on network or parsing failures.
      } finally {
        fetchInProgressRef.current = false
      }
    }

    void fetchStatuses()
    const intervalId = window.setInterval(() => {
      void fetchStatuses()
    }, REFRESH_INTERVAL_MS)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [])

  const value = useMemo(
    () => ({
      getStatus: (committee: string, portfolio: string) =>
        statuses.get(statusKey(committee, portfolio)),
    }),
    [statuses],
  )

  return (
    <PortfolioStatusContext.Provider value={value}>
      {children}
    </PortfolioStatusContext.Provider>
  )
}
