create table if not exists public.pricing_simulator_tariffs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null,
  service_type text not null,
  base_price_chf numeric(10, 2) not null default 0,
  price_per_km_chf numeric(10, 4) not null default 0,
  price_per_kg_chf numeric(10, 4) not null default 0,
  multiplier numeric(10, 4) not null default 1,
  minimum_billable_weight_kg numeric(10, 3) not null default 2,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  constraint pricing_simulator_tariffs_code_chk check (code ~ '^[a-z0-9_-]+$'),
  constraint pricing_simulator_tariffs_service_chk check (service_type in ('eco', 'priority', 'express')),
  constraint pricing_simulator_tariffs_base_chk check (base_price_chf >= 0),
  constraint pricing_simulator_tariffs_km_chk check (price_per_km_chf >= 0),
  constraint pricing_simulator_tariffs_kg_chk check (price_per_kg_chf >= 0),
  constraint pricing_simulator_tariffs_multiplier_chk check (multiplier >= 0),
  constraint pricing_simulator_tariffs_min_weight_chk check (minimum_billable_weight_kg >= 0)
);

create index if not exists idx_pricing_simulator_tariffs_service
on public.pricing_simulator_tariffs(service_type, is_active, sort_order);

create index if not exists idx_pricing_simulator_tariffs_updated
on public.pricing_simulator_tariffs(updated_at desc);

alter table public.pricing_simulator_tariffs enable row level security;

drop policy if exists pricing_simulator_tariffs_admin_select on public.pricing_simulator_tariffs;
drop policy if exists pricing_simulator_tariffs_admin_insert on public.pricing_simulator_tariffs;
drop policy if exists pricing_simulator_tariffs_admin_update on public.pricing_simulator_tariffs;
drop policy if exists pricing_simulator_tariffs_admin_delete on public.pricing_simulator_tariffs;

create policy pricing_simulator_tariffs_admin_select
on public.pricing_simulator_tariffs
for select
to authenticated
using (
  exists (
    select 1
    from public.utilisateurs u
    where u.id = auth.uid()
      and u.role in ('admin', 'super_admin')
  )
);

create policy pricing_simulator_tariffs_admin_insert
on public.pricing_simulator_tariffs
for insert
to authenticated
with check (
  exists (
    select 1
    from public.utilisateurs u
    where u.id = auth.uid()
      and u.role in ('admin', 'super_admin')
  )
);

create policy pricing_simulator_tariffs_admin_update
on public.pricing_simulator_tariffs
for update
to authenticated
using (
  exists (
    select 1
    from public.utilisateurs u
    where u.id = auth.uid()
      and u.role in ('admin', 'super_admin')
  )
)
with check (
  exists (
    select 1
    from public.utilisateurs u
    where u.id = auth.uid()
      and u.role in ('admin', 'super_admin')
  )
);

create policy pricing_simulator_tariffs_admin_delete
on public.pricing_simulator_tariffs
for delete
to authenticated
using (
  exists (
    select 1
    from public.utilisateurs u
    where u.id = auth.uid()
      and u.role in ('admin', 'super_admin')
  )
);

revoke all on table public.pricing_simulator_tariffs from anon;
grant select, insert, update, delete on table public.pricing_simulator_tariffs to authenticated;

insert into public.pricing_simulator_tariffs (
  code,
  label,
  service_type,
  base_price_chf,
  price_per_km_chf,
  price_per_kg_chf,
  multiplier,
  minimum_billable_weight_kg,
  is_active,
  sort_order
) values
  ('eco', 'Eco 48h', 'eco', 6.50, 0.8500, 0.1500, 1.0000, 2, true, 10),
  ('priority', 'Priority 24h', 'priority', 6.50, 0.8500, 0.1500, 1.2500, 2, true, 20),
  ('express', 'Express', 'express', 6.50, 0.8500, 0.1500, 1.8000, 2, true, 30)
on conflict (code) do nothing;

