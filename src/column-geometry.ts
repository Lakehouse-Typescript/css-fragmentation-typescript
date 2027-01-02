import { integer, positive } from "./limits.js"
import type { ColumnOptions, ColumnGeometry } from "./types.js"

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
