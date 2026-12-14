import test from 'node:test';
import assert from 'node:assert/strict';
import {
  randomCode,
  formatCode,
  normalizeCode,
  b64,
  unb64,
  sha256Hex,
  createSpaceCredentials,
  rewrapSpaceSecret,
  unwrapSpaceSecret,
  deriveContentKey,
  encryptText,
  decryptText,
  encryptBytes,
  decryptBytes
} from '../public/js/crypto.js';

test('邀请码格式', () => {
  for (let i = 0; i < 30; i += 1) {
    const code = randomCode();
    assert.equal(code.length, 8);
    assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
    assert.equal(normalizeCode(formatCode(code)), code);
  }
  assert.equal(formatCode('abcd2345'), 'ABCD-2345');
});

test('base64 往返', () => {
  const bytes = crypto.getRandomValues(new Uint8Array(1024));
  assert.deepEqual(unb64(b64(bytes)), bytes);
  assert.equal(unb64(b64(new TextEncoder().encode('我们'))).length, 6);
});

test('空间密钥：创建、解开、换码', async () => {
  const code = randomCode();
  const credentials = await createSpaceCredentials(code);
  assert.equal(credentials.secret.length, 32);
  assert.equal(credentials.codeHash, await sha256Hex(code));

  const secret = await unwrapSpaceSecret(code, credentials.keyWrap);
  assert.deepEqual(secret, credentials.secret);

  await assert.rejects(
    () => unwrapSpaceSecret('ZZZZ9999', credentials.keyWrap),
    /OperationError|bad decrypt|error/i
  );

  const nextCode = randomCode();
  const rewrapped = await rewrapSpaceSecret(nextCode, credentials.secret);
  assert.equal(rewrapped.codeHash, await sha256Hex(nextCode));
  const nextSecret = await unwrapSpaceSecret(nextCode, rewrapped.keyWrap);
  assert.deepEqual(nextSecret, credentials.secret);
});

test('内容加解密', async () => {
  const code = randomCode();
  const credentials = await createSpaceCredentials(code);
  const key = await deriveContentKey(credentials.secret);

  const payload = await encryptText(key, JSON.stringify({ title: '下雨天', body: '我们' }));
  assert.ok(payload.iv && payload.ct);
  assert.equal(JSON.parse(await decryptText(key, payload)).title, '下雨天');

  const other = await deriveContentKey((await createSpaceCredentials(randomCode())).secret);
  assert.equal(await decryptText(other, payload), null);

  const bytes = crypto.getRandomValues(new Uint8Array(2048));
  const encrypted = await encryptBytes(key, bytes);
  assert.equal(encrypted.length, bytes.length + 12 + 16);
  const decrypted = await decryptBytes(key, encrypted);
  assert.deepEqual(decrypted, bytes);
});
