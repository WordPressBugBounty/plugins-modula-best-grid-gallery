/**
 * Publication status pill next to the title, opening the status menu. Until
 * the document's first save the pill reads "Not saved yet": nothing has that
 * status yet. The menu then shows, and sets, what the first save stores.
 */
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Icon } from '@wordpress/icons';
import { Menu, MenuGroup, MenuItem } from 'admin-ui';
import {
	buildEditorDocumentStatusSelectOptions,
	resolveEditorDocumentStatus,
} from './editorPostDocument';
import { chevronDownIcon } from './topBarIcons';

/**
 * @param {{ status: string }} props
 */
function StatusDot({ status }) {
	return (
		<span
			className="modula-takeover__topbar-document-status-dot"
			data-status={status}
			aria-hidden="true"
		/>
	);
}

/**
 * @param {string}  label      Label of the status the menu has checked.
 * @param {boolean} neverSaved
 * @return {{ text: string, name: string }} The pill's text and its accessible name.
 */
function describeBadge(label, neverSaved) {
	if (neverSaved) {
		return {
			text: __('Not saved yet', 'modula-best-grid-gallery'),
			name: sprintf(
				/* translators: %s: publication status the first save stores (Published, Draft) */
				__(
					'Status: Not saved yet. The first save stores: %s. Change status',
					'modula-best-grid-gallery'
				),
				label
			),
		};
	}
	return {
		text: label,
		name: sprintf(
			/* translators: %s: current publication status (Published, Draft) */
			__('Status: %s. Change status', 'modula-best-grid-gallery'),
			label
		),
	};
}

/**
 * @param {Object}                                    props
 * @param {string}                                    props.status
 * @param {string}                                    [props.statusLabel]
 * @param {Array<{ value?: string, label?: string }>} [props.statusChoices]
 * @param {(status: string, label: string) => void}   props.onStatusChange
 * @param {boolean}                                   [props.neverSaved]    `status` is what the first save stores, not a stored status.
 * @param {boolean}                                   [props.busy]
 */
export default function TopBarDocumentStatus({
	status,
	statusLabel = '',
	statusChoices = [],
	onStatusChange,
	neverSaved = false,
	busy = false,
}) {
	const [open, setOpen] = useState(false);
	const options = buildEditorDocumentStatusSelectOptions({
		status,
		statusLabel,
		statusChoices,
	});
	if (options.length === 0) {
		return null;
	}

	const current = resolveEditorDocumentStatus(status);
	const value = options.some((row) => row.value === current)
		? current
		: options[0].value;
	const currentLabel = options.find((row) => row.value === value)?.label;
	const badge = describeBadge(currentLabel, neverSaved);

	return (
		<div
			className="modula-takeover__topbar-document-status"
			data-testid="editor-document-status"
			data-status={value}
			data-never-saved={neverSaved ? 'true' : undefined}
		>
			<Menu
				open={open}
				onOpenChange={setOpen}
				label={__('Status', 'modula-best-grid-gallery')}
				trigger={(triggerProps) => (
					<button
						type="button"
						className="modula-takeover__topbar-document-status-trigger"
						{...triggerProps}
						disabled={busy}
						aria-label={badge.name}
					>
						<StatusDot status={value} />
						{badge.text}
						<Icon icon={chevronDownIcon} size={12} />
					</button>
				)}
			>
				<MenuGroup
					label={
						neverSaved
							? __(
									'First save stores',
									'modula-best-grid-gallery'
								)
							: ''
					}
				>
					{options.map((row) => (
						<MenuItem
							key={row.value}
							checked={row.value === value}
							disabled={row.disabled}
							icon={<StatusDot status={row.value} />}
							onSelect={() => {
								if (row.value !== value) {
									onStatusChange(row.value, row.label);
								}
							}}
						>
							{row.label}
						</MenuItem>
					))}
				</MenuGroup>
			</Menu>
		</div>
	);
}
