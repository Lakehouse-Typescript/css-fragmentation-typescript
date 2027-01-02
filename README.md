# CSS Fragmentation TypeScript - Balance columns and control page breaks

Keep headings with their paragraphs and balance a page across columns. Give the planner measured boxes, line positions and CSS break preferences. It returns the ranges to draw on each page or in each column. The library runs in Node.js and browsers with zero runtime dependencies.

Node.js 20+ · [Quick start](#quick-start) · [Install from source](#install-from-source) · [Test a page break](#test-a-page-break) · [Features](https://github.com/Lakehouse-Typescript/css-fragmentation-typescript/blob/main/FEATURES.md) · [Ecosystem](https://github.com/Lakehouse-Typescript/lakehouse-ecosystem-docs) · [Apache 2.0](LICENSE)

<a id="try-the-journal"></a>

## Quick start

To see where the planner puts page breaks, build the [two-column travel journal](examples/journal.mjs) from the repository root.

```sh
npm ci
npm run demo
```

Open `build/journal.html`. The 12:10 entry, **Lunch by the spring**, starts a new page because its heading sets `break-before: page`. The journal uses 24-unit rows, keeps each heading with its notes and balances the two columns on each page.

## Install from source

From the repository root, install the local build in a temporary app and calculate the column width for a two-column page.

```sh
npm install
app=$(mktemp -d)
npm pack --silent --pack-destination "$app"
npm --prefix "$app" install "$app"/*.tgz
(cd "$app" && node --input-type=module -e '
  import { columnGeometry } from "css-fragmentation-typescript"
  console.log(columnGeometry({ width: 420, count: 2, gap: 20 }).width)
')
```

The result is `200`. The two columns share the 400 units left after the gap.

## Paginate measured lines

Split a five-line paragraph across two pages or columns. Setting `orphans` and `widows` to `2` keeps at least two lines on each side of the break.

```ts
import { planPages, planColumns, type FlowBox } from "css-fragmentation-typescript"

const paragraph: FlowBox = {
  start: 0,
  end: 100,
  style: { orphans: 2, widows: 2 },
  lines: Array.from({ length: 5 }, (_, i) => ({
    start: i * 20,
    end: (i + 1) * 20,
  })),
}

const pages = planPages([paragraph], { height: 80 })
console.log(pages.map((page) => [page.start, page.end]))
// [[0, 60], [60, 100]]

const columns = planColumns([paragraph], { width: 420, count: 2, gap: 20 })
console.log(columns.width, columns.height)
// 200 60
console.log(columns.fragments.map((column) => [column.x, column.start, column.end]))
// [[0, 0, 60], [220, 60, 100]]
```

Four lines would fit on the first page, leaving just one on the next. To keep two together, both plans break after line three at offset `60`. The balanced columns are each `200` units wide with a `20`-unit gap. Their height is the shortest that satisfies the line and grouping rules.

## Coordinate model

Use one consistent unit for the entire job, such as CSS pixels or PDF points. Offsets begin at zero in the original continuous flow. Parent boxes, nested `children` and paragraph `lines` share the same coordinates. List siblings and lines in reading order. Measure text at the target width before planning.

- `columnGeometry({ width, gap, count, columnWidth })` resolves the used count and width for measurement. Provide a count, a preferred column width, or both. The gap defaults to zero.
- `planPages(boxes, { height })` returns ordered ranges. Clip each page to its range and subtract `start` from the continuous coordinates. A parity sheet has `blank: true` and a zero-length range.
- `planColumns(boxes, options)` returns the geometry, used height and ordered fragments. Add each fragment's `x` offset and subtract its `start` offset. A fixed `height` with `fill: "auto"` fills columns sequentially. The default `"balance"` uses the height as a ceiling. `"balance-all"` has the same effect for a single set. Extra columns continue in the writing direction.
- Both planners accept `extent` to include trailing space, `direction` for left-to-right or right-to-left flow, and `maxFragments` for an output budget. The default budget is 100,000 fragments. An empty flow yields an empty list.

Each fragment's `reason` records a forced boundary, a regular fit, a protected break moved earlier, a relaxed overflow, a parity sheet or the end of the flow.

## Break preferences

Pass resolved CSS values as kebab-case entries in `style`. The planner follows the [CSS fragmentation model](https://www.w3.org/TR/css-break-3/#breaking-rules) and [multi-column sizing rules](https://www.w3.org/TR/css-multicol-1/#pseudo-algorithm).

| Property or flag                         | Behavior                                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| `break-before`, `break-after`            | Force the relevant page or column boundary, or keep neighboring content together with `avoid` |
| `page`, `column`, `always`, `all`        | Select the requested context or any current context                                           |
| `left`, `right`, `recto`, `verso`        | Advance to the requested side of a two-sided document                                         |
| `break-inside`                           | Keep groups intact with `avoid`, `avoid-page` or `avoid-column`                               |
| `orphans`, `widows`                      | Inherit positive line minima for each paragraph, defaulting to two                            |
| `page-break-*`, `-webkit-column-break-*` | Supply fallback preferences for the modern break properties                                  |
| `atomic: true`                           | Protect a line, image or replaced element as one unit                                         |

Forced breaks take priority. When space is tight, the planner first relaxes the minimum line counts, then splits oversized groups. Smaller groups inside them stay together when they fit. A single tall object can extend past a column, while fixed-size pages can split it across sheets.

The planner indexes open intervals so touching protected boxes keep a legal cut between them. Page planning sorts constraints once and looks up each boundary by binary search. Column balancing reuses the index across trial heights. Hosts handle layout, drawing, margins and full-width spanning items. For a spanning item, plan the sets before and after it separately.

## Test a page break

Change the line width in the journal and compare the last entry on each page. [Text Layout](https://github.com/Lakehouse-Typescript/text-layout-typescript) can supply measured line breaks when the text uses several fonts or scripts.

## Verification

| Command                | Coverage                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `npm test`             | Strict public types, forced and avoided breaks, parity, line minima, nesting, fractional offsets and 100,000 measured lines |
| `npm run test:parity`  | Native Chromium column positions and Chromium print output extracted with Poppler                                           |
| `npm run test:package` | Offline installation into a fresh consumer, public declarations, planning and the journal demo                              |

The parity check uses Playwright Chromium and Poppler's `pdftotext`. Run `npx playwright install chromium` once on the machine performing the check.
