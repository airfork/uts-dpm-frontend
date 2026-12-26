// Only an allowlisted bookmark can cross a reload. The router and API recheck access.
const key = 'uts.return';
const lifetime = 30 * 60 * 1000;

export function isBookmark(path: string): boolean {
  return (
    /^\/(?:\?(?:dpm|record)=[1-9]\d{0,15})?$/.test(path) ||
    /^\/approvals(?:\?dpm=[1-9]\d{0,15})?$/.test(path) ||
    /^\/drivers(?:\/[1-9]\d{0,15}(?:\?dpm=[1-9]\d{0,15})?)?$/.test(path) ||
    /^\/users\/[1-9]\d{0,15}\?dpm=[1-9]\d{0,15}$/.test(path) ||
    /^\/users(?:\/[1-9]\d{0,15}(?:\?tab=(?:info|dpms(?:&dpm=[1-9]\d{0,15})?|detail-actions))?)?$/.test(
      path
    ) ||
    /^\/users\/[1-9]\d{0,15}\/reassign(?:\?only=[1-9]\d{0,15})?$/.test(path) ||
    /^\/users\/point-balances(?:\?(?:delete|email)=[1-9]\d{0,15})?$/.test(path) ||
    /^\/users\/point-balances\?job=[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(path) ||
    /^\/dpm(?:\?tab=(?:new|edit))?$/.test(path) ||
    path === '/autogen' ||
    path === '/datagen'
  );
}

export function storeReturn(path?: string, owner?: number, until = Date.now() + lifetime) {
  try {
    sessionStorage.removeItem(key);
    if (path && isBookmark(path))
      sessionStorage.setItem(key, JSON.stringify({ path, owner, until }));
  } catch {
    // In-memory return still works when browser storage is unavailable.
  }
}

function takeReturn(accountId: number): { path: string; until: number } | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    sessionStorage.removeItem(key);
    const { path, owner, until } = JSON.parse(raw);
    const remaining = until - Date.now();
    if (
      typeof path === 'string' &&
      isBookmark(path) &&
      Number.isSafeInteger(until) &&
      remaining > 0 &&
      remaining <= lifetime &&
      (owner === undefined || owner === accountId)
    )
      return { path, until };
  } catch {
    // Malformed, expired or inaccessible data is never a redirect.
  }
  return undefined;
}

export function bindReturn(accountId: number) {
  const target = takeReturn(accountId);
  if (target) storeReturn(target.path, accountId, target.until);
}

export function consumeReturn(accountId: number) {
  return takeReturn(accountId)?.path;
}
