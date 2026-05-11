import * as vscode from 'vscode';
import { ModelId, ModeId, TaskType, MODELS, MODES, TASK_TYPES, MODEL_NAMES } from '../utils/constants';
import { StorageManager, SessionLog } from '../core/storage';
import { calculateCost, formatCost } from '../core/pricing';

export class SessionLogger {
  private store: StorageManager;

  constructor(store: StorageManager) {
    this.store = store;
  }

  async logSession(
    suggestedModel?: ModelId,
    suggestedMode?: ModeId,
    estimatedTokens?: number
  ): Promise<void> {
    const modelPick = await vscode.window.showQuickPick(
      [
        {
          label: '⚡ Gemini 3 Flash',
          description: 'Budget · Fastest',
          detail: 'Best for: Quick Q&A, errors, regex, boilerplate',
          value: MODELS.GEMINI_FLASH,
        },
        {
          label: '🔹 Gemini 3.1 Pro (Low)',
          description: 'Budget-Mid · Fast',
          detail: 'Best for: Standard coding tasks',
          value: MODELS.GEMINI_PRO_LOW,
        },
        {
          label: '🔶 Gemini 3.1 Pro (High)',
          description: 'Mid · Good quality',
          detail: 'Best for: Complex coding, reviews',
          value: MODELS.GEMINI_PRO_HIGH,
        },
        {
          label: '🔧 GPT-OSS 120B',
          description: 'Mid · Open source',
          detail: 'Best for: Standard tasks, privacy-sensitive code',
          value: MODELS.GPT_OSS,
        },
        {
          label: '🎯 Claude Sonnet 4.6',
          description: 'Mid-High · Best value for coding',
          detail: 'Best for: Code gen, refactoring, debugging, tests',
          value: MODELS.CLAUDE_SONNET,
        },
        {
          label: '🧠 Claude Opus 4.6',
          description: 'Premium · Most powerful',
          detail: 'Best for: Architecture, security, complex debug',
          value: MODELS.CLAUDE_OPUS,
        },
      ],
      {
        title: 'Log AI Session — Step 1/4',
        placeHolder: suggestedModel
          ? `Recommended: ${MODEL_NAMES[suggestedModel]} — Which model did you use?`
          : 'Which model did you use?',
      }
    );

    if (!modelPick) return;
    const model = (modelPick as any).value as ModelId;

    const modePick = await vscode.window.showQuickPick(
      [
        {
          label: '📋 Planning',
          description: '+35% tokens — agent plans before executing',
          detail: 'Good for: multi-step tasks, architecture, debugging',
          value: MODES.PLANNING,
        },
        {
          label: '⚡ Fast',
          description: 'Direct execution — no planning overhead',
          detail: 'Good for: simple tasks, clear instructions',
          value: MODES.FAST,
        },
      ],
      {
        title: 'Log AI Session — Step 2/4',
        placeHolder: 'Which mode did you use?',
      }
    );

    if (!modePick) return;
    const mode = (modePick as any).value as ModeId;

    const taskPick = await vscode.window.showQuickPick(
      [
        { label: '❓ Quick question', value: TASK_TYPES.QUICK_QUESTION },
        { label: '🔧 Error fix', value: TASK_TYPES.ERROR_FIX },
        { label: '📝 Boilerplate/template', value: TASK_TYPES.BOILERPLATE },
        { label: '🔍 Regex pattern', value: TASK_TYPES.REGEX },
        { label: '⚙️ Config file', value: TASK_TYPES.CONFIG_FILE },
        { label: '📖 Syntax lookup', value: TASK_TYPES.SYNTAX_LOOKUP },
        { label: '💻 Code generation', value: TASK_TYPES.CODE_GENERATION },
        { label: '🔄 Refactoring', value: TASK_TYPES.REFACTORING },
        { label: '👀 Code review', value: TASK_TYPES.CODE_REVIEW },
        { label: '🐛 Debugging', value: TASK_TYPES.DEBUGGING },
        { label: '🧪 Test generation', value: TASK_TYPES.TEST_GENERATION },
        { label: '📚 Explanation', value: TASK_TYPES.EXPLANATION },
        { label: '🏗️ Architecture design', value: TASK_TYPES.ARCHITECTURE },
        { label: '🔒 Security audit', value: TASK_TYPES.SECURITY_AUDIT },
        { label: '🔀 Migration planning', value: TASK_TYPES.MIGRATION },
        { label: '⚡ Performance optimization', value: TASK_TYPES.PERFORMANCE },
        { label: '🧮 Algorithm design', value: TASK_TYPES.ALGORITHM },
        { label: '❓ Other', value: TASK_TYPES.OTHER },
      ],
      {
        title: 'Log AI Session — Step 3/4',
        placeHolder: 'What type of task was this?',
      }
    );

    if (!taskPick) return;
    const taskType = (taskPick as any).value as TaskType;

    const outcomePick = await vscode.window.showQuickPick(
      [
        { label: '✅ Great — got exactly what I needed', value: 'success' },
        { label: '🔄 Had to regenerate a few times', value: 'retry' },
        { label: '🔀 Switched to a different model', value: 'switched' },
        { label: '🤷 Okay but not great', value: 'okay' },
      ],
      {
        title: 'Log AI Session — Step 4/4',
        placeHolder: 'How did it go?',
      }
    );

    if (!outcomePick) return;
    const outcome = (outcomePick as any).value as 'success' | 'retry' | 'switched' | 'okay';

    const tokens = estimatedTokens || 1000;
    const cost = calculateCost(model, mode, tokens, Math.round(tokens * 1.2));

    const followedRecommendation = suggestedModel
      ? model === suggestedModel && mode === suggestedMode
      : undefined;

    const session: SessionLog = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      date: new Date().toISOString().split('T')[0],
      model,
      mode,
      taskType,
      outcome,
      estimatedCost: cost.totalCost,
      recommendedModel: suggestedModel,
      followedRecommendation,
    };

    this.store.addSession(session);

    let msg = `✅ Session logged! Estimated cost: ${cost.formattedTotal}`;

    if (suggestedModel && model !== suggestedModel) {
      // User ignored recommendation — show what they missed
      const suggestedCostInfo = calculateCost(
        suggestedModel,
        suggestedMode || MODES.FAST,
        tokens,
        Math.round(tokens * 1.2)
      );
      const missedSavings = Math.max(0, cost.totalCost - suggestedCostInfo.totalCost);
      msg = `Logged! You used ${MODEL_NAMES[model]} but ${MODEL_NAMES[suggestedModel]} was recommended.` +
            (missedSavings > 0 ? ` Potential savings: ${formatCost(missedSavings)}.` : '');
    } else if (suggestedModel && model === suggestedModel) {
      // Fix #6: user followed the recommendation — record how much they saved vs Opus+Planning
      const opusBaselineCost = calculateCost(
        MODELS.CLAUDE_OPUS,
        MODES.PLANNING,
        tokens,
        Math.round(tokens * 1.2)
      ).totalCost;
      const actualSavings = Math.max(0, opusBaselineCost - cost.totalCost);
      if (actualSavings > 0) {
        this.store.addSavings(actualSavings);
        msg = `✅ Session logged! Saved ~${formatCost(actualSavings)} vs. Opus+Planning. Cost: ${cost.formattedTotal}`;
      }
    }

    vscode.window.showInformationMessage(msg);
  }
}
