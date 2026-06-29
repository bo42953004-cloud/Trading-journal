import { db } from "@/db";
import { challenges, trades, dailyEntries } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { serializeChallenge, serializeTrade, serializeDailyEntry } from "@/lib/serialize";
import { computeChallengeStats } from "@/lib/calculations";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const [row] = await db.select().from(challenges).where(eq(challenges.id, id));
    if (!row) {
      return Response.json({ error: "Challenge not found" }, { status: 404 });
    }
    const tradeRows = await db
      .select()
      .from(trades)
      .where(eq(trades.challengeId, id))
      .orderBy(desc(trades.tradeDate), desc(trades.createdAt));
    const entryRows = await db
      .select()
      .from(dailyEntries)
      .where(eq(dailyEntries.challengeId, id))
      .orderBy(desc(dailyEntries.date));

    const dto = serializeChallenge(row);
    const tradeDtos = tradeRows.map(serializeTrade);
    const entryDtos = entryRows.map(serializeDailyEntry);
    const stats = computeChallengeStats(dto, tradeDtos, entryDtos);

    return Response.json({ challenge: dto, trades: tradeDtos, entries: entryDtos, stats });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to load challenge" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const deleted = await db.delete(challenges).where(eq(challenges.id, id)).returning();
    if (deleted.length === 0) {
      return Response.json({ error: "Challenge not found" }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to delete challenge" }, { status: 500 });
  }
}
