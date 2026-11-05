-- Week 8: prompt chains. Run this in the Supabase dashboard:
-- SQL Editor → New query → Run. Superadmins only, enforced by RLS.

-- A chain is an ordered list of steps.
create table if not exists public.prompt_chains (
  id bigint generated always as identity primary key,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.prompt_chain_steps (
  id bigint generated always as identity primary key,
  chain_id bigint not null references public.prompt_chains (id) on delete cascade,
  position integer not null check (position > 0),
  name text not null,
  prompt text not null check (char_length(btrim(prompt)) > 0),
  uses_image boolean not null default false,  -- send the photo to the AI on this step
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Deferred so a reorder can pass through a temporary duplicate.
  constraint prompt_chain_steps_position_key unique (chain_id, position) deferrable initially deferred
);

-- One generation: running a chain on one photo.
create table if not exists public.chain_runs (
  id bigint generated always as identity primary key,
  chain_id bigint not null references public.prompt_chains (id) on delete cascade,
  image_path text not null,
  image_url text not null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  output text,                                -- what the final step produced
  error text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

-- A record of each step in a run. It keeps the exact prompt that was sent,
-- so editing a chain later doesn't rewrite history.
create table if not exists public.chain_run_steps (
  id bigint generated always as identity primary key,
  run_id bigint not null references public.chain_runs (id) on delete cascade,
  position integer not null,
  name text not null,
  prompt text not null,
  uses_image boolean not null default false,
  output text not null,
  model text not null,
  duration_ms integer not null,
  created_at timestamptz not null default now(),
  unique (run_id, position)
);

create index if not exists chain_runs_chain_idx on public.chain_runs (chain_id, created_at desc);

-- Row Level Security: superadmins can do everything, nobody else can do anything.
alter table public.prompt_chains enable row level security;
alter table public.prompt_chain_steps enable row level security;
alter table public.chain_runs enable row level security;
alter table public.chain_run_steps enable row level security;

drop policy if exists "Superadmins manage prompt chains" on public.prompt_chains;
create policy "Superadmins manage prompt chains"
  on public.prompt_chains for all to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());

drop policy if exists "Superadmins manage prompt chain steps" on public.prompt_chain_steps;
create policy "Superadmins manage prompt chain steps"
  on public.prompt_chain_steps for all to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());

drop policy if exists "Superadmins manage chain runs" on public.chain_runs;
create policy "Superadmins manage chain runs"
  on public.chain_runs for all to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());

drop policy if exists "Superadmins manage chain run steps" on public.chain_run_steps;
create policy "Superadmins manage chain run steps"
  on public.chain_run_steps for all to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());

-- Reorders every step in one transaction. Runs as the caller, so RLS still applies.
create or replace function public.reorder_chain_steps(p_chain_id bigint, p_step_ids bigint[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_superadmin() then
    raise exception 'Only superadmins can reorder steps.';
  end if;

  update public.prompt_chain_steps s
  set position = o.new_position, updated_at = now()
  from unnest(p_step_ids) with ordinality as o(step_id, new_position)
  where s.id = o.step_id and s.chain_id = p_chain_id;
end;
$$;

revoke execute on function public.reorder_chain_steps(bigint, bigint[]) from public, anon;
grant execute on function public.reorder_chain_steps(bigint, bigint[]) to authenticated;

-- A ready-made example: the three steps from the assignment.
do $$
declare
  new_chain bigint;
begin
  if not exists (select 1 from public.prompt_chains) then
    insert into public.prompt_chains (name, description)
    values ('Photo to funny captions', 'Describe the photo, find the joke, then write five captions.')
    returning id into new_chain;

    insert into public.prompt_chain_steps (chain_id, position, name, prompt, uses_image) values
      (new_chain, 1, 'Describe the photo',
       'Describe this photo in plain text: who or what is in it, what is happening, and anything unusual.', true),
      (new_chain, 2, 'Find the joke',
       E'Here is a description of a photo:\n\n{{previous}}\n\nWrite something funny about it.', false),
      (new_chain, 3, 'Write the captions',
       E'Here is a funny take on a photo:\n\n{{previous}}\n\nTurn it into five short, funny captions, one per line. No numbering and no hashtags.', false);
  end if;
end;
$$;
