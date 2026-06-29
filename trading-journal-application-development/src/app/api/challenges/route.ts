import { db } from "@/db";
import { challenges, trades, dailyEntries } from "@/db/schema";
import { desc, inArray } from "drizzle-orm";
import { serializeChallenge, serializeDailyEntry } from "@/lib/serialize";
import { computeChallengeStats } from "@/lib/calculations";
import { asNumber, asInt, asString, asEnum, asDate, ValidationError } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db.select().from(challenges).orderBy(desc(challenges.createdAt));
    const ids = rows.map((r) => r.id);
    const allTrades = ids.length
      ? await db.select().from(trades).where(inArray(trades.challengeId, ids))
      : [];
    const allEntries = ids.length
      ? await db.select().from(dailyEntries).where(inArray(dailyEntries.challengeId, ids))
      : [];

    const result = rows.map((row) => {
      const dto = serializeChallenge(row);
      const tradeDtos = allTrades
        .filter((t) => t.challengeId === row.id)
        .map((t) => ({
          id: t.id,
          challengeId: t.challengeId,
          symbol: t.symbol,
          tradeType: t.tradeType as "long" | "short",
          entryPrice: t.entryPrice,
          exitPrice: t.exitPrice,
          quantity: t.quantity,
          commission: t.commission,
          pnl: t.pnl,
          tradeDate: t.tradeDate,
          entryTime: t.entryTime,
          exitTime: t.exitTime,
          notes: t.notes,
          createdAt: String(t.createdAt),
        }));
      const entryDtos = allEntries
        .filter((e) => e.challengeId === row.id)
        .map(serializeDailyEntry);
      const stats = computeChallengeStats(dto, tradeDtos, entryDtos);
      return { challenge: dto, stats };
    });

    return Response.json({ challenges: result });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to load challenges" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = asString(body.name, "Challenge name", { maxLen: 120 });
    const startingCapital = asNumber(body.startingCapital, "Starting capital", { min: 0.01 });
    const durationDays = asInt(body.durationDays, "Duration (days)", { min: 1 });
    const dailyTargetType = asEnum(body.dailyTargetType, "Daily target type", ["amount", "percentage"] as const);
    const dailyTargetValue = asNumber(body.dailyTargetValue, "Daily target value", { min: 0 });
    const startDate = asDate(body.startDate, "Start date");

    const [created] = await db
      .insert(challenges)
      .values({ name, startingCapital, durationDays, dailyTargetType, dailyTargetValue, startDate })
      .returning();

    return Response.json({ challenge: serializeChallenge(created) }, { status: 201 });
  } catch (err) {
    if (err instanceof ValidationError) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    console.error(err);
    return Response.json({ error: "Failed to create challenge" }, { status: 500 });
  }
}
