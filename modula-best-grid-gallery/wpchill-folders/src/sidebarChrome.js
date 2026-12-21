/**
 * Pure helpers for Media Library sidebar width, collapse, startup view, and persistence.
 */

import { parseLibraryView } from './mediaLibraryView';

export const SIDEBAR_WIDTH_MIN = 180;
export const SIDEBAR_WIDTH_MAX = 480;
export const SIDEBAR_WIDTH_DEFAULT = 240;
export const SIDEBAR_COLLAPSED_WIDTH = 36;

/** WordPress admin stacked-layout breakpoint (`max-width: 782px`). */
export const MEDIA_LAYOUT_STACKED_MAX_WIDTH = 782;

const REMAINING_HEIGHT_PROPERTY = '--wpchill-folders-remaining-height';

const STORAGE_PREFIX = 'wpchill-folders-sidebar-chrome';

/**
 * @param {unknown} raw Candidate width.
 * @return {number} Width inside the documented range.
 */
export function clampSidebarWidth(raw) {
	const value = Number(raw);
	if (!Number.isFinite(value)) {
		return SIDEBAR_WIDTH_DEFAULT;
	}
	return Math.min(
		SIDEBAR_WIDTH_MAX,
		Math.max(SIDEBAR_WIDTH_MIN, Math.round(value))
	);
}

/**
 * @param {{ startWidth: number, startX: number, clientX: number }} args Pointer resize.
 * @return {number} Clamped width.
 */
export function nextWidthFromPointer({ startWidth, startX, clientX } = {}) {
	return clampSidebarWidth(
		Number(startWidth) + (Number(clientX) - Number(startX))
	);
}

/**
 * @param {unknown} userId WordPress user id.
 * @return {string} localStorage key for that user.
 */
export function sidebarChromeStorageKey(userId) {
	const id = Number(userId);
	const suffix = Number.isInteger(id) && id > 0 ? String(id) : '0';
	return `${STORAGE_PREFIX}:${suffix}`;
}

/**
 * @param {unknown} raw Stored chrome payload.
 * @return {{ width: number, modalWidth: number, collapsed: boolean, folderView: 'all'|'uncategorized'|'favorites'|number }}
 */
export function parseSidebarChrome(raw) {
	if (!raw || typeof raw !== 'object') {
		return {
			width: SIDEBAR_WIDTH_DEFAULT,
			modalWidth: SIDEBAR_WIDTH_DEFAULT,
			collapsed: false,
			folderView: parseLibraryView(null),
		};
	}
	return {
		width: clampSidebarWidth(raw.width),
		modalWidth: clampSidebarWidth(
			Object.prototype.hasOwnProperty.call(raw, 'modalWidth')
				? raw.modalWidth
				: SIDEBAR_WIDTH_DEFAULT
		),
		collapsed: raw.collapsed === true,
		folderView: parseLibraryView(
			Object.prototype.hasOwnProperty.call(raw, 'folderView')
				? raw.folderView
				: null
		),
	};
}

/**
 * @param {{ getItem?: Function }|null|undefined} storage Web storage.
 * @param {unknown}                               userId  WordPress user id.
 * @return {{ width: number, modalWidth: number, collapsed: boolean, folderView: 'all'|'uncategorized'|'favorites'|number }}
 */
export function readSidebarChrome(storage, userId) {
	if (!storage || typeof storage.getItem !== 'function') {
		return parseSidebarChrome(null);
	}
	const raw = storage.getItem(sidebarChromeStorageKey(userId));
	if (!raw) {
		return parseSidebarChrome(null);
	}
	try {
		return parseSidebarChrome(JSON.parse(raw));
	} catch (err) {
		return parseSidebarChrome(null);
	}
}

/**
 * @param {{ setItem?: Function }|null|undefined}                                                storage Web storage.
 * @param {unknown}                                                                              userId  WordPress user id.
 * @param {{ width?: unknown, modalWidth?: unknown, collapsed?: unknown, folderView?: unknown }} chrome  Chrome to persist.
 * @return {{ width: number, modalWidth: number, collapsed: boolean, folderView: 'all'|'uncategorized'|'favorites'|number }} Parsed chrome that was written.
 */
