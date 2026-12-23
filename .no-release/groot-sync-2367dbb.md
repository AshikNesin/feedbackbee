# No release: groot v3.6.0 sync

Boilerplate sync to groot `main` (v3.6.0 and later). The one managed-surface
change is migration `0004_user_admin_and_token_version.sql`: groot's core now
reads `users.is_admin` and `users.token_version`. It applies on the Worker's
first request; the first account becomes the admin and existing sessions stay
valid.

The widget and the SDK upload contract are unchanged.
