// Pure JQL builders. No network, no Forge runtime — unit-tested in
// test/jql.test.js. Clause wording is verified against the live Jira
// Cloud API in Task 8; if a clause is wrong there, fix it here (and
// update the tests to match).

const DEFAULT_DAYS_STALE = 14;

function projectClause(project) {
  return project ? `project = ${project}` : null;
}

function joinClauses(clauses) {
  return clauses.filter(Boolean).join(' AND ');
}

export function buildStaleJql({ project, daysStale = DEFAULT_DAYS_STALE }) {
  return joinClauses([
    projectClause(project),
    // daysStale 0 means "all open issues" — JQL `-0d` is not valid,
    // so the updated clause is omitted entirely.
    daysStale > 0 ? `updated <= -${daysStale}d` : null,
    'statusCategory != Done'
  ]);
}

export function buildUnassignedJql({ project }) {
  return joinClauses([
    projectClause(project),
    'assignee is EMPTY',
    'statusCategory != Done'
  ]);
}

const BLOCKED_CLAUSES = {
  flagged: 'flagged = Impediment',
  link: 'issueLinkType = "is blocked by"',
  status: 'status = Blocked'
};

export function buildBlockedJql({ project, clauses = ['flagged', 'link', 'status'] }) {
  const wanted = clauses.map((c) => BLOCKED_CLAUSES[c]).filter(Boolean);
  const blocked = wanted.length > 1 ? `(${wanted.join(' OR ')})` : wanted[0];
  return joinClauses([
    projectClause(project),
    'statusCategory != Done',
    blocked
  ]);
}
