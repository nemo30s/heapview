// Generated from trace.schema.json by 'pnpm generate'. Do not edit.
"use strict";
export const validate = validate20;
export default validate20;
const schema31 = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://nemo30s.github.io/heapview/trace.schema.json",
  title: "Trace",
  description:
    "Events recorded while instrumented C++ runs, in the order they happened. One event is one step of the visual. See docs/adr/0002-trace-format.md.",
  type: "object",
  additionalProperties: false,
  required: ["version", "events"],
  properties: {
    version: {
      description:
        "Major version of this format. Additive changes keep it; anything else bumps it.",
      const: 1,
    },
    truncated: {
      description:
        "True when the run emitted more events than the trace limit (about 10,000) and the rest were dropped.",
      type: "boolean",
    },
    events: { type: "array", items: { $ref: "#/$defs/event" } },
  },
  $defs: {
    event: {
      title: "TraceEvent",
      type: "object",
      additionalProperties: false,
      required: ["kind", "file", "line", "data"],
      properties: {
        kind: { $ref: "#/$defs/kind" },
        file: {
          description: "Repository-relative path of the source file that emitted the event.",
          type: "string",
          pattern: "^[^/]",
        },
        line: {
          description: "1-based line of the emitting call, from std::source_location.",
          type: "integer",
          minimum: 1,
        },
        data: {
          description: "Named values the caption and the visual need for this event.",
          type: "object",
          propertyNames: { pattern: "^[a-z][a-z0-9_]*$" },
          additionalProperties: { $ref: "#/$defs/value" },
        },
      },
    },
    kind: {
      title: "TraceEventKind",
      enum: [
        "alloc",
        "free",
        "hash",
        "compare",
        "link",
        "rehash",
        "copy",
        "move",
        "swap",
        "write",
        "visit",
        "push",
        "pop",
        "call",
        "return",
      ],
    },
    value: {
      title: "TraceValue",
      description:
        "Integers stay within ±(2^53 − 1) so JavaScript reads them exactly; wider values, such as 64-bit hashes, are written as decimal strings.",
      anyOf: [
        { type: "integer", minimum: -9007199254740991, maximum: 9007199254740991 },
        { type: "string" },
        { type: "boolean" },
      ],
    },
  },
};
const schema32 = {
  title: "TraceEvent",
  type: "object",
  additionalProperties: false,
  required: ["kind", "file", "line", "data"],
  properties: {
    kind: { $ref: "#/$defs/kind" },
    file: {
      description: "Repository-relative path of the source file that emitted the event.",
      type: "string",
      pattern: "^[^/]",
    },
    line: {
      description: "1-based line of the emitting call, from std::source_location.",
      type: "integer",
      minimum: 1,
    },
    data: {
      description: "Named values the caption and the visual need for this event.",
      type: "object",
      propertyNames: { pattern: "^[a-z][a-z0-9_]*$" },
      additionalProperties: { $ref: "#/$defs/value" },
    },
  },
};
const schema33 = {
  title: "TraceEventKind",
  enum: [
    "alloc",
    "free",
    "hash",
    "compare",
    "link",
    "rehash",
    "copy",
    "move",
    "swap",
    "write",
    "visit",
    "push",
    "pop",
    "call",
    "return",
  ],
};
const schema34 = {
  title: "TraceValue",
  description:
    "Integers stay within ±(2^53 − 1) so JavaScript reads them exactly; wider values, such as 64-bit hashes, are written as decimal strings.",
  anyOf: [
    { type: "integer", minimum: -9007199254740991, maximum: 9007199254740991 },
    { type: "string" },
    { type: "boolean" },
  ],
};
const pattern4 = new RegExp("^[^/]", "u");
const pattern5 = new RegExp("^[a-z][a-z0-9_]*$", "u");
function validate21(
  data,
  { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {},
) {
  let vErrors = null;
  let errors = 0;
  const evaluated0 = validate21.evaluated;
  if (evaluated0.dynamicProps) {
    evaluated0.props = undefined;
  }
  if (evaluated0.dynamicItems) {
    evaluated0.items = undefined;
  }
  if (data && typeof data == "object" && !Array.isArray(data)) {
    if (data.kind === undefined) {
      const err0 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "kind" },
        message: "must have required property '" + "kind" + "'",
      };
      if (vErrors === null) {
        vErrors = [err0];
      } else {
        vErrors.push(err0);
      }
      errors++;
    }
    if (data.file === undefined) {
      const err1 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "file" },
        message: "must have required property '" + "file" + "'",
      };
      if (vErrors === null) {
        vErrors = [err1];
      } else {
        vErrors.push(err1);
      }
      errors++;
    }
    if (data.line === undefined) {
      const err2 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "line" },
        message: "must have required property '" + "line" + "'",
      };
      if (vErrors === null) {
        vErrors = [err2];
      } else {
        vErrors.push(err2);
      }
      errors++;
    }
    if (data.data === undefined) {
      const err3 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "data" },
        message: "must have required property '" + "data" + "'",
      };
      if (vErrors === null) {
        vErrors = [err3];
      } else {
        vErrors.push(err3);
      }
      errors++;
    }
    for (const key0 in data) {
      if (!(key0 === "kind" || key0 === "file" || key0 === "line" || key0 === "data")) {
        const err4 = {
          instancePath,
          schemaPath: "#/additionalProperties",
          keyword: "additionalProperties",
          params: { additionalProperty: key0 },
          message: "must NOT have additional properties",
        };
        if (vErrors === null) {
          vErrors = [err4];
        } else {
          vErrors.push(err4);
        }
        errors++;
      }
    }
    if (data.kind !== undefined) {
      let data0 = data.kind;
      if (
        !(
          data0 === "alloc" ||
          data0 === "free" ||
          data0 === "hash" ||
          data0 === "compare" ||
          data0 === "link" ||
          data0 === "rehash" ||
          data0 === "copy" ||
          data0 === "move" ||
          data0 === "swap" ||
          data0 === "write" ||
          data0 === "visit" ||
          data0 === "push" ||
          data0 === "pop" ||
          data0 === "call" ||
          data0 === "return"
        )
      ) {
        const err5 = {
          instancePath: instancePath + "/kind",
          schemaPath: "#/$defs/kind/enum",
          keyword: "enum",
          params: { allowedValues: schema33.enum },
          message: "must be equal to one of the allowed values",
        };
        if (vErrors === null) {
          vErrors = [err5];
        } else {
          vErrors.push(err5);
        }
        errors++;
      }
    }
    if (data.file !== undefined) {
      let data1 = data.file;
      if (typeof data1 === "string") {
        if (!pattern4.test(data1)) {
          const err6 = {
            instancePath: instancePath + "/file",
            schemaPath: "#/properties/file/pattern",
            keyword: "pattern",
            params: { pattern: "^[^/]" },
            message: 'must match pattern "' + "^[^/]" + '"',
          };
          if (vErrors === null) {
            vErrors = [err6];
          } else {
            vErrors.push(err6);
          }
          errors++;
        }
      } else {
        const err7 = {
          instancePath: instancePath + "/file",
          schemaPath: "#/properties/file/type",
          keyword: "type",
          params: { type: "string" },
          message: "must be string",
        };
        if (vErrors === null) {
          vErrors = [err7];
        } else {
          vErrors.push(err7);
        }
        errors++;
      }
    }
    if (data.line !== undefined) {
      let data2 = data.line;
      if (!(typeof data2 == "number" && !(data2 % 1) && !isNaN(data2) && isFinite(data2))) {
        const err8 = {
          instancePath: instancePath + "/line",
          schemaPath: "#/properties/line/type",
          keyword: "type",
          params: { type: "integer" },
          message: "must be integer",
        };
        if (vErrors === null) {
          vErrors = [err8];
        } else {
          vErrors.push(err8);
        }
        errors++;
      }
      if (typeof data2 == "number" && isFinite(data2)) {
        if (data2 < 1 || isNaN(data2)) {
          const err9 = {
            instancePath: instancePath + "/line",
            schemaPath: "#/properties/line/minimum",
            keyword: "minimum",
            params: { comparison: ">=", limit: 1 },
            message: "must be >= 1",
          };
          if (vErrors === null) {
            vErrors = [err9];
          } else {
            vErrors.push(err9);
          }
          errors++;
        }
      }
    }
    if (data.data !== undefined) {
      let data3 = data.data;
      if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
        for (const key1 in data3) {
          const _errs10 = errors;
          if (typeof key1 === "string") {
            if (!pattern5.test(key1)) {
              const err10 = {
                instancePath: instancePath + "/data",
                schemaPath: "#/properties/data/propertyNames/pattern",
                keyword: "pattern",
                params: { pattern: "^[a-z][a-z0-9_]*$" },
                message: 'must match pattern "' + "^[a-z][a-z0-9_]*$" + '"',
                propertyName: key1,
              };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          }
          var valid2 = _errs10 === errors;
          if (!valid2) {
            const err11 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/properties/data/propertyNames",
              keyword: "propertyNames",
              params: { propertyName: key1 },
              message: "property name must be valid",
            };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        for (const key2 in data3) {
          let data4 = data3[key2];
          const _errs14 = errors;
          let valid5 = false;
          const _errs15 = errors;
          if (!(typeof data4 == "number" && !(data4 % 1) && !isNaN(data4) && isFinite(data4))) {
            const err12 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf/0/type",
              keyword: "type",
              params: { type: "integer" },
              message: "must be integer",
            };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
          if (typeof data4 == "number" && isFinite(data4)) {
            if (data4 > 9007199254740991 || isNaN(data4)) {
              const err13 = {
                instancePath:
                  instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
                schemaPath: "#/$defs/value/anyOf/0/maximum",
                keyword: "maximum",
                params: { comparison: "<=", limit: 9007199254740991 },
                message: "must be <= 9007199254740991",
              };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data4 < -9007199254740991 || isNaN(data4)) {
              const err14 = {
                instancePath:
                  instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
                schemaPath: "#/$defs/value/anyOf/0/minimum",
                keyword: "minimum",
                params: { comparison: ">=", limit: -9007199254740991 },
                message: "must be >= -9007199254740991",
              };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
          }
          var _valid0 = _errs15 === errors;
          valid5 = valid5 || _valid0;
          const _errs17 = errors;
          if (typeof data4 !== "string") {
            const err15 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf/1/type",
              keyword: "type",
              params: { type: "string" },
              message: "must be string",
            };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
          var _valid0 = _errs17 === errors;
          valid5 = valid5 || _valid0;
          const _errs19 = errors;
          if (typeof data4 !== "boolean") {
            const err16 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf/2/type",
              keyword: "type",
              params: { type: "boolean" },
              message: "must be boolean",
            };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
          var _valid0 = _errs19 === errors;
          valid5 = valid5 || _valid0;
          if (!valid5) {
            const err17 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf",
              keyword: "anyOf",
              params: {},
              message: "must match a schema in anyOf",
            };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          } else {
            errors = _errs14;
            if (vErrors !== null) {
              if (_errs14) {
                vErrors.length = _errs14;
              } else {
                vErrors = null;
              }
            }
          }
        }
      } else {
        const err18 = {
          instancePath: instancePath + "/data",
          schemaPath: "#/properties/data/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object",
        };
        if (vErrors === null) {
          vErrors = [err18];
        } else {
          vErrors.push(err18);
        }
        errors++;
      }
    }
  } else {
    const err19 = {
      instancePath,
      schemaPath: "#/type",
      keyword: "type",
      params: { type: "object" },
      message: "must be object",
    };
    if (vErrors === null) {
      vErrors = [err19];
    } else {
      vErrors.push(err19);
    }
    errors++;
  }
  validate21.errors = vErrors;
  return errors === 0;
}
validate21.evaluated = { props: true, dynamicProps: false, dynamicItems: false };
function validate20(
  data,
  { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {},
) {
  /*# sourceURL="https://nemo30s.github.io/heapview/trace.schema.json" */
  let vErrors = null;
  let errors = 0;
  const evaluated0 = validate20.evaluated;
  if (evaluated0.dynamicProps) {
    evaluated0.props = undefined;
  }
  if (evaluated0.dynamicItems) {
    evaluated0.items = undefined;
  }
  if (data && typeof data == "object" && !Array.isArray(data)) {
    if (data.version === undefined) {
      const err0 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "version" },
        message: "must have required property '" + "version" + "'",
      };
      if (vErrors === null) {
        vErrors = [err0];
      } else {
        vErrors.push(err0);
      }
      errors++;
    }
    if (data.events === undefined) {
      const err1 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "events" },
        message: "must have required property '" + "events" + "'",
      };
      if (vErrors === null) {
        vErrors = [err1];
      } else {
        vErrors.push(err1);
      }
      errors++;
    }
    for (const key0 in data) {
      if (!(key0 === "version" || key0 === "truncated" || key0 === "events")) {
        const err2 = {
          instancePath,
          schemaPath: "#/additionalProperties",
          keyword: "additionalProperties",
          params: { additionalProperty: key0 },
          message: "must NOT have additional properties",
        };
        if (vErrors === null) {
          vErrors = [err2];
        } else {
          vErrors.push(err2);
        }
        errors++;
      }
    }
    if (data.version !== undefined) {
      if (1 !== data.version) {
        const err3 = {
          instancePath: instancePath + "/version",
          schemaPath: "#/properties/version/const",
          keyword: "const",
          params: { allowedValue: 1 },
          message: "must be equal to constant",
        };
        if (vErrors === null) {
          vErrors = [err3];
        } else {
          vErrors.push(err3);
        }
        errors++;
      }
    }
    if (data.truncated !== undefined) {
      if (typeof data.truncated !== "boolean") {
        const err4 = {
          instancePath: instancePath + "/truncated",
          schemaPath: "#/properties/truncated/type",
          keyword: "type",
          params: { type: "boolean" },
          message: "must be boolean",
        };
        if (vErrors === null) {
          vErrors = [err4];
        } else {
          vErrors.push(err4);
        }
        errors++;
      }
    }
    if (data.events !== undefined) {
      let data2 = data.events;
      if (Array.isArray(data2)) {
        const len0 = data2.length;
        for (let i0 = 0; i0 < len0; i0++) {
          if (
            !validate21(data2[i0], {
              instancePath: instancePath + "/events/" + i0,
              parentData: data2,
              parentDataProperty: i0,
              rootData,
              dynamicAnchors,
            })
          ) {
            vErrors = vErrors === null ? validate21.errors : vErrors.concat(validate21.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err5 = {
          instancePath: instancePath + "/events",
          schemaPath: "#/properties/events/type",
          keyword: "type",
          params: { type: "array" },
          message: "must be array",
        };
        if (vErrors === null) {
          vErrors = [err5];
        } else {
          vErrors.push(err5);
        }
        errors++;
      }
    }
  } else {
    const err6 = {
      instancePath,
      schemaPath: "#/type",
      keyword: "type",
      params: { type: "object" },
      message: "must be object",
    };
    if (vErrors === null) {
      vErrors = [err6];
    } else {
      vErrors.push(err6);
    }
    errors++;
  }
  validate20.errors = vErrors;
  return errors === 0;
}
validate20.evaluated = { props: true, dynamicProps: false, dynamicItems: false };
