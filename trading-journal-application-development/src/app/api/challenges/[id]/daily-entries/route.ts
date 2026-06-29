import { db } from "@/db";
import { challenges, dailyEntries } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { serializeDailyEntry } from "@/lib/serialize";
import { asNumber, asDate, asOptString, ValidationError } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const [challenge] = await db.select().from(challenges).where(eq(challenges.id, id));
    if (!challenge) {
      return Response.json({ error: "Challenge not found" }, { status: 404 });
    }

    const body = await req.json();
    const date = asDate(body.date, "Date");
    const pnl = asNumber(body.pnl, "P&L",
      // allow the full range; negative and positive both fine
    );
    const notes = asOptString(body.notes);

    // Upsert: if an entry exists for this challenge+date, update it; otherwise insert.
    const existing = await db
      .select()
      .from(dailyEntries)
      .where(and(eq(dailyEntries.challengeId, id), eq(dailyEntries.date, date)))
      .limit(1);

    if (existing.length > 0) {
      // If P&L is 0 and no notes, delete the entry instead of keeping zeros
      if (pnl === 0 && !notes) {
        await db.delete(dailyEntries).where(eq(dailyEntries.id, existing[0].id));
        return Response.json({ deleted: true });
      }
      const [updated] = await db
        .update(dailyEntries)
        .set({ pnl, notes })
        .where(eq(dailyEntries.id, existing[0].id))
        .returning();
      return Response.json({ entry: serializeDailyEntry(updated) });
    }

    // New entry
    const [created] = await db
      .insert(dailyEntries)
      .values({ challengeId: id, date, pnl, notes })
      .returning();

    return Response.json({ entry: serializeDailyEntry(created) }, { status: 201 });
  } catch (err) {
    if (err instanceof ValidationError) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    console.error(err);
    return Response.json({ error: "Failed to save daily entry" }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const url = new URL(req.url);
    const date = url.searchParams.get("date");
    if (!date) {
      return Response.json({ error: "Date query param required" }, { status: 400 });
    }

    const deleted = await db
      .delete(dailyEntries)
      .where(and(eq(dailyEntries.challengeId, id), eq(dailyEntries.date, date)))
      .returning();

    if (deleted.length === 0) {
      return Response.json({ error: "Entry not found" }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to delete entry" }, { status: 500 });
  }
}
