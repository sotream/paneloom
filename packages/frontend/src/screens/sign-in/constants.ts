/**
 * The numbers of the sign-in screen that are not design tokens (the designer named this a conscious exception; openspec sign-in-page, design.md decision 5).
 * `sign-in.css` repeats the lengths it needs as custom properties of `.signin` (CSS cannot import them); a test keeps the two equal.
 * Everything else on the screen uses a token.
 */

/** The window width at which the full layout starts; one pixel below it the compact view shows. */
export const BREAKPOINT = 840;
export const COMPACT_QUERY = `(max-width: ${BREAKPOINT - 1}px)`;

export const CANVAS_RADIUS = 20;
export const CARD_RADIUS = 12;
export const CARD_WIDTH = "clamp(404px, 39vw, 560px)";
export const CARD_MAX_COMPACT = 440;
/** The compact view draws the threads at this scale, the stroke widths included (1 and 2.5 px before it). */
export const COMPACT_SCALE = 1.3;

/** The seed that makes the threads the designer's picture every time. */
export const THREADS_SEED = 20251120;
export const LONGITUDINAL_COUNT = 40;
export const THREAD_OPACITY_MIN = 0.28;
export const THREAD_OPACITY_MAX = 0.6;
export const CROSS_OPACITY = 0.22;
export const THREAD_WIDTH = 1;
export const ACCENT_WIDTH = 2.5;
export const DOT_RADIUS = 5;

/** The picture's own box (the designer's frame, px): the threads run past the left edge, and the end is cut this far past the card's left edge. */
export const ART_HEIGHT = 868;
export const ART_TOP = 40;
export const CUT_PAST_CARD = 30;
/** The designer's card edge in the picture (816) and the end of the threads (846); used when the card cannot be measured. */
export const DESIGN_CARD_LEFT = 816;
/** The compact view draws the same picture (Figma 537:15131: the art frame is the 1440 frame at scale 1.3): x 404 of it is on the card's centre, and the middle of the bundle is at this y. */
export const COMPACT_CENTER_X = 404;
export const BUNDLE_MID_Y = 330;

/** The brand durations (ms) that no motion token has. */
export const RISE_MS = 700;
export const HEAD_RISE_MS = 800;
export const FORM_OPACITY_MS = 850;
export const HEAD_OPACITY_MS = 950;

/** The motion table (ms). `stagger`, `fast`, `base` and the curves are the motion tokens (read by the stylesheet and, for the script, from the root's computed style). */
export const FORM_START = 100;
export const FORM_OPACITY_LAG = 120;
export const FORM_RISE_PX = 16;
export const THREAD_START_FIRST = 150;
export const THREAD_START_LAST = 800;
export const THREAD_DRAW_MIN = 1500;
export const THREAD_DRAW_MAX = 1900;
/** The cross threads start in a wave from the median of the fronts plus 140 (1 070) to 2 000. */
export const CROSS_START_FIRST = 1070;
export const CROSS_START_LAST = 2000;
export const CROSS_MS = 650;
export const ACCENT_START = 1600;
export const ACCENT_MS = 1200;
export const HEAD_START = 1900;
export const HEAD_STEP = 90;
export const HEAD_OPACITY_LAG = 150;
export const HEAD_RISE_PX = 14;
export const DOT_START = 2800;
export const DOT_SCALE_FROM = 0.6;
/** After a good token: the form leaves (fast), the threads straighten over this long, then the text shows. */
export const STRAIGHTEN_MS = 1100;

export const TRANSITION_TEXT = "Opening your dashboards…";

/** Fallbacks for the motion tokens when a script needs them as numbers (the stylesheet is the source). */
export const FAST_MS = 120;
export const BASE_MS = 200;
export const STAGGER_MS = 60;
export const EASE_ENTER = "cubic-bezier(0.2, 0.8, 0.2, 1)";
export const EASE_STANDARD = "cubic-bezier(0.4, 0, 0.2, 1)";
export const EASE_EXIT = "cubic-bezier(0.4, 0, 1, 1)";
