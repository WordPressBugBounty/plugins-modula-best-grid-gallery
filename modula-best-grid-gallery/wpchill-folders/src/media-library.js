/**
 * Media Library sidebar + media modal folder tree bootstrap.
 */

import { createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { QueryClientProvider } from '@tanstack/react-query';
import MediaLibrarySidebar from './MediaLibrarySidebar';
import { queryClient } from './query/client';
import {
	mountMediaLibraryContext,
	mountMediaLibraryLayout,
} from './mountMediaLibraryLayout';
import { extendAttachmentTiles } from './mediaLibraryTiles';
import { createTileNotes } from './tileNotes';
import { createTileStars } from './tileStars';
import { starFavoriteRequest, unstarFavoriteRequest } from './favorites';
import { hostSectionDefinitions, thumbnailNotesRequest } from './hostSlots';
import { extendAttachmentCompat } from './MediaFolderField';
import {
	findAttachmentsBrowser,
	folderSidebarMounts,
	isMediaLibraryScreen,
	mountModalFolderSidebar,
} from './mediaModalFolders';
import { parseFolderView } from './mediaLibraryView';
import { isFoldersEnabled } from './foldersEntitlement';
import './media-library.scss';

const config = window.wpchillFoldersMediaLibrary || {};
// Off while another media-folder plugin draws its own sidebar: its layout stays as it is.
const sidebarMounts = folderSidebarMounts(config);

if (config.restNonce) {
	apiFetch.use(apiFetch.createNonceMiddleware(config.restNonce));
}

// Storage is a host's (paid-code-to-pro 29): its own script registers its entries in the client
// registry from this config; this bundle compiles none of it.

// Host slots: built once per page, the same for every sidebar.
const hostSections = hostSectionDefinitions(config.hostSections);
const hostNotes = {
	thumbnail: config.hostNotes?.thumbnail === true,
	header: config.hostNotes?.header === true,
};
const tileNotes =
	hostNotes.thumbnail && isMediaLibraryScreen(document.body.classList)
		? createTileNotes({
				fetchNotes: (ids) =>
					apiFetch(thumbnailNotesRequest(ids)).then((payload) =>
						Array.isArray(payload?.notes) ? payload.notes : []
					),
			})
		: null;
// Stars on the Media Library grid tiles (the same stars as the workspace).
const tileStars = isMediaLibraryScreen(document.body.classList)
	? createTileStars({
			saveStar: (objectId, starred) =>
				apiFetch(
					starred
						? starFavoriteRequest({ objectId })
						: unstarFavoriteRequest({ objectId })
				),
		})
	: null;

/**
 * @param {HTMLElement}      rootEl        Mount node.
 * @param {string}           libraryMode   grid|list|modal.
 * @param {Object}           [frame]       wp.media frame.
 * @param {HTMLElement|null} [contextRoot] Header mount above the grid (upload.php).
 * @return {void}
 */
function renderSidebar(rootEl, libraryMode, frame, contextRoot = null) {
	if (!rootEl || rootEl.dataset.wpchillFoldersMounted) {
		return;
	}
	rootEl.dataset.wpchillFoldersMounted = '1';
	const root = createRoot(rootEl);
	// Every sidebar on the page (the grid's, each media modal's) shares one query client.
	root.render(
		<QueryClientProvider client={queryClient}>
			<MediaLibrarySidebar
				initialFolder={parseFolderView(config.initialFolder)}
				libraryMode={libraryMode}
				mediaFrame={frame}
				userId={Number(config.userId) || 0}
				rowActions={config.rowActions}
				uploadUrl={config.uploadUrl}
				uploadNonce={config.uploadNonce}
				folders={isFoldersEnabled(config.folders)}
				foldersUpsellUrl={config.foldersUpsellUrl || ''}
				contextRoot={contextRoot}
				hostSections={hostSections}
				hostNotes={hostNotes}
				tileNotes={tileNotes}
				tileStars={tileStars}
			/>
		</QueryClientProvider>
	);
}

/**
 * @param {Object} frame   wp.media frame.
 * @param          attempt
 * @return {void}
 */
function mountFrameSidebar(frame, attempt = 0) {
	const el = frame?.$el?.get?.(0) || frame?.el;
	if (!el) {
		return;
	}
	const browser = findAttachmentsBrowser(el);
	const rootEl = mountModalFolderSidebar(browser, document);
	if (!rootEl) {
		if (attempt < 20) {
			window.setTimeout(() => mountFrameSidebar(frame, attempt + 1), 50);
		}
		return;
	}
	renderSidebar(rootEl, 'modal', frame);
}

/**
 * Patch Select/Post frames so every wp.media modal gets the folder tree.
 *
 * @return {void}
 */
function bindMediaModalFrames() {
	const frames = window.wp?.media?.view?.MediaFrame;
	if (!frames) {
		return;
	}

	['Select', 'Post'].forEach((name) => {
		const Original = frames[name];
		if (!Original || Original.prototype.wpchillFoldersBound) {
			return;
		}

		frames[name] = Original.extend({
			wpchillFoldersBound: true,
			bindHandlers() {
				Original.prototype.bindHandlers.apply(this, arguments);
				this.on('open', () => mountFrameSidebar(this));
				this.on('ready', () => mountFrameSidebar(this));
				this.on('content:render', () => mountFrameSidebar(this));
				this.on('content:activate', () => mountFrameSidebar(this));
			},
		});
	});
}

/**
 * @return {void}
 */
function boot() {
	if (!sidebarMounts) {
		return;
	}
	if (isMediaLibraryScreen(document.body.classList)) {
		const rootEl = mountMediaLibraryLayout();
		renderSidebar(
			rootEl,
			config.libraryMode === 'list' ? 'list' : 'grid',
			undefined,
			mountMediaLibraryContext()
		);
	}

	bindMediaModalFrames();
}

// Before media.js opens the grid on DOM ready, so every tile gets its name line.
if (isMediaLibraryScreen(document.body.classList)) {
	extendAttachmentTiles(window.wp?.media, tileNotes, tileStars);
}

if (sidebarMounts) {
	bindMediaModalFrames();
}
extendAttachmentCompat(window.wp?.media);

if (document.readyState === 'loading') {
	document.addEventListener('DOMContentLoaded', boot);
} else {
	boot();
}
