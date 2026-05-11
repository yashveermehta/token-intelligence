import * as vscode from 'vscode';
import { StorageManager } from '../core/storage';

const TIPS: Array<{ title: string; body: string; action?: string; command?: string }> = [
  {
    title: '⚡ Gemini Flash for quick questions',
    body: 'Flash answers factual questions, error lookups, and syntax questions identically to Opus at 1/40th the cost. Try it next time you have a quick question.',
  },
  {
    title: '🧠 The hidden thinking tax',
    body: 'Claude Sonnet and Opus have "(Thinking)" which generates invisible tokens billed as output. On a simple question, 70% of your cost could be thinking tokens you never see.',
  },
  {
    title: '📜 Context grows every message',
    body: 'Every message re-sends the entire conversation history. Message 10 costs 10x more input than message 1. Start fresh conversations when you change topics.',
  },
  {
    title: '📋 Planning mode costs 35% more',
    body: 'Planning mode makes the AI generate a plan before acting. Great for complex tasks, wasteful for simple ones. Use Fast mode for clear, simple instructions.',
  },
  {
    title: '🔴 The Opus overkill problem',
    body: 'Using Opus for "what does Array.map() do?" costs 40x more than Gemini Flash for the exact same answer. Reserve Opus for architecture, security audits, and complex multi-file debugging.',
  },
  {
    title: '✂️ Paste less code',
    body: 'Before pasting a 200-line file, select just the relevant function (20 lines). You save 90% of input tokens and often get a more focused answer. Use Ctrl+Shift+A to analyze first.',
  },
  {
    title: '🎯 Claude Sonnet is your daily driver',
    body: 'For code generation, refactoring, debugging, and tests — Sonnet matches Opus quality at 20% of the cost. Save Opus for genuinely hard problems.',
  },
  {
    title: '🔒 GPT-OSS for sensitive code',
    body: 'If you\'re working with proprietary code that shouldn\'t leave your infrastructure, GPT-OSS 120B may be self-hosted by Antigravity. Good for privacy-sensitive tasks.',
  },
  {
    title: '📊 Log your sessions',
    body: 'Press Ctrl+Shift+L after each AI chat to log which model you used and how it went. Over time, you\'ll see exactly where your money is going.',
  },
  {
    title: '🧪 New models need testing',
    body: 'Gemini 3.1 Pro (High) and (Low) are marked "New" in Antigravity. Try them on non-critical tasks first and compare results with Claude Sonnet.',
  },
  {
    title: '🔄 Regenerating costs the same',
    body: 'Each time you hit regenerate, you re-send the entire context. 5 regenerations = 5x the cost. Instead, edit your prompt to be more specific — it\'s usually more effective.',
  },
  {
    title: '📈 The right split: 45% / 35% / 15%',
    body: 'Optimal model split: 45% Flash (simple tasks), 35% Sonnet (coding), 15% Opus (complex). If you\'re at 80% Opus, you\'re likely overspending by 3-5x.',
  },
  {
    title: '💡 Analyze before you send',
    body: 'Select text in your editor and press Ctrl+Shift+A to analyze it before sending to chat. See the model recommendation and cost breakdown before spending tokens.',
  },
  {
    title: '🔀 Topic shift = new conversation',
    body: 'When you switch topics in a chat, all previous context is still being sent with every message. Starting a new chat reduces waste significantly.',
  },
];

export class DailyTipsManager {
  private store: StorageManager;

  constructor(store: StorageManager) {
    this.store = store;
  }

  checkAndShowDailyTip(): void {
    const config = vscode.workspace.getConfiguration('tokenIntel');
    if (!config.get<boolean>('showDailyTips', true)) return;

    const today = new Date().toISOString().split('T')[0];
    const lastTipDate = this.store.getLastTipDate();

    if (lastTipDate === today) return;

    this.store.setLastTipDate(today);
    const tipIndex = this.store.getTipIndex();
    const tip = TIPS[tipIndex % TIPS.length];
    this.store.incrementTipIndex(TIPS.length);

    const actions: string[] = ['Got it'];
    if (tip.command) actions.push(tip.action || 'Learn More');
    actions.push('Disable Tips');

    vscode.window.showInformationMessage(
      `💡 Token Intelligence: ${tip.title}\n${tip.body}`,
      ...actions
    ).then(selection => {
      if (selection === 'Disable Tips') {
        vscode.workspace.getConfiguration('tokenIntel')
          .update('showDailyTips', false, vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(
          'Daily tips disabled. Re-enable in Settings → Token Intelligence.'
        );
      } else if (selection === tip.action && tip.command) {
        vscode.commands.executeCommand(tip.command);
      }
    });
  }
}
