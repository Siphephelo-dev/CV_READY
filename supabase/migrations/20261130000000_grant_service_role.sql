-- Give the bot server (service_role) access to the CV Ready tables.
--
-- Newer Supabase projects no longer grant table privileges to the API roles automatically for tables
-- created in SQL, so without this the server gets "permission denied for table users".
-- Only service_role is granted: anon and authenticated stay locked out (RLS is also on with no policies).

grant usage on schema public to service_role;

grant select, insert, update, delete on table
  public.users,
  public.profiles,
  public.education,
  public.qualifications,
  public.experiences,
  public.skills,
  public.cv_references,
  public.deletion_log
to service_role;

grant usage, select on all sequences in schema public to service_role;
