/**
 * Push the selected media folder view into the Media Library grid, list, or modal.
 */

import { parseHostView } from './hostSlots';
import { FOLDER_VIEW_ALL, nextMediaLibraryUrl } from './mediaLibraryView';
import { modalLibraryProps } from './mediaModalFolders';
import {
	nextUploaderSettings,
	rememberWpUploadUrl,
} from './uploadFolderAssign';

/*
 * WordPress sorts the grid in the browser by the library's `orderby` prop
 * (wp.media.model.Attachments.comparator), whatever order the server sent.
 * Only `post__in` turns that sort off, so a host row needs it to show its
 * objects in the host's order. `date` is the grid's own order
 * (wp.media.model.Query.defaultProps).
 */
const HOST_ORDER = 'post__in';
const WORDPRESS_ORDER = 'date';

/** @type {WeakSet<Object>} Library props already holding a host row's order. */
const ordersHeld = new WeakSet();

let wpUploadUrl = '';

/**
 * What the sidebar passes with a view: the bound `uploadTarget` entries
 * (`uploadFolderAssign`'s `UploadTarget`) and whether a `viewOwner` entry
 * owns the view.
 *
 * @typedef {Object} FolderSelectionOptions
 * @property {Array}    [targets]       Bound `uploadTarget` entries.
 * @property {Function} [ownsView]      `(view)`: a `viewOwner` entry owns it; the list cannot show it.
 * @property {string}   [wpUploadUrl]   WordPress's upload URL, when known.
 * @property {boolean}  [keepShownView] The grid is left as it is when it already shows the view: the startup view, applied again each time what resolves it arrives, would otherwise empty and read the grid each time. A chosen row always reads it again.
 */

/**
 * @param {unknown}                settings   Uploader settings object.
 * @param {unknown}                folderView Selected view.
 * @param {FolderSelectionOptions} options
 * @return {void}
 */
function applyUploaderSettings(settings, folderView, options) {
	if (!settings || typeof settings !== 'object') {
		return;
	}
	const targets = options.targets || [];
	const remembered = rememberWpUploadUrl(settings.url, targets);
	if (remembered && !wpUploadUrl) {
		wpUploadUrl = remembered;
	}
	const next = nextUploaderSettings(settings, folderView, {
		targets,
		wpUploadUrl: options.wpUploadUrl || wpUploadUrl,
	});
	settings.multipart_params = next.multipart_params;
	if (next.url) {
		settings.url = next.url;
	}
	settings.headers = next.headers;
}

/**
 * Keep plupload pointed at core WP upload or an `uploadTarget` entry's.
 *
 * @param {unknown}                folderView Resolved folder view.
 * @param {Object}                 [frame]    Optional wp.media frame.
 * @param {FolderSelectionOptions} [options]
 * @return {void}
 */
export function syncUploaderFolder(folderView, frame, options = {}) {
	const defaults = window.wp?.Uploader?.defaults;
	if (defaults && typeof defaults === 'object') {
		applyUploaderSettings(defaults, folderView, options);
	}

	const instances = [
		frame?.uploader?.uploader?.uploader,
		window.wp?.media?.frame?.uploader?.uploader?.uploader,
	];
	instances.forEach((uploader) => {
		if (uploader?.settings) {
			applyUploaderSettings(uploader.settings, folderView, options);
		}
	});
}

/**
 * @param {Object}  props      Library query props.
 * @param {unknown} folderView Resolved folder view.
 * @return {Object} The props that show the view, in its order.
 */
function viewProps(props, folderView) {
	const next = { wpchill_folder: String(folderView) };
	if (parseHostView(next.wpchill_folder) !== null) {
		next.orderby = HOST_ORDER;
	} else if (props.get?.('orderby') === HOST_ORDER) {
		next.orderby = WORDPRESS_ORDER;
	}
	return next;
}

/**
 * Keep a host row's order when WordPress sorts the library again: its type
 * and date filters set `orderby: 'date'` on every change.
 *
 * @param {Object} props Library query props.
 * @return {void}
 */
function holdHostOrder(props) {
	if (ordersHeld.has(props) || typeof props.on !== 'function') {
		return;
	}
	ordersHeld.add(props);
	props.on('change:orderby', () => {
		const sortsHostRow =
			parseHostView(props.get('wpchill_folder')) !== null &&
			props.get('orderby') !== HOST_ORDER;
		if (sortsHostRow) {
			props.set({ orderby: HOST_ORDER });
		}
	});
}

/**
 * Retarget the grid and bust WP's Query cache so attachment URLs are fetched again.
 *
 * After folder offload the local files are gone; cached Backbone models still hold
 * those URLs until query-attachments runs with cache:false (_requery(true)).
 *
 * @param {Object|undefined} library    wp.media attachments collection.
 * @param {unknown}          folderView Resolved folder view.
 * @return {boolean} Whether the library props were reachable.
 */
