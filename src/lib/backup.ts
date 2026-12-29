// 数据备份导出/导入纯函数：只认白名单数据 key（不含 lastRoute 路由），导入靠载入校验自愈
export const BACKUP_KEYS = ['settings', 'notifications', 'control-center', 'gallery', 'notes', 'calendar', 'music', 'weather', 'recent', 'messages', 'calls', 'alarms', 'mail', 'maps', 'files', 'health', 'wallet', 'store'] as const;
export const BACKUP_APP = 'phone18-concept-backup';
export const BACKUP_VERSION = 1;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const MAX_DEPTH = 32;
const enc = new TextEncoder();
export const utf8Len = (s: string) => enc.encode(s).length;
export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function depthOk(v: unknown, d = 0): boolean { // 迭代上限防超深嵌套爆栈（载入 normalize 递归面）
  if (d > MAX_DEPTH) return false;
  if (Array.isArray(v)) return v.every(x => depthOk(x, d + 1));
  if (isPlain(v)) return Object.values(v).every(x => depthOk(x, d + 1));
  return true;
}
export interface BackupFile { app: string; version: number; exportedAt: string; data: Record<string, unknown> }
export function buildBackup(get: (k: string) => string | null, now = new Date()): BackupFile {
  const data: Record<string, unknown> = {};
  for (const k of BACKUP_KEYS) { // 只遍历白名单，永不合并任意对象
    const raw = get('phone18:' + k);
    if (raw == null) continue;
    try { data[k] = JSON.parse(raw); } catch { /* 损坏块跳过，不导出坏数据 */ }
  }
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}
export const serializeBackup = (b: BackupFile) => JSON.stringify(b); // 紧凑序列化，保证导出体积≤导入上限自洽
export function backupFileName(now = new Date()): string { // 本地日期，不含任何个人信息
  const p = (n: number) => String(n).padStart(2, '0');
  return `phone18-backup-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.json`;
}
export type ParseResult = { ok: true; entries: [string, string][]; ignored: number; bytes: number } | { ok: false; error: string };
export function parseBackup(text: string): ParseResult {
  const bytes = utf8Len(text);
  if (bytes > MAX_IMPORT_BYTES) return { ok: false, error: `备份文件超过 ${fmtBytes(MAX_IMPORT_BYTES)} 上限` };
  let root: unknown;
  try { root = JSON.parse(text); } catch { return { ok: false, error: '文件不是有效的 JSON' }; }
  if (!isPlain(root) || root.app !== BACKUP_APP) return { ok: false, error: '不是本应用的备份文件' };
  if (root.version !== BACKUP_VERSION) return { ok: false, error: `不支持的备份版本（${String(root.version)}）` };
  if (!isPlain(root.data)) return { ok: false, error: '备份数据损坏' };
  const data = root.data;
  const entries: [string, string][] = [];
  for (const k of BACKUP_KEYS) { // 白名单逐 key 取值：__proto__/constructor 等未知 key 永不写入
    if (!Object.prototype.hasOwnProperty.call(data, k)) continue;
    const v = data[k];
    if (!depthOk(v)) return { ok: false, error: `备份中「${k}」嵌套过深，已拒绝导入` };
    entries.push([k, JSON.stringify(v)]);
  }
  const ignored = Object.keys(data).filter(k => !(BACKUP_KEYS as readonly string[]).includes(k)).length;
  if (!entries.length) return { ok: false, error: '备份中没有可导入的数据' };
  return { ok: true, entries, ignored, bytes };
}
export function backupUsage(get: (k: string) => string | null): { blocks: number; bytes: number } {
  let blocks = 0, bytes = 0;
  for (const k of BACKUP_KEYS) { const raw = get('phone18:' + k); if (raw != null) { blocks++; bytes += utf8Len('phone18:' + k) + utf8Len(raw); } }
  return { blocks, bytes }; // UTF-8 字节；不含 lastRoute；非浏览器配额
}
