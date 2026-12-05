ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS use_hero_layout boolean NOT NULL DEFAULT false;
