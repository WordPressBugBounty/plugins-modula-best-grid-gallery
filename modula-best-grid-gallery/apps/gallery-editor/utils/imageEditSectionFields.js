/**
 * The item fields the image panel's Pro sections edit (`imageEditSection`
 * entries' `fields`, ADR 0062 part 5; EXIF's, paid-code-to-pro 34). The panel
 * adds them to its form's empty values, its load from the row and its commit.
 *
 * @package
 */
import { listEditorSlot } from '../platform/editorSlotsRegistry';

/**
 * @param {Object} [context] `imageEditSection` context; when given, only the
 *                           sections shown for it count.
 * @return {string[]} The fields, each once, in registration order.
 */
export function imageEditSectionFieldKeys(context) {
	const keys = [];
	for (const entry of listEditorSlot('imageEditSection')) {
		if (context && entry.isShown && !entry.isShown(context)) {
			continue;
		}
		for (const key of entry.fields || []) {
			if (!keys.includes(key)) {
				keys.push(key);
			}
		}
	}
	return keys;
}
