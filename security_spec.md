# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict PII Isolation**: `users/{userId}` holds `email` and is readable/writable ONLY by `request.auth.uid == userId` with `request.auth.token.email_verified == true`. Listing `/users` is forbidden (`allow list: if false`).
2. **Email Verification Gate**: Every write across `/users`, `/leaderboard`, and `/matchRecords` strictly requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Leaderboard Integrity**:
   - Initial creation of `/leaderboard/{userId}` MUST start at `rating == 1000`, `peakRating == 1000`, `rankTier == 'BRONZE'`, `wins == 0`, `losses == 0`, `matchesPlayed == 0`, `winStreak == 0`, `bestStreak == 0`.
   - Profile updates (`PROFILE_UPDATE`) may ONLY touch `['nickname', 'avatarId', 'updatedAt']`.
   - Match result updates (`MATCH_RESULT`) may ONLY touch `['rating', 'peakRating', 'rankTier', 'wins', 'losses', 'matchesPlayed', 'winStreak', 'bestStreak', 'updatedAt']`, with single-match rating delta bounded to `[-45, +65]`, `matchesPlayed == existing.matchesPlayed + 1`, and `wins + losses == matchesPlayed`.
4. **Immutable Match Logs & Atomicity**: `/matchRecords/{recordId}` can only be created by its verified owner when a `/leaderboard/{uid}` document exists (or is created in the same batch via `existsAfter`), and can NEVER be updated or deleted.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update MUST equal `request.time`. `createdAt` and `uid` are immutable after creation.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Write**: `email_verified: false` attempting to create `/leaderboard/{uid}`. -> MUST DENY.
2. **Identity Spoofing**: User A attempting to create `/leaderboard/{userB}` or setting `uid: userB`. -> MUST DENY.
3. **Rating Jump on Create**: Creating `/leaderboard/{uid}` with `rating: 3000, rankTier: 'GRANDMASTER'`. -> MUST DENY.
4. **Shadow Field Injection**: Creating `/leaderboard/{uid}` with extra ghost field `isAdmin: true`. -> MUST DENY.
5. **PII Cross-Read**: User B attempting `get` on `/users/{userA}`. -> MUST DENY.
6. **PII Collection Scrape**: Any user attempting `list` on `/users`. -> MUST DENY.
7. **Rating Inflation Update**: Updating `/leaderboard/{uid}` with `rating: existing.rating + 500`. -> MUST DENY.
8. **Fake Profile+Rating Combined Update**: Trying to change `nickname` AND `rating` in a single uncategorized action or tampering `createdAt`. -> MUST DENY.
9. **ID Poisoning**: Document ID containing invalid characters or > 128 chars. -> MUST DENY.
10. **String Oversizing (DoW)**: Setting `nickname` to 500 characters or `opponentName` to 500 characters. -> MUST DENY.
11. **Client Timestamp Forgery**: Setting `createdAt` or `updatedAt` to a client-fabricated past/future date instead of `request.time`. -> MUST DENY.
12. **Match Record Tampering**: Updating or deleting an existing `/matchRecords/{recordId}` or reading another user's match record. -> MUST DENY.
