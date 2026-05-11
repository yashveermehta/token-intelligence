import {
  ModelId,
  ModeId,
  MODELS,
  MODES,
  TASK_TYPES,
  TaskType,
} from '../utils/constants';
import { PromptAnalysis } from './classifier';
import { calculateSavingsPercentage, formatCost, calculateCost } from './pricing';

export interface Recommendation {
  model: ModelId;
  mode: ModeId;
  confidence: number;
  headline: string;
  reason: string;
  tip: string;
  savingsVsOpus: string;
  savingsPercentageVsOpus: number;
  costEstimate: string;
  alternativeModel?: ModelId;
  alternativeMode?: ModeId;
  alternativeReason?: string;
  warningMessage?: string;
}

// TODO: track recommendation accuracy over time once we have enough session data
export function getRecommendation(
  analysis: PromptAnalysis,
  currentModel?: ModelId,
  currentMode?: ModeId
): Recommendation {
  const { complexityScore, needsPlanning, needsOpusLevel, taskType } = analysis;

  let model: ModelId;
  let mode: ModeId;
  let confidence: number;
  let headline: string;
  let reason: string;
  let tip: string;
  let warning: string | undefined;
  let altModel: ModelId | undefined;
  let altMode: ModeId | undefined;
  let altReason: string | undefined;

  if (complexityScore <= 3) {
    model = MODELS.GEMINI_FLASH;
    mode = MODES.FAST;
    confidence = 0.90;
    headline = `⚡ Use Gemini 3 Flash + Fast`;
    reason = getSimpleReason(taskType, analysis);
    tip = `Flash answers ${getTaskTypeLabel(taskType)} identically to Opus. No "thinking" overhead.`;

    if (currentModel === MODELS.CLAUDE_OPUS) {
      const x = getSavingsMultiplierVsFlash(analysis.estimatedInputTokens, analysis.estimatedOutputTokens);
      warning = `⚠️ You're on Opus. That's ${x}x more expensive for this task.`;
    }
    altModel = MODELS.GEMINI_PRO_LOW;
    altMode = MODES.FAST;
    altReason = 'Step up if Flash misses something';

  } else if (complexityScore <= 6) {
    if (taskType === TASK_TYPES.CODE_REVIEW || needsPlanning) {
      model = MODELS.CLAUDE_SONNET;
      mode = MODES.PLANNING;
      confidence = 0.82;
    } else {
      model = MODELS.CLAUDE_SONNET;
      mode = MODES.FAST;
      confidence = 0.80;
    }

    headline = `🎯 Use Claude Sonnet 4.6 + ${mode}`;
    reason = getModerateReason(taskType, analysis);
    tip = needsPlanning
      ? `Planning mode helps Sonnet think through the steps. ⚠️ Thinking tokens are billed separately.`
      : `Fast mode is enough here — saves 35% vs Planning.`;

    altModel = MODELS.GEMINI_PRO_HIGH;
    altMode = mode;
    altReason = 'Google alternative — worth trying';

    if (currentModel === MODELS.CLAUDE_OPUS) {
      const pct = calculateSavingsPercentage(
        MODELS.CLAUDE_OPUS, currentMode || MODES.PLANNING,
        model, mode,
        analysis.estimatedInputTokens, analysis.estimatedOutputTokens
      );
      warning = `💡 Sonnet handles ${getTaskTypeLabel(taskType)} as well as Opus. Save ${pct}%.`;
    }

  } else {
    if (needsOpusLevel || complexityScore >= 8) {
      model = MODELS.CLAUDE_OPUS;
      mode = MODES.PLANNING;
      confidence = 0.88;
      headline = `🧠 Use Claude Opus 4.6 + Planning`;
      reason = getComplexReason(taskType, analysis);
      tip = `Genuinely complex. Opus's reasoning is worth the cost. Keep your prompt specific to limit thinking tokens.`;
      warning = `🔴 Opus + Planning + Thinking = highest cost tier. Justified here, but be precise.`;
    } else {
      // borderline — try sonnet first
      model = MODELS.CLAUDE_SONNET;
      mode = MODES.PLANNING;
      confidence = 0.70;
      headline = `🎯 Try Sonnet First, Upgrade if Needed`;
      reason = `Moderately complex. Sonnet with Planning handles most of these at ~20% of Opus cost.`;
      tip = `Try Sonnet first. If the answer falls short, escalate to Opus.`;
      altModel = MODELS.CLAUDE_OPUS;
      altMode = MODES.PLANNING;
      altReason = 'Upgrade if Sonnet falls short';
    }
  }

  const opusCost = calculateCost(
    MODELS.CLAUDE_OPUS, MODES.PLANNING,
    analysis.estimatedInputTokens, analysis.estimatedOutputTokens
  ).totalCost;

  const myCost = calculateCost(
    model, mode,
    analysis.estimatedInputTokens, analysis.estimatedOutputTokens
  ).totalCost;

  const savingsPct = opusCost > 0 ? Math.round((1 - myCost / opusCost) * 100) : 0;

  return {
    model, mode, confidence, headline, reason, tip,
    savingsVsOpus: savingsPct > 0 ? `Save ~${savingsPct}% vs Opus+Planning` : 'Already optimal',
    savingsPercentageVsOpus: savingsPct,
    costEstimate: formatCost(myCost),
    alternativeModel: altModel,
    alternativeMode: altMode,
    alternativeReason: altReason,
    warningMessage: warning,
  };
}

