# Implementation Status

**Last Updated:** 2026-07-05

## Overview

This document tracks the implementation status of the Agent Tracer project against the [PRD](./prd.md). It lists what's working, what's partially implemented, and what's missing.

---

## 🔴 Critical Gaps (Not Implemented)

### 1. SQLite Persistence
**Status:** Not implemented  
**PRD Reference:** Section 8 (Data Model) - "Decision store: SQLite (better-sqlite3)"

**Issue:**
- Decisions and guardrails are stored in **in-memory arrays**
- On server restart, all data is lost
- No actual database connection

**Current Code:**
```typescript
// In packages/mcp-server/src/index.ts
const decisions: Decision[] = [];
const guardrails: Guardrail[] = [];
```

**Required:**
- Create `db/store.ts` for SQLite operations
- Create `db/schema.sql` for database schema
- Initialize SQLite connection on startup
- Persist decisions on approve/reject
- Query decisions by file/rating/time

---

### 2. `.aiderules` File Writing
**Status:** Not implemented  
**PRD Reference:** Section 5.4 - "Rules are appended to `.aiderules` in the project root"

**Issue:**
- `generateGuardrail()` creates guardrail objects in memory
- No code writes guardrails to disk

**Current Code:**
```typescript
function generateGuardrail(decision: Decision): Guardrail | null {
  if (decision.rating !== 'bad') return null;
  const rule = `Never do: ${decision.reasoning}. Instead: ${decision.annotation || 'Use a safer alternative.'}`;
  return { id: uuidv4(), sourceDecisionId: decision.id, rule, createdAt: new Date().toISOString(), active: true };
}
```

**Required:**
- Append rules to `{projectRoot}/.aiderules` on reject
- Create file if it doesn't exist
- Handle concurrent writes
- Format rules properly

---

### 3. MCP Server Auto-Start
**Status:** Partial  
**PRD Reference:** Section 10 (User Journey) - "Starts MCP server with `pnpm --filter mcp-server dev`"

**Issue:**
- Setup scripts exist but server isn't started automatically
- No integration with Cline/Claude Code startup

**Current:**
- `setup/setup-cline.sh` - Configures MCP connection
- `setup/setup-claude-code.sh` - Similar setup for Claude Code
- No auto-start mechanism

**Required:**
- Build the MCP server first: `pnpm --filter @agent-tracer/mcp-server build`
- Test startup scripts work correctly
- Document how to start the server

---

## 🟡 Partial Implementation

### 4. Database Directory Structure
**Status:** Partial  
**PRD Reference:** Section 7 (Architecture) - `db/store.ts` and `db/schema.sql`

**Issue:**
- No `/db/` directory exists
- All DB code is inline in `index.ts`

**Current:**
```
packages/mcp-server/src/
└── index.ts  # Contains all code
```

**Required:**
```
packages/mcp-server/src/
├── index.ts
└── db/
    ├── store.ts      # SQLite operations
    └── schema.sql   # Database schema
```

---

### 5. Guardrail Generation Intelligence
**Status:** Basic  
**PRD Reference:** Section 5.4 - "Bad decisions are processed into natural-language rules"

**Issue:**
- Rules are just templated strings
- No pattern detection
- No deduplication
- No update of existing rules

**Current:**
```typescript
const rule = `Never do: ${decision.reasoning}. Instead: ${decision.annotation || 'Use a safer alternative.'}`;
```

**Required:**
- Detect patterns from similar decisions
- Update existing matching rules instead of creating duplicates
- Better natural language generation

---

### 6. Environment Configuration
**Status:** None  
**PRD Reference:** Section 9 (Technical Stack)

**Issue:**
- Port and paths are hardcoded
- No `.env` file support

**Required:**
- Support environment variables for:
  - `PORT` (dashboard port)
  - `DB_PATH` (SQLite database path)
  - `PROJECT_ROOT` (for `.aiderules` location)

---

## 🟢 Working Correctly

### Core Features
- ✅ Monaco diff viewer with side-by-side display
- ✅ MCP tool interception (`write_file`, `apply_diff`)
- ✅ Reasoning requirement enforced
- ✅ Dynamic reasoning analysis:
  - ✅ Type detection (bugfix/feature/refactor/docs/config)
  - ✅ Quality classification (excellent/good/weak/missing)
  - ✅ Confidence scoring
  - ✅ Keyword extraction