export function writeSidebarChrome(storage, userId, chrome) {
	const current = readSidebarChrome(storage, userId);
	const patch = chrome && typeof chrome === 'object' ? chrome : {};
	const next = parseSidebarChrome({
		width: Object.prototype.hasOwnProperty.call(patch, 'width')
			? patch.width
			: current.width,
		modalWidth: Object.prototype.hasOwnProperty.call(patch, 'modalWidth')
			? patch.modalWidth
			: current.modalWidth,
		collapsed: Object.prototype.hasOwnProperty.call(patch, 'collapsed')
			? patch.collapsed
			: current.collapsed,
		folderView: Object.prototype.hasOwnProperty.call(patch, 'folderView')
			? patch.folderView
			: current.folderView,
	});
	if (storage && typeof storage.setItem === 'function') {
		storage.setItem(sidebarChromeStorageKey(userId), JSON.stringify(next));
	}
	return next;
}

/**
 * @param {string}  scopeId Folder scope id.
 * @param {unknown} userId  WordPress user id.
 * @return {string} localStorage key of that scope's Expand all / Collapse all choice for that user.
 */
function scopeTreeStorageKey(scopeId, userId) {
	return `${sidebarChromeStorageKey(userId)}:scope:${scopeId}`;
}

/**
 * @param {{ getItem?: Function }|null|undefined} storage Web storage.
 * @param {string}                                scopeId Folder scope id.
 * @param {unknown}                               userId  WordPress user id.
 * @return {boolean} Whether the scope's tree opens every folder (the default) rather than none.
 */
export function readScopeTreeExpanded(storage, scopeId, userId) {
	if (!storage || typeof storage.getItem !== 'function') {
		return true;
	}
	return (
		storage.getItem(scopeTreeStorageKey(scopeId, userId)) !== 'collapsed'
	);
}

/**
 * @param {{ setItem?: Function }|null|undefined} storage  Web storage.
 * @param {string}                                scopeId  Folder scope id.
 * @param {unknown}                               userId   WordPress user id.
 * @param {boolean}                               expanded Expand all (true) or Collapse all (false).
 */
export function writeScopeTreeExpanded(storage, scopeId, userId, expanded) {
	if (storage && typeof storage.setItem === 'function') {
		storage.setItem(
			scopeTreeStorageKey(scopeId, userId),
			expanded ? 'expanded' : 'collapsed'
		);
	}
}

/**
 * Whether the Media Library sidebar is collapsed. On a narrow screen it
 * starts collapsed so the grid keeps the width, whatever was stored for
 * wide screens; expanding it there lasts for the visit and is not stored.
 *
 * @param {{ storedCollapsed: boolean, narrow: boolean, expandedWhileNarrow?: boolean }} args
 * @return {boolean} Whether the sidebar shows collapsed.
 */
export function isSidebarCollapsed({
	storedCollapsed,
	narrow,
	expandedWhileNarrow = false,
}) {
	if (narrow) {
		return !expandedWhileNarrow;
	}
	return Boolean(storedCollapsed);
}

/**
 * @param {{ collapsed: boolean, libraryMode: string }} args Host state.
 * @return {string} Class names for the sidebar host.
 */
export function sidebarHostClassNames({ collapsed, libraryMode } = {}) {
	const classes = ['wpchill-folders-sidebar'];
	if (libraryMode === 'modal') {
		classes.push('wpchill-folders-sidebar--modal');
		return classes.join(' ');
	}
	if (collapsed) {
		classes.push('is-collapsed');
	}
	return classes.join(' ');
}

/**
 * @param {{ collapsed: boolean, width: unknown, modalWidth?: unknown, libraryMode: string }} args Host state.
 * @return {{ flexBasis?: string, width?: string }} Inline style for the host.
 */
export function sidebarHostStyle({
	collapsed,
	width,
	modalWidth,
	libraryMode,
} = {}) {
	if (libraryMode === 'modal') {
		const clamped = clampSidebarWidth(modalWidth);
		return {
			flexBasis: `${clamped}px`,
			width: `${clamped}px`,
		};
	}
	if (collapsed) {
		return {
			flexBasis: `${SIDEBAR_COLLAPSED_WIDTH}px`,
			width: `${SIDEBAR_COLLAPSED_WIDTH}px`,
		};
	}
	const clamped = clampSidebarWidth(width);
	return {
		flexBasis: `${clamped}px`,
		width: `${clamped}px`,
	};
}

