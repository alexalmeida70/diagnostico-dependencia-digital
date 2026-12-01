-- Store WhatsApp in E.164 format for new diagnostic submissions.
-- Nullable to preserve records created before the phone field was introduced.
alter table public.digital_dependence_diagnostics
  add column if not exists phone text;
