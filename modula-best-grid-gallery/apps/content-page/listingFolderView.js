/**
 * Gallery folders on the Content page: the chosen folder view, derived from
 * the persisted listing view (`foldersOpen`, `folderView`), and the one the
 * table is filtered by. The table is filtered only while the sidebar that
 * shows the choice is on screen and the choice applies on the list section
 * (`SECTION_FOLDER_VIEWS`). An album of the sidebar's Albums section is
 * chosen the same way, through the organizer's host row view.
 */
import { __ } from '@wordpress/i18n';
import {
	hostRowView,
	parseHostView,
} from '../../wpchill-folders/src/organizer';
import { CONTENT_SECTION_ALL } from './contentSections';
import { applyListingSection } from './listingToolbarView';

export const FOLDER_VIEW_ALL = 'all';
export const FOLDER_VIEW_UNFILED = 'uncategorized';

/**
 * The sidebar's Albums host section: Lite's `Albums_Section::ID`. An album is
 * chosen through the organizer's view of its row, whose format is the
 * library's (`hostRowView`, `parseHostView`); the row is the album id.
 */
export const ALBUMS_SECTION_ID = 'albums';
const ALBUM_ID_PATTERN = /^[1-9]\d*$/;

/**
 * The sidebar's Galleries host section (content-folders ticket 12): Lite's
 * `Galleries_Section::ID`. A gallery is chosen through its row's view, and
 * its photos show in place of the table; the row is the gallery id.
 */
export const GALLERIES_SECTION_ID = 'galleries';

/**
 * What the sidebar marks as current while its saved choice does not apply on
 * the section (a folder on Albums): no row's view is this.
 */
export const FOLDER_VIEW_NOT_APPLIED = 'not-applied';

/**
 * The sidebar's choices each list section's table is narrowed by (ticket 16).
 * Proofing is a filter of galleries, so it takes what Galleries takes. On
 * Albums only an album applies (its nested albums); a folder, Unfiled or a
 * gallery only holds or is galleries. All galleries is no filter anywhere.
 * The server keeps the same table (`Content_Page_Controller::SECTION_SIDEBAR_FILTERS`).
 */
const SECTION_FOLDER_VIEWS = {
	[CONTENT_SECTION_ALL]: () => true,
	galleries: () => true,
	proofing: () => true,
	albums: (view) => FOLDER_VIEW_ALL === view || null !== albumIdOfView(view),
};

/**
 * The sections whose All row is not the scope's own, by the label it takes
 * there (a getter: the strings are translated when read). On Albums
 * (ticket 18) All lists every album; on Proofing (folders-testing-945
 * ticket 20) it lists the proofing galleries, while the folder rows keep
 * counting every gallery in the folder (content-folders ticket 16). Each
 * section's row counts as its tab does (`sectionCounts[section]`).
 */
const SECTION_ALL_ROW_LABELS = {
	albums: () => __('All albums', 'modula-best-grid-gallery'),
	proofing: () => __('All proofing galleries', 'modula-best-grid-gallery'),
};

/**
 * What the sidebar's All row is on a section whose All lists less than the
 * scope's galleries (SECTION_ALL_ROW_LABELS): the row says what the table
 * lists there and counts it as the section's tab does.
 *
 * @param {string}                           section       The shown content section.
 * @param {Object<string, number>|undefined} sectionCounts The listing's tab counts (`SectionCounts`).
 * @return {{ label: string, count: number|null }|null} The organizer's `allRow`, or null for the scope's own row.
 */
export function getSidebarAllRow(section, sectionCounts) {
	if (!Object.hasOwn(SECTION_ALL_ROW_LABELS, section)) {
		return null;
	}
	const count = Number(sectionCounts?.[section]);
	return {
		label: SECTION_ALL_ROW_LABELS[section](),
		count: Number.isInteger(count) ? count : null,
	};
}

/**
 * @param {FolderView} folderView A normalized view.
 * @param {string}     section    A content section.
 * @return {boolean} Whether the view narrows that section's table; false for a section without the sidebar.
 */
function isViewAppliedOn(folderView, section) {
	return hasFolderViews(section) && SECTION_FOLDER_VIEWS[section](folderView);
}

/**
 * @param {string} section A content section.
 * @return {boolean} Whether the section has the sidebar (a list section).
 */
function hasFolderViews(section) {
	return Object.hasOwn(SECTION_FOLDER_VIEWS, section);
}

/**
 * The Content page's desktop width: below it the sidebar closes and the
 * handle goes. WordPress folds its admin menu at 960px.
 */
export const FOLDERS_DESKTOP_QUERY = '(min-width: 961px)';

