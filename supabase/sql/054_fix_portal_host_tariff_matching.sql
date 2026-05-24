update public.tarifs_clients
set km_pricing = jsonb_set(km_pricing, '{service_match_required}', 'false'::jsonb, true),
    updated_at = now()
where km_pricing is not null
  and (
    km_pricing->>'preset' = 'host_partner_baggage_2026'
    or km_pricing->>'mode' = 'fixed_tier'
    or km_pricing #>> '{profiles,delivery,mode}' = 'fixed_tier'
  );
