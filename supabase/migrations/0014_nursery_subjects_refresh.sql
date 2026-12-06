-- Refreshes the Nursery section's subject list to the school's updated list.
-- Verbal Reasoning, Quantitative Reasoning and CRK/IRK are now explicitly
-- requested for Nursery too (they were scoped to primary-only in
-- 0013_primary_subjects_refresh.sql) -> restore them to shared (level = null)
-- rather than duplicating the subject row; their subject_teachers rows for
-- nursery classes were never removed, so nothing else to do for them.
update public.subjects set level = null where name = 'Verbal Reasoning';
update public.subjects set level = null where name = 'Quantitative Reasoning';
update public.subjects set level = null where name = 'Christian Religious Knowledge (CRK) / Islamic Religious Knowledge (IRK)';

-- Drop Guided Phonics and Language and Colouring (not on the updated list).
-- Neither has any exam_scores recorded yet, so this is safe.
delete from public.subject_teachers where subject_id in (
  select id from public.subjects where name in ('Guided Phonics', 'Language and Colouring')
);
delete from public.subjects where name in ('Guided Phonics', 'Language and Colouring');

-- New Nursery subjects (split out of the old combined "Language and Colouring").
insert into public.subjects (name, code, level) values
  ('Colouring', 'COL', 'nursery'),
  ('Language Development', 'LDV', 'nursery')
on conflict (name) do update set code = excluded.code, level = excluded.level;
