// 全局内容搜索纯函数：多词 AND、标题优先、最近优先、分组截断、摘要片段。
// 调用方负责构建条目（来源/标题/正文/时间/展示副行）与深链，匹配不碰 DOM/localStorage。
export interface SearchEntry {
  source: string; // 分组名（应用/备忘录/邮件…），组间顺序 = 条目首次出现顺序
  kind: string; // 深链类型，调用方解释
  id: string;
  title: string;
  body: string; // 参与匹配的正文（可为空）；不直接整段渲染，只取 snippet
  sub: string; // 展示副行（调用方已拼好，渲染时转义）
  icon: string;
  at: number; // 最近优先排序键（无时间填 0，靠 order 兜底）
  order: number; // 稳定兜底序（应用保持注册序）
}
export interface SearchHit extends SearchEntry { score: number; snippet: string }
export interface SearchGroup { source: string; total: number; hits: SearchHit[] }
export interface SearchResult { groups: SearchGroup[]; total: number; shown: number }

export const termsOf = (query: string): string[] =>
  query.trim().toLowerCase().split(/\s+/).filter(Boolean);

// 全部词须命中标题或正文（AND）；score=标题命中词占比（标题优先），无命中返回 -1
export function matchScore(terms: string[], title: string, body: string): number {
  if (!terms.length) return -1;
  const t = title.toLowerCase(), b = body.toLowerCase();
  let titleHits = 0;
  for (const term of terms) {
    if (t.includes(term)) titleHits++;
    else if (!b.includes(term)) return -1;
  }
  return titleHits / terms.length;
}

// 正文命中片段：取首个命中词前后各 radius 字，省略号标记截断；标题全命中时返回空（副行已够）
export function snippetOf(terms: string[], title: string, body: string, radius = 18): string {
  const t = title.toLowerCase(), b = body.toLowerCase();
  const term = terms.find(x => !t.includes(x) && b.includes(x));
  if (!term) return '';
  const i = b.indexOf(term);
  const start = Math.max(0, i - radius), end = Math.min(body.length, i + term.length + radius);
  return (start > 0 ? '…' : '') + body.slice(start, end).replace(/\s+/g, ' ') + (end < body.length ? '…' : '');
}

export function searchEntries(entries: SearchEntry[], query: string, perGroup = 5, totalCap = 20): SearchResult {
  const terms = termsOf(query);
  if (!terms.length) return { groups: [], total: 0, shown: 0 };
  const bySource = new Map<string, SearchHit[]>();
  for (const e of entries) {
    const score = matchScore(terms, e.title, e.body);
    if (score < 0) continue;
    const hit: SearchHit = { ...e, score, snippet: snippetOf(terms, e.title, e.body) };
    const list = bySource.get(e.source);
    if (list) list.push(hit); else bySource.set(e.source, [hit]);
  }
  let total = 0, shown = 0;
  const groups: SearchGroup[] = [];
  for (const [source, hits] of bySource) {
    hits.sort((a, b) => b.score - a.score || b.at - a.at || a.order - b.order || a.id.localeCompare(b.id));
    total += hits.length;
    const room = Math.max(0, totalCap - shown);
    const take = hits.slice(0, Math.min(perGroup, room));
    shown += take.length;
    if (take.length) groups.push({ source, total: hits.length, hits: take });
  }
  return { groups, total, shown };
}
