-- Read rows for a module, ordered by a JSON field.
SELECT id, payload, created_at
FROM colaboradores
ORDER BY JSON_EXTRACT(payload, '$."nome"') ASC;

-- Insert a record. The API serializes the payload and binds it as a parameter.
INSERT INTO colaboradores (payload)
VALUES (JSON_OBJECT('codigo', 'EMP-001', 'nome', 'Exemplo'));

-- Update matching records without constructing SQL from request values.
UPDATE colaboradores
SET payload = JSON_SET(payload, '$."departamento"', CAST('"Operações"' AS JSON)),
    updated_at = CURRENT_TIMESTAMP(3)
WHERE id = 1;

-- Delete a row by its primary key.
DELETE FROM colaboradores WHERE id = 1;

-- Count rows for the dashboard.
SELECT COUNT(*) AS total FROM atestados;

-- Check that the schema migration has been applied.
SELECT version, applied_at
FROM schema_migrations
ORDER BY applied_at DESC;

-- Least-privilege application account (run as a MySQL administrator and
-- replace the placeholder before executing).
CREATE USER 'continental_app'@'localhost' IDENTIFIED BY 'REPLACE_WITH_A_STRONG_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON continental_saude.* TO 'continental_app'@'localhost';
