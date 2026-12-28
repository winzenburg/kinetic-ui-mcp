# Copilot instructions

Follow the Kinetic UI rules in AGENTS.md at the root of this repo for all UI work.

- Import UI only from {{PACKAGE}}. Never fall back to shadcn/ui or a hand-rolled lookalike.
- Look components up with the kinetic-ui MCP server (set up in .vscode/mcp.json) or {{REGISTRY}} before writing them, and use their props exactly.
- Style only with Kinetic UI tokens (`var(--ds-...)`). No hex values, pixel values or raw palette classes.
- Light and dark come from `data-theme` on `<html>`; don't add `dark:` variants.
