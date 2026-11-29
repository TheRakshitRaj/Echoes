-- Fix PL/pgSQL variable ambiguity using #variable_conflict use_column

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

    INSERT INTO public.reports (user_id, postcard_id, reason)
    VALUES (current_uid, report_postcard.postcard_id, report_postcard.reason)
    ON CONFLICT (user_id, postcard_id) DO NOTHING;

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

GRANT EXECUTE ON FUNCTION public.toggle_like(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_postcard(UUID, TEXT) TO authenticated;
