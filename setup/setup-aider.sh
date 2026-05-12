#!/bin/bash
# Setup Agent Tracer for Aider

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "🚀 Setting up Agent Tracer for Aider..."

# Create MCP config file
MCP_CONFIG="$PROJECT_ROOT/mcp-servers.json"

cat > "$MCP_CONFIG" << EOF
{
  "mcpServers": {
    "agent-tracer": {
      "command": "node",
      "args": ["$PROJECT_ROOT/packages/mcp-server/dist/index.js"],
      "env": {
        "AGENT_TRACER_DB_PATH": "$PROJECT_ROOT/agent-tracer.db"
      }
    }
  }
}
EOF

echo "✅ Created MCP config at $MCP_CONFIG"
echo ""
echo "Next steps:"
echo "1. Start the MCP server: node $PROJECT_ROOT/packages/mcp-server/dist/index.js"
echo "2. Run Aider with the config: aider --mcp-config $MCP_CONFIG"
echo "3. Open http://localhost:3001/dashboard in your browser"
echo ""
echo "Or add this to your shell profile (~/.bashrc, ~/.zshrc, etc.):"
echo "   alias agent-tracer='aider --mcp-config $MCP_CONFIG'"