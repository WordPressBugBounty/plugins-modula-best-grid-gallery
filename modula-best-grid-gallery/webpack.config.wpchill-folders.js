/**
 * Modula's build of the folders library: the library's own webpack config
 * (`wpchill-folders/webpack.config.js`), with its strings under Modula's text
 * domain (paid-code-to-pro 14) and a direct-access guard on its asset files
 * (wporg notice 27). Both are WordPress.org package rules, so they are added
 * here and not in the library, which names no host (ADR 0015).
 */
const libraryConfigs = require('./wpchill-folders/webpack.config');
const { textDomainRule } = require('./scripts/wpchill-folders-text-domain');
const {
	AssetPhpGuardPlugin,
} = require('./scripts/asset-php-direct-access-guard');

module.exports = libraryConfigs.map((config) => ({
	...config,
	module: {
		...config.module,
		rules: [
			textDomainRule(),
			...((config.module && config.module.rules) || []),
		],
	},
	plugins: [...(config.plugins || []), new AssetPhpGuardPlugin()],
}));
