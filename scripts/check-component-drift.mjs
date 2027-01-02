#!/usr/bin/env node
// Fails when the free component list differs between the MCP catalog, the README,
// the docs, the agent skill and the root exports of @kinetic-ds/react.
// No dependencies. By default it reads the latest published package from npm.
//   node scripts/check-component-drift.mjs
//   node scripts/check-component-drift.mjs --package /path/to/unpacked/@kinetic-ds/react
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, posix, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(resolve(root, f), "utf8");
const errors = [];
const fail = (message) => errors.push(message);
let summary = "";

async function registryFetch(url) {
  const r = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(url + " returned HTTP " + r.status);
  return r;
}

function readTar(buf) {
  const files = new Map();
  const str = (b) => {
    const end = b.indexOf(0);
    return b.subarray(0, end < 0 ? b.length : end).toString("utf8");
  };
  let longName = null;
  let paxName = null;
  for (let off = 0; off + 512 <= buf.length; ) {
    const h = buf.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const size = parseInt(str(h.subarray(124, 136)).trim() || "0", 8);
    if (!Number.isFinite(size) || size < 0) throw new Error("Invalid size in the npm package archive");
    const type = h[156] === 0 ? "0" : String.fromCharCode(h[156]);
    const data = buf.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === "x") {
      const m = data.toString("utf8").match(/(?:^|\n)\d+ path=([^\n]*)\n/);
      if (m) paxName = m[1];
      continue;
    }
    if (type === "g") continue;
    if (type === "L") {
      longName = str(data);
      continue;
    }
    const prefix = str(h.subarray(345, 500));
    let name = str(h.subarray(0, 100));
    if (prefix && str(h.subarray(257, 262)) === "ustar") name = prefix + "/" + name;
    name = paxName || longName || name;
    paxName = null;
    longName = null;
    if (type === "0" && name.startsWith("package/")) {
      files.set(posix.normalize(name.slice("package/".length)), data);
    }
  }
  return {
    has: (p) => files.has(p),
    text: (p) => {
      if (!files.has(p)) throw new Error("Package file not found: " + p);
      return files.get(p).toString("utf8");
    },
  };
}

async function loadPackage() {
  const args = process.argv.slice(2);
  let dir = process.env.KINETIC_REACT_PACKAGE || null;
  if (args.length) {
    if (args.length !== 2 || args[0] !== "--package") {
      throw new Error("Usage: node scripts/check-component-drift.mjs [--package <directory>]");
    }
    dir = args[1];
  }
  if (dir) {
    const base = resolve(dir);
    return {
      source: "local package",
      has: (p) => {
        const f = resolve(base, p);
        return f.startsWith(base + sep) && existsSync(f) && statSync(f).isFile();
      },
      text: (p) => readFileSync(resolve(base, p), "utf8"),
    };
  }
  const meta = await (await registryFetch("https://registry.npmjs.org/@kinetic-ds%2Freact/latest")).json();
  const tar = Buffer.from(await (await registryFetch(meta.dist.tarball)).arrayBuffer());
  const integrity = meta.dist.integrity || "";
  let valid;
  if (integrity.startsWith("sha512-")) {
    valid = "sha512-" + createHash("sha512").update(tar).digest("base64") === integrity;
  } else {
    valid = createHash("sha1").update(tar).digest("hex") === meta.dist.shasum;
  }
  if (!valid) throw new Error("The downloaded @kinetic-ds/react package failed its integrity check");
  const pkg = readTar(gunzipSync(tar));
  const bundled = JSON.parse(pkg.text("package.json"));
  if (bundled.version !== meta.version) {
    throw new Error("The downloaded package version does not match the registry");
  }
  return { ...pkg, source: "npm latest" };
}

function pick(entry) {
  if (typeof entry === "string") return entry;
  if (!entry || typeof entry !== "object") return null;
  for (const key of ["import", "default", "module"]) {
    const found = pick(entry[key]);
    if (found) return found;
  }
  return null;
}

