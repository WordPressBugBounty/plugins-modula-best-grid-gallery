/**
 * Bound gallery editor chrome policy (the add paths, Replace, Hide copy).
 * Pure helpers — no DOM. Bind summary comes from
 * `modulaSettingsEditor.boundGallery`, which only the bound gallery's owner
 * sets: without it every gallery is an ordinary one.
 */

import { __, sprintf } from '@wordpress/i18n';

/**
 * @typedef {{
 *   bound?: boolean,
 *   targetType?: string,
 *   displayName?: string,
 *   missing?: boolean,
 *   openInMediaLibraryUrl?: string|null,
 *   residence?: 'local'|'storage',
 *   canAdd?: boolean,
 *   otherGalleries?: number,
 * }} BoundGallerySummary
 * `canAdd`: the user may add files to the bind target. `otherGalleries`: how
 * many other galleries follow it. `residence`: where its files live.
 */

/**
 * @param {unknown} summary
 * @return {summary is BoundGallerySummary}
 */
export function isBoundGallerySummary(summary) {
	return Boolean(
		summary &&
			typeof summary === 'object' &&
			/** @type {BoundGallerySummary} */ (summary).bound === true
	);
}

/**
 * @param {Record<string, unknown>|null|undefined} editor
 * @return {BoundGallerySummary|null}
 */
export function getBoundGallerySummaryFromEditor(editor) {
	const summary = editor?.boundGallery;
	return isBoundGallerySummary(summary) ? summary : null;
}

/**
 * @param {BoundGallerySummary|null|undefined} summary
 * @return {boolean}
 */
export function isBoundGalleryEditor(summary) {
	return isBoundGallerySummary(summary);
}

/**
 * @param {BoundGallerySummary|null|undefined} summary
 * @return {boolean}
 */
export function boundGalleryAllowsReplace(summary) {
	return !isBoundGallerySummary(summary);
}

/** Add menu rows that stay the gallery's own on a bound gallery. */
export const BOUND_GALLERY_CARET_ROW_IDS = [
	'content-block',
	'video',
	'playlist',
	'instagram',
	'content-galleries',
];

/** Add menu rows that add an image: on a bound gallery, to its bind target. */
export const BOUND_GALLERY_INGEST_ROW_IDS = [
	'upload',
	'library',
	'folder',
	'zip',
];

/**
 * A file dropped on the editor. The takeover canvas takes no file drop; the
 * one drop zone is the Add media dialog's Upload tab.
 */
export const BOUND_GALLERY_DROP_PATH_ID = 'drop';

/**
 * Whether an add path can be used, and why not.
 *
 * @typedef {Object} BoundGalleryAddAccess
 * @property {'enabled'|'disabled'} state  Whether the path can be used.
 * @property {string}               reason Shown when not enabled; '' otherwise.
 */

/**
 * The empty preview's hint, the label of its button and its link ('' for none).
 *
 * @typedef {{ hint: string, actionLabel: string, linkUrl: string, linkLabel: string }} BoundGalleryEmptyState
 */

/**
 * Everything the editor's add paths do on this gallery.
 *
 * @typedef {Object} BoundGalleryAddPolicy
 * @property {boolean}                                    bound            The gallery follows a bind target.
 * @property {BoundGalleryAddAccess}                      images           The image add paths, which share one answer.
 * @property {Record<string, BoundGalleryAddAccess>|null} paths            By Add menu row id, plus `drop`; null when not bound (every path is on).
 * @property {boolean}                                    addsToBindTarget An added image goes to the bind target.
 * @property {'library'|'content-block'}                  primaryAction    What the primary Add and the empty state's button do.
 * @property {BoundGalleryEmptyState}                     emptyState       What the empty preview says.
 */

/** @type {BoundGalleryAddAccess} */
const ENABLED = Object.freeze({ state: 'enabled', reason: '' });

/**
 * @return {BoundGalleryAddPolicy} An ordinary gallery: every path on, images join the gallery's own rows.
 */
function unboundAddPolicy() {
	return {
		bound: false,
		images: ENABLED,
		paths: null,
		addsToBindTarget: false,
		primaryAction: 'library',
		emptyState: {
			hint: '',
			actionLabel: __('Add images', 'modula-best-grid-gallery'),
			linkUrl: '',
			linkLabel: '',
		},
	};
}

/**
 * @param {BoundGallerySummary} summary
 * @return {string} The bind target's name; '' when the summary has none.
 */
function bindTargetName(summary) {
	return typeof summary.displayName === 'string'
		? summary.displayName.trim()
		: '';
}

/**
 * Whether images can be added to a bound gallery. The first row that applies
 * wins: the server decided whether the target exists and the user's right to
 * add to it.
 *
 * @param {BoundGallerySummary} summary
 * @return {BoundGalleryAddAccess} Enabled, or off with the reason.
 */
function resolveBoundImageAddAccess(summary) {
	if (summary.missing === true) {
		return {
			state: 'disabled',
			reason: __(
				'The folder this gallery follows no longer exists, so images cannot be added to it.',
				'modula-best-grid-gallery'
			),
		};
	}
	if (summary.canAdd !== true) {
		return {
			state: 'disabled',
			reason: sprintf(
				/* translators: %s: name of the media folder or remote prefix the gallery follows. */
				__(
					'You are not allowed to add files to “%s”.',
					'modula-best-grid-gallery'
				),
				bindTargetName(summary)
			),
		};
	}
	return ENABLED;
}

