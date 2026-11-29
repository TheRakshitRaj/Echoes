-- Update postcards bucket to allow image mime types and larger file size (up to 5MB for images + audio)
UPDATE storage.buckets
SET 
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY[
    'audio/m4a', 'audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/mpeg', 'audio/*',
    'image/jpeg', 'image/png', 'image/webp', 'image/*'
  ]
WHERE id = 'postcards';

