// Output shaping: Jira payloads in, small plain objects out. Handlers
// return these shapes so Rovo never sees a raw Jira payload.
import { classifyIssue, ageInDays } from './triage.js';

// daysStale is passed through to classifyIssue so the per-issue stale
// label agrees with the threshold the caller asked for; when omitted
// it defaults to 14 inside classifyIssue.
export function formatIssue(issue, daysStale) {
  const fields = issue.fields ?? {};
  const c = classifyIssue(issue, daysStale);
  const labels = [];
  if (c.stale) labels.push('stale');
  if (c.blocked) {
    if (c.blockedVia === 'flag') labels.push('flagged as impediment');
    else if (c.blockedVia === 'status') labels.push('status is Blocked');
    else labels.push(`blocked by ${c.blockerKey ?? 'unknown'}`);
  }
  if (c.unassigned) labels.push('unassigned');
  if (c.duePassed) labels.push('due date passed');
  return {
    key: issue.key,
    summary: fields.summary,
    status: fields.status?.name,
    assignee: fields.assignee?.displayName ?? 'Unassigned',
    ageDays: ageInDays(fields.updated),
    reason: labels.length ? labels.join(', ') : 'no triage flags'
  };
}

export function formatUser(user) {
  const out = { accountId: user.accountId, displayName: user.displayName };
  if (user.emailAddress) out.emailAddress = user.emailAddress;
  return out;
}
