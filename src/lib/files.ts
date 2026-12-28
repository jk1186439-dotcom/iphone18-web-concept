// 文件纯逻辑：唯一名/校验/可见列表派生/存储求和（可单测，不依赖 DOM）
export type FileKind = 'doc' | 'img' | 'audio' | 'pdf' | 'zip';
export interface FileItem { id: string; name: string; kind: FileKind; size: number; updatedAt: number; fav: boolean; trashed: boolean; trashedAt: number; content: string }
export const FILE_KINDS: FileKind[] = ['doc', 'img', 'audio', 'pdf', 'zip'];
export const FILE_QUOTA = 256 * 1024 * 1024; // 模拟配额 256MB；已用含最近删除（删除进回收站仍占空间，清空才释放）
export const KIND_META: Record<FileKind, { icon: string; label: string }> = {
  doc: { icon: '📄', label: '文档' }, img: { icon: '🖼️', label: '图片' }, audio: { icon: '🎵', label: '音频' },
  pdf: { icon: '📕', label: 'PDF' }, zip: { icon: '🗜️', label: '压缩包' },
};
export const utf8Bytes = (s: string) => new TextEncoder().encode(s).length; // 中文/emoji 按 UTF-8 字节，不用 .length
export function fmtSize(bytes: number): string {
  const v = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (v < 1024) return `${Math.round(v)} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(v < 10240 ? 1 : 0)} KB`;
  return `${(v / 1024 / 1024).toFixed(v < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
// 文件名校验：trim 后 1–60 字符（字符非字节）、无 / \ 控制字符、非 . / .. / 纯扩展名 / 尾随点
export function validFileName(raw: string): string | null {
  const name = raw.trim();
  if (!name || name.length > 60 || /[/\\\u0000-\u001f\u007f]/.test(name)) return null;
  if (name === '.' || name === '..' || /^\.[^.]+$/.test(name) || name.endsWith('.')) return null;
  return name;
}
const nameKey = (n: string) => n.trim().toLowerCase(); // 大小写不敏感比较，显示保留原大小写
// 唯一名：判定范围由调用方给全量（含回收站）；(2) 插扩展名前并循环到唯一；excludeId 排除自身（改大小写不自撞）
export function uniqueName(want: string, files: Pick<FileItem, 'id' | 'name'>[], excludeId = ''): string {
  const taken = new Set(files.filter(f => f.id !== excludeId).map(f => nameKey(f.name)));
  if (!taken.has(nameKey(want))) return want;
  const dot = want.lastIndexOf('.');
  const base = dot > 0 ? want.slice(0, dot) : want;
  const ext = dot > 0 ? want.slice(dot) : '';
  for (let n = 2; ; n++) {
    const cand = `${base} (${n})${ext}`;
    if (!taken.has(nameKey(cand))) return cand;
  }
}
export type FileCat = 'all' | 'doc' | 'img' | 'audio' | 'fav' | 'trash';
export type FileSort = 'recent' | 'name' | 'size';
// 可见列表单一派生：分类过滤（全部不含回收站、文档含 PDF、收藏不含回收站）→ 搜索（仅文件名、大小写不敏感）→ 排序（复合键+id 兜底稳定）
export function visibleFiles(files: FileItem[], cat: FileCat, query: string, sort: FileSort): FileItem[] {
  const q = query.trim().toLowerCase();
  const inCat = (f: FileItem) => cat === 'trash' ? f.trashed
    : f.trashed ? false
    : cat === 'all' ? true
    : cat === 'fav' ? f.fav
    : cat === 'doc' ? (f.kind === 'doc' || f.kind === 'pdf')
    : f.kind === cat;
  const list = files.filter(f => inCat(f) && (!q || f.name.toLowerCase().includes(q)));
  const byId = (a: FileItem, b: FileItem) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return list.sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name, 'zh') || byId(a, b)
    : sort === 'size' ? b.size - a.size || a.name.localeCompare(b.name, 'zh') || byId(a, b)
    : (cat === 'trash' ? b.trashedAt - a.trashedAt : b.updatedAt - a.updatedAt) || byId(a, b)); // 回收站按删除时间
}
export const storageUsed = (files: FileItem[]) => files.reduce((n, f) => n + Math.max(0, f.size), 0); // 含回收站
export const trashUsed = (files: FileItem[]) => files.filter(f => f.trashed).reduce((n, f) => n + Math.max(0, f.size), 0);
