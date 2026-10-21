import { describe, expect, it } from 'vitest';
import { hm12, initials, minutesLabel, money, num, setLocaleDefaults, titleCase } from './format';

describe('format helpers', () => {
  it('formats money in the configured currency and tolerates empty values', () => {
    setLocaleDefaults('INR', 'en-IN');
    expect(money(1234.5)).toContain('1,234.50');
    expect(money(null)).toBe('—');
  });
  it('formats numbers, minutes, clock times, names', () => {
    expect(num(1.2345)).toBe('1.23');
    expect(minutesLabel(135)).toBe('2h 15m');
    expect(hm12('13:05')).toBe('1:05 PM');
    expect(initials('Asha Rao Kumar')).toBe('AR');
    expect(titleCase('partially_received')).toBe('Partially Received');
  });
});
