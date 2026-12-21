/**
 * The rows of the host sections a sidebar shows, and each section's own
 * search: loads every unlocked section's rows, asks the host once the typing
 * in a section's search pauses, and reloads a section after a change. Shared
 * by the Media Library sidebar (through `useHostSlots`) and the organizer
 * sidebar of a folder scope.
 */
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { hostRowsRequest } from './hostSlots';
import { restErrorMessage } from './folderTreeCrud';

const NO_ROWS = [];

// The host is asked once the typing pauses this long.
const HOST_SEARCH_DELAY_MS = 300;

/**
 * @param {Array}    definitions Host section definitions.
 * @param {Function} onError     Receives a message to show.
 * @return {{ sections: Array, rowsBySection: Object, searchBySection: Object, searchSection: Function, refreshSection: Function }} Sections for the sidebar model (with each one's rows and search), the raw rows and searches by section id, `searchSection( sectionId, query )` and `refreshSection( sectionId )`.
 */
export function useHostSectionRows(definitions, onError) {
	// Rows by section id; absent while loading.
	const [rowsBySection, setRowsBySection] = useState({});
	// How many rows a bounded section holds, by section id; absent when its host gives no total.
	const [totalBySection, setTotalBySection] = useState({});
	// `{ query, rows }` by section id: the search typed there and what its host found (null until the first answer).
	const [searchBySection, setSearchBySection] = useState({});
	// By section id: the pending timer and the number of the latest search, so a late answer never replaces a newer one.
	const searchRuns = useRef({});
	// Aborted when the sidebar unmounts or its sections change, so a late
	// answer for rows or a search never sets state.
	const rowsSignal = useRef(null);

	// A section registered for a host's folder scope is asked in that scope.
	const rowsRequest = useCallback(
		(sectionId, query = '') => {
			const definition = definitions.find(
				(candidate) => candidate.id === sectionId
			);
			return hostRowsRequest(sectionId, query, definition?.scope);
		},
		[definitions]
	);

	const runSearch = useCallback(
		async (sectionId, query, run) => {
			const signal = rowsSignal.current;
			let rows;
			try {
				const payload = await apiFetch({
					...rowsRequest(sectionId, query),
					signal,
				});
				rows = Array.isArray(payload?.rows) ? payload.rows : NO_ROWS;
			} catch (err) {
				rows = NO_ROWS;
				if (!signal?.aborted) {
					onError(
						restErrorMessage(
							err,
							__(
								'Could not search this section.',
								'modula-best-grid-gallery'
							)
						)
					);
				}
			}
			if (signal?.aborted || searchRuns.current[sectionId]?.run !== run) {
				return;
			}
			setSearchBySection((prev) => ({
				...prev,
				[sectionId]: { query, rows },
			}));
		},
		[onError, rowsRequest]
	);

	/**
	 * Shows the typed search at once and asks the host once the typing
	 * pauses; a blank search shows the default list again without asking.
	 *
	 * @param {string} sectionId
	 * @param {string} query
	 */
	const searchSection = useCallback(
		(sectionId, query) => {
			const previous = searchRuns.current[sectionId];
			clearTimeout(previous?.timer);
			const run = (previous?.run ?? 0) + 1;
			const blank = query.trim() === '';
			searchRuns.current[sectionId] = {
				run,
				timer: blank
					? undefined
					: setTimeout(
							() => runSearch(sectionId, query, run),
							HOST_SEARCH_DELAY_MS
						),
			};
			// Earlier results stay on screen until the new answer arrives.
			setSearchBySection((prev) => ({
				...prev,
				[sectionId]: {
					query,
					rows: blank ? null : (prev[sectionId]?.rows ?? null),
				},
			}));
		},
		[runSearch]
	);

	useEffect(() => {
		const runs = searchRuns.current;
		return () =>
			Object.values(runs).forEach((entry) => clearTimeout(entry.timer));
	}, []);

	const loadRows = useCallback(
		async (sectionId, signal) => {
			try {
				const payload = await apiFetch({
					...rowsRequest(sectionId),
					signal,
				});
				if (signal?.aborted) {
					return;
				}
				setRowsBySection((prev) => ({
					...prev,
					[sectionId]: Array.isArray(payload?.rows)
						? payload.rows
						: NO_ROWS,
				}));
				setTotalBySection((prev) => ({
					...prev,
					[sectionId]: Number.isInteger(payload?.total)
						? payload.total
						: undefined,
				}));
			} catch (err) {
				if (signal?.aborted) {
					return;
				}
				setRowsBySection((prev) => ({ ...prev, [sectionId]: NO_ROWS }));
				onError(
					restErrorMessage(
						err,
						__('Could not load this section.', 'modula-best-grid-gallery')
					)
				);
			}
		},
		[onError, rowsRequest]
	);

	useEffect(() => {
		const controller = new AbortController();
		rowsSignal.current = controller.signal;
		definitions
			.filter((definition) => !definition.locked)
			.forEach((definition) =>
				loadRows(definition.id, controller.signal)
			);
		return () => controller.abort();
	}, [definitions, loadRows]);

	const sections = useMemo(
		() =>
			definitions.map((definition) => ({
				...definition,
				rows: definition.locked
					? undefined
					: (rowsBySection[definition.id] ?? null),
				total: totalBySection[definition.id],
				search: searchBySection[definition.id],
			})),
		[definitions, rowsBySection, totalBySection, searchBySection]
	);

	/**
	 * After a change in a section: its rows, and its search when one is typed.
	 * A locked or unregistered section has no rows to ask for, so a host may
	 * refresh every section it knows of after a change of its own.
	 *
	 * @param {string} sectionId
	 * @return {Promise<void>}
	 */
	const refreshSection = async (sectionId) => {
		const isLoadable = definitions.some(
			(definition) => definition.id === sectionId && !definition.locked
		);
		if (!isLoadable) {
			return;
		}
		await loadRows(sectionId, rowsSignal.current);
		const typed = searchBySection[sectionId]?.query ?? '';
		if (typed.trim() !== '') {
			await runSearch(
				sectionId,
				typed,
				searchRuns.current[sectionId]?.run
			);
		}
	};

	return {
		sections,
		rowsBySection,
		searchBySection,
		searchSection,
		refreshSection,
	};
}