/**
 * @typedef {'all'|'uncategorized'|number|string} FolderView All, Unfiled, a folder id, an album (its Albums row's view) or a gallery (its Galleries row's view).
 */

/**
 * @typedef {Object} ListingAlbum The `album` field of GET /listing.
 * @property {number}  id    The album the answer is for.
 * @property {boolean} found False: not an album the user may list; the rows are unfiltered.
 * @property {string}  name  The album's title.
 */

/**
 * @typedef {Object} FoldersAvailability
 * @property {boolean} available  The gallery folder scope is registered (boot data).
 * @property {boolean} wide       The window is at least the desktop width.
 * @property {boolean} viewLoaded The saved view has been read. Until then the handle stays hidden: a toggle made earlier would be overwritten by the saved view.
 */

/**
 * @typedef {Object} ListingFolder The `folder` field of GET /listing.
 * @property {'uncategorized'|number}         view      The folder view the answer is for.
 * @property {boolean}                        found     False: not a gallery folder; the rows are unfiltered.
 * @property {string}                         name      The folder's name, or "Unfiled".
 * @property {{ id: number, name: string }[]} ancestors Root first, without the folder.
 */

/**
 * @typedef {Object} GalleryFolderScope The library's scope definition, the organizer's `scope` prop.
 * @property {string}                               id            Scope id.
 * @property {string}                               heading       The sidebar's Folders group heading.
 * @property {string}                               allLabel      The All row's label.
 * @property {{ singular: string, plural: string }} countLabel    Count nouns.
 * @property {string}                               emptyText     An empty folder's text.
 * @property {string}                               noFoldersText The line under the Folders group while there are no gallery folders; the organizer prints it, this page holds no copy.
 * @property {string}                               unfiledLabel  The galleries in no folder ("Not in a folder"). The organizer prints it (row, Move to folder, move report, delete confirmation) and `/listing` names Unfiled with it; this page holds no copy.
 */

/**
 * @typedef {Object} GalleryFolders Boot data `modulaGalleryListing.galleryFolders`.
 * @property {GalleryFolderScope} scope          The gallery folder scope.
 * @property {boolean}            canManage      Whether the user may change gallery folders.
 * @property {number}             userId         Keys the organizer's remembered Expand all.
 * @property {string}             createQueryArg The create URL arg that files a new gallery (ticket 06).
 * @property {Object[]}           hostSections   Host sections registered for the scope (Albums), the organizer's `hostSections`.
 */

/**
 * @param {unknown} raw `galleryFolders` as printed.
 * @return {GalleryFolders|null} Null without the folders library.
 */
export function readGalleryFolders(raw) {
	const scope = raw && typeof raw === 'object' ? raw.scope : null;
	if (!scope || typeof scope.id !== 'string' || '' === scope.id) {
		return null;
	}
	return {
		scope,
		canManage: true === raw.canManage,
		userId: Number.isInteger(raw.userId) ? raw.userId : 0,
		createQueryArg:
			typeof raw.createQueryArg === 'string' ? raw.createQueryArg : '',
		hostSections: Array.isArray(raw.hostSections)
			? raw.hostSections.filter(
					(section) =>
						typeof section?.id === 'string' && '' !== section.id
				)
			: [],
	};
}

/**
 * @param {unknown} view      Any folder view.
 * @param {string}  sectionId A sidebar host section whose rows are posts.
 * @return {number|null} The post id of that section's row view, else null.
 */
function postIdOfView(view, sectionId) {
	const row = parseHostView(view);
	const isPostRow =
		sectionId === row?.sectionId && ALBUM_ID_PATTERN.test(row.rowId);
	return isPostRow ? Number(row.rowId) : null;
}

/**
 * @param {unknown} view Any folder view.
 * @return {number|null} The album id of an album view, else null.
 */
export function albumIdOfView(view) {
	return postIdOfView(view, ALBUMS_SECTION_ID);
}

/**
 * @param {unknown} view Any folder view.
 * @return {number|null} The gallery id of a gallery view, else null.
 */
export function galleryIdOfView(view) {
	return postIdOfView(view, GALLERIES_SECTION_ID);
}

/**
 * Which kind of place the table shows, for what an empty list says there.
 *
 * @param {unknown} view The shown folder view.
 * @return {'folder'|'unfiled'|'album'|null} Null for All galleries, a gallery, or a view that is not applied.
 */
export function getFolderPlace(view) {
	if (FOLDER_VIEW_UNFILED === view) {
		return 'unfiled';
	}
	if (null !== albumIdOfView(view)) {
		return 'album';
	}
	return Number.isInteger(view) && view > 0 ? 'folder' : null;
}

