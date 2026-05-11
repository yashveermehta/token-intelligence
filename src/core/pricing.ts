import {
  ModelId,
  ModeId,
  PRICING,
  MODE_OVERHEAD,
  MODELS,
  MODES,
  MODEL_NAMES,
} from '../utils/constants';

export interface CostBreakdown {
  inputCost: number;
  outputCost: number;
  thinkingCost: number; // only non-zero for claude models
  modeOverhead: number;
  totalCost: number;
  formattedTotal: string;
}

export interface ModelCostComparison {
  model: ModelId;
  modelName: string;
  mode: ModeId;
  cost: CostBreakdown;
  relativeCost: number; // multiple of cheapest option
  tier: string;
  emoji: string;
  isRecommended?: boolean;
}

export function calculateCost(
  model: ModelId,
  mode: ModeId,
  inputTokens: number,
  outputTokens: number
): CostBreakdown {
  const pricing = PRICING[model];
  const modeMultiplier = MODE_OVERHEAD[mode];

  // planning mode inflates the input token count
  const effectiveInput = Math.round(inputTokens * modeMultiplier);

  const inputCost = (effectiveInput / 1_000_000) * pricing.input;
  const outputCost = (outputTokens / 1_000_000) * pricing.output;

  // thinking tokens are billed on top of regular output
  // we estimate them as a multiple of the output length
  let thinkingCost = 0;
  if (pricing.hasThinking) {
    const thinkingTokens = Math.round(outputTokens * pricing.thinkingMultiplier);
    thinkingCost = (thinkingTokens / 1_000_000) * pricing.output;
  }

  const modeOverhead = inputCost * (modeMultiplier - 1);
  const totalCost = inputCost + outputCost + thinkingCost;

  return {
    inputCost,
    outputCost,
    thinkingCost,
    modeOverhead,
    totalCost,
    formattedTotal: formatCost(totalCost),
  };
}

// builds the full comparison table shown in the prompt helper
export function compareAllModels(
  inputTokens: number,
  outputTokens: number,
  recommendedModel: ModelId,
  recommendedMode: ModeId
): ModelCostComparison[] {
  const combinations: Array<{ model: ModelId; mode: ModeId }> = [
    { model: MODELS.GEMINI_FLASH, mode: MODES.FAST },
    { model: MODELS.GEMINI_FLASH, mode: MODES.PLANNING },
    { model: MODELS.GEMINI_PRO_LOW, mode: MODES.FAST },
    { model: MODELS.GPT_OSS, mode: MODES.FAST },
    { model: MODELS.GEMINI_PRO_HIGH, mode: MODES.FAST },
    { model: MODELS.GEMINI_PRO_HIGH, mode: MODES.PLANNING },
    { model: MODELS.CLAUDE_SONNET, mode: MODES.FAST },
    { model: MODELS.CLAUDE_SONNET, mode: MODES.PLANNING },
    { model: MODELS.CLAUDE_OPUS, mode: MODES.FAST },
    { model: MODELS.CLAUDE_OPUS, mode: MODES.PLANNING },
  ];

  // flash fast is always the cheapest baseline
  const cheapest = calculateCost(MODELS.GEMINI_FLASH, MODES.FAST, inputTokens, outputTokens).totalCost;

  return combinations.map(({ model, mode }) => {
    const cost = calculateCost(model, mode, inputTokens, outputTokens);
    const relativeCost = cheapest > 0 ? Math.round(cost.totalCost / cheapest) : 1;

    return {
      model,
      modelName: MODEL_NAMES[model],
      mode,
      cost,
      relativeCost,
      tier: getTierRating(model, mode),
      emoji: getModelEmoji(model),
      isRecommended: model === recommendedModel && mode === recommendedMode,
    };
  });
}

export function calculateSavingsPercentage(
  fromModel: ModelId,
  fromMode: ModeId,
  toModel: ModelId,
  toMode: ModeId,
  inputTokens: number,
  outputTokens: number
): number {
  const fromCost = calculateCost(fromModel, fromMode, inputTokens, outputTokens).totalCost;
  const toCost = calculateCost(toModel, toMode, inputTokens, outputTokens).totalCost;

  if (fromCost <= toCost) return 0;
  return Math.round((1 - toCost / fromCost) * 100);
}

export function formatCost(cost: number): string {
  if (cost < 0.0001) return '<$0.0001';
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  if (cost < 1) return `$${cost.toFixed(3)}`;
  return `$${cost.toFixed(2)}`;
}

// dot rating — green = cheap, red = expensive
function getTierRating(model: ModelId, mode: ModeId): string {
  const ratings: Partial<Record<string, string>> = {
    [`${MODELS.GEMINI_FLASH}-${MODES.FAST}`]: '🟢🟢🟢🟢🟢',
    [`${MODELS.GEMINI_FLASH}-${MODES.PLANNING}`]: '🟢🟢🟢🟢⚪',
    [`${MODELS.GEMINI_PRO_LOW}-${MODES.FAST}`]: '🟢🟢🟢⚪⚪',
    [`${MODELS.GPT_OSS}-${MODES.FAST}`]: '🟢🟢🟢⚪⚪',
    [`${MODELS.GEMINI_PRO_HIGH}-${MODES.FAST}`]: '🟡🟡🟡⚪⚪',
    [`${MODELS.GEMINI_PRO_HIGH}-${MODES.PLANNING}`]: '🟡🟡🟡🟡⚪',
    [`${MODELS.CLAUDE_SONNET}-${MODES.FAST}`]: '🟠🟠🟠⚪⚪',
    [`${MODELS.CLAUDE_SONNET}-${MODES.PLANNING}`]: '🟠🟠🟠🟠⚪',
    [`${MODELS.CLAUDE_OPUS}-${MODES.FAST}`]: '🔴🔴🔴🔴⚪',
    [`${MODELS.CLAUDE_OPUS}-${MODES.PLANNING}`]: '🔴🔴🔴🔴🔴',
  };
  return ratings[`${model}-${mode}`] || '⚪⚪⚪⚪⚪';
}

function getModelEmoji(model: ModelId): string {
  const map: Record<ModelId, string> = {
    [MODELS.GEMINI_FLASH]: '⚡',
    [MODELS.GEMINI_PRO_LOW]: '🔹',
    [MODELS.GEMINI_PRO_HIGH]: '🔶',
    [MODELS.CLAUDE_SONNET]: '🎯',
    [MODELS.CLAUDE_OPUS]: '🧠',
    [MODELS.GPT_OSS]: '🔧',
  };
  return map[model] || '⚪';
}
