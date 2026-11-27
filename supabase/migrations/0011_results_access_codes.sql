-- Lets a pupil's parent print their end-of-term documents (report card,
-- newsletter, next term's bill, payment history) via a short access code
-- instead of signing into the full parent portal. One active code per
-- student at a time; publishing a later term's report card replaces it,
-- which is what makes the old code stop working.
create table public.access_codes (
  student_id uuid primary key references public.students (id) on delete cascade,
  term_id uuid not null references public.terms (id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now()
);

-- No RLS policies: only the service-role client (used in the report card
-- publish action and the public code-verification action) ever touches
-- this table. Nobody can read a code's hash through the regular client.
alter table public.access_codes enable row level security;

-- Tags an announcement as a specific term's end-of-term newsletter, so the
-- /results bundle can show it. Unrelated to the existing audience targeting.
alter table public.announcements
  add column term_id uuid references public.terms (id) on delete set null;
