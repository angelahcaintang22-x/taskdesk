-- =====================================================================
-- TaskDesk - Supabase / PostgreSQL schema
-- Sections: 1 Tables | 2 Functions | 3 Trigger | 4 View
--           5 Row Level Security | 6 Seed data
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

CREATE TABLE public.profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE,
  role        TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.departments (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.categories (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.tasks (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title          TEXT NOT NULL,
  description    TEXT,
  status         TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'in_progress', 'done', 'cancelled')),
  priority       TEXT NOT NULL DEFAULT 'medium'
                 CHECK (priority IN ('low', 'medium', 'high')),
  due_date       DATE,
  created_by     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  department_id  BIGINT REFERENCES public.departments(id) ON DELETE RESTRICT,
  category_id    BIGINT REFERENCES public.categories(id) ON DELETE RESTRICT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Junction table: tasks <-> profiles (many-to-many)
CREATE TABLE public.task_assignees (
  task_id      BIGINT NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (task_id, user_id)
);

CREATE TABLE public.task_comments (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id     BIGINT NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  comment     TEXT NOT NULL CHECK (length(trim(comment)) > 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 2. FUNCTIONS
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'New User'),
    new.email,
    'user'
  );
  return new;
end;
$function$;

-- ---------------------------------------------------------------------
-- 3. TRIGGER (creates a profile row when a user signs up)
-- ---------------------------------------------------------------------

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------------
-- 4. VIEW (dashboard counts per status)
-- ---------------------------------------------------------------------

CREATE OR REPLACE VIEW public.dashboard_task_summary AS
SELECT status, count(*) AS total_count
FROM tasks
GROUP BY status;

-- Make the view obey the caller's Row Level Security policies
ALTER VIEW public.dashboard_task_summary SET (security_invoker = true);

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (enabled on every table)
-- ---------------------------------------------------------------------

ALTER TABLE public.profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignees  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments   ENABLE ROW LEVEL SECURITY;

-- ---- profiles ----
-- No INSERT policy on purpose: rows are created only by the
-- handle_new_user() trigger (SECURITY DEFINER), never from the browser.
CREATE POLICY "profiles select own or admin" ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = 'user');
CREATE POLICY "profiles update admin" ON public.profiles FOR UPDATE
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "profiles delete admin" ON public.profiles FOR DELETE
  USING (public.is_admin());

-- ---- departments ----
CREATE POLICY "departments select" ON public.departments FOR SELECT
  USING (auth.uid() IS NOT NULL);
CREATE POLICY "departments insert admin" ON public.departments FOR INSERT
  WITH CHECK (public.is_admin());
CREATE POLICY "departments update admin" ON public.departments FOR UPDATE
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "departments delete admin" ON public.departments FOR DELETE
  USING (public.is_admin());

-- ---- categories ----
CREATE POLICY "categories select" ON public.categories FOR SELECT
  USING (auth.uid() IS NOT NULL);
CREATE POLICY "categories insert admin" ON public.categories FOR INSERT
  WITH CHECK (public.is_admin());
CREATE POLICY "categories update admin" ON public.categories FOR UPDATE
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "categories delete admin" ON public.categories FOR DELETE
  USING (public.is_admin());

-- ---- tasks ----
CREATE POLICY "tasks select" ON public.tasks FOR SELECT
  USING (
    created_by = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.task_assignees a
               WHERE a.task_id = tasks.id AND a.user_id = auth.uid())
  );
CREATE POLICY "tasks insert" ON public.tasks FOR INSERT
  WITH CHECK (created_by = auth.uid());
CREATE POLICY "tasks update" ON public.tasks FOR UPDATE
  USING (created_by = auth.uid() OR public.is_admin())
  WITH CHECK (created_by = auth.uid() OR public.is_admin());
CREATE POLICY "tasks delete" ON public.tasks FOR DELETE
  USING (created_by = auth.uid() OR public.is_admin());

-- ---- task_assignees ----
CREATE POLICY "assignees select" ON public.task_assignees FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "assignees insert admin" ON public.task_assignees FOR INSERT
  WITH CHECK (public.is_admin());
CREATE POLICY "assignees update admin" ON public.task_assignees FOR UPDATE
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "assignees delete admin" ON public.task_assignees FOR DELETE
  USING (public.is_admin());

-- ---- task_comments ----
-- The EXISTS subquery follows the "tasks select" policy, so a user sees
-- comments only on tasks they can already view.
CREATE POLICY "comments select" ON public.task_comments FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_comments.task_id)
  );
CREATE POLICY "comments insert" ON public.task_comments FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_comments.task_id)
  );
CREATE POLICY "comments update own or admin" ON public.task_comments FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "comments delete own or admin" ON public.task_comments FOR DELETE
  USING (user_id = auth.uid() OR public.is_admin());

-- ---------------------------------------------------------------------
-- 6. SEED DATA (sample data only)
-- ---------------------------------------------------------------------

INSERT INTO public.categories (name) VALUES
  ('Documents'), ('Meetings'), ('Maintenance'), ('Events');

INSERT INTO public.departments (name) VALUES
  ('Registrar'), ('Accounting'), ('Guidance'), ('Library'),
  ('Principal Office'), ('Property and Supply'), ('Clinic');

-- After your first signup, make that account an admin:
-- UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@example.com';
