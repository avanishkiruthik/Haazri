'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import Shell, { useCurrent } from '@/components/Shell';
import { StatusPill, STATUS } from '@/components/StatusPill';
import { supabase } from '@/lib/supabase';
import { todayISO, addDays, fmtLong } from '@/lib/dates';

export default function Page() {
  return (
    <Shell roles={['teacher', 'admin']}>
      <Marking />
    </Shell>
  );
}

const NEXT = { P: 'A', A: 'L', L: 'P' };

function Marking() {
  const { classId } = useParams();
  const { profile } = useCurrent();
  const today = todayISO();
  const [date, setDate] = useState(today);
  const [cls, setCls] = useState(null);
  const [students, setStudents] = useState([]);
  const [marks, setMarks] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    let off = false;
    (async () => {
      setLoading(true);
      setErr('');
      const [c, s, a, sub] = await Promise.all([
        supabase.from('classes').select('id, name').eq('id', classId).maybeSingle(),
        supabase
          .from('students')
          .select('id, roll_no, name')
          .eq('class_id', classId)
          .eq('active', true)
          .order('roll_no', { ascending: true, nullsFirst: false })
          .order('name'),
        supabase.from('attendance').select('student_id, status').eq('class_id', classId).eq('date', date),
        supabase.from('submissions').select('class_id').eq('class_id', classId).eq('date', date).maybeSingle(),
      ]);
      if (off) return;
      const failed = [c, s, a, sub].find((r) => r.error);
      if (failed) {
        setErr(failed.error.message);
        setLoading(false);
        return;
      }
      const m = {};
      (s.data || []).forEach((x) => { m[x.id] = 'P'; });
      (a.data || []).forEach((x) => { m[x.student_id] = x.status; });
      setCls(c.data);
      setStudents(s.data || []);
      setMarks(m);
      setSubmitted(Boolean(sub.data));
      setLoading(false);
    })();
    return () => { off = true; };
  }, [classId, date]);

  const counts = useMemo(() => {
    const c = { P: 0, A: 0, L: 0 };
    students.forEach((s) => { c[marks[s.id] || 'P'] += 1; });
    return c;
  }, [students, marks]);

  function cycle(id) {
    if (submitted) return;
    setMarks((m) => ({ ...m, [id]: NEXT[m[id] || 'P'] }));
  }

  async function submit() {
    setSaving(true);
    setErr('');
    const rows = students.map((s) => ({
      school_id: profile.school_id,
      class_id: classId,
      student_id: s.id,
      date,
      status: marks[s.id] || 'P',
    }));
    const a = await supabase.from('attendance').upsert(rows, { onConflict: 'student_id,date' });
    if (a.error) {
      setErr(a.error.message);
      setSaving(false);
      return;
    }
    const b = await supabase
      .from('submissions')
      .upsert(
        { school_id: profile.school_id, class_id: classId, date, submitted_at: new Date().toISOString() },
        { onConflict: 'class_id,date' }
      );
    if (b.error) {
      setErr(b.error.message);
      setSaving(false);
      return;
    }
    setSubmitted(true);
    setSaving(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const back = profile.role === 'admin' ? '/admin' : '/teacher';
  const alerts = counts.A + counts.L;

  return (
    <>
      <div className="panel">
        <div className="ph">
          <Link href={back} className="sub">← Back</Link>
          <h2>{cls ? cls.name : 'Class'}</h2>
          <div className="row-flex">
            <label className="lbl" htmlFor="date" style={{ margin: 0 }}>Date</label>
            <input
              id="date"
              type="date"
              style={{ width: 'auto' }}
              value={date}
              min={addDays(today, -6)}
              max={today}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </div>
          <p className="sub">{fmtLong(date)}</p>
          {!submitted && (
            <p className="sub">Everyone starts as present. Tap a name once for absent, twice for late, three times to undo.</p>
          )}
          <div className="counts">
            <span className="cnt P"><b>{counts.P}</b>Present</span>
            <span className="cnt A"><b>{counts.A}</b>Absent</span>
            <span className="cnt L"><b>{counts.L}</b>Late</span>
          </div>
        </div>

        {submitted && (
          <div className="note">
            Attendance for this date is saved.{' '}
            {alerts > 0
              ? `${alerts} ${alerts === 1 ? 'student is' : 'students are'} marked absent or late. Parents can see this in their app.`
              : 'Everyone is present.'}
          </div>
        )}

        {loading && <p className="center muted">Loading…</p>}
        {err && <p className="error" style={{ padding: '12px 16px' }}>{err}</p>}
        {!loading && !err && !cls && (
          <p className="empty">This class was not found, or it is not assigned to you.</p>
        )}
        {!loading && cls && students.length === 0 && (
          <p className="empty">No students in this class yet. Ask your principal to import them in Setup.</p>
        )}

        <ul className="rows">
          {students.map((s) => {
            const m = marks[s.id] || 'P';
            return (
              <li key={s.id}>
                <button
                  type="button"
                  className="mark-row"
                  data-s={m}
                  disabled={submitted}
                  onClick={() => cycle(s.id)}
                  aria-label={`${s.name}, ${STATUS[m]}`}
                >
                  <span className="roll">{s.roll_no != null ? String(s.roll_no).padStart(2, '0') : ''}</span>
                  <span className="nm">{s.name}</span>
                  <StatusPill s={m} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {cls && students.length > 0 && (
        <div className="actbar">
          <span className="sum">{counts.P} present · {counts.L} late · {counts.A} absent</span>
          <div className="btns">
            {submitted ? (
              <button className="btn ghost" type="button" onClick={() => setSubmitted(false)}>Edit</button>
            ) : (
              <>
                <button
                  className="btn ghost"
                  type="button"
                  onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.id, 'P'])))}
                >
                  All present
                </button>
                <button className="btn" type="button" disabled={saving} onClick={submit}>
                  {saving ? 'Saving…' : 'Submit attendance'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
