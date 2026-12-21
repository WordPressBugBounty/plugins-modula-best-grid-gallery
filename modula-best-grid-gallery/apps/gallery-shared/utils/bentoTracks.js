/**
 * Bento's track rule as Lite's settings projection reads it: the column
 * settings are Bento's grid tracks, at least two on every breakpoint.
 *
 * The layout and its engine are Pro's (ADR 0062), and the engine applies the
 * same minimum. This rule stays in Lite while the column settings and the
 * config projection that read it are Lite's (settingsToConfig,
 * getLayoutPolicy); ticket 30 moves it with the type's layout policy row.
 *
 * @package
 */

/** Fewer than two tracks would turn every Bento shape into a stack. */
export const BENTO_MIN_COLUMNS = 2;

/**
 * @param {unknown} columns
 * @return {number} Whole track count, at least `BENTO_MIN_COLUMNS`.
 */
export function normalizeBentoTracks(columns) {
	const whole = Math.floor(Number(columns));
	if (!Number.isFinite(whole)) {
		return BENTO_MIN_COLUMNS;
	}
	return Math.max(BENTO_MIN_COLUMNS, whole);
}
