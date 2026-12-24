create table public.boss_seats (
  seat smallint primary key default 1 check (seat = 1),
  user_id uuid not null,
  claimed_at timestamptz not null default now()
);
revoke all on public.boss_seats from anon, authenticated;
grant all on public.boss_seats to service_role;
alter table public.boss_seats enable row level security;

create table public.vault_secrets (
  user_id uuid not null,
  login_id text not null,
  secret_ciphertext text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, login_id)
);
revoke all on public.vault_secrets from anon, authenticated;
grant all on public.vault_secrets to service_role;
alter table public.vault_secrets enable row level security;