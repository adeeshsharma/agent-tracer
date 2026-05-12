# Agent Tracer

Track, review, and learn from AI agent decisions in your codebase.

## What is this?

Agent Tracer intercepts file changes made by AI coding agents (Claude Code, Aider, Cursor, etc.) and gives you:

- **Visibility** — See exactly what changes an agent wants to make and WHY
- **Control** — Approve or reject changes before they hit your filesystem
- **Learning** — Bad decisions automatically become guardrails for future sessions

## Quick Start

### 1. Install dependencies

```bash
pnpm install
```

### 2. Build packages

```bash
pnpm build
```

### 3. Start the MCP server

```bash
pnpm --filter @agent-tracer/mcp-server dev
```

### 4. Configure your AI agent

**Claude Code:**
```bash
./setup/setup-claude-code.sh
```

**Aider:**
```bash
./setup/setup-aider.sh
```

**Cline (VS Code Extension):**
```bash
./setup/setup-cline.sh
```

### 5. Open the dashboard

Navigate to: http://localhost:3001/dashboard

## Project Structure

```
agent-tracer/
├── packages/
│   ├── shared/           # Shared TypeScript types
│   ├── mcp-server/       # MCP server + Express API
│   └── web-dashboard/    # React dashboard UI
├── setup/                # Agent setup scripts
└── prd.md               # Product requirements
```

## How it works

1. AI agent makes a file change via MCP
2. MCP server intercepts, buffers the change, extracts reasoning
3. Dashboard shows pending change with Monaco diff view
4. You approve (✅) or reject (❌) with optional annotation
5. If rejected, a guardrail is auto-generated and appended to `.aiderrules`

## Tech Stack

- **MCP Server**: Node.js + TypeScript + Express
- **Dashboard**: React + Vite + Tailwind CSS + Monaco Editor
- **Storage**: In-memory (SQLite planned)
- **Package Manager**: pnpm workspaces

## Development

```bash
# Run all packages in dev mode
pnpm dev

# Run specific package
pnpm --filter @agent-tracer/mcp-server dev
pnpm --filter @agent-tracer/web-dashboard dev

# Build all packages
pnpm build

# Clean build artifacts
pnpm clean
```

## License

MIT