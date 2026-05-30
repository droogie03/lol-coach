import { describe, it, expect } from 'vitest';
import { toPixel, gameToPixelCoords, GAME_COORD_MAX } from '../map-utils.js';

describe('toPixel', () => {
  it('maps center coordinate (7435) to 50% of map size', () => {
    const result = toPixel(7435, 400);
    // 7435 / 14870 * 400 = ~200
    expect(result).toBeCloseTo(200, 0);
  });

  it('maps 0 to 0 pixels', () => {
    expect(toPixel(0, 400)).toBe(0);
  });

  it('maps max coordinate (14870) to full map size', () => {
    expect(toPixel(GAME_COORD_MAX, 400)).toBeCloseTo(400, 0);
  });
});

describe('gameToPixelCoords', () => {
  it('converts center position to center pixels', () => {
    const result = gameToPixelCoords(7435, 7435, 400);
    expect(result.x).toBeCloseTo(200, 0);
    expect(result.y).toBeCloseTo(200, 0);
  });

  it('converts corner position to near-zero pixels', () => {
    const result = gameToPixelCoords(0, 0, 400);
    expect(result.x).toBe(0);
    expect(result.y).toBe(0);
  });
});
