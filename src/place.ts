export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface Place {
  readonly side: Side;
  readonly left: number;
  readonly top: number;
  /** Distance of the arrow from the left or upper end of the hint. */
  readonly arrow: number;
}

/** Space between the element and the hint. The arrow is in it. */
const GAP = 8;
/** Space that stays free at the edges of the window. */
const EDGE = 8;
/** Keeps the arrow away from the round corners. */
const CORNER = 12;

const OTHERS: Record<Side, readonly Side[]> = {
  top: ['top', 'bottom', 'right', 'left'],
  bottom: ['bottom', 'top', 'right', 'left'],
  left: ['left', 'right', 'bottom', 'top'],
  right: ['right', 'left', 'bottom', 'top'],
};

/** Brings a number into a range. The lower end wins when the range is empty. */
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

/** Finds the position of a hint. Another side is used when the hint does not fit on the wanted one. */
export function findPlace(
  target: Box,
  size: { width: number; height: number },
  view: { width: number; height: number },
  wanted: Side,
): Place {
  const room: Record<Side, number> = {
    top: target.top,
    bottom: view.height - target.top - target.height,
    left: target.left,
    right: view.width - target.left - target.width,
  };
  const spare = (side: Side) =>
    room[side] - GAP - EDGE - (side === 'top' || side === 'bottom' ? size.height : size.width);
  const side = OTHERS[wanted].find((one) => spare(one) >= 0) ?? (room.top > room.bottom ? 'top' : 'bottom');

  const middleX = target.left + target.width / 2;
  const middleY = target.top + target.height / 2;
  const maxLeft = view.width - size.width - EDGE;
  const maxTop = view.height - size.height - EDGE;
  if (side === 'top' || side === 'bottom') {
    const left = clamp(middleX - size.width / 2, EDGE, maxLeft);
    const top = side === 'top' ? target.top - size.height - GAP : target.top + target.height + GAP;
    return { side, left, top: clamp(top, EDGE, maxTop), arrow: clamp(middleX - left, CORNER, size.width - CORNER) };
  }
  const top = clamp(middleY - size.height / 2, EDGE, maxTop);
  const left = side === 'left' ? target.left - size.width - GAP : target.left + target.width + GAP;
  return { side, left: clamp(left, EDGE, maxLeft), top, arrow: clamp(middleY - top, CORNER, size.height - CORNER) };
}
