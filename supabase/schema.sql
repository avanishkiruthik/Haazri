-- =====================================================================
-- ullen database schema for Supabase
-- Run this whole file once: Supabase dashboard -> SQL Editor -> New query
-- -> paste -> Run. It is safe to read top to bottom.
--
-- How access works
--   * Every row belongs to one school. Row-level security (RLS) makes the
--     database itself refuse to show a user another school's rows.
--   * Three roles: admin (principal), teacher, parent.
--   * Teachers are added by email and assigned to classes (table staff,
--     class_teachers). Parents are matched by the parent_email on a
--     student's record. When someone signs up, the trigger at the bottom
--     links their account to the right school and role.
-- =====================================================================

-- ---------- tables ----------

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  role text not null check (role in ('admin', 'teacher', 'parent')),
  full_name text not null default '',
  email text not null,
  created_at timestamptz not null default now()
);

-- People the principal has added by email (teachers and extra admins).
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  email text not null check (email = lower(email)),
  full_name text not null default '',
  role text not null check (role in ('admin', 'teacher')),
  created_at timestamptz not null default now(),
  unique (school_id, email)
);
create index staff_email_idx on public.staff (email);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

-- Which teacher (by email) looks after which class.
create table public.class_teachers (
  school_id uuid not null references public.schools (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  email text not null check (email = lower(email)),
  primary key (class_id, email)
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete restrict,
  admission_no text not null,
  roll_no int,
  name text not null,
  parent_email text check (parent_email is null or parent_email = lower(parent_email)),
  parent_phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (school_id, admission_no)
);
create index students_class_idx on public.students (class_id);
create index students_parent_email_idx on public.students (parent_email);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  date date not null,
  status text not null check (status in ('P', 'A', 'L')),   -- Present, Absent, Late
  marked_by uuid default auth.uid(),
  marked_at timestamptz not null default now(),
  unique (student_id, date)
);
create index attendance_school_date_idx on public.attendance (school_id, date);
create index attendance_class_date_idx on public.attendance (class_id, date);

-- One row when a teacher presses "Submit" for a class on a date.
create table public.submissions (
  school_id uuid not null references public.schools (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  date date not null,
  submitted_by uuid default auth.uid(),
  submitted_at timestamptz not null default now(),
  primary key (class_id, date)
);

-- Keep "who marked it and when" accurate when a mark is edited.
create function public.touch_attendance() returns trigger
language plpgsql as $$
begin
  new.marked_at := now();
  new.marked_by := auth.uid();
  return new;
end $$;
create trigger attendance_touch before update on public.attendance
  for each row execute function public.touch_attendance();

-- ---------- helper functions used by the access rules ----------

create function public.my_email() returns text
language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

create function public.my_school() returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from public.profiles where id = auth.uid()
$$;

create function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create function public.is_my_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.class_teachers ct
    where ct.class_id = p_class and ct.email = public.my_email()
  )
$$;

-- "Today" in Indian time, so a teacher can only mark today and the past 6 days.
create function public.ist_today() returns date
language sql stable as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;

-- ---------- row-level security ----------

alter table public.schools        enable row level security;
alter table public.profiles       enable row level security;
alter table public.staff          enable row level security;
alter table public.classes        enable row level security;
alter table public.class_teachers enable row level security;
alter table public.students       enable row level security;
alter table public.attendance     enable row level security;
alter table public.submissions    enable row level security;

-- schools
create policy schools_select on public.schools for select to authenticated
  using (id = public.my_school());
create policy schools_update on public.schools for update to authenticated
  using (id = public.my_school() and public.my_role() = 'admin')
  with check (id = public.my_school());

-- profiles: you see yourself; an admin sees everyone in the school.
-- Nobody can change a role from the app (no insert/update policy).
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or (school_id = public.my_school() and public.my_role() = 'admin'));

-- staff: admin only
create policy staff_admin on public.staff for all to authenticated
  using (school_id = public.my_school() and public.my_role() = 'admin')
  with check (school_id = public.my_school() and public.my_role() = 'admin');

-- classes: everyone in the school can read, admin can change
create policy classes_select on public.classes for select to authenticated
  using (school_id = public.my_school());
create policy classes_insert on public.classes for insert to authenticated
  with check (school_id = public.my_school() and public.my_role() = 'admin');
create policy classes_update on public.classes for update to authenticated
  using (school_id = public.my_school() and public.my_role() = 'admin')
  with check (school_id = public.my_school());
create policy classes_delete on public.classes for delete to authenticated
  using (school_id = public.my_school() and public.my_role() = 'admin');

