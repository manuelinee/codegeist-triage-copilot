import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyIssue, suggestNextAction, summarizeSprint } from '../src/triage.js';
import { formatIssue, formatUser } from '../src/formatters.js';

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
}

function issue(overrides = {}) {
  const { key = 'TRI-1', ...fieldOverrides } = overrides;
  return {
    key,
    fields: {
      summary: 'Example issue',
      updated: daysAgo(1),
      status: { name: 'To Do', statusCategory: { key: 'new' } },
      assignee: { accountId: 'abc', displayName: 'Alana' },
      duedate: null,
      priority: { name: 'Medium' },
      issuelinks: [],
      ...fieldOverrides
    }
  };
}

test('classifyIssue marks an untouched 20-day-old open issue stale', () => {
  const c = classifyIssue(issue({ updated: daysAgo(20) }));
  assert.equal(c.stale, true);
});

test('classifyIssue marks an issue blocked by an unresolved linked issue', () => {
  const c = classifyIssue(issue({
    issuelinks: [{
      type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
      outwardIssue: { key: 'TRI-9', fields: { status: { statusCategory: { key: 'new' } } } }
    }]
  }));
  assert.equal(c.blocked, true);
});

test('classifyIssue does not mark blocked when the blocker is done', () => {
  const c = classifyIssue(issue({
    issuelinks: [{
      type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
      outwardIssue: { key: 'TRI-9', fields: { status: { statusCategory: { key: 'done' } } } }
    }]
  }));
  assert.equal(c.blocked, false);
});

test('classifyIssue marks an issue blocked when the Flagged field says Impediment', () => {
  const c = classifyIssue(issue({
    customfield_10021: [{ value: 'Impediment', id: '10019' }]
  }));
  assert.equal(c.blocked, true);
});

test('classifyIssue does not mark blocked when the Flagged field is empty', () => {
  const c = classifyIssue(issue({ customfield_10021: [] }));
  assert.equal(c.blocked, false);
});

test('classifyIssue records how an issue is blocked (flag)', () => {
  const c = classifyIssue(issue({
    customfield_10021: [{ value: 'Impediment', id: '10019' }]
  }));
  assert.equal(c.blocked, true);
  assert.equal(c.blockedVia, 'flag');
});

test('formatIssue says flagged as impediment for a flagged issue', () => {
  const f = formatIssue(issue({
    customfield_10021: [{ value: 'Impediment', id: '10019' }]
  }));
  assert.match(f.reason, /flagged as impediment/);
});

test('formatIssue still names the blocker for a linked issue', () => {
  const f = formatIssue(issue({
    issuelinks: [{
      type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
      outwardIssue: { key: 'TRI-9', fields: { status: { statusCategory: { key: 'new' } } } }
    }]
  }));
  assert.match(f.reason, /blocked by TRI-9/);
});

test('suggestNextAction for stale and unassigned says assign or close', () => {
  assert.match(suggestNextAction({ stale: true, unassigned: true }), /assign or close/i);
});

test('summarizeSprint counts by status and lists at-risk issues', () => {
  const openNoAssignee = issue({ key: 'TRI-2', assignee: null });
  const doneIssue = issue({ key: 'TRI-3', status: { name: 'Done', statusCategory: { key: 'done' } } });
  const s = summarizeSprint([openNoAssignee, doneIssue], { name: 'Sprint 1' });
  assert.equal(s.atRisk.length, 1);
  assert.equal(s.byStatus['To Do'], 1);
  assert.equal(s.byStatus['Done'], 1);
});

test('formatIssue returns key, summary, status, assignee, ageDays and reason', () => {
  const f = formatIssue(issue({ updated: daysAgo(20) }));
  assert.equal(f.key, 'TRI-1');
  assert.equal(f.summary, 'Example issue');
  assert.equal(f.assignee, 'Alana');
  assert.equal(f.ageDays, 20);
  assert.match(f.reason, /stale/i);
});

test('formatUser omits emailAddress when the API does not return it', () => {
  const u = formatUser({ accountId: 'abc', displayName: 'Alana' });
  assert.equal(u.accountId, 'abc');
  assert.equal(u.displayName, 'Alana');
  assert.equal('emailAddress' in u, false);
});

// --- Fix pass, review round 1 (29 Nov 2026) ---

test('summarizeSprint lists issues created after the sprint started as scope added', () => {
  const added = issue({ key: 'TRI-2', created: daysAgo(2) });
  const before = issue({ key: 'TRI-3', created: daysAgo(10) });
  const s = summarizeSprint([added, before], { name: 'Sprint 1', startDate: daysAgo(5) });
  assert.equal(s.scopeAdded.length, 1);
  assert.equal(s.scopeAdded[0].key, 'TRI-2');
});

test('summarizeSprint counts done from the status category, not the status name', () => {
  const closed = issue({ key: 'TRI-2', status: { name: 'Closed', statusCategory: { key: 'done' } } });
  const s = summarizeSprint([closed], { name: 'Sprint 1' });
  assert.equal(s.done, 1);
});

test('classifyIssue uses the given daysStale instead of the 14-day default', () => {
  const tenDays = issue({ updated: daysAgo(10) });
  assert.equal(classifyIssue(tenDays, 7).stale, true);
  assert.equal(classifyIssue(tenDays).stale, false);
});

test('formatIssue labels a 10-day-old issue stale when daysStale is 7', () => {
  const f = formatIssue(issue({ updated: daysAgo(10) }), 7);
  assert.match(f.reason, /stale/);
});

test('classifyIssue flags an impediment under a non-standard Flagged field id', () => {
  const c = classifyIssue(issue({ customfield_99999: [{ value: 'Impediment', id: '10019' }] }));
  assert.equal(c.blocked, true);
  assert.equal(c.blockedVia, 'flag');
});

test('classifyIssue does not flag a non-Impediment option under another field id', () => {
  const c = classifyIssue(issue({ customfield_99999: [{ value: 'Not an impediment', id: '10020' }] }));
  assert.equal(c.blocked, false);
});
