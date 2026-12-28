# Blinging team operating guide

## Roles

- `roles/coordinator.md` — owns the plan, task boundaries, and completion loop.
- `roles/developer.md` — implements one scoped feature or fix.
- `roles/tester.md` — runs appropriate checks and verifies behavior.
- `roles/reviewer.md` — independently reviews the final change and risks.

The Coordinator can delegate these roles to separate agents when the agent
runtime supports delegation. The handoffs must be explicit: scope, files or
components, acceptance criteria, constraints, and the current Git status.

## Required stage loop

1. Record the baseline Git status and inspect the relevant code and rules.
2. State the stage goal, dependencies, acceptance criteria, and checks.
3. Developer implements the smallest complete vertical slice.
4. Tester runs relevant checks and reports exact commands/results.
5. Developer fixes failures; Tester repeats the failed checks and all affected
   regression checks.
6. Reviewer inspects the resulting diff independently, including Firebase
   rules, server authorization, data migration needs, and regressions as
   relevant.
7. Coordinator closes the stage only when acceptance criteria pass, then
   reports files, checks, review findings, and remaining blockers.

If no suitable test or device/service configuration exists, distinguish a
static/code check from an end-to-end test and name what is still unverified.
Never fake Firebase, notification, call, media upload, or payment behavior.

## Architecture facts to keep in view

- The Expo/React Native client currently authenticates with Firebase Auth and
  reads/writes chat/profile data in Firestore.
- `server/` is a separate Express + PostgreSQL + JWT service. The mobile app
  does not currently use it; its account IDs are not Firebase UIDs.
- `functions/` has dependencies and a Node 20 runtime declaration, but no
  function source code.
- Firebase Storage rules already define a per-user avatar object path, but the
  client has no Storage integration.
- Expo Updates metadata is present in `app.json` and EAS channels in `eas.json`.
  A local code change does not publish an update; OTA releases need explicit
  user confirmation and adult permission.
- Calls and feed are visible in the UI as placeholders. Replace them with real
  services incrementally while preserving the existing UI style.

## Suggested feature roadmap

0. **Foundation and backend boundary:** choose the authoritative identity/data
   model for new features; document how Firebase Auth identities map to trusted
   server operations; add a test strategy and baseline checks. Do not silently
   migrate existing users or data.
1. **Account settings and avatars:** define editable account fields and account
   lifecycle; implement image selection, validation, Firebase Storage upload,
   profile URL persistence, secure Storage rules, and failure/retry states.
2. **Push notifications:** register device tokens with platform permissions,
   persist and revoke tokens safely, and send from trusted server code on
   relevant events. Verify foreground/background behavior on real devices.
3. **Blinging Drops:** first define what a Drop represents and its rules. Keep
   balances/transfers on a trusted backend with atomic, idempotent operations,
   authorization, and an auditable ledger; never trust client-supplied balances.
4. **Voice and video calls:** add a real WebRTC media flow, authenticated
   signaling, call lifecycle, permissions, and TURN/STUN configuration. Test
   device-to-device; any paid TURN/service setup needs approval first.
5. **Vertical video feed:** implement real media upload/playback, metadata,
   access controls, pagination, reporting/moderation, and storage limits. Do
   not enable public uploads without server/rule enforcement and safety review.
6. **OTA reliability:** verify runtime compatibility, update channels,
   rollback/fallback behavior, and release checks. Do not publish an update or
   build through an external service without the required approval.

The Coordinator may adjust ordering when dependencies or a measured risk
requires it, and must explain the reason. No stage implies deployment,
publication, payment, or external account changes.
