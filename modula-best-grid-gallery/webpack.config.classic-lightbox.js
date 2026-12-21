const path = require('path');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

const isProduction = process.env.NODE_ENV === 'production';

const browserTargets = ['> 1%', 'last 2 versions', 'not ie <= 11'];

module.exports = {
	entry: {
		'modula-lightbox': './apps/classic-lightbox/index.js',
	},
	output: {
		filename: 'js/front/modula-lightbox.min.js',
		path: path.resolve(__dirname, 'assets'),
	},
	module: {
		rules: [
			{
				test: /\.js$/,
				exclude: /node_modules/,
				use: {
					loader: 'babel-loader',
					options: {
						presets: [
							[
								'@babel/preset-env',
								{
									targets: { browsers: browserTargets },
									modules: false,
								},
							],
						],
					},
				},
			},
			{
				test: /[/\\]lightbox[/\\]_lightbox-v1-vendor-scoped\.scss$/,
				use: [
					MiniCssExtractPlugin.loader,
					'css-loader',
					{
						loader: 'postcss-loader',
						options: {
							postcssOptions: {
								plugins: [
									require('./apps/gallery-shared/lightbox/prefixLightboxVendorCss.js').createLightboxVendorPrefixPlugin(),
								],
							},
						},
					},
					{
						loader: 'sass-loader',
						options: {
							sassOptions: {
								outputStyle: isProduction
									? 'compressed'
									: 'expanded',
							},
						},
					},
				],
			},
			{
				test: /\.(scss|css)$/,
				exclude: /[/\\]lightbox[/\\]_lightbox-v1-vendor-scoped\.scss$/,
				use: [
					MiniCssExtractPlugin.loader,
					'css-loader',
					{
						loader: 'sass-loader',
						options: {
							sassOptions: {
								outputStyle: isProduction
									? 'compressed'
									: 'expanded',
							},
						},
					},
				],
			},
		],
	},
	plugins: [
		new MiniCssExtractPlugin({
			filename: 'css/front/modula-lightbox.min.css',
		}),
	],
	optimization: {
		minimize: isProduction,
	},
	devtool: false,
	mode: isProduction ? 'production' : 'development',
};
