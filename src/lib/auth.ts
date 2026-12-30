"use client";

import { useSyncExternalStore } from "react";
import type { AuthError, Session } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";

/*
 * Who is using this browser. Either a real Supabase account or the demo account,
 * which lets visitors look around without signing up.
 *
 * This only decides what the screens show. The server must check the login token itself.
 */

export type User = { id: string; name: string; email: string; isDemo: boolean };

export const DEMO_USER: User = {
  id: "demo",
  name: "Alex Morgan",
  email: "alex@example.com",
  isDemo: true,
};
const DEMO_KEY = "alarina.demo.v1";
const INVITE_KEY = "alarina.invite.v1";

let user: User | null | undefined; // undefined until we have checked
let started = false;
const listeners = new Set<() => void>();

function readUser(session: Session | null): User | null {
  if (session) {
    const email = session.user.email ?? "";
    const name = String(session.user.user_metadata.name || email.split("@")[0]);
    return { id: session.user.id, name, email, isDemo: false };
  }
  return window.localStorage.getItem(DEMO_KEY) ? DEMO_USER : null;
}

function show(session: Session | null) {
  user = readUser(session);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    const supabase = getSupabase();
    // Runs once with the saved session, then again on every log in and log out, in any tab.
    if (supabase) supabase.auth.onAuthStateChange((_, session) => show(session));
    else show(null);
  }
  return () => {
    listeners.delete(listener);
  };
}

/** The current user, null when logged out, or undefined while we're still checking. */
export function useUser() {
  return useSyncExternalStore(subscribe, () => user, () => undefined);
}

/** Proves to our server who is asking. Supabase renews it when it is about to expire. */
export async function accessToken() {
  const { data } = (await getSupabase()?.auth.getSession()) ?? {};
  return data?.session?.access_token ?? "";
}

/* ---------- invites opened before logging in ---------- */

export function rememberInvite(code: string) {
  window.localStorage.setItem(INVITE_KEY, code);
}

/** Where to go after logging in: the invite they came for, or their deals. */
function afterLogin() {
  const code = window.localStorage.getItem(INVITE_KEY);
  return code ? `/app/join/${encodeURIComponent(code)}` : "/app";
}

export function takeAfterLogin() {
  const path = afterLogin();
  window.localStorage.removeItem(INVITE_KEY);
  return path;
}

/* ---------- actions: each returns an error to show, or null ---------- */

const NOT_SET_UP = "Accounts aren't set up on this copy of Alarina. Use the demo account instead.";

function explain(error: AuthError) {
  if (error.code === "invalid_credentials") return "That email or password isn't right.";
  if (error.code === "email_not_confirmed") return "Open the link we emailed you first, then log in.";
  return error.message;
}

export async function logIn(email: string, password: string) {
  const supabase = getSupabase();
  if (!supabase) return NOT_SET_UP;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error && explain(error);
}

export async function signUp(name: string, email: string, password: string) {
  const supabase = getSupabase();
  if (!supabase) return { error: NOT_SET_UP, checkEmail: false };
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name }, emailRedirectTo: window.location.origin + afterLogin() },
  });
  // No session means Supabase sent an email to confirm the address first.
  return { error: error && explain(error), checkEmail: !error && !data.session };
}

export async function enterDemo() {
  await logOut();
  window.localStorage.setItem(DEMO_KEY, "1");
  show(null);
}

export async function logOut() {
  window.localStorage.removeItem(DEMO_KEY);
  await getSupabase()?.auth.signOut({ scope: "local" }); // this browser only, not your other devices
  show(null);
}
