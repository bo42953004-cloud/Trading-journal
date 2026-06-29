"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Card, Stat, Button, Input } from "./ui";
import TradeForm, { type TradeFormValues } from "./TradeForm";
import { fmtMoney, fmtMoneySigned, fmtPct, fmtNum, fmtDate } from "@/lib/format";
import type { ChallengeDTO, TradeDTO, DailyEntryDTO, ChallengeStats, DailySummary } from "@/lib/types";

interface Payload {
  challenge: ChallengeDTO;
  trades: TradeDTO[];
  entries: DailyEntryDTO[];
  stats: ChallengeStats;
}

type SortKey = "date" | "pnl" | "symbol";

const selectCls =
  "rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

export default function Dashboard({ id }: { id: string }) {
  const router = useRouter();
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TradeDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Daily entry state: date -> editing value as string
  const [dailyInputs, setDailyInputs] = useState<Record<string, string>>({});
  const [dailyNotes, setDailyNotes] = useState<Record<string, string>>({});
  const [savingDaily, setSavingDaily] = useState<Record<string, boolean>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // filters
  const [filterType, setFilterType] = useState<"all" | "long" | "short">("all");
  const [filterOutcome, setFilterOutcome] = useState<"all" | "win" | "loss">("all");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [hideFuture, setHideFuture] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/challenges/${id}`);
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      const payload = await res.json();
      setData(payload);
      // Initialize daily inputs from payload entries
      const inputs: Record<string, string> = {};
      const notes: Record<string, string> = {};
      if (payload.entries) {
        for (const e of payload.entries as DailyEntryDTO[]) {
          inputs[e.date] = String(e.pnl);
          notes[e.date] = e.notes ?? "";
        }
      }
      setDailyInputs(inputs);
      setDailyNotes(notes);
    } catch {
      setActionError("Failed to load challenge");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const submitTrade = async (values: TradeFormValues) => {
    setSubmitting(true);
    setActionError(null);
    try {
      const url = editing ? `/api/trades/${editing.id}` : `/api/challenges/${id}/trades`;
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: values.symbol,
          tradeType: values.tradeType,
          entryPrice: Number(values.entryPrice),
          exitPrice: Number(values.exitPrice),
          quantity: Number(values.quantity),
          commission: Number(values.commission) || 0,
          tradeDate: values.tradeDate,
          entryTime: values.entryTime || null,
          exitTime: values.exitTime || null,
          notes: values.notes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save trade");
      setShowForm(false);
      setEditing(null);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save trade");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteTrade = async (tradeId: string) => {
    if (!confirm("Delete this trade?")) return;
    try {
      const res = await fetch(`/api/trades/${tradeId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      await load();
    } catch {
      setActionError("Failed to delete trade");
    }
  };

  const deleteChallenge = async () => {
    if (!confirm("Delete this entire challenge and all its trades? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/challenges/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      router.push("/");
    } catch {
      setActionError("Failed to delete challenge");
    }
  };

  /** Save a daily entry (upsert via POST). If P&L is 0 and no notes, deletes it. */
  const saveDailyEntry = async (date: string, pnlVal: string, noteVal: string) => {
    setSavingDaily((prev) => ({ ...prev, [date]: true }));
    setActionError(null);
    try {
      const pnlNum = pnlVal === "" ? 0 : Number(pnlVal);
      if (isNaN(pnlNum)) return; // don't bother saving invalid numbers

      const res = await fetch(`/api/challenges/${id}/daily-entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, pnl: pnlNum, notes: noteVal || null }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Failed to save");
      }
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save daily entry");
    } finally {
      setSavingDaily((prev) => ({ ...prev, [date]: false }));
    }
  };

  const handleDailyBlur = (date: string) => {
    const val = dailyInputs[date] ?? "";
    if (val === "" || val === "0") {
      // If it's now empty and there was a saved entry, delete it
      if (data?.entries.find((e) => e.date === date)) {
        saveDailyEntry(date, val, dailyNotes[date] ?? "");
      }
      return;
    }
    saveDailyEntry(date, val, dailyNotes[date] ?? "");
  };

  const handleDailyKeyDown = (e: React.KeyboardEvent, date: string) => {
    if (e.key === "Enter") {
      e.preventDefault();
      (e.target as HTMLInputElement).blur();
    }
  };

  const filteredTrades = useMemo(() => {
    if (!data) return [];
    let list = [...data.trades];
    if (filterType !== "all") list = list.filter((t) => t.tradeType === filterType);
    if (filterOutcome === "win") list = list.filter((t) => t.pnl > 0);
    if (filterOutcome === "loss") list = list.filter((t) => t.pnl < 0);
    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "date") cmp = a.tradeDate.localeCompare(b.tradeDate) || a.createdAt.localeCompare(b.createdAt);
      else if (sortKey === "pnl") cmp = a.pnl - b.pnl;
      else cmp = a.symbol.localeCompare(b.symbol);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [data, filterType, filterOutcome, sortKey, sortDir]);

  if (loading) return <p className="text-slate-500">Loading…</p>;
  if (notFound)
    return (
      <Card className="text-center">
        <p className="text-slate-600 dark:text-slate-300">Challenge not found.</p>
        <Button className="mt-3" variant="ghost" onClick={() => router.push("/")}>
          Back to challenges
        </Button>
      </Card>
    );
  if (!data) return <p className="text-rose-500 dark:text-rose-400">{actionError ?? "Error"}</p>;

  const { challenge, stats } = data;
  const progress = Math.max(0, Math.min(100, stats.progressPct));
  const dailyRows = hideFuture ? stats.daily.filter((d) => !d.isFuture || d.tradeCount > 0 || !!dailyInputs[d.date]) : stats.daily;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button
            onClick={() => router.push("/")}
            className="text-xs text-slate-400 hover:text-emerald-500 dark:text-slate-500 dark:hover:text-emerald-400"
          >
            ← All challenges
          </button>
          <h1 className="mt-1 text-2xl font-bold">{challenge.name}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {fmtDate(stats.startDate)} → {fmtDate(stats.endDate)} · {challenge.durationDays} days · Target{" "}
            {fmtMoney(stats.dailyTargetAmount)}/day
            {challenge.dailyTargetType === "percentage" && ` (${challenge.dailyTargetValue}%)`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { setEditing(null); setShowForm((s) => !s); }}>
            {showForm && !editing ? "Close" : "+ Log Trade"}
          </Button>
          <Button variant="danger" onClick={deleteChallenge}>
            Delete
          </Button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-600 dark:text-rose-400">{actionError}</div>
      )}

      {/* Completion banner + report download */}
      <Card className={stats.isComplete ? "border-emerald-400/60 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/5" : ""}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{stats.isComplete ? "🏁 Challenge Complete" : "Challenge Report"}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {stats.isComplete
                ? `Final result: ${fmtMoneySigned(stats.totalPnl)} (${
                    stats.currentBalance >= stats.expectedEndBalance ? "goal reached" : "goal missed"
                  }). Download your official challenge document.`
                : "Download a full report of daily profit/loss and every trade at any time."}
            </p>
          </div>
          <div className="flex gap-2">
            <a href={`/api/challenges/${id}/report?format=html`}
               className="rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-500 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:opacity-90">
              ⬇ Download Report
            </a>
            <a href={`/api/challenges/${id}/report?format=csv`}
               className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              ⬇ CSV
            </a>
          </div>
        </div>
      </Card>

      {/* Trade form */}
      {showForm && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold">{editing ? "Edit Trade" : "Log a Trade"}</h2>
          <TradeForm
            initial={editing}
            submitting={submitting}
            onSubmit={submitTrade}
            onCancel={() => { setShowForm(false); setEditing(null); }}
          />
        </Card>
      )}

      {/* Challenge metadata stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Starting balance" value={fmtMoney(stats.startingBalance)} />
        <Stat
          label="Current balance"
          value={fmtMoney(stats.currentBalance)}
          tone={stats.currentBalance >= stats.startingBalance ? "good" : "bad"}
          sub={`${fmtMoneySigned(stats.totalPnl)} net P&L`}
        />
        <Stat label="Expected end balance" value={fmtMoney(stats.expectedEndBalance)} />
        <Stat label="Days remaining" value={stats.daysRemaining} sub={`${stats.daysElapsed} of ${stats.durationDays} elapsed`} />
      </div>

      {/* Progress toward goal */}
      <Card>
        <div className="mb-2 flex justify-between text-sm">
          <span className="font-medium text-slate-600 dark:text-slate-300">Progress toward challenge goal</span>
          <span className="text-slate-500 dark:text-slate-400">
            {fmtMoney(stats.currentBalance)} / {fmtMoney(stats.expectedEndBalance)}
          </span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
        <div className="mt-2 flex justify-between text-xs text-slate-400 dark:text-slate-500">
          <span>{fmtPct(stats.progressPct)} of target gain captured</span>
          <span>Daily target hit rate: {fmtPct(stats.hitRate)}</span>
        </div>
      </Card>

      {/* Trade performance stats */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">Performance</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Total trades" value={stats.totalTrades} sub={`${stats.wins}W / ${stats.losses}L / ${stats.breakeven}BE`} />
          <Stat label="Win rate" value={fmtPct(stats.winRate)} />
          <Stat label="Profit factor" value={fmtNum(stats.profitFactor)} tone={stats.profitFactor >= 1 ? "good" : "bad"} />
          <Stat label="Avg win / loss" value={`${fmtMoney(stats.avgWin)} / ${fmtMoney(stats.avgLoss)}`} />
          <Stat label="Largest win" value={fmtMoneySigned(stats.largestWin)} tone="good" />
          <Stat label="Largest loss" value={fmtMoneySigned(stats.largestLoss)} tone="bad" />
          <Stat label="Days traded" value={stats.daysTraded} sub={`${stats.daysTargetHit} target days hit`} />
          <Stat label="Cumulative P&L" value={fmtMoneySigned(stats.totalPnl)} tone={stats.totalPnl > 0 ? "good" : stats.totalPnl < 0 ? "bad" : "default"} />
        </div>
      </div>

      {/* ⭐ DAY-BY-DAY ENTRY SPACES + AUTO-FILLED BREAKDOWN */}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">📊 Day-by-Day P&L Entry</h2>
          <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <input type="checkbox" checked={hideFuture} onChange={(e) => setHideFuture(e.target.checked)} />
            Hide future days
          </label>
        </div>
        <p className="mb-3 text-xs text-slate-400 dark:text-slate-500">
          Enter your daily profit or loss in the first column. The percentage is calculated against your
          <strong> current account balance</strong> (compounding). The daily P&amp;L from trades logged
          for each date is automatically added. Target=&quot;reached?&quot; (YES/NO) fills automatically.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800 dark:text-slate-500">
                <th className="py-2 pr-3">Day</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3 min-w-[130px]">Manual P&L ($)</th>
                <th className="py-2 pr-3">Trades P&L</th>
                <th className="py-2 pr-3">Total P&L</th>
                <th className="py-2 pr-3">% of Balance</th>
                <th className="py-2 pr-3">% of Target</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2 pr-3">Hit?</th>
                <th className="py-2 pr-3">End Balance</th>
              </tr>
            </thead>
            <tbody>
              {dailyRows.map((d: DailySummary) => {
                const pending = d.isFuture && d.tradeCount === 0 && !d.hasManualEntry && !dailyInputs[d.date];
                const noActivity = !d.isFuture && d.tradeCount === 0 && !d.hasManualEntry && !dailyInputs[d.date];
                const inputVal = dailyInputs[d.date] ?? "";
                const displayTotal = d.tradeCount > 0 || d.hasManualEntry || inputVal !== "";

                return (
                  <tr key={d.date} className={`border-b border-slate-100 dark:border-slate-800/60 ${pending ? "opacity-40" : ""}`}>
                    <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">{d.dayNumber > 0 ? `Day ${d.dayNumber}` : "—"}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(d.date)}</td>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-1">
                        <input
                          ref={(el) => { inputRefs.current[d.date] = el; }}
                          type="number"
                          step="any"
                          className="w-full max-w-[120px] rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          placeholder="0.00"
                          value={dailyInputs[d.date] ?? ""}
                          onChange={(e) => setDailyInputs((prev) => ({ ...prev, [d.date]: e.target.value }))}
                          onBlur={() => handleDailyBlur(d.date)}
                          onKeyDown={(e) => handleDailyKeyDown(e, d.date)}
                        />
                        {savingDaily[d.date] && <span className="text-xs text-slate-400">⏳</span>}
                      </div>
                    </td>
                    <td className={`py-2 pr-3 font-medium ${
                      d.tradePnl > 0 ? "text-emerald-600 dark:text-emerald-400" : d.tradePnl < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400"
                    }`}>
                      {d.tradeCount > 0 ? fmtMoneySigned(d.tradePnl) : "—"}
                    </td>
                    <td className={`py-2 pr-3 font-semibold ${
                      displayTotal
                        ? d.pnl > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : d.pnl < 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-slate-500"
                        : "text-slate-400"
                    }`}>
                      {displayTotal ? fmtMoneySigned(d.pnl) : noActivity ? "—" : d.pnl === 0 ? fmtMoneySigned(0) : fmtMoneySigned(d.pnl)}
                    </td>
                    <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">
                      {displayTotal ? fmtPct(d.pctOfBalance) : "—"}
                    </td>
                    <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">
                      {displayTotal ? fmtPct(d.pctOfTarget) : "—"}
                    </td>
                    <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">{fmtMoney(d.dailyTarget)}</td>
                    <td className="py-2 pr-3">
                      {pending ? (
                        <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-xs font-medium text-blue-600 dark:text-blue-400">Pending</span>
                      ) : !displayTotal ? (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-300">—</span>
                      ) : d.hit ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">YES</span>
                      ) : (
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-bold text-rose-600 dark:text-rose-400">NO</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 font-medium">{fmtMoney(d.endBalance)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Trade history */}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Trade History</h2>
          <div className="flex flex-wrap gap-2 text-sm">
            <select value={filterType} onChange={(e) => setFilterType(e.target.value as typeof filterType)} className={selectCls}>
              <option value="all">All types</option>
              <option value="long">Long</option>
              <option value="short">Short</option>
            </select>
            <select value={filterOutcome} onChange={(e) => setFilterOutcome(e.target.value as typeof filterOutcome)} className={selectCls}>
              <option value="all">All outcomes</option>
              <option value="win">Wins</option>
              <option value="loss">Losses</option>
            </select>
            <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} className={selectCls}>
              <option value="date">Sort: Date</option>
              <option value="pnl">Sort: P&L</option>
              <option value="symbol">Sort: Symbol</option>
            </select>
            <button onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))} className={`${selectCls} hover:bg-slate-100 dark:hover:bg-slate-800`}>
              {sortDir === "asc" ? "↑ Asc" : "↓ Desc"}
            </button>
          </div>
        </div>

        {filteredTrades.length === 0 ? (
          <p className="text-sm text-slate-400 dark:text-slate-500">No trades match the current filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800 dark:text-slate-500">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Symbol</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Entry</th>
                  <th className="py-2 pr-3">Exit</th>
                  <th className="py-2 pr-3">Qty</th>
                  <th className="py-2 pr-3">Fees</th>
                  <th className="py-2 pr-3">P&L</th>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Notes</th>
                  <th className="py-2 pr-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTrades.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100 align-top dark:border-slate-800/60">
                    <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(t.tradeDate)}</td>
                    <td className="py-2 pr-3 font-medium">{t.symbol}</td>
                    <td className="py-2 pr-3">
                      <span className={`rounded px-1.5 py-0.5 text-xs ${
                        t.tradeType === "long"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      }`}>
                        {t.tradeType}
                      </span>
                    </td>
                    <td className="py-2 pr-3">{fmtNum(t.entryPrice)}</td>
                    <td className="py-2 pr-3">{fmtNum(t.exitPrice)}</td>
                    <td className="py-2 pr-3">{fmtNum(t.quantity)}</td>
                    <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">{fmtMoney(t.commission)}</td>
                    <td className={`py-2 pr-3 font-semibold ${
                      t.pnl > 0 ? "text-emerald-600 dark:text-emerald-400" : t.pnl < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-500"
                    }`}>
                      {fmtMoneySigned(t.pnl)}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                      {t.entryTime || "—"}{t.exitTime ? ` → ${t.exitTime}` : ""}
                    </td>
                    <td className="py-2 pr-3 max-w-[160px] text-xs text-slate-500 dark:text-slate-400">
                      {t.notes ? <span title={t.notes}>{t.notes}</span> : "—"}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => { setEditing(t); setShowForm(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                                className="rounded px-2 py-1 text-xs text-cyan-600 hover:bg-slate-100 dark:text-cyan-400 dark:hover:bg-slate-800">
                          Edit
                        </button>
                        <button onClick={() => deleteTrade(t.id)}
                                className="rounded px-2 py-1 text-xs text-rose-600 hover:bg-slate-100 dark:text-rose-400 dark:hover:bg-slate-800">
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
