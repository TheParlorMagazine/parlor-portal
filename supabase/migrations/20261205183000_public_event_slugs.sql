BEGIN;

ALTER TABLE public.events ADD COLUMN slug text;
ALTER TABLE public.events ADD CONSTRAINT events_slug_key UNIQUE (slug);

CREATE FUNCTION public.assign_event_slug()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  base text;
  candidate text;
  suffix integer := 2;
BEGIN
  -- A title edit keeps the address already assigned to the event.
  IF TG_OP = 'UPDATE' THEN
    IF OLD.slug IS NOT NULL THEN
      NEW.slug := OLD.slug;
      RETURN NEW;
    END IF;
  END IF;

  base := trim(both '-' from regexp_replace(lower(NEW.title), '[^a-z0-9]+', '-', 'g'));
  base := coalesce(nullif(rtrim(left(base, 100), '-'), ''), 'event');
  -- UUID paths are reserved for backwards-compatible redirects.
  IF base ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN
    base := 'event-' || base;
  END IF;

  PERFORM pg_advisory_xact_lock(24061205, 1830);
  candidate := base;
  WHILE EXISTS (SELECT 1 FROM public.events WHERE slug = candidate) LOOP
    candidate := base || '-' || suffix;
    suffix := suffix + 1;
  END LOOP;
  NEW.slug := candidate;
  RETURN NEW;
END;
$$;

CREATE TRIGGER assign_event_slug
BEFORE INSERT OR UPDATE OF slug ON public.events
FOR EACH ROW EXECUTE FUNCTION public.assign_event_slug();

-- Assign the unsuffixed slug to the earliest existing event with that title.
DO $$
DECLARE
  event_id uuid;
BEGIN
  FOR event_id IN SELECT id FROM public.events ORDER BY created_at, id LOOP
    UPDATE public.events SET slug = NULL WHERE id = event_id;
  END LOOP;
END;
$$;

ALTER TABLE public.events ALTER COLUMN slug SET NOT NULL;

COMMIT;
