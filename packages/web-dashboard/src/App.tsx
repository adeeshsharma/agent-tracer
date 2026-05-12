import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Shield, Clock, CircleDot, Search, X, GitBranch } from 'lucide-react';
import type { PendingChange, Decision, Guardrail, DashboardEvent } from '@agent-tracer/shared';
import PendingChangesPanel from './components/PendingChangesPanel';
import DecisionHistoryPanel from './components/DecisionHistoryPanel';
import GuardrailsPanel from './components/GuardrailsPanel';
import GraphView from './components/GraphView';
import DiffViewer from './components/DiffViewer';
import DecisionViewer from './components/DecisionViewer';

type Tab = 'pending' | 'history' | 'guardrails' | 'graph';

const API_BASE = 'http://localhost:3001';

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('pending');
  const [pendingChanges, setPendingChanges] = useState<PendingChange[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [guardrails, setGuardrails] = useState<Guardrail[]>([]);
  const [selectedChange, setSelectedChange] = useState<PendingChange | null>(null);
  const [selectedDecision, setSelectedDecision] = useState<Decision | null>(null);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [clientName, setClientName] = useState<string | null>(null);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  
  const [leftPanelWidth, setLeftPanelWidth] = useState(360);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;
      const containerRect = containerRef.current.getBoundingClientRect();
      const newWidth = e.clientX - containerRect.left;
      const clampedWidth = Math.min(Math.max(newWidth, 280), 550);
      setLeftPanelWidth(clampedWidth);
    };
    const handleMouseUp = () => setIsDragging(false);
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  useEffect(() => { fetchData(); }, []);


  useEffect(() => {
    function connectWebSocket() {
      const ws = new WebSocket('ws://localhost:3001');
      ws.onopen = () => setConnected(true);
      ws.onclose = () => { setConnected(false); setTimeout(connectWebSocket, 1000); };
      ws.onmessage = (event) => {
        const data: DashboardEvent = JSON.parse(event.data);
        switch (data.type) {
          case 'client_connected':
            setClientName(data.payload.clientName);
            break;
          case 'pending_change': 
            setPendingChanges(prev => prev.some(c => c.id === data.payload.id) ? prev : [...prev, data.payload]); 
            break;
          case 'decision_made': 
            setDecisions(prev => prev.some(d => d.id === data.payload.id) ? prev : [...prev, data.payload]); 
            break;
          case 'guardrail_created': setGuardrails(prev => [...prev, data.payload]); break;
          case 'change_approved':
          case 'change_rejected':
            setPendingChanges(prev => prev.filter(c => c.id !== data.payload.id));
            if (selectedChange?.id === data.payload.id) setSelectedChange(null);
            break;
        }
      };
      return ws;
    }
    const ws = connectWebSocket();
    return () => ws.close();
  }, [selectedChange?.id]);

  // Focus search on / key (like VS Code)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Don't intercept if user is typing in an input (except our search)
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        // Allow Escape to clear/blur
        if (e.key === 'Escape' && target === searchInputRef.current) {
          if (searchQuery) setSearchQuery('');
          target.blur();
        }
        return;
      }
      
      // Press / to focus search (like VS Code)
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
      
      // Escape clears search
      if (e.key === 'Escape' && searchQuery) {
        setSearchQuery('');
        searchInputRef.current?.blur();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [searchQuery]);


  async function fetchData() {
    try {
      const [pendingRes, decisionsRes, guardrailsRes] = await Promise.all([
        fetch(`${API_BASE}/api/pending`), fetch(`${API_BASE}/api/decisions`), fetch(`${API_BASE}/api/guardrails`),
      ]);
      const pendingData: PendingChange[] = (await pendingRes.json()).data || [];
      const decisionsData: Decision[] = (await decisionsRes.json()).data || [];
      const guardrailsData: Guardrail[] = (await guardrailsRes.json()).data || [];
      setPendingChanges(pendingData);
      setDecisions(decisionsData);
      setGuardrails(guardrailsData);
    } catch (error) { console.error('Failed to fetch data:', error); }
    finally { setLoading(false); }
  }

  async function handleApprove(id: string) {
    await fetch(`${API_BASE}/api/approve/${id}`, { method: 'POST' });
  }

  async function handleReject(id: string, annotation?: string) {
    await fetch(`${API_BASE}/api/reject/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ annotation: annotation || null }),
    });
  }

  function handleTabChange(tab: Tab) {
    setActiveTab(tab);
    setSelectedChange(null);
    setSelectedDecision(null);
  }

  // Search/filter logic
  function matchesSearch(item: PendingChange | Decision, query: string): boolean {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    
    if (item.file.toLowerCase().includes(q)) return true;
    if (item.reasoning.toLowerCase().includes(q)) return true;
    if (item.reasoningAnalysis.keywords.some(k => k.toLowerCase().includes(q))) return true;
    if (item.semanticAnalysis.addedSymbols.some(s => s.name.toLowerCase().includes(q))) return true;
    if (item.semanticAnalysis.removedSymbols.some(s => s.name.toLowerCase().includes(q))) return true;
    if (item.semanticAnalysis.endpoints.some(e => e.path.toLowerCase().includes(q))) return true;
    if (item.reasoningAnalysis.type.toLowerCase().includes(q)) return true;
    const date = new Date(item.timestamp).toLocaleDateString().toLowerCase();
    if (date.includes(q)) return true;
    
    return false;
  }

  const filteredPending = useMemo(() => {
    if (!searchQuery.trim()) return pendingChanges;
    return pendingChanges.filter(c => matchesSearch(c, searchQuery));
  }, [pendingChanges, searchQuery]);

  const filteredDecisions = useMemo(() => {
    if (!searchQuery.trim()) return decisions;
    return decisions.filter(d => matchesSearch(d, searchQuery));
  }, [decisions, searchQuery]);

  const stats = useMemo(() => ({
    pending: pendingChanges.length,
    approved: decisions.filter(d => d.rating === 'good').length,
    rejected: decisions.filter(d => d.rating === 'bad').length,
  }), [pendingChanges, decisions]);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-mesh">
        <div className="flex flex-col items-center gap-8 animate-slideUp">
          <div className="relative">
            <div className="w-20 h-20 rounded-2xl glass flex items-center justify-center glow-accent-sm">
              <Shield size={36} className="text-accent-light" />
            </div>
            <div className="absolute -inset-2 rounded-2xl bg-accent/20 animate-pulse" />
          </div>
          <div className="text-center">
            <p className="text-lg font-semibold text-white tracking-tight">{clientName || 'Agent Tracer'}</p>
            <p className="text-sm text-slate-400 mt-2">Connecting to agent control...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-mesh">
      <header className="flex-none gradient-header border-b border-white/5">
        <div className="px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-12 h-12 rounded-xl glass flex items-center justify-center glow-accent-sm">
                {clientName ? (
                  <span className="text-xl font-bold text-accent-light">{clientName.charAt(0).toUpperCase()}</span>
                ) : (
                  <Shield size={24} className="text-accent-light" />
                )}
              </div>
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">{clientName || 'Agent Tracer'}</h1>
              <p className="text-xs text-slate-500">{clientName ? 'Agent Session' : 'Decision Intelligence'}</p>
            </div>
          </div>

          {/* Search Bar */}
          <div className="flex-1 max-w-md mx-6">
            <div className={`relative transition-all duration-200 ${searchFocused ? 'ring-2 ring-accent/50' : ''}`}>
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Search... (press /)"
                className="w-full pl-10 pr-10 py-2.5 bg-slate-900/50 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-accent/50 focus:bg-slate-900/80"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 hover:bg-white/10 rounded text-slate-500 hover:text-white transition-colors"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            {searchQuery && (
              <p className="text-xs text-slate-500 mt-1.5 ml-1">
                {filteredPending.length + filteredDecisions.length} result{filteredPending.length + filteredDecisions.length !== 1 ? 's' : ''} for "{searchQuery}"
              </p>
            )}
          </div>

          <div className="flex items-center gap-4">
            <div className="stat-card flex items-center gap-3">
              <span className="status-dot status-pending" />
              <div>
                <span className="text-xl font-bold text-amber-400">{stats.pending}</span>
                <span className="text-xs text-slate-400 ml-2">pending</span>
              </div>
            </div>
            <div className="stat-card flex items-center gap-3">
              <span className="status-dot status-approved" />
              <div>
                <span className="text-xl font-bold text-emerald-400">{stats.approved}</span>
                <span className="text-xs text-slate-400 ml-2">approved</span>
              </div>
            </div>
            <div className="stat-card flex items-center gap-3">
              <span className="status-dot status-rejected" />
              <div>
                <span className="text-xl font-bold text-red-400">{stats.rejected}</span>
                <span className="text-xs text-slate-400 ml-2">rejected</span>
              </div>
            </div>
          </div>


          <div className="live-indicator flex items-center gap-2">
            <div className="relative">
              <div className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-slate-500'}`} />
              {connected && <div className="absolute inset-0 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />}
            </div>
            <span className={`text-xs font-semibold ${connected ? 'text-emerald-400' : 'text-slate-500'}`}>
              {connected ? 'LIVE' : 'OFFLINE'}
            </span>
          </div>
        </div>

        <nav className="px-6 flex gap-2 pb-1">
          {[
            { id: 'pending' as const, label: 'Pending', count: searchQuery ? filteredPending.length : pendingChanges.length, icon: CircleDot },
            { id: 'history' as const, label: 'Timeline', count: searchQuery ? filteredDecisions.length : decisions.length, icon: Clock },
            { id: 'guardrails' as const, label: 'Shield Rules', count: guardrails.length, icon: Shield },
            { id: 'graph' as const, label: 'Graph View', count: decisions.length, icon: GitBranch },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`relative px-5 py-3 text-sm font-medium rounded-xl transition-all duration-200 ${
                activeTab === tab.id ? 'tab-active' : 'tab-inactive'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <tab.icon size={18} />
                <span>{tab.label}</span>
                <span className={`text-xs px-2.5 py-0.5 rounded-full ${
                  activeTab === tab.id ? 'bg-accent/20 text-accent-light' : 'bg-slate-700/50 text-slate-400'
                }`}>
                  {tab.count}
                </span>
              </div>
            </button>
          ))}
        </nav>
      </header>

      <main ref={containerRef} className="flex-1 flex min-h-0 relative">
        <div className="glass-light overflow-y-auto" style={{ width: leftPanelWidth }}>
          {activeTab === 'pending' && (
            <PendingChangesPanel 
              changes={searchQuery ? filteredPending : pendingChanges} 
              selectedId={selectedChange?.id} 
              onSelect={setSelectedChange} 
            />
          )}
          {activeTab === 'history' && (
            <DecisionHistoryPanel 
              decisions={searchQuery ? filteredDecisions : decisions} 
              selectedId={selectedDecision?.id} 
              onSelect={setSelectedDecision} 
            />
          )}
          {activeTab === 'guardrails' && (
            <GuardrailsPanel guardrails={guardrails} />
          )}
        </div>

        <div
          className={`absolute top-0 bottom-0 cursor-col-resize z-10 ${isDragging ? 'dragging' : ''}`}
          style={{ left: leftPanelWidth, width: 8 }}
          onMouseDown={handleMouseDown}
        >
          <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 rounded-full h-12 transition-all ${
            isDragging ? 'bg-accent' : 'bg-slate-600/50'
          }`} />
        </div>

        <div className={`flex-1 min-w-0 overflow-hidden ${activeTab === 'graph' ? 'w-full' : ''}`}>
          {activeTab === 'graph' && (
            <GraphView decisions={decisions} pendingChanges={pendingChanges} />
          )}
          {activeTab !== 'graph' && !selectedChange && !selectedDecision && (
            <div className="h-full flex items-center justify-center empty-state">
              <div className="flex flex-col items-center gap-6 animate-slideUp">
                <div className="w-24 h-24 rounded-2xl glass flex items-center justify-center">
                  {searchQuery ? (
                    <Search size={40} className="text-slate-600" />
                  ) : (
                    activeTab === 'pending' && <CircleDot size={40} className="text-slate-600" />
                  )}
                  {activeTab === 'history' && !searchQuery && <Clock size={40} className="text-slate-600" />}
                  {activeTab === 'guardrails' && !searchQuery && <Shield size={40} className="text-slate-600" />}
                </div>
                <div className="text-center">
                  <p className="text-base font-medium text-slate-400">
                    {searchQuery ? 'No matches found' : 'No selection'}
                  </p>
                  <p className="text-sm text-slate-500 mt-1">
                    {searchQuery 
                      ? `Try different keywords or clear search`
                      : activeTab === 'pending' && 'Select a change to review'
                    }
                    {activeTab === 'history' && !searchQuery && 'Select an event to trace'}
                    {activeTab === 'guardrails' && !searchQuery && 'Select a rule to inspect'}
                  </p>
                </div>
              </div>
            </div>
          )}
          {activeTab !== 'graph' && selectedChange && (
            <DiffViewer
              change={selectedChange}
              onApprove={() => handleApprove(selectedChange.id)}
              onReject={annotation => handleReject(selectedChange.id, annotation)}
            />
          )}
          {activeTab !== 'graph' && selectedDecision && <DecisionViewer decision={selectedDecision} />}
        </div>
      </main>
    </div>
  );
}

export default App;