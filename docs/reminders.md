# Reminder delivery

The API checks schedules every 30 seconds while running and catches up on startup.
The notification centre works without enabling Web Push. To register a device, open
Reminders in the deployed HTTPS app and choose Enable push. On iPhone use the installed
Home Screen app. Re-enable after signing in with a new session. Device alerts are
generic and link to the authenticated notification centre.

The first registration generates a persistent VAPID key pair in MongoDB. The public key
goes to the browser. The private key and push endpoints stay out of normal exports.
No Vercel environment changes are needed.

## Sleeping hosts

Render's free web service can sleep. The built-in timer cannot run while it sleeps.
For timely delivery, run an always-on API or configure a trusted scheduler to submit
an HTTPS POST to the Render API path `/api/push/dispatch` every minute. Set
`REMINDER_CRON_SECRET` on Render to a randomly generated secret of at least 32 bytes
encoded as hex and put the same value in the scheduler's secret store. Have the
scheduler send it as `Authorization: Bearer <secret>`. The route rejects requests
when the secret is unset. Keep credentials out of URLs and client code. Do not
enable any paid resources without reviewing the cost. Delivery also depends on
connectivity, session validity, device permissions and operating system settings.
