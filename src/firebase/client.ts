import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  calculateMatchRatingChange,
  getRankTierId,
  INITIAL_RATING,
  RankTierId,
  RatingCalcOutput,
} from '../engine/ranking';
import { AvatarId } from '../types/game';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Structured Firestore Error Handling per Firebase Integration Guide
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup Firestore connectivity probe
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// Data Types synchronized with firebase-blueprint.json
export interface LeaderboardEntry {
  uid: string;
  nickname: string;
  avatarId: AvatarId;
  rating: number;
  peakRating: number;
  rankTier: RankTierId;
  wins: number;
  losses: number;
  matchesPlayed: number;
  winStreak: number;
  bestStreak: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MatchRecordEntry {
  id: string;
  uid: string;
  mode: 'AI' | 'ONLINE';
  opponentName: string;
  opponentRating: number;
  result: 'WIN' | 'LOSS';
  scoreSelf: number;
  scoreOpp: number;
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  createdAt?: Timestamp | null;
}

// Defensive Payload Sanitizers matching firebase-blueprint.json bounds
function sanitizeNickname(raw: string): string {
  const trimmed = raw.trim().slice(0, 16);
  return trimmed.length > 0 ? trimmed : '挑战者';
}

function sanitizeAvatarId(raw: string): AvatarId {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return (clean || 'zhang_dongmin') as AvatarId;
}

function sanitizeOpponentName(raw: string): string {
  const trimmed = raw.trim().slice(0, 32);
  return trimmed.length > 0 ? trimmed : '对手';
}

const pendingEnsureByUid = new Map<string, Promise<LeaderboardEntry | null>>();

/**
 * Ensures both private `/users/{uid}` and public `/leaderboard/{uid}` exist for an email-verified user.
 * Strictly requires `user.emailVerified === true`.
 */
export function ensureVerifiedUserDocuments(
  user: User,
  preferredNickname: string,
  preferredAvatarId: AvatarId
): Promise<LeaderboardEntry | null> {
  if (!user.emailVerified || !user.email) return Promise.resolve(null);

  const existingPromise = pendingEnsureByUid.get(user.uid);
  if (existingPromise) return existingPromise;

  const task = runEnsureVerifiedUserDocuments(user, preferredNickname, preferredAvatarId).finally(
    () => {
      pendingEnsureByUid.delete(user.uid);
    }
  );
  pendingEnsureByUid.set(user.uid, task);
  return task;
}

async function runEnsureVerifiedUserDocuments(
  user: User,
  preferredNickname: string,
  preferredAvatarId: AvatarId
): Promise<LeaderboardEntry | null> {
  if (!user.emailVerified || !user.email) return null;

  const safeNickname = sanitizeNickname(preferredNickname || user.displayName || '挑战者');
  const safeAvatar = sanitizeAvatarId(preferredAvatarId);
  const uid = user.uid;

  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  let existingUserSnap;
  try {
    existingUserSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  let existingLbSnap;
  try {
    existingLbSnap = await getDoc(lbRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `leaderboard/${uid}`);
  }

  const batch = writeBatch(db);
  let needsCommit = false;

  if (!existingUserSnap.exists()) {
    batch.set(userRef, {
      uid,
      email: user.email.slice(0, 160),
      emailVerified: true,
      nickname: safeNickname,
      avatarId: safeAvatar,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    needsCommit = true;
  }

  if (!existingLbSnap.exists()) {
    batch.set(lbRef, {
      uid,
      nickname: safeNickname,
      avatarId: safeAvatar,
      rating: INITIAL_RATING,
      peakRating: INITIAL_RATING,
      rankTier: getRankTierId(INITIAL_RATING),
      wins: 0,
      losses: 0,
      matchesPlayed: 0,
      winStreak: 0,
      bestStreak: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    needsCommit = true;
  }

  if (needsCommit) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
    }
    return {
      uid,
      nickname: safeNickname,
      avatarId: safeAvatar,
      rating: INITIAL_RATING,
      peakRating: INITIAL_RATING,
      rankTier: getRankTierId(INITIAL_RATING),
      wins: 0,
      losses: 0,
      matchesPlayed: 0,
      winStreak: 0,
      bestStreak: 0,
    };
  }

  const data = existingLbSnap.data() as LeaderboardEntry;
  return data;
}

/**
 * Syncs nickname and avatar changes to both `/users/{uid}` and `/leaderboard/{uid}`.
 */
export async function syncVerifiedProfile(
  user: User,
  nickname: string,
  avatarId: AvatarId
): Promise<void> {
  if (!user.emailVerified || !user.email) return;

  const uid = user.uid;
  const safeNickname = sanitizeNickname(nickname);
  const safeAvatar = sanitizeAvatarId(avatarId);

  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  let lbSnap;
  try {
    lbSnap = await getDoc(lbRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `leaderboard/${uid}`);
  }

  if (!lbSnap.exists()) {
    await ensureVerifiedUserDocuments(user, safeNickname, safeAvatar);
    return;
  }

  const batch = writeBatch(db);
  batch.update(userRef, {
    nickname: safeNickname,
    avatarId: safeAvatar,
    updatedAt: serverTimestamp(),
  });
  batch.update(lbRef, {
    nickname: safeNickname,
    avatarId: safeAvatar,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leaderboard/${uid}`);
  }
}

/**
 * Atomically updates `/leaderboard/{uid}` and creates an immutable `/matchRecords/{recordId}` log.
 */
export async function recordRankedMatchResult(
  user: User,
  params: {
    mode: 'ONLINE';
    opponentName: string;
    opponentRating: number;
    won: boolean;
    scoreSelf: number;
    scoreOpp: number;
    nickname: string;
    avatarId: AvatarId;
  }
): Promise<RatingCalcOutput | null> {
  if (!user.emailVerified || !user.email) return null;

  const uid = user.uid;
  const lbRef = doc(db, 'leaderboard', uid);

  let lbSnap;
  try {
    lbSnap = await getDoc(lbRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `leaderboard/${uid}`);
  }

  let current: LeaderboardEntry;
  if (!lbSnap.exists()) {
    const created = await ensureVerifiedUserDocuments(user, params.nickname, params.avatarId);
    if (!created) return null;
    current = created;
  } else {
    current = lbSnap.data() as LeaderboardEntry;
  }

  const calc = calculateMatchRatingChange({
    mode: params.mode,
    selfRating: current.rating,
    opponentRating: params.opponentRating,
    won: params.won,
    scoreSelf: params.scoreSelf,
    scoreOpp: params.scoreOpp,
    currentWinStreak: current.winStreak,
  });

  const nextWins = params.won ? current.wins + 1 : current.wins;
  const nextLosses = params.won ? current.losses : current.losses + 1;
  const nextMatches = current.matchesPlayed + 1;
  const nextStreak = params.won ? current.winStreak + 1 : 0;
  const nextBestStreak = Math.max(current.bestStreak, nextStreak);
  const nextPeak = Math.max(current.peakRating, calc.ratingAfter);

  const recordId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const recordRef = doc(db, 'matchRecords', recordId);

  const batch = writeBatch(db);
  batch.update(lbRef, {
    rating: calc.ratingAfter,
    peakRating: nextPeak,
    rankTier: calc.newTier,
    wins: nextWins,
    losses: nextLosses,
    matchesPlayed: nextMatches,
    winStreak: nextStreak,
    bestStreak: nextBestStreak,
    updatedAt: serverTimestamp(),
  });

  batch.set(recordRef, {
    uid,
    mode: params.mode,
    opponentName: sanitizeOpponentName(params.opponentName),
    opponentRating: Math.max(0, Math.min(9999, Math.round(params.opponentRating))),
    result: params.won ? 'WIN' : 'LOSS',
    scoreSelf: Math.max(0, Math.min(5, Math.round(params.scoreSelf))),
    scoreOpp: Math.max(0, Math.min(5, Math.round(params.scoreOpp))),
    ratingBefore: calc.ratingBefore,
    ratingAfter: calc.ratingAfter,
    ratingDelta: calc.delta,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
  }

  return calc;
}

/**
 * Fetches an opponent's public rating if available; otherwise falls back to INITIAL_RATING.
 */
export async function fetchPlayerRating(uid: string): Promise<number> {
  if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return INITIAL_RATING;
  try {
    const snap = await getDoc(doc(db, 'leaderboard', uid));
    if (snap.exists()) {
      const data = snap.data() as LeaderboardEntry;
      return typeof data.rating === 'number' ? data.rating : INITIAL_RATING;
    }
    return INITIAL_RATING;
  } catch {
    return INITIAL_RATING;
  }
}

/**
 * Real-time subscription to top 50 leaderboard players.
 * Uses single-field index (rating >= 0 + orderBy rating desc) so no composite index is required.
 */
export function subscribeLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'leaderboard'),
    where('rating', '>=', 0),
    orderBy('rating', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: LeaderboardEntry[] = [];
      snapshot.forEach((docSnap) => {
        list.push(docSnap.data() as LeaderboardEntry);
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'leaderboard');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Real-time subscription to the authenticated user's own ranked match history.
 * Uses single-field index on uid and sorts descending client-side.
 */
export function subscribeMyMatchRecords(
  uid: string,
  onData: (records: MatchRecordEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'matchRecords'),
    where('uid', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: MatchRecordEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          id: docSnap.id,
          uid: d.uid,
          mode: d.mode,
          opponentName: d.opponentName,
          opponentRating: d.opponentRating,
          result: d.result,
          scoreSelf: d.scoreSelf,
          scoreOpp: d.scoreOpp,
          ratingBefore: d.ratingBefore,
          ratingAfter: d.ratingAfter,
          ratingDelta: d.ratingDelta,
          createdAt: d.createdAt ?? null,
        });
      });
      list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'matchRecords');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

// Keep unused setDoc export available if needed
export { setDoc };
