import type {
  ChallengeDTO,
  TradeDTO,
  DailyEntryDTO,
  ChallengeStats,
  DailySummary,
  DailyTargetType,
  TradeType,
} from "./types";

/** Compute the gross P&L of a single trade (before commission). */
export function computeGrossPnl(
  tradeType: TradeType,
  entryPrice: number,
  exitPrice: number,
  quantity: number,
): number {
  const direction = tradeType === "short" ? -1 : 1;
  return (exitPrice - entryPrice) * quantity * direction;
}

/** Compute net P&L including commission/fees. */
export function computeNetPnl(
  tradeType: TradeType,
  entryPrice: number,
  exitPrice: number,
  quantity: number,
  commission: number,
): number {
  return computeGrossPnl(tradeType, entryPrice, exitPrice, quantity) - commission;
}

/** The absolute daily target in currency for a challenge, based on the given balance.
 *  When targetType is "percentage", it's calculated against the current running balance
 *  (compounding), not the starting capital. */
export function dailyTargetAmount(
  targetType: DailyTargetType,
  targetValue: number,
  balance: number,
): number {
  return targetType === "percentage"
    ? (balance * targetValue) / 100
    : targetValue;
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Derive all derived metrics for a challenge given its trades and daily entries.
 * Daily P&L comes from:
 *   1. Direct daily entries (manual P&L input per day)
 *   2. Trades logged against that date
 * The two are additive (total daily P&L = manual entry + sum of trade P&L).
 *
 * Percentages are calculated against the PREVIOUS day's end balance (compounding).
 */
export function computeChallengeStats(
  challenge: ChallengeDTO,
  trades: TradeDTO[],
  entries: DailyEntryDTO[],
): ChallengeStats {
  const target = dailyTargetAmount(
    challenge.dailyTargetType,
    challenge.dailyTargetValue,
    challenge.startingCapital,
  );

  const startingBalance = challenge.startingCapital;

  const startDate = challenge.startDate;
  const endDate = addDays(startDate, challenge.durationDays - 1);

  const today = todayStr();
  let daysElapsed = 0;
  if (today >= startDate) {
    daysElapsed = Math.min(
      challenge.durationDays,
      Math.floor(
        (Date.parse(today + "T00:00:00Z") - Date.parse(startDate + "T00:00:00Z")) /
          86400000,
      ) + 1,
    );
  }
  const daysRemaining = Math.max(0, challenge.durationDays - daysElapsed);

  // Build lookup: date -> trade P&L sum
  const tradesByDate = new Map<string, TradeDTO[]>();
  for (const t of trades) {
    const list = tradesByDate.get(t.tradeDate) ?? [];
    list.push(t);
    tradesByDate.set(t.tradeDate, list);
  }

  // Build lookup: date -> manual entry
  const entryByDate = new Map<string, DailyEntryDTO>();
  for (const e of entries) {
    entryByDate.set(e.date, e);
  }

  // Build full day-by-day series.
  // For percentage target type, the daily $ target is recalculated each day
  // against the PREVIOUS day's end balance (compounding).
  let runningBalance = startingBalance;
  const daily: DailySummary[] = [];

  for (let i = 0; i < challenge.durationDays; i++) {
    const d = addDays(startDate, i);
    const prevBalance = runningBalance;
    const isFuture = d > today;

    const tradePnl = (tradesByDate.get(d) ?? []).reduce((s, t) => s + t.pnl, 0);
    const manualEntry = entryByDate.get(d);
    const manualPnl = manualEntry ? manualEntry.pnl : 0;
    const totalPnl = tradePnl + manualPnl;

    // Recalculate daily target using the PREVIOUS day's balance (compounding)
    const dayTarget = dailyTargetAmount(
      challenge.dailyTargetType,
      challenge.dailyTargetValue,
      prevBalance,
    );
    runningBalance += totalPnl;

    daily.push({
      dayNumber: i + 1,
      date: d,
      pnl: round2(totalPnl),
      manualPnl: round2(manualPnl),
      tradePnl: round2(tradePnl),
      tradeCount: (tradesByDate.get(d) ?? []).length,
      dailyTarget: round2(dayTarget),
      hit: totalPnl >= dayTarget,
      endBalance: round2(runningBalance),
      pctOfBalance: prevBalance ? round2((totalPnl / prevBalance) * 100) : 0,
      pctOfTarget: dayTarget ? round2((totalPnl / dayTarget) * 100) : 0,
      isFuture,
      hasManualEntry: !!manualEntry,
    });
  }

  // Also include any trades on dates outside the planned window
  const plannedDates = new Set(daily.map((d) => d.date));
  const extraDates = Array.from(tradesByDate.keys())
    .filter((d) => !plannedDates.has(d))
    .sort();
  for (const d of extraDates) {
    const tradeList = tradesByDate.get(d)!;
    const tradePnl = tradeList.reduce((s, t) => s + t.pnl, 0);
    const manualEntry = entryByDate.get(d);
    const manualPnl = manualEntry ? manualEntry.pnl : 0;
    const totalPnl = tradePnl + manualPnl;

    const prevBalance = runningBalance;
    const dayTarget = dailyTargetAmount(
      challenge.dailyTargetType,
      challenge.dailyTargetValue,
      prevBalance,
    );
    runningBalance += totalPnl;

    daily.push({
      dayNumber: 0,
      date: d,
      pnl: round2(totalPnl),
      manualPnl: round2(manualPnl),
      tradePnl: round2(tradePnl),
      tradeCount: tradeList.length,
      dailyTarget: round2(dayTarget),
      hit: totalPnl >= dayTarget,
      endBalance: round2(runningBalance),
      pctOfBalance: prevBalance ? round2((totalPnl / prevBalance) * 100) : 0,
      pctOfTarget: dayTarget ? round2((totalPnl / dayTarget) * 100) : 0,
      isFuture: false,
      hasManualEntry: !!manualEntry,
    });
  }

  const totalPnl = runningBalance - startingBalance;

  // Trade-level stats (from trades only)
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const breakeven = trades.filter((t) => t.pnl === 0);
  const grossProfit = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const avgWin = wins.length ? grossProfit / wins.length : 0;
  const avgLoss = losses.length ? grossLoss / losses.length : 0;
  const profitFactor = grossLoss !== 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;
  const largestWin = wins.length ? Math.max(...wins.map((t) => t.pnl)) : 0;
  const largestLoss = losses.length ? Math.min(...losses.map((t) => t.pnl)) : 0;

  // Expected end balance:
  // - For "amount" target type: linear projection
  // - For "percentage" target type: compounding projection
  let expectedEndBalance: number;
  let totalExpectedGain: number;
  if (challenge.dailyTargetType === "percentage") {
    // Compounding: startingCapital * (1 + pct/100) ^ durationDays
    expectedEndBalance = startingBalance * Math.pow(1 + challenge.dailyTargetValue / 100, challenge.durationDays);
  } else {
    expectedEndBalance = startingBalance + dailyTargetAmount("amount", challenge.dailyTargetValue, startingBalance) * challenge.durationDays;
  }
  totalExpectedGain = expectedEndBalance - startingBalance;
  const progressPct = totalExpectedGain !== 0 ? (totalPnl / totalExpectedGain) * 100 : 0;

  const tradedDays = daily.filter((d) => d.tradeCount > 0 || d.hasManualEntry);
  const daysTargetHit = tradedDays.filter((d) => d.hit).length;
  const hitRate = tradedDays.length ? (daysTargetHit / tradedDays.length) * 100 : 0;

  return {
    startingBalance: round2(startingBalance),
    currentBalance: round2(runningBalance),
    expectedEndBalance: round2(expectedEndBalance),
    totalPnl: round2(totalPnl),
    dailyTargetAmount: round2(target),
    startDate,
    endDate,
    daysElapsed,
    daysRemaining,
    durationDays: challenge.durationDays,
    isComplete: endDate < today,
    progressPct: round2(progressPct),
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    breakeven: breakeven.length,
    winRate: round2(winRate),
    avgWin: round2(avgWin),
    avgLoss: round2(avgLoss),
    profitFactor: profitFactor === Infinity ? Infinity : round2(profitFactor),
    largestWin: round2(largestWin),
    largestLoss: round2(largestLoss),
    daysTraded: tradedDays.length,
    daysTargetHit,
    hitRate: round2(hitRate),
    daily,
  };
}
