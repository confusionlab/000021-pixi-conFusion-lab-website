const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const webpack = require('webpack');
const TerserPlugin = require('terser-webpack-plugin');

module.exports = (env, argv) => {
  const mode = argv.mode || process.env.NODE_ENV || 'development';
  const isProd = mode === 'production';

  return {
    mode,
    target: ['web', 'es2020'],
    entry: './src/widget.ts',
    experiments: {
      outputModule: true,
    },
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          use: 'ts-loader',
          exclude: /node_modules/,
        },
      ],
    },
    resolve: {
      extensions: ['.tsx', '.ts', '.js'],
    },
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: 'pixi-rive-widget.v1.[contenthash].js',
      module: true,
      libraryTarget: 'module',
      chunkFormat: 'module',
      clean: true,
    },
    devtool: isProd ? false : 'eval-cheap-module-source-map',
    optimization: {
      sideEffects: true,
      usedExports: true,
      minimize: isProd,
      minimizer: isProd
        ? [
            new TerserPlugin({
              extractComments: false,
              terserOptions: {
                compress: {
                  defaults: true,
                  passes: 2,
                  dead_code: true,
                  drop_console: true,
                  drop_debugger: true,
                  global_defs: {
                    __DEV__: false,
                  },
                },
                mangle: {
                  safari10: true,
                },
                format: {
                  comments: false,
                },
              },
            }),
          ]
        : undefined,
    },
    plugins: [
      new webpack.DefinePlugin({
        'process.env.NODE_ENV': JSON.stringify(mode),
        __DEV__: JSON.stringify(!isProd),
      }),
      // Copies runtime assets (rive files, images) into dist
      new CopyWebpackPlugin({
        patterns: [
          {
            from: 'public',
            to: '.',
          },
        ],
      }),
      // Development HTML for local testing
      ...(isProd
        ? [
            // Tiny embed file referencing the hashed module and calling init
            new HtmlWebpackPlugin({
              filename: 'embed.html',
              inject: false,
              scriptLoading: 'module',
              templateContent: ({ htmlWebpackPlugin, compilation }) => {
                const jsFiles = Object.keys(compilation.assets).filter((f) => /pixi-rive-widget\.v1\..*\.js$/.test(f));
                const src = jsFiles.length > 0 ? jsFiles[0] : 'pixi-rive-widget.v1.js';
                return `<!doctype html><div data-pixi-rive></div><script type="module" src="./${src}"></script><script>window.pixiRiveWidget && window.pixiRiveWidget.initPixiRiveWidgets && window.pixiRiveWidget.initPixiRiveWidgets();</script>`;
              },
              minify: {
                collapseWhitespace: true,
                removeComments: true,
                minifyJS: true,
                minifyCSS: true,
              },
            }),
          ]
        : [
            new HtmlWebpackPlugin({
              template: 'index.html',
              scriptLoading: 'module',
            }),
          ]),
    ],
    devServer: {
      static: [
        {
          directory: path.join(__dirname, 'public'),
          publicPath: '/',
        },
        {
          directory: path.join(__dirname, 'dist'),
        },
      ],
      compress: true,
      port: 9000,
    },
  };
};
