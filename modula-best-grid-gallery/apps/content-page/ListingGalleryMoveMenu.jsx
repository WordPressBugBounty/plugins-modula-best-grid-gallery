import { useState } from '@wordpress/element';
import { useDebouncedInput } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { Button, Menu, MenuItem, MenuSearch } from 'admin-ui';
import { useGalleryMoveTargetsQuery } from './query/useGalleryMoveTargetsQuery';

/**
 * @param {{ isPending: boolean, isError: boolean, count: number, query: string }} state
 * @return {string} The menu's status line, '' when it lists galleries.
 */
function targetsStatus({ isPending, isError, count, query }) {
	if (isPending) {
		return __('Loading galleries…', 'modula-best-grid-gallery');
	}
	if (isError) {
		return __('Could not load the galleries.', 'modula-best-grid-gallery');
	}
	if (count > 0) {
		return '';
	}
	return '' === query.trim()
		? __('No other gallery can take them.', 'modula-best-grid-gallery')
		: __('No gallery matches', 'modula-best-grid-gallery');
}

/**
 * The selection bar's "Move to gallery": a menu button whose menu searches
 * the galleries the user may move these items into (the server's list,
 * without this gallery). Choosing one moves the selection; the page reports it.
 *
 * @param {Object}                                          props
 * @param {number}                                          props.galleryId The gallery the items leave.
 * @param {boolean}                                         props.disabled  A move is running.
 * @param {(target: { id: number, title: string }) => void} props.onChoose
 */
export function ListingGalleryMoveMenu({ galleryId, disabled, onChoose }) {
	const [open, setOpen] = useState(false);
	const [query, setQuery, debouncedQuery] = useDebouncedInput('');
	const { data, isPending, isError } = useGalleryMoveTargetsQuery(
		galleryId,
		debouncedQuery,
		open
	);
	const targets = data?.targets ?? [];
	const label = __('Move to gallery', 'modula-best-grid-gallery');

	const changeOpen = (next) => {
		setOpen(next);
		if (!next) {
			setQuery('');
		}
	};

	return (
		<Menu
			open={open && !disabled}
			onOpenChange={changeOpen}
			label={label}
			align="end"
			trigger={(triggerProps) => (
				<Button
					{...triggerProps}
					className="modula-content-page__gallery-pane-move"
					variant="secondary"
					disabled={disabled}
				>
					{label}
				</Button>
			)}
		>
			<MenuSearch
				label={__('Search galleries', 'modula-best-grid-gallery')}
				value={query}
				onChange={setQuery}
				emptyText={targetsStatus({
					isPending,
					isError,
					count: targets.length,
					query,
				})}
			/>
			{targets.map((target) => (
				<MenuItem key={target.id} onSelect={() => onChoose(target)}>
					{target.title}
				</MenuItem>
			))}
		</Menu>
	);
}
