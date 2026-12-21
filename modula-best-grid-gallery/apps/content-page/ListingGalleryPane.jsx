import { useEffect, useRef, useState } from '@wordpress/element';
import { useDebouncedInput } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	ConfirmDialog,
	ContentBlockIcon,
	PencilIcon,
	SelectionBar,
	ShortcodeIcon,
	Spinner,
	ThumbnailGrid,
	ThumbnailTile,
} from 'admin-ui';
import { ListingBreadcrumb } from './ListingFolderHeading';
import { ListingGalleryMoveMenu } from './ListingGalleryMoveMenu';
import { ListingSearchField } from './ListingSearch';
import {
	GALLERY_ITEMS_DRAG_TYPE,
	canSelectGalleryItems,
	draggedGalleryItems,
	galleryItemNoun,
	isItemRemovalConfirmed,
	isItemRemovalOffered,
	isItemSelectionMovable,
	itemRemovalQuestion,
	itemSelectionLabel,
	itemSelectionLimitNote,
	selectAllGalleryItems,
	selectedGalleryItemRefs,
	toggleGalleryItem,
} from './listingGalleryItemMove';
import {
	galleryPaneCount,
	galleryPaneCrumbs,
	galleryPaneEditItem,
	galleryPaneEmptyText,
	galleryPaneTile,
	isMissingGallery,
} from './listingGalleryItems';
import { useGalleryItemsQuery } from './query/useGalleryItemsQuery';

/** The icon of a tile's kind mark, for the kinds `galleryPaneTile` marks. */
const MARK_ICONS = {
	block: <ContentBlockIcon />,
	shortcode: <ShortcodeIcon />,
};

/**
 * @typedef {import('./listingGalleryItemMove').GalleryItemRef}  GalleryItemRef
 * @typedef {import('./listingGalleryItemMove').GalleryItemNoun} GalleryItemNoun
 * @typedef {import('./listingGalleryItems').GalleryPaneItem}    GalleryPaneItem
 */

/**
 * Escape clears the selection, wherever focus is (a click on a thumbnail
 * focuses nothing). A menu or dialog that handles Escape first marks it
 * handled, and keeps it.
 *
 * @param {boolean}    active   Something is selected.
 * @param {() => void} onEscape
 */
function useEscapeClears(active, onEscape) {
	useEffect(() => {
		if (!active) {
			return undefined;
		}
		const onKeyDown = (event) => {
			if ('Escape' === event.key && !event.defaultPrevented) {
				onEscape();
			}
		};
		document.addEventListener('keydown', onKeyDown);
		return () => document.removeEventListener('keydown', onKeyDown);
	}, [active, onEscape]);
}

/**
 * After a removal the focused button is gone with the selection bar: focus
 * goes to the first remaining tile's checkbox, or to the pane's heading when
 * the gallery is now empty (ticket 20). Runs after the render that shows the
 * refreshed items, and after a confirmation dialog put focus back.
 *
 * @param {import('react').RefObject<HTMLElement>}        paneRef
 * @param {import('react').RefObject<HTMLHeadingElement>} headingRef
 * @return {() => void} Call once a removal went through.
 */
function useFocusAfterRemoval(paneRef, headingRef) {
	const [pending, setPending] = useState(false);
	useEffect(() => {
		if (!pending) {
			return;
		}
		const firstTile = paneRef.current?.querySelector(
			'.modula-admin-thumbnail-tile__select input'
		);
		(firstTile ?? headingRef.current)?.focus();
		setPending(false);
	}, [pending, paneRef, headingRef]);
	return () => setPending(true);
}

/**
 * A gallery's photos in place of the toolbar and table (content-folders
 * ticket 12): its folder path, name and count, Edit gallery, "Find a
 * photo…" and the tiles in the gallery's order, a page at a time. The page
 * mounts one per gallery (`key`), so the search starts empty.
 *
 * When the user may move this gallery's items (ticket 15), each tile can be
 * selected and dragged: a selection replaces the header with a selection bar
 * (Select all, Move to gallery, Cancel), and a dragged tile lands on a
 * gallery in the sidebar. The page owns the selection and the move.
 *
 * "Remove from gallery" (ticket 20) takes the selection out of the gallery
 * at once, or after a confirmation when an item exists only in the gallery
 * (listingGalleryItemMove.js says which); the page sends it and offers Undo.
 *
 * @param {{
 *   galleryId: number,
 *   onChooseFolder: (folderId: number) => void,
 *   onEdit: (item: import('./listingRowToFields').ListingRow) => void,
 *   onMissing: (galleryId: number) => void,
 *   selection: GalleryPaneItem[],
 *   moving: boolean,
 *   onSelectionChange: (items: GalleryPaneItem[]) => void,
 *   onMoveItems: (target: { id: number, title: string }, items: GalleryItemRef[], noun: GalleryItemNoun) => Promise<boolean>,
 *   onRemoveItems: (items: GalleryItemRef[], noun: GalleryItemNoun, galleryTitle: string) => Promise<boolean>,
 *   onItemsDragStart: (items: GalleryItemRef[], noun: GalleryItemNoun) => void,
 *   onItemsDragEnd: () => void,
 * }} props
 */
