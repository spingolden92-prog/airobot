-- AIRobot: funzioni, trigger e job automatico. Da eseguire dopo 00_schema.sql.

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.profiles (id, email, referred_by, trial_balance, trial_ends_at)
  values (
    new.id,
    new.email,
    (select id from public.profiles where ref_code = new.raw_user_meta_data->>'ref_code'),
    100,
    now() + interval '3 days'
  );
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function public.deny_blocked() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from public.profiles where id = auth.uid() and is_blocked) then raise exception 'Account sospeso'; end if;
  return new;
end $$;
create trigger deny_blocked before insert or update on public.robot_runs for each row execute function public.deny_blocked();
create trigger deny_blocked before insert on public.ticket_messages for each row execute function public.deny_blocked();

create function public.ticket_message_flags() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.tickets set
    user_unread = case when new.from_admin then true else user_unread end,
    admin_unread = case when new.from_admin then admin_unread else true end,
    updated_at = now()
  where id = new.ticket_id;
  return new;
end $$;
create trigger ticket_message_flags after insert on public.ticket_messages for each row execute function public.ticket_message_flags();

-- robot ------------------------------------------------------------
create function public.start_robot() returns public.robot_runs
language plpgsql security definer set search_path to 'public' as $$
declare
  v_user uuid := auth.uid();
  v_balance numeric;
  v_trial numeric;
  v_trial_ends timestamptz;
  v_dep boolean;
  v_usable numeric;
  v_run public.robot_runs;
  v_rate numeric := round((1.8 + random() * 0.7)::numeric, 2);
  v_admin boolean;
begin
  if v_user is null then raise exception 'Non autenticato'; end if;
  select balance, trial_balance, trial_ends_at, has_deposited, (role = 'admin')
    into v_balance, v_trial, v_trial_ends, v_dep, v_admin
    from public.profiles where id = v_user for update;
  if v_balance is null then raise exception 'Nessun credito disponibile'; end if;

  if v_trial_ends is not null and v_trial_ends <= now() then
    if v_trial <> 0 then update public.profiles set trial_balance = 0 where id = v_user; end if;
    v_trial := 0;
  end if;

  -- il saldo vero (bonus invito compreso) si usa solo dopo aver depositato
  v_usable := case when coalesce(v_admin, false) or v_dep then v_balance else 0 end;

  if v_usable <= 0 and v_trial <= 0 then
    if v_trial_ends is not null and v_trial_ends <= now() then
      raise exception 'Periodo di prova terminato: deposita per usare il robot';
    elsif v_balance > 0 then
      raise exception 'Per usare il robot devi prima depositare';
    end if;
    raise exception 'Nessun credito disponibile';
  end if;

  if coalesce(v_admin, false) is not true
     and exists (select 1 from public.robot_runs
                 where user_id = v_user and run_date = ((now() at time zone 'utc')::date)) then
    raise exception 'Hai già usato il robot oggi';
  end if;

  if v_usable > 0 then
    update public.profiles set balance = 0 where id = v_user;
    insert into public.robot_runs (user_id, stake, ends_at, rate)
    values (v_user, v_balance, now() + interval '5 minutes', v_rate)
    returning * into v_run;
    insert into public.balance_transactions (user_id, amount, type, reference_id, note)
    values (v_user, -v_balance, 'robot_start', v_run.id, 'Robot avviato (crediti virtuali)');
  else
    update public.profiles set trial_balance = 0 where id = v_user;
    insert into public.robot_runs (user_id, stake, ends_at, rate, is_trial)
    values (v_user, v_trial, now() + interval '5 minutes', v_rate, true)
    returning * into v_run;
  end if;
  return v_run;
end;
$$;

create function public.complete_robot(p_run_id uuid) returns public.robot_runs
language plpgsql security definer set search_path to 'public' as $$
declare
  v_user uuid := auth.uid();
  v_run public.robot_runs;
  v_reward numeric;
  v_trial_ends timestamptz;
