-- ============================================================
-- RAG n8n · Database Setup
-- Run each statement once before activating the workflow.
-- Requires: pgvector extension enabled on your Postgres instance.
-- ============================================================

-- 1. Enable pgvector
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Document metadata (one row per file in Google Drive)
CREATE TABLE IF NOT EXISTS document_metadata (
    id         TEXT PRIMARY KEY,       -- Google Drive file ID
    title      TEXT,                   -- File name
    url        TEXT,                   -- webViewLink
    created_at TIMESTAMP DEFAULT NOW(),
    schema     TEXT                    -- Column names for CSV/Excel files (JSON array)
);

-- 3. Tabular row storage (CSV / Excel files)
CREATE TABLE IF NOT EXISTS document_rows (
    id         SERIAL PRIMARY KEY,
    dataset_id TEXT REFERENCES document_metadata(id) ON DELETE CASCADE,
    row_data   JSONB
);
CREATE INDEX IF NOT EXISTS idx_document_rows_dataset ON document_rows(dataset_id);

-- 4. Vector store (auto-created by n8n PGVector node, but shown here for reference)
-- n8n will create "documents_pg" automatically on first run.
-- If you need to create it manually:
--
-- CREATE TABLE IF NOT EXISTS documents_pg (
--     id        BIGSERIAL PRIMARY KEY,
--     text      TEXT,
--     metadata  JSONB,
--     embedding VECTOR(768)   -- 768 dims for gemini-embedding-001
-- );
-- CREATE INDEX IF NOT EXISTS idx_documents_pg_embedding
--     ON documents_pg USING ivfflat (embedding vector_cosine_ops);
