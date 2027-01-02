# Kinetic UI MCP

A free, read-only design system MCP server. It gives your AI coding tool the real components, props, design tokens and usage rules of [Kinetic UI](https://www.kinetic-ui.com), so what it builds matches the system instead of guessing.

- **39 free components** with their imports, props, variants and states
- **131 design tokens**, each with its light and dark value, plus six brand themes (Trust, Momentum, Inspiration, Calm, Rhythm, Care)
- **21 guides**: the rules for building with Kinetic UI, writing, patterns and AI interaction
- No account, no API key, nothing to install

## Add it to your tool

The server lives at `https://www.kinetic-ui.com/mcp` (Streamable HTTP).

```bash
# Claude Code
claude mcp add --transport http kinetic-ui https://www.kinetic-ui.com/mcp

# OpenAI Codex
codex mcp add kinetic-ui --url https://www.kinetic-ui.com/mcp

# Gemini CLI
gemini mcp add --transport http kinetic-ui https://www.kinetic-ui.com/mcp
```

Cursor, in `.cursor/mcp.json`:

```json
{ "mcpServers": { "kinetic-ui": { "url": "https://www.kinetic-ui.com/mcp" } } }
```

VS Code with GitHub Copilot, in `.vscode/mcp.json`:

```json
{ "servers": { "kinetic-ui": { "type": "http", "url": "https://www.kinetic-ui.com/mcp" } } }
```

Windsurf, in `~/.codeium/windsurf/mcp_config.json`:

```json
{ "mcpServers": { "kinetic-ui": { "serverUrl": "https://www.kinetic-ui.com/mcp" } } }
```

Then ask something like "Build a sign-up form with Kinetic UI". Your tool looks up FormField, Input and Button before it writes them.

## Install the agent skill

Copy [skills/kinetic-ui-free](skills/kinetic-ui-free/) into your project so your AI coding tool loads it when you work on Kinetic UI screens:

- Cursor: `.cursor/skills/kinetic-ui-free/`, or `.agents/skills/kinetic-ui-free/`
- Claude Code: `.claude/skills/kinetic-ui-free/`

The skill explains how to connect the hosted MCP server, the order to look things up, and what to check before handing back a screen. It supports React 18 and 19. MIT licensed.

## Tools

| Tool | What it gives |
|---|---|
| `list_components` | Every component with a one-line summary, optionally by group |
| `get_component` | One component's import, props, variants, states and docs link |
| `search` | Components and guides that match a word or phrase |
| `get_tokens` | CSS variables with light and dark values, by group, mode or brand theme |
| `list_guides` | The guides |
| `get_guide` | One guide's full text. Start with `rules` |

All six are read-only.

## Run it locally instead

Same answers, from the catalog in this repo, over stdio, with no network:

```bash
node bin/kinetic-ui-mcp.mjs
```

Or put the rule files and the local server into a project in one step:

```bash
node ai-setup/install.mjs ../your-app          # rule files + the hosted server
node ai-setup/install.mjs ../your-app --local  # rule files + the server inside the repo
```

That writes `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, rule files for Cursor, Windsurf, Copilot, Replit and Bolt, text for Lovable and v0, and MCP settings for Claude Code, Cursor, VS Code, Gemini CLI and Codex. Existing files are left alone unless you pass `--force`. Node 18 or later, no dependencies.

## Check for component drift

Run `npm test`. It first checks that the MCP catalog, the README, the docs and the agent skill list the same free components as the root exports of the latest published `@kinetic-ds/react`, and fails if they differ. GitHub Actions runs the same tests on pull requests, on pushes to main and once a day.

To run only that check, use `npm run check:components`. To check an unpacked copy of the package without downloading it, run `node scripts/check-component-drift.mjs --package /path/to/unpacked/package`.

## The full system

This server covers Kinetic UI's free set. When your tool asks for something only the full Kinetic UI Signature library has, such as a data table, a date picker or charts, the server says so and links to it.

Using this at work? I set Kinetic UI up for teams: your brand in the tokens, your components in your code, and this same MCP server running inside your own repo so your components never leave it. [See how it works](https://www.kinetic-ui.com/work-with-ryan).

## What it collects

The hosted server counts connections and tool calls: the AI tool's name and version, which tool was called and what was asked for (a component name, a token group, a search phrase), and the country. It keeps no IP address and never sees your code. The local server sends nothing.

## License

MIT. Made by [Ryan Winzenburg](https://winzenburg.com).
