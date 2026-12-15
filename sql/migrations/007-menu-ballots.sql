-- Menu-only family choices. These rows never update personal survey answers.
CREATE TABLE IF NOT EXISTS t27_menu_ballots (
  household_id text PRIMARY KEY REFERENCES households(id) ON DELETE CASCADE,
  selections jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(selections) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