/**
 * @param {number} albumId Album id.
 * @return {string} The view of the album's row.
 */
function albumView(albumId) {
	return hostRowView(ALBUMS_SECTION_ID, String(albumId));
}

/**
 * @param {number} galleryId Gallery id.
 * @return {string} The view of the gallery's row.
 */
function galleryView(galleryId) {
	return hostRowView(GALLERIES_SECTION_ID, String(galleryId));
}

/**
 * @param {unknown} value Stored or chosen view.
 * @return {FolderView} All, Unfiled, a folder id, an album or a gallery.
 */
export function normalizeFolderView(value) {
	if (FOLDER_VIEW_UNFILED === value) {
		return FOLDER_VIEW_UNFILED;
	}
	const albumId = albumIdOfView(value);
	if (null !== albumId) {
		return albumView(albumId);
	}
	const galleryId = galleryIdOfView(value);
	if (null !== galleryId) {
		return galleryView(galleryId);
	}
	const id =
		typeof value === 'string' && /^\d+$/.test(value)
			? Number(value)
			: value;
	return Number.isInteger(id) && id > 0 ? id : FOLDER_VIEW_ALL;
}

/**
 * @param {import('./viewToListingQuery').ListingView} view
 * @param {FoldersAvailability}                        availability
 * @return {boolean} Whether the Folders handle is drawn.
 */
export function isFoldersHandleShown(view, { available, wide, viewLoaded }) {
	return available && wide && viewLoaded && hasFolderViews(view.section);
}

/**
 * The folder view the table is filtered by: the chosen one while the sidebar
 * is open and shown and the choice applies on the section, else All galleries.
 *
 * @param {import('./viewToListingQuery').ListingView} view
 * @param {FoldersAvailability}                        availability
 * @return {FolderView} The shown folder view.
 */
export function getShownFolderView(view, availability) {
	if (!view.foldersOpen || !isFoldersHandleShown(view, availability)) {
		return FOLDER_VIEW_ALL;
	}
	const chosen = normalizeFolderView(view.folderView);
	return isViewAppliedOn(chosen, view.section) ? chosen : FOLDER_VIEW_ALL;
}

/**
 * The view the sidebar marks as current: the chosen one when it applies on
 * the section; else no row, so nothing shows as chosen that is not applied.
 *
 * @param {import('./viewToListingQuery').ListingView} view
 * @param {FoldersAvailability}                        availability
 * @return {FolderView} The organizer's `view`.
 */
export function getSidebarFolderView(view, availability) {
	const chosen = normalizeFolderView(view.folderView);
	return getShownFolderView(view, availability) === chosen
		? chosen
		: FOLDER_VIEW_NOT_APPLIED;
}

/**
 * A choice that does not apply on the section (a folder chosen on Albums)
 * opens the All section with it, so a choice never shows an empty table.
 * An album chosen from any section opens All too, so it shows everything it
 * holds, albums and galleries (ticket 18 G); a tab clicked afterwards still
 * narrows the album's members to that tab's kind (SECTION_FOLDER_VIEWS).
 *
 * @param {import('./viewToListingQuery').ListingView} view
 * @param {unknown}                                    folderView The sidebar's choice.
 * @return {import('./viewToListingQuery').ListingView} The view on page one.
 */
export function chooseFolderView(view, folderView) {
	const chosen = normalizeFolderView(folderView);
	const opensAll =
		CONTENT_SECTION_ALL !== view.section &&
		(!isViewAppliedOn(chosen, view.section) ||
			null !== albumIdOfView(chosen));
	const onSection = opensAll
		? applyListingSection(view, CONTENT_SECTION_ALL)
		: view;
	return { ...onSection, folderView: chosen, page: 1 };
}

/**
 * Opening or closing changes the rows; the choice is kept for the next opening.
 *
 * @param {import('./viewToListingQuery').ListingView} view
 * @return {import('./viewToListingQuery').ListingView} The view on page one.
 */
export function toggleFoldersOpen(view) {
	return { ...view, foldersOpen: !view.foldersOpen, page: 1 };
}

/**
 * @param {ListingFolder|null|undefined} folder GET /listing `folder`.
 * @param {ListingAlbum|null|undefined}  album  GET /listing `album`.
 * @param {boolean}                      found  Which answers to read: found or not found.
 * @return {FolderView[]} The views those answers are for.
 */
function answeredViews(folder, album, found) {
	const views = [];
	if (found === folder?.found) {
		views.push(normalizeFolderView(folder.view));
	}
	if (found === album?.found) {
		views.push(normalizeFolderView(albumView(album.id)));
	}
	return views;
}

