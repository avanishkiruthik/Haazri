-- Access-rule tests for schema.sql. Run with:  npm run test:db
-- (needs a local Postgres; see supabase/tests/run.sh). Any failed check stops the run.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

create schema test;
create function test.throws(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return true; end $$;
create function test.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
create function test.as_user(uid uuid, em text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'email', em, 'role', 'authenticated')::text, false)
$$;
grant usage on schema test to authenticated, anon;
grant execute on all functions in schema test to authenticated, anon;

-- fixed ids so the tests are readable
\set admin1  '''11111111-1111-1111-1111-111111111111'''
\set teach1  '''22222222-2222-2222-2222-222222222222'''
\set teach2  '''33333333-3333-3333-3333-333333333333'''
\set parent1 '''44444444-4444-4444-4444-444444444444'''
\set stranger '''55555555-5555-5555-5555-555555555555'''
\set admin2  '''66666666-6666-6666-6666-666666666666'''

-- 1. the owner creates a school, then the principal signs in -----------------
select public.create_school('Alpha School', 'asha@alpha.test', 'Asha');
select test.assert((select count(*) from schools) = 1, 'owner creates one school');
insert into auth.users (id, email, raw_user_meta_data)
values (:admin1, 'asha@alpha.test', '{"full_name":"Asha"}');
select test.assert((select role from profiles where id = :admin1) = 'admin', 'principal gets an admin profile at first sign-in');

-- signing up cannot create a school, even if the request asks for one
insert into auth.users (id, email, raw_user_meta_data)
values ('88888888-8888-8888-8888-888888888888', 'mallory@evil.test', '{"school_name":"Evil School","full_name":"Mallory"}');
select test.assert((select count(*) from schools) = 1, 'sign-up cannot create a school');
select test.assert((select count(*) from profiles where id = '88888888-8888-8888-8888-888888888888') = 0, 'sign-up asking for a school gets no profile');
select test.assert(test.throws($q$select public.create_school('Dup', 'asha@alpha.test')$q$), 'an email already in use cannot get a second school');
set role authenticated;
select test.as_user(:admin1, 'asha@alpha.test');
select test.assert(test.throws($q$select public.create_school('Mine', 'x@x.test')$q$), 'a signed-in principal cannot create schools');
reset role;
set role anon;
select test.assert(test.throws($q$select public.create_school('Mine', 'x@x.test')$q$), 'a visitor cannot create schools');
reset role;

-- 2. the principal sets up classes, staff, students -----------------------
set role authenticated;
select test.as_user(:admin1, 'asha@alpha.test');
insert into classes (school_id, name) values (my_school(), '6-A'), (my_school(), '6-B');
insert into staff (school_id, email, full_name, role) values
  (my_school(), 't1@alpha.test', 'Teacher One', 'teacher'),
  (my_school(), 't2@alpha.test', 'Teacher Two', 'teacher'),
  (my_school(), 'z@alpha.test',  'Late Joiner', 'teacher');
insert into class_teachers (school_id, class_id, email)
  select my_school(), id, 't1@alpha.test' from classes where name = '6-A';
insert into class_teachers (school_id, class_id, email)
  select my_school(), id, 't2@alpha.test' from classes where name = '6-B';
insert into students (school_id, class_id, admission_no, roll_no, name, parent_email)
  select my_school(), c.id, v.adm, v.roll, v.nm, v.pe
  from classes c
  join (values
    ('6-A','A1',1,'Aarav','p1@alpha.test'),
    ('6-A','A2',2,'Aditi','p2@alpha.test'),
    ('6-A','A3',3,'Akash',null),
    ('6-B','B1',1,'Bhavana','p3@alpha.test'),
    ('6-B','B2',2,'Deepak',null)
  ) as v(cls, adm, roll, nm, pe) on v.cls = c.name;
select test.assert((select count(*) from students) = 5, 'principal sees all 5 students');
select test.assert(test.throws($q$insert into staff (school_id, email, role) values (my_school(), 'Upper@Case.test', 'teacher')$q$), 'uppercase emails are rejected');
reset role;

-- 3. everyone else signs up ----------------------------------------------
select public.create_school('Beta School', 'bea@beta.test', 'Bea');
insert into auth.users (id, email, raw_user_meta_data) values
  (:teach1,  't1@alpha.test', '{"full_name":"Teacher One"}'),
  (:teach2,  't2@alpha.test', '{}'),
  (:parent1, 'p1@alpha.test', '{"full_name":"Parent One"}'),
  (:stranger, 'z@alpha.test', '{}'),
  (:admin2,  'bea@beta.test', '{}');
