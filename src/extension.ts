import * as vscode from 'vscode';
import { StorageManager } from './core/storage';
import { analyzePrompt } from './core/classifier';
import { getRecommendation } from './core/recommender';
import { compareAllModels, formatCost } from './core/pricing';
import { countTokens, countCodeBlockTokens } from './core/tokenizer';
import { MODELS, MODES, MODEL_NAMES } from './utils/constants';
import { StatusBarManager } from './features/status-bar';
import { SessionLogger } from './features/session-logger';
import { DailyTipsManager } from './features/daily-tips';
import { DashboardWebview } from './ui/webviews/dashboard';
import { PromptHelperWebview } from './ui/webviews/prompt-helper';

export function activate(context: vscode.ExtensionContext) {
  console.log('Token Intelligence is now active');

  const store = new StorageManager(context);
  const statusBar = new StatusBarManager(context, store);
  const sessionLogger = new SessionLogger(store);
  const dailyTips = new DailyTipsManager(store);
  const dashboard = new DashboardWebview(store, context.extensionUri);
  const promptHelper = new PromptHelperWebview(context.extensionUri);

  if (!store.isOnboardingDone()) {
    setTimeout(() => {
      vscode.window.showInformationMessage(
        '👋 Token Intelligence is active! Stop wasting tokens on expensive models.',
        'Open Getting Started Guide',
        'Maybe Later'
      ).then(selection => {
        if (selection === 'Open Getting Started Guide') {
          vscode.commands.executeCommand('tokenIntel.showOnboarding');
          store.markOnboardingDone();
        }
      });
    }, 2000);
  }

  setTimeout(() => {
    dailyTips.checkAndShowDailyTip();
  }, 3000);

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.analyzeSelection', async () => {
      const editor = vscode.window.activeTextEditor;
      let text = '';

      if (editor) {
        const selection = editor.document.getText(editor.selection);
        text = selection || editor.document.getText();
      }

      if (!text.trim()) {
        const input = await vscode.window.showInputBox({
          prompt: 'Paste your prompt or question to analyze',
          placeHolder: 'e.g., Fix this error: TypeError: Cannot read properties of undefined',
        });
        if (!input) return;
        text = input;
      }

      promptHelper.show(text);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.optimizePaste', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.selection.isEmpty) {
        vscode.window.showWarningMessage(
          'Select code to optimize before using this command.'
        );
        return;
      }

      const selectedText = editor.document.getText(editor.selection);
      const tokens = countTokens(selectedText);
      const { codeLineCount } = countCodeBlockTokens(selectedText);
      const lines = selectedText.split('\n').length;

      const flashCost = formatCost(
        (tokens / 1_000_000) * 0.075
      );
      const opusCost = formatCost(
        (tokens / 1_000_000) * 15.00
      );

      const items: vscode.QuickPickItem[] = [
        {
          label: '📋 Copy selection to clipboard',
          description: `${tokens.toLocaleString()} tokens · ${lines} lines`,
          detail: `Flash: ${flashCost} · Opus: ${opusCost}`,
        },
        {
          label: '🔍 Open in Prompt Analyzer',
          description: 'Get model recommendation + full cost breakdown',
          detail: 'Analyzes complexity and suggests best model + mode',
        },
        {
          label: '💡 Token Education',
          description: 'Is this too much to paste?',
          detail: tokens > 2000
            ? `⚠️ ${tokens} tokens is large. Consider pasting only the relevant function.`
            : `✅ ${tokens} tokens is reasonable to paste.`,
        },
      ];

      const pick = await vscode.window.showQuickPick(items, {
        title: `Code Optimizer — ${tokens.toLocaleString()} tokens selected`,
        placeHolder: 'What would you like to do?',
      });

      if (pick?.label.includes('clipboard')) {
        await vscode.env.clipboard.writeText(selectedText);
        vscode.window.showInformationMessage(
          `✅ Copied! ${tokens.toLocaleString()} tokens · Flash: ${flashCost} · Opus: ${opusCost}`
        );
      } else if (pick?.label.includes('Analyzer')) {
        promptHelper.show(selectedText);
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.preparePrompt', () => {
      const editor = vscode.window.activeTextEditor;
      const selection = editor?.document.getText(editor.selection) || '';
      promptHelper.show(selection);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.logSession', () => {
      sessionLogger.logSession();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.showDashboard', () => {
      dashboard.show();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.showCalculator', async () => {
      const inputStr = await vscode.window.showInputBox({
        prompt: 'How many input tokens? (paste your prompt length)',
        placeHolder: 'e.g., 1000',
        value: '1000',
      });
      if (!inputStr) return;

      const input = parseInt(inputStr) || 1000;
      const output = Math.round(input * 1.5);

      const comparisons = compareAllModels(
        input, output, MODELS.GEMINI_FLASH, MODES.FAST
      );

      const items = comparisons.map(c => ({
        label: `${c.emoji} ${c.modelName} + ${c.mode}`,
        description: c.cost.formattedTotal,
        detail: `${c.tier} · ${c.relativeCost}x cheapest${c.isRecommended ? ' ← RECOMMENDED' : ''}`,
      }));

      await vscode.window.showQuickPick(items, {
        title: `Cost Calculator — ${input.toLocaleString()} input + ${output.toLocaleString()} output tokens`,
        placeHolder: 'All model costs — select to dismiss',
      });
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.showOnboarding', () => {
      showOnboardingPanel(context);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.setBudget', async () => {
      const config = vscode.workspace.getConfiguration('tokenIntel');
      const current = config.get<number>('dailyBudget', 5.00);

      const result = await vscode.window.showInputBox({
        prompt: 'Set daily budget (USD). Enter 0 to disable.',
        placeHolder: 'e.g., 5.00',
        value: current.toString(),
        validateInput: (val) => {
          const n = parseFloat(val);
          if (isNaN(n) || n < 0) return 'Please enter a valid number';
          return null;
        },
      });

      if (result !== undefined) {
        await config.update(
          'dailyBudget',
          parseFloat(result),
          vscode.ConfigurationTarget.Global
        );
        vscode.window.showInformationMessage(
          parseFloat(result) > 0
            ? `✅ Daily budget set to $${parseFloat(result).toFixed(2)}`
            : '✅ Daily budget disabled'
        );
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.estimateContext', async () => {
      const msgStr = await vscode.window.showInputBox({
        prompt: 'How many messages in your current conversation?',
        placeHolder: 'e.g., 10',
        value: '10',
      });

      if (!msgStr) return;
      const msgCount = parseInt(msgStr) || 10;
      const avgTokensPerMsg = 500;
      const totalContext = Math.round(msgCount * avgTokensPerMsg * (msgCount / 2));

      const flashCost = formatCost((totalContext / 1_000_000) * 0.075);
      const opusCost = formatCost((totalContext / 1_000_000) * 15.00);

      const message = [
        `📊 Conversation #${msgCount} Context Estimate`,
        ``,
        `Context tokens being sent: ~${totalContext.toLocaleString()}`,
        ``,
        `Cost per message (just context):`,
        `  ⚡ Flash: ${flashCost}`,
        `  🧠 Opus: ${opusCost}`,
        ``,
        msgCount >= 15
          ? `⚠️ Your conversation is getting long. Consider starting fresh if you've changed topics.`
          : `✅ Conversation length is reasonable.`,
      ].join('\n');

      vscode.window.showInformationMessage(message, 'Got it');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tokenIntel.whichModel', async () => {
      const input = await vscode.window.showInputBox({
        prompt: 'Describe what you want to do (or paste your prompt)',
        placeHolder: 'e.g., write unit tests for my auth service',
      });

      if (!input) return;

      const { codeBlockCount, codeLineCount } = countCodeBlockTokens(input);
      const analysis = analyzePrompt(input, codeBlockCount, codeLineCount);
      const rec = getRecommendation(analysis);

      vscode.window.showInformationMessage(
        `${rec.headline}\n${rec.reason}\n💰 ${rec.savingsVsOpus}`,
        'Open Full Analysis',
        'Got it'
      ).then(sel => {
        if (sel === 'Open Full Analysis') {
          promptHelper.show(input);
        }
      });
    })
  );
}

