const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/** Identify the game for Android's game-specific behavior, including large-screen orientation. */
module.exports = function withAndroidGameCategory(config) {
  return withAndroidManifest(config, (androidConfig) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(androidConfig.modResults);
    application.$['android:appCategory'] = 'game';
    return androidConfig;
  });
};
