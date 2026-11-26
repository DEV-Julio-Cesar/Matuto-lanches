const {
  withAndroidManifest,
  withAndroidColors,
  withProjectBuildGradle,
} = require('expo/config-plugins');
const { readFileSync } = require('node:fs');
const path = require('node:path');
module.exports = function withMatutoAndroid(config) {
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const app = manifest.application[0];
    // O servidor da loja usa HTTP na rede local nesta versão de teste.
    app.$['android:usesCleartextTraffic'] = 'true';
    app.$['android:allowBackup'] = 'false';
    const unnecessary = [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ];
    manifest['uses-permission'] = (manifest['uses-permission'] || []).filter(
      (p) => !unnecessary.includes(p.$['android:name']),
    );
    return mod;
  });
  config = withProjectBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('MATUTO_ANDROID_COMPAT'))
      mod.modResults.contents +=
        '\n' + readFileSync(path.join(__dirname, 'android-compat.gradle'), 'utf8');
    return mod;
  });
  return withAndroidColors(config, (mod) => {
    for (const [name, value] of Object.entries({
      splashscreen_background: '#F7F0E5',
      colorPrimary: '#82502E',
    })) {
      const colors = mod.modResults.resources.color || [];
      const current = colors.find((c) => c.$.name === name);
      if (current) current._ = value;
      else colors.push({ $: { name }, _: value });
      mod.modResults.resources.color = colors;
    }
    return mod;
  });
};
