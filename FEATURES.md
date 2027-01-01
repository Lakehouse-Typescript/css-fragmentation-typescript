# CSS Fragmentation TypeScript features

[Project overview](README.md) · [Quick start](README.md#quick-start)

[Build the travel journal](README.md#quick-start) with `npm run demo` and open `build/journal.html`. The [example](examples/journal.mjs) keeps each heading with its notes, starts a fresh page at noon and balances entries across two columns.

## Plan the reading order

- [Measure the flow](README.md#coordinate-model) in CSS pixels, PDF points or another consistent unit. Use `columnGeometry` to calculate the column width before measuring lines.
- [Paginate measured lines](README.md#paginate-measured-lines) with `planPages`. Each range identifies the source content for one sheet. Use the recorded `reason` to see why the planner chose that boundary.
- Choose sequential or balanced column filling with `planColumns`. Each fragment carries its horizontal offset and source range for drawing in left-to-right or right-to-left order.

## Keep related content together

Use [CSS break preferences](README.md#break-preferences) to place a chapter on a chosen side, keep a caption with an image or control the number of paragraph lines on either side of a break. Mark a measured object as `atomic` to keep it together.
