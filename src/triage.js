// Pure triage rules (design doc, "Triage rules"). No network, no Forge
// runtime. `classifyIssue` re-checks the rules against the issue payload;
// the JQL builders in jql.js do the equivalent filtering server-side.
//
// The impediment flag does NOT come back as fields.flagged — the Jira
// REST API has no such property. It lives in the Flagged custom field,
// whose value is an array of option objects like
// [{ value: 'Impediment', id: '10019' }]. On Jira Cloud the field id is
// customfield_10021 (verified on the demo site via /rest/api/3/field,
// 29 Nov 2026); other site types may use a different id, so isFlagged
// falls back to scanning every customfield_* array for an Impediment
// option instead of silently missing the flag.
export const FLAGGED_FIELD_ID = 'customfield_10021';

const STALE_DAYS = 14;

export function ageInDays(isoDate) {
  if (!isoDate) return null;
  return Math.floor((Date.now() - new Date(isoDate).getTime()) / (24 * 60 * 60 * 1000));
}

function isOpen(issue) {
  return issue.fields?.status?.statusCategory?.key !== 'done';
}

// The accountId-independent key of the unresolved issue blocking this
// one, or null. A "Blocks" link stores the blocked issue on the inward
// side ("is blocked by") and the blocker as the outward issue.
function blockerKey(issue) {
  const links = issue.fields?.issuelinks ?? [];
  for (const link of links) {
    const type = link.type ?? {};
    const isBlockedBy = type.inward === 'is blocked by' || type.name === 'is blocked by';
    if (!isBlockedBy) continue;
    const other = link.outwardIssue ?? link.inwardIssue;
    if (other && other.fields?.status?.statusCategory?.key !== 'done') {
      return other.key ?? null;
    }
  }
  return null;
}

function isFlagged(fields) {
  if (fields.flagged === 'Impediment') return true;
  const flagged = fields[FLAGGED_FIELD_ID];
  if (Array.isArray(flagged) && flagged.some((opt) => opt?.value === 'Impediment')) return true;
  // Other site types may store the Flagged field under a different id.
  for (const [key, value] of Object.entries(fields)) {
    if (key === FLAGGED_FIELD_ID) continue;
    if (/^customfield_\d+$/.test(key) && Array.isArray(value) && value.some((opt) => opt?.value === 'Impediment')) {
      return true;
    }
  }
  return false;
}

export function classifyIssue(issue, daysStale = STALE_DAYS) {
  const fields = issue.fields ?? {};
  const stale = isOpen(issue) && (ageInDays(fields.updated) ?? 0) >= daysStale;
  const key = blockerKey(issue);
  let blockedVia = null;
  if (isOpen(issue)) {
    if (isFlagged(fields)) blockedVia = 'flag';
    else if (fields.status?.name === 'Blocked') blockedVia = 'status';
    else if (key !== null) blockedVia = 'link';
  }
  const blocked = blockedVia !== null;
  const unassigned = !fields.assignee;
  const duePassed = Boolean(fields.duedate) && new Date(fields.duedate) < new Date(new Date().toDateString());
  const atRisk = isOpen(issue) && (unassigned || duePassed);
  const classification = { stale, blocked, blockedVia, unassigned, atRisk, blockerKey: key, duePassed };
  return { ...classification, nextAction: suggestNextAction(classification) };
}

export function suggestNextAction(c) {
  if (c.blocked) {
    return c.blockerKey ? `Resolve blocker ${c.blockerKey} first` : 'Resolve the blocker first';
  }
  if (c.stale && c.unassigned) return 'Assign or close this issue';
  if (c.stale) return 'Ping the assignee or close this issue';
  if (c.unassigned) return 'Assign this issue to someone';
  if (c.duePassed) return 'Re-date or escalate this issue';
  return 'No action needed';
}

export function summarizeSprint(issues, sprint) {
  const byStatus = {};
  const blockers = [];
  const atRisk = [];
  const scopeAdded = [];
  let done = 0;
  const start = sprint.startDate ? new Date(sprint.startDate) : null;
  for (const issue of issues) {
    const status = issue.fields?.status?.name ?? 'Unknown';
    byStatus[status] = (byStatus[status] ?? 0) + 1;
    // Done is a status *category*, not a name: a site whose done
    // status is called "Closed" or "Complete" still counts here.
    if (issue.fields?.status?.statusCategory?.key === 'done') done += 1;
    const c = classifyIssue(issue);
    if (c.blocked) blockers.push(issue);
    if (c.atRisk) atRisk.push(issue);
    if (start && issue.fields?.created && new Date(issue.fields.created) > start) {
      scopeAdded.push(issue);
    }
  }
  return { name: sprint.name, byStatus, blockers, scopeAdded, atRisk, done };
}
