# Triage Copilot

A Forge app that exposes 7 Jira triage tools through Rovo MCP, built for Codegeist 2026.

## Tools

- `find-stale-issues` — open issues untouched for N days (default 14)
- `find-unassigned-issues` — open issues with no assignee
- `find-blocked-issues` — issues flagged as impediments or blocked by unresolved issues
- `sprint-health-summary` — active sprint: counts by status, blockers, at-risk issues
- `find-user` — find a user by name or email and return their accountId
- `assign-issue` — assign an issue to a user (use find-user first)
- `set-issue-priority` — set an issue's priority (Highest, High, Medium, Low, Lowest)

## Install

Install from the [installation link](https://developer.atlassian.com/console/install/e5f46675-324d-4f70-bca7-04326b3bf86e?signature=AYABeLhwEcVs0K%2BuQZv2sx7NX8AAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBuqg4gcF0MKCyEaJYOwdf5gAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDA%2BRtcau7kkw3B2VMwIBEIA7JL%2BfALoxLH8ILnYbOoDXmu%2FUM1MXK8klVM8f3YPG2xu6N0WpBwiXeqhUnAPa7wND9Mts4%2F9uncEwRRMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEPgl5QyZJkWTOunK6mluNyAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMmQkcVV35JBBKAi2iAgEQgDsvMEiuFpRX%2BZRBynSV%2BKoQxTs6C7ieEGfeK3BZpRt7ASQ%2BNpqC5f4FolCjL1Du5cCkpqhxHi3uyONFCAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaU6eA5BZP77EGJ%2FVpagdbsAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxg4VVOSn0DuWJXT7ACARCAO%2Fte3HeJrmG047VtrrAWw3PFHfq76jemUh5YvImEOissaZp2F%2FqdNgRPkQVJl1OYcQIFtdx%2BLV%2BsMz6rAgAAAAAMAAAQAAAAAAAAAAAAAAAAAMTzGKdwmihjRviug%2FtHTpD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLOqkga6ibMfrMC5GN2kEjJUSTan4hacofCftt2QPTmDEKCDFlAafpm%2Fk2srB9%2FJQuAZcBVNCkrx3jJSrrKO5qCwmQ%3D&product=jira) on a site with Jira.

## Demo video

[Watch the demo on YouTube](https://www.youtube.com/watch?v=_hIYRupA8v0) (1:42, English narration).
