import { createContext, useContext } from 'react'

export type PortfolioStatus = 'allotted' | 'payment-due'

type PortfolioStatusContextValue = {
  getStatus: (committee: string, portfolio: string) => PortfolioStatus | undefined
}

export const PortfolioStatusContext =
  createContext<PortfolioStatusContextValue | null>(null)

export function usePortfolioStatus(
  committee: string,
  portfolio: string,
): PortfolioStatus | undefined {
  const context = useContext(PortfolioStatusContext)
  if (!context) return undefined
  return context.getStatus(committee, portfolio)
}
