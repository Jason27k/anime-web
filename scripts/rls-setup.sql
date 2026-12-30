-- Table privileges for Neon's JWT roles. Run after `npm run db:push`
-- (which creates the tables and RLS policies from src/lib/schema.ts):
--
--   npm run db:grants
--
-- Idempotent. Needs the `authenticated` / `anonymous` roles and the
-- pg_session_jwt extension (created by Neon when the Data API is enabled).
-- No Neon auth provider is needed: the app sets the user id itself
-- (see asUser() in src/lib/db.ts). Policies live in the Drizzle schema.

GRANT USAGE ON SCHEMA public TO authenticated, anonymous;

-- User data: RLS policies restrict rows to auth.user_id().
GRANT SELECT, INSERT, UPDATE, DELETE ON my_animes TO authenticated;
GRANT USAGE ON SEQUENCE my_animes_id_seq TO authenticated;

-- Public catalog: read-only for JWT roles; only the owner (sync job) writes.
GRANT SELECT ON anime, airing_episode TO authenticated, anonymous;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON anime, airing_episode FROM authenticated, anonymous;

-- Internal.
REVOKE ALL ON sync_state, hidden_anime FROM authenticated, anonymous;
