import test from 'node:test';
import assert from 'node:assert/strict';
import { isUniversityEmail } from './authGuards';

test('university email guard accepts only verified domain format candidates', () => {
  assert.equal(isUniversityEmail('staff@bu.ac.th'), true);
  assert.equal(isUniversityEmail('STAFF@BU.AC.TH'), true);
  assert.equal(isUniversityEmail('staff@gmail.com'), false);
  assert.equal(isUniversityEmail('staff@bu.ac.th.example.com'), false);
  assert.equal(isUniversityEmail(' staff@bu.ac.th '), true);
  assert.equal(isUniversityEmail(null), false);
});
