/**
 * The `canvasLayout` editor slot entry of a gallery type, with the canvas
 * behaviour fields it may carry (ADR 0062 part 5, amended 2026-12-03):
 * `ownsTileToolbar`, `ItemPanelControls`, `focusAspect`. A type Lite draws
 * itself has no entry.
 *
 * @package
 */

import { useEditorSlot } from './useEditorSlot';

/**
 * @param {string|undefined} type The gallery's `general.type`.
 * @return {Object|null} The entry registered for that type, or null.
 */
export function useCanvasLayoutEntry(type) {
	const entries = useEditorSlot('canvasLayout');
	return entries.find((entry) => entry.id === type) ?? null;
}
