const UNITS = ['', 'K', 'M', 'B', 'T'];

/** 950 -> "950", 12345 -> "12.3K", 1e15 -> "1.00aa". Always rounds down. */
export function formatNumber(value) {
  if (!Number.isFinite(value)) return '∞';
  if (value < 1000) return String(Math.floor(value + 1e-9));
  let tier = 0;
  while (value >= 1000) { value /= 1000; tier += 1; }
  const extra = tier - UNITS.length;
  const unit = extra < 0
    ? UNITS[tier]
    : String.fromCharCode(97 + Math.floor(extra / 26), 97 + (extra % 26));
  const digits = value < 10 ? 2 : value < 100 ? 1 : 0;
  return (Math.floor(value * 10 ** digits) / 10 ** digits).toFixed(digits) + unit;
}

export function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes} min`;
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

/** 1 -> "1st", 12 -> "12th", 1023 -> "1,023rd". */
export function formatOrdinal(value) {
  const teen = value % 100 >= 11 && value % 100 <= 13;
  const ending = teen ? 'th' : ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th';
  return value.toLocaleString('en') + ending;
}
