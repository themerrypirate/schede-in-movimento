const { withAppBuildGradle, withGradleProperties } = require("expo/config-plugins");

const MARK = "// android-apk-per-cpu";
const KEY = "reactNativeArchitectures";

/**
 * One APK per kind of processor instead of one with the parts for all: app-arm64-v8a-release.apk for today's phones,
 * app-armeabi-v7a-release.apk for old ones. For an emulator, build with -PreactNativeArchitectures=x86_64.
 */
module.exports = function withApkPerCpu(config) {
  config = withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter((i) => !(i.type === "property" && i.key === KEY));
    config.modResults.push({ type: "property", key: KEY, value: "arm64-v8a,armeabi-v7a" });
    return config;
  });
  return withAppBuildGradle(config, (config) => {
    if (config.modResults.contents.includes(MARK)) return config;
    config.modResults.contents += `
${MARK}
android.splits.abi {
    enable true
    reset()
    include(*(findProperty('${KEY}').split(',')*.trim()))
    universalApk false
}
`;
    return config;
  });
};
