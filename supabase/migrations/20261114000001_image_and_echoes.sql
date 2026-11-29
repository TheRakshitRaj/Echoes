-- Migration: image_path on postcards + echoes feature (Phase 6)
-- 1. Add image_path column to postcards (nullable — image is optional)
ALTER TABLE public.postcards
  ADD COLUMN IF NOT EXISTS image_path TEXT;

-- 2. Add echoes_count to postcards
ALTER TABLE public.postcards
  ADD COLUMN IF NOT EXISTS echoes_count INT NOT NULL DEFAULT 0;

-- 3. Echoes table
CREATE TABLE IF NOT EXISTS public.echoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  postcard_id UUID NOT NULL REFERENCES public.postcards(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  audio_path TEXT NOT NULL,
  duration_sec INT NOT NULL DEFAULT 0,
  reports_count INT NOT NULL DEFAULT 0,
  is_hidden BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  -- One echo per user per postcard (anti-spam)
  UNIQUE(postcard_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_echoes_postcard_id ON public.echoes (postcard_id);

-- 4. Echo reports table
CREATE TABLE IF NOT EXISTS public.echo_reports (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  echo_id UUID NOT NULL REFERENCES public.echoes(id) ON DELETE CASCADE,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (user_id, echo_id)
);

-- 5. RLS on new tables
ALTER TABLE public.echoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.echo_reports ENABLE ROW LEVEL SECURITY;

-- Users can SELECT and DELETE only their own echoes
CREATE POLICY "Users can read their own echoes"
  ON public.echoes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own echoes"
  ON public.echoes FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- echo_reports: no direct access (RPC only)

-- 6. Update nearby_postcards to return echoes_count and image_path
DROP FUNCTION IF EXISTS public.nearby_postcards(FLOAT, FLOAT, INT);
CREATE OR REPLACE FUNCTION public.nearby_postcards(
  user_lat FLOAT,
  user_lng FLOAT,
  radius_m INT DEFAULT 300
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  duration_sec INT,
  likes_count INT,
  echoes_count INT,
  lat FLOAT,
  lng FLOAT,
  distance_m FLOAT,
  liked_by_me BOOLEAN,
  username TEXT,
  image_path TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  user_geom geography;
  current_uid UUID;
BEGIN
  current_uid := auth.uid();
  user_geom := ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography;

  RETURN QUERY
  SELECT
    p.id,
    p.title,
    p.duration_sec,
    p.likes_count,
    p.echoes_count,
    ST_Y(p.location::geometry) AS lat,
    ST_X(p.location::geometry) AS lng,
    ROUND(ST_Distance(p.location, user_geom)::numeric, 1)::float AS distance_m,
    EXISTS(
      SELECT 1 FROM public.likes l
      WHERE l.postcard_id = p.id AND l.user_id = current_uid
    ) AS liked_by_me,
    COALESCE(prof.username, 'anonymous') AS username,
    p.image_path
  FROM public.postcards p
  LEFT JOIN public.profiles prof ON prof.id = p.user_id
  WHERE p.is_hidden = false
    AND ST_DWithin(p.location, user_geom, radius_m)
  ORDER BY p.location <-> user_geom
  LIMIT 30;
END;
$$;

-- 7. Update create_postcard to accept optional image_path
CREATE OR REPLACE FUNCTION public.create_postcard(
  title TEXT,
  audio_path TEXT,
  duration_sec INT,
  lat FLOAT,
  lng FLOAT,
  image_path TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  new_id UUID;
  current_uid UUID;
BEGIN
  current_uid := auth.uid();
  IF current_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Validate audio storage path: {user_id}/{filename}
  IF audio_path NOT LIKE (current_uid::text || '/%') THEN
    RAISE EXCEPTION 'Invalid audio storage path';
  END IF;

  -- Validate image path if provided
  IF image_path IS NOT NULL AND image_path NOT LIKE (current_uid::text || '/%') THEN
    RAISE EXCEPTION 'Invalid image storage path';
  END IF;

  INSERT INTO public.postcards (
    user_id, title, audio_path, duration_sec, location, image_path
  )
  VALUES (
    current_uid,
    title,
    audio_path,
    duration_sec,
    ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography,
    image_path
  )
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

-- 8. RPC: create_echo — server-side distance check before inserting
CREATE OR REPLACE FUNCTION public.create_echo(
  p_postcard_id UUID,
  p_audio_path TEXT,
  p_duration_sec INT,
  user_lat FLOAT,
  user_lng FLOAT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  current_uid UUID;
  user_geom geography;
  postcard_rec RECORD;
  dist_m FLOAT;
  new_id UUID;
BEGIN
  current_uid := auth.uid();
  IF current_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_audio_path NOT LIKE (current_uid::text || '/%') THEN
    RAISE EXCEPTION 'Invalid audio storage path';
  END IF;

  user_geom := ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography;

  SELECT p.id, p.unlock_radius_m, p.is_hidden,
         ROUND(ST_Distance(p.location, user_geom)::numeric, 1)::float AS dist
  INTO postcard_rec
  FROM public.postcards p
  WHERE p.id = p_postcard_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Postcard not found';
  END IF;

  IF postcard_rec.is_hidden THEN
    RAISE EXCEPTION 'Postcard is hidden';
  END IF;

  IF postcard_rec.dist > postcard_rec.unlock_radius_m THEN
    RAISE EXCEPTION 'Too far away: % m (need within % m)', postcard_rec.dist, postcard_rec.unlock_radius_m;
  END IF;

  INSERT INTO public.echoes (postcard_id, user_id, audio_path, duration_sec)
  VALUES (p_postcard_id, current_uid, p_audio_path, p_duration_sec)
  RETURNING id INTO new_id;

  -- Keep echoes_count in sync
  UPDATE public.postcards
  SET echoes_count = echoes_count + 1
  WHERE id = p_postcard_id;

  RETURN new_id;
END;
$$;

-- 9. RPC: report_echo
CREATE OR REPLACE FUNCTION public.report_echo(
  p_echo_id UUID,
  p_reason TEXT DEFAULT ''
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  current_uid UUID;
  new_count INT;
BEGIN
  current_uid := auth.uid();
  IF current_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.echo_reports (user_id, echo_id, reason)
  VALUES (current_uid, p_echo_id, p_reason)
  ON CONFLICT (user_id, echo_id) DO NOTHING;

  SELECT COUNT(*) FROM public.echo_reports
  WHERE echo_id = p_echo_id
  INTO new_count;

  UPDATE public.echoes
  SET reports_count = new_count,
      is_hidden = (new_count >= 3)
  WHERE id = p_echo_id;

  -- Decrement echoes_count if newly hidden
  IF new_count = 3 THEN
    UPDATE public.postcards SET echoes_count = GREATEST(0, echoes_count - 1)
    WHERE id = (SELECT postcard_id FROM public.echoes WHERE id = p_echo_id);
  END IF;

  RETURN (new_count >= 3);
END;
$$;

-- 10. RPC: delete_echo (owner only)
CREATE OR REPLACE FUNCTION public.delete_echo(
  p_echo_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  current_uid UUID;
  echo_rec RECORD;
BEGIN
  current_uid := auth.uid();
  IF current_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id, postcard_id, user_id, is_hidden INTO echo_rec
  FROM public.echoes WHERE id = p_echo_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Echo not found';
  END IF;

  IF echo_rec.user_id != current_uid THEN
    RAISE EXCEPTION 'Not the owner';
  END IF;

  DELETE FROM public.echoes WHERE id = p_echo_id;

  -- Decrement echoes_count (only if was visible)
  IF NOT echo_rec.is_hidden THEN
    UPDATE public.postcards SET echoes_count = GREATEST(0, echoes_count - 1)
    WHERE id = echo_rec.postcard_id;
  END IF;
END;
$$;

-- 11. Update check_postcard_distance to also return image_path (for edge function)
DROP FUNCTION IF EXISTS public.check_postcard_distance(UUID, FLOAT, FLOAT);
CREATE OR REPLACE FUNCTION public.check_postcard_distance(
  p_postcard_id UUID,
  user_lat FLOAT,
  user_lng FLOAT
)
RETURNS TABLE (
  id UUID,
  audio_path TEXT,
  image_path TEXT,
  unlock_radius_m INT,
  is_hidden BOOLEAN,
  distance_m FLOAT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  user_geom geography;
BEGIN
  user_geom := ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography;

  RETURN QUERY
  SELECT
    p.id,
    p.audio_path,
    p.image_path,
    p.unlock_radius_m,
    p.is_hidden,
    ROUND(ST_Distance(p.location, user_geom)::numeric, 1)::float AS distance_m
  FROM public.postcards p
  WHERE p.id = p_postcard_id;
END;
$$;

-- 12. Grant permissions
GRANT EXECUTE ON FUNCTION public.nearby_postcards(FLOAT, FLOAT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_postcard(TEXT, TEXT, INT, FLOAT, FLOAT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_echo(UUID, TEXT, INT, FLOAT, FLOAT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_echo(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_echo(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_postcard_distance(UUID, FLOAT, FLOAT) TO authenticated, service_role;

