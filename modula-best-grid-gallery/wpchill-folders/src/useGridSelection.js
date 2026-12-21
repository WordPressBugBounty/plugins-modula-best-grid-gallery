/**
 * The Media Library grid selection as React state, for the selection bar.
 */

import { useEffect, useRef, useState } from '@wordpress/element';
import { gridSelection } from './gridSelection';

const NOTHING_SELECTED = {
	count: 0,
	loaded: 0,
	selecting: false,
	actions: [],
};

// media.js opens the grid's Manage frame on DOM ready; the sidebar may mount
// first, so wait for it a little (40 × 50ms).
const FRAME_ATTEMPTS = 40;
const FRAME_RETRY_MS = 50;

/**
 * @param {boolean} enabled Whether the page has WordPress's grid (upload.php in grid mode).
 * @return {{ selection: import('./gridSelection').GridSelectionState, gridRef: { current: Object }, gridFrameRef: { current: Object|null } }} The selection, a ref to the grid selection for event handlers, and a ref to the grid's own frame once found (a media modal opened later becomes `wp.media.frame`).
 */
export function useGridSelection(enabled) {
	const [state, setState] = useState(NOTHING_SELECTED);
	const gridRef = useRef(gridSelection(null));
	const gridFrameRef = useRef(null);

	useEffect(() => {
		if (!enabled) {
			return undefined;
		}
		let unsubscribe = () => {};
		let unmark = () => {};
		let timer = 0;
		let attempts = 0;

		const attach = () => {
			const frame = window.wp?.media?.frame;
			if (typeof frame?.state === 'function') {
				gridFrameRef.current = frame;
				gridRef.current = gridSelection(frame);
				unsubscribe = gridRef.current.subscribe(setState);
				unmark = gridRef.current.markMirroredButtons();
				return;
			}
			attempts += 1;
			if (attempts < FRAME_ATTEMPTS) {
				timer = window.setTimeout(attach, FRAME_RETRY_MS);
			}
		};
		attach();

		return () => {
			window.clearTimeout(timer);
			unsubscribe();
			unmark();
		};
	}, [enabled]);

	return { selection: state, gridRef, gridFrameRef };
}
