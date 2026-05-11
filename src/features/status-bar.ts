import * as vscode from 'vscode';
import { countTokens, formatTokenCount } from '../core/tokenizer';
import { calculateCost, formatCost } from '../core/pricing';
import { MODELS, MODES } from '../utils/constants';
import { StorageManager } from '../core/storage';

export class StatusBarManager {
  private tokenItem: vscode.StatusBarItem;
  private dailyItem: vscode.StatusBarItem;
  private store: StorageManager;
  private updateTimeout: NodeJS.Timeout | null = null;

  constructor(context: vscode.ExtensionContext, store: StorageManager) {
    this.store = store;

    this.tokenItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      1000
    );
    this.tokenItem.command = 'tokenIntel.analyzeSelection';
    this.tokenItem.name = 'Token Counter';

    this.dailyItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      999
    );
    this.dailyItem.command = 'tokenIntel.showDashboard';
    this.dailyItem.name = 'Daily Spend';

    context.subscriptions.push(this.tokenItem, this.dailyItem);

    this.updateTokenItem('');
    this.updateDailyItem();

    context.subscriptions.push(
      vscode.window.onDidChangeTextEditorSelection(e => {
        const selection = e.textEditor.document.getText(e.textEditor.selection);
        // Fix #7: avoid counting tokens for the whole file if it's very large (>200k chars)
        const doc = e.textEditor.document;
        const rawDoc = doc.getText();
        const fallback = !selection && rawDoc.length < 200_000 ? rawDoc : selection;
        this.debouncedUpdateTokenItem(fallback);
      }),
      vscode.window.onDidChangeActiveTextEditor(editor => {
        if (editor) {
          const selection = editor.document.getText(editor.selection);
          const fallback = !selection && editor.document.getText().length < 200_000
            ? editor.document.getText()
            : selection;
          this.debouncedUpdateTokenItem(fallback);
        }
      })
    );
  }

  private debouncedUpdateTokenItem(text: string): void {
    if (this.updateTimeout) {
      clearTimeout(this.updateTimeout);
    }
    this.updateTimeout = setTimeout(() => {
      this.updateTokenItem(text);
    }, 100);
  }

  private updateTokenItem(text: string): void {
    const config = vscode.workspace.getConfiguration('tokenIntel');
    if (!config.get<boolean>('showStatusBar', true)) {
      this.tokenItem.hide();
      return;
    }

    const tokens = countTokens(text);
    const hasSelection = !!vscode.window.activeTextEditor?.selection &&
      !vscode.window.activeTextEditor.selection.isEmpty;

    if (tokens === 0) {
      this.tokenItem.text = `$(dashboard) Token Intelligence`;
      this.tokenItem.tooltip = 'Click to analyze or select text to count tokens';
      this.tokenItem.backgroundColor = undefined;
      this.tokenItem.show();
      return;
    }

    const flashCost = calculateCost(
      MODELS.GEMINI_FLASH, MODES.FAST, tokens, Math.round(tokens * 0.5)
    );
    const opusCost = calculateCost(
      MODELS.CLAUDE_OPUS, MODES.PLANNING, tokens, Math.round(tokens * 0.5)
    );

    const label = hasSelection ? 'selected' : 'file';

    this.tokenItem.text = `$(dashboard) ${formatTokenCount(tokens)} tkn`;

    if (tokens > 50000) {
      this.tokenItem.backgroundColor = new vscode.ThemeColor(
        'statusBarItem.errorBackground'
      );
    } else if (tokens > 20000) {
      this.tokenItem.backgroundColor = new vscode.ThemeColor(
        'statusBarItem.warningBackground'
      );
    } else {
      this.tokenItem.backgroundColor = undefined;
    }

    const tooltip = new vscode.MarkdownString(
      `**📊 Token Count (${label})**\n\n` +
      `| | |\n` +
      `|---|---|\n` +
      `| Tokens | ${tokens.toLocaleString()} |\n` +
      `| Chars | ${text.length.toLocaleString()} |\n\n` +
      `**💰 Cost if this is your prompt:**\n\n` +
      `| Model + Mode | Cost |\n` +
      `|---|---|\n` +
      `| ⚡ Flash + Fast | ${flashCost.formattedTotal} |\n` +
      `| 🧠 Opus + Planning | ${opusCost.formattedTotal} |\n\n` +
      `*Click to analyze and get model recommendation*`
    );
    tooltip.isTrusted = true;
    this.tokenItem.tooltip = tooltip;
    this.tokenItem.show();
  }

  updateDailyItem(): void {
    const stats = this.store.getDailyStats();
    const config = vscode.workspace.getConfiguration('tokenIntel');
    const budget = config.get<number>('dailyBudget', 5.00);
    const percentage = budget > 0 ? (stats.totalCost / budget) * 100 : 0;

    this.dailyItem.text = `$(credit-card) ${formatCost(stats.totalCost)} today`;

    if (percentage >= 90) {
      this.dailyItem.backgroundColor = new vscode.ThemeColor(
        'statusBarItem.errorBackground'
      );
    } else if (percentage >= 70) {
      this.dailyItem.backgroundColor = new vscode.ThemeColor(
        'statusBarItem.warningBackground'
      );
    } else {
      this.dailyItem.backgroundColor = undefined;
    }

    const tooltip = new vscode.MarkdownString(
      `**📈 Today's Usage**\n\n` +
      `Sessions: ${stats.sessionCount}\n` +
      `Spent: ${formatCost(stats.totalCost)}\n` +
      `Budget: ${formatCost(budget)}\n` +
      `Used: ${Math.round(percentage)}%\n\n` +
      `*Click to open dashboard*`
    );
    tooltip.isTrusted = true;
    this.dailyItem.tooltip = tooltip;
    this.dailyItem.show();
  }
}
