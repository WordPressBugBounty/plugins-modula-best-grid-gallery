/**
 * The place slots of the media sidebars (ADR 0062, part 6, as amended for
 * paid-code-to-pro 29) and how the Media Library sidebar and the Folders
 * workspace consume them. Each slot is a place in the organizer, not a
 * feature; storage registers into all of them (storage/registerStorage.js).
 *
 * - `sidebarSection` `{ id, Controller }`: a section of the sidebar. The
 *   sidebar mounts `Controller` once (`{ host, context, publish }`); it keeps
 *   the section's state, draws its own dialogs, and publishes a
 *   `SectionModel`. The entry's id is the section's id; entries of the other
 *   slots with the same id read what it publishes.
 * - `sectionNotice` `{ id, Notice }`: drawn under the section with its id,
 *   outside its content (closing the section keeps it in view); props `{ state }`.
 * - `uploadTarget` `{ id, bind( views ) }`: an `UploadTarget` (uploadFolderAssign.js).
 * - `viewOwner` `{ id, owns( view, views ), resolves?( view, views ),
 *   title?( view, views ), emptyMessage?( view, views ), afterUpload?( view, views ) }`:
 *   a view the organizer does not persist and whose grid and title the entry gives.
 * - `folderCreateField` `{ id, field( context, views ), request( args, value ),
 *   afterSave?( save, views ) }`: a field of the New folder dialog.
 * - `moveNote` `{ id, note( entered ), afterMove?( entered, state ) }`: a note
 *   on a move or Undo toast, and what to do after the move.
 * - `rowMark` `{ id, decorate?( row, node, state ), mark?( row ), icon?( row ) }`:
 *   a tag or icon on a tree row (sidebarTreeItems.jsx draws them).
 * - `headerLink` `{ id, label, href }`: a link in the workspace header.
 *
 * The host API: `window.wpchillFolders.api` (`restErrorMessage`, the
 * row-menu item helpers) and the `host` each Controller receives:
 * `loadTree()`, `refreshGrid()`, `showError( message )`, `clearError()`,
 * `notify( toast )` and `openCreateFolder( preset )`.
 */
