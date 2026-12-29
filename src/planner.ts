import type { BreakStyle, FlowBox, FlowOptions, Fragment, Range } from "./types.js"

export type Context = "page" | "column"
const epsilon = 1e-7
export function positive(n: number, name: string) {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError("Expected a positive " + name)
  return n
}
export function integer(n: number, name: string) {
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError("Expected a positive integer " + name)
  return n
}
function valid({ start, end }: Range) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end)
    throw new RangeError("Expected finite, ordered offsets")
}
function property(style: BreakStyle | undefined, side: "before" | "after" | "inside", context: Context) {
  const current = style?.["break-" + side]
  const legacy = style?.[(context === "page" ? "page-break-" : "-webkit-column-break-") + side]
  return String(current ?? legacy ?? "auto")
    .trim()
    .toLowerCase()
}
function lineCount(value: string | number | undefined, fallback: number) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : fallback
}

// Union only overlapping open intervals. A shared endpoint is a legal break.
function merge(sorted: readonly Range[], maxSize = Infinity) {
  const result: Range[] = []
  for (const item of sorted) {
    if (item.end - item.start > maxSize + epsilon) continue
    const last = result.at(-1)
    if (last && item.start < last.end - epsilon) {
      if (item.end > last.end) result[result.length - 1] = { start: last.start, end: item.end }
    } else result.push(item)
  }
  return result
}
function crossing(sorted: readonly Range[], edge: number) {
  let low = 0,
    high = sorted.length
  while (low < high) {
    const m = (low + high) >>> 1
    if (sorted[m].start < edge - epsilon) low = m + 1
    else high = m
  }
  const result = sorted[low - 1]
  return result && result.end > edge + epsilon ? result : undefined
}

interface Tail {
  latestStart: number
  lines: readonly Range[]
  orphans: number
}

// Leave as many lines as possible for the last fragment while keeping the
// requested number above this break. The continuation may start in a gap.
function continuationBreak({ lines, orphans }: Tail, at: number) {
  let low = 0,
    high = lines.length
  while (low < high) {
    const m = (low + high) >>> 1
    if (lines[m].start < at - epsilon) low = m + 1
    else high = m
  }
  return lines[low + orphans]?.start
}

interface Anchors {
  first: number
  last: number
  before: string
  after: string
}
interface Stop {
  at: number
  side: string
  priority: number
}

