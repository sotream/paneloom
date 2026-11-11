/** Grid columns by the width of the canvas, not of the window: the panel takes 400 px of a wide window. */
export const gridColumns = (canvasWidth: number): 12 | 6 | 1 => (canvasWidth >= 960 ? 12 : canvasWidth >= 600 ? 6 : 1);
