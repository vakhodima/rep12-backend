CREATE TABLE IF NOT EXISTS rep12_log_comment (
    id SERIAL PRIMARY KEY,
    workoutlog_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    created TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT fk_logc_log FOREIGN KEY (workoutlog_id) REFERENCES manager_workoutlog(id) ON DELETE CASCADE,
    CONSTRAINT fk_logc_user FOREIGN KEY (user_id) REFERENCES auth_user(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_rep12_logc_log ON rep12_log_comment(workoutlog_id);
CREATE INDEX IF NOT EXISTS idx_rep12_logc_created ON rep12_log_comment(created DESC);
