CREATE FUNCTION public.member_seat_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE org public.organizations;
BEGIN
 SELECT * INTO org FROM public.organizations WHERE id=NEW.organization_id FOR UPDATE;
 IF org.id IS NULL OR org.status<>'active' THEN RAISE EXCEPTION 'Cliente indisponível.'; END IF;
 IF org.max_users IS NOT NULL AND (SELECT count(*) FROM public.organization_members WHERE organization_id=NEW.organization_id)>=org.max_users THEN RAISE EXCEPTION 'Limite de usuários deste cliente atingido.'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.member_seat_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER enforce_member_seat BEFORE INSERT ON public.organization_members FOR EACH ROW EXECUTE FUNCTION public.member_seat_guard();
CREATE FUNCTION public.find_account_id_by_email(_email text) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT id FROM auth.users WHERE lower(email)=lower(trim(_email)) LIMIT 1 $$;
REVOKE ALL ON FUNCTION public.find_account_id_by_email(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.find_account_id_by_email(text) TO service_role;
CREATE FUNCTION public.mutate_client_member(_actor uuid,_org uuid,_target uuid,_action text,_role public.org_role DEFAULT NULL,_name text DEFAULT NULL,_email text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor_role public.org_role; target_role public.org_role; admin boolean; org_status text;
BEGIN
 SELECT status INTO org_status FROM public.organizations WHERE id=_org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cliente não encontrado.'; END IF;
 admin:=public.has_role(_actor,'admin'); actor_role:=public.org_role_of(_org,_actor);
 SELECT role INTO target_role FROM public.organization_members WHERE organization_id=_org AND user_id=_target FOR UPDATE;
 IF _action='create' THEN
  IF org_status<>'active' OR target_role IS NOT NULL THEN RAISE EXCEPTION 'Cliente indisponível ou usuário já associado.'; END IF;
  IF NOT admin AND NOT (actor_role='owner' AND _role IN ('manager','operator') OR actor_role='manager' AND _role='operator') THEN RAISE EXCEPTION 'Sem permissão para criar este nível.'; END IF;
  IF _role IS NULL THEN RAISE EXCEPTION 'Informe o nível de acesso.'; END IF;
  INSERT INTO public.organization_members(organization_id,user_id,role,full_name,status) VALUES(_org,_target,_role,_name,'active');
 ELSE
  IF target_role IS NULL OR _actor=_target OR NOT (admin OR target_role<>'owner' AND (actor_role='owner' OR actor_role='manager' AND target_role='operator')) THEN RAISE EXCEPTION 'Sem permissão para alterar este usuário.'; END IF;
  IF _action='activate' THEN
   IF org_status<>'active' THEN RAISE EXCEPTION 'Cliente bloqueado.'; END IF;
   UPDATE public.organization_members SET status='active' WHERE organization_id=_org AND user_id=_target;
  ELSIF _action='disable' THEN UPDATE public.organization_members SET status='disabled' WHERE organization_id=_org AND user_id=_target;
  ELSIF _action='remove' THEN DELETE FROM public.organization_members WHERE organization_id=_org AND user_id=_target;
  ELSIF _action='role' THEN
   IF _role IS NULL OR NOT (admin OR actor_role='owner' AND _role IN ('manager','operator') OR actor_role='manager' AND _role='operator') THEN RAISE EXCEPTION 'Nível não autorizado.'; END IF;
   UPDATE public.organization_members SET role=_role WHERE organization_id=_org AND user_id=_target;
  ELSE RAISE EXCEPTION 'Ação inválida.';
  END IF;
 END IF;
 INSERT INTO public.admin_audit_logs(actor_id,organization_id,action,target_user_id,target_email,details) VALUES(_actor,_org,CASE WHEN _action='create' THEN 'user.created' ELSE 'user.'||_action END,_target,_email,jsonb_build_object('role',_role));
END $$;
REVOKE ALL ON FUNCTION public.mutate_client_member(uuid,uuid,uuid,text,public.org_role,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mutate_client_member(uuid,uuid,uuid,text,public.org_role,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.accept_organization_invitation(_hash text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE invitation public.organization_invitations; verified_email text; inviter_role public.org_role;
BEGIN
 SELECT lower(email) INTO verified_email FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL;
 IF verified_email IS NULL THEN RAISE EXCEPTION 'Confirme seu e-mail antes de aceitar.'; END IF;
 SELECT * INTO invitation FROM public.organization_invitations WHERE token_hash=_hash FOR UPDATE;
 IF invitation.id IS NULL OR invitation.accepted_at IS NOT NULL OR invitation.revoked_at IS NOT NULL OR invitation.expires_at<=now() OR invitation.email<>verified_email THEN RAISE EXCEPTION 'Convite inválido, expirado ou destinado a outro e-mail.'; END IF;
 PERFORM 1 FROM public.organizations WHERE id=invitation.organization_id AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cliente bloqueado.'; END IF;
 inviter_role:=public.org_role_of(invitation.organization_id,invitation.invited_by);
 IF inviter_role NOT IN ('owner','manager') OR inviter_role IS NULL OR (inviter_role='manager' AND invitation.role<>'operator') OR invitation.role='owner' THEN RAISE EXCEPTION 'Remetente ou nível não autorizado.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=invitation.organization_id AND user_id=auth.uid()) THEN
  INSERT INTO public.organization_members(organization_id,user_id,role) VALUES(invitation.organization_id,auth.uid(),invitation.role);
 END IF;
 UPDATE public.organization_invitations SET accepted_at=now() WHERE id=invitation.id;
 INSERT INTO public.admin_audit_logs(actor_id,organization_id,action,target_user_id,target_email,details) VALUES(auth.uid(),invitation.organization_id,'invitation.accepted',auth.uid(),verified_email,jsonb_build_object('role',invitation.role));
 RETURN invitation.organization_id;
END $$;
REVOKE ALL ON FUNCTION public.accept_organization_invitation(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.accept_organization_invitation(text) TO authenticated,service_role;