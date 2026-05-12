/**
 * Shared reasoning analysis utilities
 * 
 * Provides consistent reasoning analysis across MCP server and dashboard.
 * No external dependencies - uses pattern matching + heuristics.
 */

/**
 * Categories for reasoning type
 */
export type ReasoningType = 'bugfix' | 'feature' | 'refactor' | 'docs' | 'config' | 'general' | 'unknown';

/**
 * Quality levels for reasoning
 */
export type ReasoningQuality = 'excellent' | 'good' | 'weak' | 'missing' | 'unclear';

/**
 * Structured reasoning analysis result
 */
export interface ReasoningAnalysis {
  /** Detected type of change */
  type: ReasoningType;
  /** Confidence score 0-99 */
  confidence: number;
  /** Quality level classification */
  qualityLevel: ReasoningQuality;
  /** Extracted meaningful keywords */
  keywords: string[];
  /** Expected positive outcomes */
  impact: string[];
  /** Potential issues or risks */
  risks: string[];
  /** Human-readable change summary */
  summary: string;
  /** Suggestions to improve reasoning */
  suggestions: string[];
}


/**
 * Keywords that indicate reasoning type
 */
const TYPE_KEYWORDS: Record<ReasoningType, string[]> = {
  bugfix: ['fix', 'bug', 'error', 'crash', 'issue', 'break', 'broken', 'fail', 'failure'],
  feature: ['add', 'new', 'create', 'implement', 'introduce', 'feature', 'capability'],
  refactor: ['refactor', 'improve', 'optimize', 'clean', 'reorganize', 'restructure'],
  docs: ['doc', 'readme', 'comment', 'description', 'annotate', 'document'],
  config: ['config', 'setting', 'option', 'preference', 'env', 'variable'],
  general: [],
  unknown: [],
};

/**
 * Keywords that increase confidence
 */
const POSITIVE_INDICATORS = [
  'because', 'to prevent', 'to solve', 'to avoid', 'in order to',
  'so that', 'to fix', 'to add', 'to improve', 'to handle',
  'reason:', 'explanation:', 'purpose:', 'this fixes', 'this adds'
];

/**
 * Keywords that decrease confidence (placeholder/suspicious)
 */
const NEGATIVE_INDICATORS = [
  'update', 'change', 'modify', 'edit', 'fix', 'fixing',
  'unknown', 'tbd', 'to be determined', 'todo', 'wip'
];


/**
 * Keywords indicating positive impact
 */
const IMPACT_KEYWORDS: Record<string, string[]> = {
  'Performance improvement': ['improve', 'optimize', 'performance', 'speed', 'faster', 'efficient'],
  'Resolves issue': ['fix', 'bug', 'error', 'crash', 'issue', 'problem', 'solve'],
  'New capability': ['add', 'new', 'create', 'introduce', 'implement', 'feature'],
  'Better code organization': ['refactor', 'clean', 'reorganize', 'simplify', 'structure'],
  'Reduced complexity': ['remove', 'delete', 'simplify', 'clean', 'reduce'],
  'Security improvement': ['security', 'auth', 'sanitize', 'validate', 'protect', 'escape'],
  'Documentation update': ['doc', 'readme', 'comment', 'describe', 'document'],
  'Updated functionality': ['update', 'upgrade', 'modify', 'change', 'enhance'],
};

/**
 * Keywords indicating potential risks
 */
const RISK_KEYWORDS: Record<string, string[]> = {
  'Breaking changes': ['breaking', 'major', 'incompatible', 'migration required'],
  'Deprecated features': ['deprecate', 'obsolete', 'legacy', 'removed'],
  'May need migration': ['migration', 'migrate', 'upgrade path', 'breaking'],
  'Experimental feature': ['experimental', 'alpha', 'beta', 'unstable'],
  'Large change': ['large', 'big', 'massive', 'rewrote', 'completely'],
  'Sensitive data': ['password', 'secret', 'key', 'token', 'credential', '.env', '.pem'],
};

/**
 * Analyze reasoning text and extract structured information
 */
export function analyzeReasoning(
  reasoning: string,
  filePath: string,
  originalContent: string,
  newContent: string
): ReasoningAnalysis {
  const lowerReasoning = reasoning.toLowerCase().trim();
  const filename = filePath.split('/').pop() || filePath;
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  
  // Calculate metrics
  const isMissing = !reasoning || reasoning.length < 5;
  const isPlaceholder = detectPlaceholder(lowerReasoning, reasoning);
  const type = detectType(lowerReasoning, ext);
  const confidence = calculateConfidence(lowerReasoning, reasoning);
  const qualityLevel = classifyQuality(confidence, lowerReasoning, reasoning);
  const keywords = extractKeywords(lowerReasoning, filePath);
  const impact = detectImpact(lowerReasoning);
  const risks = detectRisks(lowerReasoning, newContent, filePath);
  const summary = generateSummary(filename, originalContent, newContent, type, impact);
  const suggestions = generateSuggestions(qualityLevel, lowerReasoning, confidence);
  
  return {
    type,
    confidence,
    qualityLevel,
    keywords,
    impact,
    risks,
    summary,
    suggestions,
  };
}

