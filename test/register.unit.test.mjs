import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare } from 'bcrypt';
import { BcryptPasswordHasher } from '../dist/auth/password-hasher.js';

test('Bcrypt produce un hash verificable sin conservar la contraseña', async () => {
  const password = 'ClaveSegura123';
  const derived = await new BcryptPasswordHasher().hash(password);
  assert.notEqual(derived, password);
  assert.match(derived, /^\$2[aby]\$12\$/);
  assert.equal(await compare(password, derived), true);
});
