import { supabase } from './supabase';

// Sorts "6-A", "7-A", "10-A" the way a person would.
export const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

// Attendance % from counts. Late counts as attended.
export const pctOf = (present, late, absent) => {
  const marked = present + late + absent;
  return marked ? Math.round(((present + late) / marked) * 100) : null;
};

export const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Supabase returns at most 1000 rows per request, so read a report in pages.
export async function fetchAllRpc(name, args) {
  const out = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase.rpc(name, args).range(from, from + size - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < size) break;
  }
  return out;
}
