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
      allOf: [
        {
          description:
            "alloc and free name the heap block and its size in bytes on the reference platform (x86-64, libstdc++ 16), as the model computes it. Added with the vector topic.",
          if: { type: "object", properties: { kind: { enum: ["alloc", "free"] } } },
          then: {
            type: "object",
            properties: {
              data: {
                type: "object",
                required: ["block", "bytes"],
                properties: {
                  block: {
                    description: "Identifies the block within the run, from 1.",
                    type: "integer",
                    minimum: 1,
                  },
                  bytes: { type: "integer", minimum: 0 },
                },
              },
            },
          },
        },
      ],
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
  allOf: [
    {
      description:
        "alloc and free name the heap block and its size in bytes on the reference platform (x86-64, libstdc++ 16), as the model computes it. Added with the vector topic.",
      if: { type: "object", properties: { kind: { enum: ["alloc", "free"] } } },
      then: {
        type: "object",
        properties: {
          data: {
            type: "object",
            required: ["block", "bytes"],
            properties: {
              block: {
                description: "Identifies the block within the run, from 1.",
                type: "integer",
                minimum: 1,
              },
              bytes: { type: "integer", minimum: 0 },
            },
          },
        },
      },
    },
  ],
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
  const _errs2 = errors;
  let valid1 = true;
  const _errs3 = errors;
  if (errors === _errs3) {
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.kind !== undefined) {
        let data0 = data.kind;
        if (!(data0 === "alloc" || data0 === "free")) {
          const err0 = {};
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
      }
    } else {
      const err1 = {};
      if (vErrors === null) {
        vErrors = [err1];
      } else {
        vErrors.push(err1);
      }
      errors++;
    }
  }
  var _valid0 = _errs3 === errors;
  errors = _errs2;
  if (vErrors !== null) {
    if (_errs2) {
      vErrors.length = _errs2;
    } else {
      vErrors = null;
    }
  }
  if (_valid0) {
    const _errs6 = errors;
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.data !== undefined) {
        let data1 = data.data;
        if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
          if (data1.block === undefined) {
            const err2 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/0/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "block" },
              message: "must have required property '" + "block" + "'",
            };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          if (data1.bytes === undefined) {
            const err3 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/0/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "bytes" },
              message: "must have required property '" + "bytes" + "'",
            };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (data1.block !== undefined) {
            let data2 = data1.block;
            if (!(typeof data2 == "number" && !(data2 % 1) && !isNaN(data2) && isFinite(data2))) {
              const err4 = {
                instancePath: instancePath + "/data/block",
                schemaPath: "#/allOf/0/then/properties/data/properties/block/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
            if (typeof data2 == "number" && isFinite(data2)) {
              if (data2 < 1 || isNaN(data2)) {
                const err5 = {
                  instancePath: instancePath + "/data/block",
                  schemaPath: "#/allOf/0/then/properties/data/properties/block/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: 1 },
                  message: "must be >= 1",
                };
                if (vErrors === null) {
                  vErrors = [err5];
                } else {
                  vErrors.push(err5);
                }
                errors++;
              }
            }
          }
          if (data1.bytes !== undefined) {
            let data3 = data1.bytes;
            if (!(typeof data3 == "number" && !(data3 % 1) && !isNaN(data3) && isFinite(data3))) {
              const err6 = {
                instancePath: instancePath + "/data/bytes",
                schemaPath: "#/allOf/0/then/properties/data/properties/bytes/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (typeof data3 == "number" && isFinite(data3)) {
              if (data3 < 0 || isNaN(data3)) {
                const err7 = {
                  instancePath: instancePath + "/data/bytes",
                  schemaPath: "#/allOf/0/then/properties/data/properties/bytes/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: 0 },
                  message: "must be >= 0",
                };
                if (vErrors === null) {
                  vErrors = [err7];
                } else {
                  vErrors.push(err7);
                }
                errors++;
              }
            }
          }
        } else {
          const err8 = {
            instancePath: instancePath + "/data",
            schemaPath: "#/allOf/0/then/properties/data/type",
            keyword: "type",
            params: { type: "object" },
            message: "must be object",
          };
          if (vErrors === null) {
            vErrors = [err8];
          } else {
            vErrors.push(err8);
          }
          errors++;
        }
      }
    } else {
      const err9 = {
        instancePath,
        schemaPath: "#/allOf/0/then/type",
        keyword: "type",
        params: { type: "object" },
        message: "must be object",
      };
      if (vErrors === null) {
        vErrors = [err9];
      } else {
        vErrors.push(err9);
      }
      errors++;
    }
    var _valid0 = _errs6 === errors;
    valid1 = _valid0;
    if (valid1) {
      var props0 = {};
      props0.data = true;
      props0.kind = true;
    }
  }
  if (!valid1) {
    const err10 = {
      instancePath,
      schemaPath: "#/allOf/0/if",
      keyword: "if",
      params: { failingKeyword: "then" },
      message: 'must match "then" schema',
    };
    if (vErrors === null) {
      vErrors = [err10];
    } else {
      vErrors.push(err10);
    }
    errors++;
  }
  if (data && typeof data == "object" && !Array.isArray(data)) {
    if (data.kind === undefined) {
      const err11 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "kind" },
        message: "must have required property '" + "kind" + "'",
      };
      if (vErrors === null) {
        vErrors = [err11];
      } else {
        vErrors.push(err11);
      }
      errors++;
    }
    if (data.file === undefined) {
      const err12 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "file" },
        message: "must have required property '" + "file" + "'",
      };
      if (vErrors === null) {
        vErrors = [err12];
      } else {
        vErrors.push(err12);
      }
      errors++;
    }
    if (data.line === undefined) {
      const err13 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "line" },
        message: "must have required property '" + "line" + "'",
      };
      if (vErrors === null) {
        vErrors = [err13];
      } else {
        vErrors.push(err13);
      }
      errors++;
    }
    if (data.data === undefined) {
      const err14 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "data" },
        message: "must have required property '" + "data" + "'",
      };
      if (vErrors === null) {
        vErrors = [err14];
      } else {
        vErrors.push(err14);
      }
      errors++;
    }
    for (const key0 in data) {
      if (!(key0 === "kind" || key0 === "file" || key0 === "line" || key0 === "data")) {
        const err15 = {
          instancePath,
          schemaPath: "#/additionalProperties",
          keyword: "additionalProperties",
          params: { additionalProperty: key0 },
          message: "must NOT have additional properties",
        };
        if (vErrors === null) {
          vErrors = [err15];
        } else {
          vErrors.push(err15);
        }
        errors++;
      }
    }
    if (data.kind !== undefined) {
      let data4 = data.kind;
      if (
        !(
          data4 === "alloc" ||
          data4 === "free" ||
          data4 === "hash" ||
          data4 === "compare" ||
          data4 === "link" ||
          data4 === "rehash" ||
          data4 === "copy" ||
          data4 === "move" ||
          data4 === "swap" ||
          data4 === "write" ||
          data4 === "visit" ||
          data4 === "push" ||
          data4 === "pop" ||
          data4 === "call" ||
          data4 === "return"
        )
      ) {
        const err16 = {
          instancePath: instancePath + "/kind",
          schemaPath: "#/$defs/kind/enum",
          keyword: "enum",
          params: { allowedValues: schema33.enum },
          message: "must be equal to one of the allowed values",
        };
        if (vErrors === null) {
          vErrors = [err16];
        } else {
          vErrors.push(err16);
        }
        errors++;
      }
    }
    if (data.file !== undefined) {
      let data5 = data.file;
      if (typeof data5 === "string") {
        if (!pattern4.test(data5)) {
          const err17 = {
            instancePath: instancePath + "/file",
            schemaPath: "#/properties/file/pattern",
            keyword: "pattern",
            params: { pattern: "^[^/]" },
            message: 'must match pattern "' + "^[^/]" + '"',
          };
          if (vErrors === null) {
            vErrors = [err17];
          } else {
            vErrors.push(err17);
          }
          errors++;
        }
      } else {
        const err18 = {
          instancePath: instancePath + "/file",
          schemaPath: "#/properties/file/type",
          keyword: "type",
          params: { type: "string" },
          message: "must be string",
        };
        if (vErrors === null) {
          vErrors = [err18];
        } else {
          vErrors.push(err18);
        }
        errors++;
      }
    }
    if (data.line !== undefined) {
      let data6 = data.line;
      if (!(typeof data6 == "number" && !(data6 % 1) && !isNaN(data6) && isFinite(data6))) {
        const err19 = {
          instancePath: instancePath + "/line",
          schemaPath: "#/properties/line/type",
          keyword: "type",
          params: { type: "integer" },
          message: "must be integer",
        };
        if (vErrors === null) {
          vErrors = [err19];
        } else {
          vErrors.push(err19);
        }
        errors++;
      }
      if (typeof data6 == "number" && isFinite(data6)) {
        if (data6 < 1 || isNaN(data6)) {
          const err20 = {
            instancePath: instancePath + "/line",
            schemaPath: "#/properties/line/minimum",
            keyword: "minimum",
            params: { comparison: ">=", limit: 1 },
            message: "must be >= 1",
          };
          if (vErrors === null) {
            vErrors = [err20];
          } else {
            vErrors.push(err20);
          }
          errors++;
        }
      }
    }
    if (data.data !== undefined) {
      let data7 = data.data;
      if (data7 && typeof data7 == "object" && !Array.isArray(data7)) {
        for (const key1 in data7) {
          const _errs23 = errors;
          if (typeof key1 === "string") {
            if (!pattern5.test(key1)) {
              const err21 = {
                instancePath: instancePath + "/data",
                schemaPath: "#/properties/data/propertyNames/pattern",
                keyword: "pattern",
                params: { pattern: "^[a-z][a-z0-9_]*$" },
                message: 'must match pattern "' + "^[a-z][a-z0-9_]*$" + '"',
                propertyName: key1,
              };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
          }
          var valid7 = _errs23 === errors;
          if (!valid7) {
            const err22 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/properties/data/propertyNames",
              keyword: "propertyNames",
              params: { propertyName: key1 },
              message: "property name must be valid",
            };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
        for (const key2 in data7) {
          let data8 = data7[key2];
          const _errs27 = errors;
          let valid10 = false;
          const _errs28 = errors;
          if (!(typeof data8 == "number" && !(data8 % 1) && !isNaN(data8) && isFinite(data8))) {
            const err23 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf/0/type",
              keyword: "type",
              params: { type: "integer" },
              message: "must be integer",
            };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
          if (typeof data8 == "number" && isFinite(data8)) {
            if (data8 > 9007199254740991 || isNaN(data8)) {
              const err24 = {
                instancePath:
                  instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
                schemaPath: "#/$defs/value/anyOf/0/maximum",
                keyword: "maximum",
                params: { comparison: "<=", limit: 9007199254740991 },
                message: "must be <= 9007199254740991",
              };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
            if (data8 < -9007199254740991 || isNaN(data8)) {
              const err25 = {
                instancePath:
                  instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
                schemaPath: "#/$defs/value/anyOf/0/minimum",
                keyword: "minimum",
                params: { comparison: ">=", limit: -9007199254740991 },
                message: "must be >= -9007199254740991",
              };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
          }
          var _valid1 = _errs28 === errors;
          valid10 = valid10 || _valid1;
          const _errs30 = errors;
          if (typeof data8 !== "string") {
            const err26 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf/1/type",
              keyword: "type",
              params: { type: "string" },
              message: "must be string",
            };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
          var _valid1 = _errs30 === errors;
          valid10 = valid10 || _valid1;
          const _errs32 = errors;
          if (typeof data8 !== "boolean") {
            const err27 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf/2/type",
              keyword: "type",
              params: { type: "boolean" },
              message: "must be boolean",
            };
            if (vErrors === null) {
              vErrors = [err27];
            } else {
              vErrors.push(err27);
            }
            errors++;
          }
          var _valid1 = _errs32 === errors;
          valid10 = valid10 || _valid1;
          if (!valid10) {
            const err28 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf",
              keyword: "anyOf",
              params: {},
              message: "must match a schema in anyOf",
            };
            if (vErrors === null) {
              vErrors = [err28];
            } else {
              vErrors.push(err28);
            }
            errors++;
          } else {
            errors = _errs27;
            if (vErrors !== null) {
              if (_errs27) {
                vErrors.length = _errs27;
              } else {
                vErrors = null;
              }
            }
          }
        }
      } else {
        const err29 = {
          instancePath: instancePath + "/data",
          schemaPath: "#/properties/data/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object",
        };
        if (vErrors === null) {
          vErrors = [err29];
        } else {
          vErrors.push(err29);
        }
        errors++;
      }
    }
  } else {
    const err30 = {
      instancePath,
      schemaPath: "#/type",
      keyword: "type",
      params: { type: "object" },
      message: "must be object",
    };
    if (vErrors === null) {
      vErrors = [err30];
    } else {
      vErrors.push(err30);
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
