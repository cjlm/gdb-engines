import assert from 'node:assert/strict';
import test from 'node:test';
import { soft404Reason } from './soft-404.mjs';

const page = (title) => `<html><head><title>${title}</title></head><body>404 not found</body></html>`;

test('flags a redirect to a not-found path', () => {
  assert.equal(
    soft404Reason('https://www.alibabacloud.com/en/notfound?_p_lc=1', page('Alibaba Cloud')),
    'soft 404: /en/notfound',
  );
  assert.ok(soft404Reason('https://example.com/404.html', ''));
});

test('flags a not-found title', () => {
  for (const title of ['404', '404 - Example', 'Error 404', 'Page not found | Example', 'not found']) {
    assert.ok(soft404Reason('https://example.com/product', page(title)), title);
  }
});

test('reads titles with attributes and surrounding whitespace', () => {
  assert.ok(soft404Reason('https://example.com/', '<title data-x="1">\n  Page Not Found\n</title>'));
});

test('ignores not-found wording in the body or elsewhere in the URL', () => {
  assert.equal(soft404Reason('https://example.com/product?from=/404', page('Example DB')), null);
  assert.equal(soft404Reason('https://example.com/notfound-db/docs', page('Example DB')), null);
});

test('accepts ordinary titles and pages without one', () => {
  assert.equal(soft404Reason('https://example.com/', page('Port 4040 | Example')), null);
  assert.equal(soft404Reason('https://example.com/', '<html></html>'), null);
});
