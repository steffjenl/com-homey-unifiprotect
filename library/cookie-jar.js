'use strict';

/**
 * Merge the `Set-Cookie` headers of a response into an existing `Cookie` request header.
 * UniFi OS can set more than one cookie, so keeping only the last header loses the session.
 *
 * @param {string|null} current Current `Cookie` header value
 * @param {string[]|string|undefined} setCookieHeaders `res.headers['set-cookie']`
 * @returns {string|null} `name=value` pairs joined with `; `, or null when empty
 */
function mergeCookies(current, setCookieHeaders) {
  const headers = [].concat(setCookieHeaders || []);
  if (headers.length === 0) {
    return current || null;
  }

  const jar = new Map();
  const add = (pair) => {
    const separator = pair.indexOf('=');
    if (separator < 1) return;
    const name = pair.slice(0, separator).trim();
    const value = pair.slice(separator + 1).trim();
    if (value === '' || value === '""') {
      jar.delete(name);
    } else {
      jar.set(name, value);
    }
  };

  String(current || '').split(';').forEach(add);
  // Only the first part of a Set-Cookie header is the cookie, the rest are attributes.
  headers.forEach((header) => add(String(header).split(';')[0]));

  if (jar.size === 0) {
    return null;
  }
  return Array.from(jar, ([name, value]) => `${name}=${value}`).join('; ');
}

/** Cookie names only - safe to log, values are session secrets. */
function cookieNames(cookieHeader) {
  return String(cookieHeader || '')
    .split(';')
    .map((pair) => pair.split('=')[0].trim())
    .filter(Boolean);
}

module.exports = { mergeCookies, cookieNames };
