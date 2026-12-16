// Thin wrapper over @forge/api. No unit tests by design (plan Task 3
// Step 5); the REST paths are verified against the live Jira Cloud API
// in Task 8 — if a path is wrong, fix it here, not in the tests.
// Handlers receive this module's namespace object as `client` and call
// client.searchIssues(...) etc.; tests pass a fake object with the same
// method names.
//
// LESSON (Task 8, 29 Nov 2026): requestJira REJECTS plain-string URLs.
// Every URL must be built with the `route` tagged template from
// '@forge/api', or the call throws "You must create your route using
// the 'route' export from '@forge/api'". The tag encodes interpolated
// values itself, so do NOT encodeURIComponent them first — that would
// double-encode (e.g. %20 becomes %2520) and corrupt the JQL.
import api, { route } from '@forge/api';
import { FLAGGED_FIELD_ID } from './triage.js';

const FIELDS = `summary,status,assignee,updated,created,duedate,priority,issuelinks,${FLAGGED_FIELD_ID}`;

export async function jiraRequest(url, init = {}) {
  const response = await api.asUser().requestJira(url, init);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Jira request failed (${response.status}): ${body}`);
  }
  // Jira's update endpoints answer 204 No Content — there is no body
  // to parse, and response.json() on an empty body throws
  // "Unexpected end of JSON input" (Task 8 fix round 1, 29 Nov 2026).
  const text = await response.text();
  // One log line per request: successful invocations otherwise leave
  // no trace in the Forge logs, which makes live verification guesswork.
  console.log(`[triage] ${init.method || 'GET'} -> ${response.status}`);
  return text ? JSON.parse(text) : null;
}

export async function searchIssues(jql, maxResults = 50) {
  const data = await jiraRequest(route`/rest/api/3/search/jql?jql=${jql}&maxResults=${maxResults}&fields=${FIELDS}`);
  return data.issues ?? [];
}

export async function getActiveSprint(boardId) {
  const data = await jiraRequest(route`/rest/agile/1.0/board/${boardId}/sprint?state=active`);
  return (data.values ?? [])[0] ?? null;
}

export async function listBoards(projectKey) {
  const data = await jiraRequest(route`/rest/agile/1.0/board?projectKeyOrId=${projectKey}`);
  return data.values ?? [];
}

export async function searchUsers(query, maxResults = 50) {
  return jiraRequest(route`/rest/api/3/user/search?query=${query}&maxResults=${maxResults}`);
}

export async function updateIssue(issueKey, fields) {
  return jiraRequest(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
}
