/**
 * Remove uglify `.min.js` duplicates of webpack / wp-scripts outputs.
 * Those bundles are already minified by their bundler; only one file should ship.
 */
const fs = require('fs');
const path = require('path');
const { globSync } = require('glob');

const root = path.join(__dirname, '..', 'assets', 'js');

const patterns = [
	'front/*modula-gallery*.min.js',
	'admin/gallery-editor/**/*.min.js',
	'admin/general-settings/**/*.min.js',
	'admin/extensions/**/*.min.js',
	'admin/getting-started/**/*.min.js',
	'admin/insights/**/*.min.js',
	'admin/gallery-listing-ai/**/*.min.js',
	'admin/notification-system/**/*.min.js',
	'admin/wp-modula-gutenberg.min.js',
];

let removed = 0;
for (const pattern of patterns) {
	const files = globSync(pattern, { cwd: root, absolute: true, nodir: true });
	for (const file of files) {
		fs.unlinkSync(file);
		removed += 1;
		process.stdout.write(`removed ${path.relative(root, file)}\n`);
	}
}

process.stdout.write(`clean-webpack-min-dupes: removed ${removed} file(s)\n`);
