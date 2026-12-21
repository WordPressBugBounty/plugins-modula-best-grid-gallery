module.exports = {
	plugins: [
		require('autoprefixer'),
		require('postcss-prefix-selector')({
			prefix: '.modula-best-grid-gallery',
			exclude: [
				'html',
				'body',
				/^#wpchill-notifications-root/,
				/^#modula-settings-app/,
				/^#wpcontent/,
				/^#mgJo4qgDDlzuqMIoKOJU/,
			],
			// The classic lightbox sheet is already scoped under `.modula-best-grid-gallery`.
			// `[/\\]` so the paths also match on Windows.
			ignoreFiles: [
				/apps[/\\].*/,
				/.*\.module\.scss$/,
				/assets[/\\]css[/\\]front[/\\]modula-lightbox\.min\.css$/,
				/wpchill-folders[/\\].*/,
			],
		}),
	],
};
