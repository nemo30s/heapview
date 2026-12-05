import type { Trace } from "./trace.ts";

/** One reason a value failed trace.schema.json. */
export interface ValidationError {
  instancePath: string;
  message?: string;
}

/**
 * trace.schema.json compiled by `pnpm generate` (validate.js). After a failed call, `errors` lists
 * every reason.
 */
export declare const validate: ((data: unknown) => data is Trace) & {
  errors?: ValidationError[] | null;
};

export default validate;
