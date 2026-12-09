-- =====================================================================
-- TaskDesk - Supabase / PostgreSQL schema
-- Run ONCE on a fresh Supabase project (SQL Editor).
-- Sections: 1 Tables | 2 Indexes | 3 Helper functions | 4 Triggers
--           5 Views | 6 Row Level Security | 7 Seed data
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

-- One row per Supabase Auth user (created automatically by trigger).
CREATE TABLE public.profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email       TEXT NOT NULL UNIQUE,
  role        TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Request types, managed by admins.
CREATE TABLE public.categories (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 2),
  description  TEXT,
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lookup table: fixed ids so the app and policies can rely on them.
-- 1 = Pending, 2 = In Progress, 3 = Completed, 4 = Cancelled
CREATE TABLE public.request_statuses (
  id          SMALLINT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  sort_order  SMALLINT NOT NULL UNIQUE
);

-- Main transaction table.
CREATE TABLE public.requests (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id  BIGINT NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  status_id    SMALLINT NOT NULL DEFAULT 1 REFERENCES public.request_statuses(id) ON DELETE RESTRICT,
  title        TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  description  TEXT NOT NULL CHECK (char_length(trim(description)) >= 5),
  priority     TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- History of every status change (filled ONLY by trigger).
CREATE TABLE public.status_logs (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id     BIGINT NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  old_status_id  SMALLINT REFERENCES public.request_statuses(id) ON DELETE RESTRICT, -- NULL when request is created
  new_status_id  SMALLINT NOT NULL REFERENCES public.request_statuses(id) ON DELETE RESTRICT,
  changed_by     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Messages between requester and staff.
CREATE TABLE public.comments (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id  BIGINT NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  author_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body        TEXT NOT NULL CHECK (char_length(trim(body)) >= 1),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Reusable labels, managed by admins.
CREATE TABLE public.service_tags (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 2),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Junction table: requests <-> service_tags (many-to-many).
CREATE TABLE public.request_tags (
  request_id  BIGINT NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  tag_id      BIGINT NOT NULL REFERENCES public.service_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (request_id, tag_id)
);

-- ---------------------------------------------------------------------
-- 2. INDEXES (foreign keys used in joins and filters)
-- ---------------------------------------------------------------------
CREATE INDEX idx_requests_user      ON public.requests(user_id);
CREATE INDEX idx_requests_status    ON public.requests(status_id);
CREATE INDEX idx_requests_category  ON public.requests(category_id);
CREATE INDEX idx_status_logs_req    ON public.status_logs(request_id);
CREATE INDEX idx_comments_req       ON public.comments(request_id);
CREATE INDEX idx_request_tags_tag   ON public.request_tags(tag_id);

-- ---------------------------------------------------------------------
-- 3. HELPER FUNCTIONS
-- SECURITY DEFINER lets these read profiles without triggering RLS
-- recursion when they are used inside policies.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(public.get_my_role() = 'admin', FALSE);
$$;

-- ---------------------------------------------------------------------
-- 4. TRIGGERS + TRIGGER FUNCTIONS
-- ---------------------------------------------------------------------

-- 4a. Create a profile whenever someone signs up.
-- Role is ALWAYS 'user' here so nobody can self-register as admin.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), 'New User'),
    NEW.email,
    'user'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4b. Automatically log request creation and status changes.
CREATE OR REPLACE FUNCTION public.log_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.status_logs (request_id, old_status_id, new_status_id, changed_by)
    VALUES (NEW.id, NULL, NEW.status_id, auth.uid());
  ELSIF NEW.status_id IS DISTINCT FROM OLD.status_id THEN
    INSERT INTO public.status_logs (request_id, old_status_id, new_status_id, changed_by)
    VALUES (NEW.id, OLD.status_id, NEW.status_id, auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_requests_status_log
  AFTER INSERT OR UPDATE OF status_id ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.log_status_change();

-- 4c. Keep requests.updated_at current.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_requests_updated_at
  BEFORE UPDATE ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------
-- 5. VIEWS
-- security_invoker = true: the view runs with the CALLER's permissions,
-- so RLS still applies (users see their own rows, admins see all).
-- ---------------------------------------------------------------------

-- Joined request list used by list pages, search and filters.
CREATE VIEW public.request_details
WITH (security_invoker = true) AS
SELECT
  r.id,
  r.user_id,
  p.full_name   AS requester_name,
  p.email       AS requester_email,
  r.category_id,
  c.name        AS category_name,
  r.status_id,
  s.name        AS status_name,
  r.title,
  r.description,
  r.priority,
  r.created_at,
  r.updated_at,
  (SELECT string_agg(t.name, ', ' ORDER BY t.name)
     FROM public.request_tags rt
     JOIN public.service_tags t ON t.id = rt.tag_id
    WHERE rt.request_id = r.id) AS tags
FROM public.requests r
JOIN public.profiles p         ON p.id = r.user_id
JOIN public.categories c       ON c.id = r.category_id
JOIN public.request_statuses s ON s.id = r.status_id;

-- KPI counts per status (LEFT JOIN so zero-count statuses still appear).
CREATE VIEW public.dashboard_request_summary
WITH (security_invoker = true) AS
SELECT
  s.id          AS status_id,
  s.name        AS status,
  s.sort_order,
  COUNT(r.id)   AS total_count
FROM public.request_statuses s
LEFT JOIN public.requests r ON r.status_id = s.id
GROUP BY s.id, s.name, s.sort_order;

-- Counts per category for the admin dashboard.
CREATE VIEW public.dashboard_category_summary
WITH (security_invoker = true) AS
SELECT
  c.id          AS category_id,
  c.name        AS category,
  COUNT(r.id)   AS total_count
FROM public.categories c
LEFT JOIN public.requests r ON r.category_id = c.id
GROUP BY c.id, c.name;

GRANT SELECT ON public.request_details,
                public.dashboard_request_summary,
                public.dashboard_category_summary TO authenticated;

-- ---------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (enabled on EVERY table)
-- ---------------------------------------------------------------------
ALTER TABLE public.profiles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_statuses  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_logs       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_tags      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_tags      ENABLE ROW LEVEL SECURITY;

-- ---- profiles ----
-- Read: own row, admin rows (so users can see staff names), or all if admin.
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR role = 'admin' OR public.is_admin());

-- Insert: done only by the signup trigger (no client insert policy).

-- Update: own profile, but the role must stay unchanged.
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = public.get_my_role());

