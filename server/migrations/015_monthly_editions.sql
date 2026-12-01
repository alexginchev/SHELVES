CREATE TABLE monthly_editions (
 month TEXT NOT NULL,
 genre TEXT NOT NULL,
 payload TEXT NOT NULL,
 published_at INTEGER NOT NULL,
 PRIMARY KEY(month, genre)
);
CREATE TABLE monthly_editorial_jobs (
 month TEXT NOT NULL,
 genre TEXT NOT NULL,
 lease_until INTEGER NOT NULL,
 retry_after INTEGER NOT NULL,
 PRIMARY KEY(month, genre)
);
