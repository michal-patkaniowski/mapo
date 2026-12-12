// The types in types/index.d.ts and the file format in schema/feature.schema.json say the same thing: every property a type names
// for something authored in feature.json is one the schema knows, so a rename in one cannot go unnoticed in the other.
// (The types may name fewer properties than the schema - they list what the code uses - never more.)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dts = fs.readFileSync(path.join(root, "types", "index.d.ts"), "utf8");
const schema = JSON.parse(fs.readFileSync(path.join(root, "schema", "feature.schema.json"), "utf8"));

/** The property names of `export interface Name { ... }` (the top level only: what is inside a nested { } is skipped). */
function propertiesOf(name) {
  const head = new RegExp(`export interface ${name}(?: extends [\\w, <>"|]+)? \\{`).exec(dts);
  assert.ok(head, `types/index.d.ts has no interface ${name}`);
  let depth = 1, i = head.index + head[0].length;
  const start = i;
  while (depth > 0 && i < dts.length) { if (dts[i] === "{") depth++; else if (dts[i] === "}") depth--; i++; }
  let body = dts.slice(start, i - 1);
  let prev;
  do { prev = body; body = body.replace(/\{[^{}]*\}/g, "{}"); } while (body !== prev);
  body = body.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  return [...body.matchAll(/(?:^|[;\n{,])\s*(?:readonly\s+)?([A-Za-z_]\w*)\??\s*:/g)].map((x) => x[1]);
}

const defs = schema.$defs;
const PAIRS = [
  ["Feature", schema.properties],
  ["Component", defs.component.properties],
  ["Edge", defs.edge.properties],
  ["Requirement", defs.requirement.properties],
  ["Question", defs.question.properties],
  ["Risk", defs.risk.properties],
  ["Decision", defs.decision.properties],
  ["Flow", defs.flow.properties],
  ["Ref", defs.ref.properties],
];

for (const [name, props] of PAIRS) {
  test(`types: every property of ${name} is in the schema`, () => {
    const mine = propertiesOf(name);
    assert.ok(mine.length > 1, `no properties found for ${name}`);
    const unknown = mine.filter((p) => !(p in props));
    assert.deepEqual(unknown, [], `${name} names properties the schema does not have`);
  });
}

test("types: the commits, the commit rule and the flow step match the schema's own shapes", () => {
  const commits = schema.properties.commits.properties;
  assert.deepEqual(propertiesOf("CommitsSpec").filter((p) => !(p in commits)), []);
  assert.deepEqual(propertiesOf("CommitRule").filter((p) => !(p in commits.rule.properties)), []);
  const step = defs.flow.properties.steps.items.properties;
  assert.deepEqual(propertiesOf("FlowStep").filter((p) => !(p in step)), []);
});
