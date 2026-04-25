import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  deleteDoc,
  query, 
  where, 
  onSnapshot,
  orderBy,
  limit,
  setDoc,
  serverTimestamp,
  Timestamp,
  getDocFromServer
} from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';
import { Task, User, Attendance, Notification, PointTransaction, ActivityLog } from './types';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// Test Connection
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if(error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// --- AUTH SERVICES ---
export const login = async (employeeId: string, password: string) => {
  const email = `${employeeId.toLowerCase()}@jhf-internal.com`;
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const uid = userCredential.user.uid;
    let userDocRef = doc(db, 'users', uid);
    let userDocSnapshot = await getDoc(userDocRef);
    
    if (!userDocSnapshot.exists()) {
      // Check if there's a seeded user we need to link
      const q = query(collection(db, 'users'), where('employeeId', '==', employeeId));
      const querySnapshot = await getDocs(q);
      if (!querySnapshot.empty) {
        const seededUserDoc = querySnapshot.docs[0];
        const seededUserData = seededUserDoc.data() as User;
        
        // Migration: Create doc with UID as ID
        await setDoc(userDocRef, {
          ...seededUserData,
          id: uid, // Update id to match Firebase UID
          lastLogin: new Date().toISOString()
        });
        
        // Optionally delete the seeded doc if it has a different ID
        if (seededUserDoc.id !== uid) {
          // Keep it for now to avoid breaking references, or just use UID everywhere
        }
        
        userDocSnapshot = await getDoc(userDocRef);
      } else {
        throw new Error("User record not found in system. Please contact admin.");
      }
    }
    
    return { ...userDocSnapshot.data(), id: userDocSnapshot.id } as User;
  } catch (error) {
    console.error("Login Error:", error);
    throw error;
  }
};

export const logout = async () => {
  await signOut(auth);
};

// --- DATA SERVICES ---
export const getUsers = async (): Promise<User[]> => {
  try {
    const q = query(collection(db, 'users'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
    return [];
  }
};

export const getTasks = (callback: (tasks: Task[]) => void) => {
  const q = query(collection(db, 'tasks'));
  return onSnapshot(q, (snapshot) => {
    const tasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task))
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    callback(tasks);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'tasks');
  });
};

export const createTask = async (taskData: Partial<Task>) => {
  try {
    const docRef = await addDoc(collection(db, 'tasks'), {
      ...taskData,
      createdAt: new Date().toISOString(),
      status: taskData.status || 'PENDING',
      logs: [{
        id: Date.now().toString(),
        action: 'Task Created',
        timestamp: new Date().toISOString(),
        user: auth.currentUser?.displayName || 'System'
      }]
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'tasks');
  }
};

export const updateTask = async (taskId: string, updates: Partial<Task>) => {
  try {
    const taskRef = doc(db, 'tasks', taskId);
    
    // Auto-complete logic
    let finalUpdates = { ...updates };
    if (updates.progress === 100 || updates.status === 'COMPLETED') {
      finalUpdates.status = 'COMPLETED';
      finalUpdates.progress = 100;
      if (!updates.completedAt) {
        finalUpdates.completedAt = new Date().toISOString();
      }
    }

    await updateDoc(taskRef, {
      ...finalUpdates,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
};

export const deleteTask = async (taskId: string) => {
  try {
    // Note: We don't have a deleteDoc import yet, let's add it or use a different way
    // Actually, in Phase 4 of rules, delete was allowed for admins.
    // I'll add the import and use it.
    await deleteDoc(doc(db, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tasks/${taskId}`);
  }
};

export const deleteUser = async (userId: string) => {
  try {
    await deleteDoc(doc(db, 'users', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}`);
  }
};

export const createNotification = async (notif: Partial<Notification>) => {
  try {
    await addDoc(collection(db, 'notifications'), {
      ...notif,
      timestamp: new Date().toISOString(),
      read: false
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
};

export const deleteNotifications = async (userId: string) => {
  try {
    const q = query(collection(db, 'notifications'), where('userId', '==', userId));
    const snapshot = await getDocs(q);
    // Firestore doesn't have "delete all" in one call efficiently, but we can loop
    // For small amounts, this is fine.
    const batch = snapshot.docs.map(d => deleteDoc(d.ref));
    await Promise.all(batch);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'notifications');
  }
};

export const getNotifications = (userId: string, callback: (notifications: Notification[]) => void) => {
  if (!userId) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'notifications'), 
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(q, (snapshot) => {
    const notifs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Notification))
      .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
    callback(notifs);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  });
};

export const markNotificationRead = async (id: string) => {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
};
