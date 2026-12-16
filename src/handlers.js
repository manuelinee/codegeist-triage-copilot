// Handlers: one async function per tool, (input, client). Input
// validation returns actionable errors naming the field. maxResults is
// clamped to 50. Empty results return an empty list with a "nothing
// found" summary, never an error.
import { buildStaleJql, buildUnassignedJql, buildBlockedJql } from './jql.js';
import { classifyIssue, summarizeSprint } from './triage.js';
import { formatIssue, formatUser } from './formatters.js';

const MAX_RESULTS = 50;
const DEFAULT_MAX_RESULTS = 20;
const DEFAULT_DAYS_STALE = 14;

function clampMaxResults(maxResults) {
  if (maxResults === undefined || maxResults === null) return DEFAULT_MAX_RESULTS;
  const n = Number(maxResults);
  if (!Number.isFinite(n) || n < 1) throw new Error('maxResults must be a positive number');
  return Math.min(Math.floor(n), MAX_RESULTS);
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function scopeLabel(project) {
  return project ? `project ${project}` : 'all projects';
}

export async function findStaleIssues(input = {}, client) {
  const daysStale = input.daysStale === undefined ? DEFAULT_DAYS_STALE : Number(input.daysStale);
  if (!Number.isFinite(daysStale) || daysStale < 0) {
    throw new Error('daysStale must be zero or a positive number');
  }
  const maxResults = clampMaxResults(input.maxResults);
  const issues = await client.searchIssues(
    buildStaleJql({ project: input.project, daysStale }), maxResults
  );
  const formatted = issues.map((i) => formatIssue(i, daysStale));
  // daysStale 0 means "no age filter" (JQL `-0d` is invalid), so say
  // that instead of the nonsensical "untouched for 0+ days".
  const ageNote = daysStale === 0 ? 'no age filter — all open issues' : `untouched for ${daysStale}+ days`;
  const summary = formatted.length === 0
    ? `No stale issues found in ${scopeLabel(input.project)} — nothing found.`
    : `Found ${plural(formatted.length, 'stale issue')} (${ageNote}) in ${scopeLabel(input.project)}.`;
  return { summary, issues: formatted };
}

export async function findUnassignedIssues(input = {}, client) {
  const maxResults = clampMaxResults(input.maxResults);
  const issues = await client.searchIssues(
    buildUnassignedJql({ project: input.project }), maxResults
  );
  const formatted = issues.map(formatIssue);
  const summary = formatted.length === 0
    ? `No unassigned issues found in ${scopeLabel(input.project)} — nothing found.`
    : `Found ${plural(formatted.length, 'unassigned issue')} in ${scopeLabel(input.project)}.`;
  return { summary, issues: formatted };
}

export async function findBlockedIssues(input = {}, client) {
  const maxResults = clampMaxResults(input.maxResults);
  // Progressive retry: some sites have no `flagged` field, and some
  // have no status literally named "Blocked" — either clause makes
  // the whole JQL error. Drop the offending clause and retry instead
  // of failing the headline tool on a fresh Jira site.
  let clauses = ['flagged', 'link', 'status'];
  let issues;
  while (true) {
    try {
      issues = await client.searchIssues(
        buildBlockedJql({ project: input.project, clauses }), maxResults
      );
      break;
    } catch (err) {
      if (/flagged/i.test(err.message) && clauses.includes('flagged')) {
        clauses = clauses.filter((c) => c !== 'flagged');
      } else if (/status/i.test(err.message) && /blocked/i.test(err.message) && clauses.includes('status')) {
        clauses = clauses.filter((c) => c !== 'status');
      } else {
        throw err;
      }
      if (clauses.length === 0) throw err;
    }
  }
  // The link clause over-matches (it finds issues with a blocked-by
  // link even when the blocker is already done); keep only the ones
  // that are still actually blocked.
  const formatted = issues.filter((issue) => classifyIssue(issue).blocked).map(formatIssue);
  const summary = formatted.length === 0
    ? `No blocked issues found in ${scopeLabel(input.project)} — nothing found.`
    : `Found ${plural(formatted.length, 'blocked issue')} in ${scopeLabel(input.project)}.`;
  return { summary, issues: formatted };
}

export async function sprintHealthSummary(input = {}, client) {
  const hasBoard = input.boardId !== undefined && input.boardId !== null && input.boardId !== '';
  const hasProject = Boolean(input.project);
  if (!hasBoard && !hasProject) {
    throw new Error('boardId or project is required');
  }
  // Rovo often supplies both; boardId is the precise one, so it wins
  // and the project is ignored instead of erroring.
  const maxResults = clampMaxResults(input.maxResults);
  let boardId = null;
  if (hasBoard) {
    boardId = Number(input.boardId);
    if (!Number.isFinite(boardId) || boardId < 1) {
      throw new Error('boardId must be a positive number');
    }
  } else {
    const boards = await client.listBoards(input.project);
    if (!boards || boards.length === 0) {
      throw new Error(`No board found for project ${input.project}`);
    }
    boardId = boards[0].id;
  }
  const sprint = await client.getActiveSprint(boardId);
  if (!sprint) {
    return {
      summary: 'No active sprint on this board — nothing to summarize.',
      sprint: null, byStatus: {}, blockers: [], scopeAdded: [], atRisk: [], done: 0
    };
  }
  const issues = await client.searchIssues(`sprint = ${sprint.id}`, maxResults);
  const s = summarizeSprint(issues, sprint);
  const done = s.done;
  const open = issues.length - done;
  const summary = `Sprint ${s.name}: ${issues.length} issues — ${done} done, ${open} open, ${s.blockers.length} blocked, ${s.atRisk.length} at risk.`;
  return {
    summary,
    sprint: { id: sprint.id, name: sprint.name, state: sprint.state, startDate: sprint.startDate, endDate: sprint.endDate },
    byStatus: s.byStatus,
    blockers: s.blockers.map(formatIssue),
    scopeAdded: s.scopeAdded.map(formatIssue),
    atRisk: s.atRisk.map(formatIssue)
  };
}

export async function findUser(input = {}, client) {
  if (!input.query || typeof input.query !== 'string') {
    throw new Error('query is required');
  }
  const maxResults = clampMaxResults(input.maxResults);
  const users = await client.searchUsers(input.query, maxResults);
  const formatted = users.map(formatUser);
  let summary;
  if (formatted.length === 0) {
    summary = `No user found matching "${input.query}".`;
  } else if (formatted.length === 1) {
    summary = `Found 1 user matching "${input.query}": ${formatted[0].displayName} (${formatted[0].accountId}).`;
  } else {
    summary = `Found ${formatted.length} users matching "${input.query}" — use the most specific one, or refine the query.`;
  }
  return { summary, user: formatted[0] ?? null, users: formatted };
}

const PRIORITIES = ['Highest', 'High', 'Medium', 'Low', 'Lowest'];

export async function assignIssue(input = {}, client) {
  if (!input.issueKey || typeof input.issueKey !== 'string') {
    throw new Error('issueKey is required');
  }
  if (!input.accountId || typeof input.accountId !== 'string') {
    throw new Error('accountId is required');
  }
  try {
    await client.updateIssue(input.issueKey, { assignee: { accountId: input.accountId } });
  } catch (err) {
    throw new Error(`Could not assign ${input.issueKey} (accountId ${input.accountId}): ${err.message}`);
  }
  return {
    summary: `Assigned ${input.issueKey} to ${input.accountId}.`,
    issue: { key: input.issueKey, assignee: input.accountId }
  };
}

export async function setIssuePriority(input = {}, client) {
  if (!input.issueKey || typeof input.issueKey !== 'string') {
    throw new Error('issueKey is required');
  }
  if (!PRIORITIES.includes(input.priority)) {
    throw new Error(`priority must be one of ${PRIORITIES.join(', ')}`);
  }
  try {
    await client.updateIssue(input.issueKey, { priority: { name: input.priority } });
  } catch (err) {
    throw new Error(`Could not set priority of ${input.issueKey} to ${input.priority}: ${err.message}`);
  }
  return {
    summary: `Set priority of ${input.issueKey} to ${input.priority}.`,
    issue: { key: input.issueKey, priority: input.priority }
  };
}
