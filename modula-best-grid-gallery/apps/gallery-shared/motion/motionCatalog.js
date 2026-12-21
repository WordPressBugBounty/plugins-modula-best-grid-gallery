/**
 * The Motion tab's Entrance and Hover menus, read from the animation catalog
 * (generated from includes/v2/motion/data/animation-catalog.php). The
 * gallery editor and the Pro Albums editor each import their generated copy
 * and bind it here, so both menus list their options with one rule; each
 * editor brings its own recommendation and plan locks.
 *
 * @package
 */

import { __, sprintf } from '@wordpress/i18n';
import { MOTION_AUTO, MOTION_CUSTOM } from './motionRuntime';

/** Gallery types value meaning "every gallery type". */
export const ALL_GALLERY_TYPES = 'all';

/**
 * @typedef {Object} AnimationPreset
 * @property {string}             id           Stored id (`sourcePresetId`, `motion.*`).
 * @property {'hover'|'entrance'} kind         Which Motion menu it belongs to.
 * @property {string}             label        Builder menu label.
 * @property {string}             description  One-line summary.
 * @property {'all'|string[]}     galleryTypes Gallery types it supports.
 * @property {boolean}            pro          Locked in Lite.
 * @property {Object}             composition  Hover: what applying it writes, `builder` (`hover.builder`) and `hover` (overlay colour and opacity). Entrance: `entrance`, the entrance motion it plays; empty for None.
 */

/**
 * @typedef {Object} MotionChoiceOption
 * @property {string}  value         Stored `motion.{kind}`.
 * @property {string}  label         Menu label.
 * @property {string}  [description] Line under the label (the recommendation's).
 * @property {boolean} disabled      Locked by the plan, or Custom, which the menu never chooses.
 * @property {boolean} pro           Show the PRO pill.
 */

/**
 * @typedef {Object} MotionChoiceContext
 * @property {string}                               value       Stored choice.
 * @property {string}                               recommended The preset `auto` plays for the layout.
 * @property {string}                               galleryType Layout type the presets must support (`general.type`, or an album type of the same name).
 * @property {(preset: AnimationPreset) => boolean} [isLocked]  The plan locks the preset.
 */

/**
 * @param {Object|undefined} entry       Catalog preset or primitive.
 * @param {string}           galleryType `general.type`.
 * @return {boolean} The entry supports the gallery type.
 */
export function supportsGalleryType(entry, galleryType) {
	const types = entry?.galleryTypes;
	return (
		types === ALL_GALLERY_TYPES ||
		(Array.isArray(types) && types.includes(galleryType))
	);
}

/**
 * @param {Object} preset Generated catalog entry.
 * @return {boolean} A premium hover preset's name only (`premium`), which Pro registers (ticket 38).
 */
function isPremiumNameEntry(preset) {
	return preset?.premium === true;
}

/**
 * A generated catalog with the hover presets Modula Pro registered, each in
 * the place where the catalog names it (ticket 38: the premium presets are
 * Pro's rows; the generated catalog holds Lite's own and the premium names).
 * A row for an id the catalog does not name is skipped, as the server
 * refuses it.
 *
 * @param {Object}            catalog Generated `modula-animation-catalog.js` default export.
 * @param {AnimationPreset[]} rows    Registered rows (`Animation_Catalog::registered_hover_presets()`).
 * @return {Object} The catalog to read; the same object when nothing was registered.
 */
export function withRegisteredHoverPresets(catalog, rows) {
	const registered = new Map(
		(Array.isArray(rows) ? rows : [])
			.filter(
				(row) =>
					row?.kind === 'hover' &&
					typeof row.id === 'string' &&
					row.composition?.builder
			)
			.map((row) => [row.id, row])
	);
	const takesRow = (preset) =>
		isPremiumNameEntry(preset) && registered.has(preset.id);
	if (!catalog.presets.some(takesRow)) {
		return catalog;
	}
	// The row keeps Lite's name, which the generated catalog translates.
	return {
		...catalog,
		presets: catalog.presets.map((preset) =>
			takesRow(preset)
				? { ...registered.get(preset.id), label: preset.label }
				: preset
		),
	};
}

/**
 * The hover presets a catalog's registered rows play, in the gallery
 * runtime's shape (`RegisteredHoverPresets` of motionRuntime.js).
 *
 * @param {AnimationPreset[]} rows Registered rows.
 * @return {Record<string, { builder: Object, inlineSocial: boolean }>} Keyed by preset id.
 */
export function registeredHoverRuntime(rows) {
	const runtime = {};
	for (const row of Array.isArray(rows) ? rows : []) {
		if (row?.kind === 'hover' && row.composition?.builder) {
			runtime[row.id] = {
				builder: row.composition.builder,
				inlineSocial: row.inlineSocial === true,
			};
		}
	}
	return runtime;
}

/**
 * The Motion menus' reads of one generated catalog.
 *
 * @param {Object} catalog Generated `modula-animation-catalog.js` default export.
 */
