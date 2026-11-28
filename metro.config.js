const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Drizzle migration dosyaları .sql olarak import edilir; Metro bunları kaynak dosya görmeli.
config.resolver.sourceExts.push('sql');

module.exports = config;
