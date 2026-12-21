const defaultConfig = require('@wordpress/scripts/config/webpack.config');
const path = require('path');
const glob = require('glob');
const {
	AssetPhpGuardPlugin,
} = require('./scripts/asset-php-direct-access-guard');

const isProduction = process.env.NODE_ENV === 'production';

const reactAppEntries = glob
	.sync('./includes/admin/wpchill/apps/notification-system/index.js')
	.reduce((acc, file) => {
		const folderName = path.basename(path.dirname(file));
		acc[folderName] = `./${file}`;
		return acc;
	}, {});

module.exports = {
	...defaultConfig,
	entry: reactAppEntries,
	output: {
		path: path.resolve(
			__dirname,
			'includes/admin/wpchill/scripts/notification-system'
		),
	},
	// The asset file refuses a direct request (wporg notice 27).
	plugins: [...defaultConfig.plugins, new AssetPhpGuardPlugin()],
	mode: isProduction ? 'production' : 'development',
};
