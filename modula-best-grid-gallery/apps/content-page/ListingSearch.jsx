import { useEffect, useRef } from '@wordpress/element';
import { Icon, closeSmall, search } from '@wordpress/icons';
import { useDebouncedInput } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';

/**
 * Debounced listing search field styled for the gallery listing toolbar.
 *
 * @param {{
 *   view: import('./viewToListingQuery').ListingView,
 *   onChangeView: (view: import('./viewToListingQuery').ListingView) => void,
 *   placeholder: string,
 * }} props
 */
export function ListingSearch({ view, onChangeView, placeholder }) {
	const [searchValue, setSearchValue, debouncedSearch] = useDebouncedInput(
		view.search ?? ''
	);

	useEffect(() => {
		setSearchValue(view.search ?? '');
	}, [view.search, setSearchValue]);

	const onChangeViewRef = useRef(onChangeView);
	const viewRef = useRef(view);

	useEffect(() => {
		onChangeViewRef.current = onChangeView;
		viewRef.current = view;
	}, [onChangeView, view]);

	useEffect(() => {
		const currentSearch = viewRef.current?.search ?? '';
		if (debouncedSearch !== currentSearch) {
			onChangeViewRef.current({
				...viewRef.current,
				page: 1,
				search: debouncedSearch,
			});
		}
	}, [debouncedSearch]);

	return (
		<ListingSearchField
			value={searchValue}
			onChange={setSearchValue}
			placeholder={placeholder}
		/>
	);
}

/**
 * The toolbar's search field: the icon, the input named by its placeholder,
 * and Clear search while it holds text. Also "Find a photo…" in a gallery's
 * photos pane.
 *
 * @param {{
 *   value: string,
 *   onChange: (value: string) => void,
 *   placeholder: string,
 * }} props
 */
export function ListingSearchField({ value, onChange, placeholder }) {
	return (
		<div className="modula-content-page__search">
			<span className="modula-content-page__search-icon-wrap" aria-hidden>
				<Icon icon={search} size={16} />
			</span>
			<input
				type="search"
				className="modula-content-page__search-input"
				value={value}
				onChange={(event) => onChange(event.target.value)}
				placeholder={placeholder}
				aria-label={placeholder}
			/>
			{value ? (
				<button
					type="button"
					className="modula-content-page__search-clear"
					onClick={() => onChange('')}
					aria-label={__('Clear search', 'modula-best-grid-gallery')}
				>
					<Icon icon={closeSmall} size={20} />
				</button>
			) : null}
		</div>
	);
}
