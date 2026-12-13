-- Reisapp: database, foto-opslag en toegang voor het gezin.
-- Eenmalig plakken in Supabase → SQL Editor → New query → Run.
-- Opnieuw draaien kan geen kwaad (bijv. na het aanpassen van de e-mailadressen).
--
-- VUL ONDERAAN DE VIER E-MAILADRESSEN IN voordat je op Run drukt.
-- Zet die adressen NIET terug in de repo: dit bestand blijft met de voorbeelden.

-- 1. Wie hoort bij het gezin (alleen deze adressen kunnen een account maken)
create table if not exists public.gezin (
  email text primary key,
  naam  text not null
);
alter table public.gezin enable row level security;

create or replace function public.is_gezin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gezin where email = lower(auth.jwt() ->> 'email'));
$$;

drop policy if exists "gezin leest gezin" on public.gezin;
create policy "gezin leest gezin" on public.gezin
  for select to authenticated using (public.is_gezin());

-- 2. Reizen (met tips) en dagboekmomenten
create table if not exists public.trips (
  id uuid primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.trips enable row level security;
drop policy if exists "gezin beheert reizen" on public.trips;
create policy "gezin beheert reizen" on public.trips
  for all to authenticated using (public.is_gezin()) with check (public.is_gezin());

create table if not exists public.moments (
  id uuid primary key,
  trip_id uuid not null references public.trips(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists moments_trip on public.moments(trip_id);
alter table public.moments enable row level security;
drop policy if exists "gezin beheert momenten" on public.moments;
create policy "gezin beheert momenten" on public.moments
  for all to authenticated using (public.is_gezin()) with check (public.is_gezin());

create table if not exists public.app_meta (
  key text primary key,
  value jsonb
);
alter table public.app_meta enable row level security;
drop policy if exists "gezin beheert meta" on public.app_meta;
create policy "gezin beheert meta" on public.app_meta
  for all to authenticated using (public.is_gezin()) with check (public.is_gezin());

-- 3. Alleen gezinsleden kunnen een account aanmaken
create or replace function public.alleen_gezin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.gezin where email = lower(new.email)) then
    raise exception 'Dit e-mailadres heeft geen toegang tot de reisapp';
  end if;
  return new;
end;
$$;
drop trigger if exists alleen_gezin on auth.users;
create trigger alleen_gezin before insert on auth.users
  for each row execute function public.alleen_gezin();

-- 4. Foto's: privé-opslag, alleen voor het gezin
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "gezin leest fotos" on storage.objects;
create policy "gezin leest fotos" on storage.objects
  for select to authenticated using (bucket_id = 'fotos' and public.is_gezin());
drop policy if exists "gezin plaatst fotos" on storage.objects;
create policy "gezin plaatst fotos" on storage.objects
  for insert to authenticated with check (bucket_id = 'fotos' and public.is_gezin());
drop policy if exists "gezin wijzigt fotos" on storage.objects;
create policy "gezin wijzigt fotos" on storage.objects
  for update to authenticated using (bucket_id = 'fotos' and public.is_gezin());
drop policy if exists "gezin verwijdert fotos" on storage.objects;
create policy "gezin verwijdert fotos" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and public.is_gezin());

-- 5. Wekker: een kleine aanroep die GitHub om de paar dagen doet, zodat het gratis project niet in slaap valt
create or replace function public.ping() returns text language sql stable as $$ select 'ok' $$;
grant execute on function public.ping() to anon;

-- 7. Rechten voor ingelogde gebruikers (nieuwe Supabase-projecten geven die niet automatisch).
--    De regels hierboven (is_gezin) bepalen daarna nog steeds wie echt iets ziet.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.trips, public.moments, public.app_meta to authenticated;
grant select on public.gezin to authenticated;
grant execute on function public.is_gezin() to authenticated;

-- 6. DE GEZINSLEDEN: vervang de vier voorbeeldadressen door de echte en druk op Run
insert into public.gezin (email, naam) values
  (lower('igor@voorbeeld.nl'),   'Igor'),
  (lower('sandra@voorbeeld.nl'), 'Sandra'),
  (lower('elize@voorbeeld.nl'),  'Elize'),
  (lower('norah@voorbeeld.nl'),  'Norah')
on conflict (email) do update set naam = excluded.naam;
delete from public.gezin where email like '%@voorbeeld.nl';
