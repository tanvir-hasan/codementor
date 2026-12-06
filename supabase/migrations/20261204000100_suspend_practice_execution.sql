-- Suspend Practice Lab submission creation and worker job claiming only.
BEGIN;

REVOKE EXECUTE ON FUNCTION public.practice_begin_submission(uuid, text, text, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.practice_claim_jobs(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
