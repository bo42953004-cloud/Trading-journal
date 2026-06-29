import { db } from "@/db";
import { trades } from "@/db/schema";
import { eq } from "drizzle-orm";
import { serializeTrade } from "@/lib/serialize";
import { computeNetPnl } from "@/lib/calculations";
import {
  asNumber,
  asString,
  asEnum,
  asDate,
  asOptString,
  ValidationError,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const [existing] = await db.select().from(trades).where(eq(trades.id, id));
    if (!existing) {
      return Response.json({ error: "Trade not found" }, { status: 404 });
    }

    const body = await req.json();
    const symbol = asString(body.symbol, "Symbol", { maxLen: 30 }).toUpperCase();
    const tradeType = asEnum(body.tradeType, "Trade type", ["long", "short"] as const);
    const entryPrice = asNumber(body.entryPrice, "Entry price", { min: 0 });
    const exitPrice = asNumber(body.exitPrice, "Exit price", { min: 0 });
    const quantity = asNumber(body.quantity, "Quantity", { min: 0.00000001 });
    const commission = body.commission === undefined ? 0 : asNumber(body.commission, "Commission", { min: 0 });
    const tradeDate = asDate(body.tradeDate, "Trade date");
    const entryTime = asOptString(body.entryTime);
    const exitTime = asOptString(body.exitTime);
    const notes = asOptString(body.notes);

    const pnl = computeNetPnl(tradeType, entryPrice, exitPrice, quantity, commission);

    const [updated] = await db
      .update(trades)
      .set({
        symbol,
        tradeType,
        entryPrice,
        exitPrice,
        quantity,
        commission,
        pnl,
        tradeDate,
        entryTime,
        exitTime,
        notes,
      })
      .where(eq(trades.id, id))
      .returning();

    return Response.json({ trade: serializeTrade(updated) });
  } catch (err) {
    if (err instanceof ValidationError) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    console.error(err);
    return Response.json({ error: "Failed to update trade" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const deleted = await db.delete(trades).where(eq(trades.id, id)).returning();
    if (deleted.length === 0) {
      return Response.json({ error: "Trade not found" }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to delete trade" }, { status: 500 });
  }
}
