-- API tokens: only the SHA-256 of the token is stored, never the token.
CREATE TABLE api_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('viewer', 'editor', 'admin')),
  token_hash text NOT NULL UNIQUE,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz
);

-- Who acted. Older entries have no actor.
ALTER TABLE audit ADD COLUMN actor_id text, ADD COLUMN actor_kind text, ADD COLUMN actor_label text;
