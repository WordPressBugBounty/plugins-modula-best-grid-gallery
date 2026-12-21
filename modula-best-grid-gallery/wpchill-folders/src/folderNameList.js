/**
 * How a delete confirmation names the folders that go with a folder: the
 * rule the media scope's dialog and a host scope's dialog both use.
 */
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * @param {string} name A folder name.
 * @return {string} The name in quotes.
 */
function quoted(name) {
	return sprintf(
		/* translators: %s: a folder name. */
		__('“%s”', 'modula-best-grid-gallery'),
		name
	);
}

/**
 * @param {string[]} quotedNames Quoted names.
 * @return {string} Them separated by commas: "“A”, “B”".
 */
function commaSeparated(quotedNames) {
	return quotedNames.reduce((list, name) =>
		sprintf(
			/* translators: 1: a list of folder names so far, 2: the next folder name. */
			__('%1$s, %2$s', 'modula-best-grid-gallery'),
			list,
			name
		)
	);
}

/** How many names a list spells out before it counts the rest. */
export const FOLDER_NAME_LIST_LIMIT = 3;

/**
 * @param {string[]} names Folder names, in tree order; at least one.
 * @return {string} The names, quoted: "“A”, “B” and “C”", or, past
 *                  FOLDER_NAME_LIST_LIMIT, "“A”, “B”, “C” and 7 more".
 */
export function folderNameList(names) {
	const quotedNames = names.map(quoted);
	if (quotedNames.length > FOLDER_NAME_LIST_LIMIT) {
		const rest = quotedNames.length - FOLDER_NAME_LIST_LIMIT;
		return sprintf(
			/* translators: 1: folder names separated by commas, 2: how many more folders. */
			_n(
				'%1$s and %2$d more',
				'%1$s and %2$d more',
				rest,
				'modula-best-grid-gallery'
			),
			commaSeparated(quotedNames.slice(0, FOLDER_NAME_LIST_LIMIT)),
			rest
		);
	}
	if (1 === quotedNames.length) {
		return quotedNames[0];
	}
	return sprintf(
		/* translators: 1: folder names separated by commas, 2: the last folder name. */
		__('%1$s and %2$s', 'modula-best-grid-gallery'),
		commaSeparated(quotedNames.slice(0, -1)),
		quotedNames[quotedNames.length - 1]
	);
}
