import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { ConfirmDialog, LockIcon } from 'admin-ui';
import {
	getListingDestructiveConfirmButtonLabel,
	getListingDestructiveConfirmMessage,
	getListingDestructiveConfirmTitle,
	isListingDestructiveConfirmAction,
} from './listingDestructiveConfirm';
import { openListingBulkEditor } from './listingBulkEditor';
import { setListingRowHiddenShortcuts } from './listingHiddenShortcuts';
import {
	countFittingRowHoverActions,
	getListingRowHoverActions,
} from './listingHoverActions';
import { listingSelectionItemId } from './listingSelection';
import { closeListingRowPreview } from './ListingRowPreviewPopover';

/**
 * How many of the line's shortcuts fit before the Gallery cell ends. The
 * cell is measured, not the line: the line is only as wide as what it shows.
 *
 * @param {HTMLElement} line The shortcuts' line.
 * @param {HTMLElement} cell The Gallery cell around it.
 * @return {number} Shortcuts that fit, from the first.
 */
function measureFittingShortcuts(line, cell) {
	const lineStyle = window.getComputedStyle(line);
	const lineBox = line.getBoundingClientRect();
	const cellBox = cell.getBoundingClientRect();
	const available =
		lineStyle.direction === 'rtl'
			? lineBox.right - cellBox.left
			: cellBox.right - lineBox.left;
	const widths = Array.from(
		line.children,
		(shortcut) => shortcut.getBoundingClientRect().width
	);

	return countFittingRowHoverActions(
		widths,
		parseFloat(lineStyle.columnGap) || 0,
		available
	);
}

/**
 * Shortcuts in the reserved line under a listing row title, separated by
 * bars; they take the item count's place on hover or focus.
 *
 * Live: Edit / Quick Edit / Duplicate / Bulk Editor / Save as preset (Lite
 * upsell) / Trash. Trash: Restore / Delete permanently.
 *
 * The line shows the shortcuts that fit the Gallery cell, in order; the rest
 * stay laid out but hidden, so they can be measured again when the cell
 * widens, and the row's ⋮ menu offers them meanwhile.
 *
 * @param {Object}                                props
 * @param {Object}                                props.item
 * @param {boolean}                               [props.canUseBulkEditor]
 * @param {(item: Object) => void}                [props.requestGalleryEdit]
 * @param {(item: Object) => void}                [props.requestQuickEdit]
 * @param {(item: Object) => Promise<unknown>}    [props.duplicateListingRow]
 * @param {(items: Object[]) => Promise<unknown>} [props.trashListingRows]
 * @param {(items: Object[]) => Promise<unknown>} [props.restoreListingRows]
 * @param {(items: Object[]) => Promise<unknown>} [props.deleteListingRows]
 * @param {() => void}                            [props.onSaveAsPresetUpsell] Opens the Presets upsell; without it, no Save as preset.
 */
