import * as vscode from 'vscode';
import { STORAGE_KEYS, MODELS, ModelId, ModeId, TaskType } from '../utils/constants';

export interface SessionLog {
  id: string;
  timestamp: number;
  date: string;
  model: ModelId;
  mode: ModeId;
  taskType: TaskType;
  outcome: 'success' | 'retry' | 'switched' | 'okay';
  estimatedCost: number;
  recommendedModel?: ModelId;
  followedRecommendation?: boolean;
  notes?: string;
}

export interface DailyStats {
  date: string;
  totalCost: number;
  sessionCount: number;
  modelBreakdown: Partial<Record<ModelId, number>>;
}

export class StorageManager {
  private context: vscode.ExtensionContext;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
  }

  getSessions(): SessionLog[] {
    return this.context.globalState.get<SessionLog[]>(
      STORAGE_KEYS.SESSIONS, []
    );
  }

  addSession(session: SessionLog): void {
    const sessions = this.getSessions();
    sessions.push(session);

    if (sessions.length > 500) {
      sessions.splice(0, sessions.length - 500);
    }

    this.context.globalState.update(STORAGE_KEYS.SESSIONS, sessions);
    this.updateDailyStats(session);
  }

  getSessionsForPeriod(days: number): SessionLog[] {
    const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
    return this.getSessions().filter(s => s.timestamp >= cutoff);
  }

  private updateDailyStats(session: SessionLog): void {
    const today = new Date().toISOString().split('T')[0];
    const key = `${STORAGE_KEYS.DAILY_SPEND}.${today}`;

    const existing = this.context.globalState.get<DailyStats>(key) || {
      date: today,
      totalCost: 0,
      sessionCount: 0,
      modelBreakdown: {},
    };

    const newStats: DailyStats = {
      ...existing,
      totalCost: existing.totalCost + session.estimatedCost,
      sessionCount: existing.sessionCount + 1,
      modelBreakdown: {
        ...existing.modelBreakdown,
        [session.model]: (existing.modelBreakdown[session.model] || 0) + session.estimatedCost
      }
    };

    this.context.globalState.update(key, newStats);
  }

  getDailyStats(date?: string): DailyStats {
    const targetDate = date || new Date().toISOString().split('T')[0];
    const key = `${STORAGE_KEYS.DAILY_SPEND}.${targetDate}`;
    return this.context.globalState.get<DailyStats>(key) || {
      date: targetDate,
      totalCost: 0,
      sessionCount: 0,
      modelBreakdown: {},
    };
  }

  getWeeklyStats(): DailyStats[] {
    const stats: DailyStats[] = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      stats.push(this.getDailyStats(dateStr));
    }
    return stats.reverse();
  }

  getLastTipDate(): string {
    return this.context.globalState.get<string>(
      STORAGE_KEYS.LAST_TIP_DATE, ''
    );
  }

  setLastTipDate(date: string): void {
    this.context.globalState.update(STORAGE_KEYS.LAST_TIP_DATE, date);
  }

  getTipIndex(): number {
    return this.context.globalState.get<number>(STORAGE_KEYS.TIP_INDEX, 0);
  }

  incrementTipIndex(total: number): void {
    const current = this.getTipIndex();
    this.context.globalState.update(
      STORAGE_KEYS.TIP_INDEX,
      (current + 1) % total
    );
  }

  isOnboardingDone(): boolean {
    return this.context.globalState.get<boolean>(
      STORAGE_KEYS.ONBOARDING_DONE, false
    );
  }

  markOnboardingDone(): void {
    this.context.globalState.update(STORAGE_KEYS.ONBOARDING_DONE, true);
  }

  getTotalSaved(): number {
    return this.context.globalState.get<number>(STORAGE_KEYS.TOTAL_SAVED, 0);
  }

  addSavings(amount: number): void {
    const current = this.getTotalSaved();
    this.context.globalState.update(STORAGE_KEYS.TOTAL_SAVED, current + amount);
  }

  generateWeeklyInsights(): {
    totalCost: number;
    sessionCount: number;
    topModel: string;
    opusPercentage: number;
    flashPercentage: number;
    potentialSavings: number;
    followRate: number;
    streak: number;
  } {
    const sessions = this.getSessionsForPeriod(7);

    if (sessions.length === 0) {
      return {
        totalCost: 0,
        sessionCount: 0,
        topModel: 'N/A',
        opusPercentage: 0,
        flashPercentage: 0,
        potentialSavings: 0,
        followRate: 0,
        streak: 0,
      };
    }

    const totalCost = sessions.reduce((s, x) => s + x.estimatedCost, 0);
    // Fix #5: use MODELS constants, not raw strings
    const opusSessions = sessions.filter(s => s.model === MODELS.CLAUDE_OPUS);
    const flashSessions = sessions.filter(s => s.model === MODELS.GEMINI_FLASH);
    const followed = sessions.filter(s => s.followedRecommendation === true);

    const potentialSavings = opusSessions.reduce((sum, s) => {
      if (['Quick question', 'Error fix', 'Boilerplate/template',
           'Regex pattern', 'Config file', 'Syntax lookup'].includes(s.taskType)) {
        return sum + (s.estimatedCost * 0.95);
      }
      return sum;
    }, 0);

    const modelCounts: Record<string, number> = {};
    sessions.forEach(s => {
      modelCounts[s.model] = (modelCounts[s.model] || 0) + 1;
    });
    const topModel = Object.entries(modelCounts)
      .sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';

    // Fix #4: guard against division by zero
    const sessionsWithRecommendation = sessions.filter(s => s.recommendedModel).length;
    const followRate = sessionsWithRecommendation > 0
      ? Math.round(followed.length / sessionsWithRecommendation * 100)
      : 0;

    return {
      totalCost,
      sessionCount: sessions.length,
      topModel,
      opusPercentage: Math.round(opusSessions.length / sessions.length * 100),
      flashPercentage: Math.round(flashSessions.length / sessions.length * 100),
      potentialSavings,
      followRate,
      streak: 0,
    };
  }
}
