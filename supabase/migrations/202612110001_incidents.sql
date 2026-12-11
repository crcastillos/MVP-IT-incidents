begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null
);
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  name text not null,
  unique (company_id, id)
);
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  name text not null,
  unique (company_id, id)
);
create table public.profiles (
  id uuid primary key references auth.users(id),
  display_name text not null,
  role text not null check (role in ('technician','customer')),
  contact_id uuid unique references public.contacts,
  check ((role = 'customer') = (contact_id is not null))
);
create table public.classifications (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  prefix text not null unique check (prefix ~ '^[A-Z]{2,6}$')
);
create table private.incident_counters (
  prefix text primary key,
  last_value bigint not null check (last_value > 0)
);
create type public.incident_status as enum (
  'open','in_progress','waiting_customer','waiting_vendor','resolved','closed'
);
create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  company_id uuid not null references public.companies,
  asset_id uuid not null,
  contact_id uuid not null,
  created_by uuid not null references public.profiles,
  title text not null check (char_length(btrim(title)) between 1 and 150),
  classification_id uuid not null references public.classifications,
  status public.incident_status not null default 'open',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  foreign key (company_id, asset_id) references public.assets (company_id, id),
  foreign key (company_id, contact_id) references public.contacts (company_id, id),
  check ((status = 'closed') = (closed_at is not null))
);
create index incidents_contact_date on public.incidents (contact_id, created_at desc);
create index incidents_date on public.incidents (created_at desc);
create table public.comments (
  id uuid primary key,
  incident_id uuid references public.incidents,
  author_id uuid not null references public.profiles,
  author_name text not null,
  author_role text not null check (author_role in ('technician','customer')),
  body text,
  published_at timestamptz,
  expires_at timestamptz not null default now() + interval '1 hour',
  check (published_at is null or (
    incident_id is not null and body is not null and char_length(btrim(body)) between 1 and 5000
  ))
);
create index comments_incident_date on public.comments (incident_id, published_at, id);
create index comments_expired on public.comments (expires_at) where published_at is null;
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.comments on delete cascade,
  slot smallint not null check (slot between 1 and 6),
  object_path text not null unique default gen_random_uuid()::text,
  mime text,
  size_bytes integer,
  ready boolean not null default false,
  unique (comment_id, slot),
  check (not ready or coalesce(
    (slot between 1 and 5 and mime in ('image/jpeg','image/png') and size_bytes between 1 and 5242880)
    or (slot = 6 and mime = 'video/mp4' and size_bytes between 1 and 12582912), false))
);
create table public.incident_status_events (
  id bigint generated always as identity primary key,
  incident_id uuid not null references public.incidents,
  actor_id uuid not null references public.profiles,
  actor_name text not null,
  old_status public.incident_status,
  new_status public.incident_status not null,
  created_at timestamptz not null default now()
);
create index incident_status_events_date on public.incident_status_events (incident_id, id);

create function private.profile() returns public.profiles
language sql stable security definer set search_path = '' as $$
  select p from public.profiles p where p.id = (select auth.uid())
$$;
create function private.can_see_ticket(ticket uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.incidents i join public.profiles p on p.id = (select auth.uid())
    where i.id = ticket and (p.role = 'technician' or i.contact_id = p.contact_id)
  )
$$;
create function private.can_see_company(company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p left join public.contacts c on c.id = p.contact_id
    where p.id = (select auth.uid()) and (p.role = 'technician' or c.company_id = company)
  )
$$;

alter table private.incident_counters enable row level security;
alter table public.companies enable row level security;
alter table public.assets enable row level security;
alter table public.contacts enable row level security;
alter table public.profiles enable row level security;
alter table public.classifications enable row level security;
alter table public.incidents enable row level security;
alter table public.comments enable row level security;
alter table public.attachments enable row level security;
alter table public.incident_status_events enable row level security;
revoke all on public.companies, public.assets, public.contacts, public.profiles,
  public.classifications, public.incidents, public.comments, public.attachments,
  public.incident_status_events from anon, authenticated;
grant select on public.companies, public.assets, public.contacts, public.profiles,
  public.classifications, public.incidents, public.comments, public.attachments,
  public.incident_status_events to authenticated;
grant select, update on public.attachments to service_role;
grant select, delete on public.comments to service_role;

create policy companies_read on public.companies for select to authenticated using (private.can_see_company(id));
create policy assets_read on public.assets for select to authenticated using (private.can_see_company(company_id));
create policy contacts_read on public.contacts for select to authenticated
  using ((select (private.profile()).role) = 'technician' or id = (select (private.profile()).contact_id));
create policy own_profile on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy classifications_read on public.classifications for select to authenticated
  using ((select (private.profile()).id) is not null);
create policy incidents_read on public.incidents for select to authenticated
  using ((select (private.profile()).role) = 'technician' or contact_id = (select (private.profile()).contact_id));
