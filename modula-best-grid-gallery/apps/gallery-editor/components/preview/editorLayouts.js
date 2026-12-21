/**
 * The eager layouts of the editor preview, by gallery type: Lite's
 * (`EAGER_LAYOUTS`) and each layout registered in the `canvasLayout` editor
 * slot (Pro's paid types, Freeform's canvas included). The slot accepts only
 * types Lite does not implement, so an entry never replaces one of Lite's.
 *
 * @package
 */

import { EAGER_LAYOUTS } from 'gallery-shared/preview';

/** @type {WeakMap<Object[], Record<string, import('react').ComponentType>>} */
const built = new WeakMap();

/**
 * @param {Array<{ id: string, Component: import('react').ComponentType }>} canvasLayouts `canvasLayout` slot entries; the same array until the slot changes.
 * @return {Record<string, import('react').ComponentType>} Layout by type; the same map for the same entries.
 */
export function buildEditorLayouts(canvasLayouts) {
	if (!built.has(canvasLayouts)) {
		built.set(canvasLayouts, {
			...EAGER_LAYOUTS,
			...Object.fromEntries(
				canvasLayouts.map(({ id, Component }) => [id, Component])
			),
		});
	}
	return built.get(canvasLayouts);
}