create or replace function public.admin_pricing_simulator_list_tariffs(
  p_admin_id uuid,
  p_code text
)
returns table (
  id uuid,
  code text,
  label text,
  service_type text,
  base_price_chf numeric,
  price_per_km_chf numeric,
  price_per_kg_chf numeric,
  multiplier numeric,
  minimum_billable_weight_kg numeric,
  is_active boolean,
  sort_order integer,
  admin_notes text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.colixo_assert_code_admin(p_admin_id, p_code);

  return query
  select
    t.id,
    t.code,
    t.label,
    t.service_type,
    t.base_price_chf,
    t.price_per_km_chf,
    t.price_per_kg_chf,
    t.multiplier,
    t.minimum_billable_weight_kg,
    t.is_active,
    t.sort_order,
    t.admin_notes,
    t.created_at,
    t.updated_at
  from public.pricing_simulator_tariffs t
  order by t.sort_order asc, t.created_at asc;
end;
$$;

create or replace function public.admin_pricing_simulator_upsert_tariff(
  p_admin_id uuid,
  p_code text,
  p_tariff_id uuid,
  p_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_tariff_id;
  v_code text;
  v_label text;
  v_service text;
  v_base numeric;
  v_km numeric;
  v_kg numeric;
  v_multiplier numeric;
  v_min_weight numeric;
  v_active boolean;
  v_sort integer;
  v_notes text;
  v_updated_by uuid;
begin
  perform public.colixo_assert_code_admin(p_admin_id, p_code);

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Tarif invalide';
  end if;

  v_code := lower(regexp_replace(trim(coalesce(p_payload->>'code', '')), '[^a-z0-9_-]+', '_', 'g'));
  v_code := regexp_replace(v_code, '^_+|_+$', '', 'g');
  v_label := nullif(trim(coalesce(p_payload->>'label', '')), '');
  v_service := lower(trim(coalesce(p_payload->>'service_type', '')));
  v_base := greatest(coalesce(nullif(p_payload->>'base_price_chf', '')::numeric, 0), 0);
  v_km := greatest(coalesce(nullif(p_payload->>'price_per_km_chf', '')::numeric, 0), 0);
  v_kg := greatest(coalesce(nullif(p_payload->>'price_per_kg_chf', '')::numeric, 0), 0);
  v_multiplier := greatest(coalesce(nullif(p_payload->>'multiplier', '')::numeric, 1), 0);
  v_min_weight := greatest(coalesce(nullif(p_payload->>'minimum_billable_weight_kg', '')::numeric, 2), 0);
  v_active := coalesce((p_payload->>'is_active')::boolean, true);
  v_sort := coalesce(nullif(p_payload->>'sort_order', '')::integer, 100);
  v_notes := nullif(trim(coalesce(p_payload->>'admin_notes', '')), '');

  if v_code is null or v_code = '' then
    raise exception 'Code tarif obligatoire';
  end if;

  if v_label is null then
    raise exception 'Nom tarif obligatoire';
  end if;

  if v_service not in ('eco', 'priority', 'express') then
    raise exception 'Service tarif invalide';
  end if;

  select u.id
  into v_updated_by
  from auth.users u
  where u.id = p_admin_id
  limit 1;

  if v_id is null then
    insert into public.pricing_simulator_tariffs (
      code,
      label,
      service_type,
      base_price_chf,
      price_per_km_chf,
      price_per_kg_chf,
      multiplier,
      minimum_billable_weight_kg,
      is_active,
      sort_order,
      admin_notes,
      updated_by
    ) values (
      v_code,
      v_label,
      v_service,
      v_base,
      v_km,
      v_kg,
      v_multiplier,
      v_min_weight,
      v_active,
      v_sort,
      v_notes,
      v_updated_by
    )
    returning id into v_id;
  else
    update public.pricing_simulator_tariffs t
    set code = v_code,
        label = v_label,
        service_type = v_service,
        base_price_chf = v_base,
        price_per_km_chf = v_km,
        price_per_kg_chf = v_kg,
        multiplier = v_multiplier,
        minimum_billable_weight_kg = v_min_weight,
        is_active = v_active,
        sort_order = v_sort,
        admin_notes = v_notes,
        updated_by = v_updated_by,
        updated_at = now()
    where t.id = v_id
    returning t.id into v_id;

    if v_id is null then
      raise exception 'Tarif introuvable';
    end if;
  end if;

  if v_active then
    update public.pricing_simulator_tariffs t
    set is_active = false,
        updated_at = now()
    where t.service_type = v_service
      and t.id <> v_id
      and t.is_active = true;
  end if;

  return v_id;
end;
$$;

create or replace function public.public_simulate_colixo_price(
  p_distance_km numeric,
  p_weight_kg numeric,
  p_service_type text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tariff public.pricing_simulator_tariffs%rowtype;
  v_distance numeric := greatest(coalesce(p_distance_km, 0), 0);
  v_weight numeric := greatest(coalesce(p_weight_kg, 0), 0);
  v_billable_weight numeric;
  v_subtotal numeric;
  v_final numeric;
begin
  if v_distance <= 0 then
    raise exception 'Distance invalide';
  end if;

  if v_weight <= 0 then
    raise exception 'Poids invalide';
  end if;

  select *
  into v_tariff
  from public.pricing_simulator_tariffs t
  where t.is_active = true
    and t.service_type = lower(trim(coalesce(p_service_type, '')))
  order by t.sort_order asc, t.updated_at desc
  limit 1;

  if v_tariff.id is null then
    raise exception 'Tarif indisponible';
  end if;

  v_billable_weight := greatest(v_weight, v_tariff.minimum_billable_weight_kg);
  v_subtotal := v_tariff.base_price_chf
    + (v_distance * v_tariff.price_per_km_chf)
    + (v_billable_weight * v_tariff.price_per_kg_chf);
  v_final := round((v_subtotal * v_tariff.multiplier) * 20) / 20;

  return jsonb_build_object(
    'serviceType', v_tariff.service_type,
    'speedLabel', v_tariff.label,
    'billableWeight', v_billable_weight,
    'finalPrice', v_final
  );
end;
$$;

create or replace function public.public_list_colixo_services()
returns table (
  service_type text,
  label text
)
language sql
security definer
set search_path = public
as $$
  select distinct on (t.service_type)
    t.service_type,
    t.label
  from public.pricing_simulator_tariffs t
  where t.is_active = true
  order by t.service_type, t.sort_order asc, t.updated_at desc;
$$;

revoke all on function public.admin_pricing_simulator_list_tariffs(uuid, text) from public;
revoke all on function public.admin_pricing_simulator_upsert_tariff(uuid, text, uuid, jsonb) from public;
revoke all on function public.public_simulate_colixo_price(numeric, numeric, text) from public;
revoke all on function public.public_list_colixo_services() from public;

grant execute on function public.admin_pricing_simulator_list_tariffs(uuid, text) to anon, authenticated;
grant execute on function public.admin_pricing_simulator_upsert_tariff(uuid, text, uuid, jsonb) to anon, authenticated;
grant execute on function public.public_simulate_colixo_price(numeric, numeric, text) to anon, authenticated;
grant execute on function public.public_list_colixo_services() to anon, authenticated;
