alter table public.tarifs_clients
  add column if not exists km_pricing jsonb;

do $$
declare
  v_items jsonb := '[
    {
      "nom": "Bagage supplémentaire même trajet",
      "ref": "OPT_BAG_SUP",
      "poids_min": 0,
      "poids_max": null,
      "prix": 10,
      "ordre": 810
    },
    {
      "nom": "Bagage lourd 23 à 30 kg",
      "ref": "OPT_BAG_LOURD_23_30",
      "poids_min": 23,
      "poids_max": 30,
      "prix": 15,
      "ordre": 820
    },
    {
      "nom": "Créneau horaire précis",
      "ref": "OPT_CRENEAU_PRECIS",
      "poids_min": 0,
      "poids_max": null,
      "prix": 15,
      "ordre": 830
    },
    {
      "nom": "Livraison express selon disponibilité",
      "ref": "OPT_EXPRESS_DISPO",
      "poids_min": 0,
      "poids_max": null,
      "prix": 40,
      "ordre": 840
    }
  ]'::jsonb;
  v_item jsonb;
begin
  for v_item in select value from jsonb_array_elements(v_items)
  loop
    update public.produits_tarif
    set nom = v_item->>'nom',
        poids_min = coalesce((v_item->>'poids_min')::numeric, 0),
        poids_max = nullif(v_item->>'poids_max', '')::numeric,
        prix = coalesce((v_item->>'prix')::numeric, 0),
        increment_par_kg = 0,
        actif = true,
        ordre = coalesce((v_item->>'ordre')::integer, 800),
        updated_at = now()
    where upper(trim(coalesce(ref, ''))) = upper(trim(v_item->>'ref'));

    if not found then
      insert into public.produits_tarif (
        nom,
        ref,
        poids_min,
        poids_max,
        prix,
        increment_par_kg,
        actif,
        ordre
      ) values (
        v_item->>'nom',
        v_item->>'ref',
        coalesce((v_item->>'poids_min')::numeric, 0),
        nullif(v_item->>'poids_max', '')::numeric,
        coalesce((v_item->>'prix')::numeric, 0),
        0,
        true,
        coalesce((v_item->>'ordre')::integer, 800)
      );
    end if;
  end loop;
end $$;

with preset as (
  select jsonb_build_object(
    'mode', 'fixed_tier',
    'km_only', true,
    'service_match_required', false,
    'default_profile', 'delivery',
    'delivery_profile', 'delivery',
    'pickup_profile', 'delivery',
    'preset', 'host_partner_baggage_2026',
    'portal_enabled', false,
    'show_tariff_cards', false,
    'supplements', jsonb_build_array(
      'Bagage supplémentaire même trajet: +10 à +15 CHF',
      'Bagage lourd 23 à 30 kg: +15 CHF',
      'Créneau horaire précis: +15 CHF',
      'Livraison express selon disponibilité: +40 à +60 CHF'
    ),
    'profiles', jsonb_build_object(
      'delivery', jsonb_build_object(
        'label', 'Offre partenaire hôte',
        'mode', 'fixed_tier',
        'km_only', true,
        'tiers', jsonb_build_array(
          jsonb_build_object(
            'from', 0,
            'up_to', 10,
            'price', 29,
            'label', 'Même ville ou zone proche'
          ),
          jsonb_build_object(
            'from', 10,
            'up_to', 30,
            'price', 49,
            'label', 'Trajet régional'
          ),
          jsonb_build_object(
            'from', 30,
            'up_to', 70,
            'price', 79,
            'label', 'Suisse romande'
          ),
          jsonb_build_object(
            'from', 70,
            'up_to', 120,
            'price', 119,
            'label', 'Longue distance romande'
          )
        )
      )
    )
  ) as km_pricing
)
update public.tarifs_clients tc
set km_pricing = preset.km_pricing,
    updated_at = now()
from preset
where tc.km_pricing is null;