// The package imports CSS, so it can't run in plain Node. Read the compiled ES modules instead.
function rootExports(pkg, manifest) {
  const e = manifest.exports;
  const entry = pick(e && typeof e === "object" && "." in e ? e["."] : e) || manifest.module;
  if (!entry) throw new Error("@kinetic-ds/react has no ES module entry");
  const start = posix.normalize(entry.replace(/^\.\//, ""));
  const cache = new Map();
  const visiting = new Set();
  const folders = new Set();

  const resolveModule = (from, spec) => {
    const base = posix.normalize(posix.join(posix.dirname(from), spec));
    const found = [base, base + ".js", base + "/index.js"].find((p) => pkg.has(p));
    if (!found) throw new Error("Cannot resolve " + spec + " from " + from);
    return found;
  };

  const visit = (file) => {
    if (cache.has(file)) return cache.get(file);
    if (visiting.has(file)) throw new Error("Circular re-export at " + file);
    visiting.add(file);

    // Marketing sections and templates are additional exports, outside the component catalog.
    const folder = file.match(/(?:^|\/)components\/([^/]+)\/([^/]+)\/.+/);
    if (folder && folder[1] !== "marketing" && folder[1] !== "templates") {
      folders.add(folder[1] + "/" + folder[2]);
    }

    const text = pkg
      .text(file)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/[^\n]*/gm, "");
    const out = new Map();
    const stars = [];

    for (const m of text.matchAll(/^\s*export\s*\{([^}]*)\}(?:\s*from\s*['"]([^'"]+)['"])?/gm)) {
      const spec = m[2];
      const target = spec && spec.startsWith(".") ? visit(resolveModule(file, spec)) : null;
      for (const raw of m[1].split(",")) {
        const part = raw.trim();
        if (!part || /^type\s/.test(part)) continue;
        const [local, exported = local] = part.split(/\s+as\s+/).map((s) => s.trim());
        if (target) {
          if (!target.has(local)) {
            throw new Error(file + " re-exports " + local + ", which " + spec + " does not export");
          }
          out.set(exported, target.get(local));
        } else {
          out.set(exported, file);
        }
      }
    }
    for (const m of text.matchAll(/^\s*export\s*\*\s*(?:as\s+([\w$]+)\s*)?from\s*['"]([^'"]+)['"]/gm)) {
      if (!m[2].startsWith(".")) {
        throw new Error(file + " re-exports everything from external module " + m[2]);
      }
      const target = visit(resolveModule(file, m[2]));
      if (m[1]) out.set(m[1], file);
      else stars.push(target);
    }
    for (const m of text.matchAll(/^\s*export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([\w$]+)/gm)) {
      out.set(m[1], file);
    }

    // Named exports take priority over star exports. Ambiguous star names are not exported.
    const inherited = new Map();
    for (const star of stars) {
      for (const [name, origin] of star) {
        if (name === "default" || out.has(name)) continue;
        if (!inherited.has(name)) inherited.set(name, origin);
        else if (inherited.get(name) !== origin) inherited.set(name, null);
      }
    }
    for (const [name, origin] of inherited) if (origin) out.set(name, origin);

    visiting.delete(file);
    cache.set(file, out);
    return out;
  };

  const exports = visit(start);
  const components = [];
  for (const folder of folders) {
    const name = folder.split("/")[1];
    if (exports.has(name)) components.push(name);
    else fail("Package component folder " + folder + " has no root export named " + name);
  }
  return { exports, components };
}

function unique(label, names) {
  if (!Array.isArray(names) || names.length === 0) {
    fail(label + ": no components found");
    return [];
  }
  const seen = new Set();
  for (const n of names) {
    if (typeof n !== "string" || !n) fail(label + ": invalid component name " + JSON.stringify(n));
    else if (seen.has(n)) fail(label + ": duplicate component " + n);
    seen.add(n);
  }
  return names;
}

function compare(label, actual, expected) {
  const a = new Set(unique(label, actual));
  const b = new Set(expected);
  const missing = [...b].filter((n) => !a.has(n)).sort();
  const extra = [...a].filter((n) => !b.has(n)).sort();
  if (missing.length || extra.length) {
    const parts = [];
    if (missing.length) parts.push("missing " + missing.join(", "));
    if (extra.length) parts.push("not exported as free components by @kinetic-ds/react: " + extra.join(", "));
    fail(label + " (" + a.size + "): " + parts.join("; "));
  }
}

