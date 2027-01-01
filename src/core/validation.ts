import { CostStandard, STPTimers } from './types';
import { getMaxCost } from './costTable';

export const MAC_REGEX = /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/;

export type MacValidationError = 'format' | 'reserved' | 'duplicate' | null;

/**
 * Sanitizes switch display name by stripping HTML/control characters BEFORE fallback,
 * ensuring inputs like "<>" never result in an empty name.
 */
export function sanitizeSwitchName(rawName: string, fallback: string): string {
  const cleaned = rawName.replace(/[<>&"']/g, '').trim().slice(0, 32);
  return cleaned || fallback;
}

/**
 * Validates unicast Ethernet MAC address:
 * - Rejects empty/malformed strings
 * - Rejects all-zero (00:00:00:00:00:00), broadcast (FF:FF:FF:FF:FF:FF),
 *   and multicast addresses (least significant bit of first octet == 1)
 * - Rejects duplicates against existing switch MACs (case-insensitive)
 */
export function validateMacAddress(
  rawMac: string,
  existingMacs: Iterable<string> = [],
  currentMac?: string
): { valid: boolean; normalized: string; error: MacValidationError } {
  const trimmed = rawMac.trim();
  if (!MAC_REGEX.test(trimmed)) {
    return { valid: false, normalized: trimmed, error: 'format' };
  }

  const upper = trimmed.toUpperCase();
  if (upper === '00:00:00:00:00:00' || upper === 'FF:FF:FF:FF:FF:FF') {
    return { valid: false, normalized: upper, error: 'reserved' };
  }

  const firstOctet = parseInt(upper.slice(0, 2), 16);
  if ((firstOctet & 1) === 1) {
    return { valid: false, normalized: upper, error: 'reserved' };
  }

  const currentUpper = currentMac?.trim().toUpperCase();
  for (const mac of existingMacs) {
    const candidate = mac.trim().toUpperCase();
    if (candidate === upper && candidate !== currentUpper) {
      return { valid: false, normalized: upper, error: 'duplicate' };
    }
  }

  return { valid: true, normalized: upper, error: null };
}

/**
 * Validates IEEE 802.1D bridge priority (0–61440 in multiples of 4096).
 */
export function isValidBridgePriority(priority: number): boolean {
  return Number.isInteger(priority) && priority >= 0 && priority <= 61440 && priority % 4096 === 0;
}

/**
 * Validates custom link path cost input:
 * - Empty string -> valid (`undefined` = use standard speed cost)
 * - Non-empty -> must be an integer within [1, 65535] (short) or [1, 200000000] (long)
 */
export function validateCustomCostInput(
  rawText: string,
  costStandard: CostStandard
): { valid: boolean; value: number | undefined; maxCost: number } {
  const maxCost = getMaxCost(costStandard);
  const trimmed = rawText.trim();
  if (trimmed === '') {
    return { valid: true, value: undefined, maxCost };
  }

  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, value: undefined, maxCost };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1 || parsed > maxCost) {
    return { valid: false, value: undefined, maxCost };
  }

  return { valid: true, value: parsed, maxCost };
}

/**
 * Validates IEEE 802.1D STP Timer constraints:
 * 1. Finite integers within range: MaxAge [6..40], Hello [1..10], ForwardDelay [4..30]
 * 2. 2 * (ForwardDelay - 1) >= MaxAge
 * 3. MaxAge >= 2 * (HelloTime + 1)
 */
export function validateSTPTimers(timers: STPTimers): boolean {
  const { maxAge, helloTime, forwardDelay } = timers;
  if (
    !Number.isFinite(maxAge) ||
    !Number.isFinite(helloTime) ||
    !Number.isFinite(forwardDelay) ||
    !Number.isInteger(maxAge) ||
    !Number.isInteger(helloTime) ||
    !Number.isInteger(forwardDelay)
  ) {
    return false;
  }

  return (
    maxAge >= 6 &&
    maxAge <= 40 &&
    helloTime >= 1 &&
    helloTime <= 10 &&
    forwardDelay >= 4 &&
    forwardDelay <= 30 &&
    2 * (forwardDelay - 1) >= maxAge &&
    maxAge >= 2 * (helloTime + 1)
  );
}
