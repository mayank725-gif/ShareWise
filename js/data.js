/**
 * Data Storage & State Management for ShareWise - Group Expense Sharing Platform
 * Connects to Firebase Cloud Firestore (sharewise-c1695) with LocalStorage fallback & offline cache.
 */

// Web app Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyC0ZXGQqqB0tHmnYBN7KgBDdT3iXZ_t91o",
  authDomain: "sharewise-c1695.firebaseapp.com",
  projectId: "sharewise-c1695",
  storageBucket: "sharewise-c1695.firebasestorage.app",
  messagingSenderId: "243078944686",
  appId: "1:243078944686:web:08e7cf1a5c2d6ef3fd1a3f"
};

const STORAGE_KEYS = {
  USERS: 'sharewise_users',
  CURRENT_USER: 'sharewise_current_user',
  GROUPS: 'sharewise_groups',
  CATEGORIES: 'sharewise_categories',
  EXPENSES: 'sharewise_expenses',
  CHAT_MESSAGES: 'sharewise_chats',
  FLAGS: 'sharewise_flags',
  AUDIT_LOGS: 'sharewise_audit_logs',
  EMAIL_LOGS: 'sharewise_email_dispatch_logs',
  THEME: 'sharewise_theme',
  SELECTED_GROUP: 'sharewise_selected_group_id'
};

const FIRESTORE_COLLECTIONS = {
  USERS: 'users',
  GROUPS: 'groups',
  EXPENSES: 'expenses',
  CHATS: 'chats',
  AUDIT_LOGS: 'audit_logs',
  EMAIL_LOGS: 'email_logs'
};

