create type public.app_role as enum ('admin','user');
create type public.org_role as enum ('owner','manager','operator');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id=_user_id and role=_role) $$;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  role org_role not null default 'operator',
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
grant select, insert, update, delete on public.organizations to authenticated;
grant select, insert, update, delete on public.organization_members to authenticated;
grant all on public.organizations to service_role;
grant all on public.organization_members to service_role;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;

create or replace function public.is_org_member(_org uuid, _user uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.organization_members where organization_id=_org and user_id=_user) $$;
create or replace function public.org_role_of(_org uuid, _user uuid)
returns org_role language sql stable security definer set search_path = public
as $$ select role from public.organization_members where organization_id=_org and user_id=_user $$;

create policy "members read org" on public.organizations for select to authenticated
  using (public.is_org_member(id, auth.uid()) or public.has_role(auth.uid(),'admin'));
create policy "owner updates org" on public.organizations for update to authenticated
  using (public.org_role_of(id, auth.uid()) = 'owner');
create policy "members read members" on public.organization_members for select to authenticated
  using (public.is_org_member(organization_id, auth.uid()));
create policy "owner manages members" on public.organization_members for all to authenticated
  using (public.org_role_of(organization_id, auth.uid()) = 'owner')
  with check (public.org_role_of(organization_id, auth.uid()) = 'owner');

create table public.pipedrive_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  connected_by uuid not null,
  company_name text,
  company_domain text,
  api_domain text,
  pipedrive_user_name text,
  primary_pipeline_id integer,
  status text not null default 'active',
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);
grant select, update, delete on public.pipedrive_connections to authenticated;
grant all on public.pipedrive_connections to service_role;
alter table public.pipedrive_connections enable row level security;
create policy "members read connections" on public.pipedrive_connections for select to authenticated
  using (public.is_org_member(organization_id, auth.uid()));
create policy "owner/manager update connections" on public.pipedrive_connections for update to authenticated
  using (public.org_role_of(organization_id, auth.uid()) in ('owner','manager'));
create policy "owner deletes connections" on public.pipedrive_connections for delete to authenticated
  using (public.org_role_of(organization_id, auth.uid()) = 'owner');

-- tokens: server-only, encrypted
create table public.pipedrive_tokens (
  connection_id uuid primary key references public.pipedrive_connections(id) on delete cascade,
  access_token_enc text not null,
  refresh_token_enc text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
grant all on public.pipedrive_tokens to service_role;
alter table public.pipedrive_tokens enable row level security;

create table public.oauth_states (
  state text primary key,
  user_id uuid not null,
  organization_id uuid not null,
  created_at timestamptz not null default now()
);
grant all on public.oauth_states to service_role;
alter table public.oauth_states enable row level security;

create table public.user_preferences (
  user_id uuid primary key,
  active_organization_id uuid,
  active_connection_id uuid,
  favorite_kpis text[] not null default '{}',
  default_filters jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.user_preferences to authenticated;
grant all on public.user_preferences to service_role;
alter table public.user_preferences enable row level security;
create policy "own prefs" on public.user_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
declare org_id uuid;
begin
  insert into public.organizations(name, created_by)
  values (coalesce(new.raw_user_meta_data->>'clinic_name', 'Minha clínica'), new.id)
  returning id into org_id;
  insert into public.organization_members(organization_id, user_id, role) values (org_id, new.id, 'owner');
  insert into public.user_preferences(user_id, active_organization_id) values (new.id, org_id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();