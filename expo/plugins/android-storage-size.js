const { withGradleProperties } = require("expo/config-plugins");

const KEY = "AsyncStorage_db_size_in_MB";

/** AsyncStorage stops at 6 MB in all on Android unless this property raises it; a trainer's clients can need more. */
module.exports = function withStorageSize(config) {
  return withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter((i) => !(i.type === "property" && i.key === KEY));
    config.modResults.push({ type: "property", key: KEY, value: "200" });
    return config;
  });
};
