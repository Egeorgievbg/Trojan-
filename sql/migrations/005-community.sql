-- Separate shared discussion; existing private messages and survey records are untouched.
CREATE TABLE IF NOT EXISTS t27_group_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_key TEXT NOT NULL,
  household_id TEXT REFERENCES households(id),
  sender_role TEXT NOT NULL CHECK (sender_role IN ('guest','admin')),
  client_id UUID NOT NULL,
  topic TEXT NOT NULL CHECK (topic IN ('general','menu','shopping','organization')),
  recipe_id TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sender_key,client_id),
  CHECK ((sender_role='guest' AND household_id IS NOT NULL AND sender_key=household_id)
    OR (sender_role='admin' AND household_id IS NULL AND sender_key='organizer'))
);
CREATE INDEX IF NOT EXISTS t27_group_messages_topic_created_idx ON t27_group_messages(topic,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS t27_group_messages_sender_created_idx ON t27_group_messages(sender_key,created_at DESC);
