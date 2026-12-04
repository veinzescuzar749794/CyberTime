const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 50;

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function parseSessionHistoryQuery(query) {
  const from = query?.from;
  const to = query?.to;
  const pageText = query?.page ?? '1';
  if (!isCalendarDate(from) || !isCalendarDate(to)) return null;
  if (typeof pageText !== 'string' || !/^[1-9]\d{0,3}$/.test(pageText)) return null;

  const days = (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS + 1;
  const page = Number(pageText);
  if (days < 1 || days > 31 || page > 1000) return null;

  return { from, to, page, pageSize: PAGE_SIZE };
}