export class Planner {
  readonly extent: number
  readonly maxFragments: number
  readonly rtl: boolean
  readonly #forced: Stop[] = []
  readonly #lines: Range[] = []
  readonly #keep: Range[] = []
  readonly #windows: Range[] = []
  readonly #tails = new Map<number, Tail>()
  readonly #minimum: number
  readonly #strict: Range[]
  readonly #atomic: Range[]
  readonly #avoid: Range[]
  readonly #context: Context
  constructor(boxes: readonly FlowBox[], context: Context, options: FlowOptions) {
    this.#context = context
    this.maxFragments = integer(options.maxFragments ?? 100_000, "fragment limit")
    if (options.direction !== undefined && options.direction !== "rtl" && options.direction !== "ltr")
      throw new TypeError("Expected ltr or rtl direction")
    this.rtl = options.direction === "rtl"
    let extent = 0
    const avoids = (s: string) => s === "avoid" || s === "avoid-" + context
    const force = (at: number, side: string, priority: number) => {
      if (
        side === "always" ||
        side === "all" ||
        side === context ||
        (context === "page" && /^(left|right|recto|verso)$/.test(side))
      )
        this.#forced.push({ at, side, priority })
    }
    const visit = (
      siblings: readonly FlowBox[],
      depth: number,
      orphans: number,
      widows: number,
    ): Anchors | undefined => {
      if (depth > 512) throw new RangeError("Flow nesting exceeds 512 levels")
      let previous: Anchors | undefined, leading: Anchors | undefined
      for (const box of siblings) {
        valid(box)
        const { style, start, end, lines } = box
        extent = Math.max(extent, end)
        const before = property(style, "before", context),
          after = property(style, "after", context)
        force(start, before, 1)
        force(end, after, 0)
        if (box.atomic) this.#lines.push(box)
        if (avoids(property(style, "inside", context))) this.#keep.push(box)
        const minFirst = lineCount(style?.orphans, orphans),
          minLast = lineCount(style?.widows, widows)
        let first = end,
          last = start
        if (lines?.length) {
          let top = -Infinity
          for (const line of lines) {
            valid(line)
            if (line.start < top) throw new RangeError("Expected lines in source order")
            top = line.start
            this.#lines.push(line)
            extent = Math.max(extent, line.end)
          }
          first = lines[0].end
          last = lines.at(-1)!.start
          const head = Math.min(lines.length, minFirst)
          const tail = Math.min(lines.length - head, minLast)
          if (head > 1) this.#windows.push({ start: lines[0].start, end: lines[head - 1].end })
          if (tail > 1) {
            const firstTail = lines.length - tail
            const edge = lines[firstTail].start
            this.#windows.push({ start: edge, end: lines.at(-1)!.end })
            // On continuation fragments prefer enough lines above a break
            // when meeting both line counts would be impossible.
            this.#tails.set(edge, {
              latestStart: lines[Math.max(0, firstTail - minFirst)].start,
              lines,
              orphans: minFirst,
            })
          }
        }
        if (box.children?.length) {
          const children = visit(box.children, depth + 1, minFirst, minLast)
          if (children) {
            first = Math.min(first, children.first)
            last = Math.max(last, children.last)
          }
        }
        if (previous && (avoids(previous.after) || avoids(before)) && first > previous.last)
          this.#keep.push({ start: previous.last, end: first })
        previous = { first, last, before, after }
        leading ??= previous
      }
      return leading && previous ? { ...leading, last: previous.last, after: previous.after } : undefined
    }
    visit(boxes, 1, 2, 2)
    this.extent = options.extent ?? extent
    if (!Number.isFinite(this.extent) || this.extent < 0)
      throw new RangeError("Expected a nonnegative flow extent")
    this.#forced.sort((a, b) => a.at - b.at || a.priority - b.priority)
    let total = 0
    for (const stop of this.#forced) {
      if (stop.at < 0 || stop.at >= this.extent - epsilon) continue
      if (total && stop.at <= this.#forced[total - 1].at + epsilon) total--
      this.#forced[total++] = stop
    }
    this.#forced.length = total
    const sort = (a: Range, b: Range) => a.start - b.start || b.end - a.end
    this.#atomic = merge(this.#lines.sort(sort))
    this.#avoid = this.#keep.length ? merge([...this.#atomic, ...this.#keep].sort(sort)) : this.#atomic
    this.#strict = this.#windows.length ? merge([...this.#avoid, ...this.#windows].sort(sort)) : this.#avoid
    // A forced break can cut through a protected group. Otherwise a balanced
    // column needs room for every whole group within the measured flow.
    let minimum = 0
    if (context === "column" && !this.#forced.length) {
      for (const { start, end } of this.#strict)
        minimum = Math.max(minimum, Math.min(end, this.extent) - Math.max(0, start))
    }
    this.#minimum = minimum
  }

  // A strict fit is monotone, so balanced columns can seek the shortest usable
  // height with a binary search. Forced breaks can require extra columns.
  balance(count: number, maximum?: number) {
    if (!this.extent) return 0
    count = Math.max(count, 1 + this.#forced.filter((stop) => stop.at > epsilon).length)
    let low = Math.max(this.extent / count, this.#minimum),
      high = Math.min(this.extent, maximum ?? this.extent)
    if (low >= high) return high
    const fits = (height: number) => this.#walk(height, count, true) !== null
    if (fits(low)) return low
    if (!fits(high)) return high
    for (let i = 0; i < 48 && high - low > 1e-7; i++) {
      const mid = (low + high) / 2
      if (fits(mid)) high = mid
      else low = mid
    }
    const rounded = Math.round(high * 1e6) / 1e6
    return rounded >= low - epsilon && fits(rounded) ? rounded : high
  }

  plan(height: number): Fragment[] {
    positive(height, "fragment height")
    const result = this.#walk(height, this.maxFragments, false)
    if (!result)
      throw new RangeError("Flow exceeds " + this.maxFragments + " " + this.#context + " fragments")
    return result
  }

  #walk(height: number, limit: number, strict: boolean) {
    const pages: Fragment[] = []
    let at = 0,
      next = 0
    const side = (stop: Stop) => {
      if (!/^(left|right|recto|verso)$/.test(stop.side)) return
      const odd = stop.side === "recto" || stop.side === (this.rtl ? "left" : "right")
      if ((pages.length % 2 === 0) !== odd) pages.push({ start: at, end: at, blank: true, reason: "blank" })
    }
    if (this.#forced[0]?.at <= epsilon) side(this.#forced[next++])
    let smaller: Range[] | undefined
    while (at < this.extent - epsilon) {
      if (pages.length >= limit) return null
      const cut = Math.min(this.extent, at + height)
      const forced = this.#forced[next]
      if (forced && forced.at <= cut + epsilon) {
        pages.push({ start: at, end: forced.at, reason: "forced" })
        at = forced.at
        next++
        side(forced)
        continue
      }
      if (cut >= this.extent - epsilon) {
        pages.push({ start: at, end: this.extent, reason: "end" })
        break
      }
      let end = cut
      const blocked = crossing(this.#strict, cut)
      if (blocked) {
        end = blocked.start
        const tail = this.#tails.get(end)
        const tooFew = tail && at > tail.latestStart + epsilon
        // Once the paragraph has continued, reserving a tail taller than
        // a whole fragment can create an extra page without meeting widows.
        const oversizedTail =
          tail && at > tail.lines[0].start + epsilon && tail.lines.at(-1)!.end - end > height + epsilon
        if (end <= at + epsilon || tooFew || oversizedTail) {
          if (strict && !tooFew) return null
          // First relax line counts. Retain nested keeps that fit even if an
          // outer avoid group spans several pages, then fall back to whole lines.
          let keep = crossing(this.#avoid, cut)
          if (keep && keep.start <= at + epsilon && this.#keep.length) {
            smaller ??= merge(
              [...this.#atomic, ...this.#keep].sort((a, b) => a.start - b.start),
              height,
            )
            keep = crossing(smaller, cut)
          }
          end = keep?.start ?? cut
          if (tooFew && !oversizedTail && at < blocked.start - epsilon) {
            const preferred = continuationBreak(tail, at)
            if (preferred !== undefined && preferred < end && !crossing(this.#avoid, preferred))
              end = preferred
          }
          if (end <= at + epsilon) end = crossing(this.#atomic, cut)?.start ?? cut
          if (end <= at + epsilon) end = cut
        }
      }
      // An indivisible line or replaced element taller than a column
      // overflows once, rather than consuming several empty columns.
      if (!strict && this.#context === "column" && blocked) {
        const atom = crossing(this.#atomic, cut)
        if (atom && atom.start <= at + epsilon) end = Math.min(this.extent, atom.end, forced?.at ?? Infinity)
      }
      if (forced && end >= forced.at - epsilon) {
        pages.push({ start: at, end: forced.at, reason: "forced" })
        at = forced.at
        next++
        side(forced)
        continue
      }
      if (end <= at) throw new RangeError("Fragment dimensions exceed numeric precision")
      pages.push({ start: at, end, reason: end < cut - epsilon ? "avoid" : blocked ? "overflow" : "fit" })
      at = end
    }
    return pages
  }
}
