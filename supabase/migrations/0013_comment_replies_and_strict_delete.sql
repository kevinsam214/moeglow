-- MoeGlow — 留言回覆 (one-level replies) + strict own-comment-only deletion
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0012 (post_comments, is_post_author).
--
-- Two parts:
--   A. Deletion narrows to the comment's own author. 0012 also let the owner of
--      the post delete comments on it, as moderation; that is withdrawn here by
--      product decision, so nobody can target anyone else's words. The
--      is_post_author helper existed only to serve that policy and is dropped
--      with it — leaving a SECURITY DEFINER function granted to authenticated
--      with no caller is a capability waiting to be misused.
--   B. parent_id turns the flat list into one level of replies. One level, not
--      arbitrary depth: a thread that can nest forever needs collapsing rules,
--      indentation limits and a recursive read query, none of which a comment
--      box on a fan feed earns. A reply to a reply attaches to the same parent,
--      which is what the trigger below enforces.
--
-- NOTE: feed_posts is untouched. comment_count counts rows in post_comments and
-- replies are rows, so a reply already counts — which is the intent: the number
-- on the card means "how much conversation is here".

-- --------------------------------------------------- A. strict delete rule --

-- Replaces 0012's author-or-post-owner rule. A fan may remove their own comment
-- and nothing else; a creator's own comments are theirs, everyone else's are not.
drop policy if exists "Authors and post owners can delete comments" on public.post_comments;
drop policy if exists "Fans can delete their own comment" on public.post_comments;
create policy "Fans can delete their own comment"
  on public.post_comments for delete to authenticated
  using (author_id = (select auth.uid()));

-- Dropped after the policy that referenced it, or the drop would fail.
drop function if exists public.is_post_author(uuid);

-- Still no update policy: comments remain uneditable.

-- ---------------------------------------------------------------- B. replies --

-- Self-reference. ON DELETE CASCADE means removing a comment takes its replies
-- with it — the conventional reading of "delete this comment", and the reason
-- the depth limit matters: with one level, a cascade can never chain.
alter table public.post_comments
  add column if not exists parent_id uuid references public.post_comments (id) on delete cascade;

-- Serves the reply lookup for a whole post in one indexed pass.
create index if not exists post_comments_parent_idx
  on public.post_comments (parent_id, created_at) where parent_id is not null;

-- Depth and cross-post integrity. A CHECK constraint cannot see other rows, so
-- the "parent must itself be top-level" rule needs a trigger.
--
-- SECURITY DEFINER so the check reads the parent row regardless of the select
-- policy: this is an integrity rule, and it must not become satisfiable by
-- hiding the parent. Correctness does not depend on that today — the insert
-- policy already requires can_view_post, so any legal parent is visible — but
-- an integrity check that quietly relaxes when a policy tightens is a trap.
create or replace function public.post_comments_check_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;

  if new.parent_id = new.id then
    raise exception 'a comment cannot reply to itself';
  end if;

  if not exists (
    select 1
    from public.post_comments parent
    where parent.id = new.parent_id
      and parent.post_id = new.post_id
      and parent.parent_id is null
  ) then
    raise exception 'a reply must target a top-level comment on the same post';
  end if;

  return new;
end;
$$;

-- INSERT only: there is no update policy, so parent_id cannot be re-pointed
-- after the fact through PostgREST.
drop trigger if exists post_comments_check_parent on public.post_comments;
create trigger post_comments_check_parent
  before insert on public.post_comments
  for each row execute function public.post_comments_check_parent();