/**
 * The empty preview of a bound gallery: where its images come from, and a
 * button labelled for what the primary Add does.
 *
 * @param {BoundGallerySummary}   summary
 * @param {BoundGalleryAddAccess} images
 * @return {BoundGalleryEmptyState} The hint, the button's label and the link.
 */
function boundEmptyState(summary, images) {
	const name = bindTargetName(summary);
	if (images.state === 'enabled') {
		return {
			hint: sprintf(
				/* translators: %s: name of the media folder or remote prefix the gallery follows. */
				__(
					'This gallery shows the files of “%s”. Images you add here are added to it.',
					'modula-best-grid-gallery'
				),
				name
			),
			actionLabel: __('Add images', 'modula-best-grid-gallery'),
			linkUrl: '',
			linkLabel: '',
		};
	}
	const linkUrl =
		typeof summary.openInMediaLibraryUrl === 'string'
			? summary.openInMediaLibraryUrl
			: '';
	return {
		hint:
			summary.missing === true || name === ''
				? images.reason
				: sprintf(
						/* translators: %s: name of the media folder or remote prefix the gallery follows. */
						__(
							'This gallery shows the files of “%s”. Files added to it in the Media Library appear here.',
							'modula-best-grid-gallery'
						),
						name
					),
		actionLabel: __('Add content block', 'modula-best-grid-gallery'),
		linkUrl,
		linkLabel: linkUrl
			? __('Open in Media Library', 'modula-best-grid-gallery')
			: '',
	};
}

/**
 * The one table of the editor's add paths on a bound gallery: the Add menu's
 * rows, the primary Add, the empty state's button and a dropped file all read
 * it. Adding an image to a bound gallery adds it to its bind target, so the
 * image paths are on when the user may add there, and say why when not; the
 * gallery's own rows (content block, video, playlist, Instagram, Content
 * Galleries) are always on.
 *
 * @param {BoundGallerySummary|null|undefined} summary
 * @return {BoundGalleryAddPolicy} The policy of this gallery.
 */
export function resolveBoundGalleryAddPolicy(summary) {
	if (!isBoundGallerySummary(summary)) {
		return unboundAddPolicy();
	}
	const images = resolveBoundImageAddAccess(summary);
	const addsImages = images.state === 'enabled';
	/** @type {Record<string, BoundGalleryAddAccess>} */
	const paths = {};
	BOUND_GALLERY_CARET_ROW_IDS.forEach((id) => {
		paths[id] = ENABLED;
	});
	[...BOUND_GALLERY_INGEST_ROW_IDS, BOUND_GALLERY_DROP_PATH_ID].forEach(
		(id) => {
			paths[id] = images;
		}
	);

	return {
		bound: true,
		images,
		paths,
		addsToBindTarget: addsImages,
		primaryAction: addsImages ? 'library' : 'content-block',
		emptyState: boundEmptyState(summary, images),
	};
}

/**
 * One add path's answer from the policy.
 *
 * @param {BoundGalleryAddPolicy} policy
 * @param {string}                pathId An Add menu row id, or `drop`.
 * @return {BoundGalleryAddAccess|null} Null when a bound gallery does not offer the path.
 */
export function getBoundGalleryAddPathAccess(policy, pathId) {
	if (!policy.bound) {
		return ENABLED;
	}
	return Object.prototype.hasOwnProperty.call(policy.paths, pathId)
		? policy.paths[pathId]
		: null;
}

/**
 * The Add menu's rows for the policy: an ordinary gallery's rows unchanged; a
 * bound gallery's with each row's `boundAccess`, and without rows the table
 * does not know.
 *
 * @template {{ id?: string }} T
 * @param {T[]}                   rows
 * @param {BoundGalleryAddPolicy} policy
 * @return {Array<T & { boundAccess?: BoundGalleryAddAccess }>} The rows the Add menu draws.
 */
export function applyBoundGalleryAddPolicyToRows(rows, policy) {
	if (!policy.bound || !Array.isArray(rows)) {
		return rows;
	}
	return rows.flatMap((row) => {
		const access = getBoundGalleryAddPathAccess(
			policy,
			typeof row?.id === 'string' ? row.id : ''
		);
		return access ? [{ ...row, boundAccess: access }] : [];
	});
}

/**
 * Source image remove copy on a bound gallery.
 *
 * @param {BoundGallerySummary|null|undefined} summary
 * @param {{ isSourceImage?: boolean }}        [opts]
 * @return {{
 *   actionLabel: string,
 *   confirmLabel: string,
 *   confirmBody: string,
 *   isHide: boolean,
 * }}
 */
export function getBoundGalleryRemoveCopy(summary, opts = {}) {
	const isSource = opts.isSourceImage !== false;
	if (isBoundGallerySummary(summary) && isSource) {
		return {
			isHide: true,
			actionLabel: __(
				'Hide from this gallery',
				'modula-best-grid-gallery'
			),
			confirmLabel: __('Hide', 'modula-best-grid-gallery'),
			confirmBody: __(
				'Hide this image from this gallery?',
				'modula-best-grid-gallery'
			),
		};
	}
	return {
		isHide: false,
		actionLabel: __('Remove', 'modula-best-grid-gallery'),
		confirmLabel: __('Confirm remove?', 'modula-best-grid-gallery'),
		confirmBody: __(
			'Remove this image from the gallery?',
			'modula-best-grid-gallery'
		),
	};
}
