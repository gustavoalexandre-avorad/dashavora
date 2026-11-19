CREATE TABLE public.organization_invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 email text NOT NULL, role public.org_role NOT NULL DEFAULT 'operator', token_hash text NOT NULL UNIQUE, invited_by uuid NOT NULL,
 expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days', accepted_at timestamptz, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT invite_nonowner CHECK (role IN ('manager','operator'))
);
GRANT SELECT ON public.organization_invitations TO authenticated;
GRANT ALL ON public.organization_invitations TO service_role;
ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "managers read invites" ON public.organization_invitations FOR SELECT TO authenticated USING (public.org_role_of(organization_id, auth.uid()) IN ('owner','manager'));
CREATE INDEX invitations_org_idx ON public.organization_invitations(organization_id);
CREATE FUNCTION public.accept_organization_invitation(_hash text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE invitation public.organization_invitations; verified_email text;
BEGIN
 SELECT lower(email) INTO verified_email FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL;
 IF verified_email IS NULL THEN RAISE EXCEPTION 'Confirme seu e-mail antes de aceitar.'; END IF;
 SELECT * INTO invitation FROM public.organization_invitations WHERE token_hash=_hash FOR UPDATE;
 IF invitation.id IS NULL OR invitation.accepted_at IS NOT NULL OR invitation.revoked_at IS NOT NULL OR invitation.expires_at <= now() OR invitation.email<>verified_email THEN RAISE EXCEPTION 'Convite inválido, expirado ou destinado a outro e-mail.'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE organization_id=invitation.organization_id AND user_id=invitation.invited_by AND role IN ('owner','manager')) THEN RAISE EXCEPTION 'Remetente não autorizado.'; END IF;
 INSERT INTO public.organization_members(organization_id,user_id,role) VALUES(invitation.organization_id,auth.uid(),invitation.role) ON CONFLICT DO NOTHING;
 UPDATE public.organization_invitations SET accepted_at=now() WHERE id=invitation.id;
 RETURN invitation.organization_id;
END $$;
REVOKE ALL ON FUNCTION public.accept_organization_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_organization_invitation(text) TO authenticated;
CREATE TABLE public.pipedrive_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), connection_id uuid NOT NULL REFERENCES public.pipedrive_connections(id) ON DELETE CASCADE,
 event_key text NOT NULL, deal_id bigint NOT NULL, occurred_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
 stage_id integer, previous_stage_id integer, status text, action text NOT NULL, UNIQUE(connection_id,event_key)
);
GRANT SELECT ON public.pipedrive_events TO authenticated;
GRANT ALL ON public.pipedrive_events TO service_role;
ALTER TABLE public.pipedrive_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read prospective events" ON public.pipedrive_events FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.pipedrive_connections c WHERE c.id=connection_id AND public.is_org_member(c.organization_id,auth.uid())));
CREATE INDEX pipedrive_events_lookup_idx ON public.pipedrive_events(connection_id,deal_id,occurred_at);
ALTER TABLE public.pipedrive_connections ADD COLUMN webhook_id bigint;
COMMENT ON TABLE public.pipedrive_events IS 'Prospective stage/status evidence only; no replicated CRM records or invented historical transitions.';