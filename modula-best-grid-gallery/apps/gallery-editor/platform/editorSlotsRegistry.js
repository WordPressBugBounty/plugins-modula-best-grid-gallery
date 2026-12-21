/**
 * Editor slots (ADR 0062 part 5): one keyed registry of places in Lite's
 * editor UI that Pro fills, exposed as `window.modula.editorSlots`.
 *
 * An entry is `{ contract, slot, id, … }`. The slot names are a closed list
 * owned by the editor; each is a place in Lite's UI, not a feature. Later
 * tickets add the slots they first use (`bulkEditColumn`).
 *
 * Refusals do not throw: an unknown slot, a missing id, a contract number
 * below the boot data's minimum and a second entry with the same slot and id
 * are each refused with one `console.warn`, and the editor carries on.
 */
import { layoutTypeRefusal } from 'gallery-shared/layouts/outsideLayouts';
import { getModulaSettingsEditorConfig } from '../config/modulaSettingsEditorConfig';
import { LITE_IMAGE_FIELD_KEYS } from '../form/imageMetadataFields';
import {
	isGallerySortMode,
	MANUAL_SORT_MODE,
} from '../utils/gallerySortingApply';

/**
 * - `fieldControl`: a control kind of the settings form; the entry's `id` is
 *   the `control.kind` it draws and `render( ctx )` returns the control.
 * - `canvasLayout`: the eager layout of a gallery type in the preview canvas;
 *   the entry's `id` is the type (`general.type`) and `Component` draws it.
 *   Only a type Lite presents by name and does not implement is accepted,
 *   the rule of the visitor layout registry (ADR 0062 part 2).
 * - `canvasOverlay`: chrome drawn over the preview canvas's image tiles;
 *   `useTileChrome( { settings } )` is a React hook (called once per entry,
 *   inside the canvas) returning `( itemData ) => node|null`, or null to draw
 *   nothing. Lite chains the entries into its tile chrome.
 * - `imageEditSection`: a section of the image edit panel's "More settings",
 *   or with `placement: 'main'` a card of its main column after the link
 *   (`IMAGE_EDIT_SECTION_PLACEMENTS`);
 *   `title` names it, `render( ctx )` draws its body and `isShown( ctx )`,
 *   when given, says whether the image gets it. `ctx` is `{ item,
 *   attachmentId, form, settings, onStorage }` (`settings`: the gallery's
 *   grouped settings form values; `onStorage`: the image's file is on
 *   storage). `fields`, when given, names the item fields the section edits:
 *   the panel's form holds, loads and commits them; a field the panel owns is
 *   refused (`lite_owned`).
 * - `auxiliaryPanelSection`: a section of an auxiliary panel of the editor's
 *   middle column; `panel` is the panel kind it belongs to (one of
 *   `AUXILIARY_PANEL_KINDS`) and `render( ctx )` draws it with the panel's
 *   context. The hover builder's context is documented at
 *   `HoverEffectBuilderAuxiliaryPanel`.
 * - `itemsAdd`: takes an add of Media Library files to the open gallery in
 *   place of the ordinary add; `handles( ctx )` says whether it takes this
 *   one and `add( ctx )` does it. `ctx` and the answer are documented at
 *   `addAttachmentsToGallery`.
 * - `topBarItem`: a fact about the gallery in the top bar, after the status
 *   menu; `render( ctx )` draws it with `{ galleryId, editor }`.
 * - `bulkEditColumn`: a column of Bulk edit, after the caption (the
 *   filters', paid-code-to-pro 36). `title` heads it, `width` is its grid
 *   track (`240px`), and `renderCell( ctx )` draws a row's cell with
 *   `{ row, rowKey, baseId, imageName, getRowField, patchRow }`. Optional:
 *   `renderActions( ctx )` draws footer actions on the ticked rows with
 *   `{ tickedRows, getRowField, patchRow }`, and `onSave( ctx )` runs on
 *   "Save all" before the draft reaches the canvas, with `{ items,
 *   localChanges, settingsForm }` (`items`: the canvas rows without the
 *   draft; `settingsForm`: the gallery's settings form, when there is one).
 * - `sortMode`: an automatic mode of the canvas toolbar's Sort (date, title,
 *   file name, random; paid-code-to-pro 61). The entry's `id` is one of the
 *   mode names Lite presents (`GALLERY_SORT_MODES`), and `order( { items } )`
 *   resolves to the canvas catalog's attachment ids in the mode's order.
 *   Custom order is Lite's own (`lite_owned`); Lite commits the order and
 *   saves it.
 * - `canvasSelection`: the canvas's selection mode (Select multiple, Select
 *   all, the count, Bulk edit; paid-code-to-pro 62). One entry, `id`
 *   `'selection'`, with four components: `Provider( { children } )` supplies
 *   the value of Lite's `GalleryPreviewTileSelectionContext`;
 *   `ToolbarActions( { galleryId } )` draws the canvas toolbar's controls
 *   before Sort; `SelectionView()` replaces the preview while the context says
 *   `modeActive`; `Dialogs()` is mounted in the shell (Bulk edit). Lite
 *   commits nothing itself: Bulk edit writes the preview store and Lite's
 *   item save stores it.
 */
