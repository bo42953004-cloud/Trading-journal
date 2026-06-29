import { db } from "@/db";
import { challenges, trades, dailyEntries } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { serializeChallenge, serializeTrade, serializeDailyEntry } from "@/lib/serialize";
import { computeChallengeStats } from "@/lib/calculations";
import { buildHtmlReport, buildCsvReport } from "@/lib/report";

export const dynamic = "force-dynamic";

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "challenge";
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const url = new URL(req.url);
    const format = url.searchParams.get("format") === "csv" ? "csv" : "html";

    const [row] = await db.select().from(challenges).where(eq(challenges.id, id));
    if (!row) {
      return Response.json({ error: "Challenge not found" }, { status: 404 });
    }
    const tradeRows = await db
      .select()
      .from(trades)
      .where(eq(trades.challengeId, id))
      .orderBy(asc(trades.tradeDate), asc(trades.createdAt));
    const entryRows = await db
      .select()
      .from(dailyEntries)
      .where(eq(dailyEntries.challengeId, id))
      .orderBy(asc(dailyEntries.date));

    const dto = serializeChallenge(row);
    const tradeDtos = tradeRows.map(serializeTrade);
    const entryDtos = entryRows.map(serializeDailyEntry);
    const stats = computeChallengeStats(dto, tradeDtos, entryDtos);
    const base = slug(dto.name);

    if (format === "csv") {
      const csv = buildCsvReport(dto, tradeDtos, stats);
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${base}-report.csv"`,
        },
      });
    }

    const html = buildHtmlReport(dto, tradeDtos, stats);
    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}-report.html"`,
      },
    });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to generate report" }, { status: 500 });
  }
}
