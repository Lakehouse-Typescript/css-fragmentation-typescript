import { strict as assert } from "node:assert"
import { execFileSync } from "node:child_process"
import { chromium } from "playwright"
import { planPages, planColumns } from "css-fragmentation-typescript"
const browser = await chromium.launch()
let columns = 0,
  positions = 0,
  sheets = 0,
  printed = 0
const lines = (n) => Array.from({ length: n }, (_, i) => ({ start: i * 20, end: (i + 1) * 20 }))
const labels = (n) => Array.from({ length: n }, (_, i) => "Row" + String(i + 1).padStart(2, "0"))
const markup = (n) =>
  labels(n)
    .map((label) => "<span>" + label + "</span>")
    .join("<br>")
const base =
  "<!DOCTYPE html><style>body,article{margin:0;font:14px/20px Arial}article{width:420px}span{display:inline-block;vertical-align:top;height:20px;width:60px}</style>"
try {
  const page = await browser.newPage()
  for (const count of [2, 3])
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 17])
      for (const fill of ["balance", "auto"]) {
        const height = fill === "auto" ? 80 : undefined
        const style = { orphans: 2, widows: 2 }
        const result = planColumns([{ start: 0, end: n * 20, style, lines: lines(n) }], {
          width: 420,
          count,
          gap: 20,
          height,
          fill,
        })
        await page.setContent(
          base +
            '<article style="column-count:' +
            count +
            ";column-gap:20px;column-fill:" +
            fill +
            ";" +
            (height ? "height:" + height + "px;" : "") +
            '">' +
            markup(n) +
            "</article>",
        )
        const observed = await page.evaluate(() => ({
          height: document.querySelector("article").getBoundingClientRect().height,
          positions: Array.from(document.querySelectorAll("span"), (e) => {
            const r = e.getBoundingClientRect()
            return [r.x, r.y]
          }),
        }))
        const want = result.fragments.flatMap((f) =>
          lines(n)
            .filter((l) => l.start >= f.start && l.start < f.end)
            .map((l) => [f.x, l.start - f.start]),
        )
        const description = JSON.stringify({ count, n, fill, positions: observed.positions, want })
        assert(Math.abs(result.height - observed.height) < 0.05, description)
        assert.equal(observed.positions.length, want.length)
        for (const [i, [x, y]] of want.entries()) {
          const [a, b] = observed.positions[i]
          assert(Math.abs(a - x) < 0.05 && Math.abs(b - y) < 0.05, description)
          positions++
        }
        columns++
      }
  for (const n of [4, 5, 6, 7, 8, 9, 12, 13])
    for (const widows of [2, 3, 4, 5]) {
      const style = { orphans: 2, widows }
      await page.setContent(
        "<!DOCTYPE html><style>@page{size:240px 80px;margin:0}body{margin:0;font:14px/20px Arial;orphans:2;widows:" +
          widows +
          "}</style>" +
          markup(n),
      )
      const pdf = await page.pdf({ preferCSSPageSize: true })
      const names = labels(n)
      const actual = execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf })
        .toString()
        .split("\f")
        .slice(0, -1)
        .map((p) => p.match(/Row\d+/g) ?? [])
      const plan = planPages([{ start: 0, end: n * 20, style, lines: lines(n) }], { height: 80 })
      const expected = plan.map((p) => names.slice(p.start / 20, p.end / 20))
      assert.deepEqual(expected, actual, JSON.stringify({ n, widows, expected, actual }))
      printed++
      sheets += actual.length
    }
  console.log(
    columns +
      " column layouts and " +
      positions +
      " positions matched Chromium. " +
      printed +
      " print layouts and " +
      sheets +
      " sheets matched Chromium PDF text extracted by Poppler.",
  )
} finally {
  await browser.close()
}
