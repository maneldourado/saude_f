USE continental_saude;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) NOT NULL,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (version)
) ENGINE=InnoDB;

SET @employee_code_column_exists = (
  SELECT COUNT(*)
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'app_users'
    AND column_name = 'employee_code'
);
SET @employee_code_column_ddl = IF(
  @employee_code_column_exists = 0,
  'ALTER TABLE app_users ADD COLUMN employee_code VARCHAR(64) NULL AFTER display_name',
  'SELECT 1'
);
PREPARE employee_code_column_stmt FROM @employee_code_column_ddl;
EXECUTE employee_code_column_stmt;
DEALLOCATE PREPARE employee_code_column_stmt;

SET @employee_code_index_exists = (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'app_users'
    AND index_name = 'uq_app_users_employee_code'
);
SET @employee_code_index_ddl = IF(
  @employee_code_index_exists = 0,
  'ALTER TABLE app_users ADD UNIQUE KEY uq_app_users_employee_code (employee_code)',
  'SELECT 1'
);
PREPARE employee_code_index_stmt FROM @employee_code_index_ddl;
EXECUTE employee_code_index_stmt;
DEALLOCATE PREPARE employee_code_index_stmt;

INSERT IGNORE INTO schema_migrations (version)
VALUES ('003_user_employee_link');
