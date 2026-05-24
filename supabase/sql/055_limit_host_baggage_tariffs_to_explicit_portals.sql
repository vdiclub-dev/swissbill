-- Les cartes "Offre partenaire hôte / bagage" ne doivent pas apparaître
-- dans tous les portails clients.
--
-- Cette correction laisse la configuration en base, mais la marque comme
-- désactivée côté portail client sauf si elle a déjà été activée explicitement
-- avec portal_enabled = true.

update public.tarifs_clients
set km_pricing = jsonb_set(km_pricing, '{portal_enabled}', 'false'::jsonb, true),
    updated_at = now()
where km_pricing is not null
  and (
    km_pricing->>'preset' = 'host_partner_baggage_2026'
    or coalesce(km_pricing #>> '{profiles,delivery,label}', '') ilike '%hôte%'
    or coalesce(km_pricing #>> '{profiles,delivery,label}', '') ilike '%hote%'
    or coalesce(km_pricing #>> '{profiles,delivery,label}', '') ilike '%bagage%'
  )
  and lower(coalesce(km_pricing->>'portal_enabled', 'false')) <> 'true';

-- Pour activer ensuite ce tarif uniquement sur le bon client, exécuter :
--
-- update public.tarifs_clients
-- set km_pricing = jsonb_set(km_pricing, '{portal_enabled}', 'true'::jsonb, true),
--     updated_at = now()
-- where entreprise_id = '<ID_ENTREPRISE_DU_CLIENT>';
