import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '';
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY ?? '';
const svc  = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

export const publicClient  = () => createClient(url, anon);
export const serviceClient = () => createClient(url, svc);
