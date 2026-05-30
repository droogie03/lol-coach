/**
 * Pure utility functions for converting Riot API game coordinates to pixel coordinates.
 * Game coordinates range: 0–14870 for both X and Y axes.
 */

export const GAME_COORD_MAX = 14870;

/**
 * Converts a single game coordinate to a pixel value relative to the map size.
 * @param gamePos - Riot API coordinate (0–14870)
 * @param mapSize - Target map dimension in pixels
 */
export function toPixel(gamePos: number, mapSize: number): number {
  return (gamePos / GAME_COORD_MAX) * mapSize;
}

/**
 * Converts game (x, y) coordinates to pixel coordinates on a square map.
 * @param gameX - Riot API X coordinate (0–14870)
 * @param gameY - Riot API Y coordinate (0–14870)
 * @param mapSize - Map width/height in pixels
 */
export function gameToPixelCoords(gameX: number, gameY: number, mapSize: number): { x: number; y: number } {
  return {
    x: toPixel(gameX, mapSize),
    y: toPixel(gameY, mapSize),
  };
}
