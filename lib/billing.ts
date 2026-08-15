/** The rate a creator gets if nobody has changed theirs. Mirrors 0014's default. */
export const DEFAULT_COMMISSION_RATE = 0.1

/** numeric(5,4) in the database, so four decimal places is the real precision. */
export const COMMISSION_RATE_DECIMALS = 4

export type ChargeSplit = {
  gross: number
  rate: number
  platformFee: number
  creatorEarnings: number
}

/**
 * How one charge divides, in whole TWD.
 *
 * A mirror of record_subscription_charge in 0014 — fee rounded, earnings taken
 * as the remainder, so the two always sum to gross however the rounding falls.
 * This exists so the admin screen can preview a rate before saving it.
 *
 * The database is authoritative. Nothing that decides a payout should call
 * this: real splits are computed inside record_subscription_charge, from the
 * protected column, at charge time. This is for showing a number to a human.
 */
export function splitCharge(gross: number, rate: number): ChargeSplit {
  const platformFee = Math.round(gross * rate)
  return { gross, rate, platformFee, creatorEarnings: gross - platformFee }
}

/** Clamp-free validity test, matching the CHECK constraint on the column. */
export function isValidCommissionRate(rate: number): boolean {
  return Number.isFinite(rate) && rate >= 0 && rate <= 1
}

/** Snap to what numeric(5,4) can actually store, so the UI shows what was saved. */
export function normalizeCommissionRate(rate: number): number {
  return Number(rate.toFixed(COMMISSION_RATE_DECIMALS))
}

/** 0.125 → "12.5%" — trailing zeros dropped, so 10% does not read as "10.00%". */
export function formatCommissionRate(rate: number): string {
  return `${Number((rate * 100).toFixed(2))}%`
}
