/**
 * The settings a preset brings into the editor (Pro Apply preset, ADR 0059),
 * as its type's canvas layout maps them onto the working catalog. The entry is
 * the preset's type's, not the gallery's: a preset's layout belongs to its
 * type, and a preset may change the gallery's type (ADR 0062 part 5, amended
 * for paid-code-to-pro 43). Freeform's entry (Pro's) maps a Preset layout's
 * slots; a type without `presetSettings` takes the preset as it comes.
 *
 * @package
 */

/**
 * @param {Array<{ id: string, presetSettings?: Function }>} canvasLayouts `canvasLayout` slot entries.
 * @param {Record<string, Record<string, unknown>>}          settings      Grouped preset settings from the server.
 * @param {Object[]}                                         layoutSlots   The preset's layout slots (empty without a Preset layout).
 * @param {Object[]}                                         items         The working catalog, in order.
 * @return {Record<string, Record<string, unknown>>} Settings to apply.
 */
export function presetSettingsForCanvas(
	canvasLayouts,
	settings,
	layoutSlots,
	items
) {
	const type = settings?.general?.type;
	const entry = canvasLayouts.find((candidate) => candidate.id === type);
	if (typeof entry?.presetSettings !== 'function') {
		return settings;
	}
	return entry.presetSettings(settings, layoutSlots, items);
}
