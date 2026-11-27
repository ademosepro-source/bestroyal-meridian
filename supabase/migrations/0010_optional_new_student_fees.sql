-- Lets a fee category (e.g. Uniform, Sportswear) be marked as something only
-- new students are automatically billed for, with it staying available as an
-- optional add-on for continuing students at invoice-generation time.
alter table public.fee_categories
  add column applies_to text not null default 'all_students'
    check (applies_to in ('all_students', 'new_students_only'));

-- Whether a pupil counts as "new" (admission date/session history is messy
-- for pupils entered before this system existed, so this is a manual flag
-- the admin sets, not derived from admission_session_id).
alter table public.students
  add column is_new_student boolean not null default true;
