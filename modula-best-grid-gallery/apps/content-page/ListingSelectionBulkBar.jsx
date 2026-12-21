import { useMemo, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Button, ConfirmDialog, Menu } from 'admin-ui';
import { getListingBulkBarActions } from './listingBulkBar';
import { ListingMoveToFolderItems } from './ListingMoveToFolderItems';

/**
 * The selection bar's Move to folder: a menu button whose menu lists the
 * folders. Choosing one moves the action's galleries; the page reports it.
 *
 * @param {Object}                                                   props
 * @param {import('./listingBulkBar').ListingBulkBarAction}          props.action
 * @param {import('./ListingMoveToFolderItems').ListingFolderFiling} props.filing
 * @param {boolean}                                                  props.disabled
 * @param {(view: 'uncategorized'|number) => void}                   props.onChoose
 */
function MoveToFolderBulkMenu({ action, filing, disabled, onChoose }) {
	const [open, setOpen] = useState(false);

	return (
		<Menu
			open={open && !disabled}
			onOpenChange={setOpen}
			label={action.label}
			trigger={(triggerProps) => (
				<Button
					{...triggerProps}
					className={`modula-content-page__bulk-bar-action modula-content-page__bulk-bar-action--${action.id}`}
					variant="secondary"
					disabled={disabled}
				>
					{action.label}
				</Button>
			)}
		>
			<ListingMoveToFolderItems filing={filing} onChoose={onChoose} />
		</Menu>
	);
}

/**
 * Listing bulk bar in the listing toolbar for the current listing selection.
 *
 * Lifecycle + Convert to new editor (galleries). Apply preset is catalogued when
 * entitled and rendered only when onApplyPreset is provided (Pro Defaults).
 *
 * @param {Object}                                                        props
 * @param {string[]}                                                      props.selection
 * @param {Object[]}                                                      props.pageRows
 * @param {boolean}                                                       [props.canUseApplyPreset]
 * @param {(items: Object[]) => Promise<unknown>}                         [props.trashListingRows]
 * @param {(items: Object[]) => Promise<unknown>}                         [props.restoreListingRows]
 * @param {(items: Object[]) => Promise<unknown>}                         [props.deleteListingRows]
 * @param {(items: Object[]) => void|Promise<unknown>}                    [props.onApplyPreset]
 * @param {(items: Object[]) => void|Promise<unknown>}                    [props.onConvertToNewEditor]
 * @param {() => void}                                                    [props.onSelectionCleared]
 * @param {import('./ListingMoveToFolderItems').ListingFolderFiling|null} [props.folderFiling]         Adds Move to folder while galleries can be filed.
 */
