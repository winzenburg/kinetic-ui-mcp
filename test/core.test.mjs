// node --test server/mcp/  (no dependencies)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createHandler } from "../server/core.mjs";

const catalog = JSON.parse(readFileSync(new URL("../catalog/catalog.json", import.meta.url), "utf8"));
const rpc = createHandler(catalog);
const call = (name, args = {}) =>
  rpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }).result;

test("initialize agrees on a protocol version and names the server", () => {
  const r = rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }).result;
  assert.equal(r.protocolVersion, "2025-06-18");
  assert.equal(r.serverInfo.name, "kinetic-ui");
  assert.ok(r.capabilities.tools);
  const fallback = rpc({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } });
  assert.equal(fallback.result.protocolVersion, "2025-11-25");
});

test("notifications get no answer; unknown methods and tools get errors", () => {
  assert.equal(rpc({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.equal(rpc({ jsonrpc: "2.0", id: 3, method: "nope" }).error.code, -32601);
  assert.equal(rpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "nope" } }).error.code, -32602);
  assert.equal(rpc({ id: 5, method: "ping" }).error.code, -32600);
});

test("every tool answers", () => {
  const tools = rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }).result.tools.map((t) => t.name);
  assert.deepEqual(tools, ["list_components", "get_component", "search", "get_tokens", "list_guides", "get_guide"]);
  assert.match(call("list_components").content[0].text, /- Button \(ui\)/);
  assert.match(
    call("get_component", { name: "button" }).content[0].text,
    /import \{ Button \} from '@winzenburg\/react'/,
  );
  assert.equal(call("get_component", { name: "Flibbertigibbet" }).isError, true);
  assert.match(call("search", { query: "error summary" }).content[0].text, /ErrorSummary/);
  assert.match(call("get_tokens", { group: "color-text" }).content[0].text, /--ds-semantic-color-text-primary: #/);
  assert.match(call("get_guide", { id: "rules" }).content[0].text, /Rules for writing UI/);
  assert.match(call("list_guides").content[0].text, /writing/);
});

test("imports and props match what the package really offers", () => {
  const byName = Object.fromEntries(catalog.components.map((c) => [c.name, c]));
  assert.match(byName.FormField.import, /@winzenburg\/react\/components\/molecules\/FormField/);
  assert.match(byName.Box.props, /border\?: boolean;/);
  assert.match(byName.Skeleton.props, /animation\?: 'breathe' \| 'wave' \| 'pulse' \| 'none';/);
});

test("a Signature-only name points to the full system, with no code", () => {
  const r = call("get_component", { name: "DataTable" });
  assert.equal(r.isError, undefined);
  assert.match(r.content[0].text, /Signature library/);
  assert.match(r.content[0].text, /kinetic-ui\.com\/signature/);
  assert.equal(r._meta["kinetic-ui/signature"], "Data table");
  for (const s of catalog.signature) assert.deepEqual(Object.keys(s).sort(), ["group", "href", "name"]);
});

test("light, dark and the six brand presets are free", () => {
  assert.match(call("get_tokens", { group: "color-text", theme: "dark" }).content[0].text, /dark values/);
  assert.equal(catalog.themes.length, 6);
  const r = call("get_tokens", { brand: "trust" });
  assert.match(r.content[0].text, /data-product="trust"/);
  assert.match(r.content[0].text, /--ds-color-brand-primary: #/);
  assert.match(call("get_tokens", { theme: "Calm dark" }).content[0].text, /^Calm[\s\S]*Dark:/);
  assert.doesNotMatch(call("get_tokens", { theme: "Calm dark" }).content[0].text, /Light:/);
});

test("a catalog without presets offers no brand field", () => {
  const local = createHandler({ ...catalog, themes: [] });
  const tools = local({ jsonrpc: "2.0", id: 1, method: "tools/list" }).result.tools;
  const props = tools.find((t) => t.name === "get_tokens").inputSchema.properties;
  assert.equal(props.brand, undefined);
});

test("the hosted catalog holds only the free set", () => {
  assert.equal(catalog.components.length, 37);
  const text = JSON.stringify({ ...catalog, signature: undefined });
  for (const word of ["kinetic-ui-signature", "palette skill"]) {
    assert.ok(!text.includes(word), `catalog mentions ${word}`);
  }
});