select test.assert((select role from profiles where id = :teach1) = 'teacher', 'invited teacher gets a teacher profile');
select test.assert((select role from profiles where id = :parent1) = 'parent', 'parent email on a student gets a parent profile');
select test.assert((select school_id from profiles where id = :teach1) = (select school_id from profiles where id = :admin1), 'teacher is linked to the right school');
select test.assert((select count(*) from schools) = 2, 'second school created by the owner');
select test.assert((select role from profiles where id = :admin2) = 'admin', 'second principal gets an admin profile');
-- 'z@alpha.test' was added to staff before signing up, so also linked
select test.assert((select role from profiles where id = :stranger) = 'teacher', 'teacher added before signup is linked at signup');

-- a person with no match gets no profile, then claims it after being added
insert into auth.users (id, email) values ('77777777-7777-7777-7777-777777777777', 'late@alpha.test');
select test.assert((select count(*) from profiles where id = '77777777-7777-7777-7777-777777777777') = 0, 'unknown email gets no profile');
set role authenticated;
select test.as_user(:admin1, 'asha@alpha.test');
insert into staff (school_id, email, full_name, role) values (my_school(), 'late@alpha.test', 'Late One', 'teacher');
select test.as_user('77777777-7777-7777-7777-777777777777', 'late@alpha.test');
select test.assert(claim_profile() = 'teacher', 'claim_profile links a teacher added after signup');
select test.assert(claim_profile() = 'teacher', 'claim_profile is safe to call twice');
reset role;

-- 4. teacher rules -------------------------------------------------------
set role authenticated;
select test.as_user(:teach1, 't1@alpha.test');
select test.assert((select count(*) from students) = 3, 'teacher sees only their own class students');
select test.assert((select count(*) from class_teachers) = 1, 'teacher sees only their own class assignment');
select test.assert((select count(*) from staff) = 0, 'teacher cannot read the staff list');

-- upsert exactly like the app does (insert ... on conflict do update)
insert into attendance (school_id, class_id, student_id, date, status)
  select s.school_id, s.class_id, s.id, public.ist_today(), 'P' from students s
  on conflict (student_id, date) do update set status = excluded.status;
select test.assert((select count(*) from attendance) = 3, 'teacher can mark their whole class');
insert into attendance (school_id, class_id, student_id, date, status)
  select s.school_id, s.class_id, s.id, public.ist_today(), case when s.admission_no = 'A2' then 'A' else 'P' end from students s
  on conflict (student_id, date) do update set status = excluded.status;
select test.assert((select status from attendance a join students s on s.id = a.student_id where s.admission_no = 'A2') = 'A', 're-submitting updates the mark (edit works)');
insert into submissions (school_id, class_id, date)
  select school_id, id, public.ist_today() from classes where id in (select class_id from students limit 1)
  on conflict (class_id, date) do update set submitted_at = now();
select test.assert((select count(*) from submissions) = 1, 'teacher can submit their class');

select test.assert(test.throws($q$insert into attendance (school_id, class_id, student_id, date, status)
  select s.school_id, s.class_id, s.id, public.ist_today(), 'P' from students s where false union all
  select (select school_id from profiles where id = auth.uid()), (select id from classes where name = '6-B'),
         (select id from students where admission_no = 'B1'), public.ist_today(), 'P'$q$), 'teacher cannot mark another teacher''s class');
select test.assert(test.throws($q$insert into attendance (school_id, class_id, student_id, date, status)
  select s.school_id, s.class_id, s.id, public.ist_today() - 7, 'P' from students s limit 1$q$), 'teacher cannot backdate beyond 6 days');
select test.assert(not test.throws($q$insert into attendance (school_id, class_id, student_id, date, status)
  select s.school_id, s.class_id, s.id, public.ist_today() - 6, 'L' from students s where admission_no = 'A1'$q$), 'teacher can mark 6 days back');
select test.assert(test.throws($q$insert into attendance (school_id, class_id, student_id, date, status)
  select s.school_id, s.class_id, s.id, public.ist_today() + 1, 'P' from students s limit 1$q$), 'teacher cannot mark a future date');
select test.assert(test.throws($q$insert into attendance (school_id, class_id, student_id, date, status)
  select (select school_id from profiles where id = auth.uid()), (select id from classes where name = '6-A'),
         (select id from students where admission_no = 'A1'), public.ist_today() - 3, 'X'$q$), 'bad status value is rejected');
select test.assert(test.throws($q$insert into submissions (school_id, class_id, date)
  select school_id, id, public.ist_today() from classes where name = '6-B'$q$), 'teacher cannot submit another class');
