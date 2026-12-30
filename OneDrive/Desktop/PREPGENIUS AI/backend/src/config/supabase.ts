import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

let adminClient: SupabaseClient | null = null;
let authClient: SupabaseClient | null = null;

/**
 * Service-role Supabase client for verified backend operations & private Storage signed URLs.
 * Every controller MUST verify the caller's JWT and scope queries to the authenticated user's ID.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new AppError(
      'Supabase admin configuration is incomplete. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      503,
      'SUPABASE_ADMIN_NOT_CONFIGURED'
    );
  }
  if (!adminClient) {
    adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClient;
}

/**
 * Public/anon Supabase Auth client for verifying user tokens, password auth, and OAuth flows.
 */
export function getSupabaseAuthClient(): SupabaseClient {
  const key = env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env.SUPABASE_URL || !key) {
    throw new AppError(
      'Supabase Auth client is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY.',
      503,
      'SUPABASE_NOT_CONFIGURED'
    );
  }
  if (!authClient) {
    authClient = createClient(env.SUPABASE_URL, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return authClient;
}

/**
 * Creates a request-scoped Supabase client carrying the authenticated user's JWT
 * so Postgres Row Level Security (RLS) policies enforce ownership natively.
 */
export function getSupabaseUserClient(accessToken: string): SupabaseClient {
  const key = env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env.SUPABASE_URL || !key) {
    throw new AppError(
      'Supabase configuration missing.',
      503,
      'SUPABASE_NOT_CONFIGURED'
    );
  }
  return createClient(env.SUPABASE_URL, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

/**
 * Returns an RLS-enforced client when a user access token is present,
 * falling back to admin client only for background system tasks when configured.
 */
export function getDbClient(accessToken?: string): SupabaseClient {
  if (accessToken) {
    return getSupabaseUserClient(accessToken);
  }
  return getSupabaseAdmin();
}

