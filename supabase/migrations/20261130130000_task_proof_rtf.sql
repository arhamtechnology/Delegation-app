-- RTF documents can be proofs too, beside PDF, Word and Excel (20261130120000_task_proof_documents.sql).
update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types, 'application/rtf')
where id = 'task-proofs' and not ('application/rtf' = any(allowed_mime_types));

-- Rollback:
-- update storage.buckets set allowed_mime_types = array_remove(allowed_mime_types, 'application/rtf') where id = 'task-proofs';
