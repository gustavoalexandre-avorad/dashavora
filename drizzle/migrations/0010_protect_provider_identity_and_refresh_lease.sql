REVOKE UPDATE ON public.pipedrive_connections FROM authenticated;
GRANT UPDATE (primary_pipeline_id, scheduled_stage_id, attended_stage_id, source_field_key, last_synced_at) ON public.pipedrive_connections TO authenticated;
REVOKE UPDATE ON public.organizations FROM authenticated;
ALTER TABLE public.pipedrive_tokens ADD COLUMN refresh_lease_id uuid, ADD COLUMN refresh_lease_until timestamptz;
CREATE FUNCTION public.acquire_pipedrive_refresh_lease(_connection uuid, _lease uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.pipedrive_tokens SET refresh_lease_id=_lease,refresh_lease_until=now()+interval '30 seconds' WHERE connection_id=_connection AND expires_at<=now() AND (refresh_lease_until IS NULL OR refresh_lease_until<=now());
 RETURN FOUND;
END $$;
CREATE FUNCTION public.release_pipedrive_refresh_lease(_connection uuid,_lease uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ UPDATE public.pipedrive_tokens SET refresh_lease_id=null,refresh_lease_until=null WHERE connection_id=_connection AND refresh_lease_id=_lease $$;
REVOKE ALL ON FUNCTION public.acquire_pipedrive_refresh_lease(uuid,uuid),public.release_pipedrive_refresh_lease(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_pipedrive_refresh_lease(uuid,uuid),public.release_pipedrive_refresh_lease(uuid,uuid) TO service_role;