# Security Invariants & Red-Team Specification (Username + Password Auth)

## Core Security Invariants
1. **Default Deny**: All unspecified collections/subcollections deny read and write (`match /{document=**} { allow read, write: if false; }`).
2. **Closed Admin-Only Provisioning**: Self-registration is forbidden. Only the initial first-run `yasser.amer.v1@sda-auth.local` account before `appMeta/auth` exists can claim the bootstrapped `super_admin` record; thereafter `appMeta/auth` is immutable (`allow update, delete: if false`) and only `isAdmin()` can create or rotate users in `/users`, `/admins`, and `/authLookup`.
3. **Zero Password Storage in Firestore**: Plaintext passwords and password hashes are NEVER written to Firestore. Authentication uses Firebase Auth Email/Password natively via synthetic `@sda-auth.local` internal identifiers.
4. **No Username Enumeration**: `/authLookup/{username}` allows `get` only on exact username IDs (`allow list: if false;`) and stores only `{ username, authEmail, version, active, createdAt, updatedAt }` with zero PII.
5. **Province Isolation**: Branch `sales_manager` accounts can only read/write/delete `visits` and `fieldReports` matching their assigned `province`, and cannot alter `province` on updates.
6. **Server Timestamps & Bounded Payloads**: All create/update operations validate exact schema keys (`hasAll` + `hasOnly`), enforce `request.time` timestamps, and bound list sizes.