/** CSS custom property for media-modal folder rail width + core offsets. */
export const MODAL_SIDEBAR_WIDTH_PROPERTY =
	'--wpchill-folders-modal-sidebar-width';

/**
 * Push the modal folder-rail width onto `.attachments-browser` so absolutely
 * positioned core children (toolbar, attachments) clear the rail.
 *
 * @param {HTMLElement|null|undefined} browserEl Attachments-browser element.
 * @param {unknown}                    width     Desired modal rail width.
 * @return {number} Clamped width that was applied (0 when browserEl missing).
 */
export function syncModalBrowserSidebarWidth(browserEl, width) {
	if (!browserEl || typeof browserEl.style?.setProperty !== 'function') {
		return 0;
	}
	const clamped = clampSidebarWidth(width);
	browserEl.style.setProperty(MODAL_SIDEBAR_WIDTH_PROPERTY, `${clamped}px`);
	return clamped;
}

/**
 * Remaining px from the media layout’s top edge to the WP footer top.
 *
 * @param {{ layoutTop?: unknown, footerTop?: unknown }} [args] Bounding-box tops.
 * @return {number} Non-negative integer pixels.
 */
export function remainingAdminContentHeight({ layoutTop, footerTop } = {}) {
	const top = Number(layoutTop);
	const bottom = Number(footerTop);
	if (!Number.isFinite(top) || !Number.isFinite(bottom)) {
		return 0;
	}
	return Math.max(0, Math.round(bottom - top));
}

/**
 * Inline custom property so desktop upload.php can fill remaining admin height.
 * Stacked/narrow layout returns empty so CSS keeps the capped height.
 *
 * @param {{ remainingHeight?: unknown, stacked?: boolean }} [args] Measured height.
 * @return {{ '--wpchill-folders-remaining-height'?: string }} Style patch.
 */
export function mediaLayoutRemainingHeightStyle({
	remainingHeight,
	stacked,
} = {}) {
	if (stacked) {
		return {};
	}
	const value = Number(remainingHeight);
	if (!Number.isFinite(value) || value <= 0) {
		return {};
	}
	return {
		[REMAINING_HEIGHT_PROPERTY]: `${Math.round(value)}px`,
	};
}

/**
 * Apply remaining-height fill to the upload.php layout host.
 *
 * @param {HTMLElement|null|undefined} layout  Media layout element.
 * @param {HTMLElement|null|undefined} footer  `#wpfooter` element.
 * @param {boolean}                    stacked Whether the stacked/narrow layout is active.
 * @return {void}
 */
export function syncMediaLayoutRemainingHeight(layout, footer, stacked) {
	if (!layout || typeof layout.style?.setProperty !== 'function') {
		return;
	}
	const remaining = remainingAdminContentHeight({
		layoutTop:
			typeof layout.getBoundingClientRect === 'function'
				? layout.getBoundingClientRect().top
				: 0,
		footerTop:
			footer && typeof footer.getBoundingClientRect === 'function'
				? footer.getBoundingClientRect().top
				: 0,
	});
	const style = mediaLayoutRemainingHeightStyle({
		remainingHeight: remaining,
		stacked,
	});
	const value = style[REMAINING_HEIGHT_PROPERTY];
	if (value) {
		layout.style.setProperty(REMAINING_HEIGHT_PROPERTY, value);
		return;
	}
	if (typeof layout.style.removeProperty === 'function') {
		layout.style.removeProperty(REMAINING_HEIGHT_PROPERTY);
	}
}

/**
 * @param {boolean} collapsed Whether the rail is collapsed.
 * @return {string} Layout wrapper class name.
 */
export function mediaLayoutClassName(collapsed) {
	const classes = ['wpchill-folders-media-layout'];
	if (collapsed) {
		classes.push('is-sidebar-collapsed');
	}
	return classes.join(' ');
}

/**
 * @param {{ collapsed: boolean, libraryMode: string }} args Chrome state.
 * @return {boolean} Whether the expand control should mount.
 */
export function shouldRenderExpandControl({ collapsed, libraryMode } = {}) {
	if (libraryMode === 'modal') {
		return false;
	}
	return Boolean(collapsed);
}
