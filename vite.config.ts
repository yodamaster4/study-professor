import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const SOURCE_HTML = "index.src.html";

function sourceHtml(): Plugin {
  return {
    name: "master-study-source-html",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? "";
        if (url === "/" || url === "/index.html" || url.startsWith("/index.html?")) {
          req.url = "/" + SOURCE_HTML + (url.includes("?") ? url.slice(url.indexOf("?")) : "");
        }
        next();
      });
    },
    generateBundle(_options, bundle) {
      const html = bundle[SOURCE_HTML];
      if (html && html.type === "asset") {
        html.fileName = "index.html";
        delete bundle[SOURCE_HTML];
        bundle["index.html"] = html;
      }
    },
    closeBundle() {
      const dist = join(process.cwd(), "dist");
      const from = join(dist, SOURCE_HTML);
      const to = join(dist, "index.html");
      if (existsSync(from)) renameSync(from, to);
    },
  };
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

function serviceWorker(): Plugin {
  return {
    name: "master-study-sw",
    apply: "build",
    closeBundle() {
      const dist = join(process.cwd(), "dist");
      const files = walk(dist).filter((file) => !file.endsWith("sw.js") && !file.endsWith(".map"));
      const assets = ["./"].concat(files.map((file) => "./" + relative(dist, file).split("\\").join("/")));
      const hash = createHash("sha256");
      hash.update(assets.join("\n"));
      for (const file of files) {
        hash.update(relative(dist, file).split("\\").join("/"));
        hash.update(readFileSync(file));
      }
      const cache = `master-study-v3-${hash.digest("hex").slice(0, 12)}`;
      const source = `// Master Study service worker. Precaches the app and serves it cache-first so it works offline.
const CACHE = ${JSON.stringify(cache)};
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map((asset) => new Request(asset, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("master-study-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => (request.mode === "navigate" ? caches.match("./index.html") : Response.error()));
    })
  );
});
`;
      writeFileSync(join(dist, "sw.js"), source);
      const indexPath = join(dist, "index.html");
      const index = readFileSync(indexPath, "utf8");
      if (!index.includes("serviceWorker")) {
        throw new Error("index.html is missing service worker registration");
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), sourceHtml(), serviceWorker()],
  appType: "spa",
  build: {
    outDir: "dist",
    sourcemap: false,
    assetsDir: "assets",
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      input: resolve(process.cwd(), SOURCE_HTML),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
