import { readFileSync, writeFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import standaloneCode from "ajv/dist/standalone/index.js";
import { compile, type JSONSchema } from "json-schema-to-typescript";

// Generates both files trace.schema.json is the source of: the TypeScript types and a
// dependency-free validator, so the browser checks traces without shipping Ajv.
const banner = "// Generated from trace.schema.json by 'pnpm generate'. Do not edit.";
const read = (): JSONSchema =>
  JSON.parse(readFileSync(new URL("../trace.schema.json", import.meta.url), "utf8"));

// Per-kind rules (allOf with if/then) constrain values, not the shape of an event, and
// json-schema-to-typescript would turn them into an index signature; the types leave them out.
const shape = read();
const event = shape["$defs"]?.["event"];
if (event !== undefined) delete event.allOf;
const types = await compile(shape, "Trace", { bannerComment: banner, additionalProperties: false });
writeFileSync(new URL("../types/trace.ts", import.meta.url), types);

const ajv = new Ajv2020({ strict: true, allErrors: true, code: { source: true, esm: true } });
const code = standaloneCode(ajv, ajv.compile(read() as object));
writeFileSync(new URL("../types/validate.js", import.meta.url), `${banner}\n${code}\n`);
