// Nối máy chủ Firebase của app Nhắc việc cho cầu nối in. Đăng nhập bằng vé riêng của máy in: chỉ đọc được lệnh in của đúng máy in đó.
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, indexedDBLocalPersistence, initializeAuth, onAuthStateChanged, signInWithCustomToken, signOut } from 'firebase/auth';
import { collection, connectFirestoreEmulator, deleteField, doc, initializeFirestore, onSnapshot, query, runTransaction, updateDoc, where } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import type { Backend, PairInput, PairResult } from './bridge';
import type { PrintJob } from './shared/types';

// Cấu hình web công khai của app Nhắc việc, giống hệt trong trang web của app (không phải mật khẩu). Dữ liệu do firestore.rules bảo vệ.
export const PRODUCTION = {
  apiKey: 'AIzaSyD5mepnuxxcTBTaZZdWPi9OfX0XJT5GAd8',
  authDomain: 'nhac-viec-90eb7.firebaseapp.com',
  projectId: 'nhac-viec-90eb7',
  appId: '1:624637397237:web:db5b5abcdee6c8a31cddbc',
};
const EMULATOR = { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-nhacviec', appId: '1:0:web:0' };

export const createFirebaseBackend = (emulator: boolean): Backend => {
  const app = initializeApp(emulator ? EMULATOR : PRODUCTION);
  const auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
  const db = initializeFirestore(app, {});
  const functions = getFunctions(app, 'asia-southeast1');
  if (emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  }

  return {
    pair: async (input) => (await httpsCallable<PairInput, PairResult>(functions, 'pairPrinter', { timeout: 30_000 })(input)).data,
    signIn: async (token) => void (await signInWithCustomToken(auth, token)),
    signOut: () => signOut(auth),
    onUser: (listener) => {
      onAuthStateChanged(auth, (user) => listener(user && { printerClaim: async () => (await user.getIdTokenResult()).claims.printer }));
    },
    watchPrinter: (printerId, on) =>
      onSnapshot(
        doc(db, 'printers', printerId),
        { includeMetadataChanges: true },
        (snap) => on.change(snap.exists() ? { name: String(snap.get('name') ?? '') } : null, snap.metadata.fromCache),
        (error) => {
          if (error.code === 'permission-denied') on.denied();
          else on.failed();
        },
      ),
    watchQueue: (printerId, on, failed) =>
      onSnapshot(
        query(collection(db, 'printJobs'), where('printerId', '==', printerId), where('status', '==', 'queued')),
        (snap) => on(snap.docs.map((d) => d.id), snap.docChanges().filter((change) => change.type === 'added').map((change) => change.doc.id)),
        // Mất quyền thật thì watchPrinter cũng báo và ngắt kết nối; lý do khác thì nghe lại
        failed,
      ),
    claimJob: (jobId, refuse) => {
      const ref = doc(db, 'printJobs', jobId);
      return runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return null;
        const job = { ...(snap.data() as PrintJob), id: snap.id };
        if (job.status !== 'queued') return null;
        const reason = refuse(job);
        if (reason) {
          tx.update(ref, { status: 'error', error: reason, enc: deleteField(), updatedAt: Date.now() });
          return null;
        }
        tx.update(ref, { status: 'printing', updatedAt: Date.now() });
        return job;
      });
    },
    // In xong hoặc lỗi đều xoá nội dung phiếu trên máy chủ
    finishJob: (jobId, result) => {
      const now = Date.now();
      return updateDoc(doc(db, 'printJobs', jobId), result.ok
        ? { status: 'done', printedAt: now, updatedAt: now, enc: deleteField() }
        : { status: 'error', error: (result.error || 'Máy in báo lỗi').slice(0, 200), updatedAt: now, enc: deleteField() });
    },
    reportAlive: (printerId, fields) => updateDoc(doc(db, 'printers', printerId), fields),
  };
};
