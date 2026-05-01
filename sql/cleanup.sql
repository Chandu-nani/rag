-- ============================================================
-- RAG n8n · Cleanup Queries
-- Used by the Vector Store Cleanup workflow section.
-- ============================================================

-- Delete vector embeddings for a specific file
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'documents_pg') THEN
        EXECUTE 'DELETE FROM documents_pg WHERE metadata->>''file_id'' LIKE ''%' || $1 || '%''';
    END IF;
END
$$;

-- Delete tabular rows for a specific file
DELETE FROM document_rows
WHERE dataset_id LIKE '%' || $1 || '%';

-- Delete metadata record for a specific file
DELETE FROM document_metadata
WHERE id = $1;

-- ── Useful diagnostic queries ────────────────────────────────────────────────

-- List all ingested documents
SELECT id, title, url, created_at, schema IS NOT NULL AS has_schema
FROM document_metadata
ORDER BY created_at DESC;

-- Count chunks per document in the vector store
SELECT metadata->>'file_id'   AS file_id,
       metadata->>'file_title' AS title,
       COUNT(*)                 AS chunk_count
FROM documents_pg
GROUP BY 1, 2
ORDER BY 3 DESC;

-- Check tabular row counts per file
SELECT dm.title, COUNT(dr.id) AS row_count
FROM document_rows dr
JOIN document_metadata dm ON dm.id = dr.dataset_id
GROUP BY dm.title
ORDER BY 2 DESC;
