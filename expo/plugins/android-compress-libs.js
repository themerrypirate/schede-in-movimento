const { withGradleProperties } = require("expo/config-plugins");

const KEY = "expo.useLegacyPackaging";

/** Native libraries are compressed in the APK: about 17 MB less to download, about 8 MB more once installed, since Android unpacks them. */
module.exports = function withCompressedLibs(config) {
  return withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter((i) => !(i.type === "property" && i.key === KEY));
    config.modResults.push({ type: "property", key: KEY, value: "true" });
    return config;
  });
};