import {
	Component,
	memo,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';

/**
 * What a `sidebarSection` Controller publishes.
 *
 * @typedef {Object} SectionModel
 * @property {Function} section   `({ openState, drag })`: the sidebar model section, or null to draw none.
 * @property {Object}   [views]   What the entry's `viewOwner`, `uploadTarget` and `folderCreateField` read; a new object only when the views it owns change.
 * @property {Object}   [state]   What its `sectionNotice`, `moveNote` and `rowMark` read.
 * @property {Function} [actions] `()`: `RowMenuActions` the section adds, read when the sidebar draws.
 * @property {Function} [openRow] `(row)`: a row of the section was opened (its contents load lazily).
 * @property {Object}   [drag]    `{ kind, canDrag( row ), start( row, dataTransfer ), payload, drop( intent, dataTransfer ) }`: the section's own drag; `start` and `payload` are `SidebarDrag`s carrying the section's drop rule.
 * @property {Function} [refresh] `()`: read the section's contents again (the tree changed); resolves when done.
 */

/**
 * A Controller that throws is dropped with one warning; the sidebar keeps working.
 */
class ControllerBoundary extends Component {
	constructor(props) {
		super(props);
		this.state = { failed: false };
	}

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch(error) {
		// eslint-disable-next-line no-console -- the one diagnostic a failing entry gets (ADR 0062).
		console.warn(
			`wpchillFolders: the "${this.props.entry.id}" section failed and is not shown.`,
			error
		);
		this.props.publish(this.props.entry.id, undefined);
	}

	render() {
		if (this.state.failed) {
			return null;
		}
		return this.props.children;
	}
}

/**
 * One entry's Controller. Memoised: it renders again only when its context
 * or its own state changes, so publishing does not loop through the sidebar.
 */
const SectionController = memo(function RegisteredController({
	entry,
	host,
	context,
	publish,
}) {
	const publishOwn = useCallback(
		(model) => publish(entry.id, model),
		[entry.id, publish]
	);
	useEffect(() => () => publish(entry.id, undefined), [entry.id, publish]);
	const { Controller } = entry;
	return <Controller host={host} context={context} publish={publishOwn} />;
});

/**
 * Mounts the Controller of each `sidebarSection` entry.
 *
 * @param {Object}   props
 * @param {Object[]} props.entries `sidebarSection` entries.
 * @param {Object}   props.host    Stable host API (`useSectionHost`).
 * @param {Object}   props.context What the sidebar shows now (stable between changes).
 * @param {Function} props.publish `(id, model)`.
 * @return {import('@wordpress/element').JSX.Element} Controllers.
 */
export function SectionControllers({ entries, host, context, publish }) {
	return entries
		.filter((entry) => typeof entry.Controller === 'function')
		.map((entry) => (
			<ControllerBoundary key={entry.id} entry={entry} publish={publish}>
				<SectionController
					entry={entry}
					host={host}
					context={context}
					publish={publish}
				/>
			</ControllerBoundary>
		));
}

/**
 * @return {[Object<string, SectionModel>, Function]} The models by entry id, and `publish( id, model )`.
 */
export function useSectionModels() {
	const [models, setModels] = useState({});
	const publish = useCallback(
		(id, model) =>
			setModels((previous) => {
				if (previous[id] === model) {
					return previous;
				}
				const next = { ...previous };
				if (model === undefined) {
					delete next[id];
				} else {
					next[id] = model;
				}
				return next;
			}),
		[]
	);
	return [models, publish];
}

// What a Controller's `host` offers.
const HOST_METHODS = [
	'loadTree',
	'refreshGrid',
	'showError',
	'clearError',
	'notify',
	'openCreateFolder',
];

/**
 * The host API a Controller receives: an object that keeps its identity
 * and always calls the sidebar's latest handlers, so Controllers do not
 * render again when the sidebar does.
 *
 * @param {Object} implementation The sidebar's handlers this render, by `HOST_METHODS` name.
 * @return {Object} Stable host.
 */
export function useSectionHost(implementation) {
	const ref = useRef(implementation);
	useEffect(() => {
		ref.current = implementation;
	});
	return useMemo(
		() =>
			Object.freeze(
				Object.fromEntries(
					HOST_METHODS.map((name) => [
						name,
						(...args) => ref.current[name]?.(...args),
					])
				)
			),
		[]
	);
}

/**
 * Each section's `views`, as one object that changes only when one of them does.
 *
 * @param {Object<string, SectionModel>} models
 * @return {Object<string, Object>} Views by entry id.
 */
export function useSectionViews(models) {
	const ref = useRef({});
	const next = {};
	Object.keys(models).forEach((id) => {
		next[id] = models[id].views;
	});
	const previous = ref.current;
	const changed =
		Object.keys(next).length !== Object.keys(previous).length ||
		Object.keys(next).some((id) => next[id] !== previous[id]);
	if (changed) {
		ref.current = next;
	}
	return changed ? next : previous;
}

/**
 * @param {Object[]}               owners `viewOwner` entries.
 * @param {Object<string, Object>} views  `useSectionViews`.
 * @param {unknown}                view
 * @return {Object|null} The entry that owns the view.
 */
export function viewOwnerOf(owners, views, view) {
	return (
		owners.find(
			(entry) =>
				typeof entry.owns === 'function' &&
				entry.owns(view, views[entry.id] ?? null)
		) ?? null
	);
}

/**
 * @param {Object[]}               owners `viewOwner` entries.
 * @param {Object<string, Object>} views
 * @param {unknown}                view
 * @return {boolean} Whether an entry vouches for a view the folders tree does not hold.
 */
export function viewResolvedByOwner(owners, views, view) {
	return owners.some(
		(entry) =>
			(typeof entry.owns === 'function' &&
				entry.owns(view, views[entry.id] ?? null)) ||
			(typeof entry.resolves === 'function' &&
				entry.resolves(view, views[entry.id] ?? null))
	);
}

/**
 * @param {Object[]} entries `moveNote` entries.
 * @param {string}   message The move or Undo message.
 * @param {unknown}  entered What the replies say was done besides the move (their `storage`).
 * @return {{ message: string, tone: 'success'|'error' }} The toast's text and tone.
 */
export function withMoveNotes(entries, message, entered) {
	return entries.reduce(
		(toast, entry) => {
			const note =
				typeof entry.note === 'function' ? entry.note(entered) : null;
			if (!note) {
				return toast;
			}
			return {
				message: `${toast.message} ${note.text}`,
				tone: note.tone === 'error' ? 'error' : toast.tone,
			};
		},
		{ message, tone: 'success' }
	);
}

/**
 * Lets each `moveNote` entry react once files moved (a transfer the move started).
 *
 * @param {Object[]}                     entries `moveNote` entries.
 * @param {Object<string, SectionModel>} models
 * @param {unknown}                      entered
 * @return {void}
 */
export function afterMoveNotes(entries, models, entered) {
	entries.forEach((entry) => {
		if (typeof entry.afterMove === 'function') {
			entry.afterMove(entered, models[entry.id]?.state ?? null);
		}
	});
}

/**
 * The `rowMark` entries' additions to a media folder row.
 *
 * @param {Object[]}                     entries `rowMark` entries.
 * @param {Object<string, SectionModel>} models
 * @return {Function|null} `(row, node)`, or null without an entry that decorates.
 */
export function folderDecorator(entries, models) {
	const decorating = entries.filter(
		(entry) => typeof entry.decorate === 'function'
	);
	if (decorating.length === 0) {
		return null;
	}
	return (row, node) =>
		decorating.forEach((entry) =>
			entry.decorate(row, node, models[entry.id]?.state ?? null)
		);
}

/**
 * @param {Object<string, SectionModel>} models
 * @param {Object}                       args   `{ openState, drag }`.
 * @return {Array} The sections the Controllers publish, in their order.
 */
export function registeredSections(models, args) {
	return Object.values(models)
		.map((model) => model.section?.(args) ?? null)
		.filter(Boolean);
}

/**
 * @param {Object<string, SectionModel>} models
 * @param {Object}                       row
 * @return {Object|null} The drag of the section whose row this is.
 */
export function sectionDragFor(models, row) {
	const owner = Object.values(models).find((model) =>
		model.drag?.canDrag(row)
	);
	return owner?.drag ?? null;
}

/**
 * @param {Object<string, SectionModel>} models
 * @param {string|null}                  kind   What a dropped payload carries (`dropPayloadKind`).
 * @return {Object|null} That section's drag (with its rule and drop), for a kind a section owns.
 */
export function sectionDragOfKind(models, kind) {
	return (
		Object.values(models).find((model) => model.drag?.kind === kind)
			?.drag ?? null
	);
}

/**
 * @param {Object<string, SectionModel>} models
 * @return {Object} The `RowMenuActions` every section adds, read now.
 */
export function sectionActions(models) {
	return Object.values(models).reduce(
		(actions, model) => ({ ...actions, ...(model.actions?.() ?? {}) }),
		{}
	);
}

/**
 * @param {Object<string, SectionModel>} models
 * @return {Promise<void>} Every section read its contents again.
 */
export async function refreshSections(models) {
	for (const model of Object.values(models)) {
		if (typeof model.refresh === 'function') {
			await model.refresh();
		}
	}
}
