const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Recursively strips MongoDB operator keys (`$...`), dotted keys, and
 * prototype-pollution keys from untrusted request objects in-place.
 */
export function sanitizeValue(value) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      sanitizeValue(value[i]);
    }
    return value;
  }

  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) {
      if (BLOCKED_KEYS.has(key) || key.startsWith("$") || key.includes(".")) {
        delete value[key];
      } else {
        sanitizeValue(value[key]);
      }
    }
  }
  return value;
}

/** Express middleware that sanitizes req.body, req.params, and req.query without mutating Express 5 getters. */
export const sanitizeInput = (req, _res, next) => {
  if (req.body && typeof req.body === "object") sanitizeValue(req.body);
  if (req.params && typeof req.params === "object") sanitizeValue(req.params);
  if (req.query && typeof req.query === "object") sanitizeValue(req.query);
  next();
};

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes special HTML characters before interpolating user strings into email HTML. */
export function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

