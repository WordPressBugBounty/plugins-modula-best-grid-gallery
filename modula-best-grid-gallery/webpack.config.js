const path = require('path');
//const ExtractTextPlugin       = require('extract-text-webpack-plugin');
//const UglifyJSPlugin            = require('uglifyjs-webpack-plugin');
const CssMinimizerPlugin = require('css-minimizer-webpack-plugin');
// const BrowserSyncPlugin = require('browser-sync-webpack-plugin');
// const CssEntryPlugin = require('css-entry-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

const config = {
	entry: {
		wp_modula_gutenberg: './assets/src/js/wp-modula-gutenberg.js',
	},
	output: {
		filename: 'js/admin/wp-modula-gutenberg.js',
		path: path.resolve(__dirname, 'assets'),
	},
	// The block renders inside the block editor's React, which WordPress
	// provides (18.3.1 up to 7.2). The plugin's own `react` package is the
	// visitor bundle's private copy and may be a newer major, whose elements
	// WordPress's React cannot render, so it must not be compiled in here.
	externals: {
		react: 'React',
		'react-dom': 'ReactDOM',
		'react-dom/client': 'ReactDOM',
		'react/jsx-runtime': 'ReactJSXRuntime',
	},
	module: {
		rules: [
			{
				test: /\.scss$/,
				/* 		use: ExtractTextPlugin.extract({
					fallback: 'style-loader', */
				use: [
					MiniCssExtractPlugin.loader,
					'css-loader?url=false',
					'postcss-loader',
					'sass-loader',
				],
				//}),
			},
			{
				test: /\.js$/,
				exclude: /(node_modules)/,
				loader: 'babel-loader',
			},
		],
	},
	plugins: [
		new MiniCssExtractPlugin({
			filename: './assets/css/admin/modula-gutenberg.css',
		}),
		//new ExtractTextPlugin('/css/[name].css'),
	],
	optimization: { minimizer: [] },
};

//If true JS and CSS files will be minified
if (process.env.NODE_ENV === 'production') {
	config.optimization.minimizer.push(
		//new UglifyJSPlugin(),
		new CssMinimizerPlugin()
	);
}

module.exports = config;
