// Run only against a dedicated private application schema, never auth or public.
// A non-owner runtime needs both a table grant and the corresponding RLS policy.
export async function checkIsolation(tx){
  const {rows:[state]}=await tx.query(`
    SELECT current_schema()='stampy' AND current_user='stampy_runtime'
      AND NOT (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication)
      AND NOT has_schema_privilege('stampy','CREATE')
      -- PostgreSQL 16+ records the creator's ADMIN-only grant. Accept only the
      -- managed grant to the existing schema owner, never SET or INHERIT.
      AND NOT EXISTS(SELECT FROM pg_auth_members m WHERE m.member=r.oid OR
        (m.roleid=r.oid AND NOT (
          m.admin_option AND m.inherit_option IS FALSE AND m.set_option IS FALSE
          AND EXISTS(SELECT FROM pg_roles g WHERE g.oid=m.grantor AND g.rolname='supabase_admin' AND g.rolsuper)
          AND EXISTS(SELECT FROM pg_roles o JOIN pg_namespace n ON n.nspowner=o.oid
            WHERE o.oid=m.member AND o.rolname='postgres' AND o.rolcreaterole
              AND o.rolbypassrls AND n.nspname='stampy'))))
      AND NOT EXISTS(SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')
        AND has_schema_privilege(oid,'stampy','USAGE'))
      AND NOT EXISTS(
        SELECT FROM pg_class t WHERE t.relnamespace='stampy'::regnamespace AND t.relkind IN ('r','p')
          AND (t.relowner=r.oid OR NOT t.relrowsecurity OR NOT has_table_privilege(t.oid,'SELECT')
           OR (t.relname IN ('operating_decisions','policy_actions','verification_approvals') AND
             (NOT has_table_privilege(t.oid,'INSERT') OR has_table_privilege(t.oid,'UPDATE,DELETE,TRUNCATE')))
           OR (t.relname='operation_failures' AND
             (NOT has_table_privilege(t.oid,'INSERT') OR NOT has_table_privilege(t.oid,'UPDATE')))
           OR NOT EXISTS(SELECT FROM pg_policy p WHERE p.polrelid=t.oid AND p.polroles=ARRAY[r.oid]
             AND p.polcmd='*' AND p.polpermissive AND pg_get_expr(p.polqual,p.polrelid)='true'
             AND pg_get_expr(p.polwithcheck,p.polrelid)='true')
           OR EXISTS(SELECT FROM pg_policy p WHERE p.polrelid=t.oid AND (p.polroles<>ARRAY[r.oid] OR NOT p.polpermissive))))
      AND NOT EXISTS(SELECT FROM unnest(ARRAY['schema_migrations','runtime_environment','admin_roles','dev_sessions']) AS t(name)
        WHERE has_table_privilege(name,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
          OR has_any_column_privilege(name,'INSERT,UPDATE,REFERENCES'))
      AND NOT has_table_privilege('members','DELETE,TRUNCATE') AS ok
    FROM pg_roles r WHERE rolname=current_user`);
  if(!state?.ok)throw Error('Private STAMPY database grants and RLS required');
}
