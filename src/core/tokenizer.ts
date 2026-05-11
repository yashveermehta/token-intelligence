// token counting is approximate — we use a char-based heuristic
// real tokenizers are model-specific and not practical to bundle
// ~3.5 chars/token for prose, ~3.0 for code (code has more symbols per token)
// we add a 10% buffer on top to avoid underestimating

export function countTokens(text: string): number {
  if (!text || text.trim().length === 0) return 0;

  const isCode = detectIsCode(text);
  const charsPerToken = isCode ? 3.0 : 3.5;
  const base = Math.ceil(text.length / charsPerToken);

  return Math.ceil(base * 1.10);
}

// heuristic: if 2+ code patterns match, treat as code
// not perfect but catches the common cases (inline code, function defs, imports etc)
export function detectIsCode(text: string): boolean {
  const patterns = [
    /```[\s\S]*?```/,
    /function\s+\w+\s*\(/,
    /const\s+\w+\s*=/,
    /import\s+.*from\s+/,
    /class\s+\w+/,
    /=>\s*\{/,
    /\w+\.\w+\.\w+/,
    /if\s*\(.*\)\s*\{/,
  ];

  return patterns.filter(p => p.test(text)).length >= 2;
}

// splits a prompt into code blocks vs plain text and counts each separately
export function countCodeBlockTokens(text: string): {
  codeTokens: number;
  textTokens: number;
  totalTokens: number;
  codeBlockCount: number;
  codeLineCount: number;
} {
  const codeBlockRegex = /```[\s\S]*?```/g;
  const codeBlocks = text.match(codeBlockRegex) || [];

  let codeContent = '';
  let textContent = text;

  for (const block of codeBlocks) {
    codeContent += block;
    textContent = textContent.replace(block, '');
  }

  return {
    codeTokens: countTokens(codeContent),
    textTokens: countTokens(textContent),
    totalTokens: countTokens(codeContent) + countTokens(textContent),
    codeBlockCount: codeBlocks.length,
    codeLineCount: codeContent ? codeContent.split('\n').length : 0,
  };
}

export function formatTokenCount(tokens: number): string {
  if (tokens >= 1000) {
    return `${(tokens / 1000).toFixed(1)}k`;
  }
  return tokens.toString();
}