/**
 * @param {import('./viewToListingQuery').ListingView} view
 * @param {ListingFolder|null|undefined}               folder  GET /listing `folder`.
 * @param {ListingAlbum|null|undefined}                [album] GET /listing `album`.
 * @return {import('./viewToListingQuery').ListingView} All galleries when the
 *         listing did not find the chosen folder or album; else the same view.
 */
export function viewAfterMissingFolder(view, folder, album) {
	const isChosenViewMissing = answeredViews(folder, album, false).includes(
		normalizeFolderView(view.folderView)
	);
	return isChosenViewMissing ? chooseFolderView(view, FOLDER_VIEW_ALL) : view;
}

/**
 * @param {import('./viewToListingQuery').ListingView} view
 * @param {number}                                     galleryId A gallery whose items GET /listing/{id}/items did not find.
 * @return {import('./viewToListingQuery').ListingView} All galleries when that
 *         gallery is the chosen view (deleted, trashed or no longer listed); else the same view.
 */
export function viewAfterMissingGallery(view, galleryId) {
	return galleryIdOfView(normalizeFolderView(view.folderView)) === galleryId
		? chooseFolderView(view, FOLDER_VIEW_ALL)
		: view;
}

/**
 * @param {FolderView}                   shownFolderView
 * @param {ListingFolder|null|undefined} folder          GET /listing `folder`.
 * @param {ListingAlbum|null|undefined}  [album]         GET /listing `album`.
 * @return {{ name: string, ancestors: { id: number, name: string }[] }|null}
 *         The name and path above the toolbar (an album has no path); null for All galleries.
 */
export function getFolderHeading(shownFolderView, folder, album) {
	const isShown = (answer) =>
		shownFolderView !== FOLDER_VIEW_ALL &&
		answeredViews(answer.folder, answer.album, true).includes(
			shownFolderView
		);
	if (isShown({ folder })) {
		return {
			name: String(folder.name || ''),
			ancestors: Array.isArray(folder.ancestors) ? folder.ancestors : [],
		};
	}
	if (isShown({ album })) {
		return { name: String(album.name || ''), ancestors: [] };
	}
	return null;
}

/**
 * The content section whose rows the table shows inside a view: a folder or
 * Unfiled holds galleries only, also on the All section; an album holds
 * galleries and albums (ticket 13), so it shows the section's own rows.
 *
 * @param {FolderView} shownFolderView
 * @param {string}     shownSection    The content section on screen.
 * @return {string} A content section.
 */
export function getShownRowsSection(shownFolderView, shownSection) {
	const isGalleriesOnly =
		shownFolderView !== FOLDER_VIEW_ALL &&
		null === albumIdOfView(shownFolderView);
	return isGalleriesOnly ? 'galleries' : shownSection;
}

/**
 * @typedef {Object} ListingAlbumHolds What the listing's album answer says the album holds.
 * @property {boolean} [holdsAlbums]    It has album members.
 * @property {boolean} [holdsGalleries] It has gallery members (ticket 16).
 */

/**
 * @param {FolderView}                  shownFolderView
 * @param {{ emptyText?: string }|null} scope           The gallery folder scope.
 * @param {Object}                      [shown]         What else is on screen.
 * @param {string}                      [shown.section] The content section.
 * @param {ListingAlbumHolds|null}      [shown.album]   The listing's album answer.
 * @return {string} What an empty table says inside the shown view; '' for All galleries.
 */
export function getFolderEmptyText(
	shownFolderView,
	scope,
	{ section = 'all', album = null } = {}
) {
	if (shownFolderView === FOLDER_VIEW_ALL) {
		return '';
	}
	// Proofing lists the view's galleries with proofing on, so a folder or an
	// album with other galleries looks empty there while it is not.
	if ('proofing' === section) {
		return __(
			'No galleries with proofing here.',
			'modula-best-grid-gallery'
		);
	}
	if (null === albumIdOfView(shownFolderView)) {
		return String(scope?.emptyText || '');
	}
	return getAlbumEmptyText(section, album);
}

/**
 * Galleries shows an album's galleries only and Albums its albums only, so an
 * album holding the other kind looks empty there while it is not.
 *
 * @param {string}                 section The content section.
 * @param {ListingAlbumHolds|null} album   The listing's album answer.
 * @return {string} What an empty table says inside the shown album.
 */
function getAlbumEmptyText(section, album) {
	if ('galleries' === section && true === album?.holdsAlbums) {
		return __('This album holds no galleries.', 'modula-best-grid-gallery');
	}
	if ('albums' === section && true === album?.holdsGalleries) {
		return __('This album holds no albums.', 'modula-best-grid-gallery');
	}
	return __('This album is empty.', 'modula-best-grid-gallery');
}
