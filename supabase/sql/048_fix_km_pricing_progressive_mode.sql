-- The Colixo distance grid is progressive:
-- 0-50 km at the first rate, then only the next kilometers at the next rate.
-- Older saved grids used "bracket", which selected one rate for the whole trip.

update public.tarifs_clients
set km_pricing =
  jsonb_set(
    jsonb_set(km_pricing, '{mode}', '"progressive"'::jsonb, true),
    '{profiles,delivery,mode}', '"progressive"'::jsonb, true
  ),
  updated_at = now()
where km_pricing is not null
  and (
    km_pricing->>'mode' = 'bracket'
    or km_pricing #>> '{profiles,delivery,mode}' = 'bracket'
  );
