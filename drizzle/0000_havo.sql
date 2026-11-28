CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, login TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL, name TEXT NOT NULL, username TEXT COLLATE NOCASE,
  avatar TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
  disabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS user_username ON users(username) WHERE username IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS login_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, until_ms INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS contacts (
  owner TEXT NOT NULL REFERENCES users(id), peer TEXT NOT NULL REFERENCES users(id),
  alias TEXT NOT NULL DEFAULT '', wallpaper TEXT NOT NULL DEFAULT '', PRIMARY KEY(owner,peer)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, type TEXT NOT NULL,
  size INTEGER NOT NULL, created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY, sender_id TEXT NOT NULL REFERENCES users(id), recipient_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL DEFAULT '', attachment_id TEXT REFERENCES attachments(id),
  once_only INTEGER NOT NULL DEFAULT 0, consumed_at TEXT, reply_to TEXT REFERENCES messages(id),
  forwarded INTEGER NOT NULL DEFAULT 0, source_id TEXT REFERENCES messages(id), created_at TEXT NOT NULL, edited_at TEXT, deleted_at TEXT
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS message_pair ON messages(sender_id, recipient_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS message_source ON messages(source_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS revisions (
  id TEXT PRIMARY KEY, message_id TEXT NOT NULL REFERENCES messages(id), text TEXT NOT NULL,
  attachment_id TEXT REFERENCES attachments(id), edited_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS revision_message ON revisions(message_id,edited_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS email_identities (
  user_id TEXT PRIMARY KEY REFERENCES users(id), email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  verified_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS pending_email (
  digest TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, password_hash TEXT NOT NULL,
  name TEXT NOT NULL, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pending_email_address ON pending_email(email);
