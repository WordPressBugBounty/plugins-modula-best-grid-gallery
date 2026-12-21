/**
 * Canvas toolbar Sort (canvas "1 · Editor"): the shared `CanvasSortPopover`
 * with the gallery's sort modes, where new images go, and the way into the
 * Reorder dialog.
 *
 * Custom order and the Reorder dialog are Lite's. The automatic modes are
 * Pro's (the `sortMode` editor slot, paid-code-to-pro 61); while none is
 * registered, one "Automatic sorting" row stands for them: with the PRO pill
 * and an upsell that says what they do without Pro, with the update hint and
 * off with a Pro too old to supply them.
 */
import { useCallback, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { PlanBadge } from 'admin-ui';
import {
	CanvasSortPopover,
	useCanvasSortPopover,
	useTakeoverSaveStatus,
} from 'editor-shell';
import { useGallerySettingsFormBundle } from '../../form/GallerySettingsFormContext';
import { useGalleryItemEditSidebar } from '../../context/GalleryItemEditSidebarContext';
import { useOpenLiteUpsell } from '../../context/LiteUpsellContext';
import { useGallerySortMode } from '../../hooks/useGalleryReorderController';
import { useModulaSettingsEditorConfig } from '../../hooks/useModulaSettingsEditorConfig';
import { resolveAutomaticSortUpsell } from '../../logic/liteUpsell';
import { gateLockHint, resolveProGateLock } from '../../logic/proGateLock';
import GalleryReorderDialog from '../gallery-reorder/GalleryReorderDialog';
import PreviewUploadPositionSegment, {
	PREVIEW_UPLOAD_POSITION_FIELD,
} from './PreviewUploadPositionSegment';

/** The id of the row that stands for the automatic modes; not a sort mode. */
const AUTOMATIC_SORTING_ROW = 'automaticSorting';

/**
 * The row that stands for the automatic modes while Pro registered none.
 *
 * @param {Object}      editor Editor config (`isPro`).
 * @param {Object|null} upsell The row's Lite upsell, null when there is none to open.
 * @return {import('editor-shell/canvas/CanvasSortPopover').CanvasSortRow} The row.
 */
function automaticSortingRow(editor, upsell) {
	const label = __('Automatic sorting', 'modula-best-grid-gallery');
	// Presented, not registered: Lite without Pro, or a Pro older than the move.
	const { reason } = resolveProGateLock(
		{ kind: 'requiresRegistration' },
		editor
	);
	const row = { id: AUTOMATIC_SORTING_ROW, label, toolbarLabel: label };
	if (reason === 'needs_pro_update') {
		return {
			...row,
			disabled: true,
			badge: (
				<span className="modula-takeover__sort-popover-hint">
					{gateLockHint(reason)}
				</span>
			),
		};
	}
	return {
		...row,
		disabled: upsell === null,
		badge: (
			<PlanBadge
				tone="outline"
				lock
				plan={__('PRO', 'modula-best-grid-gallery')}
			/>
		),
	};
}

/**
 * @param {{ galleryId: number }} props
 */
export default function GallerySortPopover({ galleryId }) {
	const [reorderOpen, setReorderOpen] = useState(false);
	const { form } = useGallerySettingsFormBundle();
	const { errorMessage, clearError } = useTakeoverSaveStatus();
	const itemEdit = useGalleryItemEditSidebar();

	// The dialog returns focus to the Sort button on close. A saved order
	// moves the items under an open image panel, so it closes.
	const openReorderDialog = useCallback(() => {
		itemEdit?.close();
		setReorderOpen(true);
	}, [itemEdit]);

	const closeReorder = useCallback(() => setReorderOpen(false), []);

	const popover = useCanvasSortPopover(openReorderDialog);

	const { currentMode, sortRows, hasAutomaticModes, handleSortOptionClick } =
		useGallerySortMode({
			galleryId,
			onManualSorting: popover.openReorderIfStillOpen,
		});

	const { rootRef, setOpen: setPopoverOpen } = popover;
	const editor = useModulaSettingsEditorConfig();
	const openLiteUpsell = useOpenLiteUpsell();
	const upsell = openLiteUpsell ? resolveAutomaticSortUpsell(editor) : null;

	// The upsell opens beside the Sort button; the popover closes, as the old locked Sort did.
	const handleChoose = useCallback(
		(rowId) => {
			if (rowId !== AUTOMATIC_SORTING_ROW) {
				handleSortOptionClick(rowId);
				return;
			}
			if (!upsell) {
				return;
			}
			const trigger = rootRef.current?.querySelector(
				'.modula-takeover__sort-trigger'
			);
			setPopoverOpen(false);
			openLiteUpsell(upsell, trigger ?? null);
		},
		[handleSortOptionClick, openLiteUpsell, rootRef, setPopoverOpen, upsell]
	);

	const rows = hasAutomaticModes
		? sortRows
		: [...sortRows, automaticSortingRow(editor, upsell)];

	return (
		<CanvasSortPopover
			popover={popover}
			sortModes={rows}
			currentMode={currentMode}
			onChoose={handleChoose}
			insertPosition={
				<form.Field name={PREVIEW_UPLOAD_POSITION_FIELD}>
					{(fieldApi) => (
						<PreviewUploadPositionSegment
							value={fieldApi.state.value}
							onChange={(v) => fieldApi.handleChange(v)}
						/>
					)}
				</form.Field>
			}
			canReorder={currentMode === 'manual'}
			disabled={!galleryId}
			errorMessage={errorMessage}
			onDismissError={clearError}
		>
			<GalleryReorderDialog
				galleryId={galleryId}
				open={reorderOpen}
				onClose={closeReorder}
			/>
		</CanvasSortPopover>
	);
}
