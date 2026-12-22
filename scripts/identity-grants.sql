-- After migrations, as the schema owner. Pre-create stampy_runtime without
-- elevated attributes, grant membership to nobody, set password out of band.
BEGIN;
REVOKE ALL ON SCHEMA stampy FROM PUBLIC, stampy_runtime;
REVOKE ALL ON ALL TABLES IN SCHEMA stampy FROM PUBLIC, stampy_runtime;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA stampy FROM PUBLIC, stampy_runtime;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA stampy FROM PUBLIC;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA stampy FROM %I',item.rolname);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA stampy FROM %I',item.rolname);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA stampy FROM %I',item.rolname);
    EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA stampy FROM %I',item.rolname);
  END LOOP;
  FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='stampy' LOOP
    EXECUTE format('ALTER TABLE stampy.%I ENABLE ROW LEVEL SECURITY',item.tablename);
    IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='stampy'
        AND tablename=item.tablename AND policyname='server_only') THEN
      EXECUTE format('CREATE POLICY server_only ON stampy.%I TO stampy_runtime USING (true) WITH CHECK (true)',item.tablename);
    END IF;
  END LOOP;
END $$;
GRANT USAGE ON SCHEMA stampy TO stampy_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA stampy TO stampy_runtime;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA stampy TO stampy_runtime;
GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA stampy TO stampy_runtime;
REVOKE INSERT,UPDATE ON stampy.schema_migrations,stampy.runtime_environment,stampy.dev_sessions,stampy.admin_roles FROM stampy_runtime;
GRANT DELETE ON stampy.admin_role_assignments,stampy.auth_limits,stampy.auth_links,stampy.campaign_bookmarks,
  stampy.evidence_tickets,stampy.external_intents,stampy.login_sessions,stampy.measurement_sessions,stampy.oauth_flows,
  stampy.operations,stampy.reviewer_activity_exceptions,stampy.reviewer_review_drafts,stampy.social_identities,
  stampy.verification_claims,stampy.worker_alerts TO stampy_runtime;
DO $$ BEGIN
  IF to_regclass('stampy.operating_decisions') IS NOT NULL THEN
    REVOKE UPDATE ON stampy.operating_decisions,stampy.policy_actions,stampy.verification_approvals FROM stampy_runtime;
  END IF;
END $$;
REVOKE UPDATE ON stampy.trial_pairs,stampy.trial_applications FROM stampy_runtime;
GRANT DELETE ON stampy.trial_applications TO stampy_runtime;
COMMIT;