create policy comments_read on public.comments for select to authenticated
  using ((published_at is not null and private.can_see_ticket(incident_id))
      or (published_at is null and author_id = (select auth.uid()) and expires_at > now()));
create policy attachments_read on public.attachments for select to authenticated
  using (exists (select 1 from public.comments c where c.id = comment_id));
create policy events_read on public.incident_status_events for select to authenticated
  using (private.can_see_ticket(incident_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('incident-attachments', 'incident-attachments', false, 12582912, array['image/jpeg','image/png','video/mp4']);

create function private.attachment_allowed(object_key text, for_upload boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.attachments a join public.comments c on c.id = a.comment_id
    where a.object_path = object_key and (
      (for_upload and not a.ready and c.published_at is null and c.expires_at > now()
        and c.author_id = (select auth.uid()) and (
          c.incident_id is null or (private.can_see_ticket(c.incident_id)
             and exists (select 1 from public.incidents i where i.id = c.incident_id and i.status <> 'closed'))
        ))
      or (not for_upload and a.ready and c.published_at is not null and private.can_see_ticket(c.incident_id))
    )
  )
$$;
create policy incident_object_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'incident-attachments' and private.attachment_allowed(name, true));
create policy incident_object_read on storage.objects for select to authenticated
  using (bucket_id = 'incident-attachments' and private.attachment_allowed(name, false));

create function public.prepare_comment(draft uuid, ticket uuid, photos integer, video boolean)
returns table (slot smallint, object_path text, ready boolean)
language plpgsql security definer set search_path = '' as $$
declare
  actor public.profiles := private.profile();
  existing public.comments;
begin
  if actor.id is null or draft is null then raise exception 'forbidden'; end if;
  if photos is null or photos not between 0 and 5 or video is null then raise exception 'invalid_slots'; end if;
  if ticket is not null then
    if not private.can_see_ticket(ticket) then raise exception 'forbidden'; end if;
    if exists (select 1 from public.incidents i where i.id = ticket and i.status = 'closed')
      and not exists (select 1 from public.comments c where c.id = draft and c.author_id = actor.id and c.published_at is not null)
    then raise exception 'ticket_closed'; end if;
  end if;
  insert into public.comments (id, incident_id, author_id, author_name, author_role)
    values (draft, ticket, actor.id, actor.display_name, actor.role) on conflict (id) do nothing;
  select * into existing from public.comments c where c.id = draft for update;
  if existing.author_id <> actor.id then raise exception 'forbidden'; end if;
  if existing.published_at is null then
    if existing.incident_id is distinct from ticket then raise exception 'forbidden'; end if;
    if existing.expires_at <= now() then raise exception 'expired_draft'; end if;
    if exists (select 1 from public.attachments a where a.comment_id = draft
        and not (a.slot between 1 and photos or (video and a.slot = 6)))
    then raise exception 'invalid_slots'; end if;
    insert into public.attachments (comment_id, slot)
      select draft, n from generate_series(1, photos) n
      union all select draft, 6 where video
      on conflict on constraint attachments_comment_id_slot_key do nothing;
  elsif ticket is not null and existing.incident_id is distinct from ticket then
    raise exception 'forbidden';
  end if;
  return query select a.slot, a.object_path, a.ready from public.attachments a
    where a.comment_id = draft order by a.slot;
end
$$;

create function public.publish_comment(
  draft uuid, message text, ticket uuid, company uuid, asset uuid, contact uuid, classification uuid, title text
)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor public.profiles := private.profile();
  pending public.comments;
  current_ticket public.incidents;
  prefix_text text;
  serial bigint;
begin
  if actor.id is null then raise exception 'forbidden'; end if;
  select * into pending from public.comments c where c.id = draft for update;
  if not found or pending.author_id <> actor.id then raise exception 'forbidden'; end if;
  if pending.published_at is not null then
    if ticket is not null and pending.incident_id <> ticket then raise exception 'forbidden'; end if;
    return pending.incident_id;
  end if;
  if pending.expires_at <= now() then raise exception 'expired_draft'; end if;
  if pending.incident_id is distinct from ticket then raise exception 'forbidden'; end if;
  if message is null or char_length(btrim(message)) not between 1 and 5000 then raise exception 'invalid_comment'; end if;
  if exists (select 1 from public.attachments a where a.comment_id = draft and not a.ready)
    then raise exception 'attachments_pending'; end if;
  if ticket is null then
    if not private.can_see_company(company) or (actor.role = 'customer' and contact is distinct from actor.contact_id)
      then raise exception 'forbidden'; end if;
    if title is null or char_length(btrim(title)) not between 1 and 150 then raise exception 'invalid_title'; end if;
    if not exists (select 1 from public.assets a where a.id = asset and a.company_id = company)
      or not exists (select 1 from public.contacts c where c.id = contact and c.company_id = company)
      then raise exception 'invalid_catalog'; end if;
    select c.prefix into prefix_text from public.classifications c where c.id = classification;
    if not found then raise exception 'invalid_catalog'; end if;
    insert into private.incident_counters (prefix,last_value) values (prefix_text,1)
      on conflict (prefix) do update set last_value = private.incident_counters.last_value + 1
      returning last_value into serial;
    insert into public.incidents (number, company_id, asset_id, contact_id, created_by, title, classification_id)
      values (prefix_text || '-' || lpad(serial::text, greatest(6, length(serial::text)), '0'),
        company, asset, contact, actor.id, btrim(title), classification) returning id into ticket;
    insert into public.incident_status_events (incident_id, actor_id, actor_name, new_status)
      values (ticket, actor.id, actor.display_name, 'open');
  else
    if not private.can_see_ticket(ticket) then raise exception 'forbidden'; end if;
    select * into current_ticket from public.incidents i where i.id = ticket for update;
    if current_ticket.status = 'closed' then raise exception 'ticket_closed'; end if;
  end if;
  update public.comments c set incident_id = ticket, body = btrim(message), published_at = clock_timestamp(),
    author_name = actor.display_name, author_role = actor.role where c.id = draft;
  return ticket;
end
$$;

create function public.update_incident(ticket uuid, expected_version integer, next_status public.incident_status, classification uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  actor public.profiles := private.profile();
  previous public.incidents;
begin
  if actor.role is distinct from 'technician' then raise exception 'forbidden'; end if;
  select * into previous from public.incidents i where i.id = ticket for update;
  if not found then raise exception 'forbidden'; end if;
  if previous.version is distinct from expected_version then raise exception 'stale_version'; end if;
  if previous.status = 'closed' then raise exception 'ticket_closed'; end if;
  if next_status is null or not (
    next_status = previous.status
    or (previous.status = 'open' and next_status = 'in_progress')
    or (previous.status = 'in_progress' and next_status in ('waiting_customer','waiting_vendor','resolved'))
    or (previous.status in ('waiting_customer','waiting_vendor','resolved') and next_status = 'in_progress')
    or (previous.status = 'resolved' and next_status = 'closed')
  ) then raise exception 'invalid_transition'; end if;
  if not exists (select 1 from public.classifications c where c.id = classification)
    then raise exception 'invalid_catalog'; end if;
  if next_status = previous.status and classification = previous.classification_id then return previous.version; end if;
  update public.incidents i set status = next_status, version = previous.version + 1, classification_id = classification,
    closed_at = case when next_status = 'closed' then clock_timestamp() else null end where i.id = ticket;
  if previous.status <> next_status then
    insert into public.incident_status_events (incident_id, actor_id, actor_name, old_status, new_status)
      values (ticket, actor.id, actor.display_name, previous.status, next_status);
  end if;
  return previous.version + 1;
end
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke all on function public.prepare_comment(uuid,uuid,integer,boolean),
  public.publish_comment(uuid,text,uuid,uuid,uuid,uuid,uuid,text),
  public.update_incident(uuid,integer,public.incident_status,uuid) from public, anon, authenticated;
grant execute on function public.prepare_comment(uuid,uuid,integer,boolean),
  public.publish_comment(uuid,text,uuid,uuid,uuid,uuid,uuid,text),
  public.update_incident(uuid,integer,public.incident_status,uuid) to authenticated;

create function public.expired_attachment_drafts()
returns table (id uuid, paths text[])
language sql security definer set search_path = '' as $$
  with expired as (
    select c.id from public.comments c where c.published_at is null
    and c.expires_at < clock_timestamp() - interval '10 minutes'
    order by c.expires_at limit 5 for update skip locked
  )
  select e.id, coalesce(array_agg(a.object_path) filter (where a.id is not null), '{}'::text[])
    from expired e left join public.attachments a on a.comment_id = e.id group by e.id
$$;
revoke all on function public.expired_attachment_drafts() from public, anon, authenticated;
grant execute on function public.expired_attachment_drafts() to service_role;
grant select, insert, update on public.profiles to service_role;

insert into public.companies (id,name) values
  ('10000000-0000-4000-8000-000000000001','Estudio Horizonte'),
  ('10000000-0000-4000-8000-000000000002','Taller Nube');
insert into public.assets (company_id,name) values
  ('10000000-0000-4000-8000-000000000001','Laptop de operaciones · IT-101'),
  ('10000000-0000-4000-8000-000000000001','Impresora de recepción · IT-102'),
  ('10000000-0000-4000-8000-000000000002','Router principal · IT-201');
insert into public.contacts (id,company_id,name) values
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Lucía Rivera'),
  ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Mateo Flores'),
  ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','Elena Cruz');
insert into public.classifications (name,prefix) values ('Hardware','HW'),('Software','SW'),('Red','RED');
commit;

