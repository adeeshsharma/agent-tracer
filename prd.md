# Product Requirements Document: AI Decision Diff Viewer

**Version:** 0.4  
**Status:** Draft  
**Date:** 2026-06-05

---

## 1. Problem Statement

AI coding agents (Claude Code, Cursor, Aider, Windsurf) produce file changes without exposing their reasoning at the hunk level. Developers accept or reject diffs blindly. When something breaks later, there is no audit trail linking a code change to the agent's decision. Over time, the same bad decisions repeat across sessions because there is no mechanism to convert corrections into persistent guardrails.

---

## 2. Goals

- Pair every diff hunk with the agent reasoning that produced it
- **Dynamic reasoning: AI agents MUST provide explicit reasoning when making file changes**
- Let developers rate each decision (good / bad / unclear)
- Auto-generate project-specific guardrails from bad decisions
- Inject guardrails back into future agent sessions automatically
- **View and review decisions from history with full diff and reasoning display**

---

## 3. Non-Goals (v0.1)

- Real-time streaming diff display during agent generation
- Multi-agent conflict detection
- Cloud sync or team sharing of decision history
- Support for non-file-based agents (e.g. browser automation agents)
- Authentication (localhost-only for v0.1)

---

## 4. User Stories

| ID | As a... | I want to... | So that... |
|----|---------|--------------|------------|
| U1 | Developer | See which reasoning chunk caused each code change | I understand the agent's intent per hunk |
| U2 | Developer | Mark a decision as bad and annotate why | The agent doesn't repeat the mistake |
| U3 | Developer | See all past decisions for a file | I can audit the history of agent choices |
| U4 | Developer | Have bad decisions automatically become guardrails | I don't have to manually maintain `.aiderules` |
| U5 | Developer | Approve or reject a pending write before it lands | I stay in control of what hits my codebase |
| U6 | Developer | See AI reasoning dynamically categorized by type | I can quickly understand the intent behind changes |
| U7 | Developer | Select a decision from history and see the full diff + reasoning | I can review past decisions in detail |

---

## 5. Core Features

### 5.1 Write Interception with Dynamic Reasoning
- Wrap MCP `write_file` and `apply_diff` tools
- **REQUIRES reasoning parameter from AI agent**
- Buffer pending changes before applying to disk
- Present change + reasoning for developer approval before write
- Reasoning is analyzed and categorized dynamically:
  - 🐛 Bug Fix
  - ✨ New Feature
  - 🔄 Refactor
  - 📝 Documentation
  - ⚙️ Configuration
  - 💭 General Change

### 5.2 Annotated Diff View with Dynamic Reasoning Display
- Monaco-based side-by-side diff in a web dashboard
- Each changed hunk is decorated with the reasoning chunk that caused it
- **Dynamic reasoning panel showing:**
  - Reasoning type badge (color-coded)
  - Confidence score
  - Keywords extracted from reasoning
  - Expandable reasoning text
  - File context
- Color coding: green = approved, red = rejected, yellow = pending

### 5.3 Decision Rating
- Per-hunk actions: ✅ Good / ❌ Bad / ⚠️ Unclear
- Optional free-text annotation on Bad/Unclear
- Decision persisted to local store (SQLite)

### 5.4 Guardrail Generator
- Bad decisions are processed into natural-language rules
- Rules are appended to `.aiderules` in the project root
- Guardrail format: `"Never do X because Y"` derived from the decision + annotation

### 5.5 Decision History with Detail View
- Per-file and per-session view of all past decisions
- Filterable by rating and reasoning type
- **Selectable decisions to view full details**
- Exportable as markdown
- **DecisionViewer component shows:**
  - Full file path and metadata
  - Reasoning type badge + rating badge
  - Expandable reasoning text
  - Developer annotation (for rejected decisions)
  - Monaco diff view of changes
  - Guardrail generation status

---

## 6. Dynamic Reasoning System

### 6.1 Reasoning Requirement

All file changes MUST include a `reasoning` parameter explaining WHY the change is being made:

```typescript
// MCP tool call with required reasoning
{
  name: "write_file",
  arguments: {
    path: "/project/src/auth.js",
    content: "...",
    reasoning: "Changing token storage to sessionStorage to prevent XSS attacks"
  }
}
```

### 6.2 Reasoning Analysis

The system dynamically analyzes reasoning to extract:

| Analysis | Description |
|----------|-------------|
| **Type Detection** | Categorizes as bugfix/feature/refactor/docs/config/general |
| **Confidence Score** | Based on keywords and pattern matching |
| **Keywords** | Extracts meaningful phrases from reasoning |
| **Fallback Generation** | If no reasoning provided, generates contextual fallback |

