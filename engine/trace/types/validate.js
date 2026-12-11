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
        {
          description:
            "hash names the key, its hash as a decimal string (64 bits do not fit a JSON number exactly) and the bucket it maps to. Added with the hash set topic.",
          if: { type: "object", properties: { kind: { enum: ["hash"] } } },
          then: {
            type: "object",
            properties: {
              data: {
                type: "object",
                required: ["key", "hash", "bucket"],
                properties: {
                  key: { description: "The key as the container sees it.", $ref: "#/$defs/value" },
                  hash: { type: "string", pattern: "^(0|[1-9][0-9]*)$" },
                  bucket: { type: "integer", minimum: 0 },
                  function: {
                    description:
                      "The public call that hashed the key, such as insert, find or erase. Added with the call editor.",
                    type: "string",
                  },
                },
              },
            },
          },
        },
        {
          description:
            "link names the block a pointer now leads to: the vector's new heap block, the hash set node just linked into the list, or block 0, storage inside the object itself, such as a string's local buffer. Added with the hash set topic; block 0 added with the string topic.",
          if: { type: "object", properties: { kind: { enum: ["link"] } } },
          then: {
            type: "object",
            properties: {
              data: {
                type: "object",
                required: ["block"],
                properties: {
                  block: {
                    description:
                      "Identifies the block within the run, from 1, or 0 for storage inside the object itself.",
                    type: "integer",
                    minimum: 0,
                  },
                },
              },
            },
          },
        },
        {
          description:
            "unlink names the hash set node taken out of the list, the node it followed (after, 0 for the list head) and the node that follows in its place (next, 0 for none). Added with the call editor.",
          if: { type: "object", properties: { kind: { enum: ["unlink"] } } },
          then: {
            type: "object",
            properties: {
              data: {
                type: "object",
                required: ["block", "after", "next"],
                properties: {
                  block: {
                    description: "Identifies the block within the run, from 1.",
                    type: "integer",
                    minimum: 1,
                  },
                  after: { type: "integer", minimum: 0 },
                  next: { type: "integer", minimum: 0 },
                },
              },
            },
          },
        },
        {
          description:
            "rehash names the new bucket count and the one before it. Added with the hash set topic.",
          if: { type: "object", properties: { kind: { enum: ["rehash"] } } },
          then: {
            type: "object",
            properties: {
              data: {
                type: "object",
                required: ["buckets", "previous"],
                properties: {
                  buckets: { type: "integer", minimum: 1 },
                  previous: { type: "integer", minimum: 1 },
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
        "unlink",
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
    {
      description:
        "hash names the key, its hash as a decimal string (64 bits do not fit a JSON number exactly) and the bucket it maps to. Added with the hash set topic.",
      if: { type: "object", properties: { kind: { enum: ["hash"] } } },
      then: {
        type: "object",
        properties: {
          data: {
            type: "object",
            required: ["key", "hash", "bucket"],
            properties: {
              key: { description: "The key as the container sees it.", $ref: "#/$defs/value" },
              hash: { type: "string", pattern: "^(0|[1-9][0-9]*)$" },
              bucket: { type: "integer", minimum: 0 },
              function: {
                description:
                  "The public call that hashed the key, such as insert, find or erase. Added with the call editor.",
                type: "string",
              },
            },
          },
        },
      },
    },
    {
      description:
        "link names the block a pointer now leads to: the vector's new heap block, the hash set node just linked into the list, or block 0, storage inside the object itself, such as a string's local buffer. Added with the hash set topic; block 0 added with the string topic.",
      if: { type: "object", properties: { kind: { enum: ["link"] } } },
      then: {
        type: "object",
        properties: {
          data: {
            type: "object",
            required: ["block"],
            properties: {
              block: {
                description:
                  "Identifies the block within the run, from 1, or 0 for storage inside the object itself.",
                type: "integer",
                minimum: 0,
              },
            },
          },
        },
      },
    },
    {
      description:
        "unlink names the hash set node taken out of the list, the node it followed (after, 0 for the list head) and the node that follows in its place (next, 0 for none). Added with the call editor.",
      if: { type: "object", properties: { kind: { enum: ["unlink"] } } },
      then: {
        type: "object",
        properties: {
          data: {
            type: "object",
            required: ["block", "after", "next"],
            properties: {
              block: {
                description: "Identifies the block within the run, from 1.",
                type: "integer",
                minimum: 1,
              },
              after: { type: "integer", minimum: 0 },
              next: { type: "integer", minimum: 0 },
            },
          },
        },
      },
    },
    {
      description:
        "rehash names the new bucket count and the one before it. Added with the hash set topic.",
      if: { type: "object", properties: { kind: { enum: ["rehash"] } } },
      then: {
        type: "object",
        properties: {
          data: {
            type: "object",
            required: ["buckets", "previous"],
            properties: {
              buckets: { type: "integer", minimum: 1 },
              previous: { type: "integer", minimum: 1 },
            },
          },
        },
      },
    },
  ],
};
const schema33 = {
  title: "TraceValue",
  description:
    "Integers stay within ±(2^53 − 1) so JavaScript reads them exactly; wider values, such as 64-bit hashes, are written as decimal strings.",
  anyOf: [
    { type: "integer", minimum: -9007199254740991, maximum: 9007199254740991 },
    { type: "string" },
    { type: "boolean" },
  ],
};
const schema34 = {
  title: "TraceEventKind",
  enum: [
    "alloc",
    "free",
    "hash",
    "compare",
    "link",
    "unlink",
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
const pattern4 = new RegExp("^(0|[1-9][0-9]*)$", "u");
const pattern5 = new RegExp("^[^/]", "u");
const pattern6 = new RegExp("^[a-z][a-z0-9_]*$", "u");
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
  const _errs15 = errors;
  let valid5 = true;
  const _errs16 = errors;
  if (errors === _errs16) {
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.kind !== undefined) {
        if (!(data.kind === "hash")) {
          const err11 = {};
          if (vErrors === null) {
            vErrors = [err11];
          } else {
            vErrors.push(err11);
          }
          errors++;
        }
      }
    } else {
      const err12 = {};
      if (vErrors === null) {
        vErrors = [err12];
      } else {
        vErrors.push(err12);
      }
      errors++;
    }
  }
  var _valid1 = _errs16 === errors;
  errors = _errs15;
  if (vErrors !== null) {
    if (_errs15) {
      vErrors.length = _errs15;
    } else {
      vErrors = null;
    }
  }
  if (_valid1) {
    const _errs19 = errors;
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.data !== undefined) {
        let data5 = data.data;
        if (data5 && typeof data5 == "object" && !Array.isArray(data5)) {
          if (data5.key === undefined) {
            const err13 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/1/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "key" },
              message: "must have required property '" + "key" + "'",
            };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (data5.hash === undefined) {
            const err14 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/1/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "hash" },
              message: "must have required property '" + "hash" + "'",
            };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
          if (data5.bucket === undefined) {
            const err15 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/1/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "bucket" },
              message: "must have required property '" + "bucket" + "'",
            };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
          if (data5.key !== undefined) {
            let data6 = data5.key;
            const _errs25 = errors;
            let valid10 = false;
            const _errs26 = errors;
            if (!(typeof data6 == "number" && !(data6 % 1) && !isNaN(data6) && isFinite(data6))) {
              const err16 = {
                instancePath: instancePath + "/data/key",
                schemaPath: "#/$defs/value/anyOf/0/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
            if (typeof data6 == "number" && isFinite(data6)) {
              if (data6 > 9007199254740991 || isNaN(data6)) {
                const err17 = {
                  instancePath: instancePath + "/data/key",
                  schemaPath: "#/$defs/value/anyOf/0/maximum",
                  keyword: "maximum",
                  params: { comparison: "<=", limit: 9007199254740991 },
                  message: "must be <= 9007199254740991",
                };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
              if (data6 < -9007199254740991 || isNaN(data6)) {
                const err18 = {
                  instancePath: instancePath + "/data/key",
                  schemaPath: "#/$defs/value/anyOf/0/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: -9007199254740991 },
                  message: "must be >= -9007199254740991",
                };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
            }
            var _valid2 = _errs26 === errors;
            valid10 = valid10 || _valid2;
            const _errs28 = errors;
            if (typeof data6 !== "string") {
              const err19 = {
                instancePath: instancePath + "/data/key",
                schemaPath: "#/$defs/value/anyOf/1/type",
                keyword: "type",
                params: { type: "string" },
                message: "must be string",
              };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            var _valid2 = _errs28 === errors;
            valid10 = valid10 || _valid2;
            const _errs30 = errors;
            if (typeof data6 !== "boolean") {
              const err20 = {
                instancePath: instancePath + "/data/key",
                schemaPath: "#/$defs/value/anyOf/2/type",
                keyword: "type",
                params: { type: "boolean" },
                message: "must be boolean",
              };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
            var _valid2 = _errs30 === errors;
            valid10 = valid10 || _valid2;
            if (!valid10) {
              const err21 = {
                instancePath: instancePath + "/data/key",
                schemaPath: "#/$defs/value/anyOf",
                keyword: "anyOf",
                params: {},
                message: "must match a schema in anyOf",
              };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            } else {
              errors = _errs25;
              if (vErrors !== null) {
                if (_errs25) {
                  vErrors.length = _errs25;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data5.hash !== undefined) {
            let data7 = data5.hash;
            if (typeof data7 === "string") {
              if (!pattern4.test(data7)) {
                const err22 = {
                  instancePath: instancePath + "/data/hash",
                  schemaPath: "#/allOf/1/then/properties/data/properties/hash/pattern",
                  keyword: "pattern",
                  params: { pattern: "^(0|[1-9][0-9]*)$" },
                  message: 'must match pattern "' + "^(0|[1-9][0-9]*)$" + '"',
                };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            } else {
              const err23 = {
                instancePath: instancePath + "/data/hash",
                schemaPath: "#/allOf/1/then/properties/data/properties/hash/type",
                keyword: "type",
                params: { type: "string" },
                message: "must be string",
              };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          }
          if (data5.bucket !== undefined) {
            let data8 = data5.bucket;
            if (!(typeof data8 == "number" && !(data8 % 1) && !isNaN(data8) && isFinite(data8))) {
              const err24 = {
                instancePath: instancePath + "/data/bucket",
                schemaPath: "#/allOf/1/then/properties/data/properties/bucket/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
            if (typeof data8 == "number" && isFinite(data8)) {
              if (data8 < 0 || isNaN(data8)) {
                const err25 = {
                  instancePath: instancePath + "/data/bucket",
                  schemaPath: "#/allOf/1/then/properties/data/properties/bucket/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: 0 },
                  message: "must be >= 0",
                };
                if (vErrors === null) {
                  vErrors = [err25];
                } else {
                  vErrors.push(err25);
                }
                errors++;
              }
            }
          }
          if (data5.function !== undefined) {
            if (typeof data5.function !== "string") {
              const err26 = {
                instancePath: instancePath + "/data/function",
                schemaPath: "#/allOf/1/then/properties/data/properties/function/type",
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
          }
        } else {
          const err27 = {
            instancePath: instancePath + "/data",
            schemaPath: "#/allOf/1/then/properties/data/type",
            keyword: "type",
            params: { type: "object" },
            message: "must be object",
          };
          if (vErrors === null) {
            vErrors = [err27];
          } else {
            vErrors.push(err27);
          }
          errors++;
        }
      }
    } else {
      const err28 = {
        instancePath,
        schemaPath: "#/allOf/1/then/type",
        keyword: "type",
        params: { type: "object" },
        message: "must be object",
      };
      if (vErrors === null) {
        vErrors = [err28];
      } else {
        vErrors.push(err28);
      }
      errors++;
    }
    var _valid1 = _errs19 === errors;
    valid5 = _valid1;
    if (valid5) {
      var props1 = {};
      props1.data = true;
      props1.kind = true;
    }
  }
  if (!valid5) {
    const err29 = {
      instancePath,
      schemaPath: "#/allOf/1/if",
      keyword: "if",
      params: { failingKeyword: "then" },
      message: 'must match "then" schema',
    };
    if (vErrors === null) {
      vErrors = [err29];
    } else {
      vErrors.push(err29);
    }
    errors++;
  }
  if (props0 !== true && props1 !== undefined) {
    if (props1 === true) {
      props0 = true;
    } else {
      props0 = props0 || {};
      Object.assign(props0, props1);
    }
  }
  const _errs39 = errors;
  let valid11 = true;
  const _errs40 = errors;
  if (errors === _errs40) {
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.kind !== undefined) {
        if (!(data.kind === "link")) {
          const err30 = {};
          if (vErrors === null) {
            vErrors = [err30];
          } else {
            vErrors.push(err30);
          }
          errors++;
        }
      }
    } else {
      const err31 = {};
      if (vErrors === null) {
        vErrors = [err31];
      } else {
        vErrors.push(err31);
      }
      errors++;
    }
  }
  var _valid3 = _errs40 === errors;
  errors = _errs39;
  if (vErrors !== null) {
    if (_errs39) {
      vErrors.length = _errs39;
    } else {
      vErrors = null;
    }
  }
  if (_valid3) {
    const _errs43 = errors;
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.data !== undefined) {
        let data11 = data.data;
        if (data11 && typeof data11 == "object" && !Array.isArray(data11)) {
          if (data11.block === undefined) {
            const err32 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/2/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "block" },
              message: "must have required property '" + "block" + "'",
            };
            if (vErrors === null) {
              vErrors = [err32];
            } else {
              vErrors.push(err32);
            }
            errors++;
          }
          if (data11.block !== undefined) {
            let data12 = data11.block;
            if (
              !(typeof data12 == "number" && !(data12 % 1) && !isNaN(data12) && isFinite(data12))
            ) {
              const err33 = {
                instancePath: instancePath + "/data/block",
                schemaPath: "#/allOf/2/then/properties/data/properties/block/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err33];
              } else {
                vErrors.push(err33);
              }
              errors++;
            }
            if (typeof data12 == "number" && isFinite(data12)) {
              if (data12 < 0 || isNaN(data12)) {
                const err34 = {
                  instancePath: instancePath + "/data/block",
                  schemaPath: "#/allOf/2/then/properties/data/properties/block/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: 0 },
                  message: "must be >= 0",
                };
                if (vErrors === null) {
                  vErrors = [err34];
                } else {
                  vErrors.push(err34);
                }
                errors++;
              }
            }
          }
        } else {
          const err35 = {
            instancePath: instancePath + "/data",
            schemaPath: "#/allOf/2/then/properties/data/type",
            keyword: "type",
            params: { type: "object" },
            message: "must be object",
          };
          if (vErrors === null) {
            vErrors = [err35];
          } else {
            vErrors.push(err35);
          }
          errors++;
        }
      }
    } else {
      const err36 = {
        instancePath,
        schemaPath: "#/allOf/2/then/type",
        keyword: "type",
        params: { type: "object" },
        message: "must be object",
      };
      if (vErrors === null) {
        vErrors = [err36];
      } else {
        vErrors.push(err36);
      }
      errors++;
    }
    var _valid3 = _errs43 === errors;
    valid11 = _valid3;
    if (valid11) {
      var props2 = {};
      props2.data = true;
      props2.kind = true;
    }
  }
  if (!valid11) {
    const err37 = {
      instancePath,
      schemaPath: "#/allOf/2/if",
      keyword: "if",
      params: { failingKeyword: "then" },
      message: 'must match "then" schema',
    };
    if (vErrors === null) {
      vErrors = [err37];
    } else {
      vErrors.push(err37);
    }
    errors++;
  }
  if (props0 !== true && props2 !== undefined) {
    if (props2 === true) {
      props0 = true;
    } else {
      props0 = props0 || {};
      Object.assign(props0, props2);
    }
  }
  const _errs50 = errors;
  let valid15 = true;
  const _errs51 = errors;
  if (errors === _errs51) {
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.kind !== undefined) {
        if (!(data.kind === "unlink")) {
          const err38 = {};
          if (vErrors === null) {
            vErrors = [err38];
          } else {
            vErrors.push(err38);
          }
          errors++;
        }
      }
    } else {
      const err39 = {};
      if (vErrors === null) {
        vErrors = [err39];
      } else {
        vErrors.push(err39);
      }
      errors++;
    }
  }
  var _valid4 = _errs51 === errors;
  errors = _errs50;
  if (vErrors !== null) {
    if (_errs50) {
      vErrors.length = _errs50;
    } else {
      vErrors = null;
    }
  }
  if (_valid4) {
    const _errs54 = errors;
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.data !== undefined) {
        let data14 = data.data;
        if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
          if (data14.block === undefined) {
            const err40 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/3/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "block" },
              message: "must have required property '" + "block" + "'",
            };
            if (vErrors === null) {
              vErrors = [err40];
            } else {
              vErrors.push(err40);
            }
            errors++;
          }
          if (data14.after === undefined) {
            const err41 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/3/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "after" },
              message: "must have required property '" + "after" + "'",
            };
            if (vErrors === null) {
              vErrors = [err41];
            } else {
              vErrors.push(err41);
            }
            errors++;
          }
          if (data14.next === undefined) {
            const err42 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/3/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "next" },
              message: "must have required property '" + "next" + "'",
            };
            if (vErrors === null) {
              vErrors = [err42];
            } else {
              vErrors.push(err42);
            }
            errors++;
          }
          if (data14.block !== undefined) {
            let data15 = data14.block;
            if (
              !(typeof data15 == "number" && !(data15 % 1) && !isNaN(data15) && isFinite(data15))
            ) {
              const err43 = {
                instancePath: instancePath + "/data/block",
                schemaPath: "#/allOf/3/then/properties/data/properties/block/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err43];
              } else {
                vErrors.push(err43);
              }
              errors++;
            }
            if (typeof data15 == "number" && isFinite(data15)) {
              if (data15 < 1 || isNaN(data15)) {
                const err44 = {
                  instancePath: instancePath + "/data/block",
                  schemaPath: "#/allOf/3/then/properties/data/properties/block/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: 1 },
                  message: "must be >= 1",
                };
                if (vErrors === null) {
                  vErrors = [err44];
                } else {
                  vErrors.push(err44);
                }
                errors++;
              }
            }
          }
          if (data14.after !== undefined) {
            let data16 = data14.after;
            if (
              !(typeof data16 == "number" && !(data16 % 1) && !isNaN(data16) && isFinite(data16))
            ) {
              const err45 = {
                instancePath: instancePath + "/data/after",
                schemaPath: "#/allOf/3/then/properties/data/properties/after/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err45];
              } else {
                vErrors.push(err45);
              }
              errors++;
            }
            if (typeof data16 == "number" && isFinite(data16)) {
              if (data16 < 0 || isNaN(data16)) {
                const err46 = {
                  instancePath: instancePath + "/data/after",
                  schemaPath: "#/allOf/3/then/properties/data/properties/after/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: 0 },
                  message: "must be >= 0",
                };
                if (vErrors === null) {
                  vErrors = [err46];
                } else {
                  vErrors.push(err46);
                }
                errors++;
              }
            }
          }
          if (data14.next !== undefined) {
            let data17 = data14.next;
            if (
              !(typeof data17 == "number" && !(data17 % 1) && !isNaN(data17) && isFinite(data17))
            ) {
              const err47 = {
                instancePath: instancePath + "/data/next",
                schemaPath: "#/allOf/3/then/properties/data/properties/next/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err47];
              } else {
                vErrors.push(err47);
              }
              errors++;
            }
            if (typeof data17 == "number" && isFinite(data17)) {
              if (data17 < 0 || isNaN(data17)) {
                const err48 = {
                  instancePath: instancePath + "/data/next",
                  schemaPath: "#/allOf/3/then/properties/data/properties/next/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: 0 },
                  message: "must be >= 0",
                };
                if (vErrors === null) {
                  vErrors = [err48];
                } else {
                  vErrors.push(err48);
                }
                errors++;
              }
            }
          }
        } else {
          const err49 = {
            instancePath: instancePath + "/data",
            schemaPath: "#/allOf/3/then/properties/data/type",
            keyword: "type",
            params: { type: "object" },
            message: "must be object",
          };
          if (vErrors === null) {
            vErrors = [err49];
          } else {
            vErrors.push(err49);
          }
          errors++;
        }
      }
    } else {
      const err50 = {
        instancePath,
        schemaPath: "#/allOf/3/then/type",
        keyword: "type",
        params: { type: "object" },
        message: "must be object",
      };
      if (vErrors === null) {
        vErrors = [err50];
      } else {
        vErrors.push(err50);
      }
      errors++;
    }
    var _valid4 = _errs54 === errors;
    valid15 = _valid4;
    if (valid15) {
      var props3 = {};
      props3.data = true;
      props3.kind = true;
    }
  }
  if (!valid15) {
    const err51 = {
      instancePath,
      schemaPath: "#/allOf/3/if",
      keyword: "if",
      params: { failingKeyword: "then" },
      message: 'must match "then" schema',
    };
    if (vErrors === null) {
      vErrors = [err51];
    } else {
      vErrors.push(err51);
    }
    errors++;
  }
  if (props0 !== true && props3 !== undefined) {
    if (props3 === true) {
      props0 = true;
    } else {
      props0 = props0 || {};
      Object.assign(props0, props3);
    }
  }
  const _errs65 = errors;
  let valid19 = true;
  const _errs66 = errors;
  if (errors === _errs66) {
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.kind !== undefined) {
        if (!(data.kind === "rehash")) {
          const err52 = {};
          if (vErrors === null) {
            vErrors = [err52];
          } else {
            vErrors.push(err52);
          }
          errors++;
        }
      }
    } else {
      const err53 = {};
      if (vErrors === null) {
        vErrors = [err53];
      } else {
        vErrors.push(err53);
      }
      errors++;
    }
  }
  var _valid5 = _errs66 === errors;
  errors = _errs65;
  if (vErrors !== null) {
    if (_errs65) {
      vErrors.length = _errs65;
    } else {
      vErrors = null;
    }
  }
  if (_valid5) {
    const _errs69 = errors;
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.data !== undefined) {
        let data19 = data.data;
        if (data19 && typeof data19 == "object" && !Array.isArray(data19)) {
          if (data19.buckets === undefined) {
            const err54 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/4/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "buckets" },
              message: "must have required property '" + "buckets" + "'",
            };
            if (vErrors === null) {
              vErrors = [err54];
            } else {
              vErrors.push(err54);
            }
            errors++;
          }
          if (data19.previous === undefined) {
            const err55 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/allOf/4/then/properties/data/required",
              keyword: "required",
              params: { missingProperty: "previous" },
              message: "must have required property '" + "previous" + "'",
            };
            if (vErrors === null) {
              vErrors = [err55];
            } else {
              vErrors.push(err55);
            }
            errors++;
          }
          if (data19.buckets !== undefined) {
            let data20 = data19.buckets;
            if (
              !(typeof data20 == "number" && !(data20 % 1) && !isNaN(data20) && isFinite(data20))
            ) {
              const err56 = {
                instancePath: instancePath + "/data/buckets",
                schemaPath: "#/allOf/4/then/properties/data/properties/buckets/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err56];
              } else {
                vErrors.push(err56);
              }
              errors++;
            }
            if (typeof data20 == "number" && isFinite(data20)) {
              if (data20 < 1 || isNaN(data20)) {
                const err57 = {
                  instancePath: instancePath + "/data/buckets",
                  schemaPath: "#/allOf/4/then/properties/data/properties/buckets/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: 1 },
                  message: "must be >= 1",
                };
                if (vErrors === null) {
                  vErrors = [err57];
                } else {
                  vErrors.push(err57);
                }
                errors++;
              }
            }
          }
          if (data19.previous !== undefined) {
            let data21 = data19.previous;
            if (
              !(typeof data21 == "number" && !(data21 % 1) && !isNaN(data21) && isFinite(data21))
            ) {
              const err58 = {
                instancePath: instancePath + "/data/previous",
                schemaPath: "#/allOf/4/then/properties/data/properties/previous/type",
                keyword: "type",
                params: { type: "integer" },
                message: "must be integer",
              };
              if (vErrors === null) {
                vErrors = [err58];
              } else {
                vErrors.push(err58);
              }
              errors++;
            }
            if (typeof data21 == "number" && isFinite(data21)) {
              if (data21 < 1 || isNaN(data21)) {
                const err59 = {
                  instancePath: instancePath + "/data/previous",
                  schemaPath: "#/allOf/4/then/properties/data/properties/previous/minimum",
                  keyword: "minimum",
                  params: { comparison: ">=", limit: 1 },
                  message: "must be >= 1",
                };
                if (vErrors === null) {
                  vErrors = [err59];
                } else {
                  vErrors.push(err59);
                }
                errors++;
              }
            }
          }
        } else {
          const err60 = {
            instancePath: instancePath + "/data",
            schemaPath: "#/allOf/4/then/properties/data/type",
            keyword: "type",
            params: { type: "object" },
            message: "must be object",
          };
          if (vErrors === null) {
            vErrors = [err60];
          } else {
            vErrors.push(err60);
          }
          errors++;
        }
      }
    } else {
      const err61 = {
        instancePath,
        schemaPath: "#/allOf/4/then/type",
        keyword: "type",
        params: { type: "object" },
        message: "must be object",
      };
      if (vErrors === null) {
        vErrors = [err61];
      } else {
        vErrors.push(err61);
      }
      errors++;
    }
    var _valid5 = _errs69 === errors;
    valid19 = _valid5;
    if (valid19) {
      var props4 = {};
      props4.data = true;
      props4.kind = true;
    }
  }
  if (!valid19) {
    const err62 = {
      instancePath,
      schemaPath: "#/allOf/4/if",
      keyword: "if",
      params: { failingKeyword: "then" },
      message: 'must match "then" schema',
    };
    if (vErrors === null) {
      vErrors = [err62];
    } else {
      vErrors.push(err62);
    }
    errors++;
  }
  if (props0 !== true && props4 !== undefined) {
    if (props4 === true) {
      props0 = true;
    } else {
      props0 = props0 || {};
      Object.assign(props0, props4);
    }
  }
  if (data && typeof data == "object" && !Array.isArray(data)) {
    if (data.kind === undefined) {
      const err63 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "kind" },
        message: "must have required property '" + "kind" + "'",
      };
      if (vErrors === null) {
        vErrors = [err63];
      } else {
        vErrors.push(err63);
      }
      errors++;
    }
    if (data.file === undefined) {
      const err64 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "file" },
        message: "must have required property '" + "file" + "'",
      };
      if (vErrors === null) {
        vErrors = [err64];
      } else {
        vErrors.push(err64);
      }
      errors++;
    }
    if (data.line === undefined) {
      const err65 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "line" },
        message: "must have required property '" + "line" + "'",
      };
      if (vErrors === null) {
        vErrors = [err65];
      } else {
        vErrors.push(err65);
      }
      errors++;
    }
    if (data.data === undefined) {
      const err66 = {
        instancePath,
        schemaPath: "#/required",
        keyword: "required",
        params: { missingProperty: "data" },
        message: "must have required property '" + "data" + "'",
      };
      if (vErrors === null) {
        vErrors = [err66];
      } else {
        vErrors.push(err66);
      }
      errors++;
    }
    for (const key0 in data) {
      if (!(key0 === "kind" || key0 === "file" || key0 === "line" || key0 === "data")) {
        const err67 = {
          instancePath,
          schemaPath: "#/additionalProperties",
          keyword: "additionalProperties",
          params: { additionalProperty: key0 },
          message: "must NOT have additional properties",
        };
        if (vErrors === null) {
          vErrors = [err67];
        } else {
          vErrors.push(err67);
        }
        errors++;
      }
    }
    if (data.kind !== undefined) {
      let data22 = data.kind;
      if (
        !(
          data22 === "alloc" ||
          data22 === "free" ||
          data22 === "hash" ||
          data22 === "compare" ||
          data22 === "link" ||
          data22 === "unlink" ||
          data22 === "rehash" ||
          data22 === "copy" ||
          data22 === "move" ||
          data22 === "swap" ||
          data22 === "write" ||
          data22 === "visit" ||
          data22 === "push" ||
          data22 === "pop" ||
          data22 === "call" ||
          data22 === "return"
        )
      ) {
        const err68 = {
          instancePath: instancePath + "/kind",
          schemaPath: "#/$defs/kind/enum",
          keyword: "enum",
          params: { allowedValues: schema34.enum },
          message: "must be equal to one of the allowed values",
        };
        if (vErrors === null) {
          vErrors = [err68];
        } else {
          vErrors.push(err68);
        }
        errors++;
      }
    }
    if (data.file !== undefined) {
      let data23 = data.file;
      if (typeof data23 === "string") {
        if (!pattern5.test(data23)) {
          const err69 = {
            instancePath: instancePath + "/file",
            schemaPath: "#/properties/file/pattern",
            keyword: "pattern",
            params: { pattern: "^[^/]" },
            message: 'must match pattern "' + "^[^/]" + '"',
          };
          if (vErrors === null) {
            vErrors = [err69];
          } else {
            vErrors.push(err69);
          }
          errors++;
        }
      } else {
        const err70 = {
          instancePath: instancePath + "/file",
          schemaPath: "#/properties/file/type",
          keyword: "type",
          params: { type: "string" },
          message: "must be string",
        };
        if (vErrors === null) {
          vErrors = [err70];
        } else {
          vErrors.push(err70);
        }
        errors++;
      }
    }
    if (data.line !== undefined) {
      let data24 = data.line;
      if (!(typeof data24 == "number" && !(data24 % 1) && !isNaN(data24) && isFinite(data24))) {
        const err71 = {
          instancePath: instancePath + "/line",
          schemaPath: "#/properties/line/type",
          keyword: "type",
          params: { type: "integer" },
          message: "must be integer",
        };
        if (vErrors === null) {
          vErrors = [err71];
        } else {
          vErrors.push(err71);
        }
        errors++;
      }
      if (typeof data24 == "number" && isFinite(data24)) {
        if (data24 < 1 || isNaN(data24)) {
          const err72 = {
            instancePath: instancePath + "/line",
            schemaPath: "#/properties/line/minimum",
            keyword: "minimum",
            params: { comparison: ">=", limit: 1 },
            message: "must be >= 1",
          };
          if (vErrors === null) {
            vErrors = [err72];
          } else {
            vErrors.push(err72);
          }
          errors++;
        }
      }
    }
    if (data.data !== undefined) {
      let data25 = data.data;
      if (data25 && typeof data25 == "object" && !Array.isArray(data25)) {
        for (const key1 in data25) {
          const _errs86 = errors;
          if (typeof key1 === "string") {
            if (!pattern6.test(key1)) {
              const err73 = {
                instancePath: instancePath + "/data",
                schemaPath: "#/properties/data/propertyNames/pattern",
                keyword: "pattern",
                params: { pattern: "^[a-z][a-z0-9_]*$" },
                message: 'must match pattern "' + "^[a-z][a-z0-9_]*$" + '"',
                propertyName: key1,
              };
              if (vErrors === null) {
                vErrors = [err73];
              } else {
                vErrors.push(err73);
              }
              errors++;
            }
          }
          var valid25 = _errs86 === errors;
          if (!valid25) {
            const err74 = {
              instancePath: instancePath + "/data",
              schemaPath: "#/properties/data/propertyNames",
              keyword: "propertyNames",
              params: { propertyName: key1 },
              message: "property name must be valid",
            };
            if (vErrors === null) {
              vErrors = [err74];
            } else {
              vErrors.push(err74);
            }
            errors++;
          }
        }
        for (const key2 in data25) {
          let data26 = data25[key2];
          const _errs90 = errors;
          let valid28 = false;
          const _errs91 = errors;
          if (!(typeof data26 == "number" && !(data26 % 1) && !isNaN(data26) && isFinite(data26))) {
            const err75 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf/0/type",
              keyword: "type",
              params: { type: "integer" },
              message: "must be integer",
            };
            if (vErrors === null) {
              vErrors = [err75];
            } else {
              vErrors.push(err75);
            }
            errors++;
          }
          if (typeof data26 == "number" && isFinite(data26)) {
            if (data26 > 9007199254740991 || isNaN(data26)) {
              const err76 = {
                instancePath:
                  instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
                schemaPath: "#/$defs/value/anyOf/0/maximum",
                keyword: "maximum",
                params: { comparison: "<=", limit: 9007199254740991 },
                message: "must be <= 9007199254740991",
              };
              if (vErrors === null) {
                vErrors = [err76];
              } else {
                vErrors.push(err76);
              }
              errors++;
            }
            if (data26 < -9007199254740991 || isNaN(data26)) {
              const err77 = {
                instancePath:
                  instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
                schemaPath: "#/$defs/value/anyOf/0/minimum",
                keyword: "minimum",
                params: { comparison: ">=", limit: -9007199254740991 },
                message: "must be >= -9007199254740991",
              };
              if (vErrors === null) {
                vErrors = [err77];
              } else {
                vErrors.push(err77);
              }
              errors++;
            }
          }
          var _valid6 = _errs91 === errors;
          valid28 = valid28 || _valid6;
          const _errs93 = errors;
          if (typeof data26 !== "string") {
            const err78 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf/1/type",
              keyword: "type",
              params: { type: "string" },
              message: "must be string",
            };
            if (vErrors === null) {
              vErrors = [err78];
            } else {
              vErrors.push(err78);
            }
            errors++;
          }
          var _valid6 = _errs93 === errors;
          valid28 = valid28 || _valid6;
          const _errs95 = errors;
          if (typeof data26 !== "boolean") {
            const err79 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf/2/type",
              keyword: "type",
              params: { type: "boolean" },
              message: "must be boolean",
            };
            if (vErrors === null) {
              vErrors = [err79];
            } else {
              vErrors.push(err79);
            }
            errors++;
          }
          var _valid6 = _errs95 === errors;
          valid28 = valid28 || _valid6;
          if (!valid28) {
            const err80 = {
              instancePath: instancePath + "/data/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/$defs/value/anyOf",
              keyword: "anyOf",
              params: {},
              message: "must match a schema in anyOf",
            };
            if (vErrors === null) {
              vErrors = [err80];
            } else {
              vErrors.push(err80);
            }
            errors++;
          } else {
            errors = _errs90;
            if (vErrors !== null) {
              if (_errs90) {
                vErrors.length = _errs90;
              } else {
                vErrors = null;
              }
            }
          }
        }
      } else {
        const err81 = {
          instancePath: instancePath + "/data",
          schemaPath: "#/properties/data/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object",
        };
        if (vErrors === null) {
          vErrors = [err81];
        } else {
          vErrors.push(err81);
        }
        errors++;
      }
    }
  } else {
    const err82 = {
      instancePath,
      schemaPath: "#/type",
      keyword: "type",
      params: { type: "object" },
      message: "must be object",
    };
    if (vErrors === null) {
      vErrors = [err82];
    } else {
      vErrors.push(err82);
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
