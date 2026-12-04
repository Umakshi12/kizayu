// react-native-health-connect 5.x needs the permission launcher registered on the main activity.
// The library's own plugin only handles the manifest, so this adds the two lines to MainActivity.
const { withMainActivity } = require("@expo/config-plugins");

const IMPORT = "import dev.matinzd.healthconnect.permissions.HealthConnectPermissionDelegate";
const CALL = "HealthConnectPermissionDelegate.setPermissionDelegate(this)";

module.exports = function withHealthConnectDelegate(config) {
  return withMainActivity(config, cfg => {
    let src = cfg.modResults.contents;
    if (cfg.modResults.language !== "kt") throw new Error("withHealthConnectDelegate expects a Kotlin MainActivity");
    if (!src.includes(IMPORT)) src = src.replace(/(package [^\n]+\n)/, `$1\n${IMPORT}\n`);
    if (!src.includes(CALL)) {
      if (!/super\.onCreate\([^)]*\)/.test(src)) throw new Error("withHealthConnectDelegate: couldn't find super.onCreate in MainActivity");
      src = src.replace(/(super\.onCreate\([^)]*\)[^\n]*\n)/, `$1    ${CALL}\n`);
    }
    cfg.modResults.contents = src;
    return cfg;
  });
};
