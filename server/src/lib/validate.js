// Minimal schema validation for request bodies. Each field: { type, required, min, max, enum, pattern }.
// Returns a cleaned object containing only declared fields, or throws a 400 error.
export class ValidationError extends Error {
  constructor(msg) { super(msg); this.status = 400; }
}

export function validate(body, schema) {
  const src = body && typeof body === 'object' ? body : {};
  const out = {};
  for (const [key, rule] of Object.entries(schema)) {
    let v = src[key];
    if (v === undefined || v === null || v === '') {
      if (rule.required) throw new ValidationError(`${rule.label || key} is required`);
      if ('default' in rule) out[key] = rule.default;
      continue;
    }
    switch (rule.type) {
      case 'string':
        if (typeof v !== 'string') throw new ValidationError(`${rule.label || key} must be text`);
        v = v.trim();
        if (rule.min && v.length < rule.min) throw new ValidationError(`${rule.label || key} must be at least ${rule.min} characters`);
        if (rule.max && v.length > rule.max) throw new ValidationError(`${rule.label || key} must be at most ${rule.max} characters`);
        if (rule.pattern && !rule.pattern.test(v)) throw new ValidationError(`${rule.label || key} is not valid`);
        break;
      case 'int':
        v = Number(v);
        if (!Number.isInteger(v)) throw new ValidationError(`${rule.label || key} must be a whole number`);
        if (rule.min != null && v < rule.min) throw new ValidationError(`${rule.label || key} must be ≥ ${rule.min}`);
        if (rule.max != null && v > rule.max) throw new ValidationError(`${rule.label || key} must be ≤ ${rule.max}`);
        break;
      case 'bool':
        v = v === true || v === 'true' || v === 1;
        break;
      case 'array':
        if (!Array.isArray(v)) throw new ValidationError(`${rule.label || key} must be a list`);
        if (rule.max && v.length > rule.max) throw new ValidationError(`${rule.label || key} has too many items`);
        if (rule.of === 'int' && !v.every((x) => Number.isInteger(x))) throw new ValidationError(`${rule.label || key} must contain whole numbers`);
        break;
      default:
        break;
    }
    if (rule.enum && !rule.enum.includes(v)) throw new ValidationError(`${rule.label || key} must be one of: ${rule.enum.join(', ')}`);
    out[key] = v;
  }
  return out;
}

export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
