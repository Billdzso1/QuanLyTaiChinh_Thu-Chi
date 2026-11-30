export interface UtilityTier {
  tier: number;
  from: number;
  to: number | null; // null = trở lên (VD: Trên 300)
  price: number;
}

export interface TieredPricingConfig {
  electricTiers: UtilityTier[];
  waterTiers: UtilityTier[];
  updatedAt?: string;
}

export const DEFAULT_TIERED_PRICING: TieredPricingConfig = {
  electricTiers: [
    { tier: 1, from: 0, to: 50, price: 1800 },
    { tier: 2, from: 51, to: 100, price: 2000 },
    { tier: 3, from: 101, to: 200, price: 2500 },
    { tier: 4, from: 201, to: 300, price: 3000 },
    { tier: 5, from: 301, to: null, price: 3500 },
  ],
  waterTiers: [
    { tier: 1, from: 0, to: 10, price: 7000 },
    { tier: 2, from: 11, to: 20, price: 8500 },
    { tier: 3, from: 21, to: 30, price: 10000 },
    { tier: 4, from: 31, to: null, price: 12000 },
  ],
};

export interface TierBreakdownLine {
  tier: number;
  rangeLabel: string;
  units: number;
  unitPrice: number;
  amount: number;
}

export function formatTierRange(t: UtilityTier, unit: string): string {
  if (t.to === null) {
    const threshold = Math.max(0, t.from - 1);
    return `Trên ${threshold} ${unit}`;
  }
  return `${t.from}–${t.to} ${unit}`;
}

/**
 * Tính tiền lũy tiến theo từng bậc tiêu thụ (kWh hoặc m³).
 */
export function calculateTieredCost(
  usageInput: number,
  tiers: UtilityTier[],
  unit: string
): { total: number; breakdown: TierBreakdownLine[] } {
  const usage = Math.max(0, Number(usageInput) || 0);
  const sorted = [...tiers].sort((a, b) => a.from - b.from);
  const breakdown: TierBreakdownLine[] = [];
  let remaining = usage;
  let total = 0;

  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i];
    if (remaining <= 0) {
      breakdown.push({
        tier: t.tier || i + 1,
        rangeLabel: formatTierRange(t, unit),
        units: 0,
        unitPrice: t.price,
        amount: 0,
      });
      continue;
    }

    const capacity =
      t.to === null
        ? Infinity
        : Math.max(0, t.to - (t.from <= 0 ? 0 : t.from - 1));
    const usedInTier = Math.min(remaining, capacity);
    const amount = usedInTier * (Number(t.price) || 0);
    total += amount;
    remaining -= usedInTier;

    breakdown.push({
      tier: t.tier || i + 1,
      rangeLabel: formatTierRange(t, unit),
      units: usedInTier,
      unitPrice: Number(t.price) || 0,
      amount,
    });
  }

  return { total, breakdown };
}
