import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const dist = join(root, "dist");
const files = ["index.html", "sw.js", "manifest.webmanifest", ".nojekyll"];
const dirs = ["assets", "icons", "sounds"];

for (const file of files) {
  const from = join(dist, file);
  if (!existsSync(from)) throw new Error(`dist is missing ${file}`);
  cpSync(from, join(root, file));
}

for (const dir of dirs) {
  const from = join(dist, dir);
  if (!existsSync(from)) throw new Error(`dist is missing ${dir}/`);
  rmSync(join(root, dir), { recursive: true, force: true });
  cpSync(from, join(root, dir), { recursive: true });
}

console.log("published dist to repository root for GitHub Pages");
