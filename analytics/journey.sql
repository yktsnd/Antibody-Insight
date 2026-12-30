CREATE TABLE IF NOT EXISTS journey (
 day TEXT NOT NULL, visit TEXT NOT NULL, seq INTEGER NOT NULL,
 elapsed INTEGER NOT NULL, source TEXT NOT NULL, screen TEXT NOT NULL,
 pane TEXT NOT NULL, action TEXT NOT NULL, audience TEXT NOT NULL,
 UNIQUE (visit,seq)
);
CREATE INDEX IF NOT EXISTS journey_day ON journey(day);
