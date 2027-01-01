/** Include the message on WebKit, where Error.stack may contain frames only. */
export function formatLogValue(value) {
  if (value && typeof value === 'object' && typeof value.message === 'string') {
    const message = `${value.name || 'Error'}: ${value.message}`;
    const stack = typeof value.stack === 'string' ? value.stack : '';
    return stack.includes(value.message) ? stack : stack ? `${message}\n${stack}` : message;
  }
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value) ?? String(value); }
  catch { return String(value); }
}
