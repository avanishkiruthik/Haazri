'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, configured } from '@/lib/supabase';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState('signin'); // signin | signup
  const [kind, setKind] = useState('member'); // member (teacher/parent) | school (principal)
  const [form, setForm] = useState({ name: '', school: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const email = form.email.trim().toLowerCase();

    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password: form.password });
      if (error) setMsg({ type: 'error', text: error.message });
      else router.replace('/');
    } else {
      const data = { full_name: form.name.trim() };
      if (kind === 'school') data.school_name = form.school.trim();
      const { data: res, error } = await supabase.auth.signUp({
        email,
        password: form.password,
        options: { data },
      });
      if (error) setMsg({ type: 'error', text: error.message });
      else if (res.session) router.replace('/');
      else setMsg({ type: 'ok', text: 'Account created. Open the confirmation link we emailed you, then sign in.' });
    }
    setBusy(false);
  }

  if (!configured) {
    return (
      <div className="wrap narrow">
        <div className="panel authcard">
          <h2>One setup step left</h2>
          <p>
            Add your Supabase URL and key to <code>.env.local</code> (or to the Vercel environment variables), then
            restart. The README has the steps.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap narrow">
      <div className="panel authcard">
        <div className="brand">Haazri</div>
        <p className="sub">School attendance for teachers, parents and principals.</p>

        <div className="seg" role="group" aria-label="Sign in or create account">
          <button type="button" className="segb" aria-pressed={mode === 'signin'} onClick={() => setMode('signin')}>
            Sign in
          </button>
          <button type="button" className="segb" aria-pressed={mode === 'signup'} onClick={() => setMode('signup')}>
            Create account
          </button>
        </div>

        <form className="stack" onSubmit={submit}>
          {mode === 'signup' && (
            <>
              <label className="radio">
                <input type="radio" name="kind" checked={kind === 'member'} onChange={() => setKind('member')} />
                <span>
                  <b>I'm a teacher or parent</b>
                  <br />
                  <span className="sub">Use the email address your school has on file for you.</span>
                </span>
              </label>
              <label className="radio">
                <input type="radio" name="kind" checked={kind === 'school'} onChange={() => setKind('school')} />
                <span>
                  <b>I'm a principal setting up a school</b>
                  <br />
                  <span className="sub">Creates your school and makes you its admin.</span>
                </span>
              </label>

              <div className="field">
                <label className="lbl" htmlFor="name">Your name</label>
                <input id="name" value={form.name} onChange={set('name')} autoComplete="name" required />
              </div>
              {kind === 'school' && (
                <div className="field">
                  <label className="lbl" htmlFor="school">School name</label>
                  <input id="school" value={form.school} onChange={set('school')} required />
                </div>
              )}
            </>
          )}

          <div className="field">
            <label className="lbl" htmlFor="email">Email</label>
            <input id="email" type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={form.password}
              onChange={set('password')}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              minLength={8}
              required
            />
          </div>

          {msg && <p className={msg.type === 'error' ? 'error' : 'ok'} role="status">{msg.text}</p>}

          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}
