import {
  pgTable,
  uuid,
  text,
  integer,
  doublePrecision,
  timestamp,
  date,
} from "drizzle-orm/pg-core";

// A trading challenge: starting capital, duration, daily profit target.
export const challenges = pgTable("challenges", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  startingCapital: doublePrecision("starting_capital").notNull(),
  durationDays: integer("duration_days").notNull(),
  // "amount" => fixed currency target per day, "percentage" => % of starting capital
  dailyTargetType: text("daily_target_type").notNull().default("amount"),
  dailyTargetValue: doublePrecision("daily_target_value").notNull(),
  startDate: date("start_date").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Individual trades logged against a challenge.
export const trades = pgTable("trades", {
  id: uuid("id").primaryKey().defaultRandom(),
  challengeId: uuid("challenge_id")
    .notNull()
    .references(() => challenges.id, { onDelete: "cascade" }),
  symbol: text("symbol").notNull(),
  tradeType: text("trade_type").notNull().default("long"), // "long" | "short"
  entryPrice: doublePrecision("entry_price").notNull(),
  exitPrice: doublePrecision("exit_price").notNull(),
  quantity: doublePrecision("quantity").notNull(),
  commission: doublePrecision("commission").notNull().default(0),
  pnl: doublePrecision("pnl").notNull(),
  tradeDate: date("trade_date").notNull(),
  entryTime: text("entry_time"), // "HH:MM" local time string
  exitTime: text("exit_time"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Daily P&L entries — allows users to log daily profit/loss directly.
export const dailyEntries = pgTable("daily_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  challengeId: uuid("challenge_id")
    .notNull()
    .references(() => challenges.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  pnl: doublePrecision("pnl").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Challenge = typeof challenges.$inferSelect;
export type NewChallenge = typeof challenges.$inferInsert;
export type Trade = typeof trades.$inferSelect;
export type NewTrade = typeof trades.$inferInsert;
export type DailyEntry = typeof dailyEntries.$inferSelect;
export type NewDailyEntry = typeof dailyEntries.$inferInsert;
