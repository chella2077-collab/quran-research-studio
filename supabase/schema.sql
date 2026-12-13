-- استوديو البحث القرآني والحديثي — جداول Supabase لحفظ الحسابات والأبحاث والمحفوظات
-- شغّل هذا الملف مرة واحدة في Supabase SQL Editor لتفعيل الجداول العلائقية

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

drop policy if exists "Users can manage own hadith bookmarks" on public.hadith_bookmarks;
create policy "Users can manage own hadith bookmarks"
  on public.hadith_bookmarks
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
