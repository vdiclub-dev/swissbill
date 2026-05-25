-- Masque les cartes de tranches km dans le portail client.
-- Le calcul distance + prix reste actif, mais le client ne voit plus la grille.

update public.tarifs_clients
set km_pricing = jsonb_set(km_pricing, '{show_tariff_cards}', 'false'::jsonb, true),
    updated_at = now()
where km_pricing is not null
  and (
    km_pricing->>'preset' = 'host_partner_baggage_2026'
    or coalesce(km_pricing #>> '{profiles,delivery,label}', '') ilike '%panzella%'
    or coalesce(km_pricing #>> '{profiles,delivery,label}', '') ilike '%hôte%'
    or coalesce(km_pricing #>> '{profiles,delivery,label}', '') ilike '%hote%'
    or coalesce(km_pricing #>> '{profiles,delivery,label}', '') ilike '%bagage%'
  );
