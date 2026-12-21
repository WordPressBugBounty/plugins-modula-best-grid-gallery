/**
 * Exposes the editor slots registry for Pro's editor bundles (ADR 0062 part 5).
 */
import {
	EDITOR_SLOTS,
	EDITOR_SLOTS_CHANGED,
	listEditorSlot,
	registerEditorSlot,
} from './editorSlotsRegistry';

/**
 * Attach the registry API to `window.modula.editorSlots` (idempotent).
 */
export function exposeEditorSlotsPlatform() {
	if (typeof window === 'undefined') {
		return;
	}

	window.modula = window.modula || {};
	window.modula.editorSlots = window.modula.editorSlots || {
		register: registerEditorSlot,
		list: listEditorSlot,
		slots: EDITOR_SLOTS,
		event: EDITOR_SLOTS_CHANGED,
	};
}
