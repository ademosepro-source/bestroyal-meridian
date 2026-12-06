-- Refreshes the Primary section's subject list to the school's updated
-- final list. Existing rows are renamed/rescoped in place (not dropped and
-- recreated) so their subject_teachers assignments and exam_scores stay
-- attached to the same subject. Only 'Drawing' is removed outright, since
-- it is not on the updated list; its exam_scores and subject_teachers rows
-- are removed first to satisfy foreign keys.
update public.subjects set name = 'Social and Citizenship Studies' where name = 'Social Citizenship Studies';
update public.subjects set name = 'Prevocational Studies' where name = 'Pre-vocational Studies';
update public.subjects set name = 'Physical and Health Education (PHE)' where name = 'P.H.E. (Physical and Health Education)';
update public.subjects set name = 'Digital Literacy', code = 'DLT' where name = 'Basic Digital Literacy (Computer)';
update public.subjects set name = 'Cultural and Creative Arts (CCA)' where name = 'C.C.A. (Cultural and Creative Arts)';

-- Verbal Reasoning, Quantitative Reasoning and CRK were previously shared
-- across both sections (level = null); the school now scopes them to Primary.
update public.subjects
  set name = 'Christian Religious Knowledge (CRK) / Islamic Religious Knowledge (IRK)', level = 'primary'
  where name = 'C.R.K. (Christian Religious Knowledge)';
update public.subjects set level = 'primary' where name = 'Verbal Reasoning';
update public.subjects set level = 'primary' where name = 'Quantitative Reasoning';

-- Drop Drawing entirely (not on the updated list).
delete from public.exam_scores where subject_id in (select id from public.subjects where name = 'Drawing');
delete from public.subject_teachers where subject_id in (select id from public.subjects where name = 'Drawing');
delete from public.subjects where name = 'Drawing';

-- New Primary subjects.
insert into public.subjects (name, code, level) values
  ('Handwriting', 'HWR', 'primary'),
  ('Nigerian Language (Yoruba)', 'YOR', 'primary')
on conflict (name) do update set code = excluded.code, level = excluded.level;
