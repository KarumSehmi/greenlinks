/**
 * Optional online features backed by Firebase (Firestore + anonymous auth):
 * a daily leaderboard and "you beat X% of players". The game works fully without it;
 * set the VITE_FIREBASE_* variables (see .env.example) to switch it on.
 * The Firebase SDK is only downloaded once a score is submitted or the leaderboard is opened.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const onlineEnabled = Boolean(config.apiKey && config.projectId);

export interface LeaderboardEntry {
  name: string;
  score: number;
  mine: boolean;
}

export interface DailyStanding {
  players: number;
  beaten: number;
  top: LeaderboardEntry[];
}

let ready: Promise<{ fs: typeof import('firebase/firestore'); db: import('firebase/firestore').Firestore; uid: string }> | null = null;

function init() {
  ready ??= (async () => {
    const [{ initializeApp }, auth, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
    const app = initializeApp(config);
    const a = auth.getAuth(app);
    const cred = a.currentUser ?? (await auth.signInAnonymously(a)).user;
    return { fs, db: fs.getFirestore(app), uid: cred.uid };
  })();
  ready.catch(() => (ready = null));
  return ready;
}

export async function submitScore(date: string, score: number, rounds: number[], name: string): Promise<void> {
  if (!onlineEnabled) return;
  const { fs, db, uid } = await init();
  const ref = fs.doc(db, 'daily', date, 'scores', uid);
  const existing = await fs.getDoc(ref);
  if (existing.exists()) return;
  await fs.setDoc(ref, { score, rounds, name: name.slice(0, 20) || 'Anonymous', createdAt: fs.serverTimestamp() });
}

export async function getStanding(date: string, score: number): Promise<DailyStanding | null> {
  if (!onlineEnabled) return null;
  const { fs, db, uid } = await init();
  const scores = fs.collection(db, 'daily', date, 'scores');
  const [total, below, top] = await Promise.all([
    fs.getCountFromServer(scores),
    fs.getCountFromServer(fs.query(scores, fs.where('score', '<', score))),
    fs.getDocs(fs.query(scores, fs.orderBy('score', 'desc'), fs.orderBy('createdAt', 'asc'), fs.limit(10))),
  ]);
  const players = total.data().count;
  return {
    players,
    beaten: players > 1 ? Math.round((below.data().count / (players - 1)) * 100) : 100,
    top: top.docs.map((d) => ({ name: String(d.get('name')), score: Number(d.get('score')), mine: d.id === uid })),
  };
}
