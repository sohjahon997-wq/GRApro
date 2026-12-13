# Google profile and privacy model

- Google Identity Services renders the only account sign-in button. There is no email/password registration form.
- The browser callback obtains a short-lived Google ID credential and sends it over same-origin HTTPS to `/api/auth/google`. The sign-in flow requests basic identity only (`openid`, `email`, `profile`); it does not request Gmail, Drive or Calendar access.
- The server verifies the ID token with Google's auth library and the configured Web Client ID, requires an email-verified account, and keys the GRApro user by stable Google `sub`.
- Browser storage contains the verified public profile fields and a session-status hint only; the raw ID token and Google password are never persisted there. GRApro does not collect date of birth, phone number or school name.
- Server sessions use HttpOnly cookies and PostgreSQL-backed session storage. One-time session-bound CSRF token plus Origin/custom-header checks protect the Google callback and mutating requests.
- Account switching resets the prior sync baseline and requires conflict resolution; local learning is not silently uploaded to the newly selected Google account.
- Profile deletion removes the server user row; foreign-key cascades remove cloud progress, sessions/subscriptions where configured. Local browser learning is not deleted automatically.
- Before launch, the operator must finish `privacy.html` contact placeholder and publish the policy at the configured domain.


## Sign-out and account switching
- If online, sign-out disables the account's server reminders, removes server push subscriptions and destroys the server session.
- If offline or the server is unavailable, GRApro signs out locally, unsubscribes the device push endpoint when possible and records a local suppression flag. The next app launch does not silently restore the still-valid server cookie; the learner must explicitly sign in again.
- If another Google account is verified on this device, the old local push endpoint is detached before the new account can subscribe. Local learning progress is retained and a local/cloud conflict requires an explicit choice.
- Exported backups exclude the Google subject, email/profile, active session, notification permission and push endpoint.
