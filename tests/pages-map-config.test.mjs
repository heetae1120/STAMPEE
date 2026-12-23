import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { randomBytes } from 'node:crypto';
import { pagesMapConfig, publicMapId } from '../scripts/pages-map-config.mjs';

test('no override leaves the existing Pages configuration alone', () => {
  assert.equal(publicMapId(undefined), '');
  assert.equal(publicMapId(''), '');
  assert.throws(()=>pagesMapConfig(''));
});

test('generated Pages script sets only the selected public browser ID', () => {
  const window = {};
  const id = randomBytes(5).toString('hex');
  runInNewContext(pagesMapConfig(id), {window});
  assert.ok(Object.isFrozen(window.STAMPY_MAP_CONFIG));
  assert.deepEqual(Object.keys(window.STAMPY_MAP_CONFIG), ['naverKeyId']);
  assert.equal(window.STAMPY_MAP_CONFIG.naverKeyId,id);
});

test('refuse long credentials, paste errors and script injection without echoing input', () => {
  for (const bad of ['0'.repeat(40), 'example\n', 'a b c', 'a";alert(1)', '<script>', '  ']) {
    assert.throws(() => pagesMapConfig(bad), error => !error.message.includes(bad));
  }
});
