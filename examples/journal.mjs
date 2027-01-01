// Run `npm run demo` from the repository root.

import { mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { planColumns, planPages } from "css-fragmentation-typescript"

const entries = [
  [
    "06:15",
    "First ferry",
    [
      "At dawn, the pier lights are the",
      "last stars on the water. A bell",
      "rings twice. We step aboard",
      "with two bikes and a map.",
    ],
  ],
  [
    "08:40",
    "The reed beds",
    ["A heron takes flight over the", "marsh. We leave the bikes under", "an alder and follow its shadow."],
  ],
  [
    "10:20",
    "On the ridge",
    [
      "The trail turns steeply above",
      "the trees. Across the lake,",
      "the ferry looks like a white",
      "stitch in a blue blanket.",
    ],
  ],
  [
    "12:10",
    "Lunch by the spring",
    ["Cold water drips from a stone", "spout. A folded letter marks", "the picnic spot on our map."],
  ],
  [
    "14:35",
    "Orchard path",
    ["We duck under low branches.", "The trail smells of apples,", "ripe leaves and rain."],
  ],
  [
    "17:00",
    "Return crossing",
    [
      "The west wind has risen.",
      "Our boat rolls gently as the",
      "last light slips off the ridge.",
      "Tomorrow we will walk the",
      "opposite shore.",
    ],
  ],
]
const rows = [],
  blocks = [],
  unit = 24
for (const [i, [time, title, notes]] of entries.entries()) {
  const start = rows.length * unit
  rows.push({ label: time + "   " + title, title: true })
  blocks.push({
    start,
    end: start + unit,
    style: { "break-after": "avoid", "break-before": i === 3 ? "page" : "auto" },
  })
  const lines = notes.map((label) => {
    const start = rows.length * unit
    rows.push({ label })
    return { start, end: start + unit }
  })
  blocks.push({ start: start + unit, end: rows.length * unit, lines, style: { orphans: 2, widows: 2 } })
}

const pages = planPages(blocks, { height: unit * 16 })
const article = pages
  .map((page, index) => {
    const local = ({ start, end }) => ({ start: start - page.start, end: end - page.start })
    const boxes = blocks
      .filter((b) => b.start < page.end && b.end > page.start)
      .map((b) => ({
        ...local({ start: Math.max(page.start, b.start), end: Math.min(page.end, b.end) }),
        style: b.style,
        lines: b.lines?.filter((l) => l.start >= page.start && l.end <= page.end).map(local),
      }))
    const columns = planColumns(boxes, { width: 640, count: 2, gap: 40 })
    const content = columns.fragments
      .map((f) => {
        const first = (page.start + f.start) / unit,
          last = (page.start + f.end) / unit
        return rows
          .slice(first, last)
          .map(
            ({ label, title }, i) =>
              '<text x="' +
              (f.x + 36) +
              '" y="' +
              (90 + i * unit) +
              '" class="' +
              (title ? "title" : "note") +
              '">' +
              label +
              "</text>",
          )
          .join("")
      })
      .join("")
    return (
      '<article><svg viewBox="0 0 712 360" role="img" aria-label="Journal page ' +
      (index + 1) +
      '"><text x="36" y="35" class="number">PLATE 0' +
      (index + 1) +
      " / 0" +
      pages.length +
      '</text><text x="676" y="35" text-anchor="end" class="number">LAKESHORE JOURNAL</text><path d="M36 52H676 M356 70V310" stroke="#95a39b"/>' +
      content +
      '<text class="number" y="334" x="36">ROWS ' +
      (page.start / unit + 1) +
      " – " +
      page.end / unit +
      " · " +
      page.reason.toUpperCase() +
      "</text></svg></article>"
    )
  })
  .join("")
const output =
  '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Lakeshore journal</title><style>body{max-width:820px;margin:44px auto;background:#e4e9e5;color:#1c4845;padding:0 4%}h1{font:normal 58px Georgia;letter-spacing:-2px;margin:0 0 20px}article{margin:18px 0;background:#fffef9;border:1px solid #bcc7bf}svg{width:100%;display:block;fill:#1c4845}.number{font:bold 12px monospace;letter-spacing:1.5px}.title{font:bold 17px system-ui;fill:#a74526}.note{font:18px Georgia}@media print{article{break-after:page;break-inside:avoid}}</style><h1>One day at the lake</h1>' +
  article
mkdirSync("build", { recursive: true })
writeFileSync("build/journal.html", output)
console.log("Wrote " + pages.length + " pages to " + resolve("build/journal.html"))
