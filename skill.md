# Triage Copilot — agent skill

Use the Triage Copilot tools to run a Jira triage session: find what needs
attention, decide the next action for each issue, and act on it. The tools
are deterministic — they query Jira and apply fixed rules. They do not
call any other LLM and they never invent data.

## Tools

- `find-stale-issues` — open issues untouched for N days. Inputs: `project`
  (optional), `daysStale` (optional, default 14), `maxResults` (optional, max 50).
- `find-unassigned-issues` — open issues with no assignee. Inputs: `project`
  (optional), `maxResults` (optional, max 50).
- `find-blocked-issues` — issues flagged as impediments, blocked by an
  unresolved linked issue, or in a Blocked status. Inputs: `project`
  (optional), `maxResults` (optional, max 50).
- `sprint-health-summary` — the active sprint: counts by status, blockers,
  at-risk issues. Inputs: `boardId` (optional) or `project` (optional,
  boardId wins if both are given), `maxResults` (optional, max 50).
- `find-user` — find a user by name or email, returns their accountId.
  Inputs: `query` (required), `maxResults` (optional, max 50).
- `assign-issue` — assign an issue to a user. Inputs: `issueKey` (required),
  `accountId` (required — get it from `find-user` first, never guess it).
- `set-issue-priority` — set an issue's priority. Inputs: `issueKey`
  (required), `priority` (required: Highest, High, Medium, Low, Lowest).

## Triage session workflow

Run the steps in this order. Report the result of each step before moving
to the next, and always cite issue keys.

1. **Sprint health** — call `sprint-health-summary` for the board or
   project. This is the overview: how many issues are open, blocked, at risk.
2. **Blocked** — call `find-blocked-issues`. Blocked issues come first:
   each one names its blocker, so resolve the blocker before anything else.
3. **Stale** — call `find-stale-issues` (default 14 days). For each stale
   issue, suggest the next action from the rule table below.
4. **Unassigned** — call `find-unassigned-issues`. For each one, ask who
   should take it; use `find-user` to get their accountId.
5. **Act** — only when the user asked for it: `assign-issue` (with the
   accountId from `find-user`) and `set-issue-priority`.

## Rule table

| Condition | Meaning | Next action |
|---|---|---|
| Open, not updated for 14+ days | Stale | Ping the assignee or close the issue |
| Stale and unassigned | Stale, nobody owns it | Reassign or close the issue |
| Flagged as impediment, or in a Blocked status, or blocked by an unresolved linked issue | Blocked | Resolve the blocker first |
| Open and unassigned | Nobody owns it | Assign the issue to someone |
| Open and due date passed | Overdue | Re-date or escalate the issue |

## Example prompts

- "What needs triage in project TRI today?"
- "How healthy is the current sprint on board 12?"
- "Which issues are blocked, and what is blocking them?"
- "Who can take TRI-123?" (then `find-user`, then `assign-issue`)
- "Set TRI-123 to High priority."

## Don't do

- Never close, delete, or move an issue unless the user explicitly asked.
- Never reassign an issue without being asked.
- Never invent an accountId — always call `find-user` first.
- Never invent an issue key, a status, or a number — cite only what the
  tools returned.
- Never claim an issue is stale, blocked, or at risk unless the tool said so.