export function ListingGalleryPane({
	galleryId,
	onChooseFolder,
	onEdit,
	onMissing,
	selection,
	moving,
	onSelectionChange,
	onMoveItems,
	onRemoveItems,
	onItemsDragStart,
	onItemsDragEnd,
}) {
	const paneRef = useRef(null);
	const headingRef = useRef(null);
	// The removal question while it is asked: its texts, fixed when asked.
	const [removalQuestion, setRemovalQuestion] = useState(
		/** @type {{ title: string, message: string }|null} */ (null)
	);
	const focusAfterRemoval = useFocusAfterRemoval(paneRef, headingRef);
	const [findValue, setFindValue, debouncedFind] = useDebouncedInput('');
	const {
		data,
		error,
		isError,
		isPending,
		hasNextPage,
		isFetchingNextPage,
		fetchNextPage,
	} = useGalleryItemsQuery(galleryId, debouncedFind);
	const isMissing = isError && isMissingGallery(error);

	// A remembered gallery deleted or trashed elsewhere: the page shows All galleries.
	useEffect(() => {
		if (isMissing) {
			onMissing(galleryId);
		}
	}, [isMissing, galleryId, onMissing]);

	const gallery = data?.pages[0] ?? null;
	const crumbs = galleryPaneCrumbs(gallery?.folder ?? null);
	const items = data?.pages.flatMap((page) => page.items) ?? [];
	const canSelect = canSelectGalleryItems(gallery);
	const noun = galleryItemNoun(gallery?.counts);
	const isSelecting = canSelect && selection.length > 0;
	const isPicked = (item) =>
		selection.some((picked) => picked.position === item.position);
	// The server's limit on one move, and every item of the gallery (the
	// pane may have loaded only some: Select all takes those).
	const moveLimit = Number(gallery?.moveLimit) || 0;
	const itemTotal = Number(gallery?.pagination?.total) || items.length;
	const limitNote = itemSelectionLimitNote(selection.length, moveLimit, noun);

	// The removal question handles its own Escape (Cancel keeps the picks).
	useEscapeClears(isSelecting && null === removalQuestion, () =>
		onSelectionChange([])
	);

	const moveSelection = (target) =>
		onMoveItems(target, selectedGalleryItemRefs(selection), noun);

	const removeSelection = async () => {
		const removed = await onRemoveItems(
			selectedGalleryItemRefs(selection),
			noun,
			gallery.title
		);
		setRemovalQuestion(null);
		if (removed) {
			focusAfterRemoval();
		}
	};

	// Media Library files go at once (Undo is enough); an item that exists
	// only in the gallery asks first.
	const requestRemoval = () => {
		if (isItemRemovalConfirmed(selection)) {
			setRemovalQuestion(itemRemovalQuestion(selection, gallery.title));
			return;
		}
		// The page's removal never rejects: a failure is said in its toast.
		void removeSelection();
	};

	/**
	 * @param {GalleryPaneItem} item
	 * @return {Object} The tile's selection props, when items may move.
	 */
	const tileMoveProps = (item) => {
		if (!canSelect) {
			return {};
		}
		return {
			selected: isPicked(item),
			selectLabel: sprintf(
				/* translators: %s: the item's name. */
				__('Select %s', 'modula-best-grid-gallery'),
				item.name
			),
			onSelectedChange: (next) =>
				onSelectionChange(toggleGalleryItem(selection, item, next)),
		};
	};

	/**
	 * @param {GalleryPaneItem} item
	 * @return {Object} The tile's drag props: none while a move is on its way
	 *                  (one move at a time, as the menu), and a selection past
	 *                  the limit does not start a drag (the bar says why).
	 */
	const tileDragProps = (item) => {
		if (!canSelect || moving) {
			return {};
		}
		return {
			onDragStart: (event) => {
				const dragged = draggedGalleryItems(item, selection);
				if (!isItemSelectionMovable(dragged.length, moveLimit)) {
					event.preventDefault();
					return;
				}
				event.dataTransfer.setData(
					GALLERY_ITEMS_DRAG_TYPE,
					JSON.stringify(dragged)
				);
				event.dataTransfer.effectAllowed = 'move';
				onItemsDragStart(dragged, noun);
			},
			onDragEnd: onItemsDragEnd,
		};
	};

	return (
		<section
			ref={paneRef}
			className="modula-content-page__gallery-pane"
			aria-label={
				gallery?.title ?? __('Gallery', 'modula-best-grid-gallery')
			}
		>
			{isSelecting ? (
				<SelectionBar
					className="modula-content-page__gallery-pane-selection"
					label={itemSelectionLabel(
						selection.length,
						noun,
						items.length < itemTotal ? itemTotal : null
					)}
					onSelectAll={
						selection.length < items.length
							? () =>
									onSelectionChange(
										selectAllGalleryItems(selection, items)
									)
							: undefined
					}
					onCancel={() => onSelectionChange([])}
				>
					{limitNote ? (
						<span
							className="modula-content-page__gallery-pane-limit"
							role="status"
						>
							{limitNote}
						</span>
					) : null}
					<ListingGalleryMoveMenu
						galleryId={galleryId}
						disabled={
							moving ||
							!isItemSelectionMovable(selection.length, moveLimit)
						}
						onChoose={moveSelection}
					/>
					{isItemRemovalOffered(gallery, selection) ? (
						<Button
							variant="danger"
							disabled={
								moving ||
								!isItemSelectionMovable(
									selection.length,
									moveLimit
								)
							}
							onClick={requestRemoval}
						>
							{__(
								'Remove from gallery',
								'modula-best-grid-gallery'
							)}
						</Button>
					) : null}
				</SelectionBar>
			) : null}
			{removalQuestion ? (
				<ConfirmDialog
					open
					busy={moving}
					cancelOnOutsideClick
					title={removalQuestion.title}
					message={removalQuestion.message}
					confirmLabel={__('Remove', 'modula-best-grid-gallery')}
					onConfirm={() => {
						void removeSelection();
					}}
					onCancel={() => setRemovalQuestion(null)}
				/>
			) : null}
			<div
				className="modula-content-page__gallery-pane-header"
				hidden={isSelecting}
			>
				<div className="modula-content-page__gallery-pane-heading">
					{crumbs.length > 0 ? (
						<ListingBreadcrumb
							folders={crumbs}
							current={gallery.title}
							onChoose={onChooseFolder}
						/>
					) : null}
					{gallery ? (
						<div className="modula-content-page__gallery-pane-title-line">
							{/* Focusable by script: where focus lands when a removal empties the gallery. */}
							<h2
								ref={headingRef}
								className="modula-content-page__folder-title"
								tabIndex={-1}
							>
								{gallery.title}
							</h2>
							<span className="modula-content-page__gallery-pane-count">
								{galleryPaneCount(gallery.counts)}
							</span>
						</div>
					) : null}
				</div>
				{gallery?.editUrl ? (
					<Button
						variant="secondary"
						icon={<PencilIcon />}
						onClick={() => onEdit(galleryPaneEditItem(gallery))}
					>
						{__('Edit gallery', 'modula-best-grid-gallery')}
					</Button>
				) : null}
				<ListingSearchField
					value={findValue}
					onChange={setFindValue}
					placeholder={__(
						'Find a photo…',
						'modula-best-grid-gallery'
					)}
				/>
			</div>

			<div className="modula-content-page__gallery-pane-body">
				{gallery?.moveNote ? (
					<p className="modula-content-page__gallery-pane-note">
						{gallery.moveNote}
					</p>
				) : null}
				{isPending || isMissing ? (
					<p
						className="modula-content-page__gallery-pane-status"
						role="status"
					>
						<Spinner size={16} />
						<span>
							{__('Loading photos…', 'modula-best-grid-gallery')}
						</span>
					</p>
				) : null}
				{isError && !isMissing ? (
					<p className="modula-content-page__error" role="alert">
						{error?.message ||
							__(
								'Could not load the photos.',
								'modula-best-grid-gallery'
							)}
					</p>
				) : null}
				{gallery && 0 === items.length ? (
					<p className="modula-content-page__gallery-pane-status">
						{galleryPaneEmptyText(debouncedFind, canSelect)}
					</p>
				) : null}
				{items.length > 0 ? (
					<ThumbnailGrid
						label={sprintf(
							/* translators: %s: gallery title. */
							__('Items in %s', 'modula-best-grid-gallery'),
							gallery.title
						)}
						selecting={isSelecting}
					>
						{items.map((item) => (
							<ThumbnailTile
								key={item.position}
								{...galleryPaneTile(item)}
								markIcon={MARK_ICONS[item.kind] ?? null}
								{...tileMoveProps(item)}
								{...tileDragProps(item)}
							/>
						))}
					</ThumbnailGrid>
				) : null}
				{hasNextPage ? (
					<div className="modula-content-page__gallery-pane-more">
						<Button
							variant="secondary"
							disabled={isFetchingNextPage}
							onClick={() => fetchNextPage()}
						>
							{__('Show more', 'modula-best-grid-gallery')}
						</Button>
					</div>
				) : null}
			</div>
		</section>
	);
}
