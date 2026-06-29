import type { ChallengeDTO, TradeDTO, ChallengeStats } from "./types";

function money(n: number): string {
  const sign = n < 0 ? "-" : "";
  return sign + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function signed(n: number): string {
  const s = n > 0 ? "+" : n < 0 ? "-" : "";
  return s + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function pct(n: number): string {
  return Number.isFinite(n) ? n.toFixed(1) + "%" : "∞";
}
function dateLong(d: string): string {
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
function fmtIdx(i: number): string {
  if (i === 0) return "—";
  const s = String(i);
  const last = s[s.length - 1];
  if (s.length > 1 && s[s.length - 2] === "1") return s + "th";
  if (last === "1") return s + "st";
  if (last === "2") return s + "nd";
  if (last === "3") return s + "rd";
  return s + "th";
}
function esc(s: string | null | undefined): string {
  if (!s) return "";
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Generate a self-contained, printable HTML report document for a challenge. */
export function buildHtmlReport(challenge: ChallengeDTO, trades: TradeDTO[], stats: ChallengeStats): string {
  const generatedAt = new Date().toLocaleString("en-US");
  const goalReached = stats.currentBalance >= stats.expectedEndBalance;

  const dailyRows = stats.daily
    .map(
      (d) => {
        const hasActivity = d.tradeCount > 0 || d.hasManualEntry;
        const pending = d.isFuture && !hasActivity;
        const none = !d.isFuture && !hasActivity;
        return `
      <tr>
        <td>${d.dayNumber > 0 ? fmtIdx(d.dayNumber) + " Day" : "—"}</td>
        <td>${dateLong(d.date)}</td>
        <td style="text-align:center">${d.tradeCount}</td>
        <td class="num">${d.hasManualEntry ? signed(d.manualPnl) : "—"}</td>
        <td class="num">${d.tradeCount > 0 ? signed(d.tradePnl) : "—"}</td>
        <td class="num ${hasActivity ? (d.pnl > 0 ? "pos" : d.pnl < 0 ? "neg" : "") : ""}">${hasActivity ? signed(d.pnl) : "—"}</td>
        <td class="num">${hasActivity ? pct(d.pctOfBalance) : "—"}</td>
        <td class="num">${hasActivity ? pct(d.pctOfTarget) : "—"}</td>
        <td class="num">${money(d.dailyTarget)}</td>
        <td style="text-align:center">${
          pending
            ? '<span class="badge pending">Pending</span>'
            : !hasActivity
              ? '<span class="badge none">—</span>'
              : d.hit
                ? '<span class="badge yes">YES</span>'
                : '<span class="badge no">NO</span>'
        }</td>
        <td class="num">${money(d.endBalance)}</td>
      </tr>`;
      },
    )
    .join("");

  const tradeRows = trades
    .map(
      (t) => `
      <tr>
        <td>${dateLong(t.tradeDate)}</td>
        <td>${esc(t.symbol)}</td>
        <td>${t.tradeType}</td>
        <td class="num">${t.entryPrice}</td>
        <td class="num">${t.exitPrice}</td>
        <td class="num">${t.quantity}</td>
        <td class="num">${money(t.commission)}</td>
        <td class="num ${t.pnl > 0 ? "pos" : t.pnl < 0 ? "neg" : ""}">${signed(t.pnl)}</td>
        <td>${t.entryTime ?? ""}${t.exitTime ? " → " + t.exitTime : ""}</td>
        <td>${esc(t.notes)}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(challenge.name)} — Challenge Report</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 32px; background: #fff; }
  .wrap { max-width: 960px; margin: 0 auto; }
  header { border-bottom: 3px solid #10b981; padding-bottom: 16px; margin-bottom: 24px; }
  .brand { font-size: 13px; letter-spacing: 2px; text-transform: uppercase; color: #10b981; font-weight: 700; }
  h1 { margin: 4px 0; font-size: 28px; }
  .meta { color: #64748b; font-size: 13px; }
  .verdict { margin: 16px 0; padding: 14px 18px; border-radius: 10px; font-weight: 700; font-size: 16px; }
  .verdict.win { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
  .verdict.lose { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 20px 0; }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
  .card .label { font-size: 11px; text-transform: uppercase; color: #94a3b8; letter-spacing: .5px; }
  .card .value { font-size: 20px; font-weight: 700; margin-top: 4px; }
  h2 { font-size: 18px; margin: 28px 0 10px; border-left: 4px solid #10b981; padding-left: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; text-transform: uppercase; font-size: 10.5px; letter-spacing: .4px; color: #475569; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; }
  .pos { color: #047857; font-weight: 600; }
  .neg { color: #b91c1c; font-weight: 600; }
  .badge { padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 700; }
  .badge.yes { background: #ecfdf5; color: #047857; }
  .badge.no { background: #fef2f2; color: #b91c1c; }
  .badge.none { background: #f1f5f9; color: #64748b; }
  .badge.pending { background: #eff6ff; color: #1d4ed8; }
  footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 11px; }
  .print-hint { margin: 12px 0; padding: 8px 12px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; color: #1d4ed8; font-size: 12px; }
  @media print { .print-hint { display: none; } body { padding: 0; } }
</style>
</head>
<body>
<div class="wrap">
  <div class="print-hint">Tip: use your browser's <strong>Print → Save as PDF</strong> to keep a PDF copy of this report.</div>
  <header>
    <div class="brand">TradeForge · Challenge Report</div>
    <h1>${esc(challenge.name)}</h1>
    <div class="meta">
      ${dateLong(stats.startDate)} → ${dateLong(stats.endDate)} · ${challenge.durationDays} days ·
      Daily target ${money(stats.dailyTargetAmount)}${challenge.dailyTargetType === "percentage" ? " (" + challenge.dailyTargetValue + "%)" : ""} ·
      Status: ${stats.isComplete ? "Completed" : "In progress (" + stats.daysRemaining + " days remaining)"}
    </div>
  </header>

  <div class="verdict ${goalReached ? "win" : "lose"}">
    ${goalReached ? "✓ Goal reached — " : "✗ Goal not reached — "}
    Final balance ${money(stats.currentBalance)} of ${money(stats.expectedEndBalance)} target
    (Net ${signed(stats.totalPnl)})
  </div>

  <div class="grid">
    <div class="card"><div class="label">Starting Balance</div><div class="value">${money(stats.startingBalance)}</div></div>
    <div class="card"><div class="label">Current Balance</div><div class="value">${money(stats.currentBalance)}</div></div>
    <div class="card"><div class="label">Net P&amp;L</div><div class="value ${stats.totalPnl >= 0 ? "pos" : "neg"}">${signed(stats.totalPnl)}</div></div>
    <div class="card"><div class="label">Goal Progress</div><div class="value">${pct(stats.progressPct)}</div></div>
    <div class="card"><div class="label">Total Trades</div><div class="value">${stats.totalTrades}</div></div>
    <div class="card"><div class="label">Win Rate</div><div class="value">${pct(stats.winRate)}</div></div>
    <div class="card"><div class="label">Profit Factor</div><div class="value">${Number.isFinite(stats.profitFactor) ? stats.profitFactor.toFixed(2) : "∞"}</div></div>
    <div class="card"><div class="label">Daily Target Hit Rate</div><div class="value">${pct(stats.hitRate)}</div></div>
    <div class="card"><div class="label">Avg Win</div><div class="value pos">${money(stats.avgWin)}</div></div>
    <div class="card"><div class="label">Avg Loss</div><div class="value neg">${money(stats.avgLoss)}</div></div>
    <div class="card"><div class="label">Largest Win</div><div class="value pos">${signed(stats.largestWin)}</div></div>
    <div class="card"><div class="label">Largest Loss</div><div class="value neg">${signed(stats.largestLoss)}</div></div>
  </div>

  <h2>Daily Profit / Loss Breakdown</h2>
  <table>
    <thead>
      <tr>
        <th>Day</th><th>Date</th><th>Trades</th><th>Manual P&amp;L</th><th>Trades P&amp;L</th><th>Total P&amp;L</th><th>% Balance</th><th>% Target</th><th>Target</th><th>Reached?</th><th>End Balance</th>
      </tr>
    </thead>
    <tbody>${dailyRows}</tbody>
  </table>

  <h2>Complete Trade Log (${trades.length})</h2>
  ${
    trades.length
      ? `<table>
    <thead>
      <tr><th>Date</th><th>Symbol</th><th>Type</th><th>Entry</th><th>Exit</th><th>Qty</th><th>Fees</th><th>P&amp;L</th><th>Time</th><th>Notes</th></tr>
    </thead>
    <tbody>${tradeRows}</tbody>
  </table>`
      : "<p>No trades logged.</p>"
  }

  <footer>Generated by TradeForge on ${generatedAt}. This document reflects all data recorded for this challenge.</footer>
</div>
</body>
</html>`;
}

/** Generate a CSV export of all trades plus a daily summary section. */
export function buildCsvReport(challenge: ChallengeDTO, trades: TradeDTO[], stats: ChallengeStats): string {
  const lines: string[] = [];
  const q = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };

  lines.push(`Challenge,${q(challenge.name)}`);
  lines.push(`Start Date,${challenge.startDate}`);
  lines.push(`End Date,${stats.endDate}`);
  lines.push(`Duration (days),${challenge.durationDays}`);
  lines.push(`Starting Capital,${stats.startingBalance}`);
  lines.push(`Current Balance,${stats.currentBalance}`);
  lines.push(`Expected End Balance,${stats.expectedEndBalance}`);
  lines.push(`Net P&L,${stats.totalPnl}`);
  lines.push(`Win Rate %,${stats.winRate}`);
  lines.push(`Daily Target Hit Rate %,${stats.hitRate}`);
  lines.push("");

  lines.push("DAILY BREAKDOWN");
  lines.push("Day,Date,Trades,Manual P&L,Trades P&L,Total P&L,% Balance,% Target,Target,Reached,End Balance");
  for (const d of stats.daily) {
    const has = d.tradeCount > 0 || d.hasManualEntry;
    lines.push(
      [
        d.dayNumber || "",
        d.date,
        d.tradeCount,
        d.hasManualEntry ? d.manualPnl : "",
        d.tradeCount > 0 ? d.tradePnl : "",
        has ? d.pnl : "",
        has ? d.pctOfBalance : "",
        has ? d.pctOfTarget : "",
        d.dailyTarget,
        !has ? "" : d.hit ? "YES" : "NO",
        d.endBalance,
      ]
        .map(q)
        .join(","),
    );
  }
  lines.push("");

  lines.push("TRADE LOG");
  lines.push("Date,Symbol,Type,Entry,Exit,Quantity,Commission,P&L,Entry Time,Exit Time,Notes");
  for (const t of trades) {
    lines.push(
      [t.tradeDate, t.symbol, t.tradeType, t.entryPrice, t.exitPrice, t.quantity, t.commission, t.pnl, t.entryTime, t.exitTime, t.notes]
        .map(q)
        .join(","),
    );
  }

  return lines.join("\n");
}