-- class_teachers: admin sees all, a teacher sees their own rows
create policy class_teachers_select on public.class_teachers for select to authenticated
  using (school_id = public.my_school()
         and (public.my_role() = 'admin' or email = public.my_email()));
create policy class_teachers_insert on public.class_teachers for insert to authenticated
  with check (school_id = public.my_school() and public.my_role() = 'admin');
create policy class_teachers_delete on public.class_teachers for delete to authenticated
  using (school_id = public.my_school() and public.my_role() = 'admin');

-- students: admin sees all, teacher sees own classes, parent sees own children
create policy students_select on public.students for select to authenticated
  using (
    school_id = public.my_school() and (
      public.my_role() = 'admin'
      or (public.my_role() = 'teacher' and public.is_my_class(class_id))
      or (public.my_role() = 'parent' and parent_email = public.my_email())
    )
  );
create policy students_insert on public.students for insert to authenticated
  with check (school_id = public.my_school() and public.my_role() = 'admin');
create policy students_update on public.students for update to authenticated
  using (school_id = public.my_school() and public.my_role() = 'admin')
  with check (school_id = public.my_school() and public.my_role() = 'admin');
create policy students_delete on public.students for delete to authenticated
  using (school_id = public.my_school() and public.my_role() = 'admin');

-- attendance: you can read a row only if you can read that student.
-- Teachers can write only their own classes, only today and the past 6 days.
create policy attendance_select on public.attendance for select to authenticated
  using (
    school_id = public.my_school()
    and exists (select 1 from public.students s where s.id = attendance.student_id)
  );
create policy attendance_insert on public.attendance for insert to authenticated
  with check (
    school_id = public.my_school()
    and (public.my_role() = 'admin'
         or (public.my_role() = 'teacher'
             and public.is_my_class(class_id)
             and date between public.ist_today() - 6 and public.ist_today()))
    and exists (select 1 from public.students s
                where s.id = attendance.student_id
                  and s.class_id = attendance.class_id
                  and s.school_id = attendance.school_id)
  );
create policy attendance_update on public.attendance for update to authenticated
  using (
    school_id = public.my_school()
    and (public.my_role() = 'admin'
         or (public.my_role() = 'teacher'
             and public.is_my_class(class_id)
             and date between public.ist_today() - 6 and public.ist_today()))
  )
  with check (
    school_id = public.my_school()
    and (public.my_role() = 'admin'
         or (public.my_role() = 'teacher'
             and public.is_my_class(class_id)
             and date between public.ist_today() - 6 and public.ist_today()))
    and exists (select 1 from public.students s
                where s.id = attendance.student_id
                  and s.class_id = attendance.class_id
                  and s.school_id = attendance.school_id)
  );
create policy attendance_delete on public.attendance for delete to authenticated
  using (school_id = public.my_school() and public.my_role() = 'admin');

-- submissions
create policy submissions_select on public.submissions for select to authenticated
  using (school_id = public.my_school()
         and (public.my_role() = 'admin' or public.is_my_class(class_id)));
create policy submissions_insert on public.submissions for insert to authenticated
  with check (
    school_id = public.my_school()
    and (public.my_role() = 'admin'
         or (public.my_role() = 'teacher'
             and public.is_my_class(class_id)
             and date between public.ist_today() - 6 and public.ist_today()))
  );
create policy submissions_update on public.submissions for update to authenticated
  using (
    school_id = public.my_school()
    and (public.my_role() = 'admin'
         or (public.my_role() = 'teacher'
             and public.is_my_class(class_id)
             and date between public.ist_today() - 6 and public.ist_today()))
  )
  with check (school_id = public.my_school());

-- ---------- table privileges (RLS above decides which rows) ----------

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------- reports (run as the signed-in user, so RLS still applies) ----------

-- One row per class for a day: counts and whether the teacher has submitted.
create function public.day_summary(p_date date)
returns table (class_id uuid, class_name text, strength int,
               present int, late int, absent int, submitted boolean)
language sql stable as $$
  select c.id,
         c.name,
         count(s.id)::int,
         count(a.id) filter (where a.status = 'P')::int,
         count(a.id) filter (where a.status = 'L')::int,
         count(a.id) filter (where a.status = 'A')::int,
         exists (select 1 from public.submissions x
                 where x.class_id = c.id and x.date = p_date)
  from public.classes c
  left join public.students s on s.class_id = c.id and s.active
  left join public.attendance a on a.student_id = s.id and a.date = p_date
  group by c.id, c.name
  order by c.name
$$;

-- One row per student over a date range (optionally one class).
create function public.student_summary(p_from date, p_to date, p_class uuid default null)
returns table (student_id uuid, class_id uuid, class_name text, roll_no int,
               name text, admission_no text,
               present int, late int, absent int, marked int)
