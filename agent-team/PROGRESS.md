# Blinging development progress

## Baseline

- Initial working tree already contained changes in `.gitignore`, `App.tsx`,
  `app.json`, `eas.json`, `package.json`, and `src/firebase.ts`, plus untracked
  `AGENTS.md`, `agent-team/`, `package-lock.json`, and `server/`.
- Those changes were treated as pre-existing and preserved. No `.env` or
  `server/.env` files were opened. No commit, push, build, deploy, publication,
  or paid operation was performed.

## Stage 0 — Identity and backend boundary

- **Implemented:** documented Firebase Auth/Firestore as the mobile source of
  identity and data; distinguished the separate PostgreSQL/JWT server; defined
  requirements for a future Firebase ID token bridge, UID authorization,
  migrations, and test coverage.
- **Files:** `docs/identity-and-test-boundary.md`.
- **Checks:** `npm run typecheck` — passed (exit 0).
- **Review:** Reviewer found no issues; stage ready.
- **Remaining:** server bridge, Firebase Admin initialization, project
  configuration, and integration tests are not implemented. Do not infer an ID
  mapping or migrate user data.

## Stage 1 — Account profile and avatar upload

- **Implemented:** added image selection/cropping, permission handling, MIME
  validation, strict under-5-MiB validation, upload to the signed-in user's
  fixed Storage path, path persistence in the user's Firestore profile, avatar
  display with fallback, and recoverable errors. Firestore rules allow only the
  user's exact avatar path; existing Storage rules already restrict owner,
  size, and image MIME types.
- **Files:** `App.tsx`, `src/firebase.ts`, `firestore.rules`, and Expo picker
  plugin configuration in `app.json`; `expo-image-picker` was added through
  `npx expo install expo-image-picker` (package files already had baseline
  changes and were preserved).
- **Checks:** `npm run typecheck` — passed (exit 0). Tester found a boundary
  mismatch at exactly 5 MiB; Developer changed both client checks to reject
  `>= 5 MiB`, matching Storage's strict `< 5 MiB` rule; Tester reran typecheck
  successfully.
- **Review:** Reviewer approved with no blocking findings.
- **Remaining:** picker permissions and Firebase Storage/Rules behavior need a
  configured Firebase project and real device or emulator; not tested here.
  Account deletion/email changes are not part of this slice.

## Stage 2 — Push notifications

- **Implemented:** authenticated physical iOS/Android devices request
  notification permission and register Expo push tokens under their own user
  document; sign-out waits for an in-flight registration and revokes that
  token, staying signed in if revocation fails. Foreground notifications and
  warm/cold-start taps are handled, and chat membership is checked before
  navigation. A trusted Firestore message-created function sends generic
  notifications without message text, batches sends, retries bounded network,
  rate-limit, server, and selected ticket failures, logs sanitized error codes,
  and deletes only `DeviceNotRegistered` tokens. Firestore token rules are
  scoped to the owning user.
- **Files:** `App.tsx`, `firestore.rules`, `app.json`, and new
  `functions/index.js`; `expo-notifications` and `expo-device` were added with
  `npx expo install` (existing package manifest/lockfile changes were
  preserved).
- **Checks:** initial `npm run typecheck` failed for the missing direct
  `expo-device` dependency and nullable Firestore reference; both were fixed.
  `npm run typecheck` and `node --check functions/index.js` passed after fixes.
  A later review found sign-out/token and cold-start/ticket error handling
  issues; Developer fixed them, then Tester reran both checks successfully.
- **Review:** Reviewer approved after fixes; no remaining findings.
- **Remaining:** permission prompts, token registration/revocation, deployed
  rules/function, Expo delivery, and notification taps were not tested against
  a device or configured Firebase project. Deployment and external service
  setup were not performed.

## Stage 3 — Account settings and avatar removal

- **Implemented:** added current email display; email changes reauthenticate
  and use Firebase's verification email flow; password changes reauthenticate,
  validate and confirm the new password, and clear transient password values.
  Avatar removal reauthenticates, deletes only the owner's fixed Storage
  object, treats an already-missing object as recoverable, then removes the
  Firestore path with a retryable partial-failure path. Storage rules allow
  delete only to the signed-in owner while preserving upload restrictions.
- **Files:** `App.tsx`, `storage.rules`, and
  `docs/identity-and-test-boundary.md`.
- **Checks:** `npm run typecheck` — passed (exit 0). Tester statically inspected
  reauthentication, password cleanup, deletion retry behavior, and Storage
  rules.
- **Review:** Reviewer approved with no blocking findings.
- **Remaining:** email verification, reauthentication, and Storage/Firestore
  partial-failure behavior need Firebase/device validation. Account deletion
  remains unavailable until a shared chat retention/deletion policy is
  decided.

## Stage 4 — Blinging Drops

