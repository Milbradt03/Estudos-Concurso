-- Estudos Concurso · banco na nuvem (Supabase)
-- Cole este script inteiro em: Supabase → SQL Editor → New query → Run.
-- Pode ser executado mais de uma vez sem perder dados.

-- Uma linha por registro do app. "dados" guarda o registro completo (o mesmo formato do backup).
create table if not exists public.registros (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tabela text not null,
  id text not null,
  dados jsonb not null,
  atualizado_em timestamptz not null,
  excluido_em timestamptz,
  versao integer not null default 1,
  dispositivo_origem text not null default '',
  servidor_em timestamptz not null default clock_timestamp(),
  primary key (user_id, tabela, id)
);

create index if not exists registros_user_servidor_em on public.registros (user_id, servidor_em);

-- Cada pessoa só enxerga e altera os próprios registros.
alter table public.registros enable row level security;

drop policy if exists "registros: ler os proprios" on public.registros;
create policy "registros: ler os proprios" on public.registros
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "registros: inserir os proprios" on public.registros;
create policy "registros: inserir os proprios" on public.registros
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "registros: atualizar os proprios" on public.registros;
create policy "registros: atualizar os proprios" on public.registros
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Permissões da tabela para quem está logado (projetos novos do Supabase não as dão sozinhos).
-- O RLS acima continua limitando cada pessoa aos próprios registros.
grant usage on schema public to authenticated;
grant select, insert, update on table public.registros to authenticated;
revoke all on table public.registros from anon;

-- Sem política de DELETE: exclusão é lógica (campo excluido_em), para sincronizar entre aparelhos.

-- Conflitos: vale a alteração mais recente (atualizado_em; empate → maior versão).
-- Uma alteração mais antiga que chega depois é ignorada, sem erro.
create or replace function public.registros_resolver_conflito()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.atualizado_em < old.atualizado_em
       or (new.atualizado_em = old.atualizado_em and new.versao <= old.versao) then
      return null;
    end if;
  end if;
  new.servidor_em := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists registros_resolver_conflito on public.registros;
create trigger registros_resolver_conflito
  before insert or update on public.registros
  for each row execute function public.registros_resolver_conflito();
