-- Prepare only: separately review and authorize the existing Vanguard database update.
-- Existing text[]/jsonb progress, awards, certificates, enrollment RLS and grants are retained.
BEGIN;

DO $preflight$
BEGIN
    IF to_regclass('public.module_progress') IS NULL OR to_regclass('public.user_profiles') IS NULL THEN
        RAISE EXCEPTION 'Existing Vanguard progress and profile tables are required';
    END IF;
    IF (SELECT count(*) FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'module_progress'
          AND column_name IN ('completed_sections','completed_interactives')
          AND (data_type = 'jsonb' OR (data_type = 'ARRAY' AND udt_name = '_text'))) <> 2 THEN
        RAISE EXCEPTION 'Legacy progress must retain its existing text[] or jsonb array storage; no conversion was attempted';
    END IF;
END;
$preflight$;

ALTER TABLE public.module_progress
    ADD COLUMN IF NOT EXISTS guided_completed_sections jsonb DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS guided_completed_interactives jsonb DEFAULT '[]'::jsonb;

DO $columns$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'module_progress'
          AND column_name IN ('guided_completed_sections', 'guided_completed_interactives')
          AND data_type <> 'jsonb'
    ) THEN
        RAISE EXCEPTION 'Existing guided progress columns must be jsonb; no conversion was attempted';
    END IF;
END;
$columns$;

