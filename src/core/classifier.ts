import { TaskType, TASK_TYPES } from '../utils/constants';

export interface PromptAnalysis {
  taskType: TaskType;
  complexityScore: number; // 0-10, higher = more complex
  needsPlanning: boolean;
  needsOpusLevel: boolean;
  wordCount: number;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  hasCodeBlocks: boolean;
  codeLineCount: number;
  isQuestion: boolean;
  signals: string[]; // which rules fired, useful for debugging
}

interface ScoringRule {
  pattern: RegExp | ((text: string, wordCount: number) => boolean);
  score: number;
  taskType?: TaskType;
  needsPlanning?: boolean;
  needsOpus?: boolean;
  signal: string;
}

// rules that reduce the score — simple/fast tasks
// scored these by hand by testing against a few hundred real prompts
const HAIKU_RULES: ScoringRule[] = [
  {
    // starts with a question word → almost always simple
    pattern: /^(what|how|why|when|where|can|does|is|should|would|which|who)\s/i,
    score: -3,
    taskType: TASK_TYPES.QUICK_QUESTION,
    signal: 'starts-with-question-word',
  },
  {
    pattern: (text, words) => text.endsWith('?') && words < 30,
    score: -3,
    taskType: TASK_TYPES.QUICK_QUESTION,
    signal: 'short-question',
  },
  {
    pattern: /\b(error|exception|typeerror|syntaxerror|referenceerror|cannot|undefined is not|failed to|ENOENT|EADDRINUSE|404|403|500)\b/i,
    score: -2,
    taskType: TASK_TYPES.ERROR_FIX,
    signal: 'error-message',
  },
  {
    pattern: /\b(regex|regular expression|pattern to match|validate.*format)\b/i,
    score: -3,
    taskType: TASK_TYPES.REGEX,
    signal: 'regex-task',
  },
  {
    pattern: /\b(boilerplate|template|scaffold|starter|basic|hello world|getting started)\b/i,
    score: -2,
    taskType: TASK_TYPES.BOILERPLATE,
    signal: 'boilerplate',
  },
  {
    pattern: /\b(gitignore|dockerfile|docker-compose|tsconfig|eslintrc|prettierrc|makefile|\.env|yaml|toml|ini)\b/i,
    score: -3,
    taskType: TASK_TYPES.CONFIG_FILE,
    signal: 'config-file',
  },
  {
    pattern: /\b(syntax|how to write|how do you|what is the syntax|how do i declare|what does .* do)\b/i,
    score: -2,
    taskType: TASK_TYPES.SYNTAX_LOOKUP,
    signal: 'syntax-lookup',
  },
  {
    pattern: /\b(command|terminal|bash|shell|npm|pip|cargo|go get|apt|brew)\b/i,
    score: -2,
    signal: 'cli-command',
  },
  {
    pattern: /\b(convert|transform from.*to|change.*from.*to|rewrite.*in)\b/i,
    score: -1,
    signal: 'simple-conversion',
  },
  {
    pattern: (text, words) => words < 20,
    score: -3,
    signal: 'very-short-prompt',
  },
  {
    pattern: (text, words) => words < 50,
    score: -1,
    signal: 'short-prompt',
  },
];

// rules that increase the score — moderate complexity tasks
const MODERATE_RULES: ScoringRule[] = [
  {
    pattern: /\b(write|create|build|implement|develop)\s+(a\s+|an\s+|the\s+)?\w*(function|method|class|component|hook|middleware|service|module|utility|helper)\b/i,
    score: 2,
    taskType: TASK_TYPES.CODE_GENERATION,
    signal: 'code-generation',
  },
  {
    pattern: /\b(refactor|restructure|clean up|improve|simplify|reorganize|extract|decompose)\b/i,
    score: 2,
    taskType: TASK_TYPES.REFACTORING,
    needsPlanning: true,
    signal: 'refactoring',
  },
  {
    pattern: /\b(review|code review|find bugs|check for|look for issues|audit my code)\b/i,
    score: 2,
    taskType: TASK_TYPES.CODE_REVIEW,
    needsPlanning: true,
    signal: 'code-review',
  },
  {
    // "fix" alone is too ambiguous — "fix this regex" is simple, not debugging
    // require it to be near code-specific words, or use stronger signals like "not working"
    pattern: /\b(debug|not working|broken|wrong output|something wrong)\b|\bfix\b.{0,60}\b(code|function|bug|issue|behavior|logic|output|result|program|script|test|component|class|method|module)\b/i,
    score: 2,
    taskType: TASK_TYPES.DEBUGGING,
    needsPlanning: true,
    signal: 'debugging',
  },
  {
    pattern: /\b(test|jest|pytest|mocha|testing|spec|unit test|integration test|mock|stub)\b/i,
    score: 2,
    taskType: TASK_TYPES.TEST_GENERATION,
    signal: 'test-generation',
  },
  {
    pattern: /\b(explain|walk me through|how does.*work|tell me about|break down|understand)\b/i,
    score: 1,
    taskType: TASK_TYPES.EXPLANATION,
    signal: 'explanation',
  },
  {
    pattern: /\b(api|endpoint|route|rest|graphql|schema|database|sql|orm|prisma)\b/i,
    score: 1,
    signal: 'api-work',
  },
  {
    pattern: (text, words) => words > 100 && words < 300,
    score: 2,
    signal: 'medium-prompt',
  },
];