function retargetLibraryFolder(library, folderView) {
	if (!library?.props) {
		return false;
	}
	if (typeof library.props.unset === 'function') {
		library.props.unset('wpchill_folder', { silent: true });
	}
	if (typeof library.props.set === 'function') {
		holdHostOrder(library.props);
		library.props.set(viewProps(library.props, folderView));
	}
	if (typeof library._requery === 'function') {
		library._requery(true);
	}
	return true;
}

/**
 * Whether the library already asks for the view, in the view's order. A
 * library that names no folder shows All files (WordPress's own grid).
 *
 * @param {Object|undefined} library    wp.media attachments collection.
 * @param {unknown}          folderView Resolved folder view.
 * @return {boolean} True when a retarget would change nothing it asks for.
 */
function libraryShowsView(library, folderView) {
	const props = library?.props;
	if (typeof props?.get !== 'function') {
		return false;
	}
	const wanted = viewProps(props, folderView);
	const shownFolder = String(props.get('wpchill_folder') ?? FOLDER_VIEW_ALL);
	const keepsOrder =
		wanted.orderby === undefined || wanted.orderby === props.get('orderby');
	return shownFolder === wanted.wpchill_folder && keepsOrder;
}

/**
 * @param {unknown}  folderView     Resolved folder view.
 * @param {number}   attempt        Retry count.
 * @param {Object}   [frame]        Optional wp.media frame.
 * @param {Function} [onRetargeted] Called once the library shows the view.
 * @param {boolean}  [keepShown]    Leave a library that already shows the view (`keepShownView`).
 * @return {void}
 */
function setGridLibraryFolder(
	folderView,
	attempt = 0,
	frame,
	onRetargeted,
	keepShown = false
) {
	const library =
		frame?.state?.()?.get?.('library') ||
		window.wp?.media?.frame?.state?.()?.get?.('library');
	const isShown = keepShown && libraryShowsView(library, folderView);
	if (isShown || retargetLibraryFolder(library, folderView)) {
		onRetargeted?.();
		return;
	}
	if (attempt < 20) {
		window.setTimeout(
			() =>
				setGridLibraryFolder(
					folderView,
					attempt + 1,
					frame,
					onRetargeted,
					keepShown
				),
			50
		);
	}
}

/**
 * Point WordPress's grid/list switch at the view on show, so switching costs
 * one page load and lands on it. The grid prints `upload.php?mode=list` from
 * a template, without the view; with nothing in the address the list would
 * restore the remembered view and navigate a second time to name it. The
 * list table builds its own links from the request, so they already carry
 * the view. All drops the parameter: the link is WordPress's own again.
 *
 * @param {Document} doc        Page document.
 * @param {unknown}  folderView View on show.
 * @return {void}
 */
export function syncViewSwitchLinks(doc, folderView) {
	doc.querySelectorAll('.view-switch a[href]').forEach((link) => {
		// `link.href` is absolute even when the attribute is not.
		link.setAttribute('href', nextMediaLibraryUrl(link.href, folderView));
	});
}

/**
 * Force the current attachments query to reload after a membership change.
 *
 * @param {unknown} folderView Resolved folder view.
 * @param {Object}  [frame]    Optional wp.media frame.
 * @return {void}
 */
export function refreshFolderLibrary(folderView, frame) {
	const library =
		frame?.state?.()?.get?.('library') ||
		window.wp?.media?.frame?.state?.()?.get?.('library');
	retargetLibraryFolder(library, folderView);
}

/**
 * @param {'all'|'uncategorized'|number} folderView  Resolved view.
 * @param {'grid'|'list'|'modal'}        libraryMode Media Library mode.
 * @param {Object}                       [frame]     Optional wp.media frame.
 * @param {FolderSelectionOptions}       [options]
 * @return {void}
 */
export function applyFolderSelection(
	folderView,
	libraryMode,
	frame,
	options = {}
) {
	syncUploaderFolder(folderView, frame, options);

	if (libraryMode === 'modal') {
		const library =
			frame?.state?.()?.get?.('library') ||
			window.wp?.media?.frame?.state?.()?.get?.('library');
		if (library?.props?.set) {
			library.props.set(modalLibraryProps(folderView));
		} else {
			setGridLibraryFolder(folderView, 0, frame);
		}
		return;
	}

	const nextHref = nextMediaLibraryUrl(window.location.href, folderView);

	if (libraryMode === 'list') {
		if (nextHref !== window.location.href) {
			window.location.assign(nextHref);
		}
		return;
	}

	if (window.history?.replaceState) {
		window.history.replaceState({}, '', nextHref);
	}

	// The list cannot show a view a `viewOwner` entry owns (the sidebar
	// applies none there), so the switch keeps the last library view on show
	// and the list opens on it. The grid's frame renders its toolbar, switch
	// included, when it is built: once its library is reachable, so are the links.
	const listCanShowView =
		typeof options.ownsView !== 'function' || !options.ownsView(folderView);
	setGridLibraryFolder(
		folderView,
		0,
		frame,
		() => {
			if (listCanShowView) {
				syncViewSwitchLinks(document, folderView);
			}
		},
		options.keepShownView === true
	);
}