### 6.3 Reasoning Quality Indicators

| Quality Level | Indicators | Dashboard Display |
|--------------|------------|-------------------|
| **Excellent** | Explains WHY, not just WHAT | ✅ Full green badge |
| **Good** | Contains relevant keywords | 🟡 Standard badge |
| **Weak** | Generic ("update", "change") | ⚠️ Warning indicator |
| **Missing** | No reasoning provided | ❌ Fallback generated |

---

## 7. Architecture Overview

```mermaid
flowchart TD
    A["AI Agent"]
    B["MCP Tool Wrapper"]
    C["Reasoning Extractor + Analyzer"]
    D["Decision Store (SQLite)"]
    E["Web Dashboard"]
    F["Guardrail Generator"]
    G[".aiderules File"]
    H["File System"]
    I["Express HTTP Server"]

    A --> B
    B --> C
    C --> E
    E --> D
    D --> F
    F --> G
    G -.-> A
    B --> H
    I --> E
    I --- B

    style E fill:#4CAF50,color:#fff
    style I fill:#2196F3,color:#fff
    style C fill:#FF9800,color:#fff
```

### Component Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                        Developer                                │
│    ┌──────────────────────────────────────────────────────┐     │
│    │  Web Dashboard (http://localhost:3001/dashboard)    │     │
│    │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │     │
│    │  │ DiffViewer  │  │  Decision  │  │   History   │  │     │
│    │  │ (Monaco)    │  │  Viewer    │  │   Panel     │  │     │
│    │  │ + Reasoning │  │ + Reasoning │  │ + Selectable │  │     │
│    │  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  │     │
│    └─────────┼────────────────┼────────────────┼──────────┘     │
└──────────────┼────────────────┼────────────────┼────────────────┘
               │                │                │
               ▼                ▼                ▼
┌──────────────────────────────────────────────────────────────────┐
│                     Express HTTP Server                          │
│              (served at /dashboard, API at /api)                  │
│    ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│    │  WebSocket  │  │  REST API   │  │   SSE for live updates  │ │
│    │  Handler    │  │  Handlers   │  │                         │ │
│    └─────────────┘  └─────────────┘  └─────────────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
               │                │                │
               ▼                ▼                ▼
┌──────────────────────────────────────────────────────────────────┐
│                        MCP Server                                 │
│    ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│    │ Tool Wrapper │  │  Reasoning   │  │   Guardrail          │  │
│    │ (intercept)  │──│  Analyzer    │──│   Generator          │  │
│    │ + requires   │  │ + categorizes│  │                      │  │
│    │   reasoning  │  │ + confidence │  │                      │  │
│    └──────────────┘  └──────────────┘  └──────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
               │                                  │
               ▼                                  ▼
┌──────────────────────────────┐    ┌──────────────────────────────┐
│        File System           │    │        SQLite DB             │
│   (write files, .aiderules)  │    │   (decisions, guardrails)    │
└──────────────────────────────┘    └──────────────────────────────┘
```

---

## 8. Data Model

### Decision Record
```json
{
  "id": "uuid",
  "sessionId": "string",
  "file": "src/utils/auth.js",
  "hunks": [],
  "reasoning": "Token should be session-scoped to prevent XSS",
  "reasoningType": "bugfix",
  "reasoningConfidence": 0.9,
  "rating": "bad",
  "annotation": "We need persistence across tabs — use httpOnly cookies",
  "timestamp": "2026-06-05T15:00:00Z",
  "guardrailGenerated": true
}
```

### Guardrail Record
```json
{
  "id": "uuid",
  "sourceDecisionId": "uuid",
  "rule": "Never store auth tokens in sessionStorage or localStorage. Use httpOnly cookies set by the server.",
  "createdAt": "2026-06-05T15:01:00Z",
  "active": true
}
```

### Pending Change
```json
{
  "id": "uuid",
  "sessionId": "string",
  "file": "src/utils/auth.js",
  "originalContent": "...",
  "newContent": "...",
  "diff": "unified diff string",
  "reasoning": "Token should be session-scoped to prevent XSS",
  "timestamp": "2026-06-05T15:00:00Z"
}
```

---

## 9. Technical Stack

| Component | Technology |
|---|---|
| Package Manager | pnpm workspaces (monorepo) |
| MCP server | Node.js / TypeScript |
| HTTP Server | Express (serves web dashboard + API) |
| Web Dashboard | React 18 + Vite |
| Diff UI | Monaco Editor |
| Styling | Tailwind CSS |
| Decision store | SQLite (better-sqlite3) |
| Guardrail output | `.aiderules` flat file append |
| **Dynamic Reasoning** | Pattern matching + keyword extraction |
| Dashboard URL | `http://localhost:3001/dashboard` |

### Monorepo Structure

```
agent-tracer/
├── packages/
│   ├── mcp-server/           # MCP server (Node.js/TypeScript)
│   │   ├── src/
│   │   │   ├── index.ts          # MCP server entry + reasoning analyzer
│   │   │   ├── http-server.ts    # Express HTTP layer
│   │   │   ├── tool-wrapper.ts   # MCP tool interception
│   │   │   ├── reasoning.ts      # Dynamic reasoning extraction + analysis
│   │   │   ├── guardrails.ts     # Guardrail generation
│   │   │   └── db/
│   │   │       ├── store.ts      # SQLite operations
│   │   │       └── schema.sql    # DB schema
│   │   └── package.json
│   │
│   ├── web-dashboard/         # React frontend
│   │   ├── src/
│   │   │   ├── main.tsx
│   │   │   ├── App.tsx           # Main app with tab navigation + selection
│   │   │   ├── components/
│   │   │   │   ├── DiffViewer.tsx          # Monaco-based diff + reasoning (pending)
│   │   │   │   ├── DecisionViewer.tsx      # Monaco-based diff + reasoning (history)
│   │   │   │   ├── PendingChangesPanel.tsx # List of pending writes + reasoning
│   │   │   │   ├── DecisionHistoryPanel.tsx # Selectable decision history
│   │   │   │   ├── GuardrailsPanel.tsx     # Guardrails list
│   │   │   │   └── Layout.tsx              # App shell
│   │   │   ├── hooks/
│   │   │   │   └── useDecisions.ts         # API hooks
│   │   │   └── api/
│   │   │       └── client.ts               # REST/WebSocket client
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   ├── tailwind.config.js
│   │   ├── postcss.config.js
│   │   └── package.json
│   │
│   └── shared/               # Shared types/utilities
│       ├── src/
│       │   ├── types.ts      # Decision, Guardrail, PendingChange interfaces
│       │   └── constants.ts  # Shared constants
│       └── package.json
│
├── prd.md
├── package.json             # Root workspace
└── pnpm-workspace.yaml
```

---

## 10. User Journey

### First-Time Setup

1. Developer clones repo and runs `pnpm install`
2. Starts MCP server with `pnpm --filter mcp-server dev`
3. Connects AI agent to MCP server
4. Opens `http://localhost:3001/dashboard` in browser

### Daily Workflow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          AGENT MAKES A CHANGE                               │
│                                                                             │
│  Agent → MCP write_file tool + reasoning                                     │
│              ↓                                                              │
│  ┌─────────────────────────────────────────────────────────────┐            │
│  │  MCP Server validates: reasoning IS REQUIRED                 │            │
│  │  Reasoning is analyzed for type, confidence, keywords        │            │
│  └─────────────────────────────────────────────────────────────┘            │
│                              ↓                                              │
│  MCP Server intercepts → Buffers change + reasoning                         │
│                              ↓                                              │
│                    ┌─────────────────────────────────────────┐               │
│                    │  PENDING CHANGES WAIT FOR APPROVAL     │               │
│                    │  + Dynamic reasoning analysis displayed  │               │
│                    └─────────────────────────────────────────┘               │
│                                    ↓                                         │
│                    ┌─────────────────────────────────────────┐               │
│                    │  Dashboard shows:                       │               │
│                    │  - Monaco diff view                     │               │
│                    │  - Dynamic reasoning panel               │               │
│                    │  - Type badge (Bug/Feature/Refactor)    │               │
│                    │  - Confidence score                      │               │
│                    │  - Keywords extracted                    │               │
│                    └─────────────────────────────────────────┘               │
│                                    ↓                                         │
│                    ┌─────────────────────────────────────────┐               │
│                    │  Developer clicks: ✅ Good / ❌ Bad / ⚠️ Unclear       │               │
│                    │  Optional: add annotation explaining why │              │
│                    └─────────────────────────────────────────┘               │
│                                    ↓                                         │
│         ┌──────────────────────┐  ┌──────────────────────┐                   │
│         │     ✅ APPROVED      │  │     ❌ REJECTED       │                   │
│         │  Write executes      │  │  Write blocked       │                   │
│         │  Decision logged     │  │  Agent retries       │                   │
│         │  (reasoning stored)  │  │  (reasoning stored)  │                   │
│         └──────────────────────┘  └──────────────────────┘                   │
│                                    ↓                                         │
│         ┌──────────────────────────────────────────────┐                    │
│         │  If ❌ Bad: Guardrail auto-generated          │                    │
│         │  Rule appended to .aiderules                  │                    │
│         │  Agent will see rule in next session          │                    │
│         └──────────────────────────────────────────────┘                    │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Feature Walkthrough

#### 1. Approving a Change with Dynamic Reasoning
- Agent calls `write_file` for `src/auth.js`
- Provides reasoning: "Changing token storage to sessionStorage to prevent XSS attacks"
- Dashboard shows:
  - Monaco diff
  - Reasoning type: 🐛 Bug Fix (detected)
  - Confidence: 90%
  - Keywords: ["🐛 Bug fix", "💡 Explanation provided"]
- Developer clicks ✅
- File written, decision recorded as "good"

#### 2. Rejecting a Bad Decision
- Agent calls `write_file` for `src/auth.js`
- Provides reasoning: "Changed to sessionStorage"
- Dashboard shows:
  - Reasoning type: ⚠️ General Change (low confidence)
  - Keywords: ["💭 General reasoning"]
  - Warning: "Reasoning could be more specific"
- Developer clicks ❌ and adds annotation: "Use httpOnly cookies, not sessionStorage"
- File NOT written
- Guardrail generated: "Never use sessionStorage for auth tokens. Use httpOnly cookies instead."
- `.aiderules` updated automatically

#### 3. Reviewing History with Detail View
- Developer opens **History** tab in dashboard
- Sees all past decisions grouped by file
- Each decision shows:
  - Reasoning type badge (🐛 Bug Fix, ✨ Feature, etc.)
  - Rating badge (✓ good, ✗ bad, ? unclear)
  - Timestamp (relative)
  - Reasoning preview
  - Annotation (for rejected decisions)
  - Guardrail indicator
- **Developer clicks on any decision**
- **DecisionViewer opens showing:**
  - Full file path + metadata
  - Reasoning type badge + rating badge
  - Expandable reasoning text
  - Developer annotation (for rejected)
  - Monaco diff view
  - Guardrail generation status
- Developer can review the full decision context

#### 4. Viewing Rejected Decisions
- Developer opens History tab
- Filters to show only rejected decisions
- Clicks on a rejected decision
- DecisionViewer shows:
  - Reasoning: "Changed to sessionStorage"
  - Annotation: "Use httpOnly cookies, not sessionStorage"
  - Guardrail generated indicator
- Developer can audit why the decision was wrong

---

## 11. Success Metrics

- Developer can trace any file change to its agent reasoning within 2 clicks
- **AI agents provide meaningful reasoning (not just "update" or "change")**
- Bad decisions result in a guardrail that prevents recurrence in next session
- Zero writes land on disk without developer approval (in guarded mode)
- Dashboard loads within 500ms with pending changes
- Reasoning analysis completes within 50ms
- **Developer can select any decision from history and view full details within 1 click**

---

## 12. Open Questions

1. How do we extract reasoning from agents that don't expose `<thinking>` blocks (e.g. Cursor)?
2. Should guardrail generation be automatic or require explicit confirmation?
3. What is the storage limit / retention policy for decision history?
4. Should the approval UI block the agent (synchronous) or be post-hoc (async)?
5. **Should we enforce minimum reasoning quality standards?**
6. **What keywords trigger high-confidence reasoning detection?**
7. **Should decisionViewer allow editing annotations after the fact?**

---

## 13. Milestones

| Milestone | Scope |
|---|---|
| M1 | **Monorepo Setup** — pnpm workspaces, basic packages structure, TypeScript config |
| M1.5 | **MCP Server Shell** — Express HTTP server serves static dashboard build |
| M2 | **Write Interception with Dynamic Reasoning** — MCP tool wrapper buffers writes, REQUIRES reasoning parameter, analyzes reasoning |
| M3 | **Web Dashboard Shell** — React + Vite + Tailwind, basic layout |
| M4 | **Diff Viewer with Dynamic Reasoning** — Monaco Editor + reasoning display panel with type badges, confidence, keywords |
| M5 | **Decision Rating** — Approve/Reject UI, SQLite persistence |
| M6 | **Guardrail Generator** — Auto-generate rules from bad decisions, append to .aiderules |
| M7 | **Decision History with Selection** — Per-file/session history, selectable decisions, DecisionViewer component |
| M8 | **Real-time Updates** — WebSocket/SSE for live dashboard updates |