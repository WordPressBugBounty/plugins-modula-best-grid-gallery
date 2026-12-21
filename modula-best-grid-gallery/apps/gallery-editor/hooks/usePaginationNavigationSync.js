/**
 * Keep Pagination's Navigation choice in step with the stored flags, and
 * move Infinite scroll to Load more when the type loses it. The rule is
 * `paginationNavigationSync`; the subscription is
 * `subscribePaginationNavigationSync`.
 */
import { useEffect } from '@wordpress/element';
import { subscribePaginationNavigationSync } from '../logic/paginationNavigation';

/**
 * @param {import('@tanstack/react-form').FormApi} form
 */
export function usePaginationNavigationSync(form) {
	useEffect(() => subscribePaginationNavigationSync(form), [form]);
}