/**
 * Detect if reasoning appears to be a placeholder
 */
function detectPlaceholder(lower: string, original: string): boolean {
  if (original.length < 15) return true;
  
  // Check for only negative indicators
  const hasNegative = NEGATIVE_INDICATORS.some(kw => {
    if (kw === 'fix' || kw === 'fixing') {
      return lower.includes('fix') && original.length < 50;
    }
    return lower.includes(kw) && original.length < 50;
  });
  
  if (hasNegative) return true;
  
  // Check for generic patterns
  const genericPatterns = [
    /^(update|change|modify|edit)\s+(file|code|the\s+file)/i,
    /^(fix|fixing)\s+(the\s+)?(issue|bug|error)/i,
    /^(add|remove|create|delete)\s+(file|code)/i,
  ];
  
  for (const pattern of genericPatterns) {
    if (pattern.test(original.trim())) return true;
  }
  
  return false;
}

/**
 * Detect the type of change from reasoning
 */
function detectType(lowerReasoning: string, ext: string): ReasoningType {
  // Check each type in order of specificity
  if (lowerReasoning.includes('fix') || lowerReasoning.includes('bug') || 
      lowerReasoning.includes('error') || lowerReasoning.includes('crash')) {
    return 'bugfix';
  }
  
  if (lowerReasoning.includes('refactor') || lowerReasoning.includes('improve')) {
    return 'refactor';
  }
  
  if (lowerReasoning.includes('add') || lowerReasoning.includes('new') || 
      lowerReasoning.includes('feature') || lowerReasoning.includes('create')) {
    return 'feature';
  }
  
  if (lowerReasoning.includes('doc') || lowerReasoning.includes('readme') || 
      ext === 'md') {
    return 'docs';
  }
  
  if (lowerReasoning.includes('config') || lowerReasoning.includes('setting') || 
      ext === 'json' || ext === 'yaml' || ext === 'yml') {
    return 'config';
  }
  
  return 'general';
}

/**
 * Calculate confidence score (0-99)
 */
function calculateConfidence(lower: string, original: string): number {
  let score = 60; // Base score
  
  // Positive indicators
  for (const indicator of POSITIVE_INDICATORS) {
    if (lower.includes(indicator)) {
      score += 10;
      break; // Don't stack too much
    }
  }
  
  // Length bonus
  if (original.length > 100) score += 5;
  if (original.length > 200) score += 5;
  
  // Negative indicators
  if (detectPlaceholder(lower, original)) score -= 30;
  
  // Too short
  if (original.length < 20) score -= 20;
  
  // No cause/effect language
  const hasCauseEffect = lower.includes('because') || lower.includes('to ') || 
                        lower.includes('in order') || lower.includes('so that');
  if (!hasCauseEffect) score -= 10;
  
  // Clamp to 0-99
  return Math.min(Math.max(score, 0), 99);
}

/**
 * Classify quality level based on confidence and content
 */
function classifyQuality(
  confidence: number, 
  lower: string, 
  original: string
): ReasoningQuality {
  if (!original || original.length < 5) return 'missing';
  if (confidence >= 80 && lower.includes('because')) return 'excellent';
  if (confidence >= 60) return 'good';
  return 'weak';
}

/**
 * Extract meaningful keywords from reasoning
 */
function extractKeywords(lower: string, filePath: string): string[] {
  const keywords: string[] = [];
  const seen = new Set<string>();
  
  // Technology/framework mentions
  const techPatterns = [
    /\b(react|vue|angular|svelte)\b/gi,
    /\b(node|express|fastify)\b/gi,
    /\b(mongodb|postgres|mysql|sqlite)\b/gi,
    /\b(typescript|javascript|python|rust|go)\b/gi,
    /\b(api|rest|graphql|grpc)\b/gi,
    /\b(mcp|websocket|sse|http)\b/gi,
  ];
  
  for (const pattern of techPatterns) {
    const match = lower.match(pattern);
    if (match) {
      keywords.push(match[0]);
      seen.add(match[0].toLowerCase());
    }
  }
  
  // Action words
  const actionPatterns = [
    /\b(adding|removing|updating|fixing|implementing)\s+([^,\.]+)/gi,
    /\b(to prevent|to fix|to add|to improve)\s+([^,\.]+)/gi,
  ];
  
  for (const pattern of actionPatterns) {
    const match = lower.match(pattern);
    if (match && match[2] && match[2].length > 3) {
      const phrase = match[2].trim();
      if (!seen.has(phrase)) {
        keywords.push(phrase.substring(0, 30));
        seen.add(phrase);
      }
    }
  }
  
  // File type context
  const ext = filePath.split('.').pop()?.toLowerCase();
  if (ext === 'tsx' || ext === 'jsx') keywords.push('React Component');
  if (ext === 'py') keywords.push('Python');
  if (ext === 'sql') keywords.push('SQL');
  
  return keywords.slice(0, 6); // Limit to 6 keywords
}

/**
 * Detect expected impacts from reasoning
 */
