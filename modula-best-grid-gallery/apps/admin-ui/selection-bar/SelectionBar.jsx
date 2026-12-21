import { __ } from '@wordpress/i18n';
import { Button } from '../button/Button';

/**
 * The bar over a grid while items are selected (the Media Library's files):
 * how many are selected, Select all, the page's actions and Cancel. The
 * count is a polite status, so a change in the selection is announced.
 *
 * @param {Object}                    props
 * @param {string}                    props.label            "3 files selected"; the page words and counts it.
 * @param {Function}                  [props.onSelectAll]    Adds Select all; leave it out when everything is selected.
 * @param {Function}                  props.onCancel         Clears the selection.
 * @param {string}                    [props.selectAllLabel]
 * @param {string}                    [props.cancelLabel]
 * @param {string}                    [props.className]
 * @param {import('react').ReactNode} [props.children]       The actions (Move to folder, Add to gallery).
 */
export function SelectionBar({
	label,
	onSelectAll,
	onCancel,
	selectAllLabel = __('Select all', 'modula-best-grid-gallery'),
	cancelLabel = __('Cancel', 'modula-best-grid-gallery'),
	className = '',
	children = null,
}) {
	return (
		<div
			className={['modula-admin-selection-bar', className]
				.filter(Boolean)
				.join(' ')}
		>
			<span className="modula-admin-selection-bar__count" role="status">
				{label}
			</span>
			{onSelectAll ? (
				<Button variant="link" onClick={onSelectAll}>
					{selectAllLabel}
				</Button>
			) : null}
			<span className="modula-admin-selection-bar__actions">
				{children}
			</span>
			<Button variant="ghost" onClick={onCancel}>
				{cancelLabel}
			</Button>
		</div>
	);
}