export function createMotionCatalog(catalog) {
	/**
	 * @param {'hover'|'entrance'} kind
	 * @return {AnimationPreset[]} Presets in catalog order.
	 */
	const getAnimationPresets = (kind) =>
		catalog.presets.filter(
			(preset) => preset.kind === kind && !isPremiumNameEntry(preset)
		);

	/**
	 * @param {'hover'|'entrance'} kind
	 * @param {string}             id   Preset id.
	 * @return {Object|undefined} The premium name Pro did not register (`{ id, label }`).
	 */
	const unregisteredPremiumName = (kind, id) =>
		catalog.presets.find(
			(preset) =>
				preset.kind === kind &&
				preset.id === id &&
				isPremiumNameEntry(preset)
		);

	/**
	 * A kind's presets with the premium names Pro did not register in their
	 * places, for a list that offers those names as the upsell.
	 *
	 * @param {'hover'|'entrance'} kind
	 * @return {Array<AnimationPreset|{ id: string, label: string, unregistered: true }>} In catalog order.
	 */
	const getPresetsWithPremiumNames = (kind) =>
		catalog.presets
			.filter((preset) => preset.kind === kind)
			.map((preset) =>
				isPremiumNameEntry(preset)
					? { id: preset.id, label: preset.label, unregistered: true }
					: preset
			);

	/**
	 * The choice to resolve for a stored one: a premium hover preset Pro did
	 * not register plays `auto`, as the server's reducer sends it to visitors.
	 *
	 * @param {'hover'|'entrance'} kind
	 * @param {string}             choice Stored `motion.{kind}`.
	 * @return {string} `choice`, or `auto`.
	 */
	const playableMotionChoice = (kind, choice) =>
		unregisteredPremiumName(kind, choice) ? MOTION_AUTO : choice;

	/**
	 * The curated Motion menu: entries whose preset exists today, in menu
	 * order. Entries a later ticket still adds (`pending`) are left out.
	 *
	 * @param {'hover'|'entrance'} kind
	 * @return {{ id: string, label: string }[]} Menu entries with their short labels.
	 */
	const getMotionMenu = (kind) =>
		(catalog.menus[kind]?.items ?? [])
			.filter((item) => item.pending === undefined)
			.map(({ id, label }) => ({ id, label }));

	/**
	 * A Motion choice's name: its short menu label (planned entries
	 * included, so a recommendation can be named before its preset lands),
	 * else the preset's own label for a preset the menu leaves out.
	 *
	 * @param {'hover'|'entrance'} kind
	 * @param {string}             id   Preset id.
	 * @return {string} Label; empty for an unknown id.
	 */
	const getMotionChoiceLabel = (kind, id) => {
		const item = (catalog.menus[kind]?.items ?? []).find(
			(entry) => entry.id === id
		);
		if (item) {
			return item.label;
		}
		return (
			getAnimationPresets(kind).find((preset) => preset.id === id)
				?.label ??
			unregisteredPremiumName(kind, id)?.label ??
			''
		);
	};

	/**
	 * @param {'hover'|'entrance'} kind
	 * @param {string}             galleryType `general.type`.
	 * @return {boolean} The Motion menu for this kind is hidden for the gallery type.
	 */
	const isMotionMenuHiddenForType = (kind, galleryType) =>
		(catalog.menus[kind]?.hiddenForTypes ?? []).includes(galleryType);

	/**
	 * @param {string} presetId Entrance preset id, as a choice resolves.
	 * @return {boolean} The preset animates (None and `custom` have nothing to replay).
	 */
	const entranceAnimates = (presetId) =>
		Boolean(
			getAnimationPresets('entrance').find(
				(preset) => preset.id === presetId
			)?.composition?.entrance
		);

	/**
	 * The menu for `motion.{kind}`:
	 * - "<Name> (recommended)" (`auto`) first;
	 * - the curated menu's presets for the layout type, without the entry
	 *   it recommends; the stored choice is always listed (an explicit
	 *   choice of the recommended entry stays when the layout changes);
	 * - a stored preset the menu leaves out, so no stored value is lost;
	 * - Custom while it is the choice.
	 *
	 * @param {'hover'|'entrance'}  kind
	 * @param {MotionChoiceContext} context
	 * @return {MotionChoiceOption[]} Options in menu order.
	 */
	const getMotionChoiceOptions = (
		kind,
		{ value, recommended, galleryType, isLocked = () => false }
	) => {
		const presets = new Map(
			getAnimationPresets(kind).map((preset) => [preset.id, preset])
		);
		// A premium name Pro did not register has no row: listed locked, as the upsell.
		const unregistered = (id) => Boolean(unregisteredPremiumName(kind, id));
		const lockedPreset = (id) =>
			unregistered(id) || (presets.has(id) && isLocked(presets.get(id)));
		const menuIds = getMotionMenu(kind).map((item) => item.id);
		const listedIds = menuIds.filter(
			(id) =>
				id === value ||
				(id !== recommended &&
					(unregistered(id) ||
						supportsGalleryType(presets.get(id), galleryType)))
		);
		if (
			(presets.has(value) || unregistered(value)) &&
			!menuIds.includes(value)
		) {
			listedIds.push(value);
		}

		const recommendedLocked = lockedPreset(recommended);
		const options = [
			{
				value: MOTION_AUTO,
				label: sprintf(
					/* translators: %s: name of the animation recommended for the gallery type. */
					__('%s (recommended)', 'modula-best-grid-gallery'),
					getMotionChoiceLabel(kind, recommended)
				),
				description: __(
					'Picked for this layout, changes if you switch layouts',
					'modula-best-grid-gallery'
				),
				disabled: recommendedLocked,
				pro: recommendedLocked,
			},
			...listedIds.map((id) => {
				const locked = lockedPreset(id);
				return {
					value: id,
					label: getMotionChoiceLabel(kind, id),
					disabled: locked,
					pro: locked,
				};
			}),
		];
		if (value === MOTION_CUSTOM) {
			options.push({
				value: MOTION_CUSTOM,
				label: __('Custom', 'modula-best-grid-gallery'),
				disabled: true,
				pro: false,
			});
		}
		return options;
	};

	return {
		getAnimationPresets,
		getMotionMenu,
		getMotionChoiceLabel,
		isMotionMenuHiddenForType,
		entranceAnimates,
		getMotionChoiceOptions,
		getPresetsWithPremiumNames,
		playableMotionChoice,
	};
}
