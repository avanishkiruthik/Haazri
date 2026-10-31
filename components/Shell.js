'use client';

import { createContext, useContext, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase, configured } from '@/lib/supabase';
import { useProfile } from '@/lib/auth';

const Ctx = createContext(null);
export const useCurrent = () => useContext(Ctx);

export const HOME = { admin: '/admin', teacher: '/teacher', parent: '/parent' };

const NAV = {
  admin: [
    ['/admin', 'Dashboard'],
    ['/admin/reports', 'Reports'],
    ['/admin/setup', 'Setup'],
  ],
  teacher: [['/teacher', 'My classes']],
  parent: [['/parent', 'My children']],
};

const Tick = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M4 10.5l4 4 8-9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// Wraps every signed-in page: checks the login, checks the role, draws the header.
export default function Shell({ roles, children }) {
  const router = useRouter();
  const pathname = usePathname();
  const { loading, session, profile } = useProfile();

  useEffect(() => {
    if (loading) return;
    if (configured && !session) router.replace('/login');
    else if (profile && roles && !roles.includes(profile.role)) router.replace(HOME[profile.role]);
  }, [loading, session, profile, roles, router]);

  async function signOut() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  if (!configured) {
    return (
      <div className="wrap narrow">
        <div className="panel pad stack">
          <h2>One setup step left</h2>
          <p>
            The app can't reach its database yet. Create a file called <code>.env.local</code> with your Supabase URL and
            key, then restart. On Vercel, add the same two variables under Settings, then Environment Variables. The
            README has the exact steps.
          </p>
        </div>
      </div>
    );
  }

  if (loading || !session) return <p className="center muted">Loading…</p>;

  if (!profile) {
    return (
      <div className="wrap narrow">
        <div className="panel pad stack">
          <h2>Your account isn't linked to a school yet</h2>
          <p>
            You are signed in as <b>{session.user.email}</b>. Ask your school to add this exact email address: as a
            teacher in Setup, or as the parent email on your child's record. Then check again.
          </p>
          <div className="btns">
            <button className="btn" onClick={() => window.location.reload()}>Check again</button>
            <button className="btn ghost" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </div>
    );
  }

  if (roles && !roles.includes(profile.role)) return <p className="center muted">Loading…</p>;

  const nav = NAV[profile.role] || [];
  const isActive = (href) => (href === HOME[profile.role] ? pathname === href : pathname.startsWith(href));

  return (
    <Ctx.Provider value={{ profile, session }}>
      <div className="wrap">
        <header className="top">
          <Link href={HOME[profile.role]} className="brand">
            <span className="mark"><Tick /></span>
            Haazri
          </Link>
          <div className="who">
            <span>{profile.schools?.name}</span>
            <span className="muted">{profile.full_name || profile.email} · {profile.role}</span>
          </div>
        </header>

        {nav.length > 1 && (
          <nav className="tabs" style={{ gridTemplateColumns: `repeat(${nav.length}, 1fr)` }} aria-label="Sections">
            {nav.map(([href, label]) => (
              <Link key={href} href={href} className="tab" aria-current={isActive(href) ? 'page' : undefined}>
                {label}
              </Link>
            ))}
          </nav>
        )}

        {children}

        <footer className="foot">
          <span>Signed in as {profile.email}</span>
          <button className="link" onClick={signOut}>Sign out</button>
        </footer>
      </div>
    </Ctx.Provider>
  );
}
