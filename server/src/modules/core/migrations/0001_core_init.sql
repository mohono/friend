-- Core primitives shared by every feature module: settings, the tag catalogue and cross-links.

create table settings (
  key text primary key,
  value text not null,
  updated_at integer not null
);

-- space 'any' is a real value rather than NULL, so the unique index below actually dedupes.
create table tags (
  id integer primary key autoincrement,
  kind text not null check (kind in ('task', 'note', 'log')),
  space text not null default 'any' check (space in ('work', 'personal', 'any')),
  name text not null,
  created_at integer not null,
  unique (kind, space, name)
);

create index tags_kind_space_idx on tags (kind, space);

-- Polymorphic links (task <-> log <-> note). Existence is validated by the owning module, not here.
create table links (
  id integer primary key autoincrement,
  from_kind text not null check (from_kind in ('task', 'log', 'note')),
  from_id integer not null,
  to_kind text not null check (to_kind in ('task', 'log', 'note')),
  to_id integer not null,
  created_at integer not null,
  unique (from_kind, from_id, to_kind, to_id),
  check (not (from_kind = to_kind and from_id = to_id))
);

create index links_from_idx on links (from_kind, from_id);
create index links_to_idx on links (to_kind, to_id);
