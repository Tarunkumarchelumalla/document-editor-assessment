-- Run once in a new project: Supabase > SQL Editor > paste > Run.
-- Access is enforced here with row level security, so a bug in the app
-- cannot expose a document the signed-in user has no right to.
begin;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default 'Untitled document' check (char_length(title) between 1 and 200),
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}',
  -- Goes up on every save. Lets the API refuse a save based on an old copy.
  version integer not null default 1,
  -- Name of the imported file, when its original is kept in R2.
  source_name text check (char_length(source_name) <= 255),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_owner_idx on public.documents (owner_id);

create table public.document_shares (
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  primary key (document_id, user_id)
);
create index document_shares_user_idx on public.document_shares (user_id);

-- Every auth user gets a profile, so people can be found by email when sharing.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, lower(new.email));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_document() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger documents_touch before update on public.documents
  for each row execute function public.touch_document();

-- Security definer helpers: policies on documents and shares refer to each
-- other, which would recurse forever if written as plain subqueries.
create function public.is_owner(doc uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d where d.id = doc and d.owner_id = auth.uid())
$$;

create function public.shared_role(doc uuid) returns text
language sql stable security definer set search_path = '' as $$
  select s.role from public.document_shares s where s.document_id = doc and s.user_id = auth.uid()
$$;

-- People on the same document can see each other's email.
create function public.can_see_profile(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with mine as (
    select d.id from public.documents d where d.owner_id = auth.uid()
    union
    select s.document_id from public.document_shares s where s.user_id = auth.uid()
  )
  select person = auth.uid()
    or exists (select 1 from mine join public.documents d on d.id = mine.id where d.owner_id = person)
    or exists (select 1 from mine join public.document_shares s on s.document_id = mine.id where s.user_id = person)
$$;

-- "Who's here" uses one private Realtime channel per document, named document:<id>.
create function public.can_join_channel(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^document:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then public.is_owner(substr(topic, 10)::uuid) or public.shared_role(substr(topic, 10)::uuid) is not null
    else false
  end
$$;

-- The only way to grant access. Looks the person up without exposing the user list.
create function public.share_document(doc uuid, person_email text, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare person uuid;
begin
  if not public.is_owner(doc) then raise exception 'not_owner'; end if;
  if new_role is null or new_role not in ('viewer', 'editor') then raise exception 'bad_role'; end if;
  select p.id into person from public.profiles p where p.email = lower(trim(person_email));
  if person is null then raise exception 'user_not_found'; end if;
  if person = auth.uid() then raise exception 'cannot_share_with_self'; end if;
  insert into public.document_shares (document_id, user_id, role) values (doc, person, new_role)
  on conflict (document_id, user_id) do update set role = excluded.role;
end $$;

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_shares enable row level security;

create policy "see related profiles" on public.profiles for select to authenticated
  using (public.can_see_profile(id));

create policy "read own or shared" on public.documents for select to authenticated
  using (owner_id = (select auth.uid()) or public.shared_role(id) is not null);
create policy "create own" on public.documents for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owner or editor updates" on public.documents for update to authenticated
  using (owner_id = (select auth.uid()) or public.shared_role(id) = 'editor')
  with check (owner_id = (select auth.uid()) or public.shared_role(id) = 'editor');
create policy "owner deletes" on public.documents for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "people on a document see who else is" on public.document_shares for select to authenticated
  using (public.is_owner(document_id) or public.shared_role(document_id) is not null);
create policy "owner revokes" on public.document_shares for delete to authenticated
  using (public.is_owner(document_id));

create policy "see who is here" on realtime.messages for select to authenticated
  using (extension = 'presence' and public.can_join_channel((select realtime.topic())));
create policy "say I am here" on realtime.messages for insert to authenticated
  with check (extension = 'presence' and public.can_join_channel((select realtime.topic())));

-- Column grants stop an editor from changing owner_id or version directly.
revoke all on public.profiles, public.documents, public.document_shares from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, delete on public.documents to authenticated;
grant insert (title, content) on public.documents to authenticated;
grant update (title, content, source_name) on public.documents to authenticated;
grant select, delete on public.document_shares to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_owner(uuid), public.shared_role(uuid),
  public.can_see_profile(uuid), public.can_join_channel(text), public.share_document(uuid, text, text) to authenticated;

-- Comments. Anyone who can open a document can comment on it, viewers included.
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Set on replies. Threads are one level deep.
  parent_id uuid references public.comments (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  -- The text commented on, and which match of it, counting from 0. Null for the whole document.
  quote text check (char_length(quote) between 1 and 1000),
  occurrence integer not null default 0 check (occurrence >= 0),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  check (parent_id is null or (quote is null and not resolved))
);
create index comments_document_idx on public.comments (document_id, created_at);
create index comments_parent_idx on public.comments (parent_id);

create function public.is_thread(comment uuid, doc uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.comments c where c.id = comment and c.document_id = doc and c.parent_id is null
  )
$$;

alter table public.comments enable row level security;
create policy "people on a document read comments" on public.comments for select to authenticated
  using (public.is_owner(document_id) or public.shared_role(document_id) is not null);
create policy "people on a document comment" on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (public.is_owner(document_id) or public.shared_role(document_id) is not null)
    and (parent_id is null or public.is_thread(parent_id, document_id))
  );
create policy "author, owner or editor resolves" on public.comments for update to authenticated
  using (
    parent_id is null and (
      public.is_owner(document_id) or public.shared_role(document_id) = 'editor'
      or (author_id = (select auth.uid()) and public.shared_role(document_id) is not null)
    )
  );
create policy "author or owner deletes" on public.comments for delete to authenticated
  using (
    public.is_owner(document_id)
    or (author_id = (select auth.uid()) and public.shared_role(document_id) is not null)
  );

revoke all on public.comments from anon, authenticated;
grant select, delete on public.comments to authenticated;
grant insert (document_id, parent_id, body, quote, occurrence) on public.comments to authenticated;
grant update (resolved) on public.comments to authenticated;
revoke execute on function public.is_thread(uuid, uuid) from public, anon;
grant execute on function public.is_thread(uuid, uuid) to authenticated;

commit;
