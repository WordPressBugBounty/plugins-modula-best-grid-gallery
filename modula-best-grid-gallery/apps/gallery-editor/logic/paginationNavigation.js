/**
 * The Pagination Navigation choice (QA 3.0.23 ticket 04): one segmented
 * control (Page numbers | Load more | Infinite scroll) over the two stored
 * flags. `pagination.navigation` is presentation only: the editor keeps it as
 * the choice the flags give the visitor (`paginationNavigationFromSettings`),
 * a write to it writes the flags, and the save leaves it out.
 */
import {
	PAGINATION_NAVIGATION_INFINITE_SCROLL,
	paginationFlagsAfterInfiniteScrollLost,
	paginationFlagsForNavigation,
	paginationNavigationFromSettings,
} from 'gallery-shared/utils/paginationFromSettings';

/** The Navigation row (not stored). */
export const PAGINATION_NAVIGATION_PATH = 'pagination.navigation';

const PAGINATION_GROUP = 'pagination';
const NAVIGATION_KEY = 'navigation';

/**
 * @param {Record<string, Record<string, unknown>>}                    grouped Grouped settings.
 * @param {{ enableInfiniteScroll: boolean, enableLoadMore: boolean }} flags   Flags to set.
 * @return {Record<string, Record<string, unknown>>} `grouped` with the flags.
 */
function withPaginationFlags(grouped, flags) {
	return {
		...grouped,
		pagination: { ...grouped?.pagination, ...flags },
	};
}

/**
 * Sets the Navigation choice the flags give (normalize step: initial form
 * values and every saved baseline), so opening a gallery leaves no change.
 *
 * @param {Record<string, Record<string, unknown>>} grouped Mutated.
 */
export function normalizePaginationNavigation(grouped) {
	if (!grouped.pagination || typeof grouped.pagination !== 'object') {
		grouped.pagination = {};
	}
	grouped.pagination[NAVIGATION_KEY] =
		paginationNavigationFromSettings(grouped);
}

/**
 * Leaves the Navigation choice out of a settings patch: the flags are what
 * the gallery stores.
 *
 * @param {Record<string, Record<string, unknown>>} patch Mutated.
 */
export function omitPaginationNavigationFromPatch(patch) {
	const pagination = patch[PAGINATION_GROUP];
	if (!pagination || typeof pagination !== 'object') {
		return;
	}
	delete pagination[NAVIGATION_KEY];
	if (Object.keys(pagination).length === 0) {
		delete patch[PAGINATION_GROUP];
	}
}

/**
 * The Navigation options the gallery's type offers: Infinite scroll only
 * where the type can append items.
 *
 * @param {string[]} options                 `control.options`.
 * @param {boolean}  infiniteScrollAvailable `isInfiniteScrollAvailableForSettings()` of the form values.
 * @return {string[]} Options to show.
 */
export function paginationNavigationOptions(options, infiniteScrollAvailable) {
	if (infiniteScrollAvailable) {
		return options;
	}
	return options.filter(
		(option) => option !== PAGINATION_NAVIGATION_INFINITE_SCROLL
	);
}

/**
 * Field coupling of `pagination.navigation` (choosing or resetting it):
 * writes the flag pair the choice stores, at most one on.
 *
 * @param {import('@tanstack/react-form').FormApi} form
 * @param {string}                                 groupedPath
 * @param {unknown}                                value
 */
export function applyPaginationNavigationSideEffects(form, groupedPath, value) {
	if (groupedPath !== PAGINATION_NAVIGATION_PATH) {
		return;
	}
	const flags = paginationFlagsForNavigation(String(value));
	if (!flags) {
		return;
	}
	form.setFieldValue(
		'pagination.enableInfiniteScroll',
		flags.enableInfiniteScroll
	);
	form.setFieldValue('pagination.enableLoadMore', flags.enableLoadMore);
}

/**
 * @typedef {Object} PaginationNavigationWrites
 * @property {{ enableInfiniteScroll: boolean, enableLoadMore: boolean }|null} flags      Flags to write (the type fallback); null when they stay.
 * @property {string|null}                                                     navigation `pagination.navigation` to write; null when it stays.
 */

/**
 * The editor's rule, run once per settled form change: a change that takes
 * Infinite scroll away from the type moves the gallery to Load more, and the
 * Navigation choice follows the flags (a type change, a both-on gallery whose
 * type loses Infinite scroll). A change that sets the choice itself, such as
 * a Navigation click (which writes the flags with it) or an Undo (which
 * restores the whole settings), is left alone.
 *
 * @param {Record<string, Record<string, unknown>>} previous Grouped values before the change.
 * @param {Record<string, Record<string, unknown>>} current  Grouped values after it.
 * @return {PaginationNavigationWrites} What to write.
 */
export function paginationNavigationSync(previous, current) {
	if (
		previous?.pagination?.[NAVIGATION_KEY] !==
		current?.pagination?.[NAVIGATION_KEY]
	) {
		return { flags: null, navigation: null };
	}
	const flags = paginationFlagsAfterInfiniteScrollLost(previous, current);
	const next = flags ? withPaginationFlags(current, flags) : current;
	const navigation = paginationNavigationFromSettings(next);
	return {
		flags,
		navigation:
			navigation === current?.pagination?.[NAVIGATION_KEY]
				? null
				: navigation,
	};
}

/**
 * Runs `paginationNavigationSync` on the form once the writes of each change
 * have settled (a microtask later): a type change writes `general.type`
 * before its side effects (Polaroid turns Uniform size on), and an Undo
 * resets the form before setting each key, so a state in between must not
 * be judged.
 *
 * @param {import('@tanstack/react-form').FormApi} form
 * @return {() => void} Unsubscribe.
 */
export function subscribePaginationNavigationSync(form) {
	let settled = form.state.values;
	let scheduled = false;
	let active = true;

	const settle = () => {
		scheduled = false;
		if (!active) {
			return;
		}
		const { flags, navigation } = paginationNavigationSync(
			settled,
			form.state.values
		);
		if (flags) {
			form.setFieldValue(
				'pagination.enableInfiniteScroll',
				flags.enableInfiniteScroll
			);
			form.setFieldValue(
				'pagination.enableLoadMore',
				flags.enableLoadMore
			);
		}
		if (navigation !== null) {
			form.setFieldValue(PAGINATION_NAVIGATION_PATH, navigation);
		}
		// Own writes are part of this change, not the next one.
		settled = form.state.values;
	};

	const unsubscribe = form.store.subscribe(() => {
		if (scheduled) {
			return;
		}
		scheduled = true;
		queueMicrotask(settle);
	});
	return () => {
		active = false;
		unsubscribe();
	};
}
