/**
 * Where the canvas's selection mode mounts (ADR 0062 part 5, the
 * `canvasSelection` editor slot; paid-code-to-pro 62). Select multiple, Select
 * all, the count, Bulk edit and bulk remove are Pro's; Lite keeps these four
 * places and, while no entry is registered, "Select multiple" and "Bulk edit"
 * as PRO entries: an upsell that says what they do without Pro, the update
 * hint (off) with a Pro too old to supply them. They never enter selection
 * mode; one image is still edited and removed from its own panel.
 */
import { __ } from '@wordpress/i18n';
import { PlanBadge } from 'admin-ui';
import { CanvasToolbarActionButton } from 'editor-shell';
import { useOpenLiteUpsell } from '../../context/LiteUpsellContext';
import { useEditorSlot } from '../../hooks/useEditorSlot';
import { useModulaSettingsEditorConfig } from '../../hooks/useModulaSettingsEditorConfig';
import { resolveSelectionModeUpsell } from '../../logic/liteUpsell';
import { gateLockHint, resolveProGateLock } from '../../logic/proGateLock';
import {
	canvasToolbarBulkEditIcon,
	canvasToolbarSelectMultipleIcon,
} from '../preview/canvasToolbarIcons';

/**
 * @return {Object|null} The registered `canvasSelection` entry, or null.
 */
function useCanvasSelectionEntry() {
	const entries = useEditorSlot('canvasSelection');
	return entries[0] ?? null;
}

/**
 * Around the editor, where the selection's state lives: Pro's `Provider`
 * supplies `GalleryPreviewTileSelectionContext`. A registration after mount
 * wraps the subtree, which mounts it once more (Pro registers at load).
 *
 * @param {{ children: import('react').ReactNode }} props
 */
export function CanvasSelectionProvider({ children }) {
	const entry = useCanvasSelectionEntry();
	if (!entry) {
		return children;
	}
	const { Provider } = entry;
	return <Provider>{children}</Provider>;
}

/**
 * The preview's place while selection mode is on.
 */
export function CanvasSelectionView() {
	const entry = useCanvasSelectionEntry();
	if (!entry) {
		return null;
	}
	const { SelectionView } = entry;
	return <SelectionView />;
}

/**
 * The selection's dialogs (Bulk edit), in the shell.
 */
export function CanvasSelectionDialogs() {
	const entry = useCanvasSelectionEntry();
	if (!entry) {
		return null;
	}
	const { Dialogs } = entry;
	return <Dialogs />;
}

/**
 * One PRO entry of the toolbar.
 *
 * @param {{
 *   icon: import('react').ReactElement,
 *   label: string,
 *   reason: string|undefined,
 *   editor: Object,
 *   openLiteUpsell: Function|null,
 * }} props
 */
function LockedSelectionAction({
	icon,
	label,
	reason,
	editor,
	openLiteUpsell,
}) {
	if (reason === 'needs_pro_update') {
		return (
			<CanvasToolbarActionButton icon={icon} disabled>
				{label}{' '}
				<span className="modula-takeover__canvas-toolbar-action-hint">
					{gateLockHint(reason)}
				</span>
			</CanvasToolbarActionButton>
		);
	}
	const upsell = openLiteUpsell
		? resolveSelectionModeUpsell(label, editor)
		: null;
	return (
		<CanvasToolbarActionButton
			icon={icon}
			disabled={upsell === null}
			aria-haspopup="dialog"
			onClick={(event) => openLiteUpsell(upsell, event.currentTarget)}
		>
			{label}{' '}
			<PlanBadge
				tone="outline"
				lock
				plan={__('PRO', 'modula-best-grid-gallery')}
			/>
		</CanvasToolbarActionButton>
	);
}

/**
 * The canvas toolbar's selection controls, before Sort.
 *
 * @param {{ galleryId: number }} props
 */
export function CanvasSelectionToolbarActions({ galleryId }) {
	const entry = useCanvasSelectionEntry();
	const editor = useModulaSettingsEditorConfig();
	const openLiteUpsell = useOpenLiteUpsell();
	if (entry) {
		const { ToolbarActions } = entry;
		return <ToolbarActions galleryId={galleryId} />;
	}
	// Presented, not registered: Lite without Pro, or a Pro older than the move.
	const { reason } = resolveProGateLock(
		{ kind: 'requiresRegistration' },
		editor
	);
	const shared = { reason, editor, openLiteUpsell };
	return (
		<>
			<LockedSelectionAction
				icon={canvasToolbarSelectMultipleIcon}
				label={__('Select multiple', 'modula-best-grid-gallery')}
				{...shared}
			/>
			<LockedSelectionAction
				icon={canvasToolbarBulkEditIcon}
				label={__('Bulk edit', 'modula-best-grid-gallery')}
				{...shared}
			/>
		</>
	);
}
