// @id 1V03AnlX69mhpML5Bf6IpT
import { readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const localRequire = createRequire(import.meta.url);
const renderers = new Map();
const cacheDigestPattern = /^[0-9a-f]{64}$/;

/** Resolve the optional renderer from its exact signed cache root or local runtime. */
function getRendererSource(runtimeRoot) {
  if (runtimeRoot === undefined) {
    return {
      key: "local",
      entry: localRequire.resolve("mathjax-node"),
    };
  }

  if (typeof runtimeRoot !== "string" || !path.win32.isAbsolute(runtimeRoot) ||
      runtimeRoot !== path.win32.normalize(runtimeRoot)) {
    throw new Error("invalid runtime root");
  }

  const localAppData = process.env.LOCALAPPDATA;
  const digest = path.win32.basename(runtimeRoot);
  if (!localAppData || !cacheDigestPattern.test(digest)) {
    throw new Error("invalid runtime root");
  }

  const expectedRoot = path.win32.resolve(
    localAppData,
    "FastGoTo",
    "RuntimeComponents",
    "Formula",
    digest,
  );
  if (runtimeRoot.toLowerCase() !== expectedRoot.toLowerCase()) {
    throw new Error("invalid runtime root");
  }

  const entry = path.win32.join(runtimeRoot, "node_modules", "mathjax-node", "lib", "main.js");
  return {
    key: runtimeRoot.toLowerCase(),
    entry,
  };
}

/** Use modern fs constants when loading the pinned Formula dependency. */
function loadRenderer(entry) {
  const requireFromEntry = createRequire(entry);
  const jsdomEntry = requireFromEntry.resolve("jsdom");
  const pnFsUrl = pathToFileURL(createRequire(jsdomEntry).resolve("pn/fs")).href;
  const hooks = registerHooks({
    load(url, context, nextLoad) {
      const result = nextLoad(url, context);
      if (url !== pnFsUrl) return result;

      const source = result.source ?? readFileSync(new URL(url), "utf8");
      return {
        ...result,
        source: source.toString().replace(/\bfs\.(F_OK|R_OK|W_OK|X_OK)\b/g, "fs.constants.$1"),
      };
    },
  });
  try {
    return requireFromEntry(entry);
  } finally {
    hooks.deregister();
  }
}

/** Load and configure one MathJax instance for this runtime root. */
function getMathJax(runtimeRoot) {
  const source = getRendererSource(runtimeRoot);
  let mjAPI = renderers.get(source.key);
  if (mjAPI) return mjAPI;

  mjAPI = loadRenderer(source.entry);
  mjAPI.config({
    displayMessages: false,
    displayErrors: false,
    MathJax: {
      extensions: ['Safe.js'],
      // Formula input is for local typesetting, not navigation or extension loading.
      Safe: {
        allow: {URLs: 'none', classes: 'all', cssIDs: 'all', styles: 'all', require: 'none'},
      },
      SVG: {
        font: "Gyre-Termes"
      }
    }
  });
  mjAPI.start();
  renderers.set(source.key, mjAPI);
  return mjAPI;
}

export function main({id, data, context}) {
  let mjAPI;
  try {
    mjAPI = getMathJax(data.runtimeRoot);
  } catch {
    return Promise.resolve({ok: false, msg: "Formula renderer is unavailable."});
  }

  return new Promise((resolve) => {
    try {
      mjAPI.typeset({
        math: data.math,
        format: "inline-TeX",
        svg:true,
      }, function (result) {
        let svg = result?.svg;
        if (result?.errors?.length || typeof svg !== "string" || !svg.includes("<svg")) {
          resolve({ok: false, msg: "Formula rendering failed."});
          return;
        }

        const regexPattern = /(fill|stroke)\s*=\s*["'](currentColor)["']/gi;
        const replacement = `$1="${data.color||'#a49d91'}"`;
        svg = svg.replace(regexPattern, replacement);
        if (svg.includes('You can\'t use') || svg.includes('Extra open brace')) {
          resolve({ok: false, msg: "Formula rendering failed."});
          return;
        }

        try {
          f.fs.writeFileSync(data.file, svg);
        } catch {
          resolve({ok: false, msg: "Formula rendering failed."});
          return;
        }
        resolve({ok: true});
      });
    } catch {
      resolve({ok: false, msg: "Formula rendering failed."});
    }
  });
}
