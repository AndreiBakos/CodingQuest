// Enable package exports resolution and ensure Metro picks the React Native
// entry points for dependencies that define a "react-native" condition
// (e.g., @firebase/auth exposes getReactNativePersistence there).
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('metro-config').MetroConfig} */
module.exports = (() => {
  const config = getDefaultConfig(__dirname);

  config.resolver.unstable_enablePackageExports = true;
  config.resolver.unstable_conditionNames = [
    'react-native',
    'browser',
    'require',
    'import',
    'default',
  ];

  return config;
})();
