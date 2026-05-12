/**
 * Core types shared between MCP server and web dashboard
 */

// Re-export reasoning types
import type { ReasoningAnalysis } from './reasoning';
export type { ReasoningType, ReasoningQuality, ReasoningAnalysis } from './reasoning';

// Re-export semantic types
import type { SemanticAnalysis } from './semantic';
export type { SymbolType, ChangedSymbol, ChangedImport, DetectedEndpoint, RelatedTest, SemanticAnalysis } from './semantic';



// Re-export security types
import type { SecurityAnalysis, SecurityIssue } from './security';
export type { SecuritySeverity, SecurityCategory, SecurityIssue, SecurityAnalysis } from './security';


/**
 * Rating for a decision made by the developer
 */
export type DecisionRating = 'good' | 'bad' | 'unclear';

/**
 * A single hunk within a diff
 */
export interface DiffHunk {
  index: number;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  content: string;
}

/**
 * A decision record - tracks a single agent decision
 */
export interface Decision {
  id: string;
  iterationId: string;
  sessionId: string;
  userPrompt: string;
  file: string;
  hunks: DiffHunk[];
  originalContent: string;
  newContent: string;
  diff: string;
  reasoning: string;
  reasoningAnalysis: ReasoningAnalysis;
  semanticAnalysis: SemanticAnalysis;
  securityAnalysis: SecurityAnalysis;
  rating: DecisionRating | null;
  annotation: string | null;
  timestamp: string;
  guardrailGenerated: boolean;
}


/**
 * A guardrail rule generated from a bad decision
 */
export interface Guardrail {
  id: string;
  sourceDecisionId: string;
  rule: string;
  createdAt: string;
  active: boolean;
}

/**
 * Pending change waiting for approval
 */
export interface PendingChange {
  id: string;
  iterationId: string;
  sessionId: string;
  userPrompt: string;
  file: string;
  originalContent: string;
  newContent: string;
  diff: string;
  reasoning: string;
  reasoningAnalysis: ReasoningAnalysis;
  semanticAnalysis: SemanticAnalysis;
  securityAnalysis: SecurityAnalysis;
  timestamp: string;
}

/**
 * API response types
 */
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}


/**
 * Client connection event payload
 */
export interface ClientConnectedPayload {
  clientName: string;
  timestamp: string;
}

/**
 * Dashboard events for WebSocket/SSE
 */
export type DashboardEvent = 
  | { type: 'client_connected'; payload: ClientConnectedPayload }
  | { type: 'pending_change'; payload: PendingChange }
  | { type: 'decision_made'; payload: Decision }
  | { type: 'guardrail_created'; payload: Guardrail }
  | { type: 'change_approved'; payload: { id: string } }
  | { type: 'change_rejected'; payload: { id: string } };



/**
 * MCP tool call metadata
 */
export interface ToolCallMeta {
  sessionId: string;
  timestamp: string;
  reasoning: string;
}


/**
 * Server configuration
 */
export interface ServerConfig {
  port: number;
  dashboardPath: string;
  dbPath: string;
}

export const DEFAULT_CONFIG: ServerConfig = {
  port: 3001,
  dashboardPath: '/dashboard',
  dbPath: './agent-tracer.db'
};
