'use client';

import { useEffect, useState } from 'react';
import { supabase, configured } from './supabase';

const PROFILE_FIELDS = 'id, school_id, role, full_name, email, schools(name)';

// Loads the signed-in user and their profile (school and role).
// If the user has no profile yet, asks the database to link one. This covers a
// teacher who signed up before the principal added their email.
export function useProfile() {
  const [state, setState] = useState({ loading: true, session: null, profile: null });

  useEffect(() => {
    let off = false;

    async function load() {
      if (!configured) {
        if (!off) setState({ loading: false, session: null, profile: null });
        return;
      }
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) {
        if (!off) setState({ loading: false, session: null, profile: null });
        return;
      }
      const query = () =>
        supabase.from('profiles').select(PROFILE_FIELDS).eq('id', session.user.id).maybeSingle();
      let { data: profile } = await query();
      if (!profile) {
        await supabase.rpc('claim_profile');
        ({ data: profile } = await query());
      }
      if (!off) setState({ loading: false, session, profile: profile || null });
    }

    load();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && !off) setState({ loading: false, session: null, profile: null });
    });
    return () => {
      off = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}
