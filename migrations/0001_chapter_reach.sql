CREATE TABLE chapter_reach (
	day TEXT NOT NULL,
	page TEXT NOT NULL,
	chapter TEXT NOT NULL,
	views INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, page, chapter)
) WITHOUT ROWID;
