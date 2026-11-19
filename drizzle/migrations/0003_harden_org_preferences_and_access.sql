REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role), public.is_org_member(uuid, uuid), public.org_role_of(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role), public.is_org_member(uuid, uuid), public.org_role_of(uuid, uuid) TO authenticated, service_role;
CREATE INDEX IF NOT EXISTS pipedrive_connections_org_idx ON public.pipedrive_connections(organization_id);
CREATE OR REPLACE FUNCTION public.validate_active_workspace() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.active_organization_id IS NOT NULL AND NOT public.is_org_member(NEW.active_organization_id, NEW.user_id) THEN RAISE EXCEPTION 'Clínica não autorizada'; END IF;
 IF NEW.active_connection_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.pipedrive_connections c WHERE c.id=NEW.active_connection_id AND c.organization_id=NEW.active_organization_id AND public.is_org_member(c.organization_id,NEW.user_id)) THEN RAISE EXCEPTION 'Conexão não pertence à clínica selecionada'; END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.validate_active_workspace() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER validate_active_workspace_before_write BEFORE INSERT OR UPDATE ON public.user_preferences FOR EACH ROW EXECUTE FUNCTION public.validate_active_workspace();