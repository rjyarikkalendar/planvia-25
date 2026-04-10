SELECT cron.unschedule('cleanup-expired-plans');

SELECT cron.schedule(
  'cleanup-expired-plans',
  '0 3 * * *',
  $$
  SELECT net.http_post(
    url := 'https://nuhiqahpbaqblcraazwn.supabase.co/functions/v1/cleanup-expired-plans',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA"}'::jsonb,
    body := '{"time": "now"}'::jsonb
  ) AS request_id;
  $$
);