import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirestoreUserPayload,
  formatUserMutationError,
  isUserPasswordVisible,
  isValidUsernameFormat,
  normalizeUsernameHandle,
  prepareBulkPasswordUpdates,
  resolveDisplayedPassword,
  resolveLoginIdentifier,
  toAuthEmail,
  toggleUserPasswordState,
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

test('isUserPasswordVisible and toggleUserPasswordState toggle individual and global password visibility', () => {
  // Defaults to global false
  assert.equal(isUserPasswordVisible('u1', {}, false), false);
  // Defaults to global true
  assert.equal(isUserPasswordVisible('u1', {}, true), true);

  // Toggle user 1 to visible while global is false
  const map1 = toggleUserPasswordState('u1', {}, false);
  assert.equal(map1['u1'], true);
  assert.equal(isUserPasswordVisible('u1', map1, false), true);
  assert.equal(isUserPasswordVisible('u2', map1, false), false);

  // Toggle user 1 back to hidden
  const map2 = toggleUserPasswordState('u1', map1, false);
  assert.equal(map2['u1'], false);
  assert.equal(isUserPasswordVisible('u1', map2, false), false);

  // When global is true, toggle user 1 hides user 1 only
  const map3 = toggleUserPasswordState('u1', {}, true);
  assert.equal(isUserPasswordVisible('u1', map3, true), false);
  assert.equal(isUserPasswordVisible('u2', map3, true), true);
});

test('formatUserMutationError maps Firebase Auth and Firestore errors to Arabic user messages', () => {
  assert.match(formatUserMutationError({ code: 'auth/weak-password' }), /6 أحرف/);
  assert.match(formatUserMutationError({ code: 'auth/requires-recent-login' }), /تسجيل الخروج/);
  assert.match(
    formatUserMutationError(new Error('{"error":"Missing or insufficient permissions."}')),
    /قواعد الحماية/
  );
  assert.match(formatUserMutationError({ code: 'auth/network-request-failed' }), /الاتصال/);
  assert.match(formatUserMutationError(new Error('unknown')), /حدث خطأ أثناء حفظ/);
});

test('resolveDisplayedPassword prefers cloud password, then local hint, then default', () => {
  assert.equal(
    resolveDisplayedPassword('secret99', 'mustafa.fadhil', { 'mustafa.fadhil': 'mustafa001' }),
    'secret99'
  );
  assert.equal(
    resolveDisplayedPassword(undefined, 'Mustafa.Fadhil', { 'mustafa.fadhil': 'mustafa001' }),
    'mustafa001'
  );
  assert.equal(resolveDisplayedPassword('', 'unknown.user', {}), '123456');
});

test('buildFirestoreUserPayload strips password key cleanly when rules do not allow it yet', () => {
  const base = { uid: 'u1', name: 'مصطفى', password: 'mustafa001' };
  const withPw = buildFirestoreUserPayload(base, true);
  const withoutPw = buildFirestoreUserPayload(base, false);
  assert.equal(withPw.password, 'mustafa001');
  assert.equal('password' in withoutPw, false);
  assert.equal(withoutPw.uid, 'u1');
});

test('prepareBulkPasswordUpdates validates drafts and returns clean updates and per-user errors', () => {
  const users = [
    { id: 'u1', name: 'مصطفى فاضل', username: 'Mustafa.Fadhil' },
    { id: 'u2', name: 'عمر عبدالرحمن', username: 'omar.diyala' },
    { id: 'u3', name: 'محمد ذياب', username: 'mohammed.tikrit' },
  ];
  const res = prepareBulkPasswordUpdates(
    {
      u1: '  mustafa001 ',
      u2: '123',
      u3: '   ',
    },
    users
  );
  assert.deepEqual(res.valid, [
    {
      userId: 'u1',
      name: 'مصطفى فاضل',
      username: 'mustafa.fadhil',
      password: 'mustafa001',
    },
  ]);
  assert.equal(typeof res.errors.u2, 'string');
  assert.equal('u3' in res.errors, false);
});
