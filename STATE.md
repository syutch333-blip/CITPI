# STATE — GSC Cannibalization Finder

## Product

- **Type:** One-page, static browser utility.
- **User:** SEO consultant / small agency.
- **Input:** CSV with paired rows: `query`, `page`, `clicks`, `impressions`; optional `ctr`, `position`.
- **Output:** Query groups where 2+ URLs receive meaningful impressions; sortable findings and downloadable CSV report.
- **Privacy:** Parse locally in the browser; never upload or transmit user CSV data.
- **Hosting:** GitHub Pages; no backend, database, server functions, or paid APIs.

## Developer tooling and design constraints

- **Design source:** Commit a root `DESIGN.md`. Before writing UI, Claude must read it and follow its color tokens, typography, spacing, table/form patterns, and responsive rules.
  - Generate once with `npx getdesign list` then `npx getdesign add <slug>`, or create it from a public reference domain with [designmd.supply](https://www.designmd.supply/).
  - Choose an original, restrained analytics/developer-tool direction; do not copy brand names, logos, or proprietary assets.
  - `DESIGN.md` is a design reference only; it must not add runtime dependencies.
- **21st.dev:** Use it to inspect file-upload, table, filter, and empty-state patterns. Free accounts have 2 component-code retrievals/day. Search is free. Do not import React/Tailwind components or add dependencies; translate useful patterns into semantic HTML and plain CSS.
- **Context7:** Use current Papa Parse 5.x docs through Context7 before implementing parser options. Optional Claude Code setup: `npx ctx7 setup --claude`. Do not guess APIs or repeatedly query already-confirmed documentation.
- **Runtime remains unchanged:** only HTML, CSS, vanilla JS, and Papa Parse from a pinned CDN. Design/research tools are development aids, never app dependencies.

## MVP requirements

- Drag/drop and file-picker CSV import.
- Papa Parse; header detection; UTF-8 BOM handling; quoted fields; delimiter auto-detection.
- Normalize column names and common aliases (`query`/`top queries`, `page`/`url`, `impressions`, `clicks`, `ctr`, `position`).
- Validate required columns; show actionable errors for missing columns, empty files, malformed rows, and unsupported exports.
- Aggregate duplicate `query` + `page` rows; calculate CTR from clicks/impressions when absent; calculate weighted average position when possible.
- Configurable minimum total impressions (default 50) and minimum page share (default 15%).
- Flag a query only when at least two distinct pages pass the configured page-share threshold.
- Label results as **overlap signals to review**, never as proven cannibalization.
- Results table: query, total impressions, clicks, CTR, page count, top pages, page impression share, average position, review priority.
- Search/filter, sort by impressions/priority, expandable page-level detail, clear/reset.
- Export findings to CSV; include sample CSV and a sample-data load button.
- Responsive layout, keyboard access, visible focus states, semantic labels, and readable empty/error/loading states.

## Analysis rules

- Group by normalized query; within each query, aggregate metrics by normalized page URL.
- Skip blank query/page rows and rows with invalid or negative metrics; report skipped-row count.
- Ignore queries below the total-impressions threshold.
- Flag queries with 2+ pages whose individual impression share meets the page-share threshold.
- Priority: `high` when 2+ pages each receive at least 30% of impressions and total impressions are at least 100; otherwise `review` when the configured threshold is met.
- Explain that average position and shared impressions are diagnostic signals, not proof of SEO cannibalization.

## Scope limits

- No Google OAuth, Search Console connection, API calls, backend, accounts, analytics, ads, or external data transmission.
- No inference from separate Queries and Pages exports; require paired query-page data.
- No robust DRM. Any client-side access key can be inspected or bypassed; omit gating in MVP. Treat any future gate as a convenience prompt, not security.
- No framework, bundler, package install, or paid dependency.

## File tree

```text
/
├── index.html          # App shell and Papa Parse CDN include
├── styles.css          # Responsive styles; follows DESIGN.md
├── app.js              # CSV parsing, analysis, rendering, export
├── sample-data.csv     # Small synthetic query/page fixture
├── DESIGN.md           # Committed visual system for consistent UI
├── README.md           # Run, deploy, CSV schema, limitations
└── .nojekyll           # Keep GitHub Pages deployment simple
```

## Acceptance checks

- Upload the included sample CSV and show at least two overlap findings.
- Correctly parse quoted commas, UTF-8 BOM, and both comma- and semicolon-delimited files.
- Show a clear error if `query`, `page`, `clicks`, or `impressions` is missing.
- Aggregate repeated query/page pairs without double-counting rows.
- Do not flag a query with only one qualifying page.
- CSV export contains query, page, clicks, impressions, CTR, position, page share, and priority.
- Confirm through browser DevTools that uploaded CSV contents are not sent over the network.
- App works on mobile and desktop with no JavaScript console errors.
- Typography, colors, spacing, and table/form styling follow the committed `DESIGN.md`; no framework or component-library runtime is introduced.

## Starter prompt for Claude
```
You are the frontend developer for this repository. Implement the GSC Cannibalization Finder strictly according to STATE.md and DESIGN.md.

Read first:
- STATE.md — product and technical source of truth.
- DESIGN.md — mandatory visual source of truth before writing any UI.

Token-saving & Output Rules (CRITICAL):
- Keep explanations under 3 bullet points. No conversational filler.
- Output ONLY 1–2 files per response so we don't hit output length limits. Wait for my "next" command before generating the remaining files.
- If a file needs edits later, output ONLY the changed code block (diff), never the full file.

Implementation rules:
- Use only HTML, CSS, vanilla JavaScript, and Papa Parse 5.x from a pinned CDN URL (e.g., cdnjs/jsdelivr).
- Do not add a framework, bundler, backend, server, database, OAuth, analytics, trackers, paid APIs, or build step.
- Process every uploaded CSV entirely in the browser. Never send file content to any URL.
- Create the exact files in the File tree (excluding DESIGN.md, which is already provided).
- Implement all schema aliases, validation, duplicate aggregation, configurable thresholds, overlap scoring, sortable/filterable table, expandable page details, CSV export, sample-data load, and responsive accessible UI from STATE.md.
- Match DESIGN.md tokens and component patterns. Avoid generic gradients, excessive rounded cards, decorative icons, and unnecessary dashboard chrome.
- Treat findings as overlap signals, not proof of cannibalization. Display the input-data limitation prominently: users need paired query/page rows, not separate Queries and Pages exports.
- Do not implement access-key gating.
- Use synthetic data only in sample-data.csv.

Step 1: Confirm you have read STATE.md and DESIGN.md, and output ONLY `sample-data.csv` and `index.html`.
```
