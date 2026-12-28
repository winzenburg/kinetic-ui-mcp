# Paste into Lovable: Project settings, Knowledge

This project builds UI with {{PACKAGE}} (Kinetic UI). For every UI change:
- Import UI only from {{PACKAGE}}. Never fall back to shadcn/ui or a hand-rolled lookalike.
- Check {{REGISTRY}} (also published at {{LLMS_URL}}) for each component's exact name and import before using it.
- Style only with Kinetic UI tokens (var(--ds-...)). No hex values, pixel values or raw palette classes.
- Light and dark come from data-theme on <html>. Don't add dark: variants.
- If a component isn't in Kinetic UI, say so and build it from tokens.