export function ListingSelectionBulkBar({
	selection,
	pageRows,
	canUseApplyPreset = false,
	trashListingRows,
	restoreListingRows,
	deleteListingRows,
	onApplyPreset,
	onConvertToNewEditor,
	onSelectionCleared,
	folderFiling = null,
}) {
	const [pendingAction, setPendingAction] = useState(
		/** @type {import('./listingBulkBar').ListingBulkBarAction|null} */ (
			null
		)
	);
	const [confirmBusy, setConfirmBusy] = useState(false);
	const [actionBusyId, setActionBusyId] = useState(
		/** @type {string|null} */ (null)
	);

	const actions = useMemo(() => {
		const catalog = getListingBulkBarActions({
			selection,
			pageRows,
			canUseApplyPreset,
			canMoveToFolder: null !== folderFiling,
		});
		return catalog.filter((action) => {
			if (action.id === 'apply-preset') {
				return typeof onApplyPreset === 'function';
			}
			if (action.id === 'convert-new-editor') {
				return typeof onConvertToNewEditor === 'function';
			}
			return true;
		});
	}, [
		selection,
		pageRows,
		canUseApplyPreset,
		folderFiling,
		onApplyPreset,
		onConvertToNewEditor,
	]);

	if (actions.length === 0) {
		return null;
	}

	const runWithoutConfirm = async (action) => {
		if (actionBusyId || pendingAction || action.disabled) {
			return;
		}
		setActionBusyId(action.id);
		try {
			if (
				action.id === 'restore' &&
				typeof restoreListingRows === 'function'
			) {
				await restoreListingRows(action.items);
			} else if (
				action.id === 'apply-preset' &&
				typeof onApplyPreset === 'function'
			) {
				await onApplyPreset(action.items);
				return;
			}
			if (typeof onSelectionCleared === 'function') {
				onSelectionCleared();
			}
		} catch (e) {
			// Toast comes later.
		} finally {
			setActionBusyId(null);
		}
	};

	// The page shows the result, refreshes and clears the selection after a
	// move; a failed move is shown by the folders sidebar and changes nothing.
	const moveToFolder = async (action, view) => {
		if (actionBusyId || pendingAction) {
			return;
		}
		setActionBusyId(action.id);
		try {
			await folderFiling.moveGalleries(action.items, view);
		} finally {
			setActionBusyId(null);
		}
	};

	const openConfirm = (action) => {
		if (actionBusyId || pendingAction || confirmBusy || action.disabled) {
			return;
		}
		setPendingAction(action);
	};

	const cancelConfirm = () => {
		if (confirmBusy) {
			return;
		}
		setPendingAction(null);
	};

	const confirmPending = async () => {
		if (!pendingAction || confirmBusy) {
			return;
		}
		setConfirmBusy(true);
		try {
			if (
				pendingAction.id === 'trash' &&
				typeof trashListingRows === 'function'
			) {
				await trashListingRows(pendingAction.items);
			} else if (
				pendingAction.id === 'delete-permanently' &&
				typeof deleteListingRows === 'function'
			) {
				await deleteListingRows(pendingAction.items);
			} else if (
				pendingAction.id === 'convert-new-editor' &&
				typeof onConvertToNewEditor === 'function'
			) {
				await onConvertToNewEditor(pendingAction.items);
				setPendingAction(null);
				return;
			}
			setPendingAction(null);
			if (typeof onSelectionCleared === 'function') {
				onSelectionCleared();
			}
		} catch (e) {
			// Keep the dialog open; toast comes later.
		} finally {
			setConfirmBusy(false);
		}
	};

	const busy = Boolean(actionBusyId) || confirmBusy;

	return (
		<>
			<div
				className="modula-content-page__bulk-bar"
				role="toolbar"
				aria-label={__('Listing selection', 'modula-best-grid-gallery')}
			>
				{actions.map((action) =>
					action.opensFolderMenu ? (
						<MoveToFolderBulkMenu
							key={action.id}
							action={action}
							filing={folderFiling}
							disabled={busy}
							onChoose={(view) => {
								void moveToFolder(action, view);
							}}
						/>
					) : (
						<Button
							key={action.id}
							className={[
								'modula-content-page__bulk-bar-action',
								`modula-content-page__bulk-bar-action--${action.id}`,
								action.isDestructive ? 'is-destructive' : '',
							]
								.filter(Boolean)
								.join(' ')}
							variant="secondary"
							aria-busy={actionBusyId === action.id || undefined}
							disabled={busy || Boolean(action.disabled)}
							title={
								action.disabled && action.disabledReason
									? action.disabledReason
									: undefined
							}
							onClick={() => {
								if (action.disabled) {
									return;
								}
								if (action.requiresConfirm) {
									openConfirm(action);
									return;
								}
								void runWithoutConfirm(action);
							}}
						>
							{action.label}
						</Button>
					)
				)}
			</div>
			{pendingAction ? (
				<ConfirmDialog
					open
					busy={confirmBusy}
					cancelOnOutsideClick
					// Convert removes nothing: it backs up and switches editors.
					confirmVariant={
						pendingAction.isDestructive ? 'danger' : 'primary'
					}
					title={pendingAction.confirmTitle || ''}
					message={pendingAction.confirmMessage || ''}
					confirmLabel={pendingAction.confirmButtonLabel || ''}
					onConfirm={() => {
						void confirmPending();
					}}
					onCancel={cancelConfirm}
				/>
			) : null}
		</>
	);
}
