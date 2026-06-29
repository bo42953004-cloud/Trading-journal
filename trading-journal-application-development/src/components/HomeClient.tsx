"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Field, Input, Select, Button, Card, Stat } from "./ui";
import { fmtMoney, fmtMoneySigned, fmtPct, fmtDate, todayISO } from "@/lib/format";
import type { ChallengeDTO, ChallengeStats } from "@/lib/types";

interface ChallengeListItem {
  challenge: ChallengeDTO;
  stats: ChallengeStats;
}

export default function HomeClient() {
  const [items, setItems] = useState<ChallengeListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    startingCapital: "10000",
    durationDays: "30",
    dailyTargetType: "amount",
    dailyTargetValue: "200",
    startDate: todayISO(),
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/challenges");
      const data = await res.json();
      setItems(data.challenges ?? []);
    } catch {
      setError("Failed to load challenges");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const expectedEnd = (() => {
    const cap = Number(form.startingCapital) || 0;
    const days = Number(form.durationDays) || 0;
    const val = Number(form.dailyTargetValue) || 0;
    const daily = form.dailyTargetType === "percentage" ? (cap * val) / 100 : val;
    return { daily, end: cap + daily * days };
  })();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/challenges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          startingCapital: Number(form.startingCapital),
          durationDays: Number(form.durationDays),
          dailyTargetType: form.dailyTargetType,
          dailyTargetValue: Number(form.dailyTargetValue),
          startDate: form.startDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create challenge");
      setShowForm(false);
      setForm((f) => ({ ...f, name: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Trading Challenges</h1>
          <p className="text-sm text-slate-400">
            Set a goal, log your trades, and track your edge day by day.
          </p>
        </div>
        <Button onClick={() => setShowForm((s) => !s)}>
          {showForm ? "Close" : "+ New Challenge"}
        </Button>
      </div>

      {showForm && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold">Create a Challenge</h2>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Challenge name">
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. 30-Day Scalping Sprint"
                required
              />
            </Field>
            <Field label="Starting capital ($)">
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={form.startingCapital}
                onChange={(e) => setForm({ ...form, startingCapital: e.target.value })}
                required
              />
            </Field>
            <Field label="Duration (days)">
              <Input
                type="number"
                min="1"
                step="1"
                value={form.durationDays}
                onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
                required
              />
            </Field>
            <Field label="Daily target type">
              <Select
                value={form.dailyTargetType}
                onChange={(e) => setForm({ ...form, dailyTargetType: e.target.value })}
              >
                <option value="amount">Fixed amount ($)</option>
                <option value="percentage">Percentage (%)</option>
              </Select>
            </Field>
            <Field
              label={
                form.dailyTargetType === "percentage"
                  ? "Daily target (% of capital)"
                  : "Daily target ($)"
              }
            >
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.dailyTargetValue}
                onChange={(e) => setForm({ ...form, dailyTargetValue: e.target.value })}
                required
              />
            </Field>
            <Field label="Start date">
              <Input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                required
              />
            </Field>

            <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-900/40">
              <span className="text-slate-500 dark:text-slate-400">Projected: </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {fmtMoney(expectedEnd.daily)}/day
              </span>
              <span className="text-slate-500"> → expected end balance </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">{fmtMoney(expectedEnd.end)}</span>
            </div>

            {error && (
              <div className="sm:col-span-2 lg:col-span-3 rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-600 dark:text-rose-400">
                {error}
              </div>
            )}

            <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
              <Button type="submit" disabled={submitting}>
                {submitting ? "Creating…" : "Create Challenge"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <p className="text-slate-500">Loading challenges…</p>
      ) : items.length === 0 ? (
        <Card className="text-center text-slate-400">
          No challenges yet. Create your first one to get started.
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map(({ challenge, stats }) => {
            const gain = stats.totalPnl;
            return (
              <Link key={challenge.id} href={`/challenges/${challenge.id}`}>
                <Card className="h-full transition hover:border-emerald-500/60">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold">{challenge.name}</h3>
                      <p className="text-xs text-slate-500">
                        {fmtDate(stats.startDate)} → {fmtDate(stats.endDate)} ·{" "}
                        {challenge.durationDays} days
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        stats.daysRemaining === 0
                          ? "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                          : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {stats.daysRemaining === 0
                        ? "Completed"
                        : `${stats.daysRemaining}d left`}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <Stat label="Balance" value={fmtMoney(stats.currentBalance)} />
                    <Stat
                      label="Net P&L"
                      value={fmtMoneySigned(gain)}
                      tone={gain > 0 ? "good" : gain < 0 ? "bad" : "default"}
                    />
                    <Stat label="Hit rate" value={fmtPct(stats.hitRate)} />
                  </div>
                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-xs text-slate-500">
                      <span>Goal progress</span>
                      <span>{fmtPct(Math.max(0, Math.min(100, stats.progressPct)))}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-500"
                        style={{
                          width: `${Math.max(0, Math.min(100, stats.progressPct))}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Target end {fmtMoney(stats.expectedEndBalance)}
                    </p>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
