#!/usr/bin/env node
/**
 * Kinetic UI's MCP server over stdio: the same answers as https://www.kinetic-ui.com/mcp, from
 * catalog/catalog.json, with nothing to install and nothing sent over the network.
 *
 *   node bin/kinetic-ui-mcp.mjs [--catalog path/to/catalog.json]
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { createHandler } from "../server/core.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const i = process.argv.indexOf("--catalog");
const catalogPath = i > 0 && process.argv[i + 1] ? resolve(process.argv[i + 1]) : resolve(here, "../catalog/catalog.json");
const handle = createHandler(JSON.parse(readFileSync(catalogPath, "utf8")));

const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");
createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  let body;
  try {
    body = JSON.parse(line);
  } catch {
    send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  const answers = (Array.isArray(body) ? body : [body]).map((m) => handle(m)).filter((a) => a !== null);
  if (answers.length) send(Array.isArray(body) ? answers : answers[0]);
});
process.stderr.write(`[kinetic-ui mcp] Serving ${catalogPath}\n`);