// rules that push into opus territory
const COMPLEX_RULES: ScoringRule[] = [
  {
    pattern: /\b(architect|architecture|system design|design pattern|microservice|distributed|scalab|large.?scale)\b/i,
    score: 4,
    taskType: TASK_TYPES.ARCHITECTURE,
    needsPlanning: true,
    needsOpus: true,
    signal: 'architecture',
  },
  {
    pattern: /\b(security|vulnerabilit|penetration|injection|xss|csrf|ssrf|sql injection|idor|timing attack|authentication flaw)\b/i,
    score: 4,
    taskType: TASK_TYPES.SECURITY_AUDIT,
    needsPlanning: true,
    needsOpus: true,
    signal: 'security',
  },
  {
    pattern: /\b(race condition|deadlock|memory leak|concurrent|threading|parallel|mutex|semaphore|async.*bug)\b/i,
    score: 4,
    taskType: TASK_TYPES.COMPLEX_DEBUG,
    needsPlanning: true,
    needsOpus: true,
    signal: 'complex-debugging',
  },
  {
    pattern: /\b(algorithm|time complexity|space complexity|O\(n|big.?o|dynamic programming|graph.*algorithm|data structure)\b/i,
    score: 3,
    taskType: TASK_TYPES.ALGORITHM,
    needsPlanning: true,
    needsOpus: true,
    signal: 'algorithm-design',
  },
  {
    pattern: /\b(migrat|zero.?downtime|backward compat|breaking change|legacy.*modern)\b/i,
    score: 3,
    taskType: TASK_TYPES.MIGRATION,
    needsPlanning: true,
    needsOpus: true,
    signal: 'migration',
  },
  {
    pattern: /\b(performance|bottleneck|profil|latency|p99|throughput|optimize.*scale|benchmark)\b/i,
    score: 3,
    taskType: TASK_TYPES.PERFORMANCE,
    needsPlanning: true,
    needsOpus: true,
    signal: 'performance',
  },
  {
    pattern: /\b(across.*files|multiple files|entire codebase|whole system|all.*modules|cross.*service)\b/i,
    score: 3,
    needsPlanning: true,
    needsOpus: true,
    signal: 'multi-file',
  },
  {
    pattern: (text, words) => words > 300,
    score: 2,
    needsPlanning: true,
    signal: 'very-long-prompt',
  },
];

// task types that are inherently simple — used to suppress conflicting moderate rules
const SIMPLE_TASK_TYPES: TaskType[] = [
  TASK_TYPES.QUICK_QUESTION,
  TASK_TYPES.ERROR_FIX,
  TASK_TYPES.REGEX,
  TASK_TYPES.BOILERPLATE,
  TASK_TYPES.CONFIG_FILE,
  TASK_TYPES.SYNTAX_LOOKUP,
];

export function analyzePrompt(
  text: string,
  codeBlockCount: number = 0,
  codeLineCount: number = 0,
  attachedFileCount: number = 0
): PromptAnalysis {
  const lowerText = text.toLowerCase();
  const wordCount = text.split(/\s+/).filter(w => w.length > 0).length;
  const hasCodeBlocks = codeBlockCount > 0;
  const isQuestion = /^(what|how|why|when|where|can|does|is|should|would|which|who)\b/i.test(text.trim());

  // start neutral, rules push up or down
  let score = 5;
  let detectedTaskType: TaskType = TASK_TYPES.OTHER;
  let needsPlanning = false;
  let needsOpus = false;
  const signals: string[] = [];

  for (const rule of [...HAIKU_RULES, ...MODERATE_RULES, ...COMPLEX_RULES]) {
    const matches = rule.pattern instanceof RegExp
      ? rule.pattern.test(lowerText)
      : rule.pattern(lowerText, wordCount);

    if (!matches) continue;

    // if a simple task type is already locked, don't let conflicting moderate rules
    // escalate it — e.g. "fix this regex" shouldn't trigger debugging
    const isConflictingModerate = (
      rule.score > 0 &&
      SIMPLE_TASK_TYPES.includes(detectedTaskType) &&
      rule.taskType !== undefined &&
      !SIMPLE_TASK_TYPES.includes(rule.taskType)
    );

    if (!isConflictingModerate) {
      score += rule.score;
      signals.push(rule.signal);

      if (rule.taskType && detectedTaskType === TASK_TYPES.OTHER) {
        detectedTaskType = rule.taskType;
      }
      if (rule.needsPlanning) needsPlanning = true;
      if (rule.needsOpus) needsOpus = true;
    }
  }

  // code block adjustments
  if (codeBlockCount === 0) {
    score -= 1;
  } else if (codeBlockCount >= 3) {
    score += 2;
    needsPlanning = true;
  }

  if (codeLineCount > 200) {
    score += 2;
    needsOpus = true;
    signals.push('large-code-block');
  } else if (codeLineCount > 50) {
    score += 1;
  }

  if (attachedFileCount >= 3) {
    score += 3;
    needsOpus = true;
    needsPlanning = true;
    signals.push('many-files-attached');
  } else if (attachedFileCount > 0) {
    score += 1;
  }

  score = Math.max(0, Math.min(10, score));

  // output token estimate scales with complexity
  const estimatedInputTokens = Math.ceil(text.length / 3.5 * 1.1);
  const outputMultiplier = score > 7 ? 2.5 : score > 4 ? 1.5 : 0.5;
  const estimatedOutputTokens = Math.round(estimatedInputTokens * outputMultiplier);

  return {
    taskType: detectedTaskType,
    complexityScore: score,
    needsPlanning,
    needsOpusLevel: needsOpus,
    wordCount,
    estimatedInputTokens,
    estimatedOutputTokens,
    hasCodeBlocks,
    codeLineCount,
    isQuestion,
    signals,
  };
}
