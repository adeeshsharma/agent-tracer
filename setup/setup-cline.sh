#!/bin/bash
# Setup Agent Tracer for Cline (VS Code Extension)

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "🚀 Setting up Agent Tracer for Cline..."

# Cline uses mcp.json for MCP server configuration
MCP_FILE="$HOME/.config/Code/User/mcp.json"

echo "📝 MCP config file: $MCP_FILE"

# Create or update MCP config
if [ -f "$MCP_FILE" ]; then
    echo "Found existing MCP config"
    cp "$MCP_FILE" "$MCP_FILE.backup"
fi

# Use node to safely create/update JSON
node -e "
const fs = require('fs');
let config = {};
try {
    const content = fs.readFileSync('$MCP_FILE', 'utf8');
    if (content.trim()) {
        config = JSON.parse(content);
    }
} catch (e) {
    // File doesn't exist or is empty
}
config['agent-tracer'] = {
    command: 'node',
    args: ['$PROJECT_ROOT/packages/mcp-server/dist/index.js'],
    env: {
        AGENT_TRACER_DB_PATH: '$PROJECT_ROOT/agent-tracer.db'
    }
};
fs.writeFileSync('$MCP_FILE', JSON.stringify(config, null, 2));
"

echo ""
echo "✅ Cline MCP setup complete!"
echo ""
echo "Added to $MCP_FILE:"
cat "$MCP_FILE"
echo ""
echo "Next steps:"
echo "1. Reload VS Code window (Ctrl+Shift+P > 'Reload Window')"
echo "2. Make sure the MCP server is running:"
echo "   pnpm --filter @agent-tracer/mcp-server dev"
echo "3. Open http://localhost:3001/dashboard in your browser"