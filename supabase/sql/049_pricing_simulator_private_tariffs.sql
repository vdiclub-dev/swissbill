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

create or replace function public.touch_pricing_simulator_tariffs()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_touch_pricing_simulator_tariffs on public.pricing_simulator_tariffs;
create trigger trg_touch_pricing_simulator_tariffs
before update on public.pricing_simulator_tariffs
for each row execute function public.touch_pricing_simulator_tariffs();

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
  order by t.sort_order asc, t.created_at asc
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

revoke all on function public.public_simulate_colixo_price(numeric, numeric, text) from public;
grant execute on function public.public_simulate_colixo_price(numeric, numeric, text) to anon, authenticated;

create or replace function public.public_list_colixo_services()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'serviceType', t.service_type,
          'label', t.label,
          'sortOrder', t.sort_order
        )
        order by t.sort_order asc, t.created_at asc
      )
      from public.pricing_simulator_tariffs t
      where t.is_active = true
    ),
    '[]'::jsonb
  );
end;
$$;

revoke all on function public.public_list_colixo_services() from public;
grant execute on function public.public_list_colixo_services() to anon, authenticated;
