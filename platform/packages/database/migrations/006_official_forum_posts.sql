ALTER TABLE ideas ADD COLUMN official_kind text CHECK (
  official_kind IS NULL OR (
    official_kind IN ('trial', 'announcement', 'guide') AND
    channel = 'post' AND NOT anonymous
  )
);
CREATE INDEX ideas_official_recent_idx ON ideas (created_at DESC, id DESC)
  WHERE official_kind IS NOT NULL AND deleted_at IS NULL;
