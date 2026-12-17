-- استوديو البحث القرآني والحديثي — جداول Supabase لحفظ الحسابات والأبحاث والتشجير والإعدادات والمحفوظات
-- شغّل هذا الملف مرة واحدة في Supabase SQL Editor لتفعيل جميع الجداول العلائقية

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  specialty text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.research_documents (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  content_html text not null default '',
  created_at bigint not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

create index if not exists research_documents_user_updated_idx
  on public.research_documents (user_id, updated_at desc);

create table if not exists public.research_sections (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id text not null,
  title text not null default '',
  level smallint not null default 0,
  color text not null default 'default',
  custom_color text not null default '',
  position integer not null default 0,
  content_html text not null default '<p></p>',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, document_id)
    references public.research_documents (user_id, id)
    on delete cascade
);

create index if not exists research_sections_user_doc_pos_idx
  on public.research_sections (user_id, document_id, position asc);

create table if not exists public.research_trees (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id text not null,
  title text not null default '',
  layout text not null default 'vertical',
  node_shape text not null default 'rounded',
  color_theme text not null default 'olive',
  arrow_mode text not null default 'static',
  tree_data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, document_id)
    references public.research_documents (user_id, id)
    on delete cascade
);

create index if not exists research_trees_user_doc_idx
  on public.research_trees (user_id, document_id);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  site_theme text not null default 'parchment',
  default_font text not null default '',
  default_text_color text not null default '',
  editor_preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hadith_bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  hadith_id text not null,
  hadith_data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, hadith_id)
);

-- تفعيل سياسات الأمان على مستوى الصف (RLS)
alter table public.profiles enable row level security;
alter table public.research_documents enable row level security;
alter table public.research_sections enable row level security;
alter table public.research_trees enable row level security;
alter table public.user_settings enable row level security;
alter table public.hadith_bookmarks enable row level security;

drop policy if exists "Users can manage own profile" on public.profiles;
create policy "Users can manage own profile"
  on public.profiles
  for all
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can manage own research documents" on public.research_documents;
create policy "Users can manage own research documents"
  on public.research_documents
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage own research sections" on public.research_sections;
create policy "Users can manage own research sections"
  on public.research_sections
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage own research trees" on public.research_trees;
create policy "Users can manage own research trees"
  on public.research_trees
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage own settings" on public.user_settings;
create policy "Users can manage own settings"
  on public.user_settings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage own hadith bookmarks" on public.hadith_bookmarks;
create policy "Users can manage own hadith bookmarks"
  on public.hadith_bookmarks
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- منح الصلاحيات اللازمة لدور الخادم service_role والمستخدمين المسجلين
grant usage on schema public to anon, authenticated, service_role;
grant all on table public.profiles to authenticated, service_role;
grant all on table public.research_documents to authenticated, service_role;
grant all on table public.research_sections to authenticated, service_role;
grant all on table public.research_trees to authenticated, service_role;
grant all on table public.user_settings to authenticated, service_role;
grant all on table public.hadith_bookmarks to authenticated, service_role;
