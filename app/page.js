'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Shell, { HOME, useCurrent } from '@/components/Shell';

// "/" sends each person to their own home: principal, teacher or parent.
export default function Home() {
  return (
    <Shell>
      <Go />
    </Shell>
  );
}

function Go() {
  const { profile } = useCurrent();
  const router = useRouter();
  useEffect(() => {
    router.replace(HOME[profile.role]);
  }, [profile, router]);
  return <p className="center muted">Opening your page…</p>;
}
