-- Habit tracking.
--
-- Only the day entries live here. A habit's name, target and colour are
-- attributes on the block inside the page document, which means renaming
-- one is an ordinary undoable edit and a habit cannot outlive the block
-- that shows it.
--
-- `day` is a local calendar date as 'YYYY-MM-DD', never a timestamp: a
-- habit logged at 23:00 belongs to that evening, not to tomorrow in UTC.
CREATE TABLE habit_entries (
    habit_id TEXT    NOT NULL,
    day      TEXT    NOT NULL,
    count    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (habit_id, day)
) WITHOUT ROWID;

CREATE INDEX idx_habit_entries_day ON habit_entries(day);
