'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Shell from '@/components/Shell';
import { supabase } from '@/lib/supabase';
import { todayISO, fmtLong } from '@/lib/dates';
import { byName } from '@/lib/util';

export default function Page() {
  return (
    <Shell roles={['teacher']}>
      <MyClasses />
    </Shell>
  );
}

function MyClasses() {
  const [classes, setClasses] = useState(null);
  const [done, setDone] = useState(new Set());
  const [err, setErr] = useState('');
  const today = todayISO();

  useEffect(() => {
    let off = false;
    (async () => {
      const links = await supabase.from('class_teachers').select('class_id, classes(id, name)');
      if (off) return;
      if (links.error) { setErr(links.error.message); return; }
      const list = links.data.map((l) => l.classes).filter(Boolean).sort(byName);
      let submitted = new Set();
      if (list.length) {
        const subs = await supabase
          .from('submissions')
          .select('class_id')
          .eq('date', today)
          .in('class_id', list.map((c) => c.id));
        if (subs.data) submitted = new Set(subs.data.map((s) => s.class_id));
      }
      if (off) return;
      setDone(submitted);
      setClasses(list);
    })();
    return () => { off = true; };
  }, [today]);

  return (
    <>
      <div className="ph panel">
        <h2>My classes</h2>
        <p className="sub">{fmtLong(today)}</p>
      </div>

      {err && <p className="error">{err}</p>}
      {!classes && !err && <p className="center muted">Loading…</p>}

      {classes && classes.length === 0 && (
        <div className="panel">
          <p className="empty">No class is assigned to you yet. Ask your principal to assign your class in Setup.</p>
        </div>
      )}

      {classes && classes.length > 0 && (
        <div className="cards">
          {classes.map((c) => (
            <Link key={c.id} href={`/teacher/${c.id}`} className="cardlink">
              <b>{c.name}</b>
              <span className={done.has(c.id) ? 'badge ok' : 'badge pend'} style={{ alignSelf: 'flex-start' }}>
                {done.has(c.id) ? 'Submitted today' : 'Not marked yet'}
              </span>
              <span className="sub">{done.has(c.id) ? 'Tap to review or edit' : 'Tap to mark attendance'}</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