language sql stable as $$
  select s.id,
         s.class_id,
         c.name,
         s.roll_no,
         s.name,
         s.admission_no,
         count(a.id) filter (where a.status = 'P')::int,
         count(a.id) filter (where a.status = 'L')::int,
         count(a.id) filter (where a.status = 'A')::int,
         count(a.id)::int
  from public.students s
  join public.classes c on c.id = s.class_id
  left join public.attendance a
         on a.student_id = s.id and a.date between p_from and p_to
  where s.active and (p_class is null or s.class_id = p_class)
  group by s.id, c.name
  order by c.name, s.roll_no nulls last, s.name
$$;

-- Students whose attendance is below a threshold (needs at least 5 marked days).
create function public.low_attendance(p_from date, p_to date,
                                      p_threshold int default 85,
                                      p_limit int default 20)
returns table (student_id uuid, class_name text, roll_no int, name text,
               present int, late int, absent int, marked int, pct int)
language sql stable as $$
  select t.student_id, t.class_name, t.roll_no, t.name,
         t.present, t.late, t.absent, t.marked, t.pct
  from (
    select ss.student_id, ss.class_name, ss.roll_no, ss.name,
           ss.present, ss.late, ss.absent, ss.marked,
           round(100.0 * (ss.present + ss.late) / ss.marked)::int as pct
    from public.student_summary(p_from, p_to) ss
    where ss.marked >= 5
  ) t
  where t.pct < p_threshold
  order by t.pct, t.name
  limit p_limit
$$;

-- ---------- linking a new account to a school ----------

-- Works out which school and role an email belongs to. Internal only.
create function public.link_profile(p_user uuid, p_email text, p_name text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_role text;
  v_staff public.staff%rowtype;
  v_school uuid;
begin
  select role into v_role from public.profiles where id = p_user;
  if v_role is not null then
    return v_role;
  end if;

  select * into v_staff from public.staff
   where email = p_email order by created_at limit 1;
  if found then
    insert into public.profiles (id, school_id, role, full_name, email)
    values (p_user, v_staff.school_id, v_staff.role,
            coalesce(nullif(v_staff.full_name, ''), p_name), p_email);
    return v_staff.role;
  end if;

  select school_id into v_school from public.students
   where parent_email = p_email and active order by created_at limit 1;
  if v_school is not null then
    insert into public.profiles (id, school_id, role, full_name, email)
    values (p_user, v_school, 'parent', p_name, p_email);
    return 'parent';
  end if;

  return 'none';
end $$;

-- Runs when someone signs up. Schools cannot be created by signing up: the
-- person must already be on a school's staff list (teacher or principal) or be
-- the parent email on a student record. Anything else gets no profile and
-- therefore sees no data.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  v_name := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''),
                     split_part(coalesce(new.email, ''), '@', 1));
  perform public.link_profile(new.id, lower(new.email), v_name);
  return new;
end $$;

-- Only the owner of the project creates schools, from the Supabase SQL Editor:
--   select public.create_school('School name', 'principal@school.in', 'Principal name');
-- Then add that email under Authentication -> Users -> Add user. When the
-- principal signs in, the account is linked to the school as its admin.
create function public.create_school(p_school text, p_admin_email text, p_admin_name text default '')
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

  -- if the login already exists, link it straight away
  select * into v_user from auth.users where lower(email) = v_email limit 1;
  if found then
    perform public.link_profile(v_user.id, v_email,
      coalesce(nullif(trim(p_admin_name), ''), split_part(v_email, '@', 1)));
  end if;
  return v_school;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- The app calls this when a signed-in user has no profile yet, for example a
-- teacher who signed up before the principal added their email.
create function public.claim_profile() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null or v_email = '' then
    return 'none';
  end if;
  return public.link_profile(
    auth.uid(), v_email,
    coalesce(nullif(auth.jwt() -> 'user_metadata' ->> 'full_name', ''), split_part(v_email, '@', 1))
  );
end $$;

-- Only the signed-in app may call claim_profile; nobody can call the internals.
revoke all on function public.link_profile(uuid, text, text) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.create_school(text, text, text) from public, anon, authenticated;
revoke all on function public.claim_profile() from public, anon;
grant execute on function public.claim_profile() to authenticated;
revoke all on function public.day_summary(date) from public, anon;
revoke all on function public.student_summary(date, date, uuid) from public, anon;
revoke all on function public.low_attendance(date, date, int, int) from public, anon;
grant execute on function public.day_summary(date) to authenticated;
grant execute on function public.student_summary(date, date, uuid) to authenticated;
grant execute on function public.low_attendance(date, date, int, int) to authenticated;