export function ListingRowHoverActions({
	item,
	canUseBulkEditor = false,
	requestGalleryEdit,
	requestQuickEdit,
	duplicateListingRow,
	trashListingRows,
	restoreListingRows,
	deleteListingRows,
	onSaveAsPresetUpsell,
}) {
	const [pendingConfirm, setPendingConfirm] = useState(
		/** @type {'trash'|'delete-permanently'|null} */ (null)
	);
	const [confirmBusy, setConfirmBusy] = useState(false);
	// Unmeasured (first paint, no layout) shows every shortcut.
	const [fittingCount, setFittingCount] = useState(
		/** @type {number|null} */ (null)
	);
	const lineRef = useRef(/** @type {HTMLElement|null} */ (null));
	const actions = getListingRowHoverActions(item, {
		canUseBulkEditor,
		showSaveAsPresetUpsell: typeof onSaveAsPresetUpsell === 'function',
	});
	const shownCount =
		fittingCount === null
			? actions.length
			: Math.min(fittingCount, actions.length);
	const rowKey = listingSelectionItemId(item);
	const actionIds = actions.map((action) => action.id).join(' ');
	const hiddenIds = actions
		.slice(shownCount)
		.map((action) => action.id)
		.join(' ');

	// Measured before paint, again whenever the cell's width changes (the
	// window, the folders sidebar) and when the row's shortcuts change.
	useLayoutEffect(() => {
		const line = lineRef.current;
		const cell = line?.closest('.modula-content-page__gallery-cell');
		if (!line || !cell) {
			return undefined;
		}

		const measure = () =>
			setFittingCount(measureFittingShortcuts(line, cell));
		measure();
		if (typeof window.ResizeObserver === 'undefined') {
			return undefined;
		}

		const observer = new window.ResizeObserver(measure);
		observer.observe(cell);
		return () => observer.disconnect();
	}, [actionIds]);

	useEffect(() => {
		if (rowKey === null) {
			return undefined;
		}
		setListingRowHiddenShortcuts(
			rowKey,
			hiddenIds ? hiddenIds.split(' ') : []
		);
		return () => setListingRowHiddenShortcuts(rowKey, []);
	}, [rowKey, hiddenIds]);

	if (actions.length === 0 && !pendingConfirm) {
		return null;
	}

	const runAction = (actionId) => {
		if (pendingConfirm || confirmBusy) {
			return;
		}

		if (isListingDestructiveConfirmAction(actionId)) {
			setPendingConfirm(actionId);
			return;
		}

		switch (actionId) {
			case 'edit':
				if (typeof requestGalleryEdit === 'function') {
					requestGalleryEdit(item);
				} else if (item.editUrl) {
					window.location.href = item.editUrl;
				}
				break;
			case 'quick-edit':
				if (typeof requestQuickEdit === 'function') {
					requestQuickEdit(item);
				}
				break;
			case 'duplicate':
				if (typeof duplicateListingRow === 'function') {
					void duplicateListingRow(item);
				}
				break;
			case 'bulk-editor':
				openListingBulkEditor(item.id);
				break;
			case 'save-as-preset':
				onSaveAsPresetUpsell();
				break;
			case 'restore':
				if (typeof restoreListingRows === 'function') {
					void restoreListingRows([item]);
				}
				break;
			default:
				break;
		}
	};

	const cancelDestructiveConfirm = () => {
		if (confirmBusy) {
			return;
		}
		setPendingConfirm(null);
	};

	const confirmDestructiveAction = async () => {
		if (!pendingConfirm || confirmBusy) {
			return;
		}

		setConfirmBusy(true);
		try {
			if (pendingConfirm === 'trash') {
				if (typeof trashListingRows === 'function') {
					await trashListingRows([item]);
				}
			} else if (typeof deleteListingRows === 'function') {
				await deleteListingRows([item]);
			}
			setPendingConfirm(null);
		} catch (e) {
			// Keep the dialog open; toast comes later.
		} finally {
			setConfirmBusy(false);
		}
	};

	return (
		<>
			{actions.length > 0 ? (
				// Pointer or focus on the shortcuts closes the cover's preview.
				// eslint-disable-next-line jsx-a11y/no-static-element-interactions
				<span
					ref={lineRef}
					className="modula-content-page__row-hover-actions"
					onMouseEnter={closeListingRowPreview}
					onFocus={closeListingRowPreview}
				>
					{actions.map((action, index) => (
						// One unit with its leading bar, so a hidden
						// shortcut takes its bar along.
						<span
							key={action.id}
							className={[
								'modula-content-page__row-hover-item',
								index >= shownCount ? 'is-overflow' : '',
							]
								.filter(Boolean)
								.join(' ')}
						>
							{index > 0 ? (
								<span
									className="modula-content-page__row-hover-sep"
									aria-hidden="true"
								>
									|
								</span>
							) : null}
							<button
								// Quick edit returns focus here when it
								// closes; a hidden shortcut leaves that to ⋮.
								data-quick-edit-key={
									action.id === 'quick-edit' &&
									index < shownCount
										? rowKey
										: undefined
								}
								type="button"
								className={[
									'modula-content-page__row-hover-action',
									action.isDestructive
										? 'is-destructive'
										: '',
								]
									.filter(Boolean)
									.join(' ')}
								onClick={(event) => {
									event.preventDefault();
									runAction(action.id);
								}}
							>
								{action.label}
								{action.isUpsell ? (
									<>
										<span className="modula-admin-sr-only">
											{__(
												', PRO',
												'modula-best-grid-gallery'
											)}
										</span>
										<LockIcon />
									</>
								) : null}
							</button>
						</span>
					))}
				</span>
			) : null}
			{pendingConfirm ? (
				<ConfirmDialog
					open
					busy={confirmBusy}
					cancelOnOutsideClick
					title={getListingDestructiveConfirmTitle(pendingConfirm)}
					message={getListingDestructiveConfirmMessage(
						pendingConfirm,
						item
					)}
					confirmLabel={getListingDestructiveConfirmButtonLabel(
						pendingConfirm,
						item
					)}
					onConfirm={() => {
						void confirmDestructiveAction();
					}}
					onCancel={cancelDestructiveConfirm}
				/>
			) : null}
		</>
	);
}
