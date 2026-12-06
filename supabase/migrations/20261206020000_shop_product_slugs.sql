BEGIN;

ALTER TABLE public.shop_products ADD COLUMN slug text UNIQUE;
ALTER TABLE IF EXISTS public.shop_bundles ADD COLUMN slug text UNIQUE;

CREATE FUNCTION public.assign_shop_product_slug()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  base text;
  candidate text;
  suffix integer := 2;
  bundle_exists boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.slug IS NOT NULL THEN
      NEW.slug := OLD.slug;
      RETURN NEW;
    END IF;
  END IF;

  base := rtrim(left(trim(both '-' from regexp_replace(lower(coalesce(to_jsonb(NEW)->>'name', to_jsonb(NEW)->>'title', '')), '[^a-z0-9]+', '-', 'g')), 100), '-');
  base := coalesce(nullif(base, ''), 'product');
  -- Reserve static shop routes and old UUID product links.
  IF base IN ('email-image', 'order-confirmed', 'product-image', 'share-image')
    OR base ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN
    base := 'product-' || base;
  END IF;

  PERFORM pg_advisory_xact_lock(24061206, 200);
  candidate := base;
  LOOP
    bundle_exists := false;
    IF to_regclass('public.shop_bundles') IS NOT NULL THEN
      EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.shop_bundles WHERE slug = $1)'
        INTO bundle_exists USING candidate;
    END IF;
    EXIT WHEN NOT bundle_exists AND NOT EXISTS (SELECT 1 FROM public.shop_products WHERE slug = candidate);
    candidate := base || '-' || suffix;
    suffix := suffix + 1;
  END LOOP;
  NEW.slug := candidate;
  RETURN NEW;
END;
$$;

CREATE TRIGGER assign_shop_product_slug
BEFORE INSERT OR UPDATE OF slug ON public.shop_products
FOR EACH ROW EXECUTE FUNCTION public.assign_shop_product_slug();

DO $$
DECLARE
  product_id uuid;
BEGIN
  FOR product_id IN SELECT id FROM public.shop_products ORDER BY created_at, id LOOP
    UPDATE public.shop_products SET slug = NULL WHERE id = product_id;
  END LOOP;
END;
$$;

ALTER TABLE public.shop_products ALTER COLUMN slug SET NOT NULL;

DO $$
DECLARE
  bundle_id uuid;
BEGIN
  IF to_regclass('public.shop_bundles') IS NOT NULL THEN
    CREATE TRIGGER assign_shop_bundle_slug
    BEFORE INSERT OR UPDATE OF slug ON public.shop_bundles
    FOR EACH ROW EXECUTE FUNCTION public.assign_shop_product_slug();

    FOR bundle_id IN SELECT id FROM public.shop_bundles ORDER BY id LOOP
      UPDATE public.shop_bundles SET slug = NULL WHERE id = bundle_id;
    END LOOP;

    ALTER TABLE public.shop_bundles ALTER COLUMN slug SET NOT NULL;
  END IF;
END;
$$;

COMMIT;
