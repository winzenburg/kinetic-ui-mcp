/**
 * The core of Kinetic UI's MCP server, with no dependencies, shared by the hosted server at
 * kinetic-ui.com/mcp (app/mcp/route.ts) and the local one a client repo runs (scripts/mcp-stdio.mjs).
 *
 * Kinetic UI's MCP server: a read-only connection AI coding tools use to look up the free
 * components, tokens and guides while they write UI. It speaks MCP's Streamable HTTP transport
 * without sessions: every POST carries one JSON-RPC message (or a batch) and gets JSON back.
 *
 * Everything it can answer comes from the catalog it's given. The hosted one gets catalog.json, built
 * by scripts/build-ai-index.mjs from the free Essential set only. It changes nothing.
 */

export const SERVER_INFO = { name: "kinetic-ui", title: "Kinetic UI", version: "1.0.0" };
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

/** One MCP message handler for one catalog. */
export function createHandler(catalog) {
  const INSTRUCTIONS = `Kinetic UI is a token-based design system. Before you write UI, look up the component you need with list_components or search, then read it with get_component and use its props exactly. Style only with the tokens from get_tokens; never hard-code colors or sizes. Read get_guide rules once per task, and get_guide writing before you write button labels, errors or empty states. If a component isn't here, say so and build it from tokens instead of inventing a name.`;
  const scope = catalog.scope ?? "the free Kinetic UI set";
  const instructions = `${INSTRUCTIONS} This server covers ${scope}.`;

  const categories = [...new Set(catalog.components.map((c) => c.category))];
  const tokenGroups = [...new Set(catalog.tokens.map((t) => t.group))];

  const TOOLS = [
    {
      name: "list_components",
      title: "List components",
      description:
        "Lists the Kinetic UI components with a one-line summary each. Use it to find the right component before writing UI.",
      inputSchema: {
        type: "object",
        properties: { category: { type: "string", enum: categories, description: "Only this group of components." } },
        additionalProperties: false,
      },
    },
    {
      name: "get_component",
      title: "Get a component",
      description: "Gives one component's import line, props, the states it supports and a link to its docs page.",
      inputSchema: {
        type: "object",
        properties: { name: { type: "string", description: "The component name, for example Button or FormField." } },
        required: ["name"],
        additionalProperties: false,
      },
    },
    {
      name: "search",
      title: "Search components and guides",
      description:
        "Finds components and guides whose name or text matches a word or phrase, for example 'error', 'loading' or 'confirm'.",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string", description: "Words to look for." } },
        required: ["query"],
        additionalProperties: false,
      },
    },
    {
      name: "get_tokens",
      title: "Get design tokens",
      description:
        "Gives the CSS variables to style with, with their light and dark values: colors, spacing, radius, shadows, type sizes and more.",
      inputSchema: {
        type: "object",
        properties: {
          group: { type: "string", enum: tokenGroups, description: "Only this group of tokens." },
          theme: { type: "string", enum: ["light", "dark"], description: "light or dark (both by default)." },
          // Only offered when the catalog has presets: an empty enum is invalid JSON Schema.
          ...((catalog.themes ?? []).length
            ? {
                brand: {
                  type: "string",
                  enum: catalog.themes.map((t) => t.id),
                  description: "One of the brand presets. Gives the values it sets on top of the defaults.",
                },
              }
            : {}),
        },
        additionalProperties: false,
      },
    },
    {
      name: "list_guides",
      title: "List guides",
      description:
        "Lists the guides: the rules for writing UI with Kinetic UI, tokens, writing, patterns and AI interaction.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "get_guide",
      title: "Get a guide",
      description: "Gives the full text of one guide. Start with 'rules'.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "string", enum: catalog.guides.map((g) => g.id) } },
        required: ["id"],
        additionalProperties: false,
      },
    },
  ].map((t) => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: false } }));

  const norm = (n) =>
    String(n)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const signature = catalog.signature ?? [];
  // A name that's only in the Signature library: say so and link to it. Names only, never its code.
  const findSignature = (n) => {
    const k = norm(n).replace(/s$/, "");
    const bare = (n) =>
      norm(n)
        .replace(/(theme|preset)$/, "")
        .replace(/s$/, "");
    return k ? signature.find((x) => norm(x.name).replace(/s$/, "") === k || bare(x.name) === bare(n)) : undefined;
  };
  const signatureMatches = (hit) => signature.filter((x) => hit(`${x.name} ${x.group}`)).slice(0, 8);
  const upgradeLine = `A Kinetic UI setup brings the full system into your own brand and code: ${catalog.upgrade ?? "https://www.kinetic-ui.com/work-with-ryan"}.`;
  const upgrade = (x) => ({
    content: [
      {
        type: "text",
        text: `${x.name} is in the Kinetic UI Signature library (${x.group}), not in the free set this server covers. See it at ${x.href}. ${upgradeLine} Until then, build it from the free components and tokens, and don't invent its props.`,
      },
    ],
    _meta: { "kinetic-ui/signature": x.name },
  });

  const find = (name) => {
    const key = name
      .trim()
      .toLowerCase()
      .replace(/[\s_-]/g, "");
    return catalog.components.find((c) => c.name.toLowerCase() === key);
  };

  function componentText(c) {
    const states = Object.entries(c.states)
      .map(([s, how]) => `- ${s}: ${how}`)
      .join("\n");
    return [
      `# ${c.name}`,
      c.summary,
      c.description && c.description !== c.summary ? c.description : "",
      `## Import\n\n\`\`\`tsx\n${c.import}\n\`\`\``,
      c.props ? `## Props\n\n\`\`\`ts\n${c.props}\n\`\`\`` : "",
      states ? `## States\n\n${states}` : "",
      `Docs: ${c.docs}`,
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  const text = (t, isError = false) => ({
    content: [{ type: "text", text: t }],
    ...(isError ? { isError: true } : {}),
  });

  function callTool(name, args) {
    const str = (k) => (typeof args[k] === "string" ? args[k] : "");
    switch (name) {
      case "list_components": {
        const cat = str("category");
        const list = catalog.components.filter((c) => !cat || c.category === cat);
        if (!list.length) return text(`No components in "${cat}". Groups: ${categories.join(", ")}.`, true);
        return text(list.map((c) => `- ${c.name} (${c.category}): ${c.summary}`).join("\n"));
      }
      case "get_component": {
        const c = find(str("name"));
        if (!c) {
          const sig = findSignature(str("name"));
          if (sig) return upgrade(sig);
          const near = catalog.components
            .filter((x) => x.name.toLowerCase().includes(str("name").toLowerCase().slice(0, 4)))
            .map((x) => x.name);
          return text(
            `There's no Kinetic UI component called "${str("name")}" in ${scope}.${near.length ? ` Close names: ${near.join(", ")}.` : ""} Use list_components to see them all, or build it from tokens.`,
            true,
          );
        }
        return text(componentText(c));
      }
      case "search": {
        const words = str("query").toLowerCase().split(/\s+/).filter(Boolean);
        if (!words.length) return text("Give a word or phrase to search for.", true);
        const hit = (s) => words.every((w) => s.toLowerCase().includes(w));
        const comps = catalog.components.filter((c) => hit(`${c.name} ${c.summary} ${c.description ?? ""}`));
        // Guides whose title matches come first, then those that only mention it; eight at most.
        const guides = [
          ...catalog.guides.filter((g) => hit(`${g.id} ${g.title}`)),
          ...catalog.guides.filter((g) => !hit(`${g.id} ${g.title}`) && hit(g.text)),
        ].slice(0, 8);
        const sig = signatureMatches(hit);
        if (!comps.length && !guides.length && !sig.length)
          return text(`Nothing matches "${str("query")}". Try fewer or other words.`);
        const result = text(
          [
            comps.length ? `Components:\n${comps.map((c) => `- ${c.name}: ${c.summary}`).join("\n")}` : "",
            sig.length
              ? `In the Signature library, not this free set (names only):\n${sig.map((x) => `- ${x.name} (${x.group}): ${x.href}`).join("\n")}\n${upgradeLine}`
              : "",
            guides.length
              ? `Guides (read with get_guide):\n${guides.map((g) => `- ${g.id}: ${g.title}`).join("\n")}`
              : "",
          ]
            .filter(Boolean)
            .join("\n\n"),
        );
        if (sig.length) result._meta = { "kinetic-ui/signature": sig.map((x) => x.name).join(", ") };
        return result;
      }
      case "get_tokens": {
        const group = str("group");
        const themes = catalog.themes ?? [];
        let theme = str("theme").toLowerCase().trim();
        let brand = str("brand").toLowerCase().trim();
        // A preset asked for by its name in either field, for example theme "Trust" or "Calm dark".
        const named = themes.find((t) => `${theme} ${brand}`.includes(t.id));
        if (named) {
          theme = /dark/.test(`${theme} ${brand}`) ? "dark" : /light/.test(`${theme} ${brand}`) ? "light" : "";
          brand = named.id;
        }
        if (theme && theme !== "light" && theme !== "dark")
          return text(`Ask for theme "light" or "dark", or a brand: ${themes.map((t) => t.id).join(", ")}.`, true);
        if (brand) {
          const t = themes.find((x) => x.id === brand);
          if (!t) return text(`No brand "${brand}". Brands: ${themes.map((x) => x.id).join(", ")}.`, true);
          const block = (title, vars) =>
            Object.keys(vars).length ? [title, ...Object.entries(vars).map(([k, v]) => `${k}: ${v}`)].join("\n") : "";
          return text(
            [
              `${t.name} (${t.feel}). Set data-product="${t.id}" and data-theme="light" or "dark" on <html>. These values override the defaults; everything else keeps Kinetic UI's values.`,
              block("Both modes:", t.all),
              theme !== "dark" ? block("Light:", t.light) : "",
              theme !== "light" ? block("Dark:", t.dark) : "",
            ]
              .filter(Boolean)
              .join("\n\n"),
          );
        }
        const list = catalog.tokens.filter((t) => !group || t.group === group);
        if (!list.length) return text(`No tokens in "${group}". Groups: ${tokenGroups.join(", ")}.`, true);
        if (theme)
          return text(
            [
              `Kinetic UI ${theme} values. Use these as var(--name).`,
              ...list.map((t) => `${t.cssVar}: ${theme === "dark" ? (t.dark ?? t.light) : t.light}`),
            ].join("\n"),
          );
        return text(
          [
            'Use these as var(--name). Light values are the default; dark applies under data-theme="dark" on <html>.',
            ...list.map((t) => `${t.cssVar}: ${t.light}${t.dark ? ` (dark: ${t.dark})` : ""}`),
          ].join("\n"),
        );
      }
      case "list_guides":
        return text(catalog.guides.map((g) => `- ${g.id}: ${g.title}`).join("\n"));
      case "get_guide": {
        const g = catalog.guides.find((x) => x.id === str("id"));
        if (!g) return text(`No guide "${str("id")}". Use list_guides.`, true);
        return text(g.text);
      }
      default:
        return null;
    }
  }

  const ok = (id, result) => ({ jsonrpc: "2.0", id: id ?? null, result });
  const fail = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

  /** Answers one JSON-RPC message. Returns null for a notification, which gets no answer. */
  return function handleRpc(msg) {
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
      return fail(msg && typeof msg === "object" ? msg.id : null, -32600, "Invalid request");
    }
    const isNotification = !("id" in msg) || msg.id === undefined;
    if (isNotification) return null;
    const params = msg.params ?? {};
    switch (msg.method) {
      case "initialize": {
        const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
        return ok(msg.id, {
          protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions,
        });
      }
      case "ping":
        return ok(msg.id, {});
      case "tools/list":
        return ok(msg.id, { tools: TOOLS });
      case "tools/call": {
        const name = typeof params.name === "string" ? params.name : "";
        const args = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
        const result = callTool(name, args);
        return result ? ok(msg.id, result) : fail(msg.id, -32602, `Unknown tool: ${name}`);
      }
      case "resources/list":
        return ok(msg.id, { resources: [] });
      case "prompts/list":
        return ok(msg.id, { prompts: [] });
      default:
        return fail(msg.id, -32601, `Method not found: ${msg.method}`);
    }
  };
}
