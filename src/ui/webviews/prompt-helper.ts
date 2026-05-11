import * as vscode from 'vscode';
import { analyzePrompt } from '../../core/classifier';
import { getRecommendation } from '../../core/recommender';
import { compareAllModels } from '../../core/pricing';
import { countTokens, countCodeBlockTokens } from '../../core/tokenizer';

export class PromptHelperWebview {
  private panel: vscode.WebviewPanel | undefined;
  private extensionUri: vscode.Uri;

  constructor(extensionUri: vscode.Uri) {
    this.extensionUri = extensionUri;
  }

  show(initialText?: string): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Beside);
    } else {
      this.panel = vscode.window.createWebviewPanel(
        'tokenIntelPromptHelper',
        '🎯 Prepare Prompt',
        vscode.ViewColumn.Beside,
        { enableScripts: true }
      );

      this.panel.onDidDispose(() => {
        this.panel = undefined;
      });

      this.panel.webview.onDidReceiveMessage(msg => {
        this.handleMessage(msg);
      });
    }

    this.panel.webview.html = this.getHtml(initialText || '');
  }

  private handleMessage(msg: any): void {
    if (msg.type === 'analyze') {
      const text = msg.text as string;
      const { codeBlockCount, codeLineCount } = countCodeBlockTokens(text);
      const analysis = analyzePrompt(text, codeBlockCount, codeLineCount);
      const recommendation = getRecommendation(analysis);
      const comparisons = compareAllModels(
        analysis.estimatedInputTokens,
        analysis.estimatedOutputTokens,
        recommendation.model,
        recommendation.mode
      );
      const tokens = countTokens(text);

      this.panel?.webview.postMessage({
        type: 'analysisResult',
        tokens,
        analysis,
        recommendation,
        comparisons,
      });
    }

    if (msg.type === 'copyToClipboard') {
      vscode.env.clipboard.writeText(msg.text);
      vscode.window.showInformationMessage('✅ Copied to clipboard!');
    }

    if (msg.type === 'logSession') {
      vscode.commands.executeCommand('tokenIntel.logSession');
    }
  }

  private escapeHtml(unsafe: string) {
    return unsafe
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
 }

  private getHtml(initialText: string): string {
    const escapedText = this.escapeHtml(initialText);
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Prepare Prompt</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: var(--vscode-font-family);
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
      padding: 16px;
      font-size: 13px;
    }

    h1 { font-size: 16px; margin-bottom: 16px; }
    h3 { font-size: 12px; opacity: 0.7; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px; }

    textarea {
      width: 100%;
      height: 160px;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border);
      border-radius: 4px;
      padding: 10px;
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      resize: vertical;
      outline: none;
      margin-bottom: 8px;
    }

    textarea:focus { border-color: var(--vscode-focusBorder); }

    button {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      border-radius: 4px;
      padding: 8px 14px;
      cursor: pointer;
      font-size: 12px;
      font-family: inherit;
    }

    button:hover { background: var(--vscode-button-hoverBackground); }

    button.secondary {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }

    .section { margin-bottom: 16px; }

    .result-card {
      background: var(--vscode-sideBar-background);
      border: 1px solid var(--vscode-widget-border);
      border-radius: 6px;
      padding: 14px;
      margin-bottom: 10px;
    }

    .result-card.recommended {
      border-color: var(--vscode-textLink-foreground);
      border-width: 2px;
    }

    .headline { font-size: 15px; font-weight: bold; margin-bottom: 6px; }
    .reason { font-size: 12px; opacity: 0.85; margin-bottom: 6px; }
    .tip { font-size: 11px; opacity: 0.7; font-style: italic; }

    .warning {
      background: rgba(240,173,78,0.1);
      border: 1px solid rgba(240,173,78,0.3);
      border-radius: 4px;
      padding: 8px 10px;
      font-size: 11px;
      margin-top: 8px;
      color: #f0ad4e;
    }

    .savings { color: #5cb85c; font-weight: bold; font-size: 13px; }

    .comparison-table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .comparison-table td { padding: 5px 8px; border-bottom: 1px solid var(--vscode-widget-border); }
    .comparison-table .recommended-row { background: rgba(var(--vscode-textLink-foreground), 0.1); font-weight: bold; }

    .token-info {
      display: flex;
      gap: 12px;
      font-size: 11px;
      opacity: 0.7;
      margin-bottom: 10px;
    }

    .token-badge {
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
      padding: 2px 6px;
      border-radius: 3px;
      font-weight: bold;
    }

    .complexity-bar {
      height: 6px;
      background: var(--vscode-widget-border);
      border-radius: 3px;
      overflow: hidden;
      margin: 6px 0;
    }

    .complexity-fill {
      height: 100%;
      border-radius: 3px;
    }

    .hidden { display: none; }

    .actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }

    #result { display: none; }
    #loading { display: none; opacity: 0.6; font-size: 12px; padding: 8px 0; }
  </style>
</head>
<body>
  <h1>🎯 Prepare Prompt for AI</h1>

  <div class="section">
    <h3>Your Prompt</h3>
    <textarea
      id="promptInput"
      placeholder="Paste your prompt or question here...