function getSimpleReason(taskType: TaskType, analysis: PromptAnalysis): string {
  const map: Partial<Record<TaskType, string>> = {
    [TASK_TYPES.QUICK_QUESTION]: `Factual question — all models give the same answer. Flash is fastest and cheapest.`,
    [TASK_TYPES.ERROR_FIX]: `Common error. Flash fixes this instantly — it's seen this pattern thousands of times.`,
    [TASK_TYPES.REGEX]: `Regex is deterministic. Flash gets it right just as well as Opus.`,
    [TASK_TYPES.BOILERPLATE]: `Boilerplate follows standard patterns. Every model produces the same output.`,
    [TASK_TYPES.CONFIG_FILE]: `Config files are templates. Flash handles these perfectly.`,
    [TASK_TYPES.SYNTAX_LOOKUP]: `One correct answer, and Flash knows it.`,
  };
  return map[taskType] || `Low complexity (${analysis.complexityScore}/10). Flash gives identical results for tasks like this.`;
}

function getModerateReason(taskType: TaskType, analysis: PromptAnalysis): string {
  const map: Partial<Record<TaskType, string>> = {
    [TASK_TYPES.CODE_GENERATION]: `Needs good pattern knowledge. Sonnet handles this well with proper structure.`,
    [TASK_TYPES.REFACTORING]: `Requires understanding code structure. Sonnet's reasoning is sufficient.`,
    [TASK_TYPES.CODE_REVIEW]: `Sonnet catches 90%+ of the same issues as Opus at 20% of the cost.`,
    [TASK_TYPES.DEBUGGING]: `Standard debugging — Sonnet follows the logic chain well. Use Opus for race conditions or multi-file bugs.`,
    [TASK_TYPES.TEST_GENERATION]: `Sonnet with Planning produces thorough tests including edge cases.`,
    [TASK_TYPES.EXPLANATION]: `Sonnet gives clear, well-organized technical explanations.`,
  };
  return map[taskType] || `Moderate complexity (${analysis.complexityScore}/10). Sonnet is the sweet spot here.`;
}

function getComplexReason(taskType: TaskType, analysis: PromptAnalysis): string {
  const map: Partial<Record<TaskType, string>> = {
    [TASK_TYPES.ARCHITECTURE]: `Architecture decisions have long-term consequences. Opus reasons about tradeoffs and failure modes that Sonnet misses.`,
    [TASK_TYPES.SECURITY_AUDIT]: `Security audits need deep pattern recognition for subtle flaws. Opus catches what Sonnet misses.`,
    [TASK_TYPES.COMPLEX_DEBUG]: `Race conditions and memory leaks need Opus's full system mental model.`,
    [TASK_TYPES.ALGORITHM]: `Novel algorithm design. This is where Opus actually earns its cost.`,
    [TASK_TYPES.MIGRATION]: `Migration planning requires reasoning across the full system with breaking change awareness.`,
  };
  return map[taskType] || `High complexity (${analysis.complexityScore}/10). Opus's deeper reasoning is genuinely needed here.`;
}

function getTaskTypeLabel(taskType: TaskType): string {
  const map: Partial<Record<TaskType, string>> = {
    [TASK_TYPES.QUICK_QUESTION]: 'quick questions',
    [TASK_TYPES.ERROR_FIX]: 'error fixes',
    [TASK_TYPES.REGEX]: 'regex patterns',
    [TASK_TYPES.BOILERPLATE]: 'boilerplate code',
    [TASK_TYPES.CONFIG_FILE]: 'config files',
    [TASK_TYPES.SYNTAX_LOOKUP]: 'syntax lookups',
  };
  return map[taskType] || 'this task type';
}

function getSavingsMultiplierVsFlash(inputTokens: number, outputTokens: number): number {
  const opusCost = calculateCost(MODELS.CLAUDE_OPUS, MODES.PLANNING, inputTokens, outputTokens).totalCost;
  const flashCost = calculateCost(MODELS.GEMINI_FLASH, MODES.FAST, inputTokens, outputTokens).totalCost;
  return flashCost > 0 ? Math.round(opusCost / flashCost) : 1;
}
