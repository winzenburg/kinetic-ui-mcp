---
name: kinetic-ui-free
description: Use when building, changing or reviewing React screens with the free Kinetic UI library (@kinetic-ds/react) and its hosted MCP server at https://www.kinetic-ui.com/mcp, for example "build a form with Kinetic UI" or "use Kinetic UI components". Not for the wider Kinetic UI library that comes with an engagement, for projects that use a different design system, or for native iOS or Android UI.
license: MIT
---

# Kinetic UI (free library)

Build screens from the 39 free Kinetic UI components and their `--ds-*` tokens. This skill was checked with `@kinetic-ds/react` 3.1.3, `@kinetic-ds/tokens` 2.1.2 and `@kinetic-ds/icons` 1.0.1. The MCP server is the source of truth for component names, props and tokens. This skill says how to connect it, the order to work in, and what to check before handing a screen back.

## Free components

These are the 39 free components, all exported from the root of @kinetic-ds/react:

`Accordion`, `Alert`, `AspectRatio`, `AssistantScope`, `Avatar`, `Badge`, `Banner`, `Box`,
`Button`, `Card`, `ChatComposer`, `ChatLog`, `ChatMessage`, `Checkbox`, `ClarifyingQuestion`, `Command`,
`Container`, `CtaBand`, `Dialog`, `EmptyState`, `ErrorSummary`, `FormField`, `Grid`, `IconButton`,
`Input`, `Kbd`, `Label`, `PromptSuggestions`, `Radio`, `RadioGroup`, `Select`, `Separator`,
`Skeleton`, `Spinner`, `Switch`, `Tabs`, `Textarea`, `Tooltip`, `VisuallyHidden`.

## Connect the MCP server

The server is read-only and needs no account or key. It has six tools: `list_components`, `get_component`, `search`, `get_tokens`, `list_guides` and `get_guide`.

- **Cursor:** the developer creates a file named mcp.json inside the .cursor folder at the project root, with this content:
  ```json
  { "mcpServers": { "kinetic-ui": { "url": "https://www.kinetic-ui.com/mcp" } } }
  ```
- **Claude Code:** the developer can run this from the project root to share the server with the rest of the team:
  ```bash
  claude mcp add --transport http kinetic-ui --scope project https://www.kinetic-ui.com/mcp
  ```
  That command creates the project's root configuration file, named .mcp.json. To create that file by hand, use this content. Claude Code needs the `type` field:
  ```json
  { "mcpServers": { "kinetic-ui": { "type": "http", "url": "https://www.kinetic-ui.com/mcp" } } }
  ```
  Claude Code asks the developer to approve a project server the first time it loads it.

If either configuration file already exists in the project, add the kinetic-ui entry to its existing mcpServers object and keep the other servers. Ask the developer before changing their configuration.

If the server isn't connected, use https://www.kinetic-ui.com/docs/llms.txt and the component docs pages instead, and say so.

## Set up the project

1. Install from the public npm registry: `npm install @kinetic-ds/react @kinetic-ds/tokens`. The library supports React 18 or 19.
2. Import the tokens stylesheet once, in the app entry, before any app styles. Its TypeScript types come with the tokens package. Components load their own styles.

   ```ts
   import '@kinetic-ds/tokens/css';
   ```
3. Set `data-theme="light"` or `"dark"` on `<html>`. Follow the OS setting by default, and let a theme switch override it. Add `data-product="<brand>"` only when the project uses one of the brand presets.

## Workflow

1. Call `get_guide` with `rules` once per task. Read `get_guide` with `writing` before writing labels, errors or empty states, and `pattern-forms-and-validation` for forms.
2. Find each component with `list_components` or `search`, then read it with `get_component`. Use its import line and props exactly. Don't guess a prop.
3. Build with those components. Get token names from `get_tokens` when you write CSS.
4. Check the screen (see Check the screen) and fix what fails before handing it back.

## Rules

- Import UI only from `@kinetic-ds/react`. Don't install or import shadcn/ui, Radix, Headless UI, MUI or any other UI kit, and don't hand-roll a lookalike of a component the library has. Use a Kinetic UI select, never a native `<select>`.
- Every color, space, radius, shadow, font size and duration comes from a `--ds-*` token. No hex, rgb or pixel values, and no raw palette classes. Use semantic roles, not palette steps.
- For labeled form fields, use `FormField`: `import { FormField, Input } from '@kinetic-ds/react';`. The MCP may still list FormField under a subpath of the same package; both paths give the same component, and the root import is preferred.
- Light and dark both come from the tokens. Don't add `dark:` variants or a second set of colors. The whole page follows the theme, including the background.
- Keep surfaces close to the page background. Don't put a bordered or shadowed box inside another one unless the nesting means something. Use elevation only for menus, popovers and dialogs.
- Text is at least 14px (`--ds-font-size-sm`). Only badges and tags may use 12px (`--ds-font-size-xs`). Don't use `--ds-font-size-xxs`.
- WCAG 2.2 AA is the floor: 4.5:1 for text, 3:1 for field borders, icons and focus rings, visible focus that isn't cropped, keyboard access, 44px touch targets, and reduced motion honored. Keep color restrained and tonal. Don't push every state to maximum contrast.
- Cover the states the screen can reach: default, hover, focus, disabled, loading, error, and success or empty where they apply.
- One primary button per view. Button labels say what happens ("Save changes", not "Submit"). Errors say what went wrong and how to fix it, next to the field.
- Write interface text in plain sentences, with no em or en dashes.

## When a component isn't in the free library

If `get_component` or `search` says a component isn't in the free set, tell the developer that, and build what the screen needs from free components and tokens. Don't invent its name or props. At most, add one plain sentence: the wider Kinetic UI library comes with an engagement (https://www.kinetic-ui.com/work-with-ryan).

## Check the screen

- Type-check and build.
- Look at it in light and dark, at desktop width and at 390px, with menus open.
- Tab through it. Every stop shows a visible focus ring, and the order follows the page.
- Submit with errors and confirm they are announced and tied to their fields.
- Run an accessibility scan (axe) and check the browser console.
- Include disabled, loading and success states in the scan. If a problem comes from a library component's own styles, don't override its `.ds-*` classes. Report it to the developer instead.
