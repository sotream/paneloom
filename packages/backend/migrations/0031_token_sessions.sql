-- Token sessions (token-session-and-signout): which kind of actor a session row stands for.
-- 'user' is a person of the identity provider; 'static' is AUTH_TOKEN; 'token' is an API token (person_id is its id).
ALTER TABLE sessions ADD COLUMN actor_kind text NOT NULL DEFAULT 'user';
