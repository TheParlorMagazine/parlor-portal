begin;

create or replace function public.event_registration(p_event uuid,p_actor uuid,p_action text,p_target uuid default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare e events;target uuid:=coalesce(p_target,p_actor);previous text;new_status text;seats integer;candidate record;pos integer;
begin
 -- Serialize registrations and promotions on the event row.
 select * into e from events where id=p_event for update;
 if not found then raise exception 'Event not found' using errcode='42501';end if;
 if p_action not in ('join','cancel','promote','remove','reconcile') then raise exception 'Invalid action';end if;
 if (target<>p_actor or p_action in ('promote','remove','reconcile')) and not event_staff(p_event,p_actor)
 then raise exception 'Hosts only' using errcode='42501';end if;
 if p_action in ('join','promote') and coalesce(e.ends_at,e.starts_at,'infinity'::timestamptz)<=now() then raise exception 'Event has ended' using errcode='22023';end if;
 if p_action in ('join','promote') and not event_visible(p_event,target)
 then raise exception 'Event not available' using errcode='42501';end if;
 if event_staff(p_event,target) and p_action<>'reconcile' then return jsonb_build_object('status','host');end if;
 select status into previous from event_rsvps where event_id=p_event and member_id=target;
 if p_action='join' and previous in ('going','waitlist') then return jsonb_build_object('status',previous);end if;
 if p_action in ('cancel','remove') then
 update event_rsvps set status='cancelled',queued_at=null where event_id=p_event and member_id=target;
 if previous = 'going' then insert into event_registration_messages(event_id,member_id,kind) values(p_event,target,'cancelled');end if;
 elsif p_action='join' then
 insert into event_rsvps(event_id,member_id,status,queued_at) values(p_event,target,'waitlist',clock_timestamp())
 on conflict(event_id,member_id) do update set status='waitlist',queued_at=clock_timestamp(),reminded_at=null;
 end if;
 seats:=case when e.capacity is null then 2147483647 else greatest(0,e.capacity-(select count(*) from event_attendance where event_id=p_event and status='going')) end;
 if p_action='promote' then
 if previous is distinct from 'waitlist' then raise exception 'Member is not waitlisted';end if;
 if seats<1 then raise exception 'Event is full';end if;
 update event_rsvps set status='going',queued_at=null,reminded_at=null where event_id=p_event and member_id=target;
 insert into event_registration_messages(event_id,member_id,kind) values(p_event,target,'promoted');seats:=seats-1;
 end if;
 if e.status='published' and coalesce(e.ends_at,e.starts_at,'infinity'::timestamptz)>now() then
 for candidate in select a.member_id from event_attendance a where a.event_id=p_event and a.status='waitlist'
 and event_visible(p_event,a.member_id) order by a.queue_position limit seats loop
 update event_rsvps set status='going',queued_at=null,reminded_at=null where event_id=p_event and member_id=candidate.member_id;
 insert into event_registration_messages(event_id,member_id,kind) values(p_event,candidate.member_id,
 case when p_action='join' and candidate.member_id=target then 'going' else 'promoted' end);
 end loop;end if;
 select status into new_status from event_rsvps where event_id=p_event and member_id=target;
 if p_action='join' and new_status='waitlist' then
 select queue_position into pos from event_attendance where event_id=p_event and member_id=target;
 insert into event_registration_messages(event_id,member_id,kind,queue_position) values(p_event,target,'waitlist',pos);end if;
 -- Attendance never grants or revokes forum membership.
 return jsonb_build_object('status',coalesce(new_status,'cancelled'));
end $$;

create or replace function public.queue_event_audience_reminders()
returns void language plpgsql security definer set search_path=public as $$
declare event_row record;
begin
 perform pg_advisory_xact_lock(20261022);
 for event_row in select id,created_by from events where status='published' and created_by is not null and coalesce(ends_at,starts_at,'infinity'::timestamptz)>now() loop
 perform event_registration(event_row.id,event_row.created_by,'reconcile');end loop;
 insert into event_registration_messages(event_id,member_id,kind)
 select e.id,m.id,'staff_reminder'
 from events e cross join members m where e.status='published' and e.starts_at between now() and now()+interval '24 hours'
 and event_staff(e.id,m.id)
 and not exists(select 1 from event_registration_messages n where n.event_id=e.id and n.member_id=m.id and n.kind='staff_reminder');
end $$;

commit;
