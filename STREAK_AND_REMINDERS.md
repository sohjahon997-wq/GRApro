# Streak, rewards and reminder rules

## Streak qualification

A day counts only after at least three unique learning actions across at least two activity types, including at least one substantive type: practice, reading, review, writing or speaking. Daily task checkboxes alone do not count.

## Rewards

Milestones at 3, 7, 14 and 30 days unlock supplementary resources. Core grammar content never locks behind streaks. A missed day resets the current streak but does not remove XP, badges or already unlocked resources.

## XP

XP has a 45-point local-day cap. Event keys are idempotent, preventing the same completed action from repeatedly awarding points. GRApro levels describe platform activity, not official CEFR proficiency.

## Reminder behavior

- Local reminder: checks while the app is open; requires browser notification permission and HTTPS/localhost.
- Closed-app Web Push: needs Google profile, push subscription, VAPID keys, service worker, HTTPS and the server scheduler.
- The server sends at most one daily reminder at the user's selected local time, skips dates with recorded qualifying activity, and includes the learner's current streak in the message.
- Browser/OS delivery timing and availability are not guaranteed. The learner can disable reminders in the profile or browser settings.

## Privacy and delivery limits

Notifications are opt-in. Local reminders are evaluated only while the app is open. Background Web Push requires a supported browser, HTTPS, an active service worker, user permission, a verified Google profile, VAPID configuration and a reachable server scheduler. Browser/OS delivery is best-effort, not a guaranteed exact-time alarm. A missed day does not remove prior XP or any previously unlocked resource.