export const EDITOR_SLOTS = Object.freeze([
	'fieldControl',
	'canvasLayout',
	'canvasOverlay',
	'imageEditSection',
	'auxiliaryPanelSection',
	'itemsAdd',
	'topBarItem',
	'bulkEditColumn',
	'sortMode',
	'canvasSelection',
]);

/** The one id a `canvasSelection` entry may have. */
export const CANVAS_SELECTION_ID = 'selection';

/** A `canvasSelection` entry's components, all required. */
const CANVAS_SELECTION_COMPONENTS = Object.freeze([
	'Provider',
	'ToolbarActions',
	'SelectionView',
	'Dialogs',
]);

/**
 * Where an `imageEditSection` entry draws: `more`, the default, is a section
 * of "More settings"; `main` is a card of the panel's main column, after the
 * link (the filters', paid-code-to-pro 36).
 */
export const IMAGE_EDIT_SECTION_PLACEMENTS = Object.freeze(['more', 'main']);

/**
 * The auxiliary panels' kinds (`TakeoverAuxiliaryPanelHost` descriptors).
 */
export const AUXILIARY_PANEL_KINDS = Object.freeze(['hoverEffectBuilder']);

/**
 * A `canvasLayout` entry's optional behaviour functions (ADR 0062 part 5,
 * amended 2026-12-03); `ItemPanelControls` is a component.
 */
const CANVAS_BEHAVIOUR_FUNCTIONS = Object.freeze([
	'ownsTileToolbar',
	'focusAspect',
	'presetSettings',
]);

/**
 * @param {*} Component A slot entry's component.
 * @return {boolean} Whether React can draw it (a function or a memo/forwardRef object).
 */
function isDrawable(Component) {
	return (
		typeof Component === 'function' ||
		(typeof Component === 'object' && Component !== null)
	);
}

/**
 * Checks a slot adds to the common ones, by slot. A slot without a row has none.
 *
 * @type {Record<string, (entry: Object) => string|null>}
 */
const SLOT_REFUSALS = {
	canvasLayout(entry) {
		const drawable = isDrawable(entry.Component);
		const behaviour =
			CANVAS_BEHAVIOUR_FUNCTIONS.every(
				(field) =>
					entry[field] === undefined ||
					typeof entry[field] === 'function'
			) &&
			(entry.ItemPanelControls === undefined ||
				isDrawable(entry.ItemPanelControls));
		if (!drawable || !behaviour) {
			return 'malformed';
		}
		return layoutTypeRefusal(
			entry.id,
			getModulaSettingsEditorConfig().presentedLayoutTypes || []
		);
	},
	canvasOverlay(entry) {
		return typeof entry.useTileChrome === 'function' ? null : 'malformed';
	},
	imageEditSection(entry) {
		const titled = typeof entry.title === 'string' && entry.title !== '';
		const placed =
			entry.placement === undefined ||
			IMAGE_EDIT_SECTION_PLACEMENTS.includes(entry.placement);
		const shownRule =
			entry.isShown === undefined || typeof entry.isShown === 'function';
		const fieldList =
			entry.fields === undefined ||
			(Array.isArray(entry.fields) &&
				entry.fields.every(
					(key) => typeof key === 'string' && key !== ''
				));
		if (
			!titled ||
			!placed ||
			typeof entry.render !== 'function' ||
			!shownRule ||
			!fieldList
		) {
			return 'malformed';
		}
		return (entry.fields || []).some((key) =>
			LITE_IMAGE_FIELD_KEYS.includes(key)
		)
			? 'lite_owned'
			: null;
	},
	auxiliaryPanelSection(entry) {
		const knownPanel = AUXILIARY_PANEL_KINDS.includes(entry.panel);
		return knownPanel && typeof entry.render === 'function'
			? null
			: 'malformed';
	},
	itemsAdd(entry) {
		return typeof entry.handles === 'function' &&
			typeof entry.add === 'function'
			? null
			: 'malformed';
	},
	topBarItem(entry) {
		return typeof entry.render === 'function' ? null : 'malformed';
	},
	bulkEditColumn(entry) {
		const titled = typeof entry.title === 'string' && entry.title !== '';
		const sized = typeof entry.width === 'string' && entry.width !== '';
		const optionalFunctions = [entry.renderActions, entry.onSave].every(
			(fn) => fn === undefined || typeof fn === 'function'
		);
		return titled &&
			sized &&
			typeof entry.renderCell === 'function' &&
			optionalFunctions
			? null
			: 'malformed';
	},
	sortMode(entry) {
		if (entry.id === MANUAL_SORT_MODE) {
			return 'lite_owned';
		}
		return isGallerySortMode(entry.id) && typeof entry.order === 'function'
			? null
			: 'malformed';
	},
	canvasSelection(entry) {
		return entry.id === CANVAS_SELECTION_ID &&
			CANVAS_SELECTION_COMPONENTS.every((field) =>
				isDrawable(entry[field])
			)
			? null
			: 'malformed';
	},
};

