create table if not exists public.digital_dependence_site_settings (
  id smallint primary key default 1 check (id = 1),
  site_name text not null default 'Diagnóstico de Dependência Digital',
  seo_title text not null default 'Diagnóstico de Dependência Digital | Máquina de Resultados',
  seo_description text not null default 'Responda a oito perguntas sobre a presença digital da sua empresa e veja seu resultado.',
  og_image_data text,
  og_image_mime text check (og_image_mime is null or og_image_mime in ('image/webp','image/jpeg','image/png')),
  gtm_id text not null default '',
  ga4_id text not null default '',
  meta_pixel_id text not null default '',
  clarity_id text not null default '',
  updated_at timestamptz not null default now(),
  constraint digital_dependence_og_image_limit check (og_image_data is null or length(og_image_data) <= 2000000)
);
alter table public.digital_dependence_site_settings enable row level security;
revoke all on table public.digital_dependence_site_settings from anon, authenticated;
grant all on table public.digital_dependence_site_settings to service_role;
insert into public.digital_dependence_site_settings (id) values (1) on conflict (id) do nothing;
