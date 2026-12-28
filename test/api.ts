import {
  columnGeometry,
  planColumns,
  planPages,
  type FlowBox,
  type ColumnOptions,
  type Fragment,
} from "css-fragmentation-typescript"
const blocks: readonly FlowBox[] = [
  {
    start: 0,
    end: 80,
    style: { "break-inside": "avoid", widows: 3 },
    children: [
      {
        start: 0,
        end: 40,
        lines: [
          { start: 0, end: 20 },
          { start: 20, end: 40 },
        ],
      },
    ],
  },
]
const options: ColumnOptions = { count: 2, gap: 20, width: 420, height: 60, fill: "auto" }
const pages: Fragment[] = planPages(blocks, { height: 70 })
columnGeometry(options).count.toFixed()
planColumns(blocks, options).fragments[0]?.x.toFixed()
pages[0]?.blank?.valueOf()
