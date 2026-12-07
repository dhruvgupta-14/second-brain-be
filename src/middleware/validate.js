import { Errors } from '../utils/errors.js';

/**
 * Validates and normalises request input with Zod schemas.
 *  • body   → replaces req.body with the parsed (stripped, trimmed) value
 *  • params → res.locals.params
 *  • query  → res.locals.query   (req.query is read-only in Express 5)
 * Unknown keys are dropped, so handlers only ever see fields the schema allows.
 * All problems are reported together as { field: [messages] }.
 */
export const validate = (schemas) => (req, res, next) => {
  const details = {};

  const run = (schema, input, assign) => {
    if (!schema) return;
    const result = schema.safeParse(input);
    if (result.success) return assign(result.data);
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      (details[key] ??= []).push(issue.message);
    }
  };

  run(schemas.params, req.params, (v) => (res.locals.params = v));
  run(schemas.query, req.query, (v) => (res.locals.query = v));
  run(schemas.body, req.body ?? {}, (v) => (req.body = v));

  if (Object.keys(details).length > 0) throw Errors.validation(details);
  next();
};
