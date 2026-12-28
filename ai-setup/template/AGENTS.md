# Kinetic UI: rules for AI coding tools

This repo builds UI with {{PACKAGE}}, our Kinetic UI components. Every AI tool working here reads this file, directly or through its own rule file.

## Before you write UI

1. Look the component up first. Use the Kinetic UI MCP server (`list_components`, `search`, `get_component`) where your tool has it, or read `{{REGISTRY}}` and the component's docs page. Use the props exactly as listed.
2. Import UI only from {{PACKAGE}}. Never fall back to shadcn/ui, MUI, Chakra or a hand-rolled lookalike when Kinetic UI has the component.
3. If Kinetic UI doesn't have what you need, say so, then build it from tokens. Don't invent a component name or a prop the docs don't list.

## Styling

- Every color, space, radius, shadow, size and duration comes from a token (`var(--ds-...)`). No hex, rgb or pixel values, and no raw palette classes like `bg-blue-500`.
- Use the semantic color roles (`--ds-semantic-color-*`), not palette steps. Brand primary pairs with brand on-primary. Field borders use border-input; border-default is for dividers and cards.
- Light and dark come from `data-theme` on `<html>`. Don't add `dark:` variants or a second set of colors.
- The MCP tool `get_tokens` lists every token with its light and dark value.

## Quality floor

- WCAG 2.2 AA: text 4.5:1, field borders and icons 3:1, touch targets at least 44px, visible keyboard focus, `prefers-reduced-motion` honored.
- One primary button per view. Buttons don't grow or lift on hover.
- Labels say what happens ("Save changes", not "Submit"). Errors say what went wrong and what to do next. Follow the writing guide (MCP `get_guide writing`).

## Docs

- Components and guides: {{DOCS}}
- Component registry: `{{REGISTRY}}`
- MCP server: {{MCP_LABEL}}
