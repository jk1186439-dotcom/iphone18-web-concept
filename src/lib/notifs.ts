// 通知分组（round26）：平铺数组为唯一真源，分组纯派生——撤销按平铺锚点恢复即自动回原组原位，
// 组空自然隐藏、撤销重建组，无需组级锚点（DeepSeek 审查后修正：派生分组优于双份结构）。
import type { Notif } from './state';

export interface NotifGroup { app: string; items: Notif[] }

// 按 app 首次出现顺序分组，组内保持原序；空 app 名归「其他」
export function groupNotifs(notifs: Notif[]): NotifGroup[] {
  const groups: NotifGroup[] = [];
  const byApp = new Map<string, NotifGroup>();
  for (const n of notifs) {
    const app = n.app.trim() || '其他';
    let g = byApp.get(app);
    if (!g) { g = { app, items: [] }; byApp.set(app, g); groups.push(g); }
    g.items.push(n);
  }
  return groups;
}

// 通知 app 中文名 → 注册表 id（白名单精确匹配，未知/脏名返回 ''，卡片不可深链）
export function notifAppId(app: string, apps: { id: string; name: string }[]): string {
  return apps.find(a => a.name === app.trim())?.id ?? '';
}
