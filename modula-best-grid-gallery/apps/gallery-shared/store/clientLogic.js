/**
 * Modula Gallery - Client-side only logic (no API calls)
 * Used when filtering.type is 'client'. Pages are Pro's: its catalog step
 * slices them on the server (paid-code-to-pro 37).
 *
 * @package
 */

import { parseFilterTagText } from '../utils/filterTagText';

/**
 * Category/tag tokens for an item (matches PHP Catalog_Service::row_filter_tokens).
 *
 * @param {Object} item Gallery item row.
 * @return {string[]} The filter names the item carries.
 */
export function itemFilterTokens(item) {
	if (Array.isArray(item?.categories) && item.categories.length > 0) {
		return item.categories;
	}
	if (Array.isArray(item?.tags) && item.tags.length > 0) {
		return item.tags;
	}
	const raw = item?.filters;
	if (Array.isArray(raw)) {
		return raw.map(String);
	}
	if (typeof raw === 'string') {
		return parseFilterTagText(raw);
	}
	return [];
}

/**
 * Filter items by key and value (same logic as legacy FilterManager).
 *
 * @param {Array}  items       - Items to filter
 * @param {string} filterKey   - Filter key
 * @param {*}      filterValue - Filter value
 * @return {Array} Filtered items
 */
export function filterItems(items, filterKey, filterValue) {
	return items.filter((item) => {
		if (filterKey === 'category' || filterKey === 'tag') {
			const itemCategories = itemFilterTokens(item);
			if (Array.isArray(filterValue)) {
				return filterValue.some((val) => itemCategories.includes(val));
			}
			return itemCategories.includes(filterValue);
		}
		if (filterKey === 'search') {
			const searchTerm = String(filterValue).toLowerCase();
			const searchableText = [
				item.title,
				item.caption,
				item.description,
				item.alt,
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase();
			return searchableText.includes(searchTerm);
		}
		if (Object.prototype.hasOwnProperty.call(item, filterKey)) {
			if (Array.isArray(filterValue)) {
				return filterValue.includes(item[filterKey]);
			}
			return item[filterKey] === filterValue;
		}
		return false;
	});
}

/**
 * @param {string} mode Pagination mode from Redux.
 * @return {boolean} Whether new pages add to the shown items instead of replacing them.
 */
export function isAppendPaginationMode(mode) {
	return mode === 'load-more' || mode === 'infinite-scroll';
}
