import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStaleJql, buildUnassignedJql, buildBlockedJql } from '../src/jql.js';

test('buildStaleJql includes the project and the days threshold', () => {
  assert.equal(buildStaleJql({ project: 'TRI', daysStale: 14 }),
    'project = TRI AND updated <= -14d AND statusCategory != Done');
});

test('buildStaleJql defaults daysStale to 14', () => {
  assert.equal(buildStaleJql({ project: 'TRI' }),
    'project = TRI AND updated <= -14d AND statusCategory != Done');
});

test('buildStaleJql omits the project clause when no project is given', () => {
  assert.equal(buildStaleJql({ daysStale: 7 }),
    'updated <= -7d AND statusCategory != Done');
});

test('buildStaleJql with daysStale 0 omits the updated clause (all open issues)', () => {
  assert.equal(buildStaleJql({ project: 'TRI', daysStale: 0 }),
    'project = TRI AND statusCategory != Done');
});

test('buildUnassignedJql finds open issues with no assignee', () => {
  assert.equal(buildUnassignedJql({ project: 'TRI' }),
    'project = TRI AND assignee is EMPTY AND statusCategory != Done');
});

test('buildBlockedJql omits the flagged clause when the site has no flagged field', () => {
  assert.doesNotMatch(buildBlockedJql({ project: 'TRI', clauses: ['link'] }), /flagged/);
});

test('buildBlockedJql with all clauses includes flagged, link and status', () => {
  assert.equal(buildBlockedJql({ project: 'TRI' }),
    'project = TRI AND statusCategory != Done AND (flagged = Impediment OR issueLinkType = "is blocked by" OR status = Blocked)');
});
