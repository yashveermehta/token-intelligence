# Token Intelligence — VS Code Extension

Stop burning money on the wrong AI model.

---

I built this because I kept watching myself (and everyone around me) use Claude Opus for things like "what does Array.map() return?" — a question that costs 40x more than Gemini Flash and gets the exact same answer. After a particularly painful month of API bills, I decided to build something that actually helps.

## What it does

Token Intelligence sits in your status bar and watches what you're doing. When you're about to send a prompt to an AI model, it analyzes the complexity and tells you:

- which model is actually appropriate (not just "use the best one")
- what it'll cost across all 6 models in Antigravity
- how much you're wasting if you use Opus for simple tasks

It also tracks your usage over time so you can see exactly where your money is going.

## The core insight

Antigravity has 6 models at wildly different price points:

| Model | Cost per 1M tokens | Good for |
|---|---|---|
| Gemini 3 Flash | $0.075 input | Quick questions, errors, regex, boilerplate |
| Gemini 3.1 Pro Low | $0.35 input | Standard coding |
| GPT-OSS 120B | $0.90 input | Standard tasks, private code |
| Gemini 3.1 Pro High | $1.25 input | Complex coding |
| Claude Sonnet 4.6 | $3.00 input | Code gen, refactoring, debugging |
| Claude Opus 4.6 | $15.00 input | Architecture, security, hard problems |

Opus costs **200x more** than Flash on input. For a factual question, you get the same answer from both. This extension stops you from making that mistake.

## Features

- **Live token counter** in status bar — updates as you type/select
- **Prompt analyzer** (`Ctrl+Shift+A`) — paste your prompt, get model recommendation + full cost breakdown
- **Quick model picker** (`Ctrl+Shift+Q`) — "which model for this?" in 2 seconds
- **Session logger** (`Ctrl+Shift+L`) — track what you actually used
- **Analytics dashboard** — weekly spend, model distribution, potential savings
- **Daily tips** — one tip per day on reducing token costs

## Installation

Install from the `.vsix` file:

```
Ctrl+Shift+P → Extensions: Install from VSIX
```

Or drag the `.vsix` onto the Extensions panel.

## Building from source

```bash
npm install
npm run compile
```

To package:
```bash
npx @vscode/vsce package
```

## The target model split

If you're using this optimally:
- **~45%** of tasks → Gemini Flash (quick answers, lookups, errors)
- **~35%** of tasks → Claude Sonnet (coding work)
- **~15%** of tasks → Claude Opus (genuinely hard problems)
- **~5%** → others

Most people are sitting at 80%+ Opus. That's the problem.

## Pricing accuracy

Prices are hardcoded in `src/utils/constants.ts`. They're accurate as of April 2026 but these things change — update them there if they drift.

Token counting uses a character-based heuristic (~3.5 chars/token for text, ~3.0 for code) which is close enough for decision-making purposes but not exact.

## Known limitations

- Can't read your actual Antigravity usage data (no API access by design)
- Token estimates are approximate — real counts depend on the tokenizer
- "Total Saved" counter only tracks sessions you log manually
- The complexity classifier is heuristic-based, it will occasionally get it wrong

## License

MIT
