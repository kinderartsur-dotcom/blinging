# Identity and backend boundary

## Current sources of truth

The Expo mobile app uses Firebase Authentication for signed-in identity and
Firestore for its current profile and chat data. A Firebase UID is the
authoritative user identifier for those mobile flows. Continue using the
existing Firebase Auth and Firestore integration unless a separately reviewed
stage changes that architecture.

`server/` is a separate Express, PostgreSQL, and JWT service. Its account IDs
and JWT identity model are not Firebase UIDs and must not be treated as
interchangeable. The mobile app does not currently use this server as its
identity or data authority. Do not silently migrate accounts, profiles, or
chat data between the systems.

## Future bridge requirements

If a future feature needs the server to act for a Firebase-authenticated user,
the client should send a Firebase ID token over HTTPS. A trusted server
endpoint must verify that token with the Firebase Admin SDK, then authorize
the operation using the verified Firebase UID. The endpoint must validate
inputs and enforce authorization for each operation; a client-supplied UID or
the existing server JWT alone is not proof of Firebase identity. Never put
Firebase Admin service credentials in the mobile app.

That bridge is not implemented. Before implementing it, decide how verified
Firebase UIDs map to server records, how the server will initialize Firebase
Admin securely, and how those records are provisioned. Required server-side
configuration, Firebase project access, and any schema changes are blockers
until explicitly provided and reviewed; do not invent credentials or infer a
mapping from existing IDs. Any data migration requires a separately planned,
reviewed process and must not happen implicitly during sign-in or requests.

## Test strategy and baseline

The root `package.json` currently provides `npm run typecheck` (`tsc --noEmit`)
and no test script. Run `npm run typecheck` as the root static baseline when
dependencies are available. Add focused tests with future feature work where
practical, including token verification, UID-based authorization, invalid
input, and denied access. A typecheck does not establish correct Firebase,
PostgreSQL, or end-to-end behavior.

Integration testing for a future bridge will require a configured Firebase
emulator or approved non-production Firebase project, a test server/database,
and test identities. Device-level tests are needed for mobile flows. Keep test
credentials out of source control and do not inspect secret environment files
to discover configuration. Record unavailable services or credentials as
unverified blockers rather than treating static checks as integration tests.

## Account lifecycle limitation

Account deletion is not offered yet. Chats and messages have no agreed
deletion, retention, or participant-notification policy, so deleting a Firebase
Auth account alone could leave user data behind or remove shared conversation
history unexpectedly. Define and review that policy before implementing an
account deletion flow; do not present a UI-only deletion action.

## Blinging Drops model

Drops are closed-loop chat credits with no cash value. Each Firebase UID can
claim one starter grant of 20 Drops through the trusted `ensureWallet`
callable. The wallet is keyed by UID and is never reset by sign-in or by
repeating that call. A member may transfer an integer amount from 1 through 5
only to the other member of an existing one-to-one chat. The server derives
the recipient from the chat membership; the client cannot submit a recipient
or balance. Transfers cannot be purchased, withdrawn, or exchanged for cash.

The callable validates the authenticated UID, chat, amount, and idempotency
ID, then atomically updates both wallet balances, writes immutable per-user
ledger records, records the idempotency result, and inserts a transfer message
in the chat. Both users must have claimed wallets before a transfer. Clients
can read only their own wallet and ledger; all balance and ledger writes are
trusted Admin SDK operations. A future change to the grant, transfer limits,
or economic meaning requires a separate product and security review.

## Voice call limits

Voice calls use WebRTC audio tracks and Firestore signaling scoped to the two
members of an existing one-to-one chat. The initial call setup uses a public
STUN server only; there is no TURN service. Calls may fail across restrictive
NATs or firewalls until a TURN provider and its configuration are selected.
Verify microphone permissions and device-to-device behavior on iOS and Android
custom development builds. Expo Go does not include the native WebRTC module.
Ringing invites time out after 40 seconds, and each participant makes a
best-effort cleanup of its own ICE candidates after a call ends. Terminal call
documents are retained; automated Firestore TTL cleanup requires separate
Firebase configuration.

## OTA update policy

`app.json` enables `expo-updates`, checks automatically on `ON_LOAD`, uses a
zero-millisecond launch wait, and keeps the embedded update as the fallback.
With that timeout, a remote update that is not ready at launch is applied on a
later launch. The runtime policy is `fingerprint`, so a native dependency or
native configuration change produces a different runtime; an update for that
new fingerprint cannot run on an older binary. A new native build is required
after fingerprint-changing work such as adding WebRTC.

`eas.json` channel assignments remain: development builds use the
`development` channel, preview builds use `preview`, and production builds use
`production`. The EAS CLI continues to use `appVersionSource: remote`, and the
production profile retains remote auto-increment. Channel mappings and remote
version authority must be changed only as part of a separately reviewed release
plan. The profile's manual control checks the current channel/runtime, fetches
an available update, and offers reload only after a successful fetch. It does
not publish an update.

Expo's built-in error recovery is limited: it can mark a first-launch update
as failed and roll back when a fatal JavaScript error occurs before the first
view is shown. After the content has appeared, it does not automatically roll
back that update; it may try to download a fix and then still crash. It is not
a general safety net for functional defects. See [Expo error recovery](https://docs.expo.dev/eas-update/error-recovery/) and [runtime version compatibility](https://docs.expo.dev/eas-update/runtime-versions/).

No update code-signing certificate or key is configured. EAS code signing is
blocked until a qualifying paid Production or Enterprise plan and an approved
key-management process are available. Do not create keys or paid resources as
part of local implementation.
