import { useEffect, useState } from '@wordpress/element';
import {
	EDITOR_SLOTS_CHANGED,
	listEditorSlot,
} from '../platform/editorSlotsRegistry';

/**
 * Entries of one editor slot, re-read when Pro registers into it after mount.
 *
 * @param {string} slot Slot name (see `EDITOR_SLOTS`).
 * @return {Object[]} The slot's entries.
 */
export function useEditorSlot(slot) {
	const [entries, setEntries] = useState(() => listEditorSlot(slot));

	useEffect(() => {
		const sync = (event) => {
			if (event.detail?.slot === slot) {
				setEntries(listEditorSlot(slot));
			}
		};
		// An entry registered between the first render and this effect.
		setEntries(listEditorSlot(slot));
		window.addEventListener(EDITOR_SLOTS_CHANGED, sync);
		return () => window.removeEventListener(EDITOR_SLOTS_CHANGED, sync);
	}, [slot]);

	return entries;
}
