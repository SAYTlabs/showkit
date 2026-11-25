---
name: showkit
description: Create, validate, visually verify, and export animated HTML/PDF/Handout presentations using the ShowKit v3.0.0 LLM-First SDK, CLI, or MCP server.
---

# ShowKit Presentation Skill

Use this skill whenever the user asks to create, edit, audit, or export a ShowKit presentation (`deck-spec.json`, standalone HTML, 16:9 PDF, or A4 Handout PDF).

## Recommended Closed-Loop Workflow

1. **Choose the best interface:**
   - **MCP available (`showkit-mcp`, 14 tools):** Call `showkit_create_deck` / `showkit_get_deck` / `showkit_add_slide` / `showkit_update_slide` / `showkit_reorder_slides` / `showkit_delete_slide`, `showkit_add_media`, `showkit_set_theme`, `showkit_set_team`, then `showkit_validate_and_lint`, then `showkit_preview_slides` (inspect ALL slides' `domIssues[]` + PNGs!), then `showkit_export`.
   - **Script / Coding Agent**: Import `{ createDeck }` from `showkit/sdk` (or `./src/sdk/index.js` inside this repo), build with semantic layouts, call `.save(path)`, verify `res.ok && res.score >= 90`, optionally inspect `.previewPngs()`, and export with `.exportHtml()` / `.exportPdf()`.
   - **Existing JSON file**: Run `node bin/showkit-sdk.js repair <file> --write` and `node bin/showkit-sdk.js lint <file> --fix --write`.

2. **Never guess pixel coordinates:**
   - Use semantic slide layouts: `hero`, `single`, `two-col`, `chart-left`, `chart-right`, `kpi-top`, `three-col`, `grid-2x2`, or `flow`.
   - Every slide supports Markdown `notes` (rendered in Presenter Mode and A4 Notes Handout PDF).

3. **Keep slides high-signal and readable:**
   - 1–3 focused modules per slide, max 6 concise bullets per list, `fontSize >= 14`.
   - 35 modules available (including `icon`, `shape`, `tabs`, `poll`), plus `slide.background`, `slide.hidden`, `slide.status`, `transition: "morph"`, and module `morphId`.
   - Use `combo` charts with distinct `lineStyle` (`solid`, `dashed`, `shortDash`, `dotted`, `dashDot`, `longDash`) when showing actual vs. plan/target/margin lines.
   - Check contrast if switching between dark themes (`midnight`, `arctic`, `nordic`, `emerald`, `royal`, `sunset`, `crimson`, `dark-keynote`) and light themes (`sayt`, `executive-consulting`, `boardroom-uni`, `keynote-editorial`).

4. **Visual Verification (Multimodal Agents):**
   - Run `node bin/showkit-sdk.js preview <deck-spec.json> --out-dir /tmp/showkit-preview` (or MCP tool `showkit_preview_slides`) and inspect the rendered PNG images + `domWarnings[]` before delivering the final deck.

## MCP Server Configuration

Add to Claude Desktop, Cursor, or Antigravity MCP config:

```json
{
  "mcpServers": {
    "showkit": {
      "command": "node",
      "args": ["/ABS/PATH/TO/showkit/bin/showkit-mcp.js"]
    }
  }
}
```

## Full Quick Reference

See `llms.txt` in the repository root or run `node bin/showkit-sdk.js catalog` / `node bin/showkit-sdk.js schema`.

## Anti-KI Design System (`designStyle`, `headerStyle`, `variant`)

- **`theme.designStyle`**: `'consulting' | 'corporate' | 'editorial' | 'dashboard'` (per-slide override via `slide.designStyle`).
- **`theme.headerStyle`**: `'auto' | 'clean' | 'underline' | 'accent-bar' | 'band' | 'editorial'`.
- **Anti-KI Theme Presets**: `executive-consulting`, `boardroom-uni`, `keynote-editorial`, `dark-keynote`.
- **`module.variant`**: Per-module visual variant (e.g., `'flat'`, `'minimal'`, `'striped'`, `'borderless'`).
- **Design Rule**: Use `executive-consulting` or `keynote-editorial` for executive/strategy decks; avoid heavy neon cards and `pattern: 'glow'` when `consulting` or `editorial` is active.
