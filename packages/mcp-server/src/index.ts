/**
 * Agent Tracer MCP Server
 * 
 * Intercepts AI agent file operations and provides a web dashboard
 * for reviewing and rating agent decisions.
 * 
 * Features:
 * - DYNAMIC REASONING: Captures agent reasoning for every change
 * - REASONING ANALYSIS: Evaluates quality, type, confidence
 * - SEMANTIC ANALYSIS: Extracts function names, endpoints, imports
 * - SECURITY ANALYSIS: Detects secrets, injection, XSS issues
 * 
 * Soft rejection: When reasoning is weak/missing, the change is still buffered
 * but a warning is shown in the dashboard encouraging better reasoning.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema, InitializeRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'http';
import { readFileSync, writeFileSync } from 'fs';
import { diffLines } from 'diff';
import { v4 as uuidv4 } from 'uuid';
import {
  type Decision,
  type PendingChange,
  type Guardrail,
  type DashboardEvent,
  DEFAULT_CONFIG,
  analyzeReasoning,
  analyzeSemanticChange,
  analyzeSecurityChange,
} from '@agent-tracer/shared';


// ============================================================================
// Configuration
// ============================================================================


let CLIENT_NAME = process.env.CLIENT_NAME || 'Agent';
const MIN_REASONING_QUALITY = 40;

// Iteration tracking - reset after inactivity window
const ITERATION_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
let currentIterationId: string = uuidv4();
let currentUserPrompt: string = '';
let lastActivityTime: number = Date.now();

// ============================================================================
// In-Memory Store
// ============================================================================

const pendingChanges: Map<string, PendingChange> = new Map();
const decisions: Decision[] = [];
const guardrails: Guardrail[] = [];
const dashboardClients: Set<WebSocket> = new Set();
const recentAgentMessages: string[] = [];

// ============================================================================
// MCP Server Setup
// ============================================================================


const server = new Server(
  {
    name: 'agent-tracer',
    version: '0.8.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// ============================================================================
// Handle MCP Initialize Request
// ============================================================================


server.setRequestHandler(InitializeRequestSchema, async (request) => {
  const clientInfo = request.params?.clientInfo;
  if (clientInfo?.name && !process.env.CLIENT_NAME) {
    CLIENT_NAME = clientInfo.name;
    console.log(`[Agent Tracer] Connected to MCP client: ${CLIENT_NAME}`);
    broadcastToDashboard({
      type: 'client_connected',
      payload: { clientName: CLIENT_NAME, timestamp: new Date().toISOString() }
    });
  } else if (clientInfo?.name) {
    console.log(`[Agent Tracer] Using CLIENT_NAME from env: ${CLIENT_NAME}`);
    broadcastToDashboard({
      type: 'client_connected',
      payload: { clientName: CLIENT_NAME, timestamp: new Date().toISOString() }
    });
  }
  return {
    protocolVersion: '2024-11-05',
    capabilities: { tools: {} },
    serverInfo: {
      name: 'agent-tracer',
      version: '0.8.0',
    },
  };
});

// ============================================================================
// Tool Definitions
// ============================================================================


server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'write_file',
        description: 'Write content to a file. Changes are buffered for review before applying. Include reasoning to explain WHY this change is being made.',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path to the file to write' },
            content: { type: 'string', description: 'Content to write to the file' },
            reasoning: {
              type: 'string',
              description: 'EXPLAIN WHY this change is being made. What is the purpose? What problem does it solve?'
            },
          },
          required: ['path', 'content', 'reasoning'],
        },
      },
      {
        name: 'apply_diff',
        description: 'Apply a diff to a file. Changes are buffered for review before applying. Include reasoning.',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path to the file to modify' },
            diff: { type: 'string', description: 'Unified diff to apply' },
            reasoning: {
              type: 'string',
              description: 'EXPLAIN WHY this change is being made.'
            },
          },
          required: ['path', 'diff', 'reasoning'],
        },
      },
      {
        name: 'read_file',
        description: 'Read the contents of a file',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path to the file to read' },
          },
          required: ['path'],
        },
      },
    ],
  };
});

// ============================================================================
// Tool Implementation
// ============================================================================


server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;


  switch (name) {
    case 'write_file': {
      const { path, content, reasoning } = args as { path: string; content: string; reasoning?: string };
      return handleWriteFile(path, content, reasoning, request);
    }
    case 'apply_diff': {
      const { path, diff, reasoning } = args as { path: string; diff: string; reasoning?: string };
      return handleApplyDiff(path, diff, reasoning, request);
    }
    case 'read_file': {
      const { path } = args as { path: string };
      try {
        const content = readFileSync(path, 'utf-8');
        return { content: [{ type: 'text', text: content }] };
      } catch (error) {
        return {
          content: [{ type: 'text', text: `Error reading file: ${error instanceof Error ? error.message : String(error)}` }],
          isError: true,
        };
      }
    }
    default:
      return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
  }
});

// ============================================================================
// Helper Functions
// ============================================================================


function extractReasoningFromRequest(request: any, path: string): string {
  if (request?.arguments?.reasoning && request.arguments.reasoning.trim().length > 0) {
    const r = request.arguments.reasoning.trim();
    if (!isPlaceholderReasoning(r)) {
      console.log('[Agent Tracer] Found explicit reasoning:', r.substring(0, 100));
      return r;
    }
  }
  if (request?._meta) {
    if (request._meta.thoughts && typeof request._meta.thoughts === 'string') {
      const thoughts = request._meta.thoughts.trim();
      if (thoughts.length > 10 && !isPlaceholderReasoning(thoughts)) {
        return extractKeyReasoning(thoughts, path);
      }
    }
  }
  return '';
}

function isPlaceholderReasoning(reasoning: string): boolean {
  const lower = reasoning.toLowerCase();
  const placeholders = ['update', 'change', 'modify', 'edit', 'write to', 'unknown', 'review the diff', 'tbd'];
  if (reasoning.length < 15) return true;
  for (const placeholder of placeholders) {
    if (lower.includes(placeholder) && reasoning.length < 50) return true;
  }
  return false;
}

function extractKeyReasoning(text: string, path: string): string {
  const sentences = text.split(/[.!?]+/);
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (
      trimmed.length > 20 &&
      trimmed.length < 300 &&
      (trimmed.includes('to ') || trimmed.includes('because ') || trimmed.includes('prevent ') || trimmed.includes('fix ') || trimmed.includes('add '))
    ) {
      return trimmed;
    }
  }
  return text.substring(0, 200);
}


function generateFallbackReasoning(path: string, newContent: string, originalContent: string): string {
  const pathParts = path.split('/');
  const filename = pathParts[pathParts.length - 1];
  const extension = filename.split('.').pop()?.toLowerCase() || '';
  const isNewFile = !originalContent || originalContent.length === 0;
  const newLines = newContent.split('\n').length;
  const originalLines = originalContent.split('\n').length;
  const lineDiff = newLines - originalLines;
  const lowerContent = newContent.toLowerCase();
  let changeType = 'modification';
  if (lowerContent.includes('fix') && (lowerContent.includes('bug') || lowerContent.includes('error'))) changeType = 'bug fix';
  else if (lowerContent.includes('add') || lowerContent.includes('new')) changeType = 'new feature addition';
  else if (lowerContent.includes('refactor')) changeType = 'refactoring';
  else if (lowerContent.includes('test')) changeType = 'test update';
  if (isNewFile) return `Creating new ${extension || 'file'}: ${filename}`;
  if (lineDiff > 20) return `Significant ${changeType}: ${Math.abs(lineDiff)} lines ${lineDiff > 0 ? 'added' : 'removed'}`;
  return `${changeType.charAt(0).toUpperCase() + changeType.slice(1)} in ${filename}`;
}

function getSessionId(request: any): string {
  if (request?._meta?.sessionId) return request._meta.sessionId;
  if (request?.session?.id) return request.session.id;
  return 'default-session';
}


// ============================================================================
// Tool Handlers with Full Analysis
// ============================================================================

function handleWriteFile(path: string, newContent: string, reasoning: string | undefined, request: any) {
  let originalContent = '';
  try {
    originalContent = readFileSync(path, 'utf-8');
  } catch { /* File doesn't exist yet */ }


  // Check if content is actually different
  const normalizedOriginal = originalContent.endsWith('\n') ? originalContent : originalContent + '\n';
  const normalizedNew = newContent.endsWith('\n') ? newContent : newContent + '\n';
  if (normalizedOriginal.trim() === normalizedNew.trim()) {
    return { content: [{ type: 'text', text: `File ${path} already contains the requested content. No changes needed.` }] };
  }

  // Create diff
  const changes = diffLines(originalContent, newContent);
  const diffLinesArray: string[] = [];
  for (const part of changes) {
    const lines = part.value.split('\n').filter(line => line.length > 0 || part.value.endsWith('\n'));
    for (const line of lines) {
      if (part.added) diffLinesArray.push(`+${line}`);
      else if (part.removed) diffLinesArray.push(`-${line}`);
      else diffLinesArray.push(` ${line}`);
    }
  }
  const diff = diffLinesArray.join('\n');


  // Extract reasoning
  let dynamicReasoning = reasoning?.trim();
  if (!dynamicReasoning || isPlaceholderReasoning(dynamicReasoning)) {
    dynamicReasoning = extractReasoningFromRequest(request, path);
  }
  if (!dynamicReasoning || dynamicReasoning.length === 0 || isPlaceholderReasoning(dynamicReasoning)) {
    dynamicReasoning = generateFallbackReasoning(path, newContent, originalContent);
  }

  // Run all analyses
  const reasoningAnalysis = analyzeReasoning(dynamicReasoning, path, originalContent, newContent);
  const semanticAnalysis = analyzeSemanticChange(originalContent, newContent, path, []);
  const securityAnalysis = analyzeSecurityChange(originalContent, newContent);


  // Log results
  console.log(`[Agent Tracer] Reasoning: ${reasoningAnalysis.type}, quality=${reasoningAnalysis.qualityLevel}`);
  console.log(`[Agent Tracer] Semantic: ${semanticAnalysis.summary}`);
  if (securityAnalysis.hasIssues) {
    console.log(`[Agent Tracer] Security: ${securityAnalysis.summary}`);
    if (securityAnalysis.criticalCount > 0) {
      console.log(`[Agent Tracer] CRITICAL: ${securityAnalysis.criticalCount} security issue(s) detected`);
    }
  }
  if (reasoningAnalysis.qualityLevel === 'weak' || reasoningAnalysis.qualityLevel === 'missing') {
    console.log('[Agent Tracer] Weak reasoning - warning shown in dashboard');
  }

  // Update iteration if needed (timeout-based reset)
  const now = Date.now();
  if (now - lastActivityTime > ITERATION_TIMEOUT_MS) {
    currentIterationId = uuidv4();
    currentUserPrompt = '';
  }
  lastActivityTime = now;
  
  // Extract user prompt if available
  if (request?._meta?.prompt) {
    currentUserPrompt = request._meta.prompt;
  }

  // Create pending change
  const pendingChange: PendingChange = {
    id: uuidv4(),
    iterationId: currentIterationId,
    sessionId: getSessionId(request),
    userPrompt: currentUserPrompt,
    file: path,
    originalContent,
    newContent,
    diff,
    reasoning: dynamicReasoning,
    reasoningAnalysis,
    semanticAnalysis,
    securityAnalysis,
    timestamp: new Date().toISOString(),
  };

  pendingChanges.set(pendingChange.id, pendingChange);
  broadcastToDashboard({ type: 'pending_change', payload: pendingChange });

  // Build response
  let responseText = `File write to ${path} has been submitted for review. Check the dashboard at ${DEFAULT_CONFIG.dashboardPath} to approve or reject.`;
  if (securityAnalysis.hasIssues) {
    if (securityAnalysis.criticalCount > 0) {
      responseText += `\n\nWARNING: ${securityAnalysis.criticalCount} critical security issue(s) detected - please review carefully.`;
    }
  }
  if (reasoningAnalysis.qualityLevel === 'weak' || reasoningAnalysis.qualityLevel === 'missing') {
    responseText += `\n\nNote: Consider providing more detailed reasoning for this change.`;
  }
  return { content: [{ type: 'text', text: responseText }] };
}

