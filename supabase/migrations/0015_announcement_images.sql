-- Lets announcements optionally carry an image (e.g. a festive banner),
-- shown above the title/body on the public website.
alter table public.announcements add column image_url text;
