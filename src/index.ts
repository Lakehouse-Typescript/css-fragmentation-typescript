import { Planner } from "./planner.js"
import { positive } from "./limits.js"
import type { FlowBox, PageOptions, ColumnOptions, ColumnPlan, Fragment } from "./types.js"
import { columnGeometry } from "./column-geometry.js"
export { columnGeometry } from "./column-geometry.js"
export type * from "./types.js"

export function planPages(boxes: readonly FlowBox[], options: PageOptions): Fragment[] {
  return new Planner(boxes, "page", options).plan(options.height)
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
