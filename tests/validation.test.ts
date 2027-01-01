import { describe, it, expect } from 'vitest';
import {
  sanitizeSwitchName,
  validateMacAddress,
  validateCustomCostInput,
  validateSTPTimers,
  isValidBridgePriority,
} from '../src/core/validation';

describe('Input Validation Helpers', () => {
  it('sanitizes switch names before fallback so "<>" never produces an empty name', () => {
    expect(sanitizeSwitchName('<>', 'SW-1')).toBe('SW-1');
    expect(sanitizeSwitchName('  <b>SW-9</b>  ', 'SW-1')).toBe('bSW-9/b');
    expect(sanitizeSwitchName('   ', 'SW-1')).toBe('SW-1');
  });

  it('rejects empty, malformed, all-zero, broadcast, multicast, and duplicate MAC addresses', () => {
    expect(validateMacAddress('', []).error).toBe('format');
    expect(validateMacAddress('00:11:22:33:44', []).error).toBe('format');
    expect(validateMacAddress('00:00:00:00:00:00', []).error).toBe('reserved');
    expect(validateMacAddress('FF:FF:FF:FF:FF:FF', []).error).toBe('reserved');
    expect(validateMacAddress('01:80:C2:00:00:00', []).error).toBe('reserved');
    expect(validateMacAddress('00:11:22:00:00:01', ['00:11:22:00:00:01']).error).toBe('duplicate');
    expect(validateMacAddress('00:11:22:00:00:01', ['00:11:22:00:00:01'], '00:11:22:00:00:01').valid).toBe(true);
  });

  it('rejects fractional (0.4), negative, zero, and out-of-range custom costs', () => {
    expect(validateCustomCostInput('', 'short')).toEqual({ valid: true, value: undefined, maxCost: 65535 });
    expect(validateCustomCostInput('0.4', 'short').valid).toBe(false);
    expect(validateCustomCostInput('0', 'short').valid).toBe(false);
    expect(validateCustomCostInput('-10', 'long').valid).toBe(false);
    expect(validateCustomCostInput('65536', 'short').valid).toBe(false);
    expect(validateCustomCostInput('65535', 'short')).toEqual({ valid: true, value: 65535, maxCost: 65535 });
    expect(validateCustomCostInput('200000001', 'long').valid).toBe(false);
    expect(validateCustomCostInput('200000000', 'long')).toEqual({ valid: true, value: 200000000, maxCost: 200000000 });
  });

  it('validates IEEE 802.1D bridge priority and timer inequalities strictly', () => {
    expect(isValidBridgePriority(0)).toBe(true);
    expect(isValidBridgePriority(4096)).toBe(true);
    expect(isValidBridgePriority(61440)).toBe(true);
    expect(isValidBridgePriority(1234)).toBe(false);
    expect(isValidBridgePriority(65536)).toBe(false);

    expect(validateSTPTimers({ maxAge: 20, helloTime: 2, forwardDelay: 15 })).toBe(true);
    expect(validateSTPTimers({ maxAge: 20, helloTime: 2, forwardDelay: 10 })).toBe(false);
    expect(validateSTPTimers({ maxAge: 6, helloTime: 5, forwardDelay: 15 })).toBe(false);
    expect(validateSTPTimers({ maxAge: 20.5, helloTime: 2, forwardDelay: 15 })).toBe(false);
  });
});
