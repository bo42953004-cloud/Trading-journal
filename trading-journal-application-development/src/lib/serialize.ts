import type { Challenge, Trade, DailyEntry } from "@/db/schema";
import type { ChallengeDTO, TradeDTO, DailyEntryDTO, TradeType, DailyTargetType } from "./types";

export function serializeChallenge(c: Challenge): ChallengeDTO {
  return {
    id: c.id,
    name: c.name,
    startingCapital: c.startingCapital,
    durationDays: c.durationDays,
    dailyTargetType: c.dailyTargetType as DailyTargetType,
    dailyTargetValue: c.dailyTargetValue,
    startDate: c.startDate,
    createdAt:
      c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
  };
}

export function serializeDailyEntry(e: DailyEntry): DailyEntryDTO {
  return {
    id: e.id,
    challengeId: e.challengeId,
    date: e.date,
    pnl: e.pnl,
    notes: e.notes,
    createdAt:
      e.createdAt instanceof Date ? e.createdAt.toISOString() : String(e.createdAt),
  };
}

export function serializeTrade(t: Trade): TradeDTO {
  return {
    id: t.id,
    challengeId: t.challengeId,
    symbol: t.symbol,
    tradeType: t.tradeType as TradeType,
    entryPrice: t.entryPrice,
    exitPrice: t.exitPrice,
    quantity: t.quantity,
    commission: t.commission,
    pnl: t.pnl,
    tradeDate: t.tradeDate,
    entryTime: t.entryTime,
    exitTime: t.exitTime,
    notes: t.notes,
    createdAt:
      t.createdAt instanceof Date ? t.createdAt.toISOString() : String(t.createdAt),
  };
}
