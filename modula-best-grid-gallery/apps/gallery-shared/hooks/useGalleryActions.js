/**
 * Modula Gallery - useGalleryActions hook
 * Single entry point for pages and filters: asks the catalog route (RTK
 * Query) for a paged gallery, filters on the client otherwise. No thunks.
 *
 * Lite slices no pages (paid-code-to-pro 37): Pro's catalog step sends the
 * first page and serves the rest, and sends a gallery that fits on one page
 * whole (`pagination.type` `client`). Pro's pagination controls call
 * `goToPage` and `loadMore` through the visitor host.
 *
 * @package
 */

import { useDispatch, useSelector } from 'react-redux';
import { useLazyGetItemsQuery } from '../store/api/galleryApi';
import { filterItems, isAppendPaginationMode } from '../store/clientLogic';
import { buildServerFilterRequestArg } from '../utils/buildServerFilterRequestArg';
import {
	setItems,
	setFilteredItems,
	clearFilteredItems,
} from '../store/slices/itemsSlice';
import { setPage, setPaginationTotals } from '../store/slices/paginationSlice';
import { setActiveFilters } from '../store/slices/filteringSlice';
import { clearLightboxCatalogCache } from '../lightbox/resolveLightboxItems';

/**
 * Hook that returns goToPage, loadMore, applyFilter, removeFilter, clearFilters.
 */
export function useGalleryActions() {
	const dispatch = useDispatch();
	const [triggerGetItems] = useLazyGetItemsQuery();
	const fetchFunction = useSelector((s) => s.gallery.fetchFunction);
	const galleryId = useSelector((s) => s.gallery.galleryId);
	const items = useSelector((s) => s.items);
	const pagination = useSelector((s) => s.pagination);
	const filtering = useSelector((s) => s.filtering);

	/** Whether later pages come from the catalog route. */
	const asksRouteForPages =
		pagination.enabled &&
		pagination.type === 'server' &&
		typeof fetchFunction === 'function';

	/**
	 * Show a client-filtered list: the whole of it, on one page.
	 *
	 * @param {Array}      list     Items to show.
	 * @param {Array|null} filtered The filtered list, or null for none.
	 */
	function showClientList(list, filtered) {
		if (filtered === null) {
			dispatch(clearFilteredItems());
		} else {
			dispatch(setFilteredItems(filtered));
		}
		dispatch(setPage(1));
		dispatch(setItems(list));
		dispatch(setPaginationTotals({ totalItems: list.length }));
	}

	/**
	 * @param {Array} filters Active filters.
	 * @return {Array} The gallery's items matching every filter.
	 */
	function clientFiltered(filters) {
		return filters.reduce(
			(list, f) => filterItems(list, f.key, f.value),
			items.originalItems
		);
	}

	/**
	 * Ask the route for the first page under these filters.
	 *
	 * @param {Array} filters Active filters.
	 */
	function fetchFilteredFirstPage(filters) {
		triggerGetItems(
			buildServerFilterRequestArg({
				filters,
				page: 1,
				perPage: pagination.perPage,
				paginationEnabled: pagination.enabled,
			})
		);
	}

	/**
	 * Apply a new set of active filters.
	 *
	 * @param {Array} newFilters Active filters.
	 */
	function showFiltered(newFilters) {
		dispatch(setActiveFilters(newFilters));
		clearLightboxCatalogCache(galleryId);

		if (filtering.type !== 'client') {
			fetchFilteredFirstPage(newFilters);
			return;
		}
		if (newFilters.length === 0) {
			showClientList(items.originalItems, null);
			return;
		}
		const filtered = clientFiltered(newFilters);
		showClientList(filtered, filtered);
	}

	function goToPage(page) {
		if (!asksRouteForPages || isAppendPaginationMode(pagination.mode)) {
			return;
		}
		if (page < 1 || page > pagination.totalPages) {
			return;
		}

		dispatch(setPage(page));
		triggerGetItems({
			type: 'pagination',
			mode: 'page',
			page,
			perPage: pagination.perPage,
			filters: filtering.activeFilters,
		});
	}

	function loadMore() {
		if (
			!asksRouteForPages ||
			!isAppendPaginationMode(pagination.mode) ||
			pagination.loading ||
			!pagination.hasMore
		) {
			return;
		}

		triggerGetItems({
			type: 'pagination',
			mode: pagination.mode,
			page: pagination.currentPage + 1,
			perPage: pagination.perPage,
			filters: filtering.activeFilters,
		});
	}

	function applyFilter(filterKey, filterValue) {
		if (!filtering.enabled) {
			return;
		}

		const others = filtering.activeFilters.filter(
			(f) => f.key !== filterKey
		);
		const existing = filtering.activeFilters.findIndex(
			(f) => f.key === filterKey
		);
		const entry = { key: filterKey, value: filterValue };
		const newFilters =
			existing >= 0
				? filtering.activeFilters.map((f, index) =>
						index === existing ? entry : f
					)
				: [...others, entry];
		showFiltered(newFilters);
	}

	function removeFilter(filterKey) {
		if (!filtering.enabled) {
			return;
		}
		showFiltered(
			filtering.activeFilters.filter((f) => f.key !== filterKey)
		);
	}

	function clearFilters() {
		if (!filtering.enabled) {
			return;
		}
		showFiltered([]);
	}

	return {
		goToPage,
		loadMore,
		applyFilter,
		removeFilter,
		clearFilters,
	};
}
