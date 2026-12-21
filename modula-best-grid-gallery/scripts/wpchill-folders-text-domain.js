#!/usr/bin/env node
/**
 * The folders library's text domain in the WordPress.org package
 * (paid-code-to-pro 14).
 *
 * The library keeps its own domain, `wpchill-folders`, in the repository
 * (ADR 0015: no Modula names inside it). On WordPress.org its strings belong to
 * Modula's translation project, so the package carries Modula's domain:
 *
 * - `npm run i18n:wpchill-folders-domain` rewrites the library's PHP and
 *   JavaScript source in place. The release workflow runs it on its checkout
 *   before `npm run plugin-zip`, so the package ships the rewritten source.
 *   On that source a second run changes nothing.
 * - webpack applies the same rewrite to the library's source while it builds
 *   (wpchill-folders-text-domain-loader.js), so a bundle has Modula's domain
 *   whether it is built from the repository or from the package.
 *
 * Only the domain argument of a gettext call changes: the admin page slug,
 * the Action Scheduler groups and every other `wpchill-folders` string stay.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const LIBRARY_DOMAIN = 'wpchill-folders';
const MODULA_DOMAIN = 'modula-best-grid-gallery';

// WordPress gettext functions (PHP) and @wordpress/i18n's (JavaScript); the
// domain is always the last argument.
const GETTEXT_CALL =
	/(?<![\w$>:])(?:__|_e|_x|_ex|_n|_nx|_n_noop|_nx_noop|esc_html__|esc_html_e|esc_html_x|esc_attr__|esc_attr_e|esc_attr_x)\s*\(/g;

const CLOSERS = { '(': ')', '[': ']', '{': '}' };

/**
 * @param {string} source Code.
 * @param {number} start  Index of a quote character.
 * @return {number} Index just after the string that starts there.
 */
function skipString(source, start) {
	const quote = source[start];
	let index = start + 1;
	while (index < source.length && source[index] !== quote) {
		index += source[index] === '\\' ? 2 : 1;
	}
	return index + 1;
}

/**
 * The last top-level argument of the call whose `(` is at `open`.
 *
 * @param {string} source Code.
 * @param {number} open   Index of the call's `(`.
 * @return {{start: number, end: number}|null} Bounds of the argument, or null when the call does not close.
 */
function lastArgument(source, open) {
	const stack = [')'];
	let argumentStart = open + 1;
	let index = open + 1;
	while (index < source.length) {
		const char = source[index];
		if (char === "'" || char === '"' || char === '`') {
			index = skipString(source, index);
			continue;
		}
		if (CLOSERS[char]) {
			stack.push(CLOSERS[char]);
		} else if (char === stack[stack.length - 1]) {
			stack.pop();
			if (stack.length === 0) {
				return { start: argumentStart, end: index };
			}
		} else if (char === ',' && stack.length === 1) {
			argumentStart = index + 1;
		}
		index++;
	}
	return null;
}

/**
 * Replaces the domain of every gettext call that names `from`.
 *
 * @param {string} source Code.
 * @param {string} from   Domain to replace.
 * @param {string} to     Domain to write.
 * @return {string} The code with the new domain.
 */
function rewriteTextDomain(source, from, to) {
	const literal = new RegExp(`^(\\s*)(['"])${from}\\2(\\s*)$`);
	const edits = [];
	for (const call of source.matchAll(GETTEXT_CALL)) {
		const argument = lastArgument(source, call.index + call[0].length - 1);
		if (!argument) {
			continue;
		}
		const text = source.slice(argument.start, argument.end);
		const match = text.match(literal);
		if (match) {
			edits.push({
				...argument,
				text: `${match[1]}${match[2]}${to}${match[2]}${match[3]}`,
			});
		}
	}
	return edits
		.reverse()
		.reduce(
			(code, edit) =>
				code.slice(0, edit.start) + edit.text + code.slice(edit.end),
			source
		);
}

/**
 * The library files whose strings ship: its PHP and its JavaScript source,
 * not its tests.
 *
 * @param {string} library Library folder.
 * @return {string[]} Absolute paths.
 */
function librarySourceFiles(library) {
	const walk = (dir) =>
		fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
			const absolute = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				return walk(absolute);
			}
			return /\.(php|jsx?)$/.test(entry.name) &&
				!/\.test\.jsx?$/.test(entry.name)
				? [absolute]
				: [];
		});
	return [
		path.join(library, 'wpchill-folders.php'),
		...walk(path.join(library, 'includes')),
		...walk(path.join(library, 'src')),
	];
}

/**
 * Rewrites the library's source in place.
 *
 * @param {string} library Library folder.
 * @return {number} Files changed.
 */
function rewriteLibrary(library) {
	return librarySourceFiles(library).filter((file) => {
		const source = fs.readFileSync(file, 'utf8');
		const rewritten = rewriteTextDomain(
			source,
			LIBRARY_DOMAIN,
			MODULA_DOMAIN
		);
		if (rewritten === source) {
			return false;
		}
		fs.writeFileSync(file, rewritten);
		return true;
	}).length;
}

/**
 * The webpack rule that runs the loader over the library's JavaScript source.
 *
 * @return {Object} Rule for `module.rules`.
 */
function textDomainRule() {
	return {
		test: /\.jsx?$/,
		include: path.resolve(__dirname, '..', 'wpchill-folders', 'src'),
		enforce: 'pre',
		use: [path.resolve(__dirname, 'wpchill-folders-text-domain-loader.js')],
	};
}

if (require.main === module) {
	const library = path.resolve(__dirname, '..', 'wpchill-folders');
	const changed = rewriteLibrary(library);
	// eslint-disable-next-line no-console
	console.log(
		`wpchill-folders: text domain ${LIBRARY_DOMAIN} -> ${MODULA_DOMAIN} in ${changed} files`
	);
}

module.exports = {
	LIBRARY_DOMAIN,
	MODULA_DOMAIN,
	rewriteTextDomain,
	rewriteLibrary,
	textDomainRule,
};
