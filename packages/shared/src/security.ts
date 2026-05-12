/**
 * Security analysis for code changes
 * 
 * Detects potential security issues in code changes:
 * - Hardcoded secrets, API keys, tokens
 * - SQL injection patterns
 * - XSS vulnerabilities
 * - Insecure configurations
 * - Authentication/authorization issues
 */

/**
 * Severity levels for security issues
 */
export type SecuritySeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';


/**
 * Category of security issue
 */
export type SecurityCategory = 
  | 'secrets' 
  | 'injection' 
  | 'xss' 
  | 'crypto' 
  | 'auth' 
  | 'sensitive_data' 
  | 'insecure_config' 
  | 'deprecated';

/**
 * A detected security issue in the code change
 */
export interface SecurityIssue {
  id: string;
  category: SecurityCategory;
  severity: SecuritySeverity;
  title: string;
  description: string;
  recommendation: string;
  lineStart?: number;
  lineEnd?: number;
  codeSnippet?: string;
}

/**
 * Result of security analysis
 */
export interface SecurityAnalysis {
  issues: SecurityIssue[];
  hasIssues: boolean;
  criticalCount: number;
  highCount: number;
  overallRisk: SecuritySeverity;
  summary: string;
}


/**
 * Patterns that detect secrets/hardcoded credentials
 */
const SECRET_PATTERNS: { pattern: RegExp; type: string; severity: SecuritySeverity; recommendation: string }[] = [
  { 
    pattern: /password\s*[=:]\s*['"][^'"]{1,50}['"]/gi,
    type: 'Hardcoded password',
    severity: 'critical',
    recommendation: 'Use environment variables: process.env.DB_PASSWORD or secrets manager'
  },
  { 
    pattern: /api[_-]?key\s*[=:]\s*['"][^'"]{10,}['"]/gi,
    type: 'Hardcoded API key',
    severity: 'critical',
    recommendation: 'Use environment variables: process.env.API_KEY'
  },
  { 
    pattern: /token\s*[=:]\s*['"][^'"]{10,}['"]/gi,
    type: 'Hardcoded token',
    severity: 'high',
    recommendation: 'Use environment variables: process.env.AUTH_TOKEN'
  },
  { 
    pattern: /-----BEGIN\s+(RSA\s+)?PRIVATE\s+KEY-----/gi,
    type: 'Private key in code',
    severity: 'critical',
    recommendation: 'Use key file path from environment variable'
  },
  { 
    pattern: /aws[_-]?access[_-]?key/gi,
    type: 'AWS credentials reference',
    severity: 'critical',
    recommendation: 'Use IAM roles instead of access keys'
  },
  { 
    pattern: /stripe[_-]?key/gi,
    type: 'Stripe API key',
    severity: 'high',
    recommendation: 'Use environment variables: process.env.STRIPE_KEY'
  },
  { 
    pattern: /github[_-]?token/gi,
    type: 'GitHub token',
    severity: 'high',
    recommendation: 'Use environment variables: process.env.GITHUB_TOKEN'
  },
  { 
    pattern: /DATABASE_URL\s*=.*[?].*password/gi,
    type: 'Password in connection string',
    severity: 'critical',
    recommendation: 'Use separate env vars for connection params'
  },
];


/**
 * Patterns that detect SQL injection vulnerabilities
 */