-- Section keys are pinned to Bluenot3/V3 5efb6b568144becf90ad03062d6365dea775c81b.
-- Learning progress confers no paid entitlement, credential or wallet authority.
CREATE OR REPLACE FUNCTION public.complete_guided_module_progress(
    p_module_id integer, p_kind text, p_activity_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    owner_id uuid := auth.uid();
    owner_profile public.user_profiles%ROWTYPE;
    saved public.module_progress%ROWTYPE;
    source_sections jsonb := '{"1":["overview","ai-foundations","ai-magic-demo","ai-models","module-1","1-1","1-2","1-3","1-4","1-5","1-6","1-7","1-8","1-9","1-10","1-11","1-12","1-13","1-14","1-15","1-16","1-17","1-18","1-19","1-20","1-21","1-22","module-2","2-1","2-2","2-3","2-4","2-5","2-6","2-7","2-8","2-9","2-10"],"2":["overview","part-1","1-1","1-2","1-3","1-4","1-5","1-6","1-7","1-8","1-9","1-10","1-11","part-2","2-1","2-2","2-3","2-4","2-5","2-6","2-7","2-8","2-9","2-10","2-11","deliverables","outcome"],"3":["overview","part-1","3-1","3-2","3-3","3-4","3-5","3-6","3-7","3-8","3-9","3-10","3-11","part-2","3-12","3-13","3-14","3-15","3-16","3-17","3-18","3-19","3-20","3-21","3-22"],"4":["part-1","1-1","1-2","1-3","1-4","1-5","1-6","1-7","1-8","1-9","1-10","1-11","part-2","2-1","2-2","2-3","2-4","2-5","2-6","2-7","2-8","2-9","2-10","2-11"]}'::jsonb;
    legacy_sections jsonb;
    legacy_interactives jsonb;
    guided_sections jsonb;
    guided_interactives jsonb;
    added_points integer := 0;
    removed_points integer := 0;
BEGIN
    IF owner_id IS NULL THEN
        RAISE EXCEPTION 'Sign in before saving course progress' USING ERRCODE = '42501';
    END IF;
    IF p_module_id IS NULL OR p_module_id NOT BETWEEN 1 AND 4
        OR p_kind IS NULL OR p_kind NOT IN ('section', 'interactive', 'reset')
        OR p_activity_id IS NULL OR length(p_activity_id) NOT BETWEEN 1 AND 200
        OR p_activity_id <> btrim(p_activity_id) OR p_activity_id !~ '^[A-Za-z0-9_.:-]+$' THEN
        RAISE EXCEPTION 'Invalid guided activity' USING ERRCODE = '22023';
    END IF;
    IF p_kind = 'reset' AND p_activity_id <> 'confirmed-reset' THEN
        RAISE EXCEPTION 'Confirm the module reset before saving' USING ERRCODE = '22023';
    END IF;
    IF p_kind = 'section' AND NOT ((source_sections -> p_module_id::text) ? p_activity_id) THEN
        RAISE EXCEPTION 'Unknown source section for this module' USING ERRCODE = '22023';
    END IF;

    -- A stable owner-first lock also orders different modules against the same total.
    SELECT * INTO owner_profile FROM public.user_profiles WHERE id = owner_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Load your existing course profile before saving progress' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO saved FROM public.module_progress
        WHERE user_id = owner_id AND module_id = p_module_id FOR UPDATE;
    IF NOT FOUND THEN
        IF p_kind = 'reset' THEN
            IF EXISTS (SELECT 1 FROM public.module_progress WHERE user_id = owner_id AND module_id = p_module_id) THEN
                RAISE EXCEPTION 'Course progress could not be saved under the current access policy' USING ERRCODE = '42501';
            END IF;
            saved := jsonb_populate_record(NULL::public.module_progress, jsonb_build_object(
                'user_id', owner_id, 'module_id', p_module_id, 'completed_sections', '[]'::jsonb,
                'completed_interactives', '[]'::jsonb, 'guided_completed_sections', '[]'::jsonb,
                'guided_completed_interactives', '[]'::jsonb, 'points', 0, 'last_viewed_section', 'overview'));
            RETURN jsonb_build_object('module_progress', to_jsonb(saved),
                'total_points', owner_profile.total_points, 'changed', false);
        END IF;
        INSERT INTO public.module_progress(user_id, module_id)
            VALUES(owner_id, p_module_id) RETURNING * INTO saved;
    END IF;

    legacy_sections := coalesce(to_jsonb(saved.completed_sections), '[]'::jsonb);
    legacy_interactives := coalesce(to_jsonb(saved.completed_interactives), '[]'::jsonb);
    guided_sections := coalesce(saved.guided_completed_sections, '[]'::jsonb);
    guided_interactives := coalesce(saved.guided_completed_interactives, '[]'::jsonb);
    IF jsonb_typeof(legacy_sections) <> 'array' OR jsonb_typeof(legacy_interactives) <> 'array'
        OR jsonb_typeof(guided_sections) <> 'array' OR jsonb_typeof(guided_interactives) <> 'array' THEN
        RAISE EXCEPTION 'Existing progress needs review; no records were replaced' USING ERRCODE = '22023';
    END IF;

    IF p_kind = 'reset' THEN
        IF saved.points = 0 AND legacy_sections = '[]'::jsonb AND legacy_interactives = '[]'::jsonb
            AND guided_sections = '[]'::jsonb AND guided_interactives = '[]'::jsonb
            AND saved.started_at IS NULL AND saved.last_viewed_section = 'overview' THEN
            RETURN jsonb_build_object('module_progress', to_jsonb(saved),
                'total_points', owner_profile.total_points, 'changed', false);
        END IF;
        removed_points := greatest(saved.points, 0);
        saved := jsonb_populate_record(saved, jsonb_build_object(
            'completed_sections', '[]'::jsonb, 'completed_interactives', '[]'::jsonb,
            'guided_completed_sections', '[]'::jsonb, 'guided_completed_interactives', '[]'::jsonb));
        -- Issued certificates and completion timestamps remain historical records.
        UPDATE public.module_progress SET
            completed_sections = saved.completed_sections, completed_interactives = saved.completed_interactives,
            guided_completed_sections = saved.guided_completed_sections,
            guided_completed_interactives = saved.guided_completed_interactives,
            points = 0, started_at = NULL, last_viewed_section = 'overview', updated_at = now()
        WHERE user_id = owner_id AND module_id = p_module_id RETURNING * INTO saved;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Course progress could not be saved under the current access policy' USING ERRCODE = '42501';
        END IF;
        IF removed_points > 0 THEN
            UPDATE public.user_profiles SET total_points = greatest(0, total_points - removed_points), updated_at = now()
                WHERE id = owner_id RETURNING * INTO owner_profile;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Course points could not be saved under the current access policy' USING ERRCODE = '42501';
            END IF;
        END IF;
        RETURN jsonb_build_object('module_progress', to_jsonb(saved),
            'total_points', owner_profile.total_points, 'changed', true);
    END IF;

    IF (p_kind = 'section' AND guided_sections ? p_activity_id)
        OR (p_kind = 'interactive' AND guided_interactives ? p_activity_id) THEN
        RETURN jsonb_build_object('module_progress', to_jsonb(saved),
            'total_points', owner_profile.total_points, 'changed', false);
    END IF;

    IF p_kind = 'section' THEN
        IF NOT (legacy_sections ? p_activity_id) THEN
            legacy_sections := legacy_sections || jsonb_build_array(p_activity_id);
            added_points := 10;
        END IF;
        guided_sections := guided_sections || jsonb_build_array(p_activity_id);
    ELSE
        IF p_activity_id NOT LIKE 'review:%' AND NOT (legacy_interactives ? p_activity_id) THEN
            legacy_interactives := legacy_interactives || jsonb_build_array(p_activity_id);
        END IF;
        guided_interactives := guided_interactives || jsonb_build_array(p_activity_id);
    END IF;

    -- Populate the existing row type, preserving deployed text[] and bootstrap jsonb alike.
    saved := jsonb_populate_record(saved, jsonb_build_object(
        'completed_sections', legacy_sections, 'completed_interactives', legacy_interactives,
        'guided_completed_sections', guided_sections, 'guided_completed_interactives', guided_interactives));

    UPDATE public.module_progress SET
        completed_sections = saved.completed_sections,
        completed_interactives = saved.completed_interactives,
        guided_completed_sections = saved.guided_completed_sections,
        guided_completed_interactives = saved.guided_completed_interactives,
        points = points + added_points,
        started_at = coalesce(started_at, now()), updated_at = now()
    WHERE user_id = owner_id AND module_id = p_module_id RETURNING * INTO saved;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Course progress could not be saved under the current access policy' USING ERRCODE = '42501';
    END IF;

    IF added_points > 0 THEN
        UPDATE public.user_profiles SET total_points = total_points + added_points, updated_at = now()
            WHERE id = owner_id RETURNING * INTO owner_profile;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Course points could not be saved under the current access policy' USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN jsonb_build_object('module_progress', to_jsonb(saved),
        'total_points', owner_profile.total_points, 'changed', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_guided_module_progress(integer,text,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.complete_guided_module_progress(integer,text,text) TO authenticated;
COMMIT;
