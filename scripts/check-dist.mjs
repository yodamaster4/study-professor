import { readFileSync, existsSync } from "node:fs";

const sw = readFileSync("dist/sw.js", "utf8");
const index = readFileSync("dist/index.html", "utf8");
if (!sw.includes("master-study-v3-")) throw new Error("service worker cache was not bumped to v3");
if (sw.includes("master-study-088ba64bc1")) throw new Error("service worker still uses the previous cache");
if (!sw.includes("./index.html") && !sw.includes("\"index.html\"")) throw new Error("service worker is missing index.html");
if (!existsSync("dist/manifest.webmanifest")) throw new Error("manifest missing from the build");
if (!existsSync("dist/icons/apple-touch-icon.png")) throw new Error("apple touch icon missing from the build");
if (!index.includes("Master Study")) throw new Error("built index is missing the app title");
const bundleName = index.match(/assets\/[^"]+\.js/)?.[0];
if (!bundleName) throw new Error("built index has no script bundle");
const bundle = readFileSync("dist/" + bundleName, "utf8");
if (!bundle.includes("SO-DIMM")) throw new Error("study content is missing from the bundle");
if (!bundle.includes("master-study-shane-v3")) throw new Error("v3 storage key is missing from the bundle");
console.log("dist ok", sw.match(/master-study-v3-[a-f0-9]+/)?.[0]);
