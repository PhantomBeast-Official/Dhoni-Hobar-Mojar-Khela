export type TileEdge = "corner" | "bottom" | "left" | "top" | "right";

export interface TilePosition {
  row: number;
  col: number;
  edge: TileEdge;
}

export type ArrowKey = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

/** 40 tiles around an 11×11 ring. Tile 0 is the bottom-right corner. */
export function tileGridPosition(id: number): TilePosition {
  if (id === 0) return { row: 11, col: 11, edge: "corner" };
  if (id >= 1 && id <= 9) return { row: 11, col: 11 - id, edge: "bottom" };
  if (id === 10) return { row: 11, col: 1, edge: "corner" };
  if (id >= 11 && id <= 19) return { row: 21 - id, col: 1, edge: "left" };
  if (id === 20) return { row: 1, col: 1, edge: "corner" };
  if (id >= 21 && id <= 29) return { row: 1, col: id - 19, edge: "top" };
  if (id === 30) return { row: 1, col: 11, edge: "corner" };
  return { row: id - 29, col: 11, edge: "right" };
}

/** Geometric neighbour in the arrow direction; stays on the board edge. */
export function arrowNeighbor(id: number, key: ArrowKey): number {
  const from = tileGridPosition(id);
  let best: { id: number; distance: number } | null = null;
  for (let candidate = 0; candidate < 40; candidate += 1) {
    if (candidate === id) continue;
    const pos = tileGridPosition(candidate);
    let distance = 0;
    if (key === "ArrowLeft" && pos.row === from.row && pos.col < from.col) {
      distance = from.col - pos.col;
    } else if (key === "ArrowRight" && pos.row === from.row && pos.col > from.col) {
      distance = pos.col - from.col;
    } else if (key === "ArrowUp" && pos.col === from.col && pos.row < from.row) {
      distance = from.row - pos.row;
    } else if (key === "ArrowDown" && pos.col === from.col && pos.row > from.row) {
      distance = pos.row - from.row;
    } else {
      continue;
    }
    if (!best || distance < best.distance) best = { id: candidate, distance };
  }
  return best?.id ?? id;
}
