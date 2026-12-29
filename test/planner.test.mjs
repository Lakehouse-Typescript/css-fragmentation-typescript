import { test } from "node:test"
import { strict as assert } from "node:assert"
import { columnGeometry, planPages, planColumns } from "css-fragmentation-typescript"
const span = (start, end, style) => ({ start, end, style })
const paragraph = (start, n, style) => ({
  ...span(start, start + n * 20, style),
  lines: Array.from({ length: n }, (_, i) => span(start + i * 20, start + (i + 1) * 20)),
})
const pages = (list, height = 80, options) => planPages(list, { height, ...options })
const cuts = (fragments) => fragments.map((f) => (f.blank ? "blank" : f.end))

test("page and column contexts honor dedicated and legacy break values", () => {
  const data = [
    span(0, 20, { "page-break-after": "always" }),
    span(20, 40, { "break-after": "column" }),
    span(40, 60, { "break-after": "always" }),
    span(60, 80),
  ]
  assert.deepEqual(cuts(pages(data)), [20, 60, 80])
  assert.deepEqual(
    cuts(planColumns(data, { width: 420, height: 100, fill: "auto", count: 2 }).fragments),
    [40, 60, 80],
  )
  assert.deepEqual(
    cuts(pages([span(0, 20, { "break-after": "auto", "page-break-after": "always" }), span(20, 60)])),
    [60],
  )
  assert.deepEqual(
    cuts(pages([span(0, 40, { "break-before": "page" }), span(40, 80, { "break-after": "page" })])),
    [80],
  )
})
test("side breaks insert only required empty sheets and the following before wins", () => {
  const list = [
    span(0, 20, { "break-after": "left" }),
    span(20, 40, { "break-before": "right", "break-after": "recto" }),
    span(40, 80),
  ]
  assert.deepEqual(cuts(pages(list)), [20, "blank", 40, "blank", 80])
  assert.deepEqual(cuts(pages(list, 80, { direction: "rtl" })), [20, 40, 80])
  const title = span(0, 20, { "break-before": "verso" })
  assert.deepEqual(cuts(pages([title])), ["blank", 20])
  assert.deepEqual(cuts(pages([span(0, 20, { "break-before": "left" })], 80, { direction: "rtl" })), [20])
})
test("forced breaks override avoidance even inside a protected parent", () => {
  const parent = {
    ...span(0, 60, { "break-inside": "avoid" }),
    children: [span(0, 20), span(20, 60, { "break-before": "page" })],
  }
  assert.deepEqual(cuts(pages([parent])), [20, 60])
  assert.deepEqual(cuts(pages([span(0, 40), span(40, 90, { "break-inside": "avoid-page" })])), [40, 90])
  assert.deepEqual(cuts(pages([span(0, 40), span(40, 90, { "break-inside": "avoid-column" })])), [80, 90])
})
test("avoid-before and avoid-after bind neighboring headings to the first paragraph lines", () => {
  for (const [after, before] of [
    ["avoid", "auto"],
    ["auto", "avoid-page"],
  ]) {
    const group = [
      span(0, 40),
      span(40, 60, { "break-after": after }),
      paragraph(60, 4, { "break-before": before }),
    ]
    assert.deepEqual(cuts(pages(group)), [40, 100, 140])
  }
})
test("paragraph line counts are inherited, measured from both edges and relaxed when necessary", () => {
  assert.deepEqual(cuts(pages([paragraph(0, 5)])), [60, 100])
  assert.deepEqual(cuts(pages([paragraph(0, 5, { widows: 1 })])), [80, 100])
  assert.deepEqual(cuts(pages([paragraph(0, 9)])), [80, 140, 180])
  assert.deepEqual(cuts(pages([span(0, 60), paragraph(60, 3)])), [60, 120])
  const group = { ...span(0, 160, { orphans: 3, widows: 3 }), children: [span(0, 40), paragraph(40, 6)] }
  assert.deepEqual(cuts(pages([group])), [40, 100, 160])
  assert.deepEqual(cuts(pages([paragraph(0, 4, { orphans: 5, widows: 5 })], 25)), [20, 40, 60, 80])
})
test("continuations leave room for the final lines across three or more fragments", () => {
  for (const [n, orphans, widows, height, expected] of [
    [9, 2, 4, 80, [80, 120, 180]],
    [13, 2, 3, 60, [60, 120, 180, 220, 260]],
    [10, 2, 5, 80, [80, 160, 200]],
    [6, 1, 3, 40, [40, 80, 120]],
    [5, 2, 4, 80, [40, 100]],
  ]) {
    const blocks = [paragraph(0, n, { orphans, widows })]
    const plan = planColumns(blocks, { width: 420, count: 2, fill: "auto", height })
    assert.deepEqual(cuts(plan.fragments), expected)
    assert.deepEqual(cuts(pages(blocks, height)), expected)
  }
})
test("groups larger than a page relax to smaller nested keeps and then line boundaries", () => {
  const body = {
    ...span(0, 180, { "break-inside": "avoid-page" }),
    children: [
      span(0, 40),
      span(40, 100, { "page-break-inside": "avoid" }),
      span(100, 180, { "break-inside": "avoid" }),
    ],
  }
  assert.deepEqual(cuts(pages([body])), [40, 100, 180])
  const atom = { ...span(0, 190), atomic: true }
  assert.deepEqual(cuts(pages([atom])), [80, 160, 190])
  assert.deepEqual(
    cuts(planColumns([atom], { width: 300, count: 2, height: 80, fill: "auto" }).fragments),
    [190],
  )
})
test("columns resolve used count, gap and requested minimum width, including empty plans", () => {
  assert.deepEqual(columnGeometry({ width: 420, count: 2, gap: 20 }), { width: 200, count: 2, gap: 20 })
  assert.deepEqual(columnGeometry({ width: 620, columnWidth: 170, count: 4, gap: 10 }), {
    width: 200,
    count: 3,
    gap: 10,
  })
  assert.equal(columnGeometry({ width: 20, columnWidth: 120, gap: 13 }).count, 1)
  assert.deepEqual(planColumns([], { width: 440, count: 2, gap: 40 }), {
    width: 200,
    count: 2,
    gap: 40,
    height: 0,
    fragments: [],
  })
  assert.deepEqual(pages([]), [])
})
test("balanced columns choose the shortest legal height, including forced breaks", () => {
  const pair = { width: 420, count: 2, gap: 20 }
  for (const [n, h] of [
    [1, 20],
    [2, 40],
    [3, 40],
    [4, 40],
    [5, 60],
    [6, 60],
    [7, 80],
    [8, 80],
    [9, 100],
  ]) {
    const plan = planColumns([paragraph(0, n)], pair)
    assert.equal(plan.height, h, "line count " + n)
    assert(plan.fragments.length <= 2)
    assert.equal(plan.fragments.at(-1).end, n * 20)
  }
  const protectedList = [span(0, 60, { "break-inside": "avoid" }), span(60, 80)]
  assert.equal(planColumns(protectedList, pair).height, 60)
  const plan = planColumns([span(0, 15, { "break-after": "column" }), span(15, 75)], pair)
  assert.equal(plan.height, 60)
  assert.deepEqual(cuts(plan.fragments), [15, 75])
})
test("sequential and right-to-left columns produce physical offsets in logical order", () => {
  assert.deepEqual(
    cuts(planColumns([paragraph(0, 5)], { width: 420, count: 3, gap: 20 }).fragments),
    [40, 80, 100],
  )
  const plan = planColumns([paragraph(0, 9)], {
    width: 420,
    count: 2,
    gap: 20,
    fill: "auto",
    height: 80,
    direction: "rtl",
  })
  assert.deepEqual(
    plan.fragments.map(({ start, end, x }) => [start, end, x]),
    [
      [0, 80, 220],
      [80, 140, 0],
      [140, 180, -220],
    ],
  )
})
test("fractional offsets make forward progress, honor limits and leave inputs untouched", () => {
  const items = Object.freeze(
    Array.from({ length: 12 }, (_, i) =>
      Object.freeze({ start: i * 9.25, end: (i + 1) * 9.25, atomic: true }),
    ),
  )
  assert.deepEqual(cuts(pages(items, 30)), [27.75, 55.5, 83.25, 111])
  assert.throws(() => pages(items, 30, { maxFragments: 3 }), /exceeds/)
  for (const n of [0, -1, Infinity, NaN]) assert.throws(() => pages([], n), RangeError)
  assert.throws(() => pages([span(1, 0)]), RangeError)
  assert.throws(() => pages([{ start: 0, end: 5, lines: [span(3, 4), span(0, 2)] }]), RangeError)
  assert.throws(() => columnGeometry({ width: 10, count: 1.25 }), RangeError)
  assert.throws(() => planColumns([], { width: 10, gap: -1 }), RangeError)
  assert.throws(() => planColumns([], { width: 10, fill: "other" }), TypeError)
})
test("100,000 measured lines paginate continuously with no duplication or lost text", () => {
  const boxes = [paragraph(0, 100000)]
  const result = pages(boxes, 800)
  assert.equal(result.length, 2500)
  for (const [index, page] of result.entries()) {
    assert.equal(page.start, index * 800)
    assert.equal(page.end, page.start + 800)
  }
})
