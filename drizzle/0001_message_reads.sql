CREATE TABLE IF NOT EXISTS message_reads (
  message_id TEXT PRIMARY KEY REFERENCES messages(id),
  read_at TEXT NOT NULL
);
