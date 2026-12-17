// Run only against a dedicated private application schema, never auth or public.
// A non-owner runtime needs both a table grant and the corresponding RLS policy.
export async function checkIsolation(tx){
  const {rows:[state]}=await tx.query(`
    SELECT current_schema()='stampy' AND current_user='stampy_runtime'
      AND NOT (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole)
      AND NOT has_schema_privilege('stampy','CREATE')
      AND NOT EXISTS(SELECT FROM pg_auth_members WHERE member=r.oid)
      AND NOT EXISTS(SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')
        AND has_schema_privilege(oid,'stampy','USAGE'))
      AND NOT EXISTS(
        SELECT FROM pg_class t WHERE t.relnamespace='stampy'::regnamespace AND t.relkind IN ('r','p')
          AND (t.relowner=r.oid OR NOT t.relrowsecurity OR NOT has_table_privilege(t.oid,'SELECT')
           OR NOT EXISTS(SELECT FROM pg_policy p WHERE p.polrelid=t.oid AND p.polroles=ARRAY[r.oid])
           OR EXISTS(SELECT FROM pg_policy p WHERE p.polrelid=t.oid AND p.polroles<>ARRAY[r.oid])))
      AND NOT has_table_privilege('schema_migrations','INSERT,UPDATE,DELETE')
      AND NOT has_table_privilege('admin_roles','INSERT,UPDATE,DELETE')
      AND NOT has_table_privilege('members','DELETE,TRUNCATE') AS ok
    FROM pg_roles r WHERE rolname=current_user`);
  if(!state?.ok)throw Error('Private STAMPY database grants and RLS required');
}
