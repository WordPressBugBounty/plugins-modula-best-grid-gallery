import { __ } from '@wordpress/i18n';
import { isListingApplyPresetEligible } from './listingApplyPreset';
import { isFileableGalleryRow } from './listingGalleryFiling';

/** @typedef {'edit'|'quick-edit'|'try-new-editor'|'convert-new-editor'|'restore-classic-editor'|'view'|'copy-shortcode'|'duplicate'|'move-to-folder'|'bulk-editor'|'apply-preset'|'save-as-preset'|'trash'|'restore'|'delete-permanently'} ListingRowActionId */

/**
 * @typedef {Object} ListingRowActionOptions What the page offers, beyond the row itself.
 * @property {boolean}  [canUseStandalone]       View on site without the PRO pill.
 * @property {boolean}  [canUseApplyPreset]      Pro Defaults is active.
 * @property {boolean}  [albumTakeoverAvailable] Albums open in the new editor.
 * @property {boolean}  [canMoveToFolder]        Galleries can be filed (the folders sidebar shows, the user manages folders).
 * @property {string[]} [hiddenShortcuts]        The row's hover shortcuts its line has no room for (listingHoverActions.js).
 */

/**
 * Whether the row's line hides this shortcut. Quick Edit, Bulk Editor and
 * Save as preset are shortcuts only: the menu offers them just while the
 * line has no room for them, and the hover actions already decided the row
 * has them.
 *
 * @param {ListingRowActionOptions} options
 * @param {ListingRowActionId}      id
 * @return {boolean} Whether the shortcut is hidden from the row's line.
 */
function isHiddenShortcut(options, id) {
	return (
		Array.isArray(options.hiddenShortcuts) &&
		options.hiddenShortcuts.includes(id)
	);
}

/**
 * @typedef {Object} ListingRowActionDef
 * @property {ListingRowActionId}                                           id                The action's one name.
 * @property {(item: Object) => string}                                     getLabel          The menu item's label.
 * @property {(item: Object) => string}                                     [getDescription]  A muted line under the label.
 * @property {(item: Object, options?: ListingRowActionOptions) => boolean} isEligible        Whether the row's menu offers it.
 * @property {boolean}                                                      [isDestructive]   Drawn in the danger colour.
 * @property {boolean}                                                      [showProBadge]    Shows the PRO pill.
 * @property {boolean}                                                      [opensFolderMenu] Choosing it turns the menu into the folder menu.
 */

/** @type {Record<ListingRowActionId, ListingRowActionDef>} */
export const LISTING_ROW_ACTION_DEFS = {
	edit: {
		id: 'edit',
		getLabel: (item) =>
			item.type === 'album'
				? __('Edit album', 'modula-best-grid-gallery')
				: __('Edit gallery', 'modula-best-grid-gallery'),
		getDescription: (item) =>
			item.type === 'album'
				? __(
						'Galleries, layout, everything',
						'modula-best-grid-gallery'
					)
				: __('Photos, layout, everything', 'modula-best-grid-gallery'),
		isEligible: (item) => Boolean(item.editUrl) && item.status !== 'trash',
	},
	'quick-edit': {
		id: 'quick-edit',
		getLabel: () => __('Quick Edit', 'modula-best-grid-gallery'),
		isEligible: (item, options = {}) =>
			isHiddenShortcut(options, 'quick-edit'),
	},
	'try-new-editor': {
		id: 'try-new-editor',
		getLabel: () => __('Try the new editor', 'modula-best-grid-gallery'),
		getDescription: (item) =>
			item.type === 'album'
				? __(
						'Beta copy — original album unchanged',
						'modula-best-grid-gallery'
					)
				: __(
						'Beta copy — original gallery unchanged',
						'modula-best-grid-gallery'
					),
		isEligible: (item, options = {}) => {
			if (
				item.type === 'album' &&
				options.albumTakeoverAvailable !== true
			) {
				return false;
			}
			return (
				(item.type === 'gallery' || item.type === 'album') &&
				!item.isBeta &&
				Boolean(item.editUrl) &&
				item.status !== 'trash'
			);
		},
	},
	'convert-new-editor': {
		id: 'convert-new-editor',
		getLabel: () => __('Convert to new editor', 'modula-best-grid-gallery'),
		getDescription: (item) =>
			item.type === 'album'
				? __('Same album and shortcode', 'modula-best-grid-gallery')
				: __('Same gallery and shortcode', 'modula-best-grid-gallery'),
		isEligible: (item, options = {}) => {
			if (
				item.type === 'album' &&
				options.albumTakeoverAvailable !== true
			) {
				return false;
			}
			return (
				(item.type === 'gallery' || item.type === 'album') &&
				!item.isBeta &&
				Boolean(item.editUrl) &&
				item.status !== 'trash'
			);
		},
	},
	'restore-classic-editor': {
		id: 'restore-classic-editor',
		getLabel: () =>
			__('Restore classic editor', 'modula-best-grid-gallery'),
		getDescription: () =>
			__(
				'Restore classic settings from the Convert backup',
				'modula-best-grid-gallery'
			),
		isEligible: (item) =>
			item.type === 'gallery' &&
			item.isBeta === true &&
			item.hasClassicSettingsBackup === true &&
			item.status !== 'trash' &&
			Boolean(item.editUrl),
	},
	view: {
		id: 'view',
		getLabel: () => __('View on site', 'modula-best-grid-gallery'),
		isEligible: (item) =>
			Boolean(item.viewUrl) && item.status === 'publish',
	},
	'copy-shortcode': {
		id: 'copy-shortcode',
		getLabel: () => __('Copy shortcode', 'modula-best-grid-gallery'),
		isEligible: (item) => Boolean(item.shortcode),
	},
	duplicate: {
		id: 'duplicate',
		getLabel: (item) =>
			item.type === 'album'
				? __('Duplicate album', 'modula-best-grid-gallery')
				: __('Duplicate gallery', 'modula-best-grid-gallery'),
		isEligible: (item) =>
			(item.type === 'gallery' || item.type === 'album') &&
			Boolean(item.editUrl) &&
			item.status !== 'trash',
	},
	'move-to-folder': {
		id: 'move-to-folder',
		getLabel: () => __('Move to folder', 'modula-best-grid-gallery'),
		isEligible: (item, options = {}) =>
			options.canMoveToFolder === true && isFileableGalleryRow(item),
		opensFolderMenu: true,
	},
	'bulk-editor': {
		id: 'bulk-editor',
		getLabel: () => __('Bulk Editor', 'modula-best-grid-gallery'),
		isEligible: (item, options = {}) =>
			isHiddenShortcut(options, 'bulk-editor'),
	},
	'apply-preset': {
		id: 'apply-preset',
		getLabel: () => __('Apply preset', 'modula-best-grid-gallery'),
		getDescription: (item) =>
			item.type === 'album'
				? __(
						'Overwrite album settings from a saved preset',
						'modula-best-grid-gallery'
					)
				: __(
						'Overwrite gallery settings from a saved preset',
						'modula-best-grid-gallery'
					),
		isEligible: (item, options = {}) =>
			isListingApplyPresetEligible(item, options),
	},
	'save-as-preset': {
		id: 'save-as-preset',
		getLabel: () => __('Save as preset', 'modula-best-grid-gallery'),
		isEligible: (item, options = {}) =>
			isHiddenShortcut(options, 'save-as-preset'),
		// Lite's upsell, as on the row's line.
		showProBadge: true,
	},
	trash: {
		id: 'trash',
		getLabel: () => __('Move to trash', 'modula-best-grid-gallery'),
		isEligible: (item) =>
			item.status !== 'trash' && item.canDelete === true,
		isDestructive: true,
	},
	restore: {
		id: 'restore',
		getLabel: () => __('Restore', 'modula-best-grid-gallery'),
		isEligible: (item) => item.status === 'trash' && item.canEdit === true,
	},
	'delete-permanently': {
		id: 'delete-permanently',
		getLabel: () => __('Delete permanently', 'modula-best-grid-gallery'),
		isEligible: (item) =>
			item.status === 'trash' && item.canDelete === true,
		isDestructive: true,
	},
};

