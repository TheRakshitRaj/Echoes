-- Sound Postcards: Database Initialization Migration
-- Phase 1: PostGIS, Tables, RPC Functions, Triggers, and RLS Policies

-- 1. Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

-- 2. Profiles Table
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Auto-create profile trigger on auth.users insert
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
    INSERT INTO public.profiles (id, username)
    VALUES (
        NEW.id,
        COALESCE(
            NEW.raw_user_meta_data->>'username',
            'user_' || substr(NEW.id::text, 1, 8)
        )
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- 3. Postcards Table
CREATE TABLE IF NOT EXISTS public.postcards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    audio_path TEXT NOT NULL,
    duration_sec INT NOT NULL DEFAULT 0,
    location geography(Point, 4326) NOT NULL,
    unlock_radius_m INT NOT NULL DEFAULT 50,
    likes_count INT NOT NULL DEFAULT 0,
    reports_count INT NOT NULL DEFAULT 0,
    is_hidden BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Spatial GIST Index on location for fast spatial queries
CREATE INDEX IF NOT EXISTS idx_postcards_location ON public.postcards USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_postcards_user_id ON public.postcards (user_id);

-- 4. Likes Table (Composite PK)
CREATE TABLE IF NOT EXISTS public.likes (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    postcard_id UUID NOT NULL REFERENCES public.postcards(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    PRIMARY KEY (user_id, postcard_id)
);

-- 5. Reports Table (Composite PK)
CREATE TABLE IF NOT EXISTS public.reports (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    postcard_id UUID NOT NULL REFERENCES public.postcards(id) ON DELETE CASCADE,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    PRIMARY KEY (user_id, postcard_id)
);

-- 6. RPC: nearby_postcards
-- Returns nearby postcards within radius_m. Never returns audio_path!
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
    lat FLOAT,
    lng FLOAT,
    distance_m FLOAT,
    liked_by_me BOOLEAN,
    username TEXT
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
        ST_Y(p.location::geometry) AS lat,
        ST_X(p.location::geometry) AS lng,
        ROUND(ST_Distance(p.location, user_geom)::numeric, 1)::float AS distance_m,
        EXISTS(
            SELECT 1 FROM public.likes l
            WHERE l.postcard_id = p.id AND l.user_id = current_uid
        ) AS liked_by_me,
        COALESCE(prof.username, 'anonymous') AS username
    FROM public.postcards p
    LEFT JOIN public.profiles prof ON prof.id = p.user_id
    WHERE p.is_hidden = false
      AND ST_DWithin(p.location, user_geom, radius_m)
    ORDER BY p.location <-> user_geom
    LIMIT 30;
END;
$$;

-- 7. RPC: create_postcard
CREATE OR REPLACE FUNCTION public.create_postcard(
    title TEXT,
    audio_path TEXT,
    duration_sec INT,
    lat FLOAT,
    lng FLOAT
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

    -- Validate user folder path convention: {user_id}/{filename}
    IF audio_path NOT LIKE (current_uid::text || '/%') THEN
        RAISE EXCEPTION 'Invalid audio storage path';
    END IF;

    INSERT INTO public.postcards (
        user_id,
        title,
        audio_path,
        duration_sec,
        location
    )
    VALUES (
        current_uid,
        title,
        audio_path,
        duration_sec,
        ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
    )
    RETURNING id INTO new_id;

    RETURN new_id;
END;
$$;

-- 8. RPC: toggle_like
CREATE OR REPLACE FUNCTION public.toggle_like(
    postcard_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
#variable_conflict use_column
DECLARE
    current_uid UUID;
    already_liked BOOLEAN;
BEGIN
    current_uid := auth.uid();
    IF current_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    SELECT EXISTS(
        SELECT 1 FROM public.likes
        WHERE user_id = current_uid AND likes.postcard_id = toggle_like.postcard_id
    ) INTO already_liked;

    IF already_liked THEN
        DELETE FROM public.likes
        WHERE user_id = current_uid AND likes.postcard_id = toggle_like.postcard_id;

        UPDATE public.postcards
        SET likes_count = GREATEST(0, likes_count - 1)
        WHERE id = toggle_like.postcard_id;

        RETURN false;
    ELSE
        INSERT INTO public.likes (user_id, postcard_id)
        VALUES (current_uid, toggle_like.postcard_id)
        ON CONFLICT (user_id, postcard_id) DO NOTHING;

        UPDATE public.postcards
        SET likes_count = likes_count + 1
        WHERE id = toggle_like.postcard_id;

        RETURN true;
    END IF;
END;
$$;

-- 9. RPC: report_postcard
CREATE OR REPLACE FUNCTION public.report_postcard(
    postcard_id UUID,
    reason TEXT DEFAULT ''
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
#variable_conflict use_column
DECLARE
    current_uid UUID;
    new_reports_count INT;
BEGIN
    current_uid := auth.uid();
    IF current_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Insert report (one per user)
    INSERT INTO public.reports (user_id, postcard_id, reason)
    VALUES (current_uid, report_postcard.postcard_id, report_postcard.reason)
    ON CONFLICT (user_id, postcard_id) DO NOTHING;

    -- Update count based on actual reports
    SELECT COUNT(*) FROM public.reports
    WHERE reports.postcard_id = report_postcard.postcard_id
    INTO new_reports_count;

    UPDATE public.postcards
    SET reports_count = new_reports_count,
        is_hidden = (new_reports_count >= 3)
    WHERE id = report_postcard.postcard_id;

    RETURN (new_reports_count >= 3);
END;
$$;

-- 10. RPC helper for Edge Function: check_postcard_distance
CREATE OR REPLACE FUNCTION public.check_postcard_distance(
    p_postcard_id UUID,
    user_lat FLOAT,
    user_lng FLOAT
)
RETURNS TABLE (
    id UUID,
    audio_path TEXT,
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
        p.unlock_radius_m,
        p.is_hidden,
        ROUND(ST_Distance(p.location, user_geom)::numeric, 1)::float AS distance_m
    FROM public.postcards p
    WHERE p.id = p_postcard_id;
END;
$$;

-- 11. Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION public.nearby_postcards(FLOAT, FLOAT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_postcard(TEXT, TEXT, INT, FLOAT, FLOAT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_like(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_postcard(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_postcard_distance(UUID, FLOAT, FLOAT) TO authenticated, service_role;

-- 12. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.postcards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Authenticated users can read all profiles"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id);

-- Postcards policies
CREATE POLICY "Users can read their own postcards"
    ON public.postcards FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own postcards"
    ON public.postcards FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- Direct INSERT & UPDATE are forbidden for postcards (must use RPC functions)
-- likes & reports tables have no direct SELECT/INSERT/UPDATE policies (RPC only)
