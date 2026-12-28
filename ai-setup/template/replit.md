# Replit Agent

## UI rules

This app builds UI with {{PACKAGE}} (Kinetic UI). Follow AGENTS.md in this repo for every UI change:

- Import UI only from {{PACKAGE}}. Never fall back to shadcn/ui or a hand-rolled lookalike.
- Before writing a component, check {{REGISTRY}} for its exact name and import, and its docs at {{DOCS}}.
- Style only with Kinetic UI tokens (`var(--ds-...)`). No hex values, pixel values or raw palette classes.
- Light and dark come from `data-theme` on `<html>`.

## Private package

The Kinetic UI package is private. Its read token lives in Replit Secrets as `KINETIC_UI_TOKEN`, never in a file. If the install fails, ask the developer to add that secret rather than swapping in another UI library.
