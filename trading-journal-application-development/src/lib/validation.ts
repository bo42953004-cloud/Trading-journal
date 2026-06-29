// Lightweight input validation helpers (no external deps).

export class ValidationError extends Error {}

export function asNumber(value: unknown, field: string, opts?: { min?: number; allowZero?: boolean }): number {
  const n = typeof value === "string" ? Number(value) : (value as number);
  if (typeof n !== "number" || Number.isNaN(n) || !Number.isFinite(n)) {
    throw new ValidationError(`${field} must be a valid number`);
  }
  if (opts?.min !== undefined && n < opts.min) {
    throw new ValidationError(`${field} must be at least ${opts.min}`);
  }
  return n;
}

export function asInt(value: unknown, field: string, opts?: { min?: number }): number {
  const n = asNumber(value, field, opts);
  if (!Number.isInteger(n)) {
    throw new ValidationError(`${field} must be a whole number`);
  }
  return n;
}

export function asString(value: unknown, field: string, opts?: { maxLen?: number }): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError(`${field} is required`);
  }
  const v = value.trim();
  if (opts?.maxLen && v.length > opts.maxLen) {
    throw new ValidationError(`${field} is too long`);
  }
  return v;
}

export function asOptString(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return null;
  return value.trim() || null;
}

export function asEnum<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new ValidationError(`${field} must be one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

export function asDate(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ValidationError(`${field} must be a valid date (YYYY-MM-DD)`);
  }
  return value;
}
