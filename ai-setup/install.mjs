#!/usr/bin/env node
/**
 * Puts Kinetic UI's AI setup into a repo: one AGENTS.md every tool reads, a rule file for each
 * tool that points back to it, and the MCP connection for the tools that take one.
 *
 *   node ai-setup/install.mjs <repo> [options]
 *
 * Options:
 *   --package <name>   The UI package the repo imports (default @kinetic-ds/react).
 *   --docs <url>       Where the component docs live (default https://www.kinetic-ui.com/docs/).
 *   --url <url>        Connect tools to this hosted MCP server (default https://www.kinetic-ui.com/mcp).
 *   --local            Run the free MCP server inside the repo, from .kinetic-ui/, instead of over
 *                      the network. Same answers, works offline.
 *   --force            Replace files that are already there (otherwise they're left alone).
 *
 * Nothing is installed from npm and nothing leaves the machine. No package registry is involved.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..");
const argv = process.argv.slice(2);
const target = argv[0] && !argv[0].startsWith("--") ? resolve(argv[0]) : null;
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : fallback;
};
const flag = (name) => argv.includes(`--${name}`);

if (!target || !existsSync(target)) {
  console.error("Usage: node ai-setup/install.mjs <repo> [--package @client/kinetic-ui] [--local] [--force]");
  process.exit(1);
}

const local = flag("local");
const PACKAGE = opt("package", "@kinetic-ds/react");
const DOCS = opt("docs", "https://www.kinetic-ui.com/docs/");
const URL_ = opt("url", "https://www.kinetic-ui.com/mcp");
const force = flag("force");
const REGISTRY = local ? ".kinetic-ui/llms.txt" : "https://www.kinetic-ui.com/docs/llms.txt";
const vars = {
  PACKAGE,
  DOCS,
  REGISTRY,
  LLMS_URL: local ? `${DOCS.replace(/\/$/, "")}/llms.txt` : "https://www.kinetic-ui.com/docs/llms.txt",
  MCP_LABEL: local ? "runs locally from `.kinetic-ui/mcp-stdio.mjs` (nothing to install)" : URL_,
};

const written = [];
const skipped = [];
function put(rel, text) {
  const file = join(target, rel);
  if (existsSync(file) && !force) {
    skipped.push(rel);
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  written.push(rel);
}

// 1. Rule files, with this repo's package and docs filled in.
const templateDir = join(here, "template");
const walk = (dir) =>
  readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
for (const file of walk(templateDir)) {
  const text = readFileSync(file, "utf8").replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] ?? m);
  put(relative(templateDir, file), text);
}

// 2. MCP connection, in each tool's own format.
const stdio = { command: "node", args: [".kinetic-ui/mcp-stdio.mjs"] };
const json = (o) => JSON.stringify(o, null, 2) + "\n";
put(".mcp.json", json({ mcpServers: { "kinetic-ui": local ? stdio : { type: "http", url: URL_ } } }));
put(".cursor/mcp.json", json({ mcpServers: { "kinetic-ui": local ? stdio : { url: URL_ } } }));
put(
  ".vscode/mcp.json",
  json({
    servers: {
      "kinetic-ui": local
        ? { type: "stdio", command: "node", args: ["${workspaceFolder}/.kinetic-ui/mcp-stdio.mjs"] }
        : { type: "http", url: URL_ },
    },
  }),
);
put(".gemini/settings.json", json({ mcpServers: { "kinetic-ui": local ? stdio : { httpUrl: URL_ } } }));
put(
  ".codex/config.toml",
  local
    ? `[mcp_servers.kinetic-ui]\ncommand = "node"\nargs = [".kinetic-ui/mcp-stdio.mjs"]\n`
    : `[mcp_servers.kinetic-ui]\nurl = "${URL_}"\n`,
);

// 3. --local: run the free server from inside the repo instead of over the network.
if (local) {
  const kit = join(target, ".kinetic-ui");
  mkdirSync(kit, { recursive: true });
  copyFileSync(join(repoRoot, "server/core.mjs"), join(kit, "core.mjs"));
  copyFileSync(join(repoRoot, "catalog/catalog.json"), join(kit, "catalog.json"));
  copyFileSync(join(repoRoot, "catalog/llms.txt"), join(kit, "llms.txt"));
  writeFileSync(
    join(kit, "mcp-stdio.mjs"),
    readFileSync(join(repoRoot, "bin/kinetic-ui-mcp.mjs"), "utf8")
      .replace('"../server/core.mjs"', '"./core.mjs"')
      .replace('"../catalog/catalog.json"', '"./catalog.json"'),
  );
  written.push(".kinetic-ui/core.mjs", ".kinetic-ui/mcp-stdio.mjs", ".kinetic-ui/catalog.json", ".kinetic-ui/llms.txt");
}

console.log(`Kinetic UI AI setup in ${target}`);
for (const f of written) console.log(`  wrote   ${f}`);
for (const f of skipped) console.log(`  kept    ${f} (already there; --force replaces it)`);
const windsurf = local ? { command: "node", args: [join(target, ".kinetic-ui/mcp-stdio.mjs")] } : { serverUrl: URL_ };
console.log(`
Windsurf keeps MCP servers per user, not per repo. Add this under "mcpServers" in
~/.codeium/windsurf/mcp_config.json:
  "kinetic-ui": ${JSON.stringify(windsurf)}

Lovable and v0 take their instructions in the tool itself: paste lovable-project-knowledge.md
or v0-project-instructions.md there.`);
