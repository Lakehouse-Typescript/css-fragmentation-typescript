import { Planner, integer, positive } from "./planner.js"
import type { FlowBox, PageOptions, ColumnOptions, ColumnGeometry, ColumnPlan, Fragment } from "./types.js"
export type * from "./types.js"

export function planPages(boxes: readonly FlowBox[], options: PageOptions): Fragment[] {
  return new Planner(boxes, "page", options).plan(options.height)
}

export function columnGeometry(options: ColumnOptions): ColumnGeometry {
  const { gap = 0, width, columnWidth } = options
  if (!Number.isFinite(width) || width < 0 || !Number.isFinite(gap) || gap < 0)
    throw new RangeError("Expected nonnegative width and gap")
  const count = integer(
    options.count ?? (columnWidth === undefined ? 1 : Number.MAX_SAFE_INTEGER),
    "column count",
  )
  const used =
    columnWidth === undefined
      ? count
      : Math.min(
          count,
          Math.max(1, Math.floor((width + gap) / (Math.max(1, positive(columnWidth, "column width")) + gap))),
        )
  if (!Number.isSafeInteger(used)) throw new RangeError("Column count exceeds numeric precision")
  return { count: used, gap, width: Math.max(0, (width + gap) / used - gap) }
}

export function planColumns(boxes: readonly FlowBox[], options: ColumnOptions): ColumnPlan {
  const { height: ceiling, fill = "balance" } = options
  if (!["auto", "balance", "balance-all"].includes(fill)) throw new TypeError("Expected a column fill mode")
  if (ceiling !== undefined) positive(ceiling, "column height")
  const geometry = columnGeometry(options)
  const planner = new Planner(boxes, "column", options)
  const height = fill === "auto" && ceiling !== undefined ? ceiling : planner.balance(geometry.count, ceiling)
  const pages = height ? planner.plan(height) : []
  const fragments = pages.map((page, i) => ({
    ...page,
    x: (planner.rtl ? geometry.count - 1 - i : i) * (geometry.width + geometry.gap),
  }))
  return { ...geometry, height, fragments }
}
