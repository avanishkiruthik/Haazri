import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// False until .env.local (or the Vercel environment variables) is filled in.
export const configured = Boolean(url && key);

// Placeholder values keep the app loading, so it can show a setup message
// instead of crashing before the keys exist.
export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-key');