// Default expense categories with icons and color classes
const INITIAL_CATEGORIES = [
  { id: 'cat_food', name: 'Food & Dining', icon: 'fa-utensils', color: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border-amber-300' },
  { id: 'cat_travel', name: 'Travel & Trips', icon: 'fa-plane-departure', color: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400 border-blue-300' },
  { id: 'cat_rent', name: 'Rent & Living', icon: 'fa-house-chimney', color: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-400 border-purple-300' },
  { id: 'cat_groceries', name: 'Groceries', icon: 'fa-basket-shopping', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-300' },
  { id: 'cat_tech', name: 'Tech & Electronics', icon: 'fa-laptop-code', color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border-indigo-300' },
  { id: 'cat_entertainment', name: 'Entertainment', icon: 'fa-film', color: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border-rose-300' },
  { id: 'cat_utilities', name: 'Utilities & Bills', icon: 'fa-bolt', color: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-400 border-cyan-300' },
  { id: 'cat_settlement', name: 'UPI Settlement', icon: 'fa-handshake', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-400' }
];

// Completely clean initial states: NO stranger users, NO fake groups, NO demo expenses
const INITIAL_USERS = [];
const INITIAL_GROUPS = [];
const INITIAL_EXPENSES = [];
const INITIAL_CHATS = [];
const INITIAL_AUDIT_LOGS = [];

class DataStore {
  static firebaseApp = null;
  static firestore = null;
  static isCloudConnected = false;

  static get(key, defaultValue) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : defaultValue;
    } catch (e) {
      console.error(`Error reading ${key} from localStorage:`, e);
      return defaultValue;
    }
  }

  static set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error(`Error writing ${key} to localStorage:`, e);
    }
  }

  static initialize() {
    // Clean migration & Privacy Enforcement: purge stale local cache to prevent data exposure
    const STORAGE_VERSION = 'sharewise_secure_v2';
    if (localStorage.getItem('sharewise_storage_ver') !== STORAGE_VERSION) {
      localStorage.removeItem(STORAGE_KEYS.USERS);
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      localStorage.removeItem(STORAGE_KEYS.GROUPS);
      localStorage.removeItem(STORAGE_KEYS.EXPENSES);
      localStorage.removeItem(STORAGE_KEYS.CHAT_MESSAGES);
      localStorage.removeItem(STORAGE_KEYS.SELECTED_GROUP);
      localStorage.removeItem(STORAGE_KEYS.AUDIT_LOGS);
      localStorage.removeItem(STORAGE_KEYS.EMAIL_LOGS);
      localStorage.setItem('sharewise_storage_ver', STORAGE_VERSION);
    }

    if (localStorage.getItem(STORAGE_KEYS.USERS) === null) {
      this.set(STORAGE_KEYS.USERS, INITIAL_USERS);
    }
    if (localStorage.getItem(STORAGE_KEYS.CURRENT_USER) === null) {
      this.set(STORAGE_KEYS.CURRENT_USER, null);
    }
    if (localStorage.getItem(STORAGE_KEYS.GROUPS) === null) {
      this.set(STORAGE_KEYS.GROUPS, INITIAL_GROUPS);
    }
    if (localStorage.getItem(STORAGE_KEYS.CATEGORIES) === null) {
      this.set(STORAGE_KEYS.CATEGORIES, INITIAL_CATEGORIES);
    }
    if (localStorage.getItem(STORAGE_KEYS.EXPENSES) === null) {
      this.set(STORAGE_KEYS.EXPENSES, INITIAL_EXPENSES);
    }
    if (localStorage.getItem(STORAGE_KEYS.CHAT_MESSAGES) === null) {
      this.set(STORAGE_KEYS.CHAT_MESSAGES, INITIAL_CHATS);
    }
    if (localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS) === null) {
      this.set(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
    }

    this.initFirebase();
  }

  static initFirebase() {
    if (typeof firebase === 'undefined') {
      console.warn("Firebase SDK script not loaded. Operating in LocalStorage mode.");
      this.updateStatusBadge('offline', 'Local Storage Mode');
      return;
    }

    try {
      if (!firebase.apps.length) {
        this.firebaseApp = firebase.initializeApp(firebaseConfig);
      } else {
        this.firebaseApp = firebase.app();
      }
      this.firestore = firebase.firestore();
      if (firebase.auth) {
        this.auth = firebase.auth();
        try {
          this.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
        } catch (persErr) {
          console.warn("Auth persistence notice:", persErr);
        }
      }
      console.log("Firebase & Firebase Auth initialized successfully for sharewise-c1695");
      this.updateStatusBadge('connecting', 'Connecting Firestore...');
    } catch (e) {
      console.error("Firebase initialization failed:", e);
      this.lastSyncError = e;
      this.updateStatusBadge('error', 'Firebase Init Error');
    }
  }

  static updateStatusBadge(status, text) {
    const statusTextEl = document.getElementById('firebase-status-text');
    const statusDotEl = document.getElementById('firebase-status-dot');

    if (statusTextEl) statusTextEl.textContent = text;
    if (statusDotEl) {
      if (status === 'connected') {
        statusDotEl.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
      } else if (status === 'connecting') {
        statusDotEl.className = 'w-2 h-2 rounded-full bg-amber-500 animate-ping';
      } else if (status === 'error' || status === 'offline') {
        statusDotEl.className = 'w-2 h-2 rounded-full bg-rose-500';
      }
    }
  }

  static activeListeners = [];
  static chatListeners = [];

  static clearChatListeners() {
    if (Array.isArray(this.chatListeners)) {
      this.chatListeners.forEach(unsub => {
        try {
          if (typeof unsub === 'function') unsub();
        } catch (e) {}
      });
    }
    this.chatListeners = [];
  }

  static clearListeners() {
    this.clearChatListeners();
    if (Array.isArray(this.activeListeners)) {
      this.activeListeners.forEach(unsub => {
        try {
          if (typeof unsub === 'function') unsub();
        } catch (e) {}
      });
    }
    this.activeListeners = [];
  }

  static clearUnauthenticatedCache() {
    // Zero Data Leak: Wipe any stranger users, groups, and expenses from local storage
    localStorage.removeItem(STORAGE_KEYS.USERS);
    localStorage.removeItem(STORAGE_KEYS.GROUPS);
    localStorage.removeItem(STORAGE_KEYS.EXPENSES);
    localStorage.removeItem(STORAGE_KEYS.CHAT_MESSAGES);
    localStorage.removeItem(STORAGE_KEYS.AUDIT_LOGS);
    if (typeof AppState !== 'undefined') {
      AppState.users = [];
      AppState.groups = [];
      AppState.expenses = [];
      AppState.chats = [];
      AppState.auditLogs = [];
    }
  }

  static upsertUserToState(userData) {
    if (!userData || !userData.id || typeof AppState === 'undefined') return;
    if (!Array.isArray(AppState.users)) AppState.users = [];
    const idx = AppState.users.findIndex(u => u.id === userData.id);
    if (idx >= 0) {
      AppState.users[idx] = { ...AppState.users[idx], ...userData };
    } else {
      AppState.users.push(userData);
    }
    this.set(STORAGE_KEYS.USERS, AppState.users);
  }

  /**
   * Scoped Realtime Firestore Synchronization for Regular App Users
   * STRICT PRIVACY: Only synchronizes data belonging to the authenticated user and their active groups.
   * Never leaks global platform user directory or stranger groups to the browser!
   */
  static syncWithFirestore(onUpdateCallback) {
    if (!this.firestore) this.initFirebase();
    if (!this.firestore) return;

    this.clearListeners();

    // PRIVACY ENFORCEMENT: Never sync or dump data to unauthenticated visitors!
    const currentUser = typeof AppState !== 'undefined' ? AppState.currentUser : null;
    if (!currentUser || !currentUser.id) {
      this.clearUnauthenticatedCache();
      this.isCloudConnected = true;
      this.updateStatusBadge('connected', 'Cloud Ready');
      return;
    }

    // Always ensure current user's profile is in AppState.users
    this.upsertUserToState(currentUser);

    try {
      // 1. Scoped User Profile: Listen ONLY to current user's own profile document
      const unsubUser = this.firestore.collection(FIRESTORE_COLLECTIONS.USERS)
        .doc(String(currentUser.id))
        .onSnapshot((doc) => {
          if (doc.exists) {
            const uData = doc.data() || {};
            if (!uData.id) uData.id = doc.id;
            if (typeof AppState !== 'undefined' && AppState.currentUser) {
              AppState.currentUser = { ...AppState.currentUser, ...uData };
              this.set(STORAGE_KEYS.CURRENT_USER, AppState.currentUser);
              this.upsertUserToState(AppState.currentUser);
              if (onUpdateCallback) onUpdateCallback('currentUser');
            }
          }
        }, (err) => console.warn("User profile sync notice:", err.message));
      this.activeListeners.push(unsubUser);

      // 2. Scoped Groups: Listen ONLY to groups where currentUser is an explicit member
      const unsubGroups = this.firestore.collection(FIRESTORE_COLLECTIONS.GROUPS)
        .where('members', 'array-contains', currentUser.id)
        .onSnapshot((snapshot) => {
          const myGroups = [];
          const neededUserIds = new Set([currentUser.id]);

          snapshot.forEach(doc => {
            const g = doc.data() || {};
            if (!g.id) g.id = doc.id;
            myGroups.push(g);
            (g.members || []).forEach(mId => neededUserIds.add(mId));
          });

          if (typeof AppState !== 'undefined') {
            AppState.groups = myGroups;
            this.set(STORAGE_KEYS.GROUPS, myGroups);

            // Fetch member profiles strictly for members in my groups
            this.fetchGroupMembers(Array.from(neededUserIds), onUpdateCallback);

            // Scoped Expenses for my groups
            const groupIds = myGroups.map(g => g.id);
            this.syncScopedExpenses(groupIds, onUpdateCallback);

            if (onUpdateCallback) onUpdateCallback('groups');
          }
        }, (err) => console.warn("Scoped groups sync notice:", err.message));
      this.activeListeners.push(unsubGroups);

      // 3. Scoped Chats: Listen to messages for current active group
      if (typeof AppState !== 'undefined' && AppState.selectedGroupId) {
        this.syncGroupChats(AppState.selectedGroupId, onUpdateCallback);
      }

      this.isCloudConnected = true;
      this.updateStatusBadge('connected', 'Firestore Live');
    } catch (e) {
      console.warn("Firestore scoped sync error:", e);
      this.lastSyncError = e;
      if (e.code === 'permission-denied') {
        this.isCloudConnected = false;
        this.updateStatusBadge('error', 'Rules Needed in Console');
      }
    }
  }

  static async fetchGroupMembers(memberIds, onUpdateCallback) {
    if (!this.firestore || !Array.isArray(memberIds) || memberIds.length === 0) return;
    try {
      const promises = memberIds.map(async (mId) => {
        try {
          const doc = await this.firestore.collection(FIRESTORE_COLLECTIONS.USERS).doc(String(mId)).get();
          if (doc.exists) {
            const data = doc.data() || {};
            if (!data.id) data.id = doc.id;
            this.upsertUserToState(data);
          }
        } catch (e) {}
      });
      await Promise.all(promises);
      if (onUpdateCallback) onUpdateCallback('users');
    } catch (e) {
      console.warn("Failed fetching group members:", e);
    }
  }

  static syncScopedExpenses(groupIds, onUpdateCallback) {
    if (!this.firestore) return;
    if (!Array.isArray(groupIds) || groupIds.length === 0) {
      if (typeof AppState !== 'undefined') {
        AppState.expenses = [];
        this.set(STORAGE_KEYS.EXPENSES, []);
        if (onUpdateCallback) onUpdateCallback('expenses');
      }
      return;
    }

    const chunks = [];
    for (let i = 0; i < groupIds.length; i += 30) {
      chunks.push(groupIds.slice(i, i + 30));
    }

    chunks.forEach(chunk => {
      const unsubExp = this.firestore.collection(FIRESTORE_COLLECTIONS.EXPENSES)
        .where('groupId', 'in', chunk)
        .onSnapshot((snapshot) => {
          const expenses = [];
          snapshot.forEach(doc => {
            const exp = doc.data() || {};
            if (!exp.id) exp.id = doc.id;
            expenses.push(exp);
          });

          if (typeof AppState !== 'undefined') {
            AppState.expenses = expenses;
            this.set(STORAGE_KEYS.EXPENSES, expenses);
            if (onUpdateCallback) onUpdateCallback('expenses');
          }
        }, (err) => console.warn("Scoped expenses sync notice:", err.message));
      this.activeListeners.push(unsubExp);
    });
  }

  static syncGroupChats(groupId, onUpdateCallback) {
    if (!this.firestore || !groupId) return;
    this.clearChatListeners();
    const unsubChats = this.firestore.collection(FIRESTORE_COLLECTIONS.CHATS)
      .where('groupId', '==', groupId)
      .onSnapshot((snapshot) => {
        const chats = [];
        snapshot.forEach(doc => {
          const c = doc.data() || {};
          if (!c.id) c.id = doc.id;
          chats.push(c);
        });
        chats.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));

        if (typeof AppState !== 'undefined') {
          AppState.chats = chats;
          this.set(STORAGE_KEYS.CHAT_MESSAGES, chats);
          if (onUpdateCallback) onUpdateCallback('chats');
        }
      }, (err) => console.warn("Scoped chats sync notice:", err.message));
    this.chatListeners.push(unsubChats);
  }

  static async findGroupByInviteKey(rawCode) {
    if (!this.firestore || !rawCode) return null;
    const cleanCode = String(rawCode).trim().toUpperCase();
    try {
      let snap = await this.firestore.collection(FIRESTORE_COLLECTIONS.GROUPS)
        .where('inviteCode', '==', cleanCode)
        .limit(1)
        .get();
      if (snap.empty) {
        snap = await this.firestore.collection(FIRESTORE_COLLECTIONS.GROUPS)
          .where('inviteKey', '==', cleanCode)
          .limit(1)
          .get();
      }
      if (!snap.empty) {
        const doc = snap.docs[0];
        const grp = doc.data() || {};
        if (!grp.id) grp.id = doc.id;
        return grp;
      }
    } catch (e) {
      console.warn('Invite key lookup notice:', e.message);
    }
    return null;
  }

  static async findUserByEmail(rawEmail) {
    if (!this.firestore || !rawEmail) return null;
    const trimmed = String(rawEmail).trim();
    const lower = trimmed.toLowerCase();
    const candidates = trimmed === lower ? [lower] : [lower, trimmed];
    for (const candidate of candidates) {
      try {
        const snap = await this.firestore.collection(FIRESTORE_COLLECTIONS.USERS)
          .where('email', '==', candidate)
          .limit(1)
          .get();
        if (!snap.empty) {
          const userData = snap.docs[0].data() || {};
          if (!userData.id) userData.id = snap.docs[0].id;
          this.upsertUserToState(userData);
          return userData;
        }
      } catch (e) {
        console.warn('User email lookup notice:', e.message);
      }
    }
    return null;
  }

  /**
   * Admin-Only Realtime Sync: Called STRICTLY AFTER Master Passcode is verified!
   */
  static syncAdminFirestore(onUpdateCallback) {
    if (!this.firestore) this.initFirebase();
    if (!this.firestore) return;

    this.clearListeners();

    try {
      this.listenToCollection(FIRESTORE_COLLECTIONS.USERS, STORAGE_KEYS.USERS, (items) => {
        if (typeof AppState !== 'undefined') {
          AppState.users = items;
          this.set(STORAGE_KEYS.USERS, items);
          if (onUpdateCallback) onUpdateCallback('users');
        }
      });
      this.listenToCollection(FIRESTORE_COLLECTIONS.GROUPS, STORAGE_KEYS.GROUPS, (items) => {
        if (typeof AppState !== 'undefined') {
          AppState.groups = items;
          this.set(STORAGE_KEYS.GROUPS, items);
          if (onUpdateCallback) onUpdateCallback('groups');
        }
      });
      this.listenToCollection(FIRESTORE_COLLECTIONS.EXPENSES, STORAGE_KEYS.EXPENSES, (items) => {
        if (typeof AppState !== 'undefined') {
          AppState.expenses = items;
          this.set(STORAGE_KEYS.EXPENSES, items);
          if (onUpdateCallback) onUpdateCallback('expenses');
        }
      });
      this.listenToCollection(FIRESTORE_COLLECTIONS.CHATS, STORAGE_KEYS.CHAT_MESSAGES, (items) => {
        if (typeof AppState !== 'undefined') {
          AppState.chats = items;
          this.set(STORAGE_KEYS.CHAT_MESSAGES, items);
          if (onUpdateCallback) onUpdateCallback('chats');
        }
      });
      this.listenToCollection(FIRESTORE_COLLECTIONS.AUDIT_LOGS, STORAGE_KEYS.AUDIT_LOGS, (items) => {
        if (typeof AppState !== 'undefined') {
          AppState.auditLogs = items;
          this.set(STORAGE_KEYS.AUDIT_LOGS, items);
          if (onUpdateCallback) onUpdateCallback('audit_logs');
        }
      });
      this.isCloudConnected = true;
      this.updateStatusBadge('connected', 'Firestore Live');
    } catch (e) {
      console.warn("Admin Firestore sync error:", e);
      this.lastSyncError = e;
    }
  }

  static listenToCollection(colName, localKey, onData) {
    if (!this.firestore) return;

    const unsub = this.firestore.collection(colName).onSnapshot((snapshot) => {
      const items = [];
      snapshot.forEach(doc => {
        const d = doc.data() || {};
        if (!d.id) d.id = doc.id;
        items.push(d);
      });

      onData(items);
      this.set(localKey, items);
      this.isCloudConnected = true;
      this.updateStatusBadge('connected', 'Firestore Live');
    }, (error) => {
      console.warn(`Firestore listener notice on ${colName}:`, error.message);
      this.lastSyncError = error;
      if (error.code === 'permission-denied') {
        this.isCloudConnected = false;
        this.updateStatusBadge('error', 'Rules Needed in Console');
      } else {
        this.updateStatusBadge('offline', 'Offline Mode');
      }
    });
    this.activeListeners.push(unsub);
  }

  static async saveDocument(colName, docId, data) {
    if (!this.firestore) this.initFirebase();
    if (!this.firestore) return false;
    try {
      await this.firestore.collection(colName).doc(String(docId)).set(data, { merge: true });
      this.isCloudConnected = true;
      this.updateStatusBadge('connected', 'Firestore Live');
      return true;
    } catch (e) {
      console.warn(`Failed writing document ${docId} to ${colName}:`, e.message);
      this.lastSyncError = e;
      if (e.code === 'permission-denied') {
        this.isCloudConnected = false;
        this.updateStatusBadge('error', 'Rules Needed in Console');
      }
      return false;
    }
  }

  static async saveToFirestore(colName, item) {
    if (!item || !item.id) return false;
    return await this.saveDocument(colName, item.id, item);
  }

  static async deleteDocument(colName, docId) {
    if (!this.firestore) this.initFirebase();
    if (!this.firestore) return false;
    try {
      await this.firestore.collection(colName).doc(String(docId)).delete();
      this.isCloudConnected = true;
      return true;
    } catch (e) {
      console.warn(`Failed deleting document ${docId} from ${colName}:`, e.message);
      this.lastSyncError = e;
      return false;
    }
  }

  static async deleteFromFirestore(colName, id) {
    return await this.deleteDocument(colName, id);
  }

  /**
   * Direct Cloud Pull: Fetches all remote Firestore documents and populates AppState
   */
  static async pullAllFromCloud() {
    if (!this.firestore) this.initFirebase();
    if (!this.firestore) throw new Error("Firebase SDK is not available.");

    const stats = { users: 0, groups: 0, expenses: 0, chats: 0 };

    const fetchCol = async (colName) => {
      const snap = await this.firestore.collection(colName).get();
      const docs = [];
      snap.forEach(doc => {
        const d = doc.data() || {};
        if (!d.id) d.id = doc.id;
        docs.push(d);
      });
      return docs;
    };

    const [cloudUsers, cloudGroups, cloudExpenses, cloudChats] = await Promise.all([
      fetchCol(FIRESTORE_COLLECTIONS.USERS).catch(e => { console.warn('Users pull error:', e); return null; }),
      fetchCol(FIRESTORE_COLLECTIONS.GROUPS).catch(e => { console.warn('Groups pull error:', e); return null; }),
      fetchCol(FIRESTORE_COLLECTIONS.EXPENSES).catch(e => { console.warn('Expenses pull error:', e); return null; }),
      fetchCol(FIRESTORE_COLLECTIONS.CHATS).catch(e => { console.warn('Chats pull error:', e); return null; })
    ]);

    if (cloudUsers) {
      AppState.users = cloudUsers;
      this.set(STORAGE_KEYS.USERS, cloudUsers);
      stats.users = cloudUsers.length;
    }
    if (cloudGroups) {
      AppState.groups = cloudGroups;
      this.set(STORAGE_KEYS.GROUPS, cloudGroups);
      stats.groups = cloudGroups.length;
    }
    if (cloudExpenses) {
      AppState.expenses = cloudExpenses;
      this.set(STORAGE_KEYS.EXPENSES, cloudExpenses);
      stats.expenses = cloudExpenses.length;
    }
    if (cloudChats) {
      AppState.chats = cloudChats;
      this.set(STORAGE_KEYS.CHAT_MESSAGES, cloudChats);
      stats.chats = cloudChats.length;
    }

    this.isCloudConnected = true;
    this.updateStatusBadge('connected', 'Firestore Live');
    return stats;
  }

  /**
   * Direct Cloud Push: Pushes all local documents into Firebase Cloud Firestore
   */
  static async pushAllToCloud() {
    if (!this.firestore) this.initFirebase();
    if (!this.firestore) throw new Error("Firebase SDK is not available.");

    const stats = { users: 0, groups: 0, expenses: 0, chats: 0, failed: 0 };

    const users = AppState.users || [];
    for (const u of users) {
      if (u && u.id) {
        const ok = await this.saveToFirestore(FIRESTORE_COLLECTIONS.USERS, u);
        if (ok) stats.users++; else stats.failed++;
      }
    }

    const groups = AppState.groups || [];
    for (const g of groups) {
      if (g && g.id) {
        const ok = await this.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, g);
        if (ok) stats.groups++; else stats.failed++;
      }
    }

    const expenses = AppState.expenses || [];
    for (const e of expenses) {
      if (e && e.id) {
        const ok = await this.saveToFirestore(FIRESTORE_COLLECTIONS.EXPENSES, e);
        if (ok) stats.expenses++; else stats.failed++;
      }
    }

    const chats = AppState.chats || [];
    for (const c of chats) {
      if (c && c.id) {
        const ok = await this.saveToFirestore(FIRESTORE_COLLECTIONS.CHATS, c);
        if (ok) stats.chats++; else stats.failed++;
      }
    }

    this.isCloudConnected = true;
    this.updateStatusBadge('connected', 'Firestore Live');
    return stats;
  }

  /**
   * Purge a collection entirely from Firestore
   */
  static async purgeCloudCollection(colName) {
    if (!this.firestore) this.initFirebase();
    if (!this.firestore) return 0;
    try {
      const snap = await this.firestore.collection(colName).get();
      const batch = this.firestore.batch();
      let count = 0;
      snap.forEach(doc => {
        batch.delete(doc.ref);
        count++;
      });
      if (count > 0) {
        await batch.commit();
      }
      return count;
    } catch (e) {
      console.warn(`Error purging ${colName} from cloud:`, e);
      return 0;
    }
  }

  static resetToDefault() {
    Object.values(STORAGE_KEYS).forEach(k => localStorage.removeItem(k));
    this.initialize();
  }
}

DataStore.initialize();
