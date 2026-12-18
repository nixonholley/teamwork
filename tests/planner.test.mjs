import test from "node:test"
import assert from "node:assert/strict"
import { plan } from "../src/planner.mjs"

// REQ-005 AC-005-1: disjoint repositories produce one wave
test("REQ-005 AC-005-1: disjoint repos produce a single wave", () => {
  const r = plan([
    { path: "a", role: "primary", owns: ["a/**"] },
    { path: "b", role: "dependency", owns: ["b/**"] },
  ])
  assert.equal(r.waves.length, 1)
  assert.deepEqual(r.waves[0].sort(), ["a", "b"])
})

// REQ-005 AC-005-2: dependency ordering produces ordered waves
test("REQ-005 AC-005-2: dependent repos produce ordered waves", () => {
  const r = plan([
    { path: "lib", role: "dependency", owns: ["lib/**"] },
    { path: "app", role: "primary", dependsOn: ["lib"], owns: ["app/**"] },
  ])
  assert.equal(r.waves.length, 2)
  assert.deepEqual(r.waves[0], ["lib"])
  assert.deepEqual(r.waves[1], ["app"])
})

// REQ-005 AC-005-3: cycle produces explicit warning
test("REQ-005 AC-005-3: dependency cycle produces explicit cycle warning", () => {
  const r = plan([
    { path: "a", role: "primary", dependsOn: ["b"], owns: ["a/**"] },
    { path: "b", role: "dependency", dependsOn: ["a"], owns: ["b/**"] },
  ])
  assert.ok(r.cycles.length >= 1)
  assert.ok(r.cycles[0].includes("a"))
})

// REQ-005 AC-005-4: shared-file warning
test("REQ-005 AC-005-4: overlapping owns declarations produce a shared-file warning", () => {
  const r = plan([
    { path: "a", role: "primary", owns: ["shared/x.ts"] },
    { path: "b", role: "dependency", owns: ["shared/x.ts"] },
  ])
  assert.equal(r.sharedFiles.length, 1)
  assert.equal(r.sharedFiles[0].file, "shared/x.ts")
  assert.deepEqual(r.sharedFiles[0].repos.sort(), ["a", "b"])
})

// REQ-005 AC-005-5: rows report owner role and wave position
test("REQ-005 AC-005-5: rows report role and wave position per repo", () => {
  const r = plan([
    { path: "lib", role: "dependency", owns: ["lib/**"] },
    { path: "app", role: "primary", dependsOn: ["lib"], owns: ["app/**"] },
  ])
  const app = r.rows.find((x) => x.path === "app")
  assert.equal(app.role, "primary")
  assert.equal(app.wave, 1)
})

// REQ-005 D6/D7: normalized glob overlap, duplicate paths, self-cycles
test("REQ-005 D6/D7: src/** overlaps src/commands.mjs", () => {
  const r = plan([
    { path: "a", role: "primary", owns: ["src/**"] },
    { path: "b", role: "dependency", owns: ["src/commands.mjs"] },
  ])
  assert.ok(r.sharedFiles.length >= 1)
  assert.deepEqual(r.sharedFiles[0].repos.sort(), ["a", "b"])
})

test("REQ-005 D6/D7: duplicate repo path dedupes with warning", () => {
  const r = plan([
    { path: "a", role: "primary", owns: ["a/**"] },
    { path: "a", role: "duplicate", owns: ["b/**"] },
  ])
  assert.equal(r.duplicatePaths.length, 1)
  assert.equal(r.rows.length, 1)
  assert.ok(r.warnings.some((w) => w.includes("duplicate repo path")))
})

test("REQ-005 D6/D7: self-cycle reports warning and self-cycle repo lands in Wave 1 with no empty layers", () => {
  const r = plan([
    { path: "solo", role: "primary", dependsOn: ["solo"], owns: ["solo/**"] },
  ])
  assert.equal(r.cycles.length, 1)
  assert.deepEqual(r.cycles[0], ["solo", "solo"])
  assert.equal(r.waves.length, 1)
  assert.deepEqual(r.waves[0], ["solo"])
  assert.equal(r.rows[0].wave, 0)
})

// REQ-005 R4: planner never throws on invalid entries; unknown dependencies reported
test("REQ-005 R4: invalid entries skipped with warnings, valid graph intact", () => {
  const r = plan([
    null, 42, "x",
    { path: "" },
    { path: 123 },
    { path: "a", role: "primary", owns: "src/**", dependsOn: ["", "b"] },
    { path: "b", role: "dependency", owns: [42, "lib/**"] },
    { path: "c", role: "primary", dependsOn: ["ghost"] },
  ])
  assert.equal(r.rows.length, 3) // a, b, c
  assert.ok(r.warnings.some((w) => w.includes("invalid repo entry skipped")))
  assert.ok(r.warnings.some((w) => w.includes("invalid dependsOn entry dropped")))
  assert.ok(r.warnings.some((w) => w.includes("invalid owns entry dropped")))
  assert.ok(r.warnings.some((w) => w.includes("unknown dependency ghost of c")))
})

test("REQ-005 R4: valid graph waves/cycles/shared-file preserved under invalid entries", () => {
  const r = plan([
    { path: "lib", role: "dependency", owns: ["lib/**"] },
    null, "garbage",
    { path: "app", role: "primary", dependsOn: ["lib"], owns: ["app/**"] },
    { path: "app", role: "dup", owns: ["x"] }, // duplicate path
  ])
  assert.equal(r.waves.length, 2)
  assert.deepEqual(r.waves[0], ["lib"])
  assert.deepEqual(r.waves[1], ["app"])
  assert.equal(r.duplicatePaths.length, 1)
})