function section(text, heading) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l === heading || l.startsWith(heading + " ("));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && /^##\s/.test(l));
  return lines.slice(start, end < 0 ? lines.length : end).join("\n");
}

function checkCounts(label, text, count, required = true) {
  const matches = [...text.matchAll(/\b(\d+)\s+(?:(?:free|Kinetic UI|available)\s+)*components\b/gi)];
  if (required && matches.length === 0) fail(label + ": component count not found");
  for (const m of matches) {
    if (Number(m[1]) !== count) fail(label + ": says " + m[1] + " components, expected " + count);
  }
}

async function main() {
  const pkg = await loadPackage();
  const manifest = JSON.parse(pkg.text("package.json"));
  if (manifest.name !== "@kinetic-ds/react") {
    throw new Error("Expected @kinetic-ds/react, got " + manifest.name);
  }
  const { exports, components } = rootExports(pkg, manifest);
  unique("@kinetic-ds/react root", components);

  const catalog = JSON.parse(read("catalog/catalog.json"));
  const { createHandler } = await import(pathToFileURL(resolve(root, "server/core.mjs")).href);
  const handler = createHandler(catalog);
  const response = handler({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "list_components", arguments: {} },
  });
  const served = response?.result?.content?.[0]?.text;
  if (typeof served !== "string") throw new Error("The MCP server's list_components tool returned no text");
  const mcp = [];
  for (const line of served.split(/\r?\n/).filter(Boolean)) {
    const m = line.match(/^- (\S+) \([^)]*\):/);
    if (m) mcp.push(m[1]);
    else fail("MCP list_components: unrecognized line: " + line);
  }
  compare("MCP list_components", mcp, components);

  const docs = JSON.parse(read("catalog/components.json"));
  for (const [label, d] of [["catalog/catalog.json", catalog], ["catalog/components.json", docs]]) {
    compare(label, d.components.map((c) => c.name), components);
    for (const key of ["count", "componentCount"]) {
      if (key in d && d[key] !== components.length) {
        fail(label + ": " + key + " is " + d[key] + ", expected " + components.length);
      }
    }
  }

  const llms = read("catalog/llms.txt");
  const llmsSection = section(llms, "## Components");
  if (!llmsSection) fail("catalog/llms.txt: Components section not found");
  else {
    const names = [];
    for (const line of llmsSection.split("\n").slice(1)) {
      if (!line.trim()) continue;
      const m = line.match(/^- \[([^\]]+)\]\(/);
      if (m) names.push(m[1]);
      else fail("catalog/llms.txt: unrecognized component line: " + line.trim());
    }
    compare("catalog/llms.txt", names, components);
    checkCounts("catalog/llms.txt", llms.replace(/^## Components \((\d+)\)\s*$/m, "$1 components"), components.length);
  }

  checkCounts("README.md", read("README.md"), components.length);
  checkCounts("server.json", read("server.json"), components.length, false);

  const skill = read("skills/kinetic-ui-free/SKILL.md");
  checkCounts("skills/kinetic-ui-free/SKILL.md", skill, components.length);
  const skillSection = section(skill, "## Free components");
  if (!skillSection) fail("skills/kinetic-ui-free/SKILL.md: Free components section not found");
  else {
    const names = [...skillSection.matchAll(/`([A-Z][A-Za-z0-9]*)`/g)].map((m) => m[1]);
    compare("skills/kinetic-ui-free/SKILL.md", names, components);
  }

  summary =
    "Component drift check passed: " + components.length +
    " free components agree across the MCP server, docs, README, skill and @kinetic-ds/react " +
    manifest.version + " (" + pkg.source + ").";
}

try {
  await main();
} catch (e) {
  fail(e.message || String(e));
}

if (errors.length) {
  console.error("Component drift check failed:\n" + errors.map((e) => "- " + e).join("\n"));
  process.exitCode = 1;
} else {
  console.log(summary);
}