function showOnboardingPanel(context: vscode.ExtensionContext): void {
  const panel = vscode.window.createWebviewPanel(
    'tokenIntelOnboarding',
    '🚀 Token Intelligence — Getting Started',
    vscode.ViewColumn.One,
    { enableScripts: true }
  );

  panel.webview.html = getOnboardingHtml();
}

function getOnboardingHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Getting Started</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: var(--vscode-font-family);
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
      max-width: 700px;
      margin: 0 auto;
      padding: 40px 20px;
      font-size: 14px;
      line-height: 1.6;
    }

    .hero { text-align: center; margin-bottom: 40px; }
    .hero h1 { font-size: 28px; margin-bottom: 8px; }
    .hero p { opacity: 0.8; font-size: 15px; }

    .step {
      background: var(--vscode-sideBar-background);
      border: 1px solid var(--vscode-widget-border);
      border-radius: 8px;
      padding: 20px 24px;
      margin-bottom: 16px;
    }

    .step-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }

    .step-number {
      width: 28px;
      height: 28px;
      background: var(--vscode-textLink-foreground);
      color: white;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: bold;
      font-size: 13px;
      flex-shrink: 0;
    }

    .step h2 { font-size: 15px; }
    .step p { opacity: 0.85; font-size: 13px; margin-bottom: 8px; }

    .model-grid {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 10px;
      margin: 12px 0;
    }

    .model-card {
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-widget-border);
      border-radius: 6px;
      padding: 10px;
      font-size: 12px;
    }

    .model-card .emoji { font-size: 18px; margin-bottom: 4px; }
    .model-card .name { font-weight: bold; margin-bottom: 2px; }
    .model-card .uses { opacity: 0.75; }

    .shortcut {
      display: inline-block;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-widget-border);
      border-radius: 3px;
      padding: 2px 6px;
      font-family: monospace;
      font-size: 12px;
    }

    .cost-table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 10px 0; }
    .cost-table td { padding: 6px 10px; border-bottom: 1px solid var(--vscode-widget-border); }
    .cost-table .cheap { color: #5cb85c; }
    .cost-table .expensive { color: #d9534f; }

    button {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      border-radius: 4px;
      padding: 8px 16px;
      cursor: pointer;
      font-size: 13px;
      font-family: inherit;
    }

    button:hover { background: var(--vscode-button-hoverBackground); }
  </style>
</head>
<body>
  <div class="hero">
    <div style="font-size: 48px; margin-bottom: 12px;">🎯</div>
    <h1>Token Intelligence</h1>
    <p>Stop burning money on the wrong AI model.<br>
    The right model saves 40-95% per request — with identical results.</p>
  </div>

  <!-- STEP 1: The Problem -->
  <div class="step">
    <div class="step-header">
      <div class="step-number">1</div>
      <h2>The 40x Problem</h2>
    </div>
    <p>Antigravity has 6 models. Using the wrong one is costing you real money:</p>
    <table class="cost-table">
      <tr>
        <td>⚡ Gemini Flash + Fast</td>
        <td class="cheap">$0.0003</td>
        <td>→ "What does map() return?"</td>
      </tr>
      <tr>
        <td>🎯 Claude Sonnet + Planning</td>
        <td style="color: #f0ad4e;">$0.012</td>
        <td>→ Refactor this component</td>
      </tr>
      <tr>
        <td>🧠 Claude Opus + Planning</td>
        <td class="expensive">$0.042</td>
        <td>→ Architecture design only</td>
      </tr>
    </table>
    <p>The same simple question costs <strong>140x more on Opus than Flash</strong>. For identical answers.</p>
  </div>

  <!-- STEP 2: Model Guide -->
  <div class="step">
    <div class="step-header">
      <div class="step-number">2</div>
      <h2>The Right Model for Every Task</h2>
    </div>
    <div class="model-grid">
      <div class="model-card">
        <div class="emoji">⚡</div>
        <div class="name">Gemini Flash</div>
        <div class="uses">Quick Q&A · Errors · Regex · Boilerplate · Config files · Syntax</div>
      </div>
      <div class="model-card">
        <div class="emoji">🎯</div>
        <div class="name">Claude Sonnet</div>
        <div class="uses">Code gen · Refactoring · Review · Debug · Tests · APIs</div>
      </div>
      <div class="model-card">
        <div class="emoji">🧠</div>
        <div class="name">Claude Opus</div>
        <div class="uses">Architecture · Security · Complex debug · Algorithms · Migration</div>
      </div>
    </div>
    <p>Target split: <strong>45% Flash · 35% Sonnet · 15% Opus</strong></p>
  </div>

  <!-- STEP 3: Key Shortcuts -->
  <div class="step">
    <div class="step-header">
      <div class="step-number">3</div>
      <h2>Three Commands to Remember</h2>
    </div>
    <p style="margin-bottom: 10px;">
      <span class="shortcut">Ctrl+Shift+A</span> — Select code/text → Analyze → Get model recommendation
    </p>
    <p style="margin-bottom: 10px;">
      <span class="shortcut">Ctrl+Shift+L</span> — After a chat session → Log which model you used → Build your analytics
    </p>
    <p>
      <span class="shortcut">Ctrl+Shift+Q</span> → "Which Model Should I Use?" → Type your task → Get instant recommendation
    </p>
  </div>

  <!-- STEP 4: Thinking Tokens Warning -->
  <div class="step">
    <div class="step-header">
      <div class="step-number">4</div>
      <h2>⚠️ The Hidden Thinking Tax</h2>
    </div>
    <p>Claude Sonnet and Opus have "(Thinking)" mode. These models generate <strong>hidden reasoning tokens</strong> that are billed as output tokens — but you never see them.</p>
    <p style="margin-top: 8px;">On a simple question, <strong>70% of your bill could be invisible thinking tokens</strong>. For simple tasks, Gemini Flash has zero thinking overhead.</p>
  </div>

  <!-- CTA -->
  <div style="text-align: center; padding: 20px;">
    <p style="opacity: 0.7; margin-bottom: 12px; font-size: 13px;">
      You're all set! The extension is running in the background.<br>
      Check the status bar for live token counts.
    </p>
  </div>
</body>
</html>`;
}

export function deactivate() {}
