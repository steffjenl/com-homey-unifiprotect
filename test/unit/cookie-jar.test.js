'use strict';

const { mergeCookies, cookieNames } = require('../../library/cookie-jar');

describe('mergeCookies', () => {
  test('keeps every cookie of a response and drops the attributes', () => {
    const result = mergeCookies(null, ['TOKEN=abc.def; path=/; httponly', 'OTHER=1; Secure']);
    expect(result).toBe('TOKEN=abc.def; OTHER=1');
  });

  test('a later response with another cookie does not replace the session', () => {
    expect(mergeCookies('TOKEN=abc', ['OTHER=2; path=/'])).toBe('TOKEN=abc; OTHER=2');
  });

  test('replaces by name and removes cleared cookies', () => {
    expect(mergeCookies('TOKEN=old; OTHER=1', ['TOKEN=new', 'OTHER=; Max-Age=0'])).toBe('TOKEN=new');
  });

  test('no Set-Cookie header leaves the current value', () => {
    expect(mergeCookies('TOKEN=abc', undefined)).toBe('TOKEN=abc');
    expect(mergeCookies(null, undefined)).toBeNull();
  });

  test('cookieNames never returns values', () => {
    expect(cookieNames('TOKEN=secret; OTHER=1')).toEqual(['TOKEN', 'OTHER']);
  });
});
