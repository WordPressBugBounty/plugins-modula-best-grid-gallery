/**
 * A direct-access guard on every built `*.asset.php` (wporg notice 27).
 *
 * WordPress.org asks every PHP file in the package to refuse a direct
 * request. `@wordpress/dependency-extraction-webpack-plugin` writes each
 * `*.asset.php` as `<?php return array( … );` and has no prefix option, so
 * this plugin adds the guard after it emits: it runs at the REPORT stage of
 * `processAssets`, later than the extraction plugin's ANALYSE stage.
 *
 * The PHP loaders `require` or `include` the file inside WordPress, where
 * ABSPATH is defined, so they still get the array. A file that does not start
 * with the plain or the guarded form fails the build, so a format change in
 * the extraction plugin cannot ship an unguarded file.
 */

'use strict';

const PLUGIN_NAME = 'AssetPhpGuardPlugin';
const ASSET_PHP_GUARD = "if ( ! defined( 'ABSPATH' ) ) { exit; }";
const PLAIN_START = '<?php return ';
const GUARDED_START = `<?php ${ASSET_PHP_GUARD} return `;

const isAssetPhp = (filename) => filename.endsWith('.asset.php');

/**
 * The asset file's source with the guard before its `return`.
 *
 * @param {string} source   Contents the extraction plugin emitted.
 * @param {string} filename Asset name, for the error.
 * @return {string} Guarded source; a guarded source comes back unchanged.
 * @throws {Error} When the source starts with neither form.
 */
function guardAssetPhp(source, filename) {
	if (source.startsWith(GUARDED_START)) {
		return source;
	}
	if (!source.startsWith(PLAIN_START)) {
		throw new Error(
			`${PLUGIN_NAME}: ${filename} does not start with "${PLAIN_START}", so the direct-access guard cannot be added. Check the output format of @wordpress/dependency-extraction-webpack-plugin.`
		);
	}
	return GUARDED_START + source.slice(PLAIN_START.length);
}

class AssetPhpGuardPlugin {
	/**
	 * Uses the compiler's own webpack, so it works with the copy that
	 * wp-scripts runs.
	 *
	 * @param {import('webpack').Compiler} compiler The compiler.
	 */
	apply(compiler) {
		const { Compilation, sources } = compiler.webpack;
		compiler.hooks.thisCompilation.tap(PLUGIN_NAME, (compilation) => {
			compilation.hooks.processAssets.tap(
				{
					name: PLUGIN_NAME,
					stage: Compilation.PROCESS_ASSETS_STAGE_REPORT,
				},
				(assets) => {
					Object.keys(assets)
						.filter(isAssetPhp)
						.forEach((filename) => {
							const source = compilation
								.getAsset(filename)
								.source.source()
								.toString();
							compilation.updateAsset(
								filename,
								new sources.RawSource(
									guardAssetPhp(source, filename)
								)
							);
						});
				}
			);
		});
	}
}

module.exports = {
	ASSET_PHP_GUARD,
	AssetPhpGuardPlugin,
	guardAssetPhp,
};
