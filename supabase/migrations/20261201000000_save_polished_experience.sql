-- AI rewrite of work experience.
-- experiences.description_polished already exists (init migration). This updates save_section() so the
-- experience section also stores the AI-polished bullets the user accepted (one bullet per line, or NULL).
-- Everything else in the function is unchanged.

-- Replaces one CV section in a single transaction (so an EDIT never leaves half-old, half-new data).
create or replace function public.save_section(p_user_id uuid, p_section text, p_data jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_section = 'details' then
    insert into profiles (user_id, first_name, surname, area, email, updated_at)
    values (p_user_id, p_data->>'firstName', p_data->>'surname', p_data->>'area', nullif(p_data->>'email', ''), now())
    on conflict (user_id) do update
      set first_name = excluded.first_name, surname = excluded.surname,
          area = excluded.area, email = excluded.email, updated_at = now();

  elsif p_section = 'education' then
    insert into education (user_id, matric_status, school, year, highest_grade, updated_at)
    values (p_user_id, p_data->>'matric', p_data->>'school', (p_data->>'year')::int, p_data->>'highestGrade', now())
    on conflict (user_id) do update
      set matric_status = excluded.matric_status, school = excluded.school, year = excluded.year,
          highest_grade = excluded.highest_grade, updated_at = now();
    delete from qualifications where user_id = p_user_id;
    insert into qualifications (user_id, position, name, year)
    select p_user_id, (x.ord - 1)::int, x.e->>'name', (x.e->>'year')::int
    from jsonb_array_elements(coalesce(p_data->'extras', '[]'::jsonb)) with ordinality as x(e, ord);

  elsif p_section = 'experience' then
    delete from experiences where user_id = p_user_id;
    insert into experiences (user_id, position, title, place, dates, description, description_polished)
    select p_user_id, (x.ord - 1)::int, x.e->>'title', x.e->>'place', x.e->>'dates', x.e->>'description',
           nullif(x.e->>'descriptionPolished', '')
    from jsonb_array_elements(coalesce(p_data, '[]'::jsonb)) with ordinality as x(e, ord);

  elsif p_section = 'skills' then
    insert into skills (user_id, items, updated_at)
    values (p_user_id, array(select jsonb_array_elements_text(coalesce(p_data, '[]'::jsonb))), now())
    on conflict (user_id) do update set items = excluded.items, updated_at = now();

  elsif p_section = 'references' then
    delete from cv_references where user_id = p_user_id;
    insert into cv_references (user_id, position, name, phone, relationship)
    select p_user_id, (x.ord - 1)::int, x.e->>'name', x.e->>'phone', x.e->>'relationship'
    from jsonb_array_elements(coalesce(p_data->'items', '[]'::jsonb)) with ordinality as x(e, ord);
    update users set references_on_request = coalesce((p_data->>'onRequest')::boolean, false) where id = p_user_id;

  else
    raise exception 'Unknown CV section: %', p_section;
  end if;

  update users set updated_at = now() where id = p_user_id;
end;
$$;

revoke execute on function public.save_section(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_section(uuid, text, jsonb) to service_role;
