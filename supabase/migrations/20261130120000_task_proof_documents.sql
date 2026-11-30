-- Proofs can also be PDF, Word or Excel files. Images are still shrunk in the browser (under 2 MB);
-- documents upload unchanged, so the bucket allows up to 10 MB. Paths and policies are unchanged.
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array[
      'image/webp', 'image/jpeg', 'image/png',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ]
where id = 'task-proofs';

-- Rollback:
-- update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'] where id = 'task-proofs';
