-- Replaces the placeholder subject list from seed.sql with the school's
-- final, approved subject lists for the Primary and Nursery sections.
-- The 9 placeholder subjects have no subject_teachers or exam_scores
-- referencing them yet, so they are safe to remove outright.
delete from public.subjects
where name in (
  'English Language', 'Mathematics', 'Basic Science', 'Social Studies',
  'Creative Arts', 'Phonics', 'Numeracy', 'Handwriting', 'Physical Education'
);

-- Primary Section — Final Subject List
insert into public.subjects (name, code, level) values
  ('Mathematics', 'MTH', 'primary'),
  ('Social Citizenship Studies', 'SCS', 'primary'),
  ('Nigerian History', 'NGH', 'primary'),
  ('Basic Science and Technology', 'BST', 'primary'),
  ('English Language', 'ENG', 'primary'),
  ('C.C.A. (Cultural and Creative Arts)', 'CCA', 'primary'),
  ('Literature', 'LIT', 'primary'),
  ('Basic Digital Literacy (Computer)', 'BDL', 'primary'),
  ('P.H.E. (Physical and Health Education)', 'PHE', 'primary'),
  ('Pre-vocational Studies', 'PVS', 'primary'),
  ('Drawing', 'DRW', 'primary')
on conflict (name) do update set code = excluded.code, level = excluded.level;

-- Nursery Section — Final Subject List
insert into public.subjects (name, code, level) values
  ('Numeracy', 'NUM', 'nursery'),
  ('Health Habits', 'HLH', 'nursery'),
  ('Guided Phonics', 'GPH', 'nursery'),
  ('Literacy', 'LCY', 'nursery'),
  ('Social Norms', 'SON', 'nursery'),
  ('Rhymes', 'RHY', 'nursery'),
  ('Language and Colouring', 'LNC', 'nursery'),
  ('Nursery Science', 'NSC', 'nursery'),
  ('Practical Life', 'PRL', 'nursery')
on conflict (name) do update set code = excluded.code, level = excluded.level;

-- Taught in both sections — no single level restriction.
insert into public.subjects (name, code, level) values
  ('Verbal Reasoning', 'VER', null),
  ('Quantitative Reasoning', 'QUA', null),
  ('C.R.K. (Christian Religious Knowledge)', 'CRK', null)
on conflict (name) do update set code = excluded.code, level = excluded.level;
