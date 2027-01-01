import { CostStandard, Language, LinkSpeed } from './types';

export const MAX_SHORT_COST = 65535;
export const MAX_LONG_COST = 200000000;

/** IEEE 802.1D-1998 Short (16-bit) Path Cost Table */
export const SHORT_COST_TABLE: Record<LinkSpeed, number> = {
  '10M': 100,
  '100M': 19,
  '1G': 4,
  '10G': 2,
  '40G': 1,
  '100G': 1,
};

/** IEEE 802.1t / 802.1D-2004 Long (32-bit) Path Cost Table */
export const LONG_COST_TABLE: Record<LinkSpeed, number> = {
  '10M': 2000000,
  '100M': 200000,
  '1G': 20000,
  '10G': 2000,
  '40G': 500,
  '100G': 200,
};

export function getMaxCost(standard: CostStandard): number {
  return standard === 'short' ? MAX_SHORT_COST : MAX_LONG_COST;
}

export function sanitizeCustomCost(cost: number | undefined, standard: CostStandard): number | undefined {
  if (cost === undefined) return undefined;
  if (!Number.isFinite(cost) || !Number.isInteger(cost)) return undefined;
  const maxCost = getMaxCost(standard);
  if (cost < 1 || cost > maxCost) return undefined;
  return cost;
}

export function getLinkCost(speed: LinkSpeed, standard: CostStandard): number {
  if (standard === 'short') {
    return SHORT_COST_TABLE[speed] ?? 19;
  }
  return LONG_COST_TABLE[speed] ?? 200000;
}

export function formatCost(cost: number, lang: Language = 'en'): string {
  if (!Number.isFinite(cost)) return 'INF';
  return cost.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
}