- **Implemented:** defined Drops as non-cash, non-purchasable, non-withdrawable
  chat credits with one 20-Drop starter grant per Firebase UID. Trusted
  authenticated callables initialize wallets and transfer integer amounts
  from 1–5 only to the other member of an existing 1:1 chat. Transfers
  atomically update both wallets, write an idempotency marker and per-user
  ledger entries, create a chat message, and update chat preview/sort metadata.
  Firestore rules permit owner reads and deny client wallet/ledger writes. The
  client displays a live balance and uses the callable; one pending request is
  persisted by UID in AsyncStorage and reused across app restarts after an
  ambiguous outcome.
- **Files:** `functions/index.js`, `src/firebase.ts`, `firestore.rules`,
  `App.tsx`, and `docs/identity-and-test-boundary.md`.
- **Checks:** first `npm run typecheck` failed because the code used a
  nonexistent `FirebaseFunctions` type; changed to the SDK's `Functions` type.
  Final `npm run typecheck` — passed (exit 0); final
  `node --check functions/index.js` — passed (exit 0). Tester inspected
  transfer validation, atomic transaction structure, access rules, and
  persisted retry handling.
- **Review:** Reviewer approved after adding restart-safe idempotency and
  updating chat preview metadata in the same transaction; no remaining
  findings.
- **Remaining:** callable authorization, transaction concurrency, Firestore
  rules, and deployed behavior were not tested in an emulator or live Firebase
  project. No function deployment or paid action occurred.

## Stage 5 — Voice calls

- **Implemented:** added voice-call initiation from an existing 1:1 chat,
  microphone permission, WebRTC offer/answer and trickle ICE over Firestore,
  incoming-call discovery, accept/decline/cancel/end/mute controls, a
  40-second ringing timeout, call-state monitoring, media/listener cleanup,
  and best-effort cleanup of the local participant's ICE candidates. Firestore
  rules scope call documents to chat members, constrain state transitions,
  and separate candidate writes by caller/callee role. Added the Expo 54
  compatible WebRTC module/config plugin and custom dev client dependencies.
- **Files:** `App.tsx`, `firestore.rules`, `app.json`,
  `docs/identity-and-test-boundary.md`, and WebRTC dependencies in
  `package.json`/`package-lock.json` (these package files had pre-existing user
  changes and were preserved).
- **Checks:** pinned Expo SDK 54 compatible packages were installed after the
  unpinned latest plugin failed peer dependency resolution. An initial
  `npm run typecheck` found unsupported WebRTC event typings; a narrow typed
  adapter fixed them. Final `npm run typecheck`,
  `node --check functions/index.js`, and `npx expo config --type public` all
  passed (exit 0). Reviewer approved; no security findings.
- **Remaining:** no native build, microphone prompt, device-to-device call,
  Firestore rules emulator, or NAT traversal test was run. STUN-only signaling
  can fail behind restrictive NAT/firewalls; TURN is not configured because no
  service credentials or paid resource were authorized. Call expiry and
  candidate cleanup are client-driven/best effort; terminal call documents
  currently have no backend TTL.

## Stage 6 — OTA update reliability

- **Implemented:** explicitly enabled `expo-updates`, checks updates on
  `ON_LOAD`, launches immediately with the embedded/cached bundle when the
  network update is not ready, and uses the `fingerprint` runtime policy to
  prevent updates from crossing native dependency/configuration changes. The
  account screen can check the current channel/runtime, fetch an update, show
  errors, and offer a restart only after a successful fetch. Existing EAS
  development/preview/production channels and remote app-version authority
  remain configured. Documented rollback limits, native build requirement,
  and code-signing limitation.
- **Files:** `app.json`, `App.tsx`, and
  `docs/identity-and-test-boundary.md`; `eas.json` mappings were inspected and
  preserved.
- **Checks:** `npx expo install --check` — passed; `npm run typecheck` —
  passed (exit 0); `npx expo config --type public` — passed (exit 0). Reviewer
  approved with no findings.
- **Remaining:** no update was published and no native build/reload/rollback
  was tested on a device. Remote channel-to-branch mappings cannot be verified
  without external EAS access. EAS code signing requires a paid Production or
  Enterprise plan and a separately approved key-management process, so it is
  not configured. HTTPS update transport and runtime/platform selection are
  configured, but this is not end-to-end release validation.

## Device-test checkpoint

- Local implementation pauses here per user request. Do not start video calls,
  feed, full account deletion, or further product feature work until the user
  confirms real-device testing results.
- Device test focus: voice calls on iOS and Android (permissions, call
  lifecycle, audio, and restrictive networks), avatar upload/remove, push
  registration/delivery, Drops transfer/retry, Expo Updates check/fetch/reload
  and rollback, and existing auth/search/chat regression paths.
- Tests requiring Firebase/EAS configuration or external channel state must be
  coordinated separately. No build, publish, deploy, paid service, or remote
  channel change has been performed.

## Not yet implemented

- Whole-account deletion and policy-backed lifecycle handling.
- Video calls.
- Vertical video feed.
- Broader regression testing of existing registration, authentication,
  profiles, search, and chats beyond static typecheck and code review.