- ✅ Security analysis:
  - ✅ Secrets detection (API keys, tokens, passwords)
  - ✅ SQL injection patterns
  - ✅ XSS vulnerabilities
  - ✅ Crypto weaknesses
  - ✅ Auth issues
- ✅ Semantic analysis:
  - ✅ Function name detection
  - ✅ Import tracking
  - ✅ API endpoint detection
- ✅ WebSocket real-time updates
- ✅ Approve/Reject workflow
- ✅ Decision history

### Dashboard UI
- ✅ Pending changes panel with badges
- ✅ Timeline/history panel with selection
- ✅ Diff viewer with Monaco editor
- ✅ Decision viewer with full details
- ✅ Guardrails panel
- ✅ Security warnings and alerts
- ✅ Search functionality
- ✅ Resizable panels
- ✅ Keyboard shortcuts (/)
- ✅ Timeline "Group by iteration" toggle to cluster changes by agent iteration (via iterationId)
- ✅ Graph View tab with:
  - ✅ Directory Tree view (folders/files with change counts)
  - ✅ Timeline Flow view (iterations grouped by time with user prompts)
  - ✅ Force-Directed Graph with D3.js:
    - ✅ Import Hierarchy view - builds parent→child relationships from imports
    - ✅ Entry point detection (files with no project dependencies)
    - ✅ Dependency depth calculation
    - ✅ Toggle between hierarchy and default views
    - ✅ Dashed lines for imports, solid lines for iteration→file
    - ✅ File Evolution Timeline - click a file node to see its history:
      - Stats: total changes, first/last change, timespan
      - Timeline with each change (rating, reasoning, user prompt)
      - First/Latest badges on timeline endpoints
      - Security issues summary

### API Endpoints
- ✅ `GET /api/pending` - List pending changes
- ✅ `GET /api/decisions` - List decisions (with filtering)
- ✅ `GET /api/guardrails` - List active guardrails
- ✅ `POST /api/approve/:id` - Approve change
- ✅ `POST /api/reject/:id` - Reject change with annotation
- ✅ `POST /api/test/add-pending` - Add test data

### Shared Utilities
- ✅ `getTypeDisplay()` - Type badge display
- ✅ `getQualityDisplay()` - Quality badge display
- ✅ `getSeverityDisplay()` - Security severity display
- ✅ `getCategoryDisplay()` - Security category display
- ✅ `analyzeReasoning()` - Reasoning analysis
- ✅ `analyzeSemanticChange()` - Semantic analysis
- ✅ `analyzeSecurityChange()` - Security analysis

---

## Additional Issues Found

### UI/Display Issues

#### 1. Unknown/Unclear Badges
**Status:** Fixed  
**Issue:** Badges showing "❓ Unknown" and "❓ Unclear" for all changes  
**Fix:** Panels now check `hasMeaningfulAnalysis` before showing type/quality badges

#### 2. Type Mismatch in SemanticAnalysis Defaults
**Status:** Fixed  
**Issue:** Default objects in DiffViewer and DecisionViewer used `framework: null` instead of correct SemanticAnalysis fields  
**Fix:** Updated defaults to use `modifiedSymbols`, `language`, and `frameworks` fields per SemanticAnalysis interface

#### 3. Console Errors on Load
**Status:** Fixed  
**Issue:** `Cannot read properties of undefined (reading 'bgColor')` errors  
**Fix:** Added null-safety checks in DiffViewer and DecisionViewer

---

## Priority TODO List

### High Priority
1. [ ] Add SQLite persistence for decisions and guardrails
2. [ ] Implement `.aiderules` file writing on reject
3. [ ] Build and test MCP server startup

### Medium Priority
4. [ ] Create `/db/` directory structure
5. [ ] Add environment variable support
6. [ ] Improve guardrail generation intelligence

### Low Priority
7. [ ] Add port conflict handling
8. [ ] Add decision export (markdown)
9. [ ] Add search within decisions

---

## Files to Create/Modify

### New Files
- `packages/mcp-server/src/db/store.ts` - SQLite operations
- `packages/mcp-server/src/db/schema.sql` - Database schema
- `.env.example` - Example environment configuration

### Files to Modify
- `packages/mcp-server/src/index.ts`:
  - Replace in-memory storage with SQLite
  - Add `.aiderules` writing on reject
  - Add environment variable support
- `package.json`:
  - Add `better-sqlite3` dependency
- `.gitignore`:
  - Add `*.db` to ignore SQLite files (optional, or commit for testing)