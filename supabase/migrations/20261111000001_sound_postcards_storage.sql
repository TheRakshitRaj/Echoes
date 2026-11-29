-- Sound Postcards: Storage Bucket and Policies Migration
-- Phase 2: Private "postcards" Bucket and Folder Isolation

-- 1. Create the private "postcards" bucket if it does not exist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'postcards',
    'postcards',
    false,
    1048576, -- 1MB file size limit
    ARRAY['audio/m4a', 'audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/mpeg', 'audio/*']
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 1048576,
    allowed_mime_types = ARRAY['audio/m4a', 'audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/mpeg', 'audio/*'];

-- 2. Storage RLS Policies
-- Allow authenticated users to INSERT audio into their own folder ({user_id}/*)
DROP POLICY IF EXISTS "Authenticated users can upload postcards to their folder" ON storage.objects;
CREATE POLICY "Authenticated users can upload postcards to their folder"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'postcards'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Allow users to DELETE their own audio files
DROP POLICY IF EXISTS "Users can delete their own postcards audio" ON storage.objects;
CREATE POLICY "Users can delete their own postcards audio"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'postcards'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- NOTE: NO SELECT / READ policy is created for storage.objects.
-- Clients cannot read or download audio directly from storage.
-- Only the Edge Function (using SUPABASE_SERVICE_ROLE_KEY) creates signed URLs after verifying distance.

