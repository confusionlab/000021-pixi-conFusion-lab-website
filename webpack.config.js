const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const webpack = require('webpack');
const TerserPlugin = require('terser-webpack-plugin');
const glob = require('glob');
const fs = require('fs');

module.exports = (env, argv) => {
  const mode = argv.mode || process.env.NODE_ENV || 'development';
  const isProd = mode === 'production';

  // Read build configuration from build.config.json
  let buildConfig = { scenes: { include: [], exclude: [] } };
  const configPath = path.join(__dirname, 'build.config.json');
  if (fs.existsSync(configPath)) {
    try {
      buildConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (e) {
      console.warn('⚠️ Failed to parse build.config.json, building all scenes');
    }
  }

  // Build a multi-entry map from src/scenes/*.ts (used for production output only)
  let sceneEntryFiles = glob.sync(path.join(__dirname, 'src/scenes/*.ts'));
  
  // Filter based on build.config.json
  const { include, exclude } = buildConfig.scenes;
  
  if (include && include.length > 0) {
    // If include list is specified, only build those scenes
    sceneEntryFiles = sceneEntryFiles.filter(filePathAbs => {
      const name = path.basename(filePathAbs, path.extname(filePathAbs));
      return include.includes(name);
    });
    console.log(`🎯 Building scenes from include list: ${include.join(', ')}`);
  } else if (exclude && exclude.length > 0) {
    // If exclude list is specified, build all except those
    sceneEntryFiles = sceneEntryFiles.filter(filePathAbs => {
      const name = path.basename(filePathAbs, path.extname(filePathAbs));
      return !exclude.includes(name);
    });
    const builtScenes = sceneEntryFiles.map(f => path.basename(f, path.extname(f)));
    console.log(`🎯 Building all scenes except: ${exclude.join(', ')}`);
    console.log(`📦 Scenes to build: ${builtScenes.join(', ')}`);
  } else {
    // No filters, build all
    console.log(`🎯 Building all scenes (${sceneEntryFiles.length} total)`);
  }
  
  const entry = sceneEntryFiles.reduce((acc, filePathAbs) => {
    const name = path.basename(filePathAbs, path.extname(filePathAbs));
    acc[name] = filePathAbs; // absolute path for reliability
    return acc;
  }, {});

  return {
    mode,
    target: ['web', 'es2020'],
    // In development, use a single dev loader entry that selects scene via ?scene=
    // In production, build every scene file into its own output JS bundle
    entry: !isProd
      ? { dev: path.join(__dirname, 'src/dev/devLoader.ts') }
      : (Object.keys(entry).length > 0 ? entry : { homeScene: './src/scenes/landingPageScene.ts' }),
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
      // Output files as [name].js; e.g., homeScene.js, aboutScene.js
      filename: '[name].js',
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
                  // Keep console logs in production to aid diagnostics
                  drop_console: false,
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
        __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
        __BUILD_VERSION__: JSON.stringify(require('./package.json').version),
        __GIT_COMMIT__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA || 'local'),
        __VERCEL_ENV__: JSON.stringify(process.env.VERCEL_ENV || 'development'),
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
      // Development HTML for local testing only
      ...(!isProd
        ? [
            new HtmlWebpackPlugin({
              template: 'index.html',
              scriptLoading: 'module',
              chunks: ['dev'],
            }),
          ]
        : []),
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