/** Window event fired after an entry is registered; `detail.slot` names its slot. */
export const EDITOR_SLOTS_CHANGED = 'modulaEditorSlotsChanged';

/** One list for every empty slot, so a subscriber's state stays the same reference. */
const NO_ENTRIES = Object.freeze([]);

/** @type {Map<string, Object[]>} Slot → entries, in registration order. */
let entriesBySlot = new Map();

/** @type {Set<string>} Refusals already reported. */
let reported = new Set();

/**
 * @return {number} The oldest Pro contract the editor serves (boot data).
 */
function minimumContract() {
	const minimum = getModulaSettingsEditorConfig().extensionContract?.minimum;
	return Number.isInteger(minimum) ? minimum : 1;
}

/**
 * @param {string}  reason Refusal reason.
 * @param {unknown} entry  Refused entry.
 * @return {false} Always false, for the caller to return.
 */
function refuse(reason, entry) {
	const key = `${reason}:${entry?.slot ?? ''}:${entry?.id ?? ''}`;
	if (!reported.has(key)) {
		reported.add(key);
		// eslint-disable-next-line no-console -- ADR 0062: one console.warn per refused registration.
		console.warn(`Modula editor slots: entry refused (${reason}).`, entry);
	}
	return false;
}

/**
 * @param {unknown} entry Entry to check.
 * @return {string|null} Why it cannot be registered, or null.
 */
function refusalReason(entry) {
	if (!entry || typeof entry !== 'object') {
		return 'malformed';
	}
	if (!EDITOR_SLOTS.includes(entry.slot)) {
		return 'unknown_slot';
	}
	if (typeof entry.id !== 'string' || entry.id === '') {
		return 'malformed';
	}
	if (
		!Number.isInteger(entry.contract) ||
		entry.contract < minimumContract()
	) {
		return 'contract';
	}
	if ((entriesBySlot.get(entry.slot) || []).some((e) => e.id === entry.id)) {
		return 'duplicate';
	}
	return SLOT_REFUSALS[entry.slot]?.(entry) ?? null;
}

/**
 * @param {Object} entry `{ contract, slot, id, … }`.
 * @return {boolean} Whether the entry was registered.
 */
export function registerEditorSlot(entry) {
	const reason = refusalReason(entry);
	if (reason !== null) {
		return refuse(reason, entry);
	}
	entriesBySlot.set(entry.slot, [
		...(entriesBySlot.get(entry.slot) || []),
		{ ...entry },
	]);
	if (typeof window !== 'undefined') {
		window.dispatchEvent(
			new CustomEvent(EDITOR_SLOTS_CHANGED, {
				detail: { slot: entry.slot },
			})
		);
	}
	return true;
}

/**
 * @param {string} slot Slot name.
 * @return {Object[]} Its entries; the same array until the slot changes.
 */
export function listEditorSlot(slot) {
	return entriesBySlot.get(slot) || NO_ENTRIES;
}

/** Clears every entry and report (tests only). */
export function resetEditorSlotsForTests() {
	entriesBySlot = new Map();
	reported = new Set();
}
