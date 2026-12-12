import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidUsernameFormat,
  normalizeUsernameHandle,
  resolveLoginIdentifier,
  toAuthEmail,
} from './authLogic.ts';

test('normalizeUsernameHandle trims and lowercases handles', () => {
  assert.equal(normalizeUsernameHandle('  Yasser.Amer  '), 'yasser.amer');
  assert.equal(normalizeUsernameHandle('Omar.Diyala'), 'omar.diyala');
});

test('isValidUsernameFormat validates allowed SDA handle characters', () => {
  assert.equal(isValidUsernameFormat('yasser.amer'), true);
  assert.equal(isValidUsernameFormat('mustafa.fadhil'), true);
  assert.equal(isValidUsernameFormat('omar_diyala-1'), true);
  assert.equal(isValidUsernameFormat('ab'), false);
  assert.equal(isValidUsernameFormat('user@domain.com'), false);
  assert.equal(isValidUsernameFormat('ياسر'), false);
});

test('toAuthEmail maps username handle and version to Firebase Auth email', () => {
  assert.equal(toAuthEmail('yasser.amer', 1), 'yasser.amer.v1@sda-auth.local');
  assert.equal(toAuthEmail('  Omar.Diyala ', 2), 'omar.diyala.v2@sda-auth.local');
});

test('resolveLoginIdentifier resolves plain handles, synthetic emails, and real emails', () => {
  assert.deepEqual(resolveLoginIdentifier('yasser.amer'), {
    kind: 'handle',
    handle: 'yasser.amer',
  });

  assert.deepEqual(resolveLoginIdentifier('omar.diyala@sda.local'), {
    kind: 'handle_email',
    email: 'omar.diyala@sda.local',
    handle: 'omar.diyala',
    isVersionedAuthEmail: false,
  });

  assert.deepEqual(resolveLoginIdentifier('mustafa.fadhil.v2@sda-auth.local'), {
    kind: 'handle_email',
    email: 'mustafa.fadhil.v2@sda-auth.local',
    handle: 'mustafa.fadhil',
    isVersionedAuthEmail: true,
  });

  assert.deepEqual(resolveLoginIdentifier('yasiramirit@gmail.com'), {
    kind: 'email',
    email: 'yasiramirit@gmail.com',
    fallbackHandle: 'yasser.amer',
  });

  assert.deepEqual(resolveLoginIdentifier('bad'), { kind: 'handle', handle: 'bad' });
  assert.deepEqual(resolveLoginIdentifier('x'), { kind: 'invalid' });
  assert.deepEqual(resolveLoginIdentifier('invalid@'), { kind: 'invalid' });
});
