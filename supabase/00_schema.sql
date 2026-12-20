-- AIRobot: schema completo (tabelle, indici, sicurezza RLS, grant). Da eseguire per primo su un progetto vuoto.
-- Le funzioni stanno in 01_functions.sql.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  ref_code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  referred_by uuid references public.profiles(id),
  role text not null default 'user' check (role in ('user','admin')),
  balance numeric not null default 0 check (balance >= 0),
  created_at timestamptz not null default now(),
  is_blocked boolean not null default false,
  trial_balance numeric not null default 0,
  trial_ends_at timestamptz,
  has_deposited boolean not null default false,
  last_seen_at timestamptz
);
create index profiles_referred_by_idx on public.profiles (referred_by);

create table public.robot_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  run_date date not null default ((now() at time zone 'utc')::date),
  stake numeric not null check (stake > 0),
  reward numeric not null default 0,
  status text not null default 'running' check (status in ('running','completed')),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  completed_at timestamptz,
  rate numeric,
  is_trial boolean not null default false
);
create index robot_runs_user_id_run_date_idx on public.robot_runs (user_id, run_date);
create index robot_runs_user_id_started_at_idx on public.robot_runs (user_id, started_at desc);

create table public.balance_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  amount numeric not null,
  type text not null check (type in ('robot_start','robot_payout','admin_adjustment','deposit','withdrawal','withdrawal_refund','referral_bonus')),
  reference_id uuid,
  note text,
  created_at timestamptz not null default now()
);
create index balance_transactions_user_id_created_at_idx on public.balance_transactions (user_id, created_at desc);
create unique index referral_bonus_once on public.balance_transactions (reference_id) where type = 'referral_bonus';

create table public.deposit_methods (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 60),
  address text not null check (char_length(address) between 1 and 300),
  note text check (note is null or char_length(note) <= 300),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.deposits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  amount numeric not null check (amount > 0 and amount <= 1000000000),
  reference text check (reference is null or char_length(reference) <= 200),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 300),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  method_label text check (method_label is null or char_length(method_label) <= 60)
);
create index deposits_status_idx on public.deposits (status, created_at);
create index deposits_user_idx on public.deposits (user_id, created_at desc);
create unique index deposits_unique_hash on public.deposits (lower(reference)) where status in ('pending','approved');

create table public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  amount numeric not null check (amount > 0 and amount <= 1000000000),
  destination text not null check (char_length(destination) between 1 and 200),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 300),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  network text check (network is null or char_length(network) <= 60)
);
create index withdrawals_status_idx on public.withdrawals (status, created_at);
create index withdrawals_user_idx on public.withdrawals (user_id, created_at desc);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  subject text not null check (char_length(subject) between 1 and 120),
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  user_unread boolean not null default false,
  admin_unread boolean not null default false
);
create index tickets_user_id_idx on public.tickets (user_id);

create table public.ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id),
  from_admin boolean not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index ticket_messages_ticket_id_created_at_idx on public.ticket_messages (ticket_id, created_at);

create table public.visits (
  id bigint generated always as identity primary key,
  visitor_id uuid not null,
  user_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index visits_visitor_id_created_at_idx on public.visits (visitor_id, created_at);

-- funzione di appoggio per le policy (security definer: evita ricorsioni su profiles)
create function public.is_admin() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- RLS: tutti leggono solo il proprio; scritture solo tramite funzioni
alter table public.profiles enable row level security;
alter table public.robot_runs enable row level security;
alter table public.balance_transactions enable row level security;
alter table public.deposit_methods enable row level security;
alter table public.deposits enable row level security;
alter table public.withdrawals enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_messages enable row level security;
alter table public.visits enable row level security;

create policy "Utente legge il proprio profilo" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "Utente legge le proprie corse" on public.robot_runs for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "Admin legge tutte le corse" on public.robot_runs for select to authenticated using (public.is_admin());
create policy "Utente legge i propri movimenti" on public.balance_transactions for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "Tutti gli autenticati leggono i metodi attivi" on public.deposit_methods for select to authenticated using (active or public.is_admin());
create policy "Legge i propri depositi" on public.deposits for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "Legge i propri prelievi" on public.withdrawals for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "Legge i propri ticket" on public.tickets for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "Legge i messaggi dei propri ticket" on public.ticket_messages for select to authenticated
  using (exists (select 1 from public.tickets t where t.id = ticket_messages.ticket_id and (t.user_id = auth.uid() or public.is_admin())));

-- permessi: solo lettura diretta; le scritture passano dalle funzioni security definer
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.robot_runs, public.balance_transactions, public.deposit_methods,
  public.deposits, public.withdrawals, public.tickets, public.ticket_messages to authenticated;

-- chat in tempo reale
alter publication supabase_realtime add table public.tickets, public.ticket_messages;
