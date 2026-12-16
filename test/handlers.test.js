import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findStaleIssues,
  findUnassignedIssues,
  findBlockedIssues,
  sprintHealthSummary,
  findUser,
  assignIssue,
  setIssuePriority
} from '../src/handlers.js';

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
}

function baseIssue(key, updatedDaysAgo = 20) {
  return {
    key,
    fields: {
      summary: `Issue ${key}`,
      updated: daysAgo(updatedDaysAgo),
      status: { name: 'To Do', statusCategory: { key: 'new' } },
      assignee: { accountId: 'abc', displayName: 'Alana' },
      duedate: null,
      priority: { name: 'Medium' },
      issuelinks: []
    }
  };
}

function withBlocker(key, blockerKey, blockerDone = false) {
  const issue = baseIssue(key);
  issue.fields.issuelinks = [{
    type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
    outwardIssue: { key: blockerKey, fields: { status: { statusCategory: { key: blockerDone ? 'done' : 'new' } } } }
  }];
  return issue;
}

const twoStale = [baseIssue('TRI-1', 20), baseIssue('TRI-2', 30)];

const fakeClient = {
  async searchIssues() { return twoStale; },
  async getIssue(key) { return baseIssue(key, 20); },
  async getActiveSprint() { return { id: 1, name: 'Sprint 1', state: 'active', startDate: daysAgo(5) }; },
  async listBoards() { return [{ id: 1, name: 'TRI board' }]; },
  async searchUsers() { return [{ accountId: 'abc', displayName: 'Alana Grant', emailAddress: 'alana@example.com' }]; },
  async updateIssue() { return {}; }
};

const emptyClient = {
  ...fakeClient,
  async searchIssues() { return []; },
  async searchUsers() { return []; }
};

const countingClient = {
  ...fakeClient,
  lastMaxResults: null,
  async searchIssues(_jql, maxResults) { this.lastMaxResults = maxResults; return twoStale; }
};

test('findStaleIssues returns formatted stale issues with a summary', async () => {
  const out = await findStaleIssues({ project: 'TRI', daysStale: 14, maxResults: 20 }, fakeClient);
  assert.equal(out.issues.length, 2);
  assert.match(out.summary, /stale/);
  assert.equal(out.issues[0].key, 'TRI-1');
});

test('returns an empty list with a message when nothing matches', async () => {
  const out = await findStaleIssues({ project: 'TRI' }, emptyClient);
  assert.equal(out.issues.length, 0);
  assert.match(out.summary, /nothing found|no .* found/i);
});

test('findStaleIssues accepts daysStale 0 (all open issues)', async () => {
  const out = await findStaleIssues({ project: 'TRI', daysStale: 0 }, fakeClient);
  assert.equal(out.issues.length, 2);
});

test('findStaleIssues rejects a negative daysStale', async () => {
  await assert.rejects(() => findStaleIssues({ daysStale: -1 }, fakeClient), /daysStale/);
});

test('maxResults above 50 is clamped to 50', async () => {
  const out = await findStaleIssues({ maxResults: 500 }, countingClient);
  assert.equal(countingClient.lastMaxResults, 50);
  assert.equal(out.issues.length, 2);
});

test('handler rejects a missing required input with a named error', async () => {
  await assert.rejects(() => sprintHealthSummary({}, fakeClient), /boardId|project/);
});

test('findUnassignedIssues returns formatted issues with an unassigned summary', async () => {
  const assigned = baseIssue('TRI-1');
  const unassigned = baseIssue('TRI-2');
  unassigned.fields.assignee = null;
  const client = { ...fakeClient, async searchIssues() { return [assigned, unassigned]; } };
  const out = await findUnassignedIssues({ project: 'TRI' }, client);
  assert.equal(out.issues.length, 2);
  assert.match(out.summary, /unassigned/);
});

test('findBlockedIssues filters out issues whose blocker is done', async () => {
  const client = {
    ...fakeClient,
    async searchIssues() { return [withBlocker('TRI-1', 'TRI-9'), withBlocker('TRI-2', 'TRI-8', true)]; }
  };
  const out = await findBlockedIssues({ project: 'TRI' }, client);
  assert.equal(out.issues.length, 1);
  assert.equal(out.issues[0].key, 'TRI-1');
});

test('findBlockedIssues retries without the flagged clause when the site rejects it', async () => {
  const client = {
    ...fakeClient,
    async searchIssues(jql) {
      if (jql.includes('flagged')) {
        throw new Error("Field 'flagged' does not exist or you do not have permission to view it.");
      }
      return [withBlocker('TRI-1', 'TRI-9')];
    }
  };
  const out = await findBlockedIssues({ project: 'TRI' }, client);
  assert.equal(out.issues.length, 1);
  assert.equal(out.issues[0].key, 'TRI-1');
});