/** @type {ListingRowActionId[][]} */
const LIVE_ROW_MENU_GROUPS = [
	[
		'edit',
		'quick-edit',
		'try-new-editor',
		'convert-new-editor',
		'restore-classic-editor',
		'view',
	],
	['copy-shortcode', 'duplicate', 'move-to-folder'],
	['bulk-editor', 'apply-preset', 'save-as-preset'],
	['trash'],
];

/** @type {ListingRowActionId[][]} */
const TRASH_ROW_MENU_GROUPS = [['restore', 'delete-permanently']];

/**
 * @param {ListingRowActionId[][]}  groups
 * @param {Object}                  item
 * @param {ListingRowActionOptions} [options]
 * @return {ListingRowActionDef[][]}
 */
function filterMenuGroups(groups, item, options = {}) {
	return groups
		.map((group) =>
			group
				.map((id) => LISTING_ROW_ACTION_DEFS[id])
				.filter((action) => action.isEligible(item, options))
		)
		.filter((group) => group.length > 0);
}

/**
 * @param {ListingRowActionDef}            action
 * @param {{ canUseStandalone?: boolean }} [options]
 * @return {ListingRowActionDef}
 */
function decorateListingRowAction(action, options) {
	if (action.id !== 'view') {
		return action;
	}
	return {
		...action,
		showProBadge: options?.canUseStandalone !== true,
	};
}

/**
 * Menu groups for a listing row (dividers between groups).
 *
 * @param {Object}                  item
 * @param {ListingRowActionOptions} [options]
 * @return {ListingRowActionDef[][]}
 */
export function getListingRowMenuGroups(item, options = {}) {
	const groups =
		item?.status === 'trash'
			? filterMenuGroups(TRASH_ROW_MENU_GROUPS, item, options)
			: filterMenuGroups(LIVE_ROW_MENU_GROUPS, item, options);
	return groups.map((group) =>
		group.map((action) => decorateListingRowAction(action, options))
	);
}

/**
 * @param {ListingRowActionId}              actionId
 * @param {Object}                          item
 * @param {{ canUseApplyPreset?: boolean }} [options]
 * @return {boolean}
 */
export function isListingRowActionEligible(actionId, item, options = {}) {
	const def = LISTING_ROW_ACTION_DEFS[actionId];
	return def ? def.isEligible(item, options) : false;
}

/**
 * @param {ListingRowActionId} actionId
 * @param {Object}             item
 * @return {string}
 */
export function getListingRowActionLabel(actionId, item) {
	const def = LISTING_ROW_ACTION_DEFS[actionId];
	return def ? def.getLabel(item) : actionId;
}
