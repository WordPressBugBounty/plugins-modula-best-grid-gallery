/**
 * The canvas's selection mode, read side (ADR 0062 part 5, `canvasSelection`;
 * paid-code-to-pro 62). Select multiple, Select all and Bulk edit are Pro's:
 * Pro's `canvasSelection` entry supplies this context's value from its
 * `Provider`. Lite keeps the context so that the code which reacts to a
 * selection reads it the same way with or without Pro: the image panel
 * (closes when selection starts, leaves Escape to it) and the watermark scope.
 * Without Pro the value is null: no selection, selection mode off.
 */
import { createContext, useContext } from '@wordpress/element';

/**
 * The value Pro's `Provider` supplies. `selectedStoreIndices` are preview
 * store indices of image rows; `handleTileClick` toggles one (Shift selects
 * the range from the last one).
 *
 * @typedef {{
 *   selectedStoreIndices: number[],
 *   modeActive: boolean,
 *   hasSelection: boolean,
 *   allSelected: boolean,
 *   isSelected: (storeIndex: number) => boolean,
 *   enterMode: () => void,
 *   exitMode: () => void,
 *   toggleMode: () => void,
 *   toggle: (storeIndex: number) => void,
 *   selectSingle: (storeIndex: number) => void,
 *   selectRange: (storeIndex: number, anchorOverride?: number | null) => void,
 *   handleTileClick: (storeIndex: number, options?: { shiftKey?: boolean, anchorOverride?: number | null }) => void,
 *   selectAll: () => void,
 *   clear: () => void,
 *   toggleSelectAll: () => void,
 * }} GalleryPreviewTileSelection
 */

/** @type {import('react').Context<GalleryPreviewTileSelection|null>} */
export const GalleryPreviewTileSelectionContext = createContext(null);

/**
 * @return {GalleryPreviewTileSelection|null} The selection, or null without Pro's selection mode.
 */
export function useGalleryPreviewTileSelection() {
	return useContext(GalleryPreviewTileSelectionContext);
}
