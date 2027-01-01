const path = require("path");
const { withAndroidManifest, withAppBuildGradle } = require("expo/config-plugins");

const MARK = "// android-no-google";

/**
 * Leaves out of the Android app Google's closed libraries, which come along with expo-notifications (push messages,
 * through Firebase) and expo-application (Play Store install referrer). Forge uses neither: its notifications are
 * scheduled on the phone. The code that would call them stays in those packages and is never reached.
 */
module.exports = function withoutGoogle(config) {
  config = withAppBuildGradle(config, (config) => {
    if (config.modResults.contents.includes(MARK)) return config;
    const rules = path.posix.join("..", "..", "plugins", "android-no-google.pro");
    config.modResults.contents += `
${MARK}
configurations.configureEach {
    exclude group: 'com.google.firebase'
    exclude group: 'com.google.android.gms'
    exclude group: 'com.google.android.datatransport'
    exclude group: 'com.android.installreferrer'
}
android.buildTypes.release.proguardFile file('${rules}')
`;
    return config;
  });
  return withAndroidManifest(config, (config) => {
    const { manifest } = config.modResults;
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
    const app = manifest.application[0];
    const name = "expo.modules.notifications.service.ExpoFirebaseMessagingService";
    app.service = (app.service ?? []).filter((s) => s.$["android:name"] !== name);
    app.service.push({ $: { "android:name": name, "tools:node": "remove" } });
    return config;
  });
};