select test.assert(test.throws($q$insert into students (school_id, class_id, admission_no, name)
  select school_id, id, 'HACK', 'Hacker' from classes limit 1$q$), 'teacher cannot add students');
reset role;

-- 5. parent rules --------------------------------------------------------
set role authenticated;
select test.as_user(:parent1, 'p1@alpha.test');
select test.assert((select count(*) from students) = 1, 'parent sees only their own child');
select test.assert((select name from students) = 'Aarav', 'the child is the right one');
select test.assert((select count(*) from attendance) = 2, 'parent sees only their child''s attendance rows');
select test.assert(test.throws($q$insert into attendance (school_id, class_id, student_id, date, status)
  select school_id, class_id, id, public.ist_today() - 1, 'P' from students limit 1$q$), 'parent cannot write attendance');
with u as (update profiles set role = 'admin' where id = auth.uid() returning 1)
select test.assert((select count(*) from u) = 0, 'a user cannot promote themselves to admin');
with u as (update attendance set status = 'P' returning 1)
select test.assert((select count(*) from u) = 0, 'parent cannot edit attendance');
select test.assert(test.throws($q$select link_profile(auth.uid(), 'x@y.z', 'x')$q$), 'internal link_profile is not callable from the app');
select test.assert(test.throws($q$insert into class_teachers (school_id, class_id, email) select school_id, id, 'p1@alpha.test' from classes limit 1$q$), 'parent cannot give themselves a class');
reset role;

-- 6. principal reports ---------------------------------------------------
set role authenticated;
select test.as_user(:admin1, 'asha@alpha.test');
select test.assert((select count(*) from day_summary(public.ist_today())) = 2, 'day_summary returns one row per class');
select test.assert((select present from day_summary(public.ist_today()) where class_name = '6-A') = 2, 'day_summary counts present');
select test.assert((select absent from day_summary(public.ist_today()) where class_name = '6-A') = 1, 'day_summary counts absent');
select test.assert((select submitted from day_summary(public.ist_today()) where class_name = '6-A') is true, 'submitted class is flagged');
select test.assert((select submitted from day_summary(public.ist_today()) where class_name = '6-B') is false, 'pending class is flagged');
select test.assert((select strength from day_summary(public.ist_today()) where class_name = '6-B') = 2, 'strength counts students');

-- principal can write any date; add history for Aditi: 6 days, 4 absent
insert into attendance (school_id, class_id, student_id, date, status)
  select s.school_id, s.class_id, s.id, public.ist_today() - g, case when g in (2,3,4,5) then 'A' else 'P' end
  from students s, generate_series(2, 7) g where s.admission_no = 'A2'
  on conflict (student_id, date) do update set status = excluded.status;
select test.assert((select count(*) from low_attendance(public.ist_today() - 28, public.ist_today())) = 1, 'low_attendance finds the one struggling student');
select test.assert((select name from low_attendance(public.ist_today() - 28, public.ist_today())) = 'Aditi', 'low_attendance names the right student');
select test.assert((select count(*) from student_summary(public.ist_today() - 28, public.ist_today(), (select id from classes where name = '6-B'))) = 2, 'student_summary can filter by class');
select test.assert((select count(*) from student_summary(public.ist_today() - 28, public.ist_today())) = 5, 'student_summary lists every active student');
update students set active = false where admission_no = 'A3';
select test.assert((select count(*) from student_summary(public.ist_today() - 28, public.ist_today())) = 4, 'removed students drop out of reports');
reset role;

-- 7. schools cannot see each other --------------------------------------
set role authenticated;
select test.as_user(:admin2, 'bea@beta.test');
select test.assert((select count(*) from schools) = 1, 'second principal sees only their school');
select test.assert((select count(*) from students) = 0, 'second school sees none of the first school''s students');
select test.assert((select count(*) from attendance) = 0, 'second school sees none of the first school''s attendance');
select test.assert((select count(*) from classes) = 0, 'second school sees none of the first school''s classes');
select test.assert((select count(*) from profiles) = 1, 'second school sees only its own profiles');
select test.assert(test.throws($q$insert into classes (school_id, name) select id, 'Sneaky' from schools where name = 'Alpha School'$q$) or (select count(*) from schools where name = 'Alpha School') = 0, 'second principal cannot write into the first school');
reset role;

-- 8. not signed in --------------------------------------------------------
set role anon;
select test.assert(test.throws('select * from students'), 'anonymous visitors cannot read students');
select test.assert(test.throws('select * from attendance'), 'anonymous visitors cannot read attendance');
select test.assert(test.throws('select claim_profile()'), 'anonymous visitors cannot call claim_profile');
reset role;

\echo
\echo ALL ACCESS-RULE CHECKS PASSED
