// Test script to call MCP write_file tool
import { spawn } from 'child_process';
import readline from 'readline';

const mcpProcess = spawn('node', [
  '/home/local/SLS/adeesh.s/Desktop/agent-tracer/packages/mcp-server/dist/index.js'
], {
  stdio: ['pipe', 'pipe', 'inherit']
});

const rl = readline.createInterface({
  input: mcpProcess.stdout,
  output: mcpProcess.stdin,
  terminal: false
});

// MCP JSON-RPC call to write_file
const writeFileRequest = {
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: {
    name: 'write_file',
    arguments: {
      path: '/home/local/SLS/adeesh.s/Desktop/agent-tracer/test-readme.md',
      content: `# Test README for Agent Tracer

This is a test file created to demonstrate the Agent Tracer MCP integration.

## Purpose

Testing the pending change detection and dashboard visualization.

## Random Content

- Item 1: Testing MCP interception
- Item 2: Verifying dashboard updates
- Item 3: Checking real-time WebSocket events

## Test Result

MCP integration working! This change was made via the MCP write_file tool.
`
    }
  }
};

mcpProcess.stdin.write(JSON.stringify(writeFileRequest) + '\n');

rl.on('line', (line) => {
  console.log('Response:', line);
});

setTimeout(() => {
  mcpProcess.kill();
  process.exit(0);
}, 5000);