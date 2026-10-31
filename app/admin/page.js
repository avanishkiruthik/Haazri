'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Shell from '@/components/Shell';
import { supabase } from '@/lib/supabase';
import { todayISO, addDays, fmtLong } from '@/lib/dates';
import { byName, pctOf } from '@/lib/util';

export default function Page() {
  return (
    <Shell roles={['admin']}>
      <Dashboard />
    </Shell>
  );
}

function Dashboard() {
  const [date, setDate] = useState(todayISO());
  const [rows, setRows] = useState(null);
  const [low, setLow] = useState([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    let off = false;
    (async () => {
      setErr('');
      setRows(null);
      const [s, l] = await Promise.all([
        supabase.rpc('day_summary', { p_date: date }),
        supabase.rpc('low_attendance', { p_from: addDays(date, -27), p_to: date, p_threshold: 85, p_limit: 8 }),
      ]);
      if (off) return;
      if (s.error) { setErr(s.error.message); return; }
      setRows([...(s.data || [])].sort((a, b) => byName({ name: a.class_name }, { name: b.class_name })));
      setLow(l.data || []);
    })();
    return () => { off = true; };
  }, [date]);

  const done = (rows || []).filter((r) => r.submitted);
  const total = (rows || []).reduce((n, r) => n + r.strength, 0);
  const attended = done.reduce((n, r) => n + r.present + r.late, 0);
  const marked = done.reduce((n, r) => n + r.present + r.late + r.absent, 0);
  const absent = done.reduce((n, r) => n + r.absent, 0);
  const pending = (rows || []).length - done.length;

  return (
    <>
      <div className="panel">
        <div className="ph">
          <h2>School today</h2>
          <div className="row-flex">
            <label className="lbl" htmlFor="d" style={{ margin: 0 }}>Date</label>
            <input
              id="d"
              type="date"
              style={{ width: 'auto' }}
              value={date}
              max={todayISO()}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </div>
          <p className="sub">{fmtLong(date)}</p>
        </div>

        {err && <p className="error" style={{ padding: 16 }}>{err}</p>}
        {!rows && !err && <p className="center muted">Loading…</p>}

        {rows && rows.length === 0 && (
          <p className="empty">
            No classes yet. Open <Link href="/admin/setup">Setup</Link> to add your classes and import your students.
          </p>
        )}

        {rows && rows.length > 0 && (
          <>
            <div className="kpis">
              <div className="kpi"><b>{total}</b><span>Students enrolled</span></div>
              <div className="kpi"><b>{marked ? `${Math.round((attended / marked) * 100)}%` : '–'}</b><span>Present so far</span></div>
              <div className="kpi"><b>{absent}</b><span>Absent</span></div>
              <div className="kpi"><b>{pending} of {rows.length}</b><span>Classes pending</span></div>
            </div>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>Class</th><th>Students</th><th>Present</th><th>Late</th><th>Absent</th><th>Attendance</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const pct = pctOf(r.present, r.late, r.absent);
                    return (
                      <tr key={r.class_id}>
                        <td>{r.class_name}</td>
                        <td>{r.strength}</td>
                        {r.submitted ? (
                          <>
                            <td>{r.present}</td>
                            <td>{r.late}</td>
                            <td>{r.absent}</td>
                            <td>
                              <div className="pc">
                                <div className="bar"><span style={{ width: `${pct ?? 0}%` }} /></div>
                                <b>{pct ?? 0}%</b>
                              </div>
                            </td>
                            <td><span className="badge ok">Submitted</span></td>
                          </>
                        ) : (
                          <>
                            <td colSpan={4} className="muted">Not submitted yet</td>
                            <td><span className="badge pend">Pending</span></td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {rows && rows.length > 0 && (
        <div className="panel">
          <div className="sec">
            <h3>Needs attention</h3>
            <p className="sub">Students under 85% over the last 4 weeks (at least 5 days marked).</p>
          </div>
          {low.length === 0 ? (
            <p className="empty">No student is below 85% right now.</p>
          ) : (
            <ul className="rows">
              {low.map((s) => (
                <li key={s.student_id} className="att">
                  <div>
                    <b>{s.name}</b>
                    <span className="sub">{s.class_name}{s.roll_no != null ? ` · roll ${s.roll_no}` : ''}</span>
                  </div>
                  <div className="right">
                    <b>{s.pct}%</b>
                    <span className="sub">absent {s.absent} of {s.marked} days</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
