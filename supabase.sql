-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
create table if not exists public.votes (
  voter       text        not null,            -- name as typed (display)
  voter_key   text        not null,            -- lower-cased, trimmed
  clip        text        not null,            -- e.g. G1
  choice      text        not null check (choice in ('A','B','none')),
  shown_first text        not null check (shown_first in ('A','B')),
  updated_at  timestamptz not null default now(),
  primary key (voter_key, clip)
);

alter table public.votes enable row level security;

-- Anyone with the site can add or change a vote; nobody can read or delete
-- through the public key. You read results in the Supabase dashboard.
create policy "anon insert" on public.votes for insert to anon with check (true);
create policy "anon update" on public.votes for update to anon using (true) with check (true);

-- Tallies per clip (view them in Table Editor -> Views, or run: select * from tally;)
create or replace view public.tally as
select clip,
       count(*) filter (where choice = 'A')    as a_votes,
       count(*) filter (where choice = 'B')    as b_votes,
       count(*) filter (where choice = 'none') as no_preference,
       count(*)                                 as total
from public.votes group by clip order by clip;
