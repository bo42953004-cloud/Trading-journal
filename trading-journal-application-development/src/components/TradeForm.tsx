"use client";

import { useState } from "react";
import { Field, Input, Select, Textarea, Button } from "./ui";
import { computeNetPnl } from "@/lib/calculations";
import { fmtMoneySigned, todayISO } from "@/lib/format";
import type { TradeDTO, TradeType } from "@/lib/types";

export interface TradeFormValues {
  symbol: string;
  tradeType: TradeType;
  entryPrice: string;
  exitPrice: string;
  quantity: string;
  commission: string;
  tradeDate: string;
  entryTime: string;
  exitTime: string;
  notes: string;
}

function emptyValues(): TradeFormValues {
  return {
    symbol: "",
    tradeType: "long",
    entryPrice: "",
    exitPrice: "",
    quantity: "",
    commission: "0",
    tradeDate: todayISO(),
    entryTime: "",
    exitTime: "",
    notes: "",
  };
}

export function fromTrade(t: TradeDTO): TradeFormValues {
  return {
    symbol: t.symbol,
    tradeType: t.tradeType,
    entryPrice: String(t.entryPrice),
    exitPrice: String(t.exitPrice),
    quantity: String(t.quantity),
    commission: String(t.commission),
    tradeDate: t.tradeDate,
    entryTime: t.entryTime ?? "",
    exitTime: t.exitTime ?? "",
    notes: t.notes ?? "",
  };
}

export default function TradeForm({
  initial,
  onSubmit,
  onCancel,
  submitting,
}: {
  initial?: TradeDTO | null;
  onSubmit: (values: TradeFormValues) => void;
  onCancel: () => void;
  submitting: boolean;
}) {
  const [values, setValues] = useState<TradeFormValues>(
    initial ? fromTrade(initial) : emptyValues(),
  );
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof TradeFormValues, v: string) =>
    setValues((prev) => ({ ...prev, [k]: v }));

  const livePnl = (() => {
    const ep = Number(values.entryPrice);
    const xp = Number(values.exitPrice);
    const q = Number(values.quantity);
    const c = Number(values.commission) || 0;
    if ([ep, xp, q].some((n) => Number.isNaN(n))) return null;
    return computeNetPnl(values.tradeType, ep, xp, q, c);
  })();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.symbol.trim()) return setError("Symbol is required");
    if (!values.entryPrice || !values.exitPrice || !values.quantity)
      return setError("Entry, exit and quantity are required");
    if (Number(values.quantity) <= 0) return setError("Quantity must be greater than 0");
    setError(null);
    onSubmit(values);
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Symbol / Asset">
        <Input
          value={values.symbol}
          onChange={(e) => set("symbol", e.target.value)}
          placeholder="AAPL, BTC, ES…"
          required
        />
      </Field>
      <Field label="Trade type">
        <Select value={values.tradeType} onChange={(e) => set("tradeType", e.target.value)}>
          <option value="long">Long</option>
          <option value="short">Short</option>
        </Select>
      </Field>
      <Field label="Trade date">
        <Input
          type="date"
          value={values.tradeDate}
          onChange={(e) => set("tradeDate", e.target.value)}
          required
        />
      </Field>
      <Field label="Entry price">
        <Input
          type="number"
          step="any"
          min="0"
          value={values.entryPrice}
          onChange={(e) => set("entryPrice", e.target.value)}
          required
        />
      </Field>
      <Field label="Exit price">
        <Input
          type="number"
          step="any"
          min="0"
          value={values.exitPrice}
          onChange={(e) => set("exitPrice", e.target.value)}
          required
        />
      </Field>
      <Field label="Quantity">
        <Input
          type="number"
          step="any"
          min="0"
          value={values.quantity}
          onChange={(e) => set("quantity", e.target.value)}
          required
        />
      </Field>
      <Field label="Commission / fees">
        <Input
          type="number"
          step="any"
          min="0"
          value={values.commission}
          onChange={(e) => set("commission", e.target.value)}
        />
      </Field>
      <Field label="Entry time">
        <Input type="time" value={values.entryTime} onChange={(e) => set("entryTime", e.target.value)} />
      </Field>
      <Field label="Exit time">
        <Input type="time" value={values.exitTime} onChange={(e) => set("exitTime", e.target.value)} />
      </Field>
      <Field label="Notes">
        <Textarea
          rows={2}
          value={values.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Setup, mistakes, lessons…"
          className="sm:col-span-1"
        />
      </Field>

      <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="text-sm">
          <span className="text-slate-500 dark:text-slate-400">Calculated P&amp;L: </span>
          {livePnl === null ? (
            <span className="text-slate-400 dark:text-slate-500">—</span>
          ) : (
            <span
              className={`font-semibold ${
                livePnl > 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : livePnl < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-700 dark:text-slate-200"
              }`}
            >
              {fmtMoneySigned(livePnl)}
            </span>
          )}
        </div>
        {error && <span className="text-sm text-rose-600 dark:text-rose-400">{error}</span>}
        <div className="flex gap-2">
          <Button type="submit" disabled={submitting}>
            {submitting ? "Saving…" : initial ? "Update Trade" : "Add Trade"}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}
