# Super-admin bootstrap

The creator-license API requires a `SUPER_ADMIN` role in `user_roles`. No application endpoint can grant or delegate this role. Bootstrap it only through the approved production database-operator process, with a tracked access-approval record.

1. Register and verify the intended administrator account through the normal account workflow.
2. Confirm the user's UUID through an independently verified operational request. Do not copy email addresses or credentials into this runbook or commit them.
3. Connect to the intended database with an approved privileged operator account and verify the user exists and has a verified email:

   ```sql
   SELECT id, email_verified
   FROM users
   WHERE id = :'admin_user_id'::uuid;
   ```

4. Grant the initial role in a transaction. The insert intentionally requires a verified account and does not elevate an existing unverified user:

   ```sql
   BEGIN;

   INSERT INTO user_roles (user_id, role_code, granted_at, granted_by)
   SELECT id, 'SUPER_ADMIN', CURRENT_TIMESTAMP, NULL
   FROM users
   WHERE id = :'admin_user_id'::uuid
     AND email_verified = TRUE
   ON CONFLICT (user_id, role_code) DO NOTHING;

   COMMIT;
   ```

5. Verify the assignment and record the actor, target user UUID, approval reference, environment, and timestamp in the organization's secured operational audit system:

   ```sql
   SELECT user_id, role_code, granted_at
   FROM user_roles
   WHERE user_id = :'admin_user_id'::uuid
     AND role_code = 'SUPER_ADMIN';
   ```

Do not grant roles to accounts based only on a display name or an unverified request. Before removing an administrator role, verify that the replacement administrator is active and approved; otherwise the license-management API becomes unavailable. Record role removal in the same operational audit system and execute it through the approved database-operator process.

Creator-license grants and revocations performed through the API have their own in-database audit events. This runbook covers only the initial privileged-role bootstrap and later role changes.