function detectImpact(lower: string): string[] {
  const impact: string[] = [];
  
  for (const [label, keywords] of Object.entries(IMPACT_KEYWORDS)) {
    for (const kw of keywords) {
      if (lower.includes(kw)) {
        if (!impact.includes(label)) impact.push(label);
        break;
      }
    }
  }
  
  return impact.length > 0 ? impact : ['Code modification'];
}

/**
 * Detect potential risks from reasoning and content
 */
function detectRisks(lower: string, newContent: string, filePath: string): string[] {
  const risks: string[] = [];
  
  for (const [label, keywords] of Object.entries(RISK_KEYWORDS)) {
    for (const kw of keywords) {
      if (lower.includes(kw) || filePath.toLowerCase().includes(kw)) {
        if (!risks.includes(label)) risks.push(label);
        break;
      }
    }
  }
  
  // Size-based risk
  const newLines = newContent.split('\n').length;
  if (newLines > 500) {
    risks.push('Large change');
  }
  
  return risks;
}

/**
 * Generate human-readable summary
 */
function generateSummary(
  filename: string,
  originalContent: string,
  newContent: string,
  type: ReasoningType,
  impact: string[]
): string {
  const origLines = (originalContent || '').split('\n').length;
  const newLines = newContent.split('\n').length;
  const lineDiff = newLines - origLines;
  
  const typeLabels: Record<ReasoningType, string> = {
    bugfix: 'Bug fix',
    feature: 'New feature',
    refactor: 'Refactoring',
    docs: 'Documentation',
    config: 'Configuration',
    general: 'Change',
    unknown: 'Change',
  };
  
  const mainImpact = impact[0] || typeLabels[type];
  
  if (lineDiff === 0) {
    return `${typeLabels[type]} in ${filename}`;
  }
  
  const direction = lineDiff > 0 ? 'added' : 'removed';
  return `${typeLabels[type]} in ${filename}: ${Math.abs(lineDiff)} lines ${direction} (${origLines} → ${newLines})`;
}

/**
 * Generate suggestions for improving reasoning
 */
function generateSuggestions(
  qualityLevel: ReasoningQuality,
  lower: string,
  confidence: number
): string[] {
  const suggestions: string[] = [];
  
  if (qualityLevel === 'missing') {
    suggestions.push('Provide reasoning explaining WHY this change is needed');
    suggestions.push('Describe what problem this solves');
    return suggestions;
  }
  
  if (qualityLevel === 'weak') {
    suggestions.push('Be more specific about the purpose of this change');
    suggestions.push('Explain the root cause or motivation');
  }
  
  if (!lower.includes('because')) {
    suggestions.push('Add "because" clause to explain the reason');
  }
  
  if (!lower.includes('to ') && !lower.includes('in order')) {
    suggestions.push('Explain what this change accomplishes');
  }
  
  if (confidence < 50) {
    suggestions.push('Consider alternative approaches and why this one was chosen');
  }
  
  return suggestions;
}

/**
 * Get emoji and color for reasoning quality
 */
export function getQualityDisplay(qualityLevel: ReasoningQuality): {
  emoji: string;
  label: string;
  color: string;
  bgColor: string;
} {
  switch (qualityLevel) {
    case 'excellent':
      return { emoji: '✅', label: 'Excellent', color: 'text-emerald-400', bgColor: 'bg-emerald-500/10' };
    case 'good':
      return { emoji: '👍', label: 'Good', color: 'text-blue-400', bgColor: 'bg-blue-500/10' };
    case 'weak':
      return { emoji: '⚠️', label: 'Weak', color: 'text-amber-400', bgColor: 'bg-amber-500/10' };
    case 'missing':
      return { emoji: '❌', label: 'Missing', color: 'text-red-400', bgColor: 'bg-red-500/10' };
    case 'unclear':
      return { emoji: '❓', label: 'Unclear', color: 'text-slate-400', bgColor: 'bg-slate-500/10' };
  }
}

/**
 * Get emoji for reasoning type
 */
export function getTypeDisplay(type: ReasoningType): {
  emoji: string;
  label: string;
  color: string;
  bgColor: string;
} {
  switch (type) {
    case 'bugfix':
      return { emoji: '🐛', label: 'Bug Fix', color: 'text-red-400', bgColor: 'bg-red-500/10' };
    case 'feature':
      return { emoji: '✨', label: 'New Feature', color: 'text-emerald-400', bgColor: 'bg-emerald-500/10' };
    case 'refactor':
      return { emoji: '🔄', label: 'Refactor', color: 'text-indigo-400', bgColor: 'bg-indigo-500/10' };
    case 'docs':
      return { emoji: '📝', label: 'Documentation', color: 'text-amber-400', bgColor: 'bg-amber-500/10' };
    case 'config':
      return { emoji: '⚙️', label: 'Configuration', color: 'text-violet-400', bgColor: 'bg-violet-500/10' };
    case 'general':
      return { emoji: '💭', label: 'Change', color: 'text-slate-400', bgColor: 'bg-slate-500/10' };
    case 'unknown':
      return { emoji: '❓', label: 'Unknown', color: 'text-slate-400', bgColor: 'bg-slate-500/10' };
  }
}
