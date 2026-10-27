import { describe, expect, it } from 'vitest';
import { durationText, parseDuration } from './shared';

describe('parseDuration', () => {
  it('reads hours, minutes, days and bare hours', () => {
    expect(parseDuration('2h 30m')).toBe(150);
    expect(parseDuration('1.5h')).toBe(90);
    expect(parseDuration('45m')).toBe(45);
    expect(parseDuration('1d')).toBe(480);
    expect(parseDuration('3')).toBe(180);
    expect(parseDuration('2 hours 5 mins')).toBe(125);
  });
  it('rejects what it cannot read', () => {
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('soon')).toBeNull();
    expect(parseDuration('2h later')).toBeNull();
  });
  it('round-trips through durationText', () => {
    expect(durationText(150)).toBe('2h 30m');
    expect(durationText(120)).toBe('2h');
    expect(parseDuration(durationText(125))).toBe(125);
  });
});