-- Admin can update any profile (including role).
CREATE POLICY "profiles_update_admin" ON public.profiles FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Delete: admin only (cascade removes their data).
CREATE POLICY "profiles_delete_admin" ON public.profiles FOR DELETE TO authenticated
  USING (public.is_admin());

-- ---- categories ----
CREATE POLICY "categories_select" ON public.categories FOR SELECT TO authenticated
  USING (TRUE);
CREATE POLICY "categories_insert_admin" ON public.categories FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
CREATE POLICY "categories_update_admin" ON public.categories FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "categories_delete_admin" ON public.categories FOR DELETE TO authenticated
  USING (public.is_admin());

-- ---- request_statuses ----
CREATE POLICY "statuses_select" ON public.request_statuses FOR SELECT TO authenticated
  USING (TRUE);
CREATE POLICY "statuses_insert_admin" ON public.request_statuses FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
CREATE POLICY "statuses_update_admin" ON public.request_statuses FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "statuses_delete_admin" ON public.request_statuses FOR DELETE TO authenticated
  USING (public.is_admin());

-- ---- requests ----
CREATE POLICY "requests_select" ON public.requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- Users create their own requests, always starting as Pending (1).
CREATE POLICY "requests_insert_own" ON public.requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status_id = 1);

-- Users edit own request only while Pending; may stay Pending or become Cancelled (4).
CREATE POLICY "requests_update_own" ON public.requests FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status_id = 1)
  WITH CHECK (user_id = auth.uid() AND status_id IN (1, 4));

CREATE POLICY "requests_update_admin" ON public.requests FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Users delete own request only while Pending; admins delete any.
CREATE POLICY "requests_delete_own" ON public.requests FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND status_id = 1);
CREATE POLICY "requests_delete_admin" ON public.requests FOR DELETE TO authenticated
  USING (public.is_admin());

-- ---- status_logs (read-only for clients; written by trigger) ----
CREATE POLICY "status_logs_select" ON public.status_logs FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.requests r
               WHERE r.id = status_logs.request_id AND r.user_id = auth.uid())
  );

-- ---- comments ----
CREATE POLICY "comments_select" ON public.comments FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.requests r
               WHERE r.id = comments.request_id AND r.user_id = auth.uid())
  );

CREATE POLICY "comments_insert" ON public.comments FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND (
      public.is_admin()
      OR EXISTS (SELECT 1 FROM public.requests r
                 WHERE r.id = comments.request_id AND r.user_id = auth.uid())
    )
  );

CREATE POLICY "comments_update_own" ON public.comments FOR UPDATE TO authenticated
  USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());

CREATE POLICY "comments_delete" ON public.comments FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.is_admin());

-- ---- service_tags ----
CREATE POLICY "tags_select" ON public.service_tags FOR SELECT TO authenticated
  USING (TRUE);
CREATE POLICY "tags_insert_admin" ON public.service_tags FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
CREATE POLICY "tags_update_admin" ON public.service_tags FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "tags_delete_admin" ON public.service_tags FOR DELETE TO authenticated
  USING (public.is_admin());

-- ---- request_tags (admins assign; owners can read) ----
CREATE POLICY "request_tags_select" ON public.request_tags FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.requests r
               WHERE r.id = request_tags.request_id AND r.user_id = auth.uid())
  );
CREATE POLICY "request_tags_insert_admin" ON public.request_tags FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
CREATE POLICY "request_tags_delete_admin" ON public.request_tags FOR DELETE TO authenticated
  USING (public.is_admin());

-- ---------------------------------------------------------------------
-- 7. SEED DATA (placeholders - edit categories/tags to match your setting)
-- ---------------------------------------------------------------------
INSERT INTO public.request_statuses (id, name, sort_order) VALUES
  (1, 'Pending',     1),
  (2, 'In Progress', 2),
  (3, 'Completed',   3),
  (4, 'Cancelled',   4)
ON CONFLICT DO NOTHING;

INSERT INTO public.categories (name, description) VALUES
  ('General Assistance', 'General help or inquiries'),
  ('Document Request',   'Requests for documents or certificates'),
  ('Facilities',         'Facility or equipment concerns'),
  ('Technical Support',  'Technical or system problems')
ON CONFLICT DO NOTHING;

INSERT INTO public.service_tags (name) VALUES
  ('Urgent'), ('Walk-in'), ('Follow-up'), ('Needs Documents')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- AFTER your first signup in the app, make that account an admin
-- (run in SQL Editor, replace the email):
--
--   UPDATE public.profiles SET role = 'admin' WHERE email = 'you@example.com';
-- ---------------------------------------------------------------------
