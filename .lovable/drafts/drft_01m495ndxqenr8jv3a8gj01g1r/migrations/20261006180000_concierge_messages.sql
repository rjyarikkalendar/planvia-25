CREATE TABLE IF NOT EXISTS public.concierge_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trip_plan_id uuid NOT NULL REFERENCES public.trip_plans(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS concierge_messages_user_plan_idx
  ON public.concierge_messages (user_id, trip_plan_id, created_at);

GRANT SELECT, DELETE ON public.concierge_messages TO authenticated;
GRANT ALL ON public.concierge_messages TO service_role;

ALTER TABLE public.concierge_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own concierge messages"
  ON public.concierge_messages FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users delete own concierge messages"
  ON public.concierge_messages FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
