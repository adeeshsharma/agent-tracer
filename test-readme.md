# Test README for Agent Tracer

This is a test file created to demonstrate the Agent Tracer MCP integration.

## Purpose

Testing the pending change detection and dashboard visualization.

## Random Content

- Item 1: Testing MCP interception
- Item 2: Verifying dashboard updates
- Item 3: Checking real-time WebSocket events
- Item 4: Random change at midnight (UTC+5:30)

## Agent Test

This section is used for agent testing purposes.
- Test item A: Verifying MCP write operations
- Test item B: Checking dashboard integration
- Test item C: Confirming change buffering works
- Test item D: MCP reconnection test
- Test item E: Additional verification steps
- Test item F: Testing apply_diff function

## MCP Tools Tested

- write_to_file: Successfully used for complete file writes
- read_file: Successfully used for file reading
- apply_diff: Successfully used for partial file modifications

## Reasoning

**Why use Agent Tracer MCP?**
- Buffer all file changes for review before applying to disk
- Create an audit trail of all agent decisions and changes
- Capture reasoning for each change for future reference
- Generate guardrails from bad decisions to prevent future issues
- Dashboard provides visual review of pending changes

**Connection Management:**
- MCP server runs on port 3001
- If EADDRINUSE error occurs, kill the existing process using `kill <PID>`
- Server auto-approves read_file and write_to_file operations
