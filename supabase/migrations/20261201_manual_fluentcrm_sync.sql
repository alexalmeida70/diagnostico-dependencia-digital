-- Manual FluentCRM sync status for digital-dependence diagnostics.
-- Existing submissions start as pending and are never pushed to FluentCRM automatically.
alter table public.digital_dependence_diagnostics
  add column if not exists crm_sync_status text not null default 'pending',
  add column if not exists fluentcrm_contact_id bigint,
  add column if not exists crm_synced_at timestamptz,
  add column if not exists crm_sync_error text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'digital_dependence_diagnostics_crm_sync_status_check'
      and conrelid = 'public.digital_dependence_diagnostics'::regclass
  ) then
    alter table public.digital_dependence_diagnostics
      add constraint digital_dependence_diagnostics_crm_sync_status_check
      check (crm_sync_status in ('pending', 'synced', 'error'));
  end if;
end
$$;
