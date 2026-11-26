const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');
const config = getDefaultConfig(__dirname);
config.watchFolders = [
  path.resolve(__dirname, '../packages/core'),
  path.resolve(__dirname, '../node_modules'),
];
config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, 'node_modules'),
  path.resolve(__dirname, '../node_modules'),
];
config.maxWorkers = 2;
module.exports = config;
