const MAX_LENGTH = 200;

// True when a character must never appear in a return path: a control
// character (tab, newline, NUL, DEL) or a backslash. Browsers drop tabs and
// newlines inside URLs and treat "\" like "/", so "/<tab>/evil.com" would turn
// into "//evil.com", a link to another site.
function isForbiddenChar(char: string): boolean {
  const code = char.charCodeAt(0);
  return code <= 0x1f || code === 0x7f || char === "\\";
}

// Is this the login page itself (with or without a query, hash or trailing slash)?
function isLoginPath(path: string): boolean {
  return path === "/login" || /^\/login[/?#]/.test(path);
}

/**
 * After login the user may be sent back to the page they came from, but only
 * to a page of this app. The value comes from a URL, so it is untrusted.
 * Accepts: one leading "/", at most 200 characters. Refuses: "//", "/\",
 * anything with a backslash or control character, a scheme such as
 * "https:", and the login page itself.
 */
export function isSafeReturnPath(path: unknown): path is string {
  if (typeof path !== "string") return false;
  if (path.length === 0 || path.length > MAX_LENGTH) return false;
  // A leading "/" also rules out every scheme ("https:", "javascript:").
  if (path[0] !== "/") return false;
  if (path[1] === "/") return false;
  for (const char of path) {
    if (isForbiddenChar(char)) return false;
  }
  return !isLoginPath(path);
}
