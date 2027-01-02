import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | undefined;

/** The browser's link to Supabase, used only for logging in. Null when this copy has no keys. */
export function getSupabase() {
  if (!url || !key) return null;
  return (client ??= createClient(url, key));
}
