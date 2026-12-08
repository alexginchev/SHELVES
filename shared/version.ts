import packageInfo from "../package.json" with { type: "json" };
import history from "../releases.json" with { type: "json" };

export const appVersion = packageInfo.version;
export const releases = history;
export const currentRelease = releases[0];
