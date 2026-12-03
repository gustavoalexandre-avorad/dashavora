ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS hidden_tabs text[] NOT NULL DEFAULT ARRAY[]::text[];

COMMENT ON COLUMN public.organizations.hidden_tabs IS
  'Paths of the sidebar panels hidden for this client. Empty array means every panel is visible.';