begin
  if v_user is null then raise exception 'Non autenticato'; end if;
  select * into v_run from public.robot_runs where id = p_run_id and user_id = v_user for update;
  if v_run.id is null then raise exception 'Corsa non trovata'; end if;
  if v_run.status <> 'running' then raise exception 'Corsa già conclusa'; end if;
  if now() < v_run.ends_at then raise exception 'Il robot non ha ancora finito'; end if;

  v_reward := round(v_run.stake * coalesce(v_run.rate, 2) / 100, 2);

  if v_run.is_trial then
    select trial_ends_at into v_trial_ends from public.profiles where id = v_user for update;
    if v_trial_ends is null or v_trial_ends <= now() then
      update public.robot_runs set status = 'completed', reward = 0, completed_at = now()
      where id = v_run.id returning * into v_run;
    else
      update public.robot_runs set status = 'completed', reward = v_reward, completed_at = now()
      where id = v_run.id returning * into v_run;
      update public.profiles set trial_balance = trial_balance + v_run.stake + v_reward where id = v_user;
    end if;
    return v_run;
  end if;

  update public.robot_runs set status = 'completed', reward = v_reward, completed_at = now()
  where id = v_run.id returning * into v_run;
  update public.profiles set balance = balance + v_run.stake + v_reward where id = v_user;
  insert into public.balance_transactions (user_id, amount, type, reference_id, note)
  values (v_user, v_run.stake + v_reward, 'robot_payout', v_run.id,
          'Robot concluso: saldo + ' || coalesce(v_run.rate, 2) || '% (crediti virtuali)');
  return v_run;
end;
$$;

