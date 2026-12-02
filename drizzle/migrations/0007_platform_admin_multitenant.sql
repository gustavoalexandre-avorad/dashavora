ALTER TABLE public.organizations
  ADD COLUMN responsible_name text,
  ADD COLUMN contact_email text,
  ADD COLUMN phone text,
  ADD COLUMN slug text,
  ADD COLUMN status text NOT NULL DEFAULT 'active',
  ADD COLUMN max_users integer;
ALTER TABLE public.organizations ADD CONSTRAINT organizations_status_check CHECK (status IN ('active','blocked'));
ALTER TABLE public.organizations ADD CONSTRAINT organizations_max_users_check CHECK (max_users IS NULL OR max_users > 0);
CREATE UNIQUE INDEX organizations_slug_key ON public.organizations (lower(slug)) WHERE slug IS NOT NULL;

ALTER TABLE public.organization_members
  ADD COLUMN full_name text,
  ADD COLUMN status text NOT NULL DEFAULT 'active';
ALTER TABLE public.organization_members ADD CONSTRAINT organization_members_status_check CHECK (status IN ('active','disabled'));

CREATE OR REPLACE FUNCTION public.is_org_member(_org uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ select exists (select 1 from public.organization_members m join public.organizations o on o.id=m.organization_id
  where m.organization_id=_org and m.user_id=_user and m.status='active' and o.status='active') $$;

CREATE OR REPLACE FUNCTION public.org_role_of(_org uuid, _user uuid)
RETURNS org_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ select m.role from public.organization_members m join public.organizations o on o.id=m.organization_id
  where m.organization_id=_org and m.user_id=_user and m.status='active' and o.status='active' $$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ begin
  insert into public.user_preferences(user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;

-- Members may read their own membership row even when disabled? No: status gating keeps access closed.
-- Prevent owners from editing protected columns through the direct policy: membership changes go through server functions.
DROP POLICY IF EXISTS "owner manages members" ON public.organization_members;

CREATE TABLE public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_user_id uuid,
  target_email text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_audit_logs TO authenticated;
GRANT ALL ON public.admin_audit_logs TO service_role;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "audit read" ON public.admin_audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR (organization_id IS NOT NULL AND public.org_role_of(organization_id, auth.uid()) = 'owner'));
CREATE INDEX admin_audit_logs_org_idx ON public.admin_audit_logs (organization_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.admin_delete_organization(_org uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Somente o administrador da plataforma pode excluir clientes.'; end if;
  update public.user_preferences set active_organization_id=null, active_connection_id=null where active_organization_id=_org;
  delete from public.analytics_reports where organization_id=_org;
  delete from public.pipedrive_events where connection_id in (select id from public.pipedrive_connections where organization_id=_org);
  delete from public.pipedrive_tokens where connection_id in (select id from public.pipedrive_connections where organization_id=_org);
  delete from public.pipedrive_connections where organization_id=_org;
  delete from public.organization_invitations where organization_id=_org;
  delete from public.organization_members where organization_id=_org;
  delete from public.oauth_states where organization_id=_org;
  delete from public.organizations where id=_org;
end $$;
REVOKE ALL ON FUNCTION public.admin_delete_organization(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_organization(uuid) TO authenticated, service_role;