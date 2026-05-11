import * as vscode from 'vscode';
import { StorageManager } from '../../core/storage';
import { formatCost } from '../../core/pricing';
import { MODEL_NAMES, ModelId } from '../../utils/constants';

export class DashboardWebview {
  private panel: vscode.WebviewPanel | undefined;
  private store: StorageManager;
  private extensionUri: vscode.Uri;

  constructor(store: StorageManager, extensionUri: vscode.Uri) {
    this.store = store;
    this.extensionUri = extensionUri;
  }

  show(): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.One);
      return;
    }

    this.panel = vscode.window.createWebviewPanel(
      'tokenIntelDashboard',
      '📊 Token Intelligence',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
      }
    );

    this.panel.onDidDispose(() => {
      this.panel = undefined;
    });

    this.panel.webview.onDidReceiveMessage(msg => {
      if (msg.type === 'logSession') {
        vscode.commands.executeCommand('tokenIntel.logSession');
      }
    });

    this.render();
  }

  private render(): void {
    if (!this.panel) return;

    const insights = this.store.generateWeeklyInsights();
    const weeklyStats = this.store.getWeeklyStats();
    const todayStats = this.store.getDailyStats();
    const sessions = this.store.getSessionsForPeriod(7);

    const modelDist: Record<string, number> = {};
    sessions.forEach(s => {
      const name = MODEL_NAMES[s.model as ModelId] || s.model;
      modelDist[name] = (modelDist[name] || 0) + 1;
    });

    const taskDist: Record<string, number> = {};
    sessions.forEach(s => {
      taskDist[s.taskType] = (taskDist[s.taskType] || 0) + 1;
    });

    const config = vscode.workspace.getConfiguration('tokenIntel');
    const dailyBudget = config.get<number>('dailyBudget', 5.00);
    const budgetUsed = dailyBudget > 0
      ? Math.round((todayStats.totalCost / dailyBudget) * 100)
      : 0;

    this.panel.webview.html = this.getHtml({
      insights,
      weeklyStats,
      todayStats,
      modelDist,
      taskDist,
      dailyBudget,
      budgetUsed,
      totalSaved: this.store.getTotalSaved(),
    });
  }

  private getHtml(data: any): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Token Intelligence Dashboard</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    
    body {
      font-family: var(--vscode-font-family);
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
      padding: 20px;
      font-size: 13px;
      line-height: 1.5;
    }

    h1 { font-size: 20px; margin-bottom: 20px; opacity: 0.9; display: flex; justify-content: space-between; align-items: center; }
    h2 { font-size: 14px; margin-bottom: 12px; opacity: 0.8; text-transform: uppercase; letter-spacing: 0.05em; }
    h3 { font-size: 13px; margin-bottom: 8px; }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 20px;
    }

    .card {
      background: var(--vscode-sideBar-background);
      border: 1px solid var(--vscode-widget-border);
      border-radius: 8px;
      padding: 16px;
    }

    .card .value {
      font-size: 24px;
      font-weight: bold;
      color: var(--vscode-textLink-foreground);
      margin-bottom: 4px;
    }

    .card .label {
      font-size: 11px;
      opacity: 0.7;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .card.warning .value { color: #f0ad4e; }
    .card.danger .value { color: #d9534f; }
    .card.success .value { color: #5cb85c; }

    .insight {
      background: var(--vscode-sideBar-background);
      border: 1px solid var(--vscode-widget-border);
      border-left: 3px solid var(--vscode-textLink-foreground);
      border-radius: 4px;
      padding: 12px 16px;
      margin-bottom: 10px;
    }

    .insight.warning { border-left-color: #f0ad4e; }
    .insight.danger { border-left-color: #d9534f; }
    .insight.success { border-left-color: #5cb85c; }

    .insight-title { font-weight: bold; margin-bottom: 4px; }
    .insight-body { opacity: 0.85; font-size: 12px; }

    .chart-container { margin-bottom: 20px; }

    .bar-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
      font-size: 12px;
    }

    .bar-label { width: 160px; flex-shrink: 0; opacity: 0.85; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bar-track { flex: 1; height: 8px; background: var(--vscode-widget-border); border-radius: 4px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 4px; transition: width 0.5s ease; }
    .bar-value { width: 40px; text-align: right; opacity: 0.7; }

    .bar-fill.budget { background: #5cb85c; }
    .bar-fill.mid { background: #f0ad4e; }
    .bar-fill.premium { background: #d9534f; }
    .bar-fill.data { background: var(--vscode-textLink-foreground); }

    .section { margin-bottom: 28px; }

    .daily-bar {
      display: flex;
      gap: 4px;
      align-items: flex-end;
      height: 60px;
      margin-bottom: 8px;
    }

    .day-bar {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }

    .day-bar-fill {
      width: 100%;
      background: var(--vscode-textLink-foreground);
      border-radius: 2px 2px 0 0;
      opacity: 0.8;
      min-height: 2px;
    }

    .day-bar-label {
      font-size: 9px;
      opacity: 0.6;
    }

    .budget-bar-track {
      height: 8px;
      background: var(--vscode-widget-border);
      border-radius: 4px;
      overflow: hidden;
      margin-bottom: 6px;
    }

    .budget-bar-fill {
      height: 100%;
      border-radius: 4px;
      background: ${data.budgetUsed >= 90 ? '#d9534f' : data.budgetUsed >= 70 ? '#f0ad4e' : '#5cb85c'};
      width: ${Math.min(data.budgetUsed, 100)}%;
    }

    .empty-state {
      text-align: center;
      padding: 40px;
      opacity: 0.5;
    }

    button {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      border-radius: 4px;
      padding: 6px 12px;
      cursor: pointer;
      font-size: 12px;
      font-family: inherit;
    }

    button:hover { background: var(--vscode-button-hoverBackground); }
    button.primary { font-weight: bold; }
  </style>
</head>
<body>
  <h1>
    <span>📊 Token Intelligence</span>
    <button class="primary" id="logBtn">Log Session</button>
  </h1>

  <div class="section">
    <h2>Today</h2>
    <div class="grid">
      <div class="card">
        <div class="value">${formatCost(data.todayStats.totalCost)}</div>
        <div class="label">Estimated Spend</div>
      </div>
      <div class="card">
        <div class="value">${data.todayStats.sessionCount}</div>
        <div class="label">Sessions Logged</div>
      </div>
      <div class="card ${data.budgetUsed >= 90 ? 'danger' : data.budgetUsed >= 70 ? 'warning' : ''}">
        <div class="value">${data.budgetUsed}%</div>
        <div class="label">Daily Budget Used</div>
      </div>
      <div class="card success">
        <div class="value">${formatCost(data.totalSaved)}</div>
        <div class="label">Total Saved (All Time)</div>
      </div>
    </div>

    <div class="budget-bar-track">
      <div class="budget-bar-fill"></div>
    </div>
    <div style="font-size:11px; opacity:0.7;">
      ${formatCost(data.todayStats.totalCost)} of ${formatCost(data.dailyBudget)} daily budget
    </div>
  </div>

  <div class="section">
    <h2>This Week</h2>
    
    ${data.insights.sessionCount === 0 ? `
      <div class="empty-state">
        <div style="font-size: 32px; margin-bottom: 12px;">📊</div>
        <div>No sessions logged yet this week.</div>
        <div style="margin-top: 8px; font-size: 12px;">
          Use the <strong>Log Session</strong> button above to track your AI chat usage.
        </div>
      </div>
    ` : `
      <div class="grid">
        <div class="card">
          <div class="value">${formatCost(data.insights.totalCost)}</div>
          <div class="label">Total Spend</div>
        </div>
        <div class="card">
          <div class="value">${data.insights.sessionCount}</div>
          <div class="label">Sessions</div>
        </div>
        <div class="card ${data.insights.opusPercentage > 50 ? 'warning' : ''}">
          <div class="value">${data.insights.opusPercentage}%</div>
          <div class="label">Opus Usage</div>
        </div>
        <div class="card success">
          <div class="value">${formatCost(data.insights.potentialSavings)}</div>
          <div class="label">Potential Savings</div>
        </div>
      </div>

      <div class="chart-container">
        <h3>Daily Spend (7 days)</h3>
        <div class="daily-bar">
          ${data.weeklyStats.map((day: any) => {
            const maxCost = Math.max(...data.weeklyStats.map((d: any) => d.totalCost), 0.01);
            const heightPct = Math.max((day.totalCost / maxCost) * 100, 2);
            const dayLabel = new Date(day.date).toLocaleDateString('en', { weekday: 'short' });
            return `
              <div class="day-bar">
                <div class="day-bar-fill" style="height: ${heightPct}%; max-height: 48px;"
                     title="${formatCost(day.totalCost)}"></div>
                <div class="day-bar-label">${dayLabel}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="chart-container">
        <h3>Model Distribution</h3>
        ${Object.entries(data.modelDist)
          .sort((a: any, b: any) => b[1] - a[1])
          .map(([name, count]: any) => {
            const total = Object.values(data.modelDist).reduce((s: any, v: any) => s + v, 0);
            const pct = Math.round((count / total) * 100);
            const isExpensive = name.includes('Opus');
            const isCheap = name.includes('Flash') || name.includes('Low');
            const barClass = isExpensive ? 'premium' : isCheap ? 'budget' : 'mid';
            return `
              <div class="bar-row">
                <div class="bar-label">${name}</div>
                <div class="bar-track">
                  <div class="bar-fill ${barClass}" style="width: ${pct}%"></div>
                </div>
                <div class="bar-value">${pct}%</div>
              </div>
            `;
          }).join('')}
      </div>
    `}
  </div>

  <div class="section">
    <h2>Insights</h2>

    ${data.insights.opusPercentage > 60 ? `
      <div class="insight danger">
        <div class="insight-title">🔥 High Opus Usage — ${data.insights.opusPercentage}% of sessions</div>
        <div class="insight-body">
          Many of these might have worked with Gemini Flash or Sonnet.
          Potential weekly savings: <strong>${formatCost(data.insights.potentialSavings)}</strong>.
          Try running simple tasks on Flash first.
        </div>
      </div>
    ` : ''}

    ${data.insights.flashPercentage < 15 ? `
      <div class="insight warning">
        <div class="insight-title">💡 You're Barely Using Flash</div>
        <div class="insight-body">
          Gemini Flash handles quick questions, error fixes, boilerplate, and syntax lookups
          identically to Opus at 1/40th the cost. Try it for simple tasks.
        </div>
      </div>
    ` : ''}

    ${data.insights.potentialSavings > 1 ? `
      <div class="insight warning">
        <div class="insight-title">💰 ${formatCost(data.insights.potentialSavings)} potential savings this week</div>
        <div class="insight-body">
          Based on your session history, you could have saved this by routing
          simple tasks to cheaper models. Use <strong>Ctrl+Shift+A</strong> to
          analyze before sending.
        </div>
      </div>
    ` : ''}

    ${data.insights.sessionCount > 5 && data.insights.opusPercentage < 30 ? `
      <div class="insight success">
        <div class="insight-title">📈 Great model distribution this week!</div>
        <div class="insight-body">
          Only ${data.insights.opusPercentage}% Opus usage. You're making smart choices.
          Keep it up!
        </div>
      </div>
    ` : ''}

    <div class="insight">
      <div class="insight-title">💡 Daily Reminder</div>
      <div class="insight-body">
        Log sessions with the top button to improve your insights.
        Analyze selections with <strong>Ctrl+Shift+A</strong> before sending to chat.
      </div>
    </div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();
    document.getElementById('logBtn').addEventListener('click', () => {
      vscode.postMessage({ type: 'logSession' });
    });
  </script>
</body>
</html>`;
  }
}
