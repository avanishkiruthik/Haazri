'use client';

import { useCallback, useEffect, useState } from 'react';
import Papa from 'papaparse';
import Shell, { useCurrent } from '@/components/Shell';
import { supabase } from '@/lib/supabase';
import { byName } from '@/lib/util';

export default function Page() {
  return (
    <Shell roles={['admin']}>
      <Setup />
    </Shell>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Setup() {
  const { profile } = useCurrent();
  const [classes, setClasses] = useState([]);
  const [staff, setStaff] = useState([]);
  const [assign, setAssign] = useState([]);
  const [counts, setCounts] = useState({});
  const [err, setErr] = useState('');

  const reload = useCallback(async () => {
    const [c, s, a, st] = await Promise.all([
      supabase.from('classes').select('id, name'),
      supabase.from('staff').select('id, email, full_name, role').order('full_name'),
      supabase.from('class_teachers').select('class_id, email'),
      supabase.from('students').select('class_id').eq('active', true).limit(10000),
    ]);
    const failed = [c, s, a, st].find((r) => r.error);
    if (failed) { setErr(failed.error.message); return; }
    setErr('');
    setClasses((c.data || []).sort(byName));
    setStaff(s.data || []);
    setAssign(a.data || []);
    const n = {};
    (st.data || []).forEach((r) => { n[r.class_id] = (n[r.class_id] || 0) + 1; });
    setCounts(n);
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return (
    <>
      {err && <p className="error">{err}</p>}
      <ClassesCard profile={profile} classes={classes} counts={counts} reload={reload} />
      <TeachersCard profile={profile} classes={classes} staff={staff} assign={assign} reload={reload} />
      <StudentsCard profile={profile} classes={classes} reload={reload} />
    </>
  );
}

/* ---------------- classes ---------------- */

function ClassesCard({ profile, classes, counts, reload }) {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState(null);
  const [confirmId, setConfirmId] = useState(null);

  async function add(e) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const { error } = await supabase.from('classes').insert({ school_id: profile.school_id, name: n });
    if (error) setMsg({ type: 'error', text: error.message.includes('duplicate') ? `A class called ${n} already exists.` : error.message });
    else { setName(''); setMsg(null); reload(); }
  }

  async function remove(id) {
    const { error } = await supabase.from('classes').delete().eq('id', id);
    setConfirmId(null);
    if (error) {
      setMsg({ type: 'error', text: 'This class still has students. Move or remove them first.' });
    } else {
      setMsg(null);
      reload();
    }
  }

  return (
    <div className="panel">
      <div className="ph">
        <h2>1. Classes</h2>
        <p className="sub">Add each class and section, for example 6-A or 10-B.</p>
      </div>
      <div className="body">
        <form className="row-flex" onSubmit={add}>
          <input aria-label="New class name" placeholder="6-A" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 120 }} />
          <button className="btn" type="submit">Add class</button>
        </form>
        {msg && <p className={msg.type === 'error' ? 'error' : 'ok'}>{msg.text}</p>}
        {classes.length === 0 ? (
          <p className="sub">No classes yet. You can also skip this step: importing students will create the classes it finds.</p>
        ) : (
          <ul className="rows">
            {classes.map((c) => (
              <li key={c.id} className="att">
                <div>
                  <b>{c.name}</b>
                  <span className="sub">{counts[c.id] || 0} students</span>
                </div>
                {confirmId === c.id ? (
                  <div className="btns">
                    <button className="btn danger small" type="button" onClick={() => remove(c.id)}>Delete {c.name}</button>
                    <button className="btn ghost small" type="button" onClick={() => setConfirmId(null)}>Cancel</button>
                  </div>
                ) : (
                  <button className="btn ghost small" type="button" onClick={() => setConfirmId(c.id)}>Delete</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------------- teachers ---------------- */

function TeachersCard({ profile, classes, staff, assign, reload }) {
  const [form, setForm] = useState({ name: '', email: '' });
  const [msg, setMsg] = useState(null);
  const [pick, setPick] = useState({});
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const className = (id) => classes.find((c) => c.id === id)?.name || '?';

  async function add(e) {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (!EMAIL.test(email)) { setMsg({ type: 'error', text: 'Enter a valid email address.' }); return; }
    const { error } = await supabase
      .from('staff')
      .insert({ school_id: profile.school_id, email, full_name: form.name.trim(), role: 'teacher' });
    if (error) setMsg({ type: 'error', text: error.message.includes('duplicate') ? 'This email is already added.' : error.message });
    else {
      setForm({ name: '', email: '' });
      setMsg({ type: 'ok', text: `${email} added. They can now create an account with this email.` });
      reload();
    }
  }

  async function assignClass(email) {
    const class_id = pick[email];
    if (!class_id) return;
    const { error } = await supabase.from('class_teachers').insert({ school_id: profile.school_id, class_id, email });
    if (error && !error.message.includes('duplicate')) setMsg({ type: 'error', text: error.message });
    else { setPick({ ...pick, [email]: '' }); reload(); }
  }

  async function unassign(class_id, email) {
    await supabase.from('class_teachers').delete().eq('class_id', class_id).eq('email', email);
    reload();
  }

  async function removeStaff(id, email) {
    await supabase.from('class_teachers').delete().eq('email', email);
    await supabase.from('staff').delete().eq('id', id);
    reload();
  }

  const teachers = staff.filter((s) => s.role === 'teacher');

  return (
    <div className="panel">
      <div className="ph">
        <h2>2. Teachers</h2>
        <p className="sub">
          Add each teacher's email, then give them their class. The teacher creates an account with the same email and
          sees only their own classes.
        </p>
      </div>
      <div className="body">
        <form className="grid2" onSubmit={add}>
          <div className="field">
            <label className="lbl" htmlFor="tn">Name</label>
            <input id="tn" value={form.name} onChange={set('name')} placeholder="Mrs. Lakshmi" required />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="te">Email</label>
            <input id="te" type="email" value={form.email} onChange={set('email')} placeholder="lakshmi@yourschool.in" required />
          </div>
          <div><button className="btn" type="submit">Add teacher</button></div>
        </form>
        {msg && <p className={msg.type === 'error' ? 'error' : 'ok'}>{msg.text}</p>}

        {teachers.length === 0 ? (
          <p className="sub">No teachers added yet.</p>
        ) : (
          <ul className="rows">
            {teachers.map((t) => {
              const mine = assign.filter((a) => a.email === t.email);
              const free = classes.filter((c) => !mine.some((m) => m.class_id === c.id));
              return (
                <li key={t.id} className="item">
                  <div className="item-top">
                    <div>
                      <b>{t.full_name || t.email}</b>
                      <div className="sub">{t.email}</div>
                    </div>
                    <button className="btn danger small" type="button" onClick={() => removeStaff(t.id, t.email)}>Remove</button>
                  </div>
                  <div className="chips">
                    {mine.length === 0 && <span className="sub">No class assigned yet.</span>}
                    {mine.map((m) => (
                      <button key={m.class_id} type="button" className="chip" aria-pressed="true" title="Tap to unassign" onClick={() => unassign(m.class_id, t.email)}>
                        {className(m.class_id)} ✕
                      </button>
                    ))}
                  </div>
                  {free.length > 0 && (
                    <div className="row-flex">
                      <select aria-label={`Assign a class to ${t.full_name || t.email}`} value={pick[t.email] || ''} onChange={(e) => setPick({ ...pick, [t.email]: e.target.value })} style={{ flex: 1, minWidth: 120 }}>
                        <option value="">Assign a class…</option>
                        {free.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <button className="btn ghost small" type="button" onClick={() => assignClass(t.email)}>Assign</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------------- students (CSV import) ---------------- */

// Accepts a few common column names so a school's existing spreadsheet works as is.
const ALIASES = {
  admission_no: ['admission_no', 'admission no', 'admission number', 'admissionno', 'adm no', 'adm_no', 'admn no'],
  name: ['name', 'student name', 'student', 'full name'],
  class: ['class', 'class name', 'section', 'grade', 'standard'],
  roll_no: ['roll_no', 'roll no', 'roll', 'roll number', 'rollno'],
  parent_email: ['parent_email', 'parent email', 'email', 'parent mail'],
  parent_phone: ['parent_phone', 'parent phone', 'phone', 'mobile', 'parent mobile', 'contact'],
};

function pickField(row, key) {
  for (const a of ALIASES[key]) {
    if (row[a] !== undefined && String(row[a]).trim() !== '') return String(row[a]).trim();
  }
  return '';
}

function parseRows(text) {
  const res = Papa.parse(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.replace(/^﻿/, '').trim().toLowerCase(),
  });
  const good = [];
  const bad = [];
  const seen = new Set();
  res.data.forEach((row, i) => {
    const line = i + 2; // row 1 is the header
    const admission_no = pickField(row, 'admission_no');
    const name = pickField(row, 'name');
    const cls = pickField(row, 'class');
    const rollRaw = pickField(row, 'roll_no');
    const email = pickField(row, 'parent_email').toLowerCase();
    const phone = pickField(row, 'parent_phone');
    const problems = [];
    if (!admission_no) problems.push('missing admission number');
    if (!name) problems.push('missing name');
    if (!cls) problems.push('missing class');
    if (email && !EMAIL.test(email)) problems.push('parent email is not valid');
    if (rollRaw && !/^\d+$/.test(rollRaw)) problems.push('roll number must be a number');
    if (admission_no && seen.has(admission_no)) problems.push('admission number repeated in this file');
    if (problems.length) { bad.push({ line, name: name || '(no name)', problems: problems.join(', ') }); return; }
    seen.add(admission_no);
    good.push({ admission_no, name, cls, roll_no: rollRaw ? parseInt(rollRaw, 10) : null, parent_email: email || null, parent_phone: phone || null });
  });
  return { good, bad };
}

function StudentsCard({ profile, classes, reload }) {
  const [parsed, setParsed] = useState(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function onFile(e) {
    const f = e.target.files?.[0];
    setResult(null);
    if (!f) return;
    setFileName(f.name);
    setParsed(parseRows(await f.text()));
  }

  async function importAll() {
    setBusy(true);
    setResult(null);
    try {
      // 1. make sure every class in the file exists (matching ignores case and spaces)
      const key = (s) => s.trim().toLowerCase();
      const have = new Map(classes.map((c) => [key(c.name), c.id]));
      const wanted = [...new Set(parsed.good.map((r) => r.cls.trim()))].filter((n) => !have.has(key(n)));
      if (wanted.length) {
        const { data, error } = await supabase
          .from('classes')
          .insert(wanted.map((n) => ({ school_id: profile.school_id, name: n })))
          .select('id, name');
        if (error) throw error;
        data.forEach((c) => have.set(key(c.name), c.id));
      }
      // 2. add or update students (the admission number identifies a student)
      const rows = parsed.good.map((r) => ({
        school_id: profile.school_id,
        class_id: have.get(key(r.cls)),
        admission_no: r.admission_no,
        roll_no: r.roll_no,
        name: r.name,
        parent_email: r.parent_email,
        parent_phone: r.parent_phone,
        active: true,
      }));
      for (let i = 0; i < rows.length; i += 400) {
        const { error } = await supabase.from('students').upsert(rows.slice(i, i + 400), { onConflict: 'school_id,admission_no' });
        if (error) throw error;
      }
      setResult({ type: 'ok', text: `Imported ${rows.length} students${wanted.length ? ` and created ${wanted.length} new ${wanted.length === 1 ? 'class' : 'classes'}` : ''}.` });
      setParsed(null);
      setFileName('');
      reload();
    } catch (e) {
      setResult({ type: 'error', text: e.message || 'Import failed. Nothing after the failing step was saved; fix the file and try again.' });
    }
    setBusy(false);
  }

  return (
    <div className="panel">
      <div className="ph">
        <h2>3. Students</h2>
        <p className="sub">
          Import a CSV file. Required columns: <code>admission_no</code>, <code>name</code>, <code>class</code>.
          Optional: <code>roll_no</code>, <code>parent_email</code>, <code>parent_phone</code>. Importing the same
          admission number again updates that student, so you can re-import after changes.
        </p>
      </div>
      <div className="body">
        <p className="sub">
          Parents see their child's attendance after creating an account with the same email as <code>parent_email</code>.
          <br />
          <a href="/students-sample.csv" download>Download a sample file</a>
        </p>
        <div className="field">
          <label className="lbl" htmlFor="csv">CSV file</label>
          <input id="csv" type="file" accept=".csv,text/csv" onChange={onFile} />
        </div>

        {parsed && (
          <div className="stack">
            <p>
              <b>{fileName}</b>: {parsed.good.length} students ready
              {parsed.bad.length > 0 && <>, <span className="error">{parsed.bad.length} rows have problems and will be skipped</span></>}.
            </p>
            {parsed.bad.length > 0 && (
              <div className="tw">
                <table style={{ minWidth: 0 }}>
                  <thead><tr><th>Row</th><th>Name</th><th>Problem</th></tr></thead>
                  <tbody>
                    {parsed.bad.slice(0, 20).map((b) => (
                      <tr key={b.line}><td>{b.line}</td><td>{b.name}</td><td className="error">{b.problems}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <button className="btn" type="button" disabled={busy || parsed.good.length === 0} onClick={importAll}>
              {busy ? 'Importing…' : `Import ${parsed.good.length} students`}
            </button>
          </div>
        )}
        {result && <p className={result.type === 'error' ? 'error' : 'ok'} role="status">{result.text}</p>}
      </div>
    </div>
  );
}
