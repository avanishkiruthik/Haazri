-- Run once in the Supabase SQL Editor on a project that already has schema.sql.
-- Effect: signing up can no longer create a school. Only you, as the project
-- owner, create schools, using create_school() below.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  v_name := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''),
                     split_part(coalesce(new.email, ''), '@', 1));
  perform public.link_profile(new.id, lower(new.email), v_name);
  return new;
end $$;

create or replace function public.create_school(p_school text, p_admin_email text, p_admin_name text default '')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_school uuid;
  v_email text := lower(trim(p_admin_email));
  v_user auth.users%rowtype;
begin
  if coalesce(trim(p_school), '') = '' or v_email = '' then
    raise exception 'School name and principal email are required';
  end if;
  if exists (select 1 from public.profiles where email = v_email)
     or exists (select 1 from public.staff where email = v_email) then
    raise exception 'The email % is already used by another school or person', v_email;
  end if;

  insert into public.schools (name) values (trim(p_school)) returning id into v_school;
  insert into public.staff (school_id, email, full_name, role)
  values (v_school, v_email, coalesce(trim(p_admin_name), ''), 'admin');

  select * into v_user from auth.users where lower(email) = v_email limit 1;
  if found then
    perform public.link_profile(v_user.id, v_email,
      coalesce(nullif(trim(p_admin_name), ''), split_part(v_email, '@', 1)));
  end if;
  return v_school;
end $$;

revoke all on function public.create_school(text, text, text) from public, anon, authenticated;
