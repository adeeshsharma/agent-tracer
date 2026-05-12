#!/bin/bash
# Setup Agent Tracer for Claude Code

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "🚀 Setting up Agent Tracer for Claude Code..."

# Detect Claude Code config directory
CLAUDE_DIR="$HOME/.claude"
if [ -d "$HOME/Library/Application Support/Claude" ]; then
    CLAUDE_DIR="$HOME/Library/Application Support/Claude"
fi

SETTINGS_FILE="$CLAUDE_DIR/settings.json"
mkdir -p "$CLAUDE_DIR"

# Check if settings file exists
if [ -f "$SETTINGS_FILE" ]; then
    echo "📝 Found existing settings at $SETTINGS_FILE"
    # Backup existing settings
    cp "$SETTINGS_FILE" "$SETTINGS_FILE.backup"
    echo "   Backup created at $SETTINGS_FILE.backup"
else
    echo "📝 Creating new settings file..."
    echo '{}' > "$SETTINGS_FILE"
fi

# Add MCP server configuration
echo "🔧 Adding MCP server configuration..."

# Use node to safely update JSON
node -e "
const fs = require('fs');
const settings = JSON.parse(fs.readFileSync('$SETTINGS_FILE', 'utf8'));
if (!settings.mcpServers) settings.mcpServers = {};
settings.mcpServers['agent-tracer'] = {
    command: 'node',
    args: ['$PROJECT_ROOT/packages/mcp-server/dist/index.js'],
    env: {
        AGENT_TRACER_DB_PATH: '$PROJECT_ROOT/agent-tracer.db'
    }
};
fs.writeFileSync('$SETTINGS_FILE', JSON.stringify(settings, null, 2));
"

echo "✅ Setup complete!"
echo ""
echo "Next steps:"
echo "1. Restart Claude Code"
echo "2. Open http://localhost:3001/dashboard in your browser"
echo "3. When Claude Code makes file changes, they'll appear in the dashboard"
echo ""
echo "To verify the MCP server is connected, run:"
echo "   node $PROJECT_ROOT/packages/mcp-server/dist/index.js"