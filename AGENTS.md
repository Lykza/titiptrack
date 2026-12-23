<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project Skill & Documentation Rules

- **UI & Visual Design (`frontend-design`, `ui-ux-pro-max`)**: For any new UI page, component redesign, layout overhaul, or UX/accessibility review, always read and apply the `frontend-design` and `ui-ux-pro-max` skills first. When running `ui-ux-pro-max` searches on Windows, use `python "C:\Users\BKPD\.gemini\config\skills\ui-ux-pro-max\scripts\search.py"` if `.agents/skills/ui-ux-pro-max/scripts/search.py` is not present in the repo.
- **Library & Framework Docs (`context7-mcp`)**: Before writing or updating setup, configuration, or non-trivial code involving project libraries (Next.js, React, Drizzle ORM, Tailwind CSS, Zod, Vitest, etc.), follow the `context7-mcp` workflow (`resolve-library-id` then `query-docs` on `context7_context7`) alongside `node_modules/next/dist/docs/` for Next.js APIs.
