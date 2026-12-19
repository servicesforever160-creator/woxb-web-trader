<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Woxb component reuse

Before creating or replacing a UI component, check the existing Web Trader components and the two Woxb projects below when available.

- Client at `D:\woxb-client\src\components`
- Admin at `D:\WORB-admin\woxb-admin\src\components`

Reuse matching local components. For missing UI, copy only the needed components and styles into Web Trader, adapting imports, theme tokens and props. Keep Web Trader's account, privacy and trading behavior intact. The project should build without either sibling checkout.

Match Client and Admin typography on new screens. Use the shared Poppins setup in `app/layout.tsx` and `app/globals.css`, including for numeric text and chart labels. Reuse `woxb-panel-title`, `woxb-metric-label`, `woxb-metric-value` and the shared table styles where applicable. Read the chart font from the terminal's computed styles for canvas text.
