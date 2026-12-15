# GSC Cannibalization Finder

A static, one-page tool that finds queries where two or more pages share impressions. Results are **overlap signals to review**, not proof of cannibalization.

## Run locally

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000>. Opening `index.html` directly from disk blocks the sample-data button.

## Deploy to GitHub Pages

1. Commit all files to the repository root.
2. Go to **Settings → Pages → Deploy from a branch**.
3. Choose your branch and `/ (root)`, then save.

## CSV schema

Each row must pair a query with a page.

| Column | Required | Accepted headers |
| --- | --- | --- |
| query | Yes | `query`, `queries`, `top queries`, `search query` |
| page | Yes | `page`, `pages`, `url`, `top pages`, `landing page` |
| clicks | Yes | `clicks`, `url clicks` |
| impressions | Yes | `impressions` |
| ctr | No | `ctr`, `url ctr`, `site ctr` |
| position | No | `position`, `average position`, `avg position`, `avg. position` |

Use UTF-8 (with or without BOM). The delimiter is detected automatically.

## How results are calculated

- Queries are matched ignoring case and extra spaces. URL `#fragments` are merged.
- Duplicate query and page rows are summed. Position is weighted by impressions.
- CTR is always clicks divided by impressions. A supplied `ctr` column is ignored.
- A query is flagged when it has at least 50 total impressions and two or more pages each hold at least 15% of them. Both thresholds are adjustable.
- **High** priority: at least 100 impressions and two or more pages with at least 30% each. Other flagged queries are **Review**.
- Rows with a blank query or page, invalid metrics or the wrong field count are skipped and counted.
- Export includes every page of every flagged query, regardless of the search filter.

## Privacy

CSV files are parsed in your browser and are not uploaded. Papa Parse 5.4.1 loads from cdnjs.

## Limitations

- Separate Search Console **Queries** and **Pages** exports cannot be used; they do not say which page received which query.
- No Search Console connection or API.
- Excel, ZIP and UTF-16 files are not supported.
- Shared impressions can be legitimate. Check search intent and page content before changing anything.
