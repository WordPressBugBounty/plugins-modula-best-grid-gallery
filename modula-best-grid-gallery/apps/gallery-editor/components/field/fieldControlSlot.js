/**
 * The `fieldControl` editor slot (ADR 0062 part 5): a control kind or a schema
 * row kind of the settings form. An entry's `id` is the `control.kind` it
 * draws; `render( ctx )` returns a control, with the same field context Lite's
 * control renderers receive, and `row` is a component that draws the whole
 * row, with the props of Lite's row kinds (`schemaRowKinds.jsx`). Lite's own
 * kinds are chosen first by their callers.
 */

/**
 * @param {string|undefined}   kind    Field `control.kind`.
 * @param {Object[]|undefined} entries `fieldControl` slot entries.
 * @return {Object|undefined} The entry registered for the kind.
 */
function entryForKind(kind, entries) {
	if (typeof kind !== 'string' || !Array.isArray(entries)) {
		return undefined;
	}
	return entries.find((e) => e.id === kind);
}

/**
 * @param {string}             kind    Field `control.kind`.
 * @param {Object[]|undefined} entries `fieldControl` slot entries.
 * @return {Function|null} The registered control renderer for the kind, or null.
 */
export function slottedFieldControl(kind, entries) {
	const entry = entryForKind(kind, entries);
	return typeof entry?.render === 'function' ? entry.render : null;
}

/**
 * @param {string|undefined}   kind    Field `control.kind`.
 * @param {Object[]|undefined} entries `fieldControl` slot entries.
 * @return {Function|null} The registered row component for the kind, or null.
 */
export function slottedSchemaRow(kind, entries) {
	const entry = entryForKind(kind, entries);
	return typeof entry?.row === 'function' ? entry.row : null;
}
