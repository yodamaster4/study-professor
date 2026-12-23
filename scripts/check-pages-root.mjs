import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

function hashFile(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

const root = process.cwd();
const dist = join(root, "dist");
const required = ["index.html", "sw.js", "manifest.webmanifest", ".nojekyll"];

for (const file of required) {
  if (!existsSync(join(dist, file))) throw new Error(`dist is missing ${file}`);
  if (!existsSync(join(root, file))) {
    throw new Error(`GitHub Pages root is missing ${file}. Run npm run publish:pages and commit the result.`);
  }
}

const distFiles = walk(dist).filter((file) => !file.endsWith(".map"));
for (const file of distFiles) {
  const rel = relative(dist, file).split("\\").join("/");
  const published = join(root, rel);
  if (!existsSync(published)) {
    throw new Error(`GitHub Pages root is missing ${rel}. Run npm run publish:pages and commit the result.`);
  }
  if (hashFile(file) !== hashFile(published)) {
    throw new Error(`GitHub Pages root ${rel} does not match dist. Run npm run publish:pages and commit the result.`);
  }
}

const index = readFileSync(join(root, "index.html"), "utf8");
if (index.includes("/src/main.tsx") || index.includes("index.src.html")) {
  throw new Error("Published index.html still points at the Vite source instead of the production bundle");
}
if (!index.includes("assets/") || !index.includes("serviceWorker")) {
  throw new Error("Published index.html is missing the production bundle or service worker registration");
}
if (!existsSync(join(root, "sw.js"))) throw new Error("Published sw.js is missing");
if (!existsSync(join(root, "icons/icon-192.png"))) throw new Error("Published icons are missing");
if (!existsSync(join(root, "icons/apple-touch-icon.png"))) throw new Error("Published apple touch icon is missing");
if (!existsSync(join(root, "sounds/correct.wav"))) throw new Error("Published correct answer sound is missing");
if (!existsSync(join(root, "sounds/wrong.wav"))) throw new Error("Published wrong answer sound is missing");

console.log("pages root matches dist");
