-- Gestão de Vendas | Supabase schema
-- Execute este arquivo no SQL Editor do seu projeto Supabase.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role text not null default 'seller' check (role in ('manager','seller')),
  created_at timestamptz not null default now()
);

create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  monthly_goal numeric(12,2) not null default 240000 check (monthly_goal >= 0),
  selling_days integer not null default 26 check (selling_days between 1 and 31),
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id, monthly_goal, selling_days)
values (1, 240000, 26) on conflict (id) do nothing;

create table if not exists public.monthly_targets (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  month date not null,
  target_amount numeric(12,2) not null default 0 check (target_amount >= 0),
  created_at timestamptz not null default now(),
  unique (seller_id, month)
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  quantity integer not null default 1 check (quantity > 0),
  note text,
  sold_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists sales_sold_at_idx on public.sales (sold_at desc);
create index if not exists sales_seller_id_idx on public.sales (seller_id);
create index if not exists targets_month_idx on public.monthly_targets (month);

-- Cria automaticamente o perfil de cada novo usuário como vendedor.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.email, 'seller')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Função auxiliar evita recursão nas políticas de profiles.
create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'manager');
$$;

alter table public.profiles enable row level security;
alter table public.store_settings enable row level security;
alter table public.monthly_targets enable row level security;
alter table public.sales enable row level security;

drop policy if exists "profiles_select_self_or_manager" on public.profiles;
create policy "profiles_select_self_or_manager" on public.profiles
for select to authenticated using (id = auth.uid() or public.is_manager());

drop policy if exists "profiles_manager_update" on public.profiles;
create policy "profiles_manager_update" on public.profiles
for update to authenticated using (public.is_manager()) with check (public.is_manager());

drop policy if exists "settings_read_authenticated" on public.store_settings;
create policy "settings_read_authenticated" on public.store_settings
for select to authenticated using (true);
drop policy if exists "settings_manager_update" on public.store_settings;
create policy "settings_manager_update" on public.store_settings
for update to authenticated using (public.is_manager()) with check (public.is_manager());

drop policy if exists "targets_select_own_or_manager" on public.monthly_targets;
create policy "targets_select_own_or_manager" on public.monthly_targets
for select to authenticated using (seller_id = auth.uid() or public.is_manager());
drop policy if exists "targets_manager_insert" on public.monthly_targets;
create policy "targets_manager_insert" on public.monthly_targets
for insert to authenticated with check (public.is_manager());
drop policy if exists "targets_manager_update" on public.monthly_targets;
create policy "targets_manager_update" on public.monthly_targets
for update to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists "targets_manager_delete" on public.monthly_targets;
create policy "targets_manager_delete" on public.monthly_targets
for delete to authenticated using (public.is_manager());

-- Vendedor só pode inserir e consultar as próprias vendas. Gerente consulta toda a equipe.
drop policy if exists "sales_select_own_or_manager" on public.sales;
create policy "sales_select_own_or_manager" on public.sales
for select to authenticated using (seller_id = auth.uid() or public.is_manager());
drop policy if exists "sales_insert_own" on public.sales;
create policy "sales_insert_own" on public.sales
for insert to authenticated with check (seller_id = auth.uid());
drop policy if exists "sales_manager_update" on public.sales;
create policy "sales_manager_update" on public.sales
for update to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists "sales_manager_delete" on public.sales;
create policy "sales_manager_delete" on public.sales
for delete to authenticated using (public.is_manager());

-- Ranking diário agregado: vendedores veem totais, sem acesso às vendas individuais dos colegas.
create or replace function public.get_daily_ranking(target_day date default (now() at time zone 'America/Sao_Paulo')::date)
returns table (seller_id uuid, seller_name text, total_sales numeric, sales_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, coalesce(nullif(p.full_name,''), p.email), coalesce(sum(s.amount),0)::numeric, count(s.id)
  from public.profiles p
  left join public.sales s
    on s.seller_id = p.id
   and (s.sold_at at time zone 'America/Sao_Paulo')::date = target_day
  where p.role = 'seller'
  group by p.id, p.full_name, p.email
  order by coalesce(sum(s.amount),0) desc, coalesce(nullif(p.full_name,''),p.email) asc;
$$;
revoke all on function public.get_daily_ranking(date) from public;
grant execute on function public.get_daily_ranking(date) to authenticated;

grant usage on schema public to authenticated;
grant select on public.profiles, public.store_settings, public.monthly_targets, public.sales to authenticated;
grant update on public.profiles, public.store_settings, public.monthly_targets, public.sales to authenticated;
grant insert, delete on public.monthly_targets, public.sales to authenticated;
