import { readFileSync, writeFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import standaloneCode from "ajv/dist/standalone/index.js";

// Compiles trace.schema.json into a dependency-free validator, so the browser checks traces
// against the schema without shipping Ajv.
const schema: unknown = JSON.parse(
  readFileSync(new URL("../trace.schema.json", import.meta.url), "utf8"),
);
const ajv = new Ajv2020({ strict: true, allErrors: true, code: { source: true, esm: true } });
const code = standaloneCode(ajv, ajv.compile(schema as object));

writeFileSync(
  new URL("../types/validate.js", import.meta.url),
  `// Generated from trace.schema.json by 'pnpm generate'. Do not edit.\n${code}\n`,
);