test('findBlockedIssues returns a flagged issue with no links', async () => {
  const flagged = baseIssue('TRI-3');
  flagged.fields.customfield_10021 = [{ value: 'Impediment', id: '10019' }];
  flagged.fields.issuelinks = [];
  const client = { ...fakeClient, async searchIssues() { return [flagged]; } };
  const out = await findBlockedIssues({ project: 'TRI' }, client);
  assert.equal(out.issues.length, 1);
  assert.equal(out.issues[0].key, 'TRI-3');
});

test('sprintHealthSummary resolves a project to its board and summarizes the sprint', async () => {
  const out = await sprintHealthSummary({ project: 'TRI' }, fakeClient);
  assert.equal(out.sprint.name, 'Sprint 1');
  assert.equal(out.byStatus['To Do'], 2);
  assert.match(out.summary, /Sprint 1/);
});

test('sprintHealthSummary returns an empty summary when there is no active sprint', async () => {
  const client = { ...fakeClient, async getActiveSprint() { return null; } };
  const out = await sprintHealthSummary({ boardId: 1 }, client);
  assert.equal(out.atRisk.length, 0);
  assert.match(out.summary, /no active sprint/i);
});

test('sprintHealthSummary prefers boardId when both boardId and project are given', async () => {
  const client = {
    ...fakeClient,
    async listBoards() { throw new Error('listBoards must not be called when boardId is given'); }
  };
  const out = await sprintHealthSummary({ boardId: 1, project: 'TRI' }, client);
  assert.equal(out.sprint.name, 'Sprint 1');
});

test('findUser returns the matching user with their accountId', async () => {
  const out = await findUser({ query: 'Alana' }, fakeClient);
  assert.equal(out.user.accountId, 'abc');
  assert.match(out.summary, /1 user/);
});

test('findUser rejects a missing query with a named error', async () => {
  await assert.rejects(() => findUser({}, fakeClient), /query/);
});

// --- Task 6: write tools ---

const failingClient = {
  ...fakeClient,
  async updateIssue() { throw new Error('AccountId nope does not exist'); }
};

test('assign-issue updates the assignee and returns the updated issue', async () => {
  const out = await assignIssue({ issueKey: 'TRI-1', accountId: 'abc' }, fakeClient);
  assert.equal(out.issue.assignee, 'abc');
});

test('assign-issue returns an actionable error for an unknown accountId', async () => {
  await assert.rejects(() => assignIssue({ issueKey: 'TRI-1', accountId: 'nope' }, failingClient), /TRI-1.*accountId|accountId.*TRI-1/);
});

test('set-issue-priority rejects an invalid priority value', async () => {
  await assert.rejects(() => setIssuePriority({ issueKey: 'TRI-1', priority: 'Urgent' }, fakeClient), /priority/);
});

test('set-issue-priority sets a valid priority and returns the updated issue', async () => {
  const out = await setIssuePriority({ issueKey: 'TRI-1', priority: 'High' }, fakeClient);
  assert.equal(out.issue.priority, 'High');
  assert.match(out.summary, /TRI-1/);
});

// --- Fix pass, review round 1 (29 Nov 2026) ---

test('findBlockedIssues retries without the status clause when the site has no Blocked status', async () => {
  const client = {
    ...fakeClient,
    async searchIssues(jql) {
      if (jql.includes('status = Blocked')) {
        throw new Error("The value 'Blocked' does not exist for the field 'status'.");
      }
      return [withBlocker('TRI-1', 'TRI-9')];
    }
  };
  const out = await findBlockedIssues({ project: 'TRI' }, client);
  assert.equal(out.issues.length, 1);
  assert.equal(out.issues[0].key, 'TRI-1');
});

test('findBlockedIssues retries past both a bad flagged clause and a bad status clause', async () => {
  const client = {
    ...fakeClient,
    async searchIssues(jql) {
      if (jql.includes('flagged')) {
        throw new Error("Field 'flagged' does not exist or you do not have permission to view it.");
      }
      if (jql.includes('status = Blocked')) {
        throw new Error("The value 'Blocked' does not exist for the field 'status'.");
      }
      return [withBlocker('TRI-1', 'TRI-9')];
    }
  };
  const out = await findBlockedIssues({ project: 'TRI' }, client);
  assert.equal(out.issues.length, 1);
  assert.equal(out.issues[0].key, 'TRI-1');
});

test('sprintHealthSummary counts done from the status category, not the name', async () => {
  const closed = baseIssue('TRI-1');
  closed.fields.status = { name: 'Closed', statusCategory: { key: 'done' } };
  const open = baseIssue('TRI-2');
  const client = { ...fakeClient, async searchIssues() { return [closed, open]; } };
  const out = await sprintHealthSummary({ project: 'TRI' }, client);
  assert.match(out.summary, /1 done/);
});

test('findStaleIssues with daysStale 0 says there is no age filter', async () => {
  const out = await findStaleIssues({ project: 'TRI', daysStale: 0 }, fakeClient);
  assert.match(out.summary, /no age filter/);
});
