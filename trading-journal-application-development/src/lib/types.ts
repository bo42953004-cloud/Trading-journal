export type TradeType = "long" | "short";
export type DailyTargetType = "amount" | "percentage";

export interface ChallengeDTO {
  id: string;
  name: string;
  startingCapital: number;
  durationDays: number;
  dailyTargetType: DailyTargetType;
  dailyTargetValue: number;
  startDate: string;
  createdAt: string;
}

export interface TradeDTO {
  id: string;
  challengeId: string;
  symbol: string;
  tradeType: TradeType;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  commission: number;
  pnl: number;
  tradeDate: string;
  entryTime: string | null;
  exitTime: string | null;
  notes: string | null;
  createdAt: string;
}

export interface DailyEntryDTO {
  id: string;
  challengeId: string;
  date: string;
  pnl: number;
  notes: string | null;
  createdAt: string;
}

export interface DailySummary {
  dayNumber: number;
  date: string;
  pnl: number;
  manualPnl: number; // P&L from direct daily entry
  tradePnl: number; // P&L from logged trades
  tradeCount: number;
  dailyTarget: number;
  hit: boolean;
  endBalance: number;
  pctOfBalance: number; // daily pnl as % of PREVIOUS day's end balance (compounding)
  pctOfTarget: number; // daily pnl as % of daily target
  isFuture: boolean; // day hasn't happened yet
  hasManualEntry: boolean;
}

export interface ChallengeStats {
  startingBalance: number;
  currentBalance: number;
  expectedEndBalance: number;
  totalPnl: number;
  dailyTargetAmount: number;
  startDate: string;
  endDate: string;
  daysElapsed: number;
  daysRemaining: number;
  durationDays: number;
  isComplete: boolean;
  progressPct: number; // toward expected end balance gain
  // trade stats
  totalTrades: number;
  wins: number;
  losses: number;
  breakeven: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;
  largestWin: number;
  largestLoss: number;
  // daily
  daysTraded: number;
  daysTargetHit: number;
  hitRate: number;
  daily: DailySummary[];
}
