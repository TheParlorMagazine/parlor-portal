-- Separate from cover_image_position, which controls article heroes.
alter table public.articles add column if not exists card_image_position text;
alter table public.articles add constraint articles_card_image_position_valid
  check (card_image_position is null or card_image_position ~ '^([0-9]|[1-9][0-9]|100)% ([0-9]|[1-9][0-9]|100)%$');
