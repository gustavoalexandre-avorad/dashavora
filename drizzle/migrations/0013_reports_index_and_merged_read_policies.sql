CREATE INDEX IF NOT EXISTS analytics_reports_connection_id_idx ON public.analytics_reports(connection_id);

DROP POLICY IF EXISTS "platform admin reads shared panels" ON public.analytics_reports;
DROP POLICY IF EXISTS reports_read ON public.analytics_reports;
CREATE POLICY reports_read ON public.analytics_reports FOR SELECT TO authenticated USING (
  (public.is_org_member(organization_id, auth.uid()) AND (user_id = auth.uid() OR shared))
  OR (public.has_role(auth.uid(), 'admin'::public.app_role) AND (shared OR user_id = auth.uid())
      AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = analytics_reports.organization_id AND o.status = 'active'))
);

DROP POLICY IF EXISTS "members read connections" ON public.pipedrive_connections;
DROP POLICY IF EXISTS "platform admin reads panel connections" ON public.pipedrive_connections;
CREATE POLICY "read connections" ON public.pipedrive_connections FOR SELECT TO authenticated USING (
  public.is_org_member(organization_id, auth.uid())
  OR (public.has_role(auth.uid(), 'admin'::public.app_role)
      AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = pipedrive_connections.organization_id AND o.status = 'active'))
);