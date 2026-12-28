import { strict as assert } from "node:assert"
import { execFileSync } from "node:child_process"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
const cwd = mkdtempSync(join(tmpdir(), "fragmentation-consumer-"))
const run = (cmd, args) => execFileSync(cmd, args, { cwd, encoding: "utf8" })
const write = (name, data) => writeFileSync(join(cwd, name), JSON.stringify(data))
try {
  const [tar] = JSON.parse(
    execFileSync("npm", ["pack", "--silent", "--json", "--pack-destination", cwd], { encoding: "utf8" }),
  )
  const names = new Set(tar.files.map((file) => file.path))
  for (const file of ["dist/index.js", "dist/index.d.ts", "examples/journal.mjs", "README.md", "LICENSE"])
    assert(names.has(file), file)
  for (const name of names)
    assert(!/^(test|src|node_modules|scripts|build)\/|\.(wasm|node)$/.test(name), name)
  write("package.json", { name: "consumer", private: true, type: "module" })
  run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", join(cwd, tar.filename)])
  copyFileSync("test/api.ts", join(cwd, "api.ts"))
  write("tsconfig.json", {
    compilerOptions: {
      module: "NodeNext",
      target: "ES2022",
      types: [],
      lib: ["ES2022"],
      strict: true,
      noEmit: true,
    },
    files: ["api.ts"],
  })
  run(resolve("node_modules/.bin/tsc"), ["-p", "tsconfig.json"])
  const probe = run(process.execPath, [
    "--input-type=module",
    "-e",
    `
    import {planPages,planColumns} from 'css-fragmentation-typescript'
    const boxes=[{start:0,end:80,style:{"break-inside":"avoid"}},{start:80,end:120,atomic:true}]
    console.log(JSON.stringify([planPages(boxes,{height:100}).map(p=>p.end),planColumns(boxes,{width:220,count:2,gap:20}).height]))
  `,
  ])
  assert.deepEqual(JSON.parse(probe), [[80, 120], 80])
  run(process.execPath, ["node_modules/css-fragmentation-typescript/examples/journal.mjs"])
  const sample = readFileSync(join(cwd, "build/journal.html"), "utf8")
  assert(sample.includes("Return crossing") && sample.includes("First ferry"))
  assert(sample.split("<article>").length >= 3)
  console.log(tar.filename + " passed offline installation, strict TypeScript, Node and journal demo checks.")
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
