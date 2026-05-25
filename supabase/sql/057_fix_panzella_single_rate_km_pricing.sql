-- Laurent Panzella :
-- choisir le tarif CHF/km de la tranche atteinte, puis appliquer ce taux
-- sur toute la distance.

update public.tarifs_clients tc
set km_pricing =
      jsonb_set(
        jsonb_set(
          jsonb_set(
            jsonb_set(tc.km_pricing, '{mode}', '"single_rate"'::jsonb, true),
            '{rate_application}', '"whole_distance"'::jsonb,
            true
          ),
          '{profiles,delivery,mode}',
          '"single_rate"'::jsonb,
          true
        ),
        '{profiles,delivery,rate_application}',
        '"whole_distance"'::jsonb,
        true
      ),
    updated_at = now()
where tc.km_pricing is not null
  and coalesce(tc.km_pricing->>'preset', '') <> 'host_partner_baggage_2026'
  and (
    coalesce(tc.nom_client, '') ilike '%panzella%'
    or coalesce(tc.km_pricing->>'label', '') ilike '%panzella%'
    or coalesce(tc.km_pricing #>> '{profiles,delivery,label}', '') ilike '%panzella%'
    or exists (
      select 1
      from public.entreprises e
      where e.id = tc.entreprise_id
        and coalesce(e.nom, '') ilike '%panzella%'
    )
  );
