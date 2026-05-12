#!/bin/bash
# Verify Agent Tracer MCP server is running and dashboard is accessible

set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "🔍 Verifying Agent Tracer setup..."

# Check if dashboard is accessible
echo "1. Checking dashboard..."
if curl -s http://localhost:3001/api/pending > /dev/null 2>&1; then
    echo "   ✅ Dashboard API is accessible"
else
    echo "   ❌ Dashboard API is not accessible"
    echo "   Make sure the MCP server is running with: pnpm --filter mcp-server dev"
    exit 1
fi

# Check if static files are being served
echo "2. Checking static files..."
if curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/dashboard | grep -q "200"; then
    echo "   ✅ Dashboard UI is being served"
else
    echo "   ⚠️  Dashboard UI not found (this is normal before first build)"
fi

# Check API endpoints
echo "3. Checking API endpoints..."
API_ENDPOINTS=("pending" "decisions" "guardrails")
for endpoint in "${API_ENDPOINTS[@]}"; do
    if curl -s "http://localhost:3001/api/$endpoint" > /dev/null 2>&1; then
        echo "   ✅ /api/$endpoint is working"
    else
        echo "   ❌ /api/$endpoint is not working"
    fi
done

echo ""
echo "✨ Verification complete!"