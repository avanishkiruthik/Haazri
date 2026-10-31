// Dates are handled as plain 'YYYY-MM-DD' strings in the user's own time zone,
// which matches the 'date' column in the database.

const pad = (n) => String(n).padStart(2, '0');

export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const todayISO = () => iso(new Date());

const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

export const fmtLong = (s) =>
  parse(s).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });

export const dayOfMonth = (s) => parse(s).getDate();

export const monthNow = () => todayISO().slice(0, 7);

// '2026-10' -> ['2026-10-01', '2026-10-31']
export const monthRange = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return [`${ym}-01`, iso(new Date(y, m, 0))];
};
