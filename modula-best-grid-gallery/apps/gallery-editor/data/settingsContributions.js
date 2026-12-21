/**
 * Settings Pro registered into the server's settings document
 * (`modulaSettingsEditor.settingsContributions`, ADR 0062 part 1). The compiled
 * form schema and `form-rules.json` know Lite's fields only; these are merged in
 * before the editor's first render. The server already validated every entry,
 * so a malformed one here is skipped without a second report.
 */

/**
 * @param {unknown} entry Contributed field entry.
 * @return {boolean} Whether it names a group and a field with a grouped path.
 */
function isFieldEntry(entry) {
	return (
		Boolean(entry) &&
		typeof entry.groupId === 'string' &&
		entry.groupId !== '' &&
		Boolean(entry.field) &&
		typeof entry.field.groupedPath === 'string'
	);
}

/**
 * @param {Object}                           field Form-schema field.
 * @param {{ value: string, label: string }} entry Paid value.
 * @return {Object} The field with the value among its options.
 */
function withValue(field, entry) {
	const control = field.control || {};
	const options = Array.isArray(control.options) ? control.options : [];
	const schemaEnum = Array.isArray(field.schema?.enum)
		? field.schema.enum
		: [];
	return {
		...field,
		schema: {
			...field.schema,
			enum: schemaEnum.includes(entry.value)
				? schemaEnum
				: [...schemaEnum, entry.value],
		},
		control: {
			...control,
			options: options.includes(entry.value)
				? options
				: [...options, entry.value],
			optionLabels: {
				...(control.optionLabels || {}),
				[entry.value]: entry.label,
			},
		},
	};
}

/**
 * The compiled form-schema groups with contributed fields and paid values merged in.
 * A contributed field replaces Lite's field at the same grouped path (its PRO pill stub);
 * a field of a group Lite's schema does not list adds the group.
 *
 * @param {Object[]}         groups        Compiled `groups` of the form schema.
 * @param {Object|undefined} contributions `settingsContributions` boot data.
 * @return {Object[]} Merged groups; the compiled ones when nothing was contributed.
 */
export function mergeContributedFields(groups, contributions) {
	const fields = Array.isArray(contributions?.fields)
		? contributions.fields.filter(isFieldEntry)
		: [];
	const values = Array.isArray(contributions?.values)
		? contributions.values.filter(
				(v) =>
					v &&
					typeof v.groupedPath === 'string' &&
					typeof v.value === 'string' &&
					typeof v.label === 'string'
			)
		: [];
	if (fields.length === 0 && values.length === 0) {
		return groups;
	}

	const merged = groups.map((group) => ({
		...group,
		fields: Array.isArray(group.fields) ? [...group.fields] : [],
	}));
	for (const { groupId, groupLabel, field } of fields) {
		let group = merged.find((g) => g.id === groupId);
		if (!group) {
			group = { id: groupId, label: groupLabel || groupId, fields: [] };
			merged.push(group);
		}
		const at = group.fields.findIndex(
			(f) => f?.groupedPath === field.groupedPath
		);
		if (at === -1) {
			group.fields.push(field);
		} else {
			group.fields[at] = field;
		}
	}
	for (const entry of values) {
		for (const group of merged) {
			const at = group.fields.findIndex(
				(f) => f?.groupedPath === entry.groupedPath
			);
			if (at !== -1) {
				group.fields[at] = withValue(group.fields[at], entry);
			}
		}
	}
	return merged;
}

/**
 * Visibility rules for contributed fields, in `form-rules.json` shape.
 *
 * @param {object|undefined} contributions `settingsContributions` boot data.
 * @return {Array<{ pathPattern: string, when: object }>} Rules; empty when none.
 */
export function contributedVisibilityRules(contributions) {
	if (!Array.isArray(contributions?.rules)) {
		return [];
	}
	return contributions.rules.filter(
		(rule) =>
			rule &&
			typeof rule.pathPattern === 'string' &&
			rule.when &&
			typeof rule.when === 'object'
	);
}
