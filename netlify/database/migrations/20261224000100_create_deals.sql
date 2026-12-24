-- Hawaiʻi Deals Board: every deal is one row, and the database refuses rows that don't fit.
CREATE TABLE categories (
  name     text PRIMARY KEY,
  position int  NOT NULL
);

CREATE TABLE deals (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug          text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category      text NOT NULL REFERENCES categories (name),
  title         text NOT NULL CHECK (title <> ''),
  price         text NOT NULL CHECK (price <> ''),
  details       text NOT NULL CHECK (details <> ''),
  location      text NOT NULL CHECK (location <> ''),
  ends_on       date,
  source_url    text NOT NULL CHECK (source_url ~ '^https?://'),
  affiliate_url text CHECK (affiliate_url ~ '^https://'),
  promo_code    text,
  featured      boolean NOT NULL DEFAULT false,
  local_fave    boolean NOT NULL DEFAULT false,
  flip          boolean NOT NULL DEFAULT false,
  confirmed_on  date,
  removed_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX deals_live_idx ON deals (category, ends_on) WHERE removed_at IS NULL;

-- Which batches from deal-changes.json are already in, so none is ever applied twice.
CREATE TABLE applied_changes (
  id         text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
