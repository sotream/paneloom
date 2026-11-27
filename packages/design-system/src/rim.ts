/** The angle of the metallic rim (cards.css) for a pointer at (x, y), each 0 to 1 across the framed part: 0deg at the top, turning clockwise. Shared by `DashboardCard` and `SourceCard`. */
export const rimAngle = (x: number, y: number): string => `${((Math.atan2(y - 0.5, x - 0.5) * 180) / Math.PI + 90).toFixed(1)}deg`;