-- chiusura automatica delle corse scadute (anche se l'utente ha chiuso l'app)
create function public.settle_run(p_run_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  v_run public.robot_runs;
  v_reward numeric;
  v_trial_ends timestamptz;
begin
  select * into v_run from public.robot_runs where id = p_run_id for update;
  if v_run.id is null or v_run.status <> 'running' or now() < v_run.ends_at then return; end if;

  v_reward := round(v_run.stake * coalesce(v_run.rate, 2) / 100, 2);

  if v_run.is_trial then
    select trial_ends_at into v_trial_ends from public.profiles where id = v_run.user_id for update;
    if v_trial_ends is null or v_trial_ends <= now() then
      -- la prova è scaduta durante la corsa: niente viene accreditato
      update public.robot_runs set status = 'completed', reward = 0, completed_at = now() where id = v_run.id;
    else
      update public.robot_runs set status = 'completed', reward = v_reward, completed_at = now() where id = v_run.id;
      update public.profiles set trial_balance = trial_balance + v_run.stake + v_reward where id = v_run.user_id;
    end if;
    return;
  end if;

  update public.robot_runs set status = 'completed', reward = v_reward, completed_at = now() where id = v_run.id;
  update public.profiles set balance = balance + v_run.stake + v_reward where id = v_run.user_id;
  insert into public.balance_transactions (user_id, amount, type, reference_id, note)
  values (v_run.user_id, v_run.stake + v_reward, 'robot_payout', v_run.id,
          'Robot concluso: saldo + ' || coalesce(v_run.rate, 2) || '% (crediti virtuali)');
end;
$$;

create function public.settle_expired_runs() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0;
begin
  for r in select id from public.robot_runs where status = 'running' and ends_at <= now() order by ends_at loop
    perform public.settle_run(r.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

create function public.refresh_trial() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  update public.profiles set trial_balance = 0
  where id = auth.uid() and trial_balance <> 0
    and trial_ends_at is not null and trial_ends_at <= now();
end;
$$;

-- depositi e prelievi ---------------------------------------------
create function public.request_deposit(p_amount numeric, p_reference text, p_method text default null) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_me uuid := auth.uid(); v_id uuid; v_hash text := trim(p_reference);
begin
  if v_me is null then raise exception 'Non autenticato'; end if;
  if exists (select 1 from public.profiles where id = v_me and is_blocked) then raise exception 'Account sospeso'; end if;
  if p_amount is null or not (p_amount > 0 and p_amount <= 1000000000) then raise exception 'Importo non valido'; end if;
  if v_hash is null or char_length(v_hash) < 8 then raise exception 'Inserisci l''hash della transazione'; end if;
  if exists (select 1 from public.deposits where lower(reference) = lower(v_hash) and status in ('pending','approved')) then
    raise exception 'Questo hash è già stato segnalato';
  end if;
  if (select count(*) from public.deposits where user_id = v_me and status = 'pending') >= 5 then
    raise exception 'Hai già troppe richieste di deposito in attesa';
  end if;
  insert into public.deposits (user_id, amount, reference, method_label)
  values (v_me, round(p_amount, 2), v_hash, nullif(trim(p_method), ''))
  returning id into v_id;
  return v_id;
end $$;

create function public.cancel_deposit(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.deposits set status = 'cancelled', reviewed_at = now()
  where id = p_id and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Richiesta non trovata o già gestita'; end if;
end $$;

create function public.request_withdrawal(p_amount numeric, p_destination text, p_network text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_me uuid := auth.uid(); v_balance numeric; v_dep boolean; v_admin boolean; v_id uuid; v_amount numeric := round(p_amount, 2);
begin
  if v_me is null then raise exception 'Non autenticato'; end if;
  if p_amount is null or not (v_amount > 0 and v_amount <= 1000000000) then raise exception 'Importo non valido'; end if;
  if p_network is null or char_length(trim(p_network)) < 1 then raise exception 'Indica la rete'; end if;
  if p_destination is null or char_length(trim(p_destination)) < 1 then raise exception 'Indica l''indirizzo del wallet'; end if;
  select balance, has_deposited, (role = 'admin') into v_balance, v_dep, v_admin
    from public.profiles where id = v_me and not is_blocked for update;
  if not found then raise exception 'Account sospeso'; end if;
  if coalesce(v_admin, false) is not true and v_dep is not true then
    raise exception 'Per prelevare devi prima depositare';
  end if;
  if v_balance < v_amount then raise exception 'Saldo insufficiente'; end if;
  update public.profiles set balance = balance - v_amount where id = v_me;
  insert into public.withdrawals (user_id, amount, destination, network)
  values (v_me, v_amount, trim(p_destination), trim(p_network)) returning id into v_id;
  insert into public.balance_transactions (user_id, amount, type, reference_id, note)
  values (v_me, -v_amount, 'withdrawal', v_id, 'Richiesta di prelievo');
  return v_id;
end $$;

create function public.cancel_withdrawal(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v public.withdrawals;
begin
  select * into v from public.withdrawals where id = p_id and user_id = auth.uid() for update;
  if v.id is null or v.status <> 'pending' then raise exception 'Richiesta non trovata o già gestita'; end if;
  update public.withdrawals set status = 'cancelled', reviewed_at = now() where id = v.id;
  update public.profiles set balance = balance + v.amount where id = v.user_id;
  insert into public.balance_transactions (user_id, amount, type, reference_id, note)
  values (v.user_id, v.amount, 'withdrawal_refund', v.id, 'Prelievo annullato');
end $$;

create function public.my_referrals() returns table(masked_email text, joined_at timestamptz, deposited boolean)
language sql stable security definer set search_path to 'public' as $$
  select
    regexp_replace(p.email, '^(.{2}).*(@.*)$', '\1***\2'),
    p.created_at,
    exists (select 1 from public.balance_transactions b where b.type = 'referral_bonus' and b.reference_id = p.id)
  from public.profiles p
  where p.referred_by = auth.uid()
  order by p.created_at desc;
$$;

-- ticket e chat --------------------------------------------------------
create function public.create_ticket(p_subject text, p_body text, p_user_id uuid default null) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_me uuid := auth.uid(); v_owner uuid; v_id uuid;
begin
  if v_me is null then raise exception 'Non autenticato'; end if;
  v_owner := coalesce(p_user_id, v_me);
  if v_owner <> v_me and not public.is_admin() then raise exception 'Non autorizzato'; end if;
  insert into public.tickets (user_id, subject) values (v_owner, trim(p_subject)) returning id into v_id;
  insert into public.ticket_messages (ticket_id, from_admin, body) values (v_id, v_owner <> v_me, trim(p_body));
  return v_id;
end $$;

create function public.reply_ticket(p_ticket_id uuid, p_body text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_me uuid := auth.uid(); v_t public.tickets;
begin
  if v_me is null then raise exception 'Non autenticato'; end if;
  select * into v_t from public.tickets where id = p_ticket_id for update;
  if v_t.id is null or (v_t.user_id <> v_me and not public.is_admin()) then raise exception 'Ticket non trovato'; end if;
  if v_t.status = 'closed' then raise exception 'Ticket chiuso'; end if;
  insert into public.ticket_messages (ticket_id, from_admin, body) values (v_t.id, v_t.user_id <> v_me, trim(p_body));
  update public.tickets set updated_at = now() where id = v_t.id;
end $$;

create function public.read_ticket(p_ticket_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.tickets set
    user_unread = case when user_id = auth.uid() then false else user_unread end,
    admin_unread = case when public.is_admin() then false else admin_unread end
  where id = p_ticket_id and (user_id = auth.uid() or public.is_admin());
end $$;

create function public.close_ticket(p_ticket_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.tickets set status = 'closed', updated_at = now()
  where id = p_ticket_id and (user_id = auth.uid() or public.is_admin());
  if not found then raise exception 'Ticket non trovato'; end if;
end $$;

create function public.send_to_users(p_subject text, p_body text, p_user_ids uuid[] default null) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0;
begin
  if public.is_admin() is not true then raise exception 'Non autorizzato'; end if;
  for r in select id from public.profiles where id <> auth.uid() and (p_user_ids is null or id = any(p_user_ids)) loop
    perform public.create_ticket(p_subject, p_body, r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- visite e ultimo accesso -----------------------------------------------
create function public.log_visit(p_visitor uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from public.visits where visitor_id = p_visitor and user_id is not distinct from auth.uid() and created_at > now() - interval '30 minutes') then
    insert into public.visits (visitor_id, user_id) values (p_visitor, auth.uid());
  end if;
end $$;

create function public.touch_last_seen() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then return; end if;
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '30 seconds');
end;
$$;

-- admin --------------------------------------------------------------
create function public.admin_review_deposit(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v public.deposits; v_ref uuid;
begin
  if public.is_admin() is not true then raise exception 'Non autorizzato'; end if;
  select * into v from public.deposits where id = p_id for update;
  if v.id is null then raise exception 'Deposito non trovato'; end if;
  if v.status <> 'pending' then raise exception 'Deposito già gestito'; end if;
  update public.deposits
    set status = case when p_approve then 'approved' else 'rejected' end,
        admin_note = nullif(trim(p_note), ''), reviewed_at = now()
    where id = v.id;
  if p_approve then
    update public.profiles
      set balance = balance + v.amount,
          has_deposited = true,
          trial_balance = 0,
          trial_ends_at = case when trial_ends_at is not null and trial_ends_at > now() then now() else trial_ends_at end
      where id = v.user_id;
    insert into public.balance_transactions (user_id, amount, type, reference_id, note)
    values (v.user_id, v.amount, 'deposit', v.id, 'Deposito approvato');

    select referred_by into v_ref from public.profiles where id = v.user_id;
    if v_ref is not null and v_ref <> v.user_id
       and not exists (select 1 from public.balance_transactions where type = 'referral_bonus' and reference_id = v.user_id) then
      update public.profiles set balance = balance + 0.50 where id = v_ref;
      insert into public.balance_transactions (user_id, amount, type, reference_id, note)
      values (v_ref, 0.50, 'referral_bonus', v.user_id, 'Bonus invito: il tuo amico ha effettuato il primo deposito');
    end if;
  end if;
end $$;

create function public.admin_review_withdrawal(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v public.withdrawals;
begin
  if public.is_admin() is not true then raise exception 'Non autorizzato'; end if;
  select * into v from public.withdrawals where id = p_id for update;
  if v.id is null then raise exception 'Prelievo non trovato'; end if;
  if v.status <> 'pending' then raise exception 'Prelievo già gestito'; end if;
  update public.withdrawals
    set status = case when p_approve then 'approved' else 'rejected' end,
        admin_note = nullif(trim(p_note), ''), reviewed_at = now()
    where id = v.id;
  if not p_approve then
    update public.profiles set balance = balance + v.amount where id = v.user_id;
    insert into public.balance_transactions (user_id, amount, type, reference_id, note)
    values (v.user_id, v.amount, 'withdrawal_refund', v.id, 'Prelievo rifiutato: importo rimborsato');
  end if;
end $$;

create function public.admin_set_balance(p_user uuid, p_balance numeric) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_old numeric;
begin
  if public.is_admin() is not true then raise exception 'Non autorizzato'; end if;
  if p_balance is null or not (p_balance >= 0 and p_balance <= 1000000000) then raise exception 'Saldo non valido'; end if;
  select balance into v_old from public.profiles where id = p_user for update;
  if not found then raise exception 'Utente non trovato'; end if;
  update public.profiles
    set balance = round(p_balance, 2),
        has_deposited = has_deposited or round(p_balance, 2) > v_old
    where id = p_user;
  insert into public.balance_transactions (user_id, amount, type, note)
  values (p_user, round(p_balance, 2) - v_old, 'admin_adjustment', 'Saldo modificato dall''admin');
end $$;

create function public.admin_set_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if public.is_admin() is not true then raise exception 'Non autorizzato'; end if;
  update public.profiles set is_blocked = p_blocked where id = p_user and role <> 'admin';
  if not found then raise exception 'Utente non modificabile'; end if;
end $$;

create function public.admin_save_deposit_method(p_id uuid, p_label text, p_address text, p_note text default null, p_active boolean default true) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  if public.is_admin() is not true then raise exception 'Non autorizzato'; end if;
  if p_label is null or char_length(trim(p_label)) < 1 then raise exception 'Nome mancante'; end if;
  if p_address is null or char_length(trim(p_address)) < 1 then raise exception 'Indirizzo mancante'; end if;
  if p_id is null then
    insert into public.deposit_methods (label, address, note, active)
    values (trim(p_label), trim(p_address), nullif(trim(p_note), ''), coalesce(p_active, true))
    returning id into v_id;
  else
    update public.deposit_methods
      set label = trim(p_label), address = trim(p_address), note = nullif(trim(p_note), ''), active = coalesce(p_active, true)
      where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Metodo non trovato'; end if;
  end if;
  return v_id;
end $$;

create function public.admin_delete_deposit_method(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if public.is_admin() is not true then raise exception 'Non autorizzato'; end if;
  delete from public.deposit_methods where id = p_id;
end $$;

create function public.admin_visit_stats() returns json
language plpgsql security definer set search_path to 'public' as $$
begin
  if public.is_admin() is not true then raise exception 'Non autorizzato'; end if;
  return (
    with v as (
      select visitor_id, user_id, created_at,
        bool_or(user_id is not null) over (partition by visitor_id) as registered
      from public.visits
      where user_id is null or user_id not in (select id from public.profiles where role = 'admin')
    )
    select json_build_object(
      'totale', count(*),
      'oggi', count(*) filter (where created_at >= date_trunc('day', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome'),
      'registrati', count(distinct visitor_id) filter (where registered),
      'non_registrati', count(distinct visitor_id) filter (where not registered))
    from v);
end $$;

-- permessi sulle funzioni: solo gli utenti autenticati (log_visit anche gli anonimi)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function
  public.start_robot(), public.complete_robot(uuid), public.refresh_trial(),
  public.request_deposit(numeric, text, text), public.cancel_deposit(uuid),
  public.request_withdrawal(numeric, text, text), public.cancel_withdrawal(uuid), public.my_referrals(),
  public.create_ticket(text, text, uuid), public.reply_ticket(uuid, text), public.read_ticket(uuid),
  public.close_ticket(uuid), public.send_to_users(text, text, uuid[]), public.touch_last_seen(),
  public.admin_review_deposit(uuid, boolean, text), public.admin_review_withdrawal(uuid, boolean, text),
  public.admin_set_balance(uuid, numeric), public.admin_set_blocked(uuid, boolean),
  public.admin_save_deposit_method(uuid, text, text, text, boolean), public.admin_delete_deposit_method(uuid),
  public.admin_visit_stats()
  to authenticated;
grant execute on function public.log_visit(uuid) to anon, authenticated;

-- chiude le corse scadute ogni 10 secondi
create extension if not exists pg_cron;
select cron.schedule('settle-robot-runs', '10 seconds', $$select public.settle_expired_runs()$$);
