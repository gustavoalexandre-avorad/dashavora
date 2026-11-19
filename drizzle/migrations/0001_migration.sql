alter table public.pipedrive_connections
  add column scheduled_stage_id integer,
  add column attended_stage_id integer,
  add column source_field_key text;