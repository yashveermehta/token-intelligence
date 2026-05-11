// prices as of April 2026 — update here if they drift
// all values are per 1M tokens in USD

export const EXTENSION_ID = 'tokenIntel';

export const MODELS = {
  GEMINI_FLASH: 'gemini-3-flash',
  GEMINI_PRO_LOW: 'gemini-3.1-pro-low',
  GEMINI_PRO_HIGH: 'gemini-3.1-pro-high',
  CLAUDE_SONNET: 'claude-sonnet-4.6',
  CLAUDE_OPUS: 'claude-opus-4.6',
  GPT_OSS: 'gpt-oss-120b',
} as const;

export type ModelId = typeof MODELS[keyof typeof MODELS];

export const PRICING: Record<ModelId, {
  input: number;
  output: number;
  // claude models generate hidden "thinking" tokens billed as output
  hasThinking: boolean;
  thinkingMultiplier: number;
}> = {
  [MODELS.GEMINI_FLASH]: {
    input: 0.075,
    output: 0.30,
    hasThinking: false,
    thinkingMultiplier: 1,
  },
  [MODELS.GEMINI_PRO_LOW]: {
    input: 0.35,
    output: 1.05,
    hasThinking: false,
    thinkingMultiplier: 1,
  },
  [MODELS.GEMINI_PRO_HIGH]: {
    input: 1.25,
    output: 5.00,
    hasThinking: false,
    thinkingMultiplier: 1,
  },
  [MODELS.CLAUDE_SONNET]: {
    input: 3.00,
    output: 15.00,
    hasThinking: true,
    thinkingMultiplier: 3.5, // rough guess — thinking tends to be ~3.5x the output length
  },
  [MODELS.CLAUDE_OPUS]: {
    input: 15.00,
    output: 75.00,
    hasThinking: true,
    thinkingMultiplier: 4.0,
  },
  [MODELS.GPT_OSS]: {
    input: 0.90,
    output: 0.90,
    hasThinking: false,
    thinkingMultiplier: 1,
  },
};

export const MODEL_NAMES: Record<ModelId, string> = {
  [MODELS.GEMINI_FLASH]: 'Gemini 3 Flash',
  [MODELS.GEMINI_PRO_LOW]: 'Gemini 3.1 Pro (Low)',
  [MODELS.GEMINI_PRO_HIGH]: 'Gemini 3.1 Pro (High)',
  [MODELS.CLAUDE_SONNET]: 'Claude Sonnet 4.6',
  [MODELS.CLAUDE_OPUS]: 'Claude Opus 4.6',
  [MODELS.GPT_OSS]: 'GPT-OSS 120B',
};

export const MODEL_TIER: Record<ModelId, 'budget' | 'mid' | 'premium'> = {
  [MODELS.GEMINI_FLASH]: 'budget',
  [MODELS.GEMINI_PRO_LOW]: 'budget',
  [MODELS.GPT_OSS]: 'mid',
  [MODELS.GEMINI_PRO_HIGH]: 'mid',
  [MODELS.CLAUDE_SONNET]: 'mid',
  [MODELS.CLAUDE_OPUS]: 'premium',
};

export const MODES = {
  PLANNING: 'Planning',
  FAST: 'Fast',
} as const;

export type ModeId = typeof MODES[keyof typeof MODES];

// planning mode makes the agent write a plan before executing — costs ~35% more input tokens
export const MODE_OVERHEAD: Record<ModeId, number> = {
  [MODES.PLANNING]: 1.35,
  [MODES.FAST]: 1.0,
};

export const TASK_TYPES = {
  QUICK_QUESTION: 'Quick question',
  ERROR_FIX: 'Error fix',
  BOILERPLATE: 'Boilerplate/template',
  REGEX: 'Regex pattern',
  CONFIG_FILE: 'Config file',
  SYNTAX_LOOKUP: 'Syntax lookup',
  CODE_GENERATION: 'Code generation',
  REFACTORING: 'Refactoring',
  CODE_REVIEW: 'Code review',
  DEBUGGING: 'Debugging',
  TEST_GENERATION: 'Test generation',
  EXPLANATION: 'Explanation',
  ARCHITECTURE: 'Architecture design',
  SECURITY_AUDIT: 'Security audit',
  COMPLEX_DEBUG: 'Complex debugging',
  MIGRATION: 'Migration planning',
  PERFORMANCE: 'Performance optimization',
  ALGORITHM: 'Algorithm design',
  OTHER: 'Other',
} as const;

export type TaskType = typeof TASK_TYPES[keyof typeof TASK_TYPES];

export const STORAGE_KEYS = {
  SESSIONS: 'tokenIntel.sessions',
  DAILY_SPEND: 'tokenIntel.dailySpend',
  WEEKLY_SPEND: 'tokenIntel.weeklySpend',
  LAST_TIP_DATE: 'tokenIntel.lastTipDate',
  TIP_INDEX: 'tokenIntel.tipIndex',
  ONBOARDING_DONE: 'tokenIntel.onboardingDone',
  TOTAL_SAVED: 'tokenIntel.totalSaved',
} as const;
