// Adapters: Forge calls a handler with (payload, context). The handlers
// in handlers.js take (input, client), so each export forwards the
// payload as the input and this module's Jira client as the client.
import * as jiraClient from './jira-client.js';
import {
  findStaleIssues as findStaleIssuesHandler,
  findUnassignedIssues as findUnassignedIssuesHandler,
  findBlockedIssues as findBlockedIssuesHandler,
  sprintHealthSummary as sprintHealthSummaryHandler,
  findUser as findUserHandler,
  assignIssue as assignIssueHandler,
  setIssuePriority as setIssuePriorityHandler
} from './handlers.js';

function withClient(handler) {
  return (payload) => handler(payload, jiraClient);
}

export const findStaleIssues = withClient(findStaleIssuesHandler);
export const findUnassignedIssues = withClient(findUnassignedIssuesHandler);
export const findBlockedIssues = withClient(findBlockedIssuesHandler);
export const sprintHealthSummary = withClient(sprintHealthSummaryHandler);
export const findUser = withClient(findUserHandler);
export const assignIssue = withClient(assignIssueHandler);
export const setIssuePriority = withClient(setIssuePriorityHandler);
