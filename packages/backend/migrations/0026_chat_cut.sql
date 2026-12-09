-- The highest message seq at the last source change that kept the chat (change change-source-in-chat).
-- Nullable, no backfill: a dashboard that never changed its source in the chat has no cut.
ALTER TABLE dashboards ADD COLUMN chat_from_seq bigint;