const INJECTION_PATTERNS: { pattern: RegExp; type: string; severity: SecuritySeverity; recommendation: string }[] = [
  { 
    pattern: /execute\s*\(\s*[`'"].*\$\{.*\}/gi,
    type: 'String interpolation in SQL',
    severity: 'critical',
    recommendation: 'Use parameterized queries: execute("SELECT * FROM users WHERE id = ?", [id])'
  },
  { 
    pattern: /query\s*\(\s*[`'"].*\+\s*.*\)/gi,
    type: 'String concatenation in SQL',
    severity: 'critical',
    recommendation: 'Use parameterized queries: query("SELECT * FROM users WHERE id = ?", [id])'
  },
  { 
    pattern: /dangerouslySetInnerHTML/gi,
    type: 'DangerouslySetInnerHTML usage',
    severity: 'high',
    recommendation: 'Sanitize HTML with DOMPurify before setting innerHTML'
  },
  { 
    pattern: /innerHTML\s*=\s*(?!.*sanitize)/gi,
    type: 'Direct innerHTML assignment',
    severity: 'high',
    recommendation: 'Use textContent or sanitize with DOMPurify'
  },
  { 
    pattern: /eval\s*\(\s*(req\.|request\.|params\.|body\.)/gi,
    type: 'eval with user input',
    severity: 'critical',
    recommendation: 'Avoid eval with user input - use safe alternatives'
  },
  { 
    pattern: /document\.write/gi,
    type: 'document.write usage',
    severity: 'high',
    recommendation: 'Use innerText or createElement instead'
  },
];

/**
 * Patterns that detect crypto issues
 */
const CRYPTO_PATTERNS: { pattern: RegExp; type: string; severity: SecuritySeverity; recommendation: string }[] = [
  { 
    pattern: /md5/gi,
    type: 'MD5 hashing',
    severity: 'medium',
    recommendation: 'Use SHA-256 or bcrypt for passwords'
  },
  { 
    pattern: /sha1/gi,
    type: 'SHA-1 hashing',
    severity: 'medium',
    recommendation: 'Use SHA-256 or bcrypt for passwords'
  },
  { 
    pattern: /crypto\.createCipher/gi,
    type: 'Deprecated crypto cipher',
    severity: 'high',
    recommendation: 'Use crypto.createCipheriv with a proper IV'
  },
  { 
    pattern: /Math\.random\(\)/gi,
    type: 'Math.random for security',
    severity: 'low',
    recommendation: 'Use crypto.randomBytes() or crypto.randomUUID() for security-sensitive randomness'
  },
];

/**
 * Patterns that detect auth issues
 */
const AUTH_PATTERNS: { pattern: RegExp; type: string; severity: SecuritySeverity; recommendation: string }[] = [
  { 
    pattern: /Authorization:\s*Basic\s+[A-Za-z0-9+/]/gi,
    type: 'Hardcoded Basic auth',
    severity: 'critical',
    recommendation: 'Use environment variables for credentials'
  },
  { 
    pattern: /localStorage\.(set|get)Item\s*\(\s*['"]token/gi,
    type: 'Token in localStorage',
    severity: 'high',
    recommendation: 'Use httpOnly cookies instead - localStorage is XSS accessible'
  },
  { 
    pattern: /\.disableCsrfProtection/gi,
    type: 'CSRF protection disabled',
    severity: 'critical',
    recommendation: 'Keep CSRF protection enabled unless you have alternative protection'
  },
  { 
    pattern: /cors\s*:\s*\{[^}]*origin:\s*['\*][^}]*\}/gi,
    type: 'Permissive CORS',
    severity: 'high',
    recommendation: 'Restrict CORS to specific trusted origins'
  },
  { 
    pattern: /secure:\s*false/gi,
    type: 'Cookie secure flag disabled',
    severity: 'high',
    recommendation: 'Enable secure flag in production for HTTPS'
  },
  { 
    pattern: /httpOnly:\s*false/gi,
    type: 'Cookie httpOnly disabled',
    severity: 'medium',
    recommendation: 'Enable httpOnly to prevent XSS access to cookies'
  },
];

/**
 * Patterns that detect insecure configurations
 */
const INSECURE_CONFIG_PATTERNS: { pattern: RegExp; type: string; severity: SecuritySeverity; recommendation: string }[] = [
  { 
    pattern: /rejectUnauthorized:\s*false/gi,
    type: 'TLS certificate validation disabled',
    severity: 'critical',
    recommendation: 'Enable certificate validation in production'
  },
  { 
    pattern: /ssl:\s*false/gi,
    type: 'SSL disabled',
    severity: 'critical',
    recommendation: 'Enable SSL/TLS in production'
  },
  { 
    pattern: /secureProtocol:\s*['\"]SSLv3['\"]/gi,
    type: 'Deprecated SSL protocol',
    severity: 'critical',
    recommendation: 'Use TLS 1.2 or higher'
  },
  { 
    pattern: /minVersion:\s*['\"]TLSv1['\"]/gi,
    type: 'Old TLS version',
    severity: 'high',
    recommendation: 'Use TLS 1.2 or higher'
  },
  { 
    pattern: /debug:\s*true/gi,
    type: 'Debug mode enabled',
    severity: 'low',
    recommendation: 'Disable debug mode in production'
  },
];

/**
 * Detect security issues in code
 */
function detectSecurityIssues(content: string): SecurityIssue[] {
  const issues: SecurityIssue[] = [];
  const lines = content.split('\n');
  
  const allPatterns = [
    ...SECRET_PATTERNS.map(p => ({ ...p, category: 'secrets' as SecurityCategory })),
    ...INJECTION_PATTERNS.map(p => ({ ...p, category: 'injection' as SecurityCategory })),
    ...CRYPTO_PATTERNS.map(p => ({ ...p, category: 'crypto' as SecurityCategory })),
    ...AUTH_PATTERNS.map(p => ({ ...p, category: 'auth' as SecurityCategory })),
    ...INSECURE_CONFIG_PATTERNS.map(p => ({ ...p, category: 'insecure_config' as SecurityCategory })),
  ];
  
  const seenTypes = new Set<string>();
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    for (const { pattern, type, severity, recommendation, category } of allPatterns) {
      if (seenTypes.has(type)) continue;
      
      if (pattern.test(line)) {
        const cleanLine = line.replace(/^[+\- ]/, '').trim();
        
        issues.push({
          id: `issue-${issues.length}`,
          category,
          severity,
          title: type,
          description: `Potential security issue detected: ${type}`,
          recommendation,
          lineStart: i + 1,
          lineEnd: i + 1,
          codeSnippet: cleanLine.substring(0, 100),
        });
        seenTypes.add(type);
      }
    }
  }
  
  return issues;
}


/**
 * Analyze code changes for security issues
 */
export function analyzeSecurityChange(
  originalContent: string,
  newContent: string
): SecurityAnalysis {
  const issues: SecurityIssue[] = [];
  
  const originalIssues = detectSecurityIssues(originalContent);
  const newIssues = detectSecurityIssues(newContent);
  
  const originalIssueTypes = new Set(originalIssues.map(i => i.title));
  for (const issue of newIssues) {
    if (!originalIssueTypes.has(issue.title)) {
      issues.push(issue);
    }
  }
  
  const criticalCount = issues.filter(i => i.severity === 'critical').length;
  const highCount = issues.filter(i => i.severity === 'high').length;
  
  let overallRisk: SecuritySeverity = 'info';
  if (criticalCount > 0) overallRisk = 'critical';
  else if (highCount > 0) overallRisk = 'high';
  else if (issues.some(i => i.severity === 'medium')) overallRisk = 'medium';
  else if (issues.some(i => i.severity === 'low')) overallRisk = 'low';
  
  let summary: string;
  if (issues.length === 0) {
    summary = 'No security issues detected';
  } else if (criticalCount > 0) {
    summary = `Critical: ${criticalCount} security issue${criticalCount > 1 ? 's' : ''}`;
  } else if (highCount > 0) {
    summary = `Warning: ${highCount} high severity issue${highCount > 1 ? 's' : ''}`;
  } else {
    summary = `${issues.length} security note${issues.length > 1 ? 's' : ''}`;
  }
  
  return {
    issues,
    hasIssues: issues.length > 0,
    criticalCount,
    highCount,
    overallRisk,
    summary,
  };
}

export function getSeverityDisplay(severity: SecuritySeverity): {
  label: string;
  color: string;
  bgColor: string;
  icon: string;
} {
  switch (severity) {
    case 'critical':
      return { label: 'Critical', color: 'text-red-400', bgColor: 'bg-red-500/10', icon: '☠️' };
    case 'high':
      return { label: 'High', color: 'text-orange-400', bgColor: 'bg-orange-500/10', icon: '🔴' };
    case 'medium':
      return { label: 'Medium', color: 'text-amber-400', bgColor: 'bg-amber-500/10', icon: '🟡' };
    case 'low':
      return { label: 'Low', color: 'text-blue-400', bgColor: 'bg-blue-500/10', icon: '🔵' };
    case 'info':
      return { label: 'Info', color: 'text-slate-400', bgColor: 'bg-slate-500/10', icon: 'ℹ️' };
  }
}

export function getCategoryDisplay(category: SecurityCategory): {
  label: string;
  color: string;
  icon: string;
} {
  switch (category) {
    case 'secrets':
      return { label: 'Secrets', color: 'text-red-400', icon: '🔐' };
    case 'injection':
      return { label: 'Injection', color: 'text-red-400', icon: '💉' };
    case 'xss':
      return { label: 'XSS', color: 'text-orange-400', icon: '⚡' };
    case 'crypto':
      return { label: 'Crypto', color: 'text-amber-400', icon: '🔒' };
    case 'auth':
      return { label: 'Auth', color: 'text-purple-400', icon: '🔑' };
    case 'sensitive_data':
      return { label: 'Data Exposure', color: 'text-yellow-400', icon: '📢' };
    case 'insecure_config':
      return { label: 'Config', color: 'text-blue-400', icon: '⚙️' };
    case 'deprecated':
      return { label: 'Deprecated', color: 'text-slate-400', icon: '⏳' };
  }
}