function handleApplyDiff(path: string, diff: string, reasoning: string | undefined, request: any) {
  let originalContent = '';
  try {
    originalContent = readFileSync(path, 'utf-8');
  } catch (error) {
    return { content: [{ type: 'text', text: `Error: File not found at ${path}` }], isError: true };
  }
  const newContent = applyDiffToContent(originalContent, diff);
  return handleWriteFile(path, newContent, reasoning, request);
}

function applyDiffToContent(original: string, diff: string): string {
  return original; // Simplified - real implementation would parse diff properly
}

// ============================================================================
// Dashboard API
// ============================================================================

function setupDashboardApi() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const dashboardDist = new URL('../../web-dashboard/dist', import.meta.url).pathname;
  app.use(DEFAULT_CONFIG.dashboardPath, express.static(dashboardDist));


  app.get('/api/pending', (_req: Request, res: Response) => {
    res.json({ success: true, data: Array.from(pendingChanges.values()) });
  });

  app.get('/api/decisions', (req: Request, res: Response) => {
    const { file, rating } = req.query;
    let filtered = decisions;
    if (file) filtered = filtered.filter((d) => d.file === file);
    if (rating) filtered = filtered.filter((d) => d.rating === rating);
    res.json({ success: true, data: filtered });
  });

  app.get('/api/guardrails', (_req: Request, res: Response) => {
    res.json({ success: true, data: guardrails.filter((g) => g.active) });
  });

  app.post('/api/approve/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const pending = pendingChanges.get(id);
    if (!pending) {
      res.status(404).json({ success: false, error: 'Pending change not found' });
      return;
    }
    writeFileSync(pending.file, pending.newContent);

    const decision: Decision = {
      id: uuidv4(),
      iterationId: pending.iterationId,
      sessionId: pending.sessionId,
      userPrompt: pending.userPrompt,
      file: pending.file,
      hunks: [],
      originalContent: pending.originalContent,
      newContent: pending.newContent,
      diff: pending.diff,
      reasoning: pending.reasoning,
      reasoningAnalysis: pending.reasoningAnalysis,
      semanticAnalysis: pending.semanticAnalysis,
      securityAnalysis: pending.securityAnalysis,
      rating: 'good',
      annotation: null,
      timestamp: new Date().toISOString(),
      guardrailGenerated: false,
    };
    decisions.push(decision);
    pendingChanges.delete(id);
    broadcastToDashboard({ type: 'change_approved', payload: { id } });
    broadcastToDashboard({ type: 'decision_made', payload: decision });
    res.json({ success: true, data: decision });
  });


  app.post('/api/reject/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const { annotation } = req.body;
    const pending = pendingChanges.get(id);
    if (!pending) {
      res.status(404).json({ success: false, error: 'Pending change not found' });
      return;
    }

    const decision: Decision = {
      id: uuidv4(),
      iterationId: pending.iterationId,
      sessionId: pending.sessionId,
      userPrompt: pending.userPrompt,
      file: pending.file,
      hunks: [],
      originalContent: pending.originalContent,
      newContent: pending.newContent,
      diff: pending.diff,
      reasoning: pending.reasoning,
      reasoningAnalysis: pending.reasoningAnalysis,
      semanticAnalysis: pending.semanticAnalysis,
      securityAnalysis: pending.securityAnalysis,
      rating: 'bad',
      annotation: annotation || null,
      timestamp: new Date().toISOString(),
      guardrailGenerated: false,
    };
    decisions.push(decision);


    const guardrail = generateGuardrail(decision);
    if (guardrail) {
      guardrails.push(guardrail);
      broadcastToDashboard({ type: 'guardrail_created', payload: guardrail });
    }

    pendingChanges.delete(id);
    broadcastToDashboard({ type: 'change_rejected', payload: { id } });
    broadcastToDashboard({ type: 'decision_made', payload: decision });
    res.json({ success: true, data: decision });
  });

  app.post('/api/test/add-pending', (req: Request, res: Response) => {
    const { file, originalContent, newContent, reasoning } = req.body;
    const changes = diffLines(originalContent || '', newContent || 'New content');
    const diffParts: string[] = [];
    for (const part of changes) {
      const lines = part.value.split('\n').filter(line => line.length > 0 || part.value.endsWith('\n'));
      for (const line of lines) {
        if (part.added) diffParts.push(`+${line}`);
        else if (part.removed) diffParts.push(`-${line}`);
        else diffParts.push(` ${line}`);
      }
    }
    const diff = diffParts.join('\n');

    const reasoningAnalysis = analyzeReasoning(reasoning || 'Test change', file || 'test.txt', originalContent || '', newContent || '');
    const semanticAnalysis = analyzeSemanticChange(originalContent || '', newContent || '', file || 'test.txt');
    const securityAnalysis = analyzeSecurityChange(originalContent || '', newContent || '');

    const testChange: PendingChange = {
      id: uuidv4(),
      iterationId: uuidv4(),
      sessionId: 'test-session',
      userPrompt: 'Test prompt',
      file: file || 'test.txt',
      originalContent: originalContent || '',
      newContent: newContent || '',
      diff,
      reasoning: reasoning || 'Test change',
      reasoningAnalysis,
      semanticAnalysis,
      securityAnalysis,
      timestamp: new Date().toISOString(),
    };
    pendingChanges.set(testChange.id, testChange);
    broadcastToDashboard({ type: 'pending_change', payload: testChange });
    res.json({ success: true, data: testChange });
  });


  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer });
  wss.on('connection', (ws) => {
    dashboardClients.add(ws);
    ws.send(JSON.stringify({
      type: 'client_connected',
      payload: { clientName: CLIENT_NAME, timestamp: new Date().toISOString() }
    }));
    ws.on('close', () => { dashboardClients.delete(ws); });
  });

  httpServer.listen(DEFAULT_CONFIG.port, () => {
    console.log(`Dashboard: http://localhost:${DEFAULT_CONFIG.port}${DEFAULT_CONFIG.dashboardPath}`);
    console.log(`API: http://localhost:${DEFAULT_CONFIG.port}/api`);
  });
}

function broadcastToDashboard(event: DashboardEvent) {
  const message = JSON.stringify(event);
  dashboardClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) client.send(message);
  });
}

function generateGuardrail(decision: Decision): Guardrail | null {
  if (decision.rating !== 'bad') return null;
  const rule = `Never do: ${decision.reasoning}. Instead: ${decision.annotation || 'Use a safer alternative.'}`;
  return {
    id: uuidv4(),
    sourceDecisionId: decision.id,
    rule,
    createdAt: new Date().toISOString(),
    active: true,
  };
}

async function main() {
  console.log('Starting Agent Tracer MCP Server v0.8.0...');
  console.log('Features: Reasoning + Semantic + Security analysis');
  setupDashboardApi();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
