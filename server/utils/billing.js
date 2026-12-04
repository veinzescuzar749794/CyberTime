const MAX_MONEY_CENTS = 999999999999;

export function parseMoneyCents(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  const match = /^(0|[1-9]\d{0,9})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;

  const cents = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0') || 0);
  return Number.isSafeInteger(cents) && cents <= MAX_MONEY_CENTS ? cents : null;
}

export function moneyFromCents(cents) {
  return (cents / 100).toFixed(2);
}

export function parseRatePackage(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const durationMinutes = Number(body?.durationMinutes);
  const priceCents = parseMoneyCents(body?.price);
  if (name.length < 2 || name.length > 40 || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440 || !priceCents || priceCents <= 0) return null;
  return { name, durationMinutes, price: moneyFromCents(priceCents) };
}

export function isPositiveId(value) {
  return typeof value === 'string'
    && /^[1-9]\d{0,18}$/.test(value)
    && BigInt(value) <= 9223372036854775807n;
}

export function remainingSeconds(endsAt, now = Date.now()) {
  const endTime = new Date(endsAt).getTime();
  if (!Number.isFinite(endTime) || !Number.isFinite(now)) return 0;
  return Math.max(0, Math.ceil((endTime - now) / 1000));
}
