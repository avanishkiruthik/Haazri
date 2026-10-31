'use client';

import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import { StatusPill } from '@/components/StatusPill';
import { supabase } from '@/lib/supabase';
import { todayISO, addDays, dayOfMonth, fmtLong } from '@/lib/dates';
import { pctOf } from '@/lib/util';

export default function Page() {
  return (
    <Shell roles={['parent']}>
      <Children />
    </Shell>
  );
}

function Children() {
  const today = todayISO();
  const [kids, setKids] = useState(null);
  const [records, setRecords] = useState({});
  const [err, setErr] = useState('');

  useEffect(() => {
    let off = false;
    (async () => {
      const s = await supabase
        .from('students')
        .select('id, name, roll_no, classes(name)')
        .eq('active', true)
        .order('name');
      if (off) return;
      if (s.error) { setErr(s.error.message); return; }
      const ids = (s.data || []).map((k) => k.id);
      const byKid = {};
      if (ids.length) {
        const a = await supabase
          .from('attendance')
          .select('student_id, date, status')
          .in('student_id', ids)
          .gte('date', addDays(today, -29))
          .order('date');
        if (a.error) { setErr(a.error.message); return; }
        (a.data || []).forEach((r) => {
          if (!byKid[r.student_id]) byKid[r.student_id] = [];
          byKid[r.student_id].push(r);
        });
      }
      if (off) return;
      setRecords(byKid);
      setKids(s.data || []);
    })();
    return () => { off = true; };
  }, [today]);

  return (
    <>
      <div className="panel">
        <div className="ph">
          <h2>My children</h2>
          <p className="sub">{fmtLong(today)}</p>
        </div>
      </div>

      {err && <p className="error">{err}</p>}
      {!kids && !err && <p className="center muted">Loading…</p>}
      {kids && kids.length === 0 && (
        <div className="panel">
          <p className="empty">
            No child is linked to this email yet. Ask the school to add {' '}
            this email as the parent email on your child's record.
          </p>
        </div>
      )}

      {kids && kids.map((k) => {
        const rec = records[k.id] || [];
        const todayRec = rec.find((r) => r.date === today);
        const count = (s) => rec.filter((r) => r.status === s).length;
        const pct = pctOf(count('P'), count('L'), count('A'));
        return (
          <div className="panel" key={k.id}>
            <div className="ph">
              <div className="item-top">
                <div>
                  <h3>{k.name}</h3>
                  <p className="sub">{k.classes?.name}{k.roll_no != null ? ` · roll ${k.roll_no}` : ''}</p>
                </div>
                {todayRec ? <StatusPill s={todayRec.status} /> : <span className="badge pend">Not marked yet today</span>}
              </div>
            </div>
            <div className="body">
              {rec.length === 0 ? (
                <p className="sub">No attendance has been recorded in the last 30 days.</p>
              ) : (
                <>
                  <div className="big">
                    <b>{pct}%</b>
                    <span className="sub">
                      attendance over the last 30 days · {count('A')} absent, {count('L')} late
                    </span>
                  </div>
                  <div className="days" role="img" aria-label="Daily attendance, oldest first">
                    {rec.map((r) => (
                      <div key={r.date} className={`day ${r.status}`} title={`${r.date}: ${r.status}`}>
                        <small>{dayOfMonth(r.date)}</small>
                        <span>{r.status}</span>
                      </div>
                    ))}
                  </div>
                  <p className="sub">P present, A absent, L late. Oldest day first, today last.</p>
                </>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}
