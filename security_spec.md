# RepPact Firestore Security Specification

## 1. Data Invariants

1. **Identity & PII Isolation**: `users/{userId}` holds only non-PII athletic data (display name, avatar URL, friend code, timezone, personal bests, badges, aggregate totals). Email lives exclusively in `users/{userId}/private/info` readable and writable only by `userId == request.auth.uid`.
2. **Exact-Match Friend Discovery**: Users cannot list `/users`. Discovering a friend requires fetching `/friendCodes/{code}` by exact 8-character uppercase code.
3. **Mutual Friendships**: A friendship requires `requesterId == request.auth.uid` on create with `status == 'pending'`. Only `recipientId` may transition `status` from `'pending'` to `'accepted'` or `'declined'`.
4. **Two-Party Channels**: Every channel has exactly two distinct participants (`creatorId`, `friendId`). It starts in `'pending'` status and only `friendId` can accept (`'active'`) or decline (`'declined'`). Creator's `timezone` is immutable after creation.
5. **Channel Progress & Streak Integrity**: On active channels, a participant may only mark their own progress (`creator*` or `friend*` fields). `streak` can only increase by at most 1 when both participants have completed the current period and `streakCreditedPeriod` transitions to `currentPeriodKey`. On period rollover, rep targets stay unchanged when streak resets to 0.
6. **Immutable Logs, Workouts, & Collage**: `channels/{channelId}/logs`, `workouts`, and `collage` documents cannot be updated after creation. `collage` snapshots are bounded to `<= 85000` characters JPEG/WebP data URLs and readable only by UIDs listed in `visibleTo`.
7. **Temporal & ID Integrity**: All `createdAt` / `updatedAt` timestamps must match `request.time`. All path IDs match `^[a-zA-Z0-9_-]+$` and length `<= 128`. All writes require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Attack Payloads

1. **PII Read Leak**: User B attempts `GET /users/{userA}/private/info` -> `PERMISSION_DENIED`.
2. **User Directory Scrape**: User A attempts `LIST /users` -> `PERMISSION_DENIED`.
3. **Friend Code Hijack**: User B attempts `CREATE /friendCodes/AAAAAAAA` with `uid: userA` -> `PERMISSION_DENIED`.
4. **Self-Accept Friendship**: Requester User A creates a friendship with `status: 'accepted'` instead of `'pending'` -> `PERMISSION_DENIED`.
5. **Third-Party Friendship Accept**: User C attempts to update friendship between A and B to `'accepted'` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection on Channel**: Creator attempts to create channel with extra field `isVerified: true` -> `PERMISSION_DENIED`.
7. **Channel Creator Self-Accept**: Creator User A attempts to transition own `'pending'` channel to `'active'` -> `PERMISSION_DENIED`.
8. **Forge Friend Progress**: Creator User A attempts to modify `friendDonePeriod` on active channel -> `PERMISSION_DENIED`.
9. **Streak Cheat**: User A increments `streak` from 0 to 99 on progress update -> `PERMISSION_DENIED`.
10. **ID Poisoning**: User A writes `/workouts/` with 500-char ID containing spaces/symbols -> `PERMISSION_DENIED`.
11. **Oversized Collage Blob**: User A uploads a 200KB `photoDataUrl` to `/collage/{id}` -> `PERMISSION_DENIED`.
12. **Unverified Email Spoof**: User with `email_verified: false` attempts to create a workout -> `PERMISSION_DENIED`.
