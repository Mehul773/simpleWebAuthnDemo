/**
 * Consistent, safe logger for learning.
 *
 * SECURITY RULE: Never log passwords, password hashes, private keys,
 * raw session cookies/tokens, or secrets. Only pass non-sensitive metadata
 * or masked/truncated previews.
 */

export function maskEmail(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return '(invalid-email)';
  }
  const [local, domain] = email.split('@');
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function preview(value, head = 6, tail = 4) {
  if (!value || typeof value !== 'string') return '(none)';
  if (value.length <= head + tail + 3) return `${value.slice(0, 3)}...`;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

function formatLine(level, scope, message, meta) {
  const timestamp = new Date().toISOString();
  const base = `${timestamp} [${level}] [${scope}] ${message}`;
  if (!meta || Object.keys(meta).length === 0) return base;
  return `${base} ${JSON.stringify(meta)}`;
}

export const logger = {
  info(scope, message, meta) {
    console.log(formatLine('INFO', scope, message, meta));
  },
  warn(scope, message, meta) {
    console.warn(formatLine('WARN', scope, message, meta));
  },
  error(scope, message, meta) {
    console.error(formatLine('ERROR', scope, message, meta));
  },
};
