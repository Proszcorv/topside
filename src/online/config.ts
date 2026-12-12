/**
 * Supabase project for the online results. The key is the project's
 * *publishable* (anon) key: it is meant to be public, and Row Level
 * Security (supabase/schema.sql) lets it only send results and call the
 * read functions. Never put the secret/service_role key here.
 *
 * Leave both empty to run fully offline: the online features then hide.
 */
export const SUPABASE_URL = 'https://wzvhvuypjpifvfyyzonx.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_y3VK4_Vsq6qee65a0qEI7w_q1Fz9SkY';
