const path = require('path');
const defaultConfig = require('@wordpress/scripts/config/webpack.config');

const configs = Array.isArray(defaultConfig) ? defaultConfig : [defaultConfig];

module.exports = configs.map((config) => ({
	...config,
	context: path.resolve(__dirname),
	resolve: {
		...config.resolve,
		alias: {
			...(config.resolve && config.resolve.alias),
			// Modula's design system (ADR 0060). Only src/design-system/
			// imports it; when admin-ui becomes an external package this
			// alias goes and that folder's imports change.
			'admin-ui': path.resolve(__dirname, '../apps/admin-ui'),
		},
	},
	entry: {
		'media-library': path.resolve(__dirname, 'src/media-library.js'),
		'folders-workspace': path.resolve(
			__dirname,
			'src/folders-workspace.js'
		),
	},
	output: {
		...config.output,
		path: path.resolve(__dirname, 'build'),
		filename: '[name].js',
	},
}));
