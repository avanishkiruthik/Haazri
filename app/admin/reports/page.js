'use client';

import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import { supabase } from '@/lib/supabase';
import { monthNow, monthRange } from '@/lib/dates';
import { byName, csvCell, fetchAllRpc, pctOf } from '@/lib/util';

export default function Page() {
  return (
    <Shell roles={['admin']}>
      <Reports />
    </Shell>
  );
}

function Reports() {
  const [month, setMonth] = useState(monthNow());
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    supabase
      .from('classes')
      .select('id, name')
      .then(({ data }) => setClasses((data || []).sort(byName)));
  }, []);

  useEffect(() => {
    let off = false;
    (async () => {
      if (!month) return;
      setRows(null);
      setErr('');
      const [from, to] = monthRange(month);
      try {
        const data = await fetchAllRpc('student_summary', { p_from: from, p_to: to, p_class: classId || null });
        if (!off) setRows(data);
      } catch (e) {
        if (!off) setErr(e.message || 'Could not load the report.');
      }
    })();
    return () => { off = true; };
  }, [month, classId]);

  function download() {
    const head = ['Class', 'Roll', 'Name', 'Admission no', 'Present', 'Late', 'Absent', 'Days marked', 'Attendance %'];
    const lines = [head, ...rows.map((r) => [
      r.class_name, r.roll_no ?? '', r.name, r.admission_no, r.present, r.late, r.absent, r.marked,
      pctOf(r.present, r.late, r.absent) ?? '',
    ])].map((line) => line.map(csvCell).join(','));
    // The leading BOM makes Excel read the file as UTF-8, so Tamil and Hindi names display correctly.
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `attendance-${month}${classId ? '-' + (classes.find((c) => c.id === classId)?.name || '') : ''}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="panel">
      <div className="ph">
        <h2>Monthly report</h2>
        <p className="sub">Days present, late and absent for every student. Open the download in Excel.</p>
        <div className="grid2" style={{ marginTop: 8 }}>
          <div>
            <label className="lbl" htmlFor="month">Month</label>
            <input id="month" type="month" value={month} max={monthNow()} onChange={(e) => setMonth(e.target.value)} />
          </div>
          <div>
            <label className="lbl" htmlFor="cls">Class</label>
            <select id="cls" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">All classes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
        <div className="btns" style={{ marginTop: 8 }}>
          <button className="btn" type="button" disabled={!rows || rows.length === 0} onClick={download}>
            Download CSV
          </button>
        </div>
      </div>

      {err && <p className="error" style={{ padding: 16 }}>{err}</p>}
      {!rows && !err && <p className="center muted">Loading…</p>}
      {rows && rows.length === 0 && <p className="empty">No students found. Import students in Setup first.</p>}

      {rows && rows.length > 0 && (
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Class</th><th>Roll</th><th>Name</th><th>Present</th><th>Late</th><th>Absent</th><th>Days</th><th>Attendance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const pct = pctOf(r.present, r.late, r.absent);
                return (
                  <tr key={r.student_id}>
                    <td>{r.class_name}</td>
                    <td>{r.roll_no ?? ''}</td>
                    <td>{r.name}</td>
                    <td>{r.present}</td>
                    <td>{r.late}</td>
                    <td>{r.absent}</td>
                    <td>{r.marked}</td>
                    <td className={pct !== null && pct < 85 ? 'low' : ''}>{pct === null ? '–' : `${pct}%`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