Examples:
• What does Array.map() return?
• Fix this TypeError: Cannot read properties of undefined
• Write a React hook for infinite scrolling
• Design the architecture for a real-time notification system"
    >${escapedText}</textarea>
    <div class="token-info">
      <span>Tokens: <span class="token-badge" id="liveTokenCount">0</span></span>
      <span>Words: <span id="liveWordCount">0</span></span>
      <span>Characters: <span id="liveCharCount">0</span></span>
    </div>
    <button id="analyzeBtn">🔍 Analyze Prompt</button>
  </div>

  <div id="loading">⏳ Analyzing...</div>

  <div id="result">
    <div class="section">
      <h3>Recommendation</h3>
      <div class="result-card recommended">
        <div class="headline" id="recHeadline"></div>
        <div class="reason" id="recReason"></div>
        <div class="tip" id="recTip"></div>
        <div class="warning" id="recWarning" style="display:none"></div>
        <div style="margin-top: 10px; display: flex; justify-content: space-between; align-items: center;">
          <span class="savings" id="recSavings"></span>
          <span style="font-size: 11px; opacity: 0.7;">Est. cost: <strong id="recCost"></strong></span>
        </div>
      </div>
    </div>

    <div class="section">
      <h3>Analysis</h3>
      <div class="result-card">
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <span>Task type: <strong id="taskType"></strong></span>
          <span>Complexity: <strong id="complexityScore"></strong>/10</span>
        </div>
        <div class="complexity-bar">
          <div class="complexity-fill" id="complexityFill"></div>
        </div>
        <div style="font-size: 11px; opacity: 0.6;" id="signalsList"></div>
      </div>
    </div>

    <div class="section">
      <h3>All Models Cost Comparison</h3>
      <div class="result-card">
        <table class="comparison-table" id="comparisonTable">
          <thead>
            <tr>
              <td><strong>Model</strong></td>
              <td><strong>Mode</strong></td>
              <td><strong>Cost</strong></td>
              <td><strong>vs Cheapest</strong></td>
            </tr>
          </thead>
          <tbody id="comparisonBody"></tbody>
        </table>
        <div style="font-size: 10px; opacity: 0.5; margin-top: 6px;">
          * Includes estimated thinking tokens for Claude models
        </div>
      </div>
    </div>

    <div class="section">
      <div class="actions">
        <button id="copyBtn">📋 Copy Prompt to Clipboard</button>
        <button class="secondary" id="logBtn">📊 Log This Session</button>
      </div>
    </div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();
    const input = document.getElementById('promptInput');
    const analyzeBtn = document.getElementById('analyzeBtn');
    const result = document.getElementById('result');
    const loading = document.getElementById('loading');

    function updateLiveCount() {
      const text = input.value;
      const chars = text.length;
      const words = text.trim().split(/\\s+/).filter(w => w).length;
      const tokens = Math.ceil(chars / 3.5 * 1.1);
      document.getElementById('liveTokenCount').textContent = tokens;
      document.getElementById('liveWordCount').textContent = words;
      document.getElementById('liveCharCount').textContent = chars;
    }

    input.addEventListener('input', updateLiveCount);

    analyzeBtn.addEventListener('click', () => {
      const text = input.value.trim();
      if (!text) {
        alert('Please enter a prompt first.');
        return;
      }
      loading.style.display = 'block';
      result.style.display = 'none';
      vscode.postMessage({ type: 'analyze', text });
    });

    document.getElementById('copyBtn').addEventListener('click', () => {
      vscode.postMessage({ type: 'copyToClipboard', text: input.value });
    });

    document.getElementById('logBtn').addEventListener('click', () => {
      vscode.postMessage({ type: 'logSession' });
    });

    window.addEventListener('message', event => {
      const msg = event.data;

      if (msg.type === 'analysisResult') {
        loading.style.display = 'none';
        result.style.display = 'block';

        const { tokens, analysis, recommendation, comparisons } = msg;

        document.getElementById('recHeadline').textContent = recommendation.headline;
        document.getElementById('recReason').textContent = recommendation.reason;
        document.getElementById('recTip').textContent = '💡 ' + recommendation.tip;
        document.getElementById('recSavings').textContent = recommendation.savingsVsOpus;
        document.getElementById('recCost').textContent = recommendation.costEstimate;

        const warningEl = document.getElementById('recWarning');
        if (recommendation.warningMessage) {
          warningEl.textContent = recommendation.warningMessage;
          warningEl.style.display = 'block';
        } else {
          warningEl.style.display = 'none';
        }

        document.getElementById('taskType').textContent = analysis.taskType;
        document.getElementById('complexityScore').textContent = analysis.complexityScore;
        
        const fill = document.getElementById('complexityFill');
        const pct = analysis.complexityScore * 10;
        fill.style.width = pct + '%';
        fill.style.background = pct < 40 ? '#5cb85c' : pct < 70 ? '#f0ad4e' : '#d9534f';

        document.getElementById('signalsList').textContent =
          'Signals: ' + (analysis.signals.join(', ') || 'none detected');

        const tbody = document.getElementById('comparisonBody');
        tbody.innerHTML = comparisons.map(c => {
          const isRec = c.isRecommended;
          return \`<tr class="\${isRec ? 'recommended-row' : ''}">
            <td>\${c.emoji} \${c.modelName} \${isRec ? '← Recommended' : ''}</td>
            <td>\${c.mode}</td>
            <td>\${c.cost.formattedTotal}</td>
            <td>\${c.relativeCost}x</td>
          </tr>\`;
        }).join('');
      }
    });

    updateLiveCount();

    if (input.value.trim()) {
      setTimeout(() => analyzeBtn.click(), 300);
    }
  </script>
</body>
</html>`;
  }
}
