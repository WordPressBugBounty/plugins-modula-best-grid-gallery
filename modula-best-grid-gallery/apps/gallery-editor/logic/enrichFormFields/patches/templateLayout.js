/**
 * MenuSelect for the template layout presets. All ten are free
 * (paid-code-to-pro 05), so the menu has no option gates.
 */

/**
 * @param {Object} field Enriched settings field.
 * @return {Object} The template layout field with the layout menu's kind; any other field unchanged.
 */
export function patchTemplateLayoutField(field) {
	if (field.groupedPath !== 'template.templateLayout') {
		return field;
	}

	return {
		...field,
		control: {
			...field.control,
			kind: 'templateLayoutSelect',
		},
	};
}
