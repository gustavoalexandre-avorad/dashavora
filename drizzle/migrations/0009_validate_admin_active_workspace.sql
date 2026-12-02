CREATE OR REPLACE FUNCTION public.validate_active_workspace() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $function$
BEGIN
 IF NEW.active_organization_id IS NOT NULL AND NOT (public.is_org_member(NEW.active_organization_id, NEW.user_id) OR (public.has_role(NEW.user_id, 'admin'::public.app_role) AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = NEW.active_organization_id AND o.status = 'active'))) THEN RAISE EXCEPTION 'Clínica não autorizada'; END IF;
 IF NEW.active_connection_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.pipedrive_connections c JOIN public.organizations o ON o.id = c.organization_id WHERE c.id = NEW.active_connection_id AND c.organization_id = NEW.active_organization_id AND o.status = 'active' AND (public.is_org_member(c.organization_id, NEW.user_id) OR public.has_role(NEW.user_id, 'admin'::public.app_role))) THEN RAISE EXCEPTION 'Conexão não pertence à clínica selecionada'; END IF;
 RETURN NEW;
END $function$;