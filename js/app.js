// Group Selection Global Alias
window.handleSelectGroupFromGate = function(groupId) {
  if (typeof selectGroup === 'function') {
    selectGroup(groupId);
  }
};

function escapeHTML(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isGroupAdmin(group, user) {
  if (!group || !user) return false;
  if (!Array.isArray(group.admins) || group.admins.length === 0) {
    return !group.createdBy || group.createdBy === user.id;
  }
  return group.admins.includes(user.id) || group.createdBy === user.id;
}
/**
 * ShareWise - Group Expense Sharing Platform
 * Main Application Logic
 * 
 * Features:
 * - Dynamic UPI QR code generator for settlements + UPI ID management
 * - Advanced split modes: Equal (Half-Half), Exact (₹), Percent (%), Shares
 * - WhatsApp "Debt Reminder" nudge with pre-filled text
 * - Monthly group budget limit & color-coded progress bar (<60% green, 60-85% amber, >85% red)
 * - "Who Pays Next?" Smart Decision Roulette Wheel
 * - Smart Receipt Scanner (Client-side OCR simulator)
 * - Direct Google Sign-In with automatic profile creation & UPI redirect
 * - Group Gate: Strictly shows only groups in which the user is added
 * - Group Member Management: Add via Invite Key/Link, modify roles, remove members
 * - Real local timestamps throughout the application
 * - Proper settlement ledger math (received payment immediately reflects on receiver dashboard)
 * - Strict single-group expense recording (no confusing multi-group dropdown)
 * - Clear Half-Half / per-person split display on expense cards
 * - Automated email dispatch simulation with dynamic payment URLs
 * - Fully responsive, mobile-first design with bottom navigation
 */

// Global Application State
const AppState = {
  currentUser: null,
  users: [],
  groups: [],
  categories: [],
  expenses: [],
  chats: [],
  auditLogs: [],
  activeTab: 'dashboard', // 'group_gate' | 'dashboard' | 'expenses' | 'chat' | 'admin'
  selectedGroupId: null,  // Locked active group ID
  splitMode: 'equal',     // 'equal' | 'exact' | 'percent' | 'shares'
  customSplits: {},       // { [userId]: number }
  isDarkMode: false,
  charts: {},
  searchQuery: '',
  filterCategory: 'all',
  sortBy: 'date-desc',
  showCertaintyDetails: false,
  uncheckedSplitMembers: []
};

// =============================================================================
// PROCEDURAL WEB AUDIO SYNTHESIZER (Safar-AI Sensory Feedback Trick 5)
// =============================================================================
const SoundFX = {
  ctx: null,
  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },
  playChime() {
    try {
      const ctx = this.init(); if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(659.25, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.6);
    } catch(e) {}
  },
  playClick() {
    try {
      const ctx = this.init(); if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.04);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.05);
    } catch(e) {}
  },
  playSuccess() {
    try {
      const ctx = this.init(); if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.05, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.4);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now + i * 0.08); osc.stop(now + i * 0.08 + 0.4);
      });
    } catch(e) {}
  }
};

// Toast Notification Utility (Safar-AI Serene Deep Pine & Terracotta Pill Toasts)
function showToast(message, type = 'success', duration = 3000) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  const bgColors = {
    success: 'bg-[#193c34] text-white border border-[#dfe5d5]',
    error: 'bg-[#e11d48] text-white border border-rose-300',
    warning: 'bg-[#f87746] text-white border border-amber-300',
    info: 'bg-[#193c34] text-white border border-[#dfe5d5]'
  };

  const icons = {
    success: 'fa-check-circle text-[#10b981]',
    error: 'fa-circle-xmark text-white',
    warning: 'fa-triangle-exclamation text-white',
    info: 'fa-circle-info text-[#f87746]'
  };

  toast.className = `toast px-5 py-3 rounded-full flex items-center gap-3 text-xs sm:text-sm font-semibold transition-all duration-300 transform translate-y-2 opacity-0 shadow-lg ${bgColors[type] || bgColors.info}`;
  toast.innerHTML = `
    <i class="fa-solid ${icons[type] || icons.info} text-base shrink-0"></i>
    <span class="tracking-tight">${escapeHTML(message)}</span>
  `;

  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  });

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// Format Currency in Indian Rupee format
function formatCurrency(amount, currency = '₹') {
  return `${currency}${Number(amount || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0
  })}`;
}

// Format Real Local Time (replaces wrong/static relative times)
function formatRealTime(timestamp) {
  if (!timestamp) return 'Just now';
  if (typeof timestamp === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(timestamp.trim())) {
    const parts = timestamp.trim().split('-').map(Number);
    const localDate = new Date(parts[0], parts[1] - 1, parts[2]);
    return localDate.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return String(timestamp);
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

// Audit Log Creator
function logAction(action, details) {
  const newLog = {
    id: 'log_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    action,
    details,
    timestamp: new Date().toISOString(),
    userId: AppState.currentUser ? AppState.currentUser.id : 'system'
  };
  AppState.auditLogs.unshift(newLog);
  DataStore.set(STORAGE_KEYS.AUDIT_LOGS, AppState.auditLogs);
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.AUDIT_LOGS, newLog);
  }
}

// App Initialization
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  loadData();
  setupEventListeners();
  handleUrlParameters();
  renderApp();
  initFirebaseAuthListener();
});

// Theme Management (Safar-AI Minimalist Dark & Light Specification)
function initTheme() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME);
  AppState.isDarkMode = savedTheme === 'dark' || (!savedTheme && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  applyTheme();
}

function toggleTheme() {
  AppState.isDarkMode = !AppState.isDarkMode;
  localStorage.setItem(STORAGE_KEYS.THEME, AppState.isDarkMode ? 'dark' : 'light');
  applyTheme();
  if (typeof SoundFX !== 'undefined' && SoundFX.playClick) {
    SoundFX.playClick();
  }
  if (typeof showToast === 'function') {
    showToast(AppState.isDarkMode ? '🌙 Dark theme enabled' : '☀️ Light theme enabled', 'info');
  }
}

function applyTheme() {
  const html = document.documentElement;
  const isDark = AppState.isDarkMode;

  if (isDark) {
    html.classList.add('dark');
    html.classList.remove('light');
  } else {
    html.classList.remove('dark');
    html.classList.add('light');
  }

  // Update all theme toggle icons across desktop header and mobile drawer
  const themeIcons = document.querySelectorAll('#theme-toggle-icon, #theme-toggle-icon-mobile, .theme-toggle-icon');
  themeIcons.forEach(icon => {
    if (isDark) {
      icon.className = 'fa-solid fa-sun text-[#f87746] text-xs';
    } else {
      icon.className = 'fa-solid fa-moon text-[#193c34] text-xs';
    }
  });

  const mobileLabel = document.getElementById('theme-toggle-label-mobile');
  if (mobileLabel) {
    mobileLabel.textContent = isDark ? 'Light Mode' : 'Dark Mode';
  }

  const headerBtn = document.getElementById('theme-toggle-header-btn');
  if (headerBtn) {
    headerBtn.title = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';
  }

  // Update meta theme-color for browser status bar
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', isDark ? '#0c1613' : '#fafaf6');
  }

  // Re-render chart if on dashboard tab
  if (AppState.activeTab === 'dashboard' && AppState.selectedGroupId) {
    setTimeout(renderDashboardCharts, 50);
  }

  // Re-draw roulette wheel if modal is open
  const rouletteModal = document.getElementById('modal-roulette');
  if (rouletteModal && !rouletteModal.classList.contains('hidden') && typeof drawRouletteWheel === 'function') {
    drawRouletteWheel(window.rouletteCurrentAngle || 0);
  }
}

// Load Data from LocalStorage & Connect Realtime Cloud Firestore
function loadData() {
  DataStore.initialize();
  AppState.currentUser = DataStore.get(STORAGE_KEYS.CURRENT_USER, null);
  AppState.categories = DataStore.get(STORAGE_KEYS.CATEGORIES, INITIAL_CATEGORIES);

  if (!AppState.currentUser) {
    // Zero Data Leak: If no authenticated session, purge any stranger data
    DataStore.clearUnauthenticatedCache();
    AppState.selectedGroupId = null;
    AppState.activeTab = 'group_gate';
    return;
  }

  AppState.users = DataStore.get(STORAGE_KEYS.USERS, [AppState.currentUser]);
  AppState.groups = DataStore.get(STORAGE_KEYS.GROUPS, INITIAL_GROUPS);
  AppState.expenses = DataStore.get(STORAGE_KEYS.EXPENSES, INITIAL_EXPENSES);
  AppState.chats = DataStore.get(STORAGE_KEYS.CHAT_MESSAGES, INITIAL_CHATS);
  AppState.auditLogs = DataStore.get(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);

  // Restore active group if user is a member of it
  const savedGroupId = DataStore.get(STORAGE_KEYS.SELECTED_GROUP, null);
  if (savedGroupId && AppState.currentUser) {
    const grp = AppState.groups.find(g => g.id === savedGroupId);
    if (grp && grp.members && grp.members.includes(AppState.currentUser.id)) {
      AppState.selectedGroupId = savedGroupId;
      AppState.activeTab = 'dashboard';
    } else {
      AppState.selectedGroupId = null;
      AppState.activeTab = 'group_gate';
    }
  } else {
    AppState.selectedGroupId = null;
    AppState.activeTab = 'group_gate';
  }

  // Connect Scoped Firebase realtime sync
  DataStore.syncWithFirestore((col) => {
    if (col === 'expenses' || col === 'groups' || col === 'users' || col === 'chats' || col === 'currentUser') {
      renderApp();
    }
  });
}

function saveData(key) {
  if (key === 'expenses') DataStore.set(STORAGE_KEYS.EXPENSES, AppState.expenses);
  if (key === 'users') DataStore.set(STORAGE_KEYS.USERS, AppState.users);
  if (key === 'currentUser') DataStore.set(STORAGE_KEYS.CURRENT_USER, AppState.currentUser);
  if (key === 'groups') DataStore.set(STORAGE_KEYS.GROUPS, AppState.groups);
  if (key === 'chats') DataStore.set(STORAGE_KEYS.CHAT_MESSAGES, AppState.chats);
  if (key === 'selectedGroup') DataStore.set(STORAGE_KEYS.SELECTED_GROUP, AppState.selectedGroupId);
}

// Handle URL query parameters (Direct Invite Link, Payment URL)
function handleUrlParameters() {
  try {
    const params = new URLSearchParams(window.location.search);
    const joinCode = params.get('join');
    const groupId = params.get('group');
    const payExpenseId = params.get('payExpense') || params.get('pay');
    const payAmount = params.get('amount');
    const payTo = params.get('to');

    // 1. Direct Invite Link handler (?join=CODE or pending post-login join)
    const pendingJoin = sessionStorage.getItem('sharewise_pending_join');
    const effectiveJoinCode = joinCode || pendingJoin;
    if (effectiveJoinCode) {
      if (!AppState.currentUser) {
        sessionStorage.setItem('sharewise_pending_join', effectiveJoinCode);
        setTimeout(() => {
          showToast('Sign in to automatically join the invited group.', 'info', 4000);
          openAuthModal();
        }, 300);
        return;
      }
      sessionStorage.removeItem('sharewise_pending_join');
      setTimeout(() => handleJoinWithKey(effectiveJoinCode), 300);
      return;
    }

    // 2. Select Group parameter (?group=ID)
    if (groupId) {
      const targetGroup = AppState.groups.find(g => g.id === groupId);
      if (targetGroup && AppState.currentUser) {
        if (!targetGroup.members.includes(AppState.currentUser.id)) {
          targetGroup.members.push(AppState.currentUser.id);
          saveData('groups');
          DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, targetGroup);
        }
        AppState.selectedGroupId = targetGroup.id;
        AppState.activeTab = 'dashboard';
        saveData('selectedGroup');
      }
    }

    // 3. Dynamic Payment URL handler (?payExpense=ID&amount=X&to=UID)
    if (payExpenseId && payTo) {
      setTimeout(() => {
        openSettleModal(payTo, payAmount);
        showToast('Dynamic payment link activated! Scan UPI QR or tap Pay Now.', 'info', 4000);
      }, 500);
    }

    // 4. Verify Settlement URL handler (?action=verify_settlement&id=EXP_ID)
    const action = params.get('action');
    const settleId = params.get('id');
    if (action === 'verify_settlement' && settleId) {
      setTimeout(() => {
        const exp = AppState.expenses.find(e => e.id === settleId);
        if (exp) {
          if (exp.status === 'confirmed') {
            showToast('This payment has already been verified and settled.', 'info');
          } else if (AppState.currentUser && exp.receiverId === AppState.currentUser.id) {
            showToast(`Payment verification requested for ₹${exp.amount}. Please review and confirm receipt.`, 'warning', 6000);
          }
        }
      }, 600);
    }
  } catch (e) {
    console.warn('URL param parse error:', e);
  }
}

// Global Event Listeners Setup
function setupEventListeners() {
  // Nav Tab clicks
  document.querySelectorAll('.nav-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      if (tab) switchTab(tab);
    });
  });
}

// Main Render Function
function renderApp() {
  updateUserInterfaceHeader();
  renderTabContent();
}

// Update Top Header UI Elements
function updateUserInterfaceHeader() {
  const user = AppState.currentUser;
  const nameEl = document.getElementById('current-user-name');
  const upiBadgeEl = document.getElementById('current-user-upi-badge');
  const avatarEl = document.getElementById('current-user-avatar');
  const groupPill = document.getElementById('header-active-group-pill');
  const groupSelect = document.getElementById('header-group-select');
  const authHeaderText = document.getElementById('auth-header-text');

  if (!user) {
    if (nameEl) nameEl.textContent = 'Guest';
    if (upiBadgeEl) upiBadgeEl.textContent = 'UPI: Not set';
    if (avatarEl) avatarEl.src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80';
    if (authHeaderText) authHeaderText.textContent = 'Login';
    if (groupPill) groupPill.classList.add('hidden');
    updateNavTabButtons();
    return;
  }

  if (nameEl) nameEl.textContent = user.name;
  if (upiBadgeEl) {
    if (user.upiId) {
      upiBadgeEl.textContent = `UPI: ${user.upiId}`;
      upiBadgeEl.className = 'text-[9px] font-mono text-emerald-600 dark:text-emerald-400 truncate max-w-[110px] font-bold';
    } else {
      upiBadgeEl.textContent = 'Add UPI ID →';
      upiBadgeEl.className = 'text-[9px] font-mono text-amber-500 underline truncate max-w-[110px] font-bold';
    }
  }
  if (avatarEl) avatarEl.src = user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.id}`;
  if (authHeaderText) authHeaderText.textContent = 'Sign Out';

  // Populate Header Group Switcher Dropdown (Shows all user groups - Clean Zero Emojis)
  if (groupPill && groupSelect) {
    const myGroups = (AppState.groups || []).filter(g => (g.members || []).includes(user.id));
    if (myGroups.length === 0) {
      groupSelect.innerHTML = `<option value="gate">No Groups Yet</option>`;
      groupPill.classList.remove('hidden');
    } else {
      let optionsHtml = `<option value="gate" ${!AppState.selectedGroupId ? 'selected' : ''}>All Groups</option>`;
      myGroups.forEach(g => {
        const isSel = AppState.selectedGroupId === g.id;
        optionsHtml += `<option value="${g.id}" ${isSel ? 'selected' : ''}>${escapeHTML(g.name)}</option>`;
      });
      groupSelect.innerHTML = optionsHtml;
      groupPill.classList.remove('hidden');
    }
  }

  updateNavTabButtons();

  // Populate Header Group Actions (Leave / Delete Group)
  const actionsContainer = document.getElementById('header-group-actions-container');
  if (actionsContainer) {
    if (AppState.selectedGroupId && user) {
      const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
      if (activeGroup) {
        const isGrpAdmin = isGroupAdmin(activeGroup, user);
        actionsContainer.innerHTML = `
          <button onclick="handleLeaveGroup()" class="flex items-center gap-1.5 px-3 py-1.5 rounded-full font-semibold text-xs text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors shrink-0" title="Leave this group">
            <i class="fa-solid fa-arrow-right-from-bracket text-xs"></i>
            <span>Leave Group</span>
          </button>
          ${isGrpAdmin ? `
            <button onclick="handleDeleteGroup()" class="flex items-center gap-1.5 px-3 py-1.5 rounded-full font-semibold text-xs text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors shrink-0" title="Permanently delete this group (Admin Only)">
              <i class="fa-solid fa-trash-can text-xs"></i>
              <span>Delete Group</span>
            </button>
          ` : ''}
        `;
      } else {
        actionsContainer.innerHTML = '';
      }
    } else {
      actionsContainer.innerHTML = '';
    }
  }
}

// Handler for group selection from header dropdown
function handleHeaderGroupSelectChange(groupId) {
  if (groupId === 'gate') {
    returnToGroupGate();
  } else if (groupId) {
    selectGroup(groupId);
  }
}

// Group Actions Menu Dropdown Controls
function toggleGroupOptionsMenu(e) {
  if (e) {
    e.stopPropagation();
    e.preventDefault();
  }
  const menu = document.getElementById('group-options-menu');
  if (menu) {
    menu.classList.toggle('hidden');
  }
}

function closeGroupOptionsMenu() {
  const menu = document.getElementById('group-options-menu');
  if (menu) {
    menu.classList.add('hidden');
  }
}

// Dismiss group options menu when clicking anywhere outside
document.addEventListener('click', (e) => {
  const menu = document.getElementById('group-options-menu');
  const btn = document.getElementById('group-options-btn');
  if (menu && !menu.classList.contains('hidden')) {
    if (!menu.contains(e.target) && (!btn || !btn.contains(e.target))) {
      menu.classList.add('hidden');
    }
  }
});

// =============================================================================
// MOBILE THREE-LINE (HAMBURGER) DRAWER MENU
// =============================================================================
function toggleMobileMenu() {
  const drawer = document.getElementById('mobile-menu-drawer');
  if (!drawer) return;
  const isClosed = drawer.classList.contains('translate-x-full');
  if (isClosed) {
    openMobileMenu();
  } else {
    closeMobileMenu();
  }
}

function openMobileMenu() {
  const drawer = document.getElementById('mobile-menu-drawer');
  const overlay = document.getElementById('mobile-menu-overlay');
  if (!drawer || !overlay) return;
  renderMobileMenuContent();
  overlay.classList.remove('hidden');
  drawer.classList.remove('translate-x-full');
  document.body.style.overflow = 'hidden';
}

function closeMobileMenu() {
  const drawer = document.getElementById('mobile-menu-drawer');
  const overlay = document.getElementById('mobile-menu-overlay');
  if (!drawer || !overlay) return;
  drawer.classList.add('translate-x-full');
  overlay.classList.add('hidden');
  document.body.style.overflow = '';
}

function renderMobileMenuContent() {
  const container = document.getElementById('mobile-menu-drawer-content');
  if (!container) return;

  const user = AppState.currentUser;
  const activeGroup = AppState.selectedGroupId ? AppState.groups.find(g => g.id === AppState.selectedGroupId) : null;
  const isGrpAdmin = isGroupAdmin(activeGroup, user);
  const myGroups = user ? (AppState.groups || []).filter(g => (g.members || []).includes(user.id)) : [];

  let html = '';

  // 1. User Profile Card
  if (user) {
    html += `
      <div class="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 flex items-center justify-between gap-3 shadow-xs">
        <div class="flex items-center gap-2.5 min-w-0">
          <img src="${user.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'}" class="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-zinc-300 dark:ring-zinc-700" />
          <div class="min-w-0 leading-tight">
            <div class="font-bold text-sm text-zinc-900 dark:text-white truncate">${user.name}</div>
            <div class="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold truncate mt-0.5">${user.upiId ? `UPI: ${user.upiId}` : 'Add UPI ID &rarr;'}</div>
          </div>
        </div>
        <button onclick="closeMobileMenu(); openUserProfileModal();" class="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors" title="Profile">
          <i class="fa-solid fa-gear text-sm"></i>
        </button>
      </div>
    `;
  } else {
    html += `
      <button onclick="closeMobileMenu(); openAuthModal();" class="w-full p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-950 font-bold text-xs shadow-sm flex items-center justify-center gap-2 btn-tactile">
        <i class="fa-solid fa-right-to-bracket"></i>
        <span>Sign In to Access Ledger</span>
      </button>
    `;
  }

  // 2. Active Group or Group Switcher
  if (activeGroup) {
    html += `
      <div class="space-y-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Current Group</span>
          <span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200">
            ${activeGroup.inviteCode || 'CODE'}
          </span>
        </div>
        <div class="font-bold text-sm text-zinc-900 dark:text-white truncate">
          ${activeGroup.name}
        </div>

        <!-- Quick Switch Group Select -->
        ${myGroups.length > 1 ? `
          <div class="pt-1">
            <select onchange="closeMobileMenu(); handleHeaderGroupSelectChange(this.value);" class="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 focus:outline-none">
              ${myGroups.map(g => `<option value="${g.id}" ${g.id === activeGroup.id ? 'selected' : ''}>${g.name}</option>`).join('')}
              <option value="gate">Switch / All Groups</option>
            </select>
          </div>
        ` : ''}

        <!-- Primary Group Actions -->
        <div class="grid grid-cols-2 gap-2 pt-1">
          <button onclick="closeMobileMenu(); openAddExpenseModal();" class="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5 btn-tactile">
            <i class="fa-solid fa-plus text-xs"></i>
            <span>Add Expense</span>
          </button>
          <button onclick="closeMobileMenu(); openSettleModal();" class="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-600/20 btn-tactile">
            <i class="fa-solid fa-handshake text-xs"></i>
            <span>Settle Up</span>
          </button>
        </div>

        <div class="space-y-1 pt-1">
          ${isGrpAdmin ? `
            <button onclick="closeMobileMenu(); openRenameGroupModal('${activeGroup.id}');" class="w-full p-2 rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800 font-semibold text-xs flex items-center gap-2.5 transition-colors">
              <i class="fa-solid fa-pen-to-square text-[#f87746] text-sm w-5 text-center"></i>
              <span>Rename Group</span>
            </button>
          ` : ''}

          <button onclick="closeMobileMenu(); openInviteModal();" class="w-full p-2 rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800 font-semibold text-xs flex items-center gap-2.5 transition-colors">
            <i class="fa-solid fa-user-plus text-emerald-500 text-sm w-5 text-center"></i>
            <span>Invite Members (Share Code)</span>
          </button>

          <button onclick="closeMobileMenu(); openManageMembersModal();" class="w-full p-2 rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800 font-semibold text-xs flex items-center gap-2.5 transition-colors">
            <i class="fa-solid fa-users-gear text-slate-500 text-sm w-5 text-center"></i>
            <span>Manage Group Members</span>
          </button>

          <button onclick="closeMobileMenu(); openRouletteModal();" class="w-full p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 font-semibold text-xs flex items-center gap-2.5 transition-colors">
            <i class="fa-solid fa-dice text-purple-500 text-sm w-5 text-center"></i>
            <span>Who Pays Next? (Roulette)</span>
          </button>
        </div>

        <div class="pt-2 border-t border-slate-200 dark:border-slate-700/60 flex items-center gap-2">
          <button onclick="closeMobileMenu(); handleLeaveGroup();" class="flex-1 p-2 rounded-xl text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors">
            <i class="fa-solid fa-arrow-right-from-bracket text-xs"></i>
            <span>Leave</span>
          </button>
          ${isGrpAdmin ? `
            <button onclick="closeMobileMenu(); handleDeleteGroup();" class="flex-1 p-2 rounded-xl text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors">
              <i class="fa-solid fa-trash-can text-xs"></i>
              <span>Delete</span>
            </button>
          ` : ''}
        </div>
      </div>
    `;
  } else {
    // Group Gate actions
    html += `
      <div class="space-y-2 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800">
        <div class="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">Ledger Directory</div>
        
        <button onclick="closeMobileMenu(); returnToGroupGate();" class="btn-tactile w-full p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white font-bold text-xs flex items-center gap-2.5">
          <i class="fa-solid fa-layer-group text-xs w-5 text-center text-zinc-500"></i>
          <span>Active Ledgers</span>
        </button>

        <button onclick="closeMobileMenu(); openCreateGroupModal();" class="btn-tactile w-full p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs">
          <i class="fa-solid fa-plus text-xs"></i>
          <span>Create New Ledger</span>
        </button>
      </div>
    `;
  }

  // 3. App Tools & Native Install
  html += `
    <div class="space-y-1 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
      <div class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">App Tools</div>

      <button onclick="closeMobileMenu(); triggerPWAInstall();" class="w-full p-2 rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-white dark:hover:bg-slate-800 font-bold text-xs flex items-center gap-2.5 transition-colors">
        <i class="fa-solid fa-download text-sm w-5 text-center"></i>
        <span>Install App on iPhone/Android</span>
      </button>

      <button onclick="closeMobileMenu(); openModal('modal-firebase-guide');" class="w-full p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 font-semibold text-xs flex items-center gap-2.5 transition-colors">
        <i class="fa-solid fa-shield-halved text-indigo-500 text-sm w-5 text-center"></i>
        <span>Bank-Grade Security</span>
      </button>

      ${user ? `
        <button onclick="closeMobileMenu(); handleSignOut();" class="w-full p-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold text-xs flex items-center gap-2.5 transition-colors pt-2 border-t border-slate-200 dark:border-slate-700/60 mt-1">
          <i class="fa-solid fa-right-to-bracket text-sm w-5 text-center"></i>
          <span>Sign Out</span>
        </button>
      ` : ''}
    </div>
  `;

  container.innerHTML = html;
}

function updateNavTabButtons() {
  const navTabs = document.getElementById('header-nav-tabs');
  const isDesktop = window.innerWidth >= 768;
  const activeTab = AppState.selectedGroupId ? AppState.activeTab : 'group_gate';

  if (navTabs) {
    if (AppState.selectedGroupId && isDesktop) {
      navTabs.style.display = 'flex';
      navTabs.className = 'header-desktop-tabs hidden md:flex items-center bg-[#ecf1e8] p-1 rounded-full border border-[#dfe5d5] shrink-0';
      document.querySelectorAll('.nav-tab-btn').forEach(btn => {
        const isTarget = btn.dataset.tab === activeTab;
        if (isTarget) {
          btn.className = 'nav-tab-btn flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all bg-white text-[#193c34] shadow-xs';
        } else {
          btn.className = 'nav-tab-btn flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all text-[#6b7a74] hover:text-[#193c34]';
        }
      });
    } else {
      navTabs.style.display = 'none';
      navTabs.className = 'header-desktop-tabs hidden';
    }
  }

  const mobileNav = document.getElementById('mobile-bottom-nav');
  if (mobileNav) {
    if (AppState.currentUser && AppState.selectedGroupId) {
      mobileNav.classList.remove('hidden');
      mobileNav.classList.add('flex');
    } else {
      mobileNav.classList.add('hidden');
      mobileNav.classList.remove('flex');
    }
    mobileNav.querySelectorAll('.mobile-nav-btn').forEach(btn => {
      const isTarget = btn.dataset.mobileTab === activeTab;
      if (isTarget) {
        btn.className = 'mobile-nav-btn flex flex-col items-center gap-0.5 text-[#193c34] dark:text-white font-bold';
        const icon = btn.querySelector('i');
        if (icon) icon.classList.add('text-[#f87746]');
      } else {
        btn.className = 'mobile-nav-btn flex flex-col items-center gap-0.5 text-zinc-500 dark:text-zinc-400';
        const icon = btn.querySelector('i');
        if (icon) icon.classList.remove('text-[#f87746]');
      }
    });
  }
}

// Tab Switching
function switchTab(tabName) {
  // If no group is selected and trying to view dashboard/expenses/chat, redirect to Group Gate
  if (!AppState.selectedGroupId && ['dashboard', 'expenses', 'chat'].includes(tabName)) {
    AppState.activeTab = 'group_gate';
    updateNavTabButtons();
    renderTabContent();
    return;
  }

  AppState.activeTab = tabName;
  updateNavTabButtons();
  renderTabContent();
}

// Return to Group Selection Gate
function returnToGroupGate() {
  AppState.selectedGroupId = null;
  AppState.activeTab = 'group_gate';
  if (DataStore && DataStore.clearChatListeners) {
    DataStore.clearChatListeners();
  }
  saveData('selectedGroup');
  renderApp();
}

// Select and Enter a Group
function selectGroup(groupId) {
  const targetGroup = AppState.groups.find(g => g.id === groupId);
  if (!targetGroup) return;

  AppState.selectedGroupId = groupId;
  AppState.activeTab = 'dashboard';
  saveData('selectedGroup');
  if (DataStore && DataStore.isCloudConnected && DataStore.syncGroupChats) {
    DataStore.syncGroupChats(groupId, () => renderApp());
  }
  showToast(`Entered "${targetGroup.name}" workspace!`, 'success');
  renderApp();
}

// Render Tab Contents
function renderTabContent() {
  const container = document.getElementById('main-tab-content');
  if (!container) return;

  // If no group selected, always render Group Gate
  if (!AppState.selectedGroupId || AppState.activeTab === 'group_gate') {
    container.innerHTML = getGroupGateHTML();
    return;
  }

  switch (AppState.activeTab) {
    case 'dashboard':
      container.innerHTML = getDashboardHTML();
      setTimeout(renderDashboardCharts, 60);
      break;
    case 'expenses':
      container.innerHTML = getExpensesHTML();
      break;
    case 'chat':
      container.innerHTML = getChatHTML();
      scrollChatToBottom();
      break;
    default:
      container.innerHTML = getDashboardHTML();
      setTimeout(renderDashboardCharts, 60);
  }
}

// =============================================================================
// CALCULATION LOGIC: SPLITWISE LEDGER & PAYMENT SETTLEMENT MATH
// =============================================================================

/**
 * Sorts an expense array so that latest transactions appear on top (newest first).
 */
function sortExpensesLatestFirst(list) {
  if (!Array.isArray(list)) return [];
  const getDayKey = (item) => {
    if (item.date && /^\d{4}-\d{2}-\d{2}$/.test(String(item.date).trim())) {
      return String(item.date).trim();
    }
    const d = new Date(item.createdAt || item.date || 0);
    return isNaN(d.getTime()) ? '1970-01-01' : d.toISOString().split('T')[0];
  };
  return [...list].sort((a, b) => {
    const dayA = getDayKey(a);
    const dayB = getDayKey(b);
    if (dayB !== dayA) return dayB.localeCompare(dayA);
    const tsA = Number(a.timestamp) || new Date(a.createdAt || a.date || 0).getTime() || 0;
    const tsB = Number(b.timestamp) || new Date(b.createdAt || b.date || 0).getTime() || 0;
    if (tsB !== tsA) return tsB - tsA;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });
}

/**
 * Calculates per-member split shares according to split mode (Equal, Exact, Percent, Shares).
 */
function getExpenseSplitShares(exp) {
  const total = Number(exp.amount) || 0;
  const splitUsers = exp.splitBetween || [];
  const shares = {};

  if (!splitUsers || splitUsers.length === 0) return shares;

  const mode = exp.splitMode || 'equal';
  const custom = exp.customSplits || {};

  if (mode === 'exact') {
    splitUsers.forEach(uid => {
      shares[uid] = Number(custom[uid]) || 0;
    });
  } else if (mode === 'percent') {
    splitUsers.forEach(uid => {
      const pct = Number(custom[uid]) || 0;
      shares[uid] = (pct / 100) * total;
    });
  } else if (mode === 'shares') {
    let totalWeights = 0;
    splitUsers.forEach(uid => {
      const raw = custom[uid];
      const w = (raw !== undefined && raw !== null && raw !== '') ? Math.max(0, Number(raw) || 0) : 1;
      totalWeights += w;
    });
    splitUsers.forEach(uid => {
      const raw = custom[uid];
      const weight = (raw !== undefined && raw !== null && raw !== '') ? Math.max(0, Number(raw) || 0) : 1;
      shares[uid] = totalWeights > 0 ? (weight / totalWeights) * total : (total / splitUsers.length);
    });
  } else {
    // Default: Equal (Half-Half)
    const eqShare = total / splitUsers.length;
    splitUsers.forEach(uid => {
      shares[uid] = eqShare;
    });
  }

  return shares;
}

/**
 * Determines whether a user is involved in an expense or settlement.
 * By default, expenses and settlements are private to involved members only.
 * If visibility is 'public', all group members can see it.
 */
function isUserInvolvedInExpense(exp, userId) {
  if (!exp) return false;
  if (exp.visibility === 'public') return true;
  if (!userId) return false;

  // For settlements: involved if payer or receiver
  if (exp.isSettlement || exp.type === 'settlement' || (exp.title && exp.title.startsWith('Payment:'))) {
    const receiverId = exp.receiverId || (exp.splitBetween && exp.splitBetween[0]);
    return exp.payerId === userId || receiverId === userId;
  }

  // For regular expenses: involved if payer or included in split
  if (exp.payerId === userId || exp.paidBy === userId) return true;
  if (Array.isArray(exp.splitBetween) && exp.splitBetween.includes(userId)) return true;

  return false;
}

/**
 * Calculates user balances.
 * IMPORTANT BUG FIX: Settlement payments are NOT ignored!
 * When P pays R to settle ₹400:
 * - P paid money, so P's debt is reduced (+₹400)
 * - R received money, so R's owed amount is satisfied (-₹400)
 * Receiver dashboard immediately updates to reflect received payment!
 */
function calculateUserBalances(groupId = null) {
  if (!AppState.currentUser) {
    return { totalSpentByMe: 0, totalOwedToMe: 0, totalIOwe: 0, netBalance: 0, pairwise: {} };
  }
  const userId = AppState.currentUser.id;
  const targetGroup = groupId || AppState.selectedGroupId;

  const expenses = AppState.expenses.filter(e => {
    if (targetGroup && targetGroup !== 'all' && e.groupId !== targetGroup) return false;
    return true;
  });

  const pairwise = {}; // otherUserId -> net amount (positive = they owe me, negative = I owe them)
  let totalSpentByMe = 0;

  expenses.forEach(exp => {
    const amount = Number(exp.amount) || 0;
    const isSettle = exp.isSettlement || exp.type === 'settlement' || (exp.title && exp.title.startsWith('Payment:'));

    if (isSettle) {
      // REQUIREMENT: Only confirmed/settled payments clear debt!
      // Pending payments must wait for receiver manual confirmation before settling.
      const isConfirmed = exp.status === 'confirmed' || exp.status === 'settled';
      if (isConfirmed) {
        const payerId = exp.payerId;
        const receiverId = exp.receiverId || (exp.splitBetween && exp.splitBetween[0]);

        if (payerId && receiverId) {
          if (payerId === userId) {
            totalSpentByMe += amount;
            // I paid receiverId to settle debt -> my debt to them is reduced (pairwise improves)
            pairwise[receiverId] = (pairwise[receiverId] || 0) + amount;
          } else if (receiverId === userId) {
            // payerId paid money to me -> their debt to me is cleared (pairwise decreases)
            pairwise[payerId] = (pairwise[payerId] || 0) - amount;
          }
        }
      }
      return;
    }

    // Normal group expense
    const payerId = exp.payerId;
    if (payerId === userId) {
      totalSpentByMe += amount;
    }

    const splits = getExpenseSplitShares(exp);

    if (payerId === userId) {
      // I paid. Other members in the split owe me their shares
      Object.entries(splits).forEach(([memId, share]) => {
        if (memId !== userId) {
          pairwise[memId] = (pairwise[memId] || 0) + share;
        }
      });
    } else {
      // Someone else paid. If I am in the split, I owe the payer my share
      if (splits[userId]) {
        pairwise[payerId] = (pairwise[payerId] || 0) - splits[userId];
      }
    }
  });

  let totalOwedToMe = 0;
  let totalIOwe = 0;

  Object.values(pairwise).forEach(bal => {
    if (bal > 0.01) {
      totalOwedToMe += bal;
    } else if (bal < -0.01) {
      totalIOwe += Math.abs(bal);
    }
  });

  const netBalance = totalOwedToMe - totalIOwe;

  return {
    totalSpentByMe,
    totalOwedToMe,
    totalIOwe,
    netBalance,
    pairwise
  };
}

/**
 * Calculates simplified pairwise debts for group members with full settlement support.
 */
function calculatePairwiseDebts(groupId = null) {
  const targetGroupId = groupId || AppState.selectedGroupId;
  const activeGrp = targetGroupId ? AppState.groups.find(g => g.id === targetGroupId) : null;
  const expenses = AppState.expenses.filter(e => {
    if (targetGroupId && targetGroupId !== 'all' && e.groupId !== targetGroupId) return false;
    return true;
  });

  const balances = {};
  const memberIds = activeGrp && Array.isArray(activeGrp.members) ? activeGrp.members : (AppState.users || []).map(u => u.id);
  memberIds.forEach(uid => balances[uid] = 0);

  expenses.forEach(exp => {
    const amount = Number(exp.amount) || 0;
    const isSettle = exp.isSettlement || exp.type === 'settlement' || (exp.title && exp.title.startsWith('Payment:'));

    if (isSettle) {
      // REQUIREMENT: Only confirmed/settled payments clear pairwise debts!
      const isConfirmed = exp.status === 'confirmed' || exp.status === 'settled';
      if (isConfirmed) {
        const payerId = exp.payerId;
        const receiverId = exp.receiverId || (exp.splitBetween && exp.splitBetween[0]);
        if (payerId && receiverId) {
          balances[payerId] = (balances[payerId] || 0) + amount;
          balances[receiverId] = (balances[receiverId] || 0) - amount;
        }
      }
      return;
    }

    const payerId = exp.payerId;
    const splits = getExpenseSplitShares(exp);

    balances[payerId] = (balances[payerId] || 0) + amount;
    Object.entries(splits).forEach(([memId, share]) => {
      balances[memId] = (balances[memId] || 0) - share;
    });
  });

  const creditors = [];
  const debtors = [];

  Object.keys(balances).forEach(uid => {
    const bal = balances[uid];
    if (bal > 0.01) creditors.push({ id: uid, amount: bal });
    else if (bal < -0.01) debtors.push({ id: uid, amount: -bal });
  });

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const debts = [];
  let cIdx = 0;
  let dIdx = 0;

  while (cIdx < creditors.length && dIdx < debtors.length) {
    const cred = creditors[cIdx];
    const deb = debtors[dIdx];
    const settleAmt = Math.min(cred.amount, deb.amount);

    if (settleAmt > 0.01) {
      debts.push({
        from: deb.id,
        to: cred.id,
        amount: Math.round(settleAmt * 100) / 100
      });
    }

    cred.amount -= settleAmt;
    deb.amount -= settleAmt;

    if (cred.amount <= 0.01) cIdx++;
    if (deb.amount <= 0.01) dIdx++;
  }

  return debts;
}

// =============================================================================
// FINTECH RECONCILIATION & CERTAINTY DETAILS
// =============================================================================
function toggleCertaintyDetails() {
  SoundFX.playClick();
  AppState.showCertaintyDetails = !AppState.showCertaintyDetails;
  renderApp();
}

// =============================================================================
// VIEW 1: GROUP SELECTION GATE (Safar-AI Minimalist Framed Canvas Gate)
// =============================================================================
function getGroupGateHTML() {
  const user = AppState.currentUser;
  if (!user) {
    return `
      <div class="canvas-card max-w-md mx-auto p-8 sm:p-10 text-center space-y-6 my-6 relative overflow-hidden animate-fade-in">
        <div class="w-14 h-14 rounded-full bg-[#193c34] text-white flex items-center justify-center mx-auto shadow-md">
          <i class="fa-solid fa-scale-balanced text-[#f87746] text-xl"></i>
        </div>

        <div class="space-y-2">
          <div class="pill-badge">
            <span class="w-2 h-2 rounded-full bg-[#10b981] animate-soft-pulse"></span>
            <span>ZERO-SUM SETTLEMENT ENGINE</span>
          </div>
          <h2 class="text-2xl sm:text-3xl font-bold text-[#193c34] tracking-tight">
            Every shared expense, <span class="editorial-serif font-normal text-[#f87746]">beautifully simple.</span>
          </h2>
          <p class="text-xs sm:text-sm text-[#6b7a74] max-w-sm mx-auto leading-relaxed">
            Autonomous peer-to-peer expense sharing, zero-spread pairwise debt simplification, and instant UPI settlements.
          </p>
        </div>

        <div class="p-4 rounded-[24px] bg-[#fafaf6] border border-[#e2e6de]">
          <button onclick="handleGoogleSignIn(event)" class="btn-google-auth w-full rounded-full shadow-xs">
            <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
            <span id="landing-google-btn-text">Sign In with Google</span>
          </button>
        </div>

        <div class="text-[11px] font-mono text-[#6b7a74] flex items-center justify-center gap-1.5">
          <i class="fa-solid fa-shield-halved text-[#10b981]"></i> Direct peer-to-peer ledger. Private & non-custodial.
        </div>
      </div>
    `;
  }

  // STRICT REQUIREMENT: Only show groups in which this user is added!
  const myGroups = AppState.groups.filter(g => g.members && g.members.includes(user.id));

  return `
    <div class="w-full max-w-5xl mx-auto space-y-6 animate-fade-in py-2">
      
      <!-- Clean Welcome & Actions Header (Safar-AI Framed Style) -->
      <div class="canvas-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ecf1e8] text-[#193c34] text-xs font-semibold mb-2">
            <span class="w-2 h-2 rounded-full bg-[#f87746]"></span>
            <span>Ledger Directory</span>
            <span class="text-[#6b7a74]">•</span>
            <span class="font-mono text-[#6b7a74]">${myGroups.length} Active Pools</span>
          </div>
          <h1 class="text-2xl sm:text-3xl font-bold text-[#193c34] tracking-tight">
            Your expense pools, <span class="editorial-serif font-normal text-[#f87746]">beautifully balanced.</span>
          </h1>
          <p class="text-xs sm:text-sm text-[#6b7a74] mt-1">
            Select a ledger below to inspect split transactions or execute zero-sum UPI settlements.
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <!-- Quick Join Input (Pill Geometry) -->
          <form onsubmit="handleJoinKeyFormSubmit(event)" class="flex items-center gap-1.5 flex-1 sm:flex-none min-w-0">
            <input
              type="text"
              id="group-gate-key-input"
              required
              placeholder="Invite key..."
              class="w-full sm:w-36 px-4 py-2 rounded-full text-xs bg-white border border-[#e2e6de] text-[#193c34] uppercase font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#193c34]/20"
            />
            <button type="submit" class="pill-button-dark text-xs py-2 px-4 shrink-0">
              Join
            </button>
          </form>

          <button onclick="openCreateGroupModal()" class="pill-button-accent text-xs py-2 px-4 shrink-0">
            <i class="fa-solid fa-plus text-[10px]"></i>
            <span>New Ledger</span>
          </button>
        </div>
      </div>

      ${!user.upiId ? `
        <div class="p-4 rounded-[22px] bg-[#ecf1e8] border border-[#dfe5d5] flex items-center justify-between gap-3 text-xs">
          <div class="flex items-center gap-2 text-[#193c34] font-medium">
            <i class="fa-solid fa-qrcode text-[#f87746] text-sm"></i>
            <span>Configure your UPI ID so peers can settle debts directly to your bank account.</span>
          </div>
          <button onclick="openUpiOnboardModal()" class="pill-button-accent text-xs py-1.5 px-3.5 shrink-0">
            Set UPI ID
          </button>
        </div>
      ` : ''}

      <!-- Groups Grid (Framed Canvas Cards) -->
      ${myGroups.length === 0 ? `
        <div class="canvas-card p-12 text-center space-y-3">
          <div class="w-12 h-12 rounded-full bg-[#ecf1e8] text-[#193c34] flex items-center justify-center mx-auto text-lg">
            <i class="fa-solid fa-layer-group text-[#f87746]"></i>
          </div>
          <h3 class="text-base font-bold text-[#193c34]">No Ledgers Initialized</h3>
          <p class="text-xs text-[#6b7a74] max-w-sm mx-auto leading-relaxed">
            Create your first group ledger or enter an invite code to join an existing shared pool.
          </p>
          <button onclick="openCreateGroupModal()" class="pill-button-accent text-xs">
            Create Ledger
          </button>
        </div>
      ` : `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          ${myGroups.map(grp => {
            const memberCount = (grp.members || []).length;
            const curUser = AppState.currentUser;
            const grpBalances = calculateUserBalances(grp.id);
            const net = grpBalances.netBalance;

            let badgeHTML = '<span class="pill-badge text-[10px]"><span class="w-1.5 h-1.5 rounded-full bg-[#10b981]"></span> Settled</span>';
            let netColor = 'text-[#193c34]';
            if (net > 0.01) {
              badgeHTML = '<span class="pill-badge text-[10px] text-emerald-800 bg-emerald-50 border-emerald-200">+₹' + Math.round(net) + ' owed</span>';
              netColor = 'text-[#10b981]';
            } else if (net < -0.01) {
              badgeHTML = '<span class="pill-badge text-[10px] text-rose-800 bg-rose-50 border-rose-200">-₹' + Math.round(Math.abs(net)) + ' owe</span>';
              netColor = 'text-[#e11d48]';
            }

            return `
              <div
                onclick="selectGroup('${grp.id}')"
                class="canvas-card-interactive p-6 cursor-pointer space-y-4"
              >
                <div class="flex items-center justify-between">
                  <div class="w-10 h-10 rounded-full bg-[#193c34] text-white flex items-center justify-center font-bold text-sm shadow-xs">
                    ${(grp.name || 'G').charAt(0).toUpperCase()}
                  </div>
                  ${badgeHTML}
                </div>

                <div>
                  <h3 class="font-bold text-base text-[#193c34] tracking-tight">${escapeHTML(grp.name)}</h3>
                  <p class="text-xs text-[#6b7a74] line-clamp-1 mt-0.5">${escapeHTML(grp.description || 'Shared expense pool')}</p>
                </div>

                <div class="pt-3 border-t border-[#e2e6de] flex items-center justify-between text-xs font-mono">
                  <span class="text-[#6b7a74] flex items-center gap-1">
                    <i class="fa-solid fa-users text-[10px]"></i> ${memberCount} members
                  </span>
                  <div class="flex items-center gap-3">
                    ${isGroupAdmin(grp, curUser) ? `
                      <button
                        type="button"
                        onclick="event.stopPropagation(); openRenameGroupModal('${grp.id}')"
                        class="text-[#6b7a74] hover:text-[#f87746] transition-colors cursor-pointer"
                        title="Rename Group"
                      >
                        <i class="fa-solid fa-pen text-[11px]"></i>
                      </button>
                    ` : ''}
                    <button
                      type="button"
                      onclick="event.stopPropagation(); selectGroup('${grp.id}')"
                      class="font-bold text-[#193c34] hover:text-[#f87746] flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>Open</span>
                      <i class="fa-solid fa-arrow-right text-[10px]"></i>
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}

    </div>
  `;
}

// =============================================================================
// VIEW 2: GROUP DASHBOARD (Locked to selected group)
// =============================================================================

function copyGroupInviteCode(code) {
  if (!code) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).then(() => {
      showToast(`Invite code ${code} copied to clipboard!`, 'success');
    }).catch(() => {
      showToast(`Invite code: ${code}`, 'info');
    });
  } else {
    showToast(`Invite code: ${code}`, 'info');
  }
}

function exportGroupExpensesCSV(groupId) {
  const grp = AppState.groups.find(g => g.id === groupId);
  if (!grp) return;
  const grpExpenses = AppState.expenses.filter(e => e.groupId === groupId);
  if (grpExpenses.length === 0) {
    showToast('No expenses recorded in this group yet.', 'info');
    return;
  }
  let csv = 'Date,Title,Amount,Paid By,Split Mode,Involved Members,Type,Notes\n';
  grpExpenses.forEach(e => {
    const payer = AppState.users.find(u => u.id === e.payerId) || { name: 'Member' };
    const dateStr = new Date(e.createdAt || e.date).toLocaleDateString();
    const cleanTitle = (e.title || '').replace(/"/g, '""');
    const memberCount = (e.splitBetween || []).length;
    const notes = (e.notes || '').replace(/"/g, '""');
    csv += `"${dateStr}","${cleanTitle}",${e.amount},"${payer.name}","${e.splitMode || 'equal'}",${memberCount},"${e.isSettlement ? 'Settlement' : 'Expense'}","${notes}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(grp.name || 'group').replace(/[^a-zA-Z0-9_-]/g, '_')}_expenses.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Exported group expenses to CSV!', 'success');
}

function setDashboardSubTab(subTab) {
  AppState.dashboardSubTab = subTab;
  const container = document.getElementById('main-tab-content');
  if (container) {
    container.innerHTML = getDashboardHTML();
    if (subTab === 'analytics' || window.innerWidth >= 1024) {
      setTimeout(renderDashboardCharts, 60);
    }
  }
}

function getDashboardHTML() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) {
    return getGroupGateHTML();
  }

  const curUser = AppState.currentUser;
  const isGrpAdmin = isGroupAdmin(activeGroup, curUser);
  const balances = calculateUserBalances(activeGroup.id);
  const pairwiseDebts = calculatePairwiseDebts(activeGroup.id);
  const groupExpenses = sortExpensesLatestFirst(
    AppState.expenses.filter(e => e.groupId === activeGroup.id && isUserInvolvedInExpense(e, curUser ? curUser.id : null))
  );
  const totalGroupSpend = groupExpenses.filter(e => !e.isSettlement).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  // Group Budget limit computation (strictly current month & year)
  const nowDate = new Date();
  const curMonthPrefix = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthSpend = AppState.expenses
    .filter(e => {
      if (e.groupId !== activeGroup.id || e.isSettlement) return false;
      const dStr = String(e.date || e.createdAt || '');
      if (dStr.startsWith(curMonthPrefix)) return true;
      const dObj = new Date(dStr);
      return !isNaN(dObj.getTime()) && dObj.getFullYear() === nowDate.getFullYear() && dObj.getMonth() === nowDate.getMonth();
    })
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const budget = Number(activeGroup.budget) || 0;
  const budgetPct = budget > 0 ? Math.min(100, Math.round((currentMonthSpend / budget) * 100)) : 0;
  let budgetColor = 'bg-[#10b981]';
  let budgetAlert = '';
  if (budgetPct >= 85) {
    budgetColor = 'bg-[#e11d48]';
    budgetAlert = `
      <div class="p-4 rounded-[22px] bg-rose-50 border border-rose-200 text-[#e11d48] text-xs font-semibold flex items-center gap-2.5 shadow-2xs">
        <i class="fa-solid fa-triangle-exclamation text-rose-500 text-sm"></i>
        <span>Budget Alert: Group spend reached ${budgetPct}% of monthly limit (${formatCurrency(budget)})!</span>
      </div>`;
  } else if (budgetPct >= 60) {
    budgetColor = 'bg-[#f87746]';
  }

  // Pending payment verification detection
  const pendingForMe = curUser ? groupExpenses.filter(e => e.isSettlement && e.status === 'pending' && e.receiverId === curUser.id) : [];
  const pendingByMe = curUser ? groupExpenses.filter(e => e.isSettlement && e.status === 'pending' && e.payerId === curUser.id) : [];

  let pendingVerificationHTML = '';
  if (pendingForMe.length > 0) {
    pendingVerificationHTML += `
      <div class="p-5 rounded-[24px] border border-[#f87746]/40 bg-[#f87746]/5 shadow-2xs space-y-3.5 animate-fade-in">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-full bg-[#f87746]/10 text-[#f87746] flex items-center justify-center text-sm shrink-0 font-bold">
              <i class="fa-solid fa-bell"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-[#193c34] flex items-center gap-2">
                <span>Verification Required: Incoming Payments</span>
                <span class="pill-badge text-[10px] bg-[#f87746]/15 text-[#f87746] border border-[#f87746]/30">${pendingForMe.length} PENDING</span>
              </h3>
              <p class="text-xs text-[#6b7a74]">
                Members reported sending payments to your UPI. Confirm receipt in your bank account to settle pairwise debt.
              </p>
            </div>
          </div>
        </div>

        <div class="space-y-2 pt-1">
          ${pendingForMe.map(p => {
            const payer = AppState.users.find(u => u.id === p.payerId) || { name: 'Member' };
            return `
              <div class="p-4 rounded-[20px] bg-white border border-[#e2e6de] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div class="flex items-center gap-3">
                  <img src="${payer.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'}" class="w-9 h-9 rounded-full object-cover ring-2 ring-[#193c34]/20 shrink-0" />
                  <div>
                    <div class="font-bold text-[#193c34]">
                      ${payer.name} paid <span class="text-[#10b981] font-mono font-bold">${formatCurrency(p.amount)}</span> to you
                    </div>
                    <div class="text-[11px] text-[#6b7a74] flex items-center gap-2 mt-0.5 flex-wrap">
                      <span><i class="fa-regular fa-clock text-[10px]"></i> ${formatRealTime(p.createdAt)}</span>
                      ${p.utr ? `<span class="font-mono bg-[#ecf1e8] px-2 py-0.5 rounded-full text-[10px] font-bold text-[#193c34] border border-[#dfe5d5]">Ref: ${p.utr}</span>` : ''}
                    </div>
                  </div>
                </div>
                <div class="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <button onclick="confirmSettlementPayment('${p.id}')" class="pill-button-accent py-1.5 px-3.5 text-xs flex items-center gap-1.5">
                    <i class="fa-solid fa-check text-[11px]"></i>
                    <span>Confirm Receipt</span>
                  </button>
                  <button onclick="rejectSettlementPayment('${p.id}')" class="pill-button-outline py-1.5 px-3 text-xs text-[#e11d48] border-rose-200 hover:bg-rose-50 flex items-center gap-1">
                    <i class="fa-solid fa-xmark text-[11px]"></i>
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  if (pendingByMe.length > 0) {
    pendingVerificationHTML += `
      <div class="p-4 rounded-[22px] bg-[#fafaf6] border border-[#e2e6de] text-xs flex items-center justify-between text-[#193c34] gap-3 shadow-2xs">
        <div class="flex items-center gap-2.5">
          <i class="fa-solid fa-clock-rotate-left text-[#f87746] text-sm"></i>
          <div>
            <div class="font-bold">You have ${pendingByMe.length} payment(s) awaiting confirmation by the receiver.</div>
            <div class="text-[11px] text-[#6b7a74]">Pairwise debt is updated once the counterparty confirms bank receipt.</div>
          </div>
        </div>
        <span class="pill-badge text-[10px] bg-amber-50 text-amber-800 border-amber-200 shrink-0">
          <span class="w-1.5 h-1.5 rounded-full bg-[#f87746] animate-soft-pulse"></span>
          AWAITING CONFIRMATION
        </span>
      </div>
    `;
  }

  // Balance Card Aesthetics (Safar-AI Minimalist Palette)
  let statusBadgeHTML = '<span class="pill-badge text-[10px]"><span class="w-1.5 h-1.5 rounded-full bg-[#10b981]"></span> BALANCED</span>';
  let netAmountColor = 'text-[#193c34]';
  let netAmountDisplay = `₹0`;
  let netBalanceDesc = 'No pending debts or credits in this group.';

  if (balances.netBalance > 0.01) {
    statusBadgeHTML = '<span class="pill-badge text-[10px] text-emerald-800 bg-emerald-50 border-emerald-200"><i class="fa-solid fa-arrow-down-left text-[9px]"></i> NET CREDITOR</span>';
    netAmountColor = 'text-[#10b981]';
    netAmountDisplay = `+${formatCurrency(balances.netBalance)}`;
    netBalanceDesc = 'Group members owe you money for shared bills you covered.';
  } else if (balances.netBalance < -0.01) {
    statusBadgeHTML = '<span class="pill-badge text-[10px] text-rose-800 bg-rose-50 border-rose-200"><i class="fa-solid fa-arrow-up-right text-[9px]"></i> NET DEBTOR</span>';
    netAmountColor = 'text-[#f87746]';
    netAmountDisplay = `-${formatCurrency(Math.abs(balances.netBalance))}`;
    netBalanceDesc = 'You have outstanding debts to settle with group members.';
  }

  // Active Sub-tab state on Mobile (default to 'expenses')
  const currentSubTab = AppState.dashboardSubTab || 'expenses';

  // Render Pairwise Debt Cards HTML (Framed Canvas Card)
  const settlementsHTML = `
    <div class="canvas-card p-6 space-y-4">
      <div class="flex items-center justify-between pb-1">
        <h2 class="text-sm font-bold text-[#193c34] flex items-center gap-2">
          <div class="w-7 h-7 rounded-full bg-[#ecf1e8] text-[#193c34] flex items-center justify-center text-xs">
            <i class="fa-solid fa-handshake"></i>
          </div>
          <span>Pairwise Settlements</span>
        </h2>
        <span class="pill-badge text-[10px] font-mono uppercase tracking-wider">
          ${pairwiseDebts.length} PENDING
        </span>
      </div>

      <div class="space-y-2.5">
        ${pairwiseDebts.length === 0 ? `
          <div class="text-center py-8 text-[#6b7a74] space-y-2">
            <div class="w-10 h-10 rounded-full bg-[#ecf1e8] text-[#10b981] flex items-center justify-center mx-auto text-lg">
              <i class="fa-solid fa-circle-check"></i>
            </div>
            <p class="text-xs font-bold text-[#193c34]">All Settled Up</p>
            <p class="text-[11px] text-[#6b7a74]">No pending debts between members in this ledger.</p>
          </div>
        ` : pairwiseDebts.map(debt => {
          const fromUser = AppState.users.find(u => u.id === debt.from) || { name: 'Member' };
          const toUser = AppState.users.find(u => u.id === debt.to) || { name: 'Member' };
          const isMeDebtor = AppState.currentUser && debt.from === AppState.currentUser.id;
          const isMeCreditor = AppState.currentUser && debt.to === AppState.currentUser.id;

          let baseUrl = window.location.origin + window.location.pathname;
          if (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1') || !baseUrl.startsWith('http')) {
            baseUrl = 'https://sharewise-gules.vercel.app/';
          }
          const payLink = `${baseUrl}?group=${activeGroup.id}&pay=settle&amount=${debt.amount}&to=${toUser.id}`;
          const waText = encodeURIComponent(`Hey ${fromUser.name}! Just a reminder from ShareWise: you owe ₹${debt.amount} for "${activeGroup.name}". Settle via UPI: ${payLink}`);

          return `
            <div class="p-3.5 rounded-[20px] border ${isMeDebtor ? 'bg-[#f87746]/5 border-[#f87746]/25' : isMeCreditor ? 'bg-[#10b981]/5 border-[#10b981]/25' : 'bg-[#fafaf6] border-[#e2e6de]'} flex items-center justify-between text-xs transition-all hover:border-[#193c34]/30">
              <div class="space-y-0.5">
                <div class="flex items-center gap-1.5 font-bold text-[#193c34]">
                  <span>${isMeDebtor ? 'You' : fromUser.name}</span>
                  <i class="fa-solid fa-arrow-right text-[10px] text-[#6b7a74]"></i>
                  <span>${isMeCreditor ? 'You' : toUser.name}</span>
                </div>
                <div class="font-mono font-black text-[#193c34] text-xs font-currency">
                  ${formatCurrency(debt.amount)}
                </div>
              </div>

              <div class="flex items-center gap-1.5">
                ${isMeDebtor ? `
                  <button onclick="SoundFX.playClick(); openSettleModal('${debt.to}', ${debt.amount})" class="pill-button-accent py-1.5 px-3.5 text-xs flex items-center gap-1.5">
                    <i class="fa-solid fa-qrcode text-[10px]"></i> Pay ${formatCurrency(debt.amount)}
                  </button>
                ` : ''}

                ${isMeCreditor ? `
                  <a href="https://wa.me/?text=${waText}" target="_blank" onclick="SoundFX.playClick()" class="btn-whatsapp-nudge text-xs flex items-center gap-1.5 shadow-2xs">
                    <i class="fa-brands fa-whatsapp text-xs"></i> Nudge
                  </a>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  // Render Analytics & Budget Card HTML (Framed Canvas Card)
  const analyticsHTML = `
    <div class="space-y-4">
      <!-- Category Spend Breakdown -->
      <div class="canvas-card p-6 space-y-3">
        <div class="flex items-center justify-between pb-1">
          <h2 class="text-sm font-bold text-[#193c34] flex items-center gap-2">
            <div class="w-7 h-7 rounded-full bg-[#ecf1e8] text-[#193c34] flex items-center justify-center text-xs">
              <i class="fa-solid fa-chart-pie"></i>
            </div>
            <span>Category Spending</span>
          </h2>
          <span class="pill-badge text-[10px] font-mono uppercase tracking-wider">BREAKDOWN</span>
        </div>
        <div class="h-44 relative flex items-center justify-center">
          <canvas id="categoryChart"></canvas>
        </div>
      </div>

      <!-- Budget Progress Bar (If configured) -->
      ${budget > 0 ? `
        <div class="canvas-card p-5 text-xs space-y-2.5">
          <div class="flex items-center justify-between font-bold text-[#193c34]">
            <span class="flex items-center gap-1.5">
              <i class="fa-solid fa-wallet text-[#f87746]"></i> Monthly Limit
            </span>
            <span class="font-mono font-bold">${formatCurrency(currentMonthSpend)} / ${formatCurrency(budget)} (${budgetPct}%)</span>
          </div>
          <div class="w-full bg-[#ecf1e8] rounded-full h-2 overflow-hidden border border-[#dfe5d5]">
            <div class="${budgetColor} h-2 rounded-full transition-all duration-500" style="width: ${budgetPct}%"></div>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  // Render Expenses Feed HTML (Framed Canvas Feed)
  const expensesFeedHTML = `
    <div class="space-y-3">
      <div class="flex items-center justify-between pb-1">
        <h2 class="text-sm font-bold text-[#193c34] flex items-center gap-2">
          <div class="w-7 h-7 rounded-full bg-[#ecf1e8] text-[#193c34] flex items-center justify-center text-xs">
            <i class="fa-solid fa-receipt"></i>
          </div>
          <span>Recent Expenses</span>
        </h2>
        <button onclick="SoundFX.playClick(); switchTab('expenses')" class="text-xs text-[#193c34] hover:text-[#f87746] font-semibold flex items-center gap-1 transition-colors cursor-pointer">
          <span>View All (${groupExpenses.length})</span>
          <i class="fa-solid fa-arrow-right text-[10px]"></i>
        </button>
      </div>

      <div class="space-y-3">
        ${groupExpenses.length === 0 ? `
          <div class="canvas-card p-10 text-center space-y-3 text-[#6b7a74]">
            <div class="w-12 h-12 rounded-full bg-[#ecf1e8] text-[#193c34] flex items-center justify-center mx-auto text-lg">
              <i class="fa-solid fa-receipt text-[#f87746]"></i>
            </div>
            <p class="text-xs font-semibold text-[#193c34]">No expenses recorded yet in this group.</p>
            <button onclick="SoundFX.playClick(); openAddExpenseModal()" class="pill-button-accent text-xs">
              Record First Expense
            </button>
          </div>
        ` : groupExpenses.slice(0, 6).map(exp => renderExpenseCard(exp)).join('')}
      </div>
    </div>
  `;

  return `
    <div class="w-full max-w-5xl mx-auto space-y-5 animate-fade-in py-1">
      
      <!-- Serene Framed Group Header & Quick Actions -->
      <div class="canvas-card p-6 sm:p-8 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e2e6de]">
          <div class="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
            <div class="w-12 h-12 rounded-full bg-[#193c34] text-white flex items-center justify-center text-lg font-mono font-bold shadow-xs shrink-0">
              ${(activeGroup.name || 'G').charAt(0).toUpperCase()}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <h1 class="text-xl sm:text-2xl font-bold text-[#193c34] tracking-tight">
                  ${escapeHTML(activeGroup.name)}
                </h1>
                ${isGrpAdmin ? `
                  <button
                    type="button"
                    onclick="SoundFX.playClick(); openRenameGroupModal('${activeGroup.id}')"
                    class="w-7 h-7 rounded-full border border-[#e2e6de] bg-white hover:border-[#f87746] text-[#6b7a74] hover:text-[#f87746] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    title="Rename Group"
                  >
                    <i class="fa-solid fa-pen text-[10px]"></i>
                  </button>
                ` : ''}
                <span class="pill-badge text-[10px]">
                  <i class="fa-solid fa-users text-[10px]"></i> ${(activeGroup.members || []).length} members
                </span>
                <button onclick="copyGroupInviteCode('${activeGroup.inviteCode || ''}')" class="pill-badge text-[10px] hover:border-[#193c34]/40 cursor-pointer transition-colors" title="Click to copy invite code">
                  <i class="fa-regular fa-copy text-[10px]"></i> ${activeGroup.inviteCode || 'CODE'}
                </button>
              </div>
              <p class="text-xs text-[#6b7a74] mt-0.5 line-clamp-1">
                ${activeGroup.description || 'Shared expense pool with automated settlements'}
              </p>
            </div>
          </div>

          <!-- Quick Utilities Strip (Pill Controls) -->
          <div class="flex items-center gap-1.5 flex-wrap self-start sm:self-auto shrink-0">
            <button onclick="SoundFX.playClick(); openInviteModal()" class="pill-button-outline text-xs py-1.5 px-3">
              <i class="fa-solid fa-user-plus text-[11px]"></i>
              <span>Invite</span>
            </button>
            <button onclick="SoundFX.playClick(); openManageMembersModal()" class="pill-button-outline text-xs py-1.5 px-3">
              <i class="fa-solid fa-users-gear text-[11px]"></i>
              <span>Members</span>
            </button>
            <button onclick="SoundFX.playClick(); openRouletteModal()" class="pill-button-outline text-xs py-1.5 px-3 cursor-pointer" title="Who Pays Next? (Smart Decision Wheel)">
              <i class="fa-solid fa-dice text-[11px] text-[#f87746]"></i>
              <span>Who Pays?</span>
            </button>

            <!-- More Options Dropdown Trigger -->
            <div class="relative">
              <button onclick="toggleGroupOptionsMenu(event)" id="group-options-btn" class="pill-button-outline text-xs py-1.5 px-2.5" title="More Options">
                <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
              </button>
              <div id="group-options-menu" class="hidden absolute right-0 top-full mt-2 w-48 rounded-[20px] bg-white border border-[#e2e6de] shadow-xl py-1.5 z-50 animate-fade-in text-xs">
                ${isGrpAdmin ? `
                  <button onclick="closeGroupOptionsMenu(); openRenameGroupModal('${activeGroup.id}')" class="w-full text-left px-4 py-2 hover:bg-[#fafaf6] text-[#193c34] flex items-center gap-2 font-medium">
                    <i class="fa-solid fa-pen-to-square text-[#f87746]"></i> Rename Group
                  </button>
                ` : ''}
                <button onclick="closeGroupOptionsMenu(); exportGroupExpensesCSV('${activeGroup.id}')" class="w-full text-left px-4 py-2 hover:bg-[#fafaf6] text-[#193c34] flex items-center gap-2 font-medium">
                  <i class="fa-solid fa-file-csv text-[#6b7a74]"></i> Export CSV
                </button>
                <button onclick="closeGroupOptionsMenu(); handleLeaveGroup()" class="w-full text-left px-4 py-2 hover:bg-amber-50 text-amber-700 flex items-center gap-2 font-medium">
                  <i class="fa-solid fa-arrow-right-from-bracket text-amber-500"></i> Leave Group
                </button>
                ${isGrpAdmin ? `
                  <div class="border-t border-[#e2e6de] my-1"></div>
                  <button onclick="closeGroupOptionsMenu(); handleDeleteGroup('${activeGroup.id}')" class="w-full text-left px-4 py-2 hover:bg-rose-50 text-[#e11d48] flex items-center gap-2 font-semibold">
                    <i class="fa-solid fa-trash-can text-rose-500"></i> Delete Group
                  </button>
                ` : ''}
              </div>
            </div>
          </div>
        </div>

        <!-- Primary Action Buttons Dock (Full Pill Geometry) -->
        <div class="grid grid-cols-2 gap-3 w-full">
          <button onclick="SoundFX.playClick(); openAddExpenseModal()" class="pill-button-accent py-3.5 px-5 text-xs sm:text-sm flex items-center justify-center gap-2">
            <i class="fa-solid fa-plus text-xs"></i>
            <span>Record Expense</span>
          </button>
          <button onclick="SoundFX.playClick(); openSettleModal()" class="pill-button-dark py-3.5 px-5 text-xs sm:text-sm flex items-center justify-center gap-2">
            <i class="fa-solid fa-handshake text-xs text-[#f87746]"></i>
            <span>Settle Balance</span>
          </button>
        </div>
      </div>

      

      ${budgetAlert}

      <!-- Pending Settlement Verifications Alert -->
      ${pendingVerificationHTML}

      <!-- Unified Group Balance Card & Expandable Certainty Drawer (Trick 4: Upfront Absolute Certainty) -->
      <div class="canvas-card p-6 sm:p-8 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2">
              <span class="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6b7a74]">NET SETTLEMENT POSITION</span>
              ${statusBadgeHTML}
            </div>
            <div class="text-3xl sm:text-4xl font-extrabold ${netAmountColor} font-mono tracking-tight mt-1.5">
              ${netAmountDisplay}
            </div>
            <p class="text-xs text-[#6b7a74] mt-1">
              ${netBalanceDesc}
            </p>
          </div>

          <div class="grid grid-cols-2 gap-3 sm:flex sm:items-center sm:gap-6 bg-[#fafaf6] p-4 rounded-[20px] border border-[#e2e6de] text-xs shrink-0 w-full sm:w-auto">
            <div>
              <div class="text-[10px] uppercase font-mono font-bold text-[#6b7a74]">Total Ledger Spend</div>
              <div class="text-base sm:text-lg font-black text-[#193c34] font-mono">${formatCurrency(totalGroupSpend)}</div>
            </div>
            <div class="border-l border-[#e2e6de] pl-3 sm:pl-6">
              <div class="text-[10px] uppercase font-mono font-bold text-[#6b7a74]">Your Contribution</div>
              <div class="text-base sm:text-lg font-black text-[#193c34] font-mono">${formatCurrency(balances.totalSpentByMe)}</div>
            </div>
          </div>
        </div>

        <!-- Guaranteed Zero-Sum Certainty Drawer Toggle (Trick 4) -->
        <div class="pt-3 border-t border-[#e2e6de] flex flex-col gap-3">
          <button onclick="toggleCertaintyDetails()" class="inline-flex items-center gap-2 text-xs font-semibold text-[#f87746] hover:text-[#e06334] transition-colors self-start cursor-pointer">
            <i class="fa-solid fa-shield-halved"></i>
            <span>${AppState.showCertaintyDetails ? 'Hide Mathematical Proof ↑' : 'View Guaranteed Zero-Sum Certainty Proof ↓'}</span>
          </button>

          ${AppState.showCertaintyDetails ? `
            <div class="p-4 sm:p-5 rounded-[22px] bg-[#fafaf6] border border-[#e2e6de] text-xs space-y-3 animate-fade-in">
              <div class="flex items-center justify-between font-mono text-[11px] font-bold text-[#193c34] flex-wrap gap-2">
                <span>Zero-Sum Mathematical Invariant:</span>
                <span class="text-[#10b981]">Σ(Debits) - Σ(Credits) = ₹0.0000 (Conserved)</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div class="p-3.5 rounded-[18px] bg-white border border-[#e2e6de] shadow-2xs">
                  <div class="text-[10px] font-mono uppercase text-[#6b7a74]">Platform Spread</div>
                  <div class="font-bold text-[#193c34] mt-0.5">0.00% Take Rate</div>
                  <div class="text-[11px] text-[#6b7a74] mt-0.5">Zero fees or commissions taken on any bill.</div>
                </div>
                <div class="p-3.5 rounded-[18px] bg-white border border-[#e2e6de] shadow-2xs">
                  <div class="text-[10px] font-mono uppercase text-[#6b7a74]">UPI Settlement</div>
                  <div class="font-bold text-[#193c34] mt-0.5">Direct P2P NPCI</div>
                  <div class="text-[11px] text-[#6b7a74] mt-0.5">Direct bank transfer via dynamic QR link.</div>
                </div>
                <div class="p-3.5 rounded-[18px] bg-white border border-[#e2e6de] shadow-2xs">
                  <div class="text-[10px] font-mono uppercase text-[#6b7a74]">Reconciliation</div>
                  <div class="font-bold text-[#193c34] mt-0.5">Dual-Signature Confirmed</div>
                  <div class="text-[11px] text-[#6b7a74] mt-0.5">Receiver verifies in bank before balance clears.</div>
                </div>
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- Mobile Segmented View Switcher (<lg only) -->
      <div class="flex lg:hidden items-center bg-[#ecf1e8] p-1 rounded-full border border-[#dfe5d5]">
        <button onclick="setDashboardSubTab('expenses')" class="flex-1 py-2 rounded-full text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${currentSubTab === 'expenses' ? 'bg-white text-[#193c34] shadow-xs' : 'text-[#6b7a74]'}">
          <i class="fa-solid fa-receipt text-[11px]"></i>
          <span>Expenses</span>
          <span class="text-[10px] px-2 py-0.2 rounded-full font-mono ${currentSubTab === 'expenses' ? 'bg-[#ecf1e8] text-[#193c34]' : 'bg-white/60 text-[#6b7a74]'}">${groupExpenses.length}</span>
        </button>
        <button onclick="setDashboardSubTab('settlements')" class="flex-1 py-2 rounded-full text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${currentSubTab === 'settlements' ? 'bg-white text-[#193c34] shadow-xs' : 'text-[#6b7a74]'}">
          <i class="fa-solid fa-handshake text-[11px]"></i>
          <span>Settlements</span>
          ${pairwiseDebts.length > 0 ? `<span class="text-[10px] px-2 py-0.2 rounded-full font-mono ${currentSubTab === 'settlements' ? 'bg-[#ecf1e8] text-[#193c34]' : 'bg-white/60 text-[#6b7a74]'}">${pairwiseDebts.length}</span>` : ''}
        </button>
        <button onclick="setDashboardSubTab('analytics')" class="flex-1 py-2 rounded-full text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${currentSubTab === 'analytics' ? 'bg-white text-[#193c34] shadow-xs' : 'text-[#6b7a74]'}">
          <i class="fa-solid fa-chart-pie text-[11px]"></i>
          <span>Analytics</span>
        </button>
      </div>

      <!-- Mobile Active Subtab View (<lg) -->
      <div class="block lg:hidden">
        ${currentSubTab === 'expenses' ? expensesFeedHTML : currentSubTab === 'settlements' ? settlementsHTML : analyticsHTML}
      </div>

      <!-- Desktop 2-Column Split (>=lg) -->
      <div class="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-5 space-y-5">
          ${settlementsHTML}
          ${analyticsHTML}
        </div>
        <div class="lg:col-span-7">
          ${expensesFeedHTML}
        </div>
      </div>

    </div>
  `;
}

// Render Dashboard Chart.js
function renderDashboardCharts() {
  const canvas = document.getElementById('categoryChart');
  if (!canvas) return;

  if (AppState.charts.category) {
    AppState.charts.category.destroy();
  }

  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  const curUser = AppState.currentUser;
  const expenses = AppState.expenses.filter(e => {
    if (activeGroup && e.groupId !== activeGroup.id) return false;
    if (!isUserInvolvedInExpense(e, curUser ? curUser.id : null)) return false;
    return !e.isSettlement;
  });

  const catMap = {};
  AppState.categories.forEach(c => {
    if (c.id !== 'cat_settlement') catMap[c.id] = { name: c.name, total: 0 };
  });

  expenses.forEach(e => {
    const cId = e.categoryId || 'cat_food';
    if (catMap[cId]) {
      catMap[cId].total += Number(e.amount) || 0;
    }
  });

  const activeLabels = [];
  const activeData = [];
  const backgroundColors = [
    '#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#14b8a6'
  ];

  Object.values(catMap).forEach(item => {
    if (item.total > 0) {
      activeLabels.push(item.name);
      activeData.push(item.total);
    }
  });

  if (activeData.length === 0) {
    activeLabels.push('No Expenses');
    activeData.push(1);
  }

  const ctx = canvas.getContext('2d');
  AppState.charts.category = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: activeLabels,
      datasets: [{
        data: activeData,
        backgroundColor: activeData.length === 1 && activeLabels[0] === 'No Expenses' ? ['#cbd5e1'] : backgroundColors,
        borderWidth: 2,
        borderColor: AppState.isDarkMode ? '#13221e' : '#ffffff'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'right',
          labels: {
            boxWidth: 12,
            font: { size: 11, family: 'Inter, sans-serif' },
            color: AppState.isDarkMode ? '#f0f5f2' : '#193c34'
          }
        }
      },
      cutout: '65%'
    }
  });
}

// =============================================================================
// VIEW 3: EXPENSES LIST VIEW
// =============================================================================
function getFilteredGroupExpenses(groupId) {
  const curUser = AppState.currentUser;
  let filtered = sortExpensesLatestFirst(
    AppState.expenses.filter(e => e.groupId === groupId && isUserInvolvedInExpense(e, curUser ? curUser.id : null))
  );

  if (AppState.filterCategory !== 'all') {
    filtered = filtered.filter(e => e.categoryId === AppState.filterCategory);
  }

  if (AppState.searchQuery) {
    const q = AppState.searchQuery.toLowerCase().trim();
    filtered = filtered.filter(e => {
      if ((e.title || '').toLowerCase().includes(q)) return true;
      if (e.notes && e.notes.toLowerCase().includes(q)) return true;
      if (e.payerName && e.payerName.toLowerCase().includes(q)) return true;
      if (e.receiverName && e.receiverName.toLowerCase().includes(q)) return true;
      const payer = AppState.users.find(u => u.id === e.payerId);
      if (payer && (payer.name || '').toLowerCase().includes(q)) return true;
      const receiverId = e.receiverId || (e.splitBetween && e.splitBetween[0]);
      const receiver = receiverId ? AppState.users.find(u => u.id === receiverId) : null;
      if (receiver && (receiver.name || '').toLowerCase().includes(q)) return true;
      if (Array.isArray(e.splitBetween)) {
        return e.splitBetween.some(uid => {
          const u = AppState.users.find(x => x.id === uid);
          return u && (u.name || '').toLowerCase().includes(q);
        });
      }
      return false;
    });
  }

  return filtered;
}

function getExpensesHTML() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) return getGroupGateHTML();

  const filtered = getFilteredGroupExpenses(activeGroup.id);

  return `
    <div class="w-full max-w-5xl mx-auto space-y-5 animate-fade-in py-1">
      
      <!-- Top Action Bar (Framed Canvas Card) -->
      <div class="canvas-card p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-xl sm:text-2xl font-bold text-[#193c34] tracking-tight">
              Expenses in ${escapeHTML(activeGroup.name)}
            </h1>
            <span id="expenses-count-badge" class="pill-badge text-xs font-mono">
              ${filtered.length}
            </span>
          </div>
          <p class="text-xs text-[#6b7a74] mt-0.5">All shared expense entries and instant UPI settlement records for this ledger</p>
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto">
          <button onclick="SoundFX.playClick(); openAddExpenseModal()" class="pill-button-accent py-2 px-4 text-xs flex-1 sm:flex-none flex items-center justify-center gap-1.5">
            <i class="fa-solid fa-plus text-xs"></i>
            <span>Record Expense</span>
          </button>
          <button onclick="SoundFX.playClick(); openSettleModal()" class="pill-button-dark py-2 px-4 text-xs flex-1 sm:flex-none flex items-center justify-center gap-1.5">
            <i class="fa-solid fa-handshake text-xs text-[#f87746]"></i>
            <span>Settle Balance</span>
          </button>
        </div>
      </div>

      <!-- Filters & Search Bar (Full Pill Geometry) -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div class="sm:col-span-2 relative">
          <i class="fa-solid fa-search absolute left-4 top-3 text-[#6b7a74]"></i>
          <input
            id="expense-search-input"
            type="text"
            placeholder="Search description, notes, or counterparty..."
            value="${escapeHTML(AppState.searchQuery || '')}"
            oninput="handleSearchExpenses(this.value)"
            class="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#e2e6de] text-[#193c34] placeholder-[#6b7a74] focus:outline-none focus:ring-2 focus:ring-[#193c34]/20 font-medium text-xs transition-colors shadow-2xs"
          />
        </div>
        <div>
          <select id="expense-category-filter" onchange="handleCategoryFilter(this.value)" class="w-full px-4 py-2.5 rounded-full bg-white border border-[#e2e6de] text-[#193c34] font-semibold focus:outline-none focus:ring-2 focus:ring-[#193c34]/20 text-xs transition-colors shadow-2xs cursor-pointer">
            <option value="all">All Categories</option>
            ${AppState.categories.map(c => `
              <option value="${c.id}" ${AppState.filterCategory === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>
            `).join('')}
          </select>
        </div>
      </div>

      <!-- Expenses Cards Feed -->
      <div id="expenses-feed-container" class="space-y-3">
        ${renderExpensesFeedHTML(filtered)}
      </div>

    </div>
  `;
}

// Render Expenses Cards Feed Content
function renderExpensesFeedHTML(expensesList) {
  if (!expensesList || expensesList.length === 0) {
    return `
      <div class="canvas-card p-10 text-center space-y-3 text-[#6b7a74]">
        <div class="w-12 h-12 rounded-full bg-[#ecf1e8] text-[#193c34] flex items-center justify-center mx-auto text-lg">
          <i class="fa-solid fa-receipt text-[#f87746]"></i>
        </div>
        <h3 class="text-sm font-bold text-[#193c34]">No Expenses Found</h3>
        <p class="text-xs text-[#6b7a74]">Try adjusting your search query or record a new expense.</p>
      </div>
    `;
  }
  return sortExpensesLatestFirst(expensesList).map(exp => renderExpenseCard(exp)).join('');
}

function refreshExpensesFeedInPlace() {
  const feed = document.getElementById('expenses-feed-container');
  const badge = document.getElementById('expenses-count-badge');
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (feed && activeGroup) {
    const filtered = getFilteredGroupExpenses(activeGroup.id);
    feed.innerHTML = renderExpensesFeedHTML(filtered);
    if (badge) badge.textContent = filtered.length;
  } else {
    renderTabContent();
  }
}

// Search and Filter Handlers (In-place update preserves input focus & cursor position)
function handleSearchExpenses(val) {
  AppState.searchQuery = val;
  refreshExpensesFeedInPlace();
}

function handleCategoryFilter(val) {
  AppState.filterCategory = val;
  refreshExpensesFeedInPlace();
}

// =============================================================================
// COMPONENT: EXPENSE CARD (Clear Half-Half / Split Breakdown Display)
// =============================================================================
function renderExpenseCard(exp) {
  const isSettle = exp.isSettlement || exp.type === 'settlement' || (exp.title && exp.title.startsWith('Payment:'));
  const payer = AppState.users.find(u => u.id === exp.payerId) || { name: 'Member' };
  const cat = AppState.categories.find(c => c.id === exp.categoryId) || { name: 'General', icon: 'fa-receipt', color: 'bg-[#ecf1e8] text-[#193c34]' };
  const user = AppState.currentUser;
  const isMePayer = user && exp.payerId === user.id;

  // Show custom selected bill date if different from creation date; otherwise show real local timestamp
  const createdDay = exp.createdAt ? new Date(exp.createdAt).toISOString().split('T')[0] : '';
  const useCustomDate = exp.date && (!createdDay || exp.date !== createdDay);
  const realTimeStr = formatRealTime(useCustomDate ? exp.date : (exp.createdAt || exp.date));

  // Settlement Card
  if (isSettle) {
    const receiverId = exp.receiverId || (exp.splitBetween && exp.splitBetween[0]);
    const receiver = AppState.users.find(u => u.id === receiverId) || { name: 'Member' };
    const isMeReceiver = user && receiverId === user.id;
    const isPending = exp.status === 'pending';
    const isRejected = exp.status === 'rejected';
    const isConfirmed = exp.status === 'confirmed' || exp.status === 'settled';

    let statusBadgeHTML = '';
    let borderClass = 'border-[#e2e6de] bg-white';
    let iconClass = 'bg-[#10b981]/10 text-[#10b981] border border-[#10b981]/20';
    let icon = 'fa-solid fa-handshake';

    if (isPending) {
      borderClass = 'border-[#f87746]/30 bg-[#f87746]/5';
      iconClass = 'bg-[#f87746]/10 text-[#f87746] border border-[#f87746]/20';
      icon = 'fa-solid fa-clock-rotate-left';
      statusBadgeHTML = `
        <span class="pill-badge text-[10px] bg-amber-50 text-amber-800 border-amber-200">
          <span class="w-1.5 h-1.5 rounded-full bg-[#f87746] animate-soft-pulse"></span>
          PENDING VERIFICATION
        </span>
      `;
    } else if (isRejected) {
      borderClass = 'border-rose-300 bg-rose-50/50';
      iconClass = 'bg-rose-100 text-rose-600 border border-rose-200';
      icon = 'fa-solid fa-circle-xmark';
      statusBadgeHTML = `
        <span class="pill-badge text-[10px] bg-rose-50 text-rose-700 border-rose-200">
          DECLINED
        </span>
      `;
    } else {
      statusBadgeHTML = `
        <span class="pill-badge text-[10px] bg-emerald-50 text-emerald-800 border-emerald-200">
          <span class="w-1.5 h-1.5 rounded-full bg-[#10b981]"></span>
          SETTLED
        </span>
      `;
    }

    return `
      <div class="canvas-card-interactive p-4 sm:p-5 rounded-[22px] border ${borderClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-full ${iconClass} flex items-center justify-center text-sm shrink-0 shadow-2xs">
            <i class="${icon}"></i>
          </div>
          <div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-bold text-[#193c34]">
                ${isMePayer ? 'You' : escapeHTML(payer.name)}
              </span>
              <span class="text-[#6b7a74]">paid</span>
              <span class="font-bold text-[#193c34]">
                ${isMeReceiver ? 'You' : escapeHTML(receiver.name)}
              </span>
              ${statusBadgeHTML}
              ${exp.visibility === 'public' ? `
                <span class="pill-badge text-[10px]" title="Visible to everyone in ledger">
                  <i class="fa-solid fa-globe text-[8px]"></i> Group
                </span>
              ` : `
                <span class="pill-badge text-[10px]" title="Visible only to counterparty">
                  <i class="fa-solid fa-lock text-[8px]"></i> Involved only
                </span>
              `}
            </div>
            <div class="text-[11px] text-[#6b7a74] mt-0.5 flex items-center gap-2 flex-wrap">
              <span><i class="fa-regular fa-clock text-[10px]"></i> ${realTimeStr}</span>
              ${exp.utr ? `<span class="font-mono bg-[#ecf1e8] px-2 py-0.5 rounded-full text-[10px] font-bold text-[#193c34] border border-[#dfe5d5]">Ref: ${escapeHTML(exp.utr)}</span>` : ''}
              ${isPending && isMeReceiver ? `<span class="text-[#f87746] font-semibold">Please verify in bank</span>` : ''}
              ${isPending && isMePayer ? `<span class="text-[#6b7a74] font-medium">Awaiting receiver confirmation</span>` : ''}
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between sm:justify-end gap-3 self-end sm:self-auto shrink-0 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-[#e2e6de]">
          <div class="text-left sm:text-right">
            <div class="text-base font-black ${isPending ? 'text-[#f87746]' : isRejected ? 'text-rose-500 line-through' : 'text-[#10b981]'} font-mono">
              ${formatCurrency(exp.amount)}
            </div>
            <span class="text-[10px] text-[#6b7a74] font-mono">
              ${isPending ? 'PENDING VERIFICATION' : isRejected ? 'DECLINED' : 'SETTLED'}
            </span>
          </div>

          ${isPending && isMeReceiver ? `
            <div class="flex items-center gap-1.5">
              <button onclick="SoundFX.playClick(); confirmSettlementPayment('${exp.id}')" class="pill-button-accent py-1.5 px-3.5 text-xs flex items-center gap-1">
                <i class="fa-solid fa-check text-[10px]"></i>
                <span>Confirm</span>
              </button>
              <button onclick="SoundFX.playClick(); rejectSettlementPayment('${exp.id}')" class="pill-button-outline py-1.5 px-3 text-xs text-[#e11d48] border-rose-200 hover:bg-rose-50 flex items-center gap-1">
                <i class="fa-solid fa-xmark text-[10px]"></i>
                <span>Decline</span>
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // Normal Expense Card with Clear Half-Half / Split Breakdown
  const splits = getExpenseSplitShares(exp);
  const splitUsers = exp.splitBetween || [];
  const memberCount = splitUsers.length;
  const isMeInSplit = user && splitUsers.includes(user.id);
  const myShare = isMeInSplit ? (splits[user.id] || 0) : 0;
  const exactShare = Math.round(myShare * 100) / 100;

  // Split description text (e.g. "Half-Half (₹200 each)" or "Equal Split")
  let splitSummaryText = 'Split';
  if (exp.splitMode === 'equal' || !exp.splitMode) {
    if (memberCount === 2) {
      splitSummaryText = `Half-Half (₹${(Number(exp.amount) / 2).toFixed(0)} each)`;
    } else {
      splitSummaryText = `Equal (₹${(Number(exp.amount) / memberCount).toFixed(0)} / person • ${memberCount} members)`;
    }
  } else if (exp.splitMode === 'exact') {
    splitSummaryText = `Exact Custom Split (${memberCount} members)`;
  } else if (exp.splitMode === 'percent') {
    splitSummaryText = `Percentage Split (${memberCount} members)`;
  } else if (exp.splitMode === 'shares') {
    splitSummaryText = `Shares / Weighted Split (${memberCount} members)`;
  }

  // Perspective Badge for current user
  let userBadgeHTML = '';
  if (isMePayer) {
    const lentToOthers = Number(exp.amount) - (splits[user.id] || 0);
    userBadgeHTML = `
      <div class="text-right">
        <span class="pill-badge text-[10px] text-emerald-800 bg-emerald-50 border-emerald-200">
          +${formatCurrency(lentToOthers)} lent
        </span>
      </div>
    `;
  } else if (isMeInSplit) {
    userBadgeHTML = `
      <div class="text-right">
        <span class="pill-badge text-[10px] text-rose-800 bg-rose-50 border-rose-200">
          -${formatCurrency(myShare)} share
        </span>
      </div>
    `;
  } else {
    userBadgeHTML = `
      <div class="text-right">
        <span class="text-[10px] text-[#6b7a74] font-mono">Not involved</span>
      </div>
    `;
  }

  return `
    <div class="canvas-card-interactive p-4 sm:p-5 rounded-[22px] border border-[#e2e6de] bg-white hover:border-[#193c34]/30 space-y-3 text-xs">
      
      <!-- Expense Header Row -->
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-full bg-[#ecf1e8] text-[#193c34] flex items-center justify-center text-sm shrink-0 shadow-2xs">
            <i class="fa-solid ${cat.icon}"></i>
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="font-bold text-[#193c34] truncate text-xs sm:text-sm tracking-tight">${escapeHTML(exp.title)}</h3>
              ${exp.visibility !== 'public' ? `
                <span class="pill-badge text-[10px]" title="Visible only to involved members">
                  <i class="fa-solid fa-lock text-[8px]"></i> Involved
                </span>
              ` : ''}
              ${exp.isFlagged ? `
                <span class="pill-badge text-[10px] bg-rose-50 text-rose-700 border-rose-200">FLAGGED</span>
              ` : ''}
            </div>
            <div class="text-[11px] text-[#6b7a74] flex items-center gap-1.5 mt-0.5 truncate flex-wrap">
              <span>Paid by <strong class="text-[#193c34] font-bold">${isMePayer ? 'You' : escapeHTML(payer.name)}</strong></span>
              <span>•</span>
              <span>${realTimeStr}</span>
              <span>•</span>
              <span class="text-[#193c34] font-semibold">${splitSummaryText}</span>
            </div>
          </div>
        </div>

        <!-- Total Bill & Perspective -->
        <div class="text-right shrink-0">
          <div class="text-sm sm:text-base font-black text-[#193c34] font-mono">
            ${formatCurrency(exp.amount)}
          </div>
          ${userBadgeHTML}
        </div>
      </div>

      <!-- Optional Notes / Actions Bar -->
      <div class="flex items-center justify-between pt-2 text-[11px] text-[#6b7a74] border-t border-[#e2e6de]">
        <div class="flex items-center gap-2 truncate">
          ${exp.notes ? `<span class="italic text-[#6b7a74] truncate max-w-xs">"${escapeHTML(exp.notes)}"</span>` : ''}
          ${exp.receiptUrl ? `
            <button onclick="SoundFX.playClick(); openReceiptLightboxById('${exp.id}')" class="text-[#193c34] hover:text-[#f87746] flex items-center gap-1 font-bold text-[11px] transition-colors cursor-pointer">
              <i class="fa-solid fa-paperclip"></i> Receipt
            </button>
          ` : ''}
        </div>

        <div class="flex items-center gap-2 shrink-0">
          ${(!isMePayer && isMeInSplit) ? `
            <button onclick="SoundFX.playClick(); openSettleModal('${exp.payerId}', ${exactShare})" class="pill-button-accent py-1 px-3 text-[11px] flex items-center gap-1.5" title="Pay and settle your share of this bill">
              <i class="fa-solid fa-qrcode text-[10px]"></i> Settle ${formatCurrency(exactShare)}
            </button>
          ` : ''}
          <button onclick="SoundFX.playClick(); openReportModal('${exp.id}')" class="text-[#6b7a74] hover:text-[#f87746] text-xs p-1 transition-colors cursor-pointer" title="Flag expense">
            <i class="fa-regular fa-flag"></i>
          </button>
          ${(isMePayer || (user && user.role === 'admin')) ? `
            <button onclick="SoundFX.playClick(); handleDeleteExpense('${exp.id}')" class="text-[#6b7a74] hover:text-[#e11d48] text-xs p-1 transition-colors cursor-pointer" title="Delete expense">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          ` : ''}
        </div>
      </div>

    </div>
  `;
}

// Delete Expense Handler
function handleDeleteExpense(expId) {
  if (!confirm('Are you sure you want to delete this expense record?')) return;
  const target = AppState.expenses.find(e => e.id === expId);
  AppState.expenses = AppState.expenses.filter(e => e.id !== expId);
  saveData('expenses');
  if (DataStore.isCloudConnected) {
    DataStore.deleteFromFirestore(FIRESTORE_COLLECTIONS.EXPENSES, expId);
  }
  if (target) {
    logAction('DELETE_EXPENSE', `Deleted expense "${target.title || expId}" (₹${target.amount || 0})`);
  }
  showToast('Expense removed.', 'info');
  renderApp();
}

// =============================================================================
// VIEW 4: GROUP CHAT (Isolated per group)
// =============================================================================
function renderChatMessageHTML(msg) {
  const user = AppState.currentUser;
  const sender = AppState.users.find(u => u.id === msg.userId) || { name: 'Member' };
  const isMe = user && msg.userId === user.id;
  const realTime = formatRealTime(msg.timestamp);

  return `
    <div class="flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}">
      <img src="${sender.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'}" class="w-8 h-8 rounded-full object-cover ring-2 ring-[#193c34]/20 shrink-0" />
      <div class="max-w-[75%] space-y-1">
        <div class="flex items-center gap-2 ${isMe ? 'justify-end' : ''}">
          <span class="text-[10px] font-bold text-[#193c34]">${isMe ? 'You' : escapeHTML(sender.name)}</span>
          <span class="text-[9px] text-[#6b7a74] font-mono">${realTime}</span>
        </div>
        <div class="p-3.5 ${isMe ? 'bg-[#f87746] text-white rounded-[20px] rounded-tr-none' : 'bg-[#ecf1e8] text-[#193c34] rounded-[20px] rounded-tl-none border border-[#dfe5d5]'} shadow-2xs">
          ${escapeHTML(msg.text)}
        </div>
      </div>
    </div>
  `;
}

function getChatHTML() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) return getGroupGateHTML();

  const groupChats = AppState.chats.filter(c => c.groupId === activeGroup.id);

  return `
    <div class="w-full max-w-5xl mx-auto canvas-card p-0 rounded-[28px] flex flex-col h-[75vh] overflow-hidden animate-fade-in">
      
      <!-- Chat Header -->
      <div class="p-4 sm:p-5 border-b border-[#e2e6de] flex items-center justify-between shrink-0 bg-[#fafaf6]">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-full bg-[#193c34] text-white flex items-center justify-center text-sm shadow-xs">
            <i class="fa-solid fa-comments text-[#f87746]"></i>
          </div>
          <div>
            <h3 class="text-sm font-bold text-[#193c34]">${escapeHTML(activeGroup.name)} Discussion</h3>
            <p class="text-[11px] text-[#6b7a74]">${(activeGroup.members || []).length} members in ledger discussion</p>
          </div>
        </div>

        <button onclick="SoundFX.playClick(); openInviteModal()" class="pill-button-outline text-xs py-1.5 px-3">
          <i class="fa-solid fa-user-plus mr-1"></i> Invite
        </button>
      </div>

      <!-- Messages Stream -->
      <div id="chat-messages-stream" class="flex-1 p-4 sm:p-5 space-y-3 overflow-y-auto text-xs bg-white">
        ${groupChats.length === 0 ? `
          <div id="chat-empty-state" class="h-full flex flex-col items-center justify-center text-center text-[#6b7a74] space-y-2">
            <div class="w-12 h-12 rounded-full bg-[#ecf1e8] text-[#193c34] flex items-center justify-center text-lg">
              <i class="fa-regular fa-comment-dots text-[#f87746]"></i>
            </div>
            <p class="font-bold text-[#193c34]">No Messages Yet</p>
            <p class="text-xs text-[#6b7a74]">Send a note, receipt update, or settlement question to your team!</p>
          </div>
        ` : groupChats.map(msg => renderChatMessageHTML(msg)).join('')}
      </div>

      <!-- Chat Input Form (Full Pill Geometry) -->
      <form onsubmit="handleSendChatMessage(event)" class="p-3 sm:p-4 border-t border-[#e2e6de] flex items-center gap-2 shrink-0 bg-[#fafaf6]">
        <input
          type="text"
          id="chat-message-input"
          required
          placeholder="Type message or settlement update..."
          class="flex-1 px-4 py-2.5 rounded-full bg-white border border-[#e2e6de] text-[#193c34] text-xs focus:outline-none focus:ring-2 focus:ring-[#193c34]/20 shadow-2xs"
        />
        <button type="submit" class="pill-button-accent py-2.5 px-4 text-xs shrink-0 flex items-center gap-1.5">
          <i class="fa-solid fa-paper-plane text-xs"></i>
          <span class="hidden sm:inline">Send</span>
        </button>
      </form>

    </div>
  `;
}

function scrollChatToBottom() {
  const stream = document.getElementById('chat-messages-stream');
  if (stream) {
    stream.scrollTop = stream.scrollHeight;
  }
}

function handleSendChatMessage(e) {
  e.preventDefault();
  const input = document.getElementById('chat-message-input');
  const text = input.value.trim();
  if (!text || !AppState.currentUser || !AppState.selectedGroupId) return;

  const newMsg = {
    id: 'msg_' + Date.now(),
    groupId: AppState.selectedGroupId,
    userId: AppState.currentUser.id,
    text,
    timestamp: new Date().toISOString()
  };

  AppState.chats.push(newMsg);
  saveData('chats');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.CHATS, newMsg);
  }

  input.value = '';
  const stream = document.getElementById('chat-messages-stream');
  if (stream) {
    const emptyState = document.getElementById('chat-empty-state');
    if (emptyState) emptyState.remove();
    stream.insertAdjacentHTML('beforeend', renderChatMessageHTML(newMsg));
    scrollChatToBottom();
    input.focus();
  } else {
    renderTabContent();
    scrollChatToBottom();
  }
}

// =============================================================================
// VIEW 5: ADMIN DASHBOARD (Auditing & Moderation)
// =============================================================================
function getAdminHTML() {
  const user = AppState.currentUser;
  if (!user || user.role !== 'admin') {
    return `<div class="p-8 text-center text-rose-500 font-bold text-sm">Access Denied: Admin role required.</div>`;
  }

  const flaggedExpenses = AppState.expenses.filter(e => e.isFlagged);

  return `
    <div class="space-y-6 animate-fade-in">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <i class="fa-solid fa-shield-halved text-rose-500"></i> Platform Administration & Audit Logs
          </h1>
          <p class="text-xs text-slate-500">Review flagged bills, audit history, and manage users</p>
        </div>
      </div>

      <!-- Flagged Expenses Section -->
      <div class="glass-panel p-5 rounded-3xl border border-rose-200 dark:border-rose-900/60 shadow-sm space-y-3">
        <h3 class="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <i class="fa-solid fa-flag text-rose-500"></i> Flagged Expenses (${flaggedExpenses.length})
        </h3>
        ${flaggedExpenses.length === 0 ? `
          <p class="text-xs text-slate-400">No flagged expenses pending review.</p>
        ` : flaggedExpenses.map(exp => `
          <div class="p-3 bg-rose-50/50 dark:bg-rose-950/20 rounded-xl border border-rose-200 dark:border-rose-900/40 flex items-center justify-between text-xs">
            <div>
              <span class="font-bold text-slate-900 dark:text-white">${exp.title}</span>
              <p class="text-[11px] text-rose-600 font-semibold">Flag Reason: ${exp.flagReason || 'Reported by member'}</p>
            </div>
            <div class="flex items-center gap-2">
              <button onclick="handleUnflagExpense('${exp.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold">
                Approve (Dismiss)
              </button>
              <button onclick="handleDeleteExpense('${exp.id}')" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold">
                Delete Bill
              </button>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Audit Logs Table -->
      <div class="glass-panel p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <h3 class="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <i class="fa-solid fa-clock-rotate-left text-indigo-500"></i> Activity Audit History
        </h3>
        <div class="overflow-x-auto max-h-72">
          <table class="w-full text-xs text-left">
            <thead class="text-slate-400 uppercase text-[10px] border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th class="py-2">Timestamp (Real)</th>
                <th class="py-2">Action</th>
                <th class="py-2">Details</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              ${AppState.auditLogs.slice(0, 20).map(log => `
                <tr>
                  <td class="py-2 text-[11px] text-slate-400 font-mono">${formatRealTime(log.timestamp)}</td>
                  <td class="py-2 font-bold text-indigo-600 dark:text-indigo-400">${log.action}</td>
                  <td class="py-2">${log.details}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  `;
}

function handleUnflagExpense(expId) {
  const exp = AppState.expenses.find(e => e.id === expId);
  if (exp) {
    exp.isFlagged = false;
    delete exp.flagReason;
    saveData('expenses');
    if (DataStore.isCloudConnected) {
      DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.EXPENSES, exp);
    }
    showToast('Expense unflagged and verified.', 'success');
    renderApp();
  }
}

// =============================================================================
// PROPER FIREBASE AUTHENTICATION (Google OAuth + Email/Password + Realtime Sync)
// =============================================================================

let firebaseAuthIsSignUpMode = false;

// Initialize Firebase Auth Realtime Listener & Redirect Handler
function initFirebaseAuthListener() {
  if (typeof firebase === 'undefined' || !firebase.auth) return;

  try {
    // 1. Check for pending redirect result (important for mobile devices)
    firebase.auth().getRedirectResult().then(result => {
      if (result && result.user) {
        console.log("Firebase redirect auth result received:", result.user);
        handleFirebaseUserAuthenticated(result.user);
      }
    }).catch(err => {
      console.warn("Firebase redirect auth notice:", err);
    });

    // 2. Real-time Firebase Auth state change observer (ignore anonymous background sessions)
    firebase.auth().onAuthStateChanged(firebaseUser => {
      if (firebaseUser && !firebaseUser.isAnonymous) {
        console.log("Firebase Auth State Active:", firebaseUser.email, firebaseUser.uid);
        if (!AppState.currentUser || AppState.currentUser.id !== firebaseUser.uid) {
          handleFirebaseUserAuthenticated(firebaseUser);
        }
      } else {
        console.log("Firebase Auth State: No user signed in");
      }
    });
  } catch (e) {
    console.warn("Firebase auth listener setup notice:", e);
  }
}

// Open Auth Modal
function openAuthModal() {
  // If already logged in, prompt sign out
  if (AppState.currentUser) {
    handleSignOut();
    return;
  }

  // Detect file:// protocol and show security notice if opened locally
  const warningEl = document.getElementById('auth-file-protocol-warning');
  if (warningEl) {
    if (window.location.protocol === 'file:') {
      warningEl.classList.remove('hidden');
    } else {
      warningEl.classList.add('hidden');
    }
  }

  // Clear inputs
  const emailInput = document.getElementById('firebase-auth-email');
  const passInput = document.getElementById('firebase-auth-password');
  if (emailInput) emailInput.value = '';
  if (passInput) passInput.value = '';

  resetGoogleAuthButtons();
  openModal('modal-auth');
}

// Sign Out from Firebase and App
async function handleSignOut() {
  const currentUserName = AppState.currentUser ? AppState.currentUser.name : 'user';
  if (confirm(`Currently signed in as ${currentUserName}. Do you want to sign out?`)) {
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        await firebase.auth().signOut();
      }
    } catch (e) {
      console.warn("Firebase signout notice:", e);
    }
    if (DataStore && DataStore.clearListeners) {
      DataStore.clearListeners();
    }
    if (DataStore && DataStore.clearUnauthenticatedCache) {
      DataStore.clearUnauthenticatedCache();
    }
    AppState.currentUser = null;
    AppState.selectedGroupId = null;
    saveData('currentUser');
    saveData('selectedGroup');
    showToast('Signed out successfully. Session cache cleared.', 'info');
    renderApp();
  }
}

/**
 * Real Firebase Google Sign-In with GoogleAuthProvider
 * - Uses real Firebase Authentication popup
 * - provider.setCustomParameters({ prompt: 'select_account' }) forces Google prompt!
 * - Automatically registers user & redirects to UPI setup
 */
async function handleGoogleSignIn(e) {
  if (e && e.preventDefault) e.preventDefault();

  // 1. If running under file:// protocol, explain that Google OAuth requires HTTP/HTTPS origin
  if (window.location.protocol === 'file:') {
    const warningEl = document.getElementById('auth-file-protocol-warning');
    if (warningEl) warningEl.classList.remove('hidden');

    if (confirm('Google OAuth popup requires an HTTP origin (http://localhost:3000) for security reasons.\n\nClick OK to open http://localhost:3000 (run start_server.bat first).\nClick Cancel to choose an account from the local account chooser.')) {
      window.location.href = 'http://localhost:3000';
      return;
    } else {
      closeModal('modal-auth');
      openModal('modal-google-prompt');
      return;
    }
  }

  // 2. Real Firebase Google Sign-In
  if (typeof firebase === 'undefined' || !firebase.auth) {
    showToast('Firebase SDK is not loaded. Please check your internet connection.', 'error');
    return;
  }

  setGoogleAuthButtonLoading(true);

  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');
    // Ensure Google Account Chooser is ALWAYS shown:
    provider.setCustomParameters({
      prompt: 'select_account'
    });

    console.log("Initiating real Firebase Google OAuth popup...");
    const result = await firebase.auth().signInWithPopup(provider);
    if (result && result.user) {
      console.log("Firebase Google Auth Success:", result.user);
      await handleFirebaseUserAuthenticated(result.user);
      closeModal('modal-auth');
    }
  } catch (error) {
    console.error("Firebase Google Auth error:", error);

    if (error.code === 'auth/popup-blocked') {
      showToast('Popup was blocked by your browser. Attempting redirect sign-in...', 'warning');
      const provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await firebase.auth().signInWithRedirect(provider);
      return;
    } else if (error.code === 'auth/popup-closed-by-user') {
      showToast('Google sign-in popup was cancelled.', 'info');
    } else if (error.code === 'auth/operation-not-allowed') {
      showToast('Firebase Notice: Google Sign-in is not enabled/saved in Firebase Console.', 'error');
      openFirebaseConfigGuide();
    } else if (error.code === 'auth/unauthorized-domain') {
      showToast(`Domain "${window.location.hostname}" is not authorized in Firebase Console > Authentication > Settings.`, 'error');
      openFirebaseConfigGuide();
    } else {
      showToast(`Firebase Sign-In Notice: ${error.message}`, 'warning');
      openModal('modal-google-prompt');
    }
  } finally {
    setGoogleAuthButtonLoading(false);
  }
}

function setGoogleAuthButtonLoading(isLoading) {
  document.querySelectorAll('.btn-google-auth').forEach(btn => {
    btn.disabled = isLoading;
    if (isLoading) {
      btn.innerHTML = `
        <svg class="w-4 h-4 shrink-0 animate-spin" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
          <path class="opacity-75" fill="#4285F4" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        <span>Connecting Google...</span>
      `;
    } else {
      btn.innerHTML = `
        <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
        </svg>
        <span>Continue with Google</span>
      `;
    }
  });
}

function resetGoogleAuthButtons() {
  setGoogleAuthButtonLoading(false);
}

// Toggle Email Auth Mode (Sign In vs Create Account)
function toggleFirebaseEmailAuthMode() {
  firebaseAuthIsSignUpMode = !firebaseAuthIsSignUpMode;
  const badge = document.getElementById('auth-mode-badge');
  const submitText = document.getElementById('email-submit-text');
  const toggleBtn = document.getElementById('toggle-auth-mode-btn');

  if (badge) badge.textContent = firebaseAuthIsSignUpMode ? 'Create Account' : 'Sign In';
  if (submitText) submitText.textContent = firebaseAuthIsSignUpMode ? 'Create Account with Firebase' : 'Sign In with Firebase';
  if (toggleBtn) toggleBtn.textContent = firebaseAuthIsSignUpMode ? 'Already have an account? Sign in instead' : "Don't have an account? Create one with Firebase";
}

// Handle Firebase Email/Password Authentication
async function handleFirebaseEmailAuth(e) {
  if (e && e.preventDefault) e.preventDefault();
  const emailInput = document.getElementById('firebase-auth-email');
  const passInput = document.getElementById('firebase-auth-password');
  const email = emailInput ? emailInput.value.trim() : '';
  const password = passInput ? passInput.value : '';

  if (!email || !password) {
    showToast('Please enter both email and password.', 'warning');
    return;
  }

  if (typeof firebase === 'undefined' || !firebase.auth) {
    showToast('Firebase Auth SDK is not available.', 'error');
    return;
  }

  const submitBtn = document.getElementById('btn-firebase-email-submit');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> Authenticating...`;
  }

  try {
    let result;
    if (firebaseAuthIsSignUpMode) {
      result = await firebase.auth().createUserWithEmailAndPassword(email, password);
      showToast('Firebase account created successfully!', 'success');
    } else {
      result = await firebase.auth().signInWithEmailAndPassword(email, password);
      showToast('Signed in via Firebase Auth!', 'success');
    }

    if (result && result.user) {
      await handleFirebaseUserAuthenticated(result.user);
      closeModal('modal-auth');
    }
  } catch (err) {
    console.error("Firebase Email Auth Error:", err);
    if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
      showToast('Invalid credentials. If you are new, click "Create Account with Firebase".', 'warning');
    } else if (err.code === 'auth/email-already-in-use') {
      showToast('Email already in use. Switch to "Sign In" with your password.', 'info');
    } else if (err.code === 'auth/weak-password') {
      showToast('Password is too weak. Please use at least 6 characters.', 'warning');
    } else if (err.code === 'auth/operation-not-allowed') {
      showToast('Email/Password provider is disabled in Firebase Console. Enable it under Authentication > Sign-in method.', 'error');
      openFirebaseConfigGuide();
    } else {
      showToast(`Auth error: ${err.message}`, 'error');
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="fa-solid fa-lock text-[11px]"></i> <span id="email-submit-text">${firebaseAuthIsSignUpMode ? 'Create Account with Firebase' : 'Sign In with Firebase'}</span>`;
    }
  }
}

// Sync authenticated Firebase user to App State & Cloud Firestore
async function handleFirebaseUserAuthenticated(firebaseUser) {
  if (!firebaseUser || firebaseUser.isAnonymous) return;

  const email = (firebaseUser.email || '').trim().toLowerCase();
  const name = firebaseUser.displayName || (email ? email.split('@')[0] : 'User');
  const avatar = firebaseUser.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;
  const uid = firebaseUser.uid;

  // Find or register user
  let existingUser = AppState.users.find(u => u.id === uid || (u.email && email && u.email.toLowerCase() === email));

  if (existingUser) {
    existingUser.id = uid;
    existingUser.name = name;
    if (email) existingUser.email = email;
    if (avatar && (!existingUser.avatar || existingUser.avatar.includes('dicebear'))) {
      existingUser.avatar = avatar;
    }
  } else {
    existingUser = {
      id: uid,
      name: name,
      email: email,
      avatar: avatar,
      upiId: '',
      role: (email === 'mayank@gmail.com' || email.toLowerCase().includes('admin')) ? 'admin' : 'member',
      bio: 'Verified Firebase Member',
      status: 'active',
      createdAt: new Date().toISOString()
    };
    AppState.users.push(existingUser);
  }

  // Persist session
  AppState.currentUser = existingUser;
  saveData('currentUser');
  saveData('users');

  if (DataStore && DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.USERS, existingUser);
    DataStore.syncWithFirestore((col) => renderApp());
  }

  logAction('FIREBASE_AUTH_LOGIN', `User ${existingUser.name} (${existingUser.email}) authenticated via Firebase`);
  showToast(`Welcome, ${existingUser.name}! Authenticated with Firebase.`, 'success');

  renderApp();

  // If user doesn't have UPI ID configured, guide them to Add UPI ID modal
  setTimeout(() => {
    if (!existingUser.upiId) {
      openUpiOnboardModal();
    } else {
      handleUrlParameters();
    }
  }, 400);
}

// Open Firebase Setup Guide Modal
function openFirebaseConfigGuide() {
  openModal('modal-firebase-guide');
}

// Interactive Google Account Chooser (fallback / direct picker)
function confirmGoogleAccountLogin(name, email, avatar) {
  if (!name || !email) {
    showToast('Name and Google Email are required.', 'warning');
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  let user = AppState.users.find(u => (u.email || '').toLowerCase() === normalizedEmail);
  if (user) {
    user.name = name;
    user.email = normalizedEmail;
    if (avatar && (!user.avatar || user.avatar.includes('dicebear'))) {
      user.avatar = avatar;
    }
  } else {
    user = {
      id: 'usr_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 5),
      name: name,
      email: normalizedEmail,
      avatar: avatar || `https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80`,
      upiId: '',
      role: (email === 'mayank@gmail.com' || email.toLowerCase().includes('admin')) ? 'admin' : 'member',
      bio: 'Google Verified Member',
      status: 'active',
      createdAt: new Date().toISOString()
    };
    AppState.users.push(user);
    saveData('users');
    if (DataStore && DataStore.isCloudConnected) {
      DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.USERS, user);
    }
  }

  AppState.currentUser = user;
  saveData('currentUser');

  logAction('USER_LOGIN', `User ${user.name} (${user.email}) signed in`);

  closeModal('modal-google-prompt');
  closeModal('modal-auth');

  showToast(`Welcome, ${user.name}! Signed in.`, 'success');
  renderApp();

  setTimeout(() => {
    if (!user.upiId) {
      openUpiOnboardModal();
    } else {
      handleUrlParameters();
    }
  }, 350);
}

function toggleGoogleCustomAccountForm() {
  const form = document.getElementById('google-custom-account-form');
  const toggleBtn = document.getElementById('google-custom-account-toggle');
  if (form) {
    const isHidden = form.classList.contains('hidden');
    if (isHidden) {
      form.classList.remove('hidden');
      if (toggleBtn) toggleBtn.classList.add('hidden');
      const nameInput = document.getElementById('google-custom-name-input');
      if (nameInput) nameInput.focus();
    } else {
      form.classList.add('hidden');
      if (toggleBtn) toggleBtn.classList.remove('hidden');
    }
  }
}

function submitCustomGoogleAccount() {
  const nameInput = document.getElementById('google-custom-name-input');
  const emailInput = document.getElementById('google-custom-email-input');
  const name = nameInput ? nameInput.value.trim() : '';
  const email = emailInput ? emailInput.value.trim() : '';

  if (!name || !email) {
    showToast('Please enter your name and Google email address.', 'warning');
    return;
  }
  if (!email.includes('@')) {
    showToast('Please enter a valid email address.', 'warning');
    return;
  }

  const avatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;
  confirmGoogleAccountLogin(name, email, avatar);
}

// =============================================================================
// UPI ONBOARDING & SETTINGS
// =============================================================================

function openUpiOnboardModal() {
  const input = document.getElementById('onboard-upi-input');
  if (input && AppState.currentUser) {
    input.value = AppState.currentUser.upiId || '';
  }
  openModal('modal-upi-onboard');
}

function handleUpiOnboardSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('onboard-upi-input');
  const upiId = input.value.trim();

  if (!upiId || !AppState.currentUser) return;

  AppState.currentUser.upiId = upiId;
  const userInArr = AppState.users.find(u => u.id === AppState.currentUser.id);
  if (userInArr) userInArr.upiId = upiId;

  saveData('currentUser');
  saveData('users');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.USERS, AppState.currentUser);
  }

  closeModal('modal-upi-onboard');
  showToast(`UPI ID "${upiId}" saved! Instant QR codes activated.`, 'success');
  renderApp();
  handleUrlParameters();
}

function skipUpiOnboarding() {
  closeModal('modal-upi-onboard');
  showToast('You can add your UPI ID anytime in Settings.', 'info');
  handleUrlParameters();
}

function openUserProfileModal() {
  if (!AppState.currentUser) {
    openAuthModal();
    return;
  }
  document.getElementById('profile-name-field').value = AppState.currentUser.name || '';
  document.getElementById('profile-upi-field').value = AppState.currentUser.upiId || '';
  document.getElementById('profile-bio-field').value = AppState.currentUser.bio || '';

  // Telegram 1-Tap Sync Link
  const syncBtn = document.getElementById('profile-telegram-sync-btn');
  const badge = document.getElementById('profile-telegram-status-badge');
  if (syncBtn && AppState.currentUser) {
    syncBtn.href = `https://t.me/sharewiseprojectbot?start=sync_${AppState.currentUser.id}`;
  }
  if (badge && AppState.currentUser) {
    if (AppState.currentUser.telegramId) {
      badge.textContent = 'LINKED';
      badge.className = 'font-mono text-[9px] px-2 py-0.5 rounded-md font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20';
    } else {
      badge.textContent = 'UNLINKED';
      badge.className = 'font-mono text-[9px] px-2 py-0.5 rounded-md font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20';
    }
  }

  openModal('modal-profile');
}

function handleProfileUpdateSubmit(e) {
  e.preventDefault();
  if (!AppState.currentUser) return;

  const name = document.getElementById('profile-name-field').value.trim();
  const upiId = document.getElementById('profile-upi-field').value.trim();
  const bio = document.getElementById('profile-bio-field').value.trim();

  AppState.currentUser.name = name;
  AppState.currentUser.upiId = upiId;
  AppState.currentUser.bio = bio;

  const u = AppState.users.find(x => x.id === AppState.currentUser.id);
  if (u) {
    u.name = name;
    u.upiId = upiId;
    u.bio = bio;
  }

  saveData('currentUser');
  saveData('users');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.USERS, AppState.currentUser);
  }

  closeModal('modal-profile');
  showToast('Profile & UPI Settings saved!', 'success');
  renderApp();
}

// =============================================================================
// GROUP CREATION, INVITE KEYS & MEMBER MANAGEMENT
// =============================================================================

function openCreateGroupModal() {
  const nameEl = document.getElementById('group-name-input');
  const budgetEl = document.getElementById('group-budget-input');
  const descEl = document.getElementById('group-desc-input');
  if (nameEl) nameEl.value = '';
  if (budgetEl) budgetEl.value = '';
  if (descEl) descEl.value = '';
  openModal('modal-group');
  if (nameEl) setTimeout(() => nameEl.focus(), 60);
}

function handleCreateGroupSubmit(e) {
  e.preventDefault();
  if (!AppState.currentUser) return;

  const nameEl = document.getElementById('group-name-input');
  const budgetEl = document.getElementById('group-budget-input');
  const descEl = document.getElementById('group-desc-input');
  const name = nameEl.value.trim();
  const budget = parseFloat(budgetEl.value) || 0;
  const desc = descEl.value.trim();

  // Group creator is strictly the sole initial member (friends join via invite key/link)
  const selectedMembers = [AppState.currentUser.id];

  // 6-character clean unique invite code (e.g. SW-7X9K)
  const inviteCode = 'SW-' + Math.random().toString(36).substr(2, 4).toUpperCase();

  const newGroup = {
    id: 'grp_' + Date.now(),
    name,
    budget,
    description: desc,
    members: selectedMembers,
    admins: [AppState.currentUser.id],
    createdBy: AppState.currentUser.id,
    inviteCode,
    inviteKey: inviteCode,
    currency: '₹',
    createdAt: new Date().toISOString()
  };

  AppState.groups.push(newGroup);
  AppState.selectedGroupId = newGroup.id;
  AppState.activeTab = 'dashboard';
  saveData('groups');
  saveData('selectedGroup');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, newGroup);
  }

  nameEl.value = '';
  budgetEl.value = '';
  descEl.value = '';

  logAction('CREATE_GROUP', `Created group "${newGroup.name}" with key ${inviteCode}`);
  closeModal('modal-group');
  showToast(`Group "${newGroup.name}" created!`, 'success');
  renderApp();
}

// Join Group via Key Form Handler
function handleJoinKeyFormSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('group-gate-key-input');
  if (!input) return;
  handleJoinWithKey(input.value);
}

async function handleJoinWithKey(rawCode) {
  if (!rawCode) return;

  let cleanCode = rawCode.trim();
  if (cleanCode.includes('join=')) {
    cleanCode = cleanCode.split('join=')[1].split('&')[0];
  }
  cleanCode = decodeURIComponent(cleanCode).toUpperCase();

  if (!AppState.currentUser) {
    sessionStorage.setItem('sharewise_pending_join', cleanCode);
    showToast('Please sign in first to join this group.', 'info');
    openAuthModal();
    return;
  }

  let targetGroup = AppState.groups.find(g => 
    (g.inviteCode && g.inviteCode.toUpperCase() === cleanCode) ||
    (g.inviteKey && g.inviteKey.toUpperCase() === cleanCode)
  );

  // Query Firestore directly when joining a group not yet cached locally
  if (!targetGroup && DataStore && DataStore.findGroupByInviteKey) {
    targetGroup = await DataStore.findGroupByInviteKey(cleanCode);
    if (targetGroup) {
      const idx = AppState.groups.findIndex(g => g.id === targetGroup.id);
      if (idx >= 0) AppState.groups[idx] = targetGroup;
      else AppState.groups.push(targetGroup);
    }
  }

  if (!targetGroup) {
    showToast(`No group found with invite key "${cleanCode}".`, 'error');
    return;
  }

  targetGroup.members = targetGroup.members || [];
  if (!targetGroup.members.includes(AppState.currentUser.id)) {
    targetGroup.members.push(AppState.currentUser.id);
    saveData('groups');
    if (DataStore.isCloudConnected) {
      await DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, targetGroup);
    }
  }

  if (DataStore && DataStore.fetchGroupMembers) {
    await DataStore.fetchGroupMembers(targetGroup.members);
  }

  AppState.selectedGroupId = targetGroup.id;
  AppState.activeTab = 'dashboard';
  saveData('selectedGroup');
  if (DataStore && DataStore.isCloudConnected && DataStore.syncGroupChats) {
    DataStore.syncGroupChats(targetGroup.id, () => renderApp());
  }
  showToast(`Successfully joined "${targetGroup.name}"!`, 'success');
  renderApp();
}

// Invite Modal (Key + Link + WhatsApp)
function openInviteModal() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) {
    showToast('Please select a group first.', 'warning');
    return;
  }

  const effectiveKey = activeGroup.inviteCode || activeGroup.inviteKey || ('SW-' + activeGroup.id.slice(-4).toUpperCase());
  if (!activeGroup.inviteCode || !activeGroup.inviteKey) {
    activeGroup.inviteCode = effectiveKey;
    activeGroup.inviteKey = effectiveKey;
    saveData('groups');
    if (DataStore.isCloudConnected) {
      DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, activeGroup);
    }
  }

  const keyInput = document.getElementById('invite-modal-key-input');
  const linkInput = document.getElementById('invite-modal-link-input');

  const baseUrl = window.location.origin + window.location.pathname;
  const inviteLink = `${baseUrl}?join=${effectiveKey}`;

  if (keyInput) keyInput.value = effectiveKey;
  if (linkInput) linkInput.value = inviteLink;

  openModal('modal-invite');
}

function copyGroupInviteKey() {
  const keyInput = document.getElementById('invite-modal-key-input');
  if (keyInput) {
    navigator.clipboard.writeText(keyInput.value);
    showToast('Invite key copied to clipboard!', 'success');
  }
}

function copyGroupInviteLink() {
  const linkInput = document.getElementById('invite-modal-link-input');
  if (linkInput) {
    navigator.clipboard.writeText(linkInput.value);
    showToast('Direct join link copied to clipboard!', 'success');
  }
}

function shareInviteOnWhatsApp() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) return;

  const baseUrl = window.location.origin + window.location.pathname;
  const inviteLink = `${baseUrl}?join=${activeGroup.inviteCode}`;
  const text = encodeURIComponent(`Join our expense sharing group "${activeGroup.name}" on ShareWise: ${inviteLink} (Key: ${activeGroup.inviteCode})`);
  window.open(`https://wa.me/?text=${text}`, '_blank');
}

// Manage Group Members Modal (Add by email, Delete, Modify, Leave)
function openManageMembersModal() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) return;

  const subtitle = document.getElementById('manage-group-name-subtitle');
  if (subtitle) subtitle.textContent = `Managing members of "${activeGroup.name}"`;

  const effectiveKey = activeGroup.inviteCode || activeGroup.inviteKey || ('SW-' + activeGroup.id.slice(-4).toUpperCase());
  if (!activeGroup.inviteCode || !activeGroup.inviteKey) {
    activeGroup.inviteCode = effectiveKey;
    activeGroup.inviteKey = effectiveKey;
    saveData('groups');
    if (DataStore.isCloudConnected) {
      DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, activeGroup);
    }
  }

  const inviteCodeEl = document.getElementById('manage-group-invite-code-display');
  if (inviteCodeEl) {
    inviteCodeEl.textContent = effectiveKey;
  }

  const emailInput = document.getElementById('manage-add-user-email');
  if (emailInput) emailInput.value = '';

  const isGrpAdmin = isGroupAdmin(activeGroup, AppState.currentUser);
  const delBtn = document.getElementById('manage-delete-group-btn');
  if (delBtn) {
    if (isGrpAdmin) delBtn.classList.remove('hidden');
    else delBtn.classList.add('hidden');
  }
  const renameBtn = document.getElementById('manage-rename-group-btn');
  if (renameBtn) {
    if (isGrpAdmin) renameBtn.classList.remove('hidden');
    else renameBtn.classList.add('hidden');
  }

  renderManageMembersList();
  openModal('modal-manage-members');
}

function renderManageMembersList() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  const container = document.getElementById('manage-members-list-container');
  if (!activeGroup || !container) return;

  const isCurrentUserAdmin = isGroupAdmin(activeGroup, AppState.currentUser);
  const members = (activeGroup.members || []).map(uid => AppState.users.find(u => u.id === uid) || { id: uid, name: 'Member' });

  container.innerHTML = members.map(m => {
    const isMemberAdmin = (activeGroup.admins || []).includes(m.id) || activeGroup.createdBy === m.id;
    const isMe = AppState.currentUser && m.id === AppState.currentUser.id;

    return `
      <div class="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs">
        <div class="flex items-center gap-2.5">
          <img src="${m.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'}" class="w-8 h-8 rounded-full object-cover" />
          <div>
            <div class="flex items-center gap-1.5">
              <span class="font-bold text-slate-900 dark:text-white">${escapeHTML(m.name)} ${isMe ? '(You)' : ''}</span>
              <span class="text-[9px] font-bold px-1.5 py-0.2 rounded ${isMemberAdmin ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'}">
                ${isMemberAdmin ? 'Admin' : 'Member'}
              </span>
            </div>
            <p class="text-[10px] text-slate-400 font-mono">${m.upiId ? `UPI: ${escapeHTML(m.upiId)}` : 'No UPI set'}</p>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          ${isCurrentUserAdmin ? `
            <button onclick="handleToggleMemberRole('${m.id}')" class="px-2 py-1 rounded-lg text-[10px] font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
              ${isMemberAdmin ? 'Demote' : 'Make Admin'}
            </button>
            ${!isMe ? `
              <button onclick="handleRemoveMemberFromGroup('${m.id}')" class="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400" title="Remove member from group">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            ` : `
              <button onclick="handleLeaveGroup()" class="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400" title="Leave this group">
                <i class="fa-solid fa-arrow-right-from-bracket mr-1"></i>Leave
              </button>
            `}
          ` : (isMe ? `
            <button onclick="handleLeaveGroup()" class="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400" title="Leave this group">
              <i class="fa-solid fa-arrow-right-from-bracket mr-1"></i>Leave
            </button>
          ` : '')}
        </div>
      </div>
    `;
  }).join('');
}

// Add user securely by exact registered email (Targeted Firestore Query - Zero Data Leak)
async function handleAddUserByEmail() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  const emailInput = document.getElementById('manage-add-user-email');
  if (!activeGroup || !emailInput) return;

  const rawEmail = emailInput.value.trim();
  const email = rawEmail.toLowerCase();
  if (!email) {
    showToast('Please enter an email address.', 'warning');
    return;
  }

  // Look for registered user in local group member cache first
  let targetUser = (AppState.users || []).find(u => (u.email || '').trim().toLowerCase() === email);

  // If not in local cache, query Firestore (checks lowercase and original casing)
  if (!targetUser && DataStore && DataStore.findUserByEmail) {
    targetUser = await DataStore.findUserByEmail(rawEmail);
  }

  if (!targetUser) {
    showToast('No user registered with that email. Share the Group Invite Key or Link with them!', 'warning', 4000);
    return;
  }

  activeGroup.members = activeGroup.members || [];
  if (activeGroup.members.includes(targetUser.id)) {
    showToast(`${targetUser.name} is already a member of this group.`, 'info');
    return;
  }

  activeGroup.members.push(targetUser.id);
  saveData('groups');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, activeGroup);
  }

  emailInput.value = '';
  showToast(`Added ${targetUser.name} to the group!`, 'success');
  renderManageMembersList();
  renderApp();
}

// Leave Group (Can leave active group or any specified group)
function handleLeaveGroup(targetGroupId) {
  const groupId = targetGroupId || AppState.selectedGroupId;
  const group = AppState.groups.find(g => g.id === groupId);
  if (!group || !AppState.currentUser) return;

  const groupName = group.name || 'this group';
  if (!confirm(`Are you sure you want to leave "${groupName}"?\nYou will no longer have access to this group unless invited back.`)) {
    return;
  }

  const userId = AppState.currentUser.id;
  const otherMembers = (group.members || []).filter(id => id !== userId);
  const isOnlyAdmin = (group.admins || []).includes(userId) && (group.admins || []).length <= 1;

  if (isOnlyAdmin && otherMembers.length > 0) {
    // Automatically promote the first remaining member to admin
    group.admins = [otherMembers[0]];
  }

  // Remove user from members and admins
  group.members = (group.members || []).filter(id => id !== userId);
  group.admins = (group.admins || []).filter(id => id !== userId);

  // If no members left in the group, clean it up completely
  if (group.members.length === 0) {
    AppState.groups = AppState.groups.filter(g => g.id !== groupId);
    const associatedExp = AppState.expenses.filter(e => e.groupId === groupId);
    const associatedChats = (AppState.chats || []).filter(c => c.groupId === groupId);
    AppState.expenses = AppState.expenses.filter(e => e.groupId !== groupId);
    AppState.chats = (AppState.chats || []).filter(c => c.groupId !== groupId);

    saveData('groups');
    saveData('expenses');
    saveData('chats');

    if (DataStore.isCloudConnected) {
      DataStore.deleteFromFirestore(FIRESTORE_COLLECTIONS.GROUPS, groupId);
      associatedExp.forEach(e => DataStore.deleteFromFirestore(FIRESTORE_COLLECTIONS.EXPENSES, e.id));
      associatedChats.forEach(c => DataStore.deleteFromFirestore(FIRESTORE_COLLECTIONS.CHATS, c.id));
    }
  } else {
    saveData('groups');
    if (DataStore.isCloudConnected) {
      DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, group);
    }
  }

  closeModal('modal-manage-members');

  if (AppState.selectedGroupId === groupId) {
    AppState.selectedGroupId = null;
    AppState.activeTab = 'group_gate';
    saveData('selectedGroup');
  }

  showToast(`You have left "${groupName}".`, 'info');
  renderApp();
}

// Delete Group Permanently (Admin Only)
function handleDeleteGroup(targetGroupId) {
  const groupId = targetGroupId || AppState.selectedGroupId;
  const group = AppState.groups.find(g => g.id === groupId);
  if (!group || !AppState.currentUser) return;

  const isGrpAdmin = (group.admins || []).includes(AppState.currentUser.id) || group.createdBy === AppState.currentUser.id;
  if (!isGrpAdmin) {
    showToast('Only group admins have permission to delete this group.', 'error');
    return;
  }

  const groupName = group.name || 'this group';
  if (!confirm(`Are you sure you want to permanently delete the group "${groupName}"?\n\nAll group expenses, settlement records, and chats will be deleted for all members. This action is irreversible.`)) {
    return;
  }

  // 1. Remove group from state
  AppState.groups = AppState.groups.filter(g => g.id !== groupId);

  // 2. Remove all expenses and chats for this group
  const associatedExp = AppState.expenses.filter(e => e.groupId === groupId);
  const associatedChats = (AppState.chats || []).filter(c => c.groupId === groupId);
  AppState.expenses = AppState.expenses.filter(e => e.groupId !== groupId);
  AppState.chats = (AppState.chats || []).filter(c => c.groupId !== groupId);

  // 3. Save to storage
  saveData('groups');
  saveData('expenses');
  saveData('chats');

  // 4. Delete from cloud database
  if (DataStore.isCloudConnected) {
    DataStore.deleteFromFirestore(FIRESTORE_COLLECTIONS.GROUPS, groupId);
    associatedExp.forEach(e => DataStore.deleteFromFirestore(FIRESTORE_COLLECTIONS.EXPENSES, e.id));
    associatedChats.forEach(c => DataStore.deleteFromFirestore(FIRESTORE_COLLECTIONS.CHATS, c.id));
  }

  closeModal('modal-manage-members');

  // 5. If we were currently inside this group, return to Group Gate
  if (AppState.selectedGroupId === groupId) {
    AppState.selectedGroupId = null;
    AppState.activeTab = 'group_gate';
    saveData('selectedGroup');
  }

  showToast(`Group "${groupName}" and all its records were deleted.`, 'info');
  renderApp();
}

// Rename Group (Admin Only)
function openRenameGroupModal(targetGroupId) {
  const groupId = targetGroupId || AppState.selectedGroupId;
  const group = (AppState.groups || []).find(g => g.id === groupId);
  if (!group || !AppState.currentUser) return;

  if (!isGroupAdmin(group, AppState.currentUser)) {
    showToast('Only group admins have permission to rename this group.', 'error');
    return;
  }

  const idInput = document.getElementById('rename-group-id');
  const nameInput = document.getElementById('rename-group-name-input');
  if (idInput) idInput.value = group.id;
  if (nameInput) nameInput.value = group.name || '';

  openModal('modal-rename-group');
  if (nameInput) {
    setTimeout(() => {
      nameInput.focus();
      nameInput.select();
    }, 60);
  }
}

function handleRenameGroupSubmit(e) {
  e.preventDefault();
  if (!AppState.currentUser) return;

  const groupId = (document.getElementById('rename-group-id') || {}).value;
  const nameInput = document.getElementById('rename-group-name-input');
  const newName = nameInput ? nameInput.value.trim() : '';

  if (!newName) {
    showToast('Please enter a valid group name.', 'warning');
    return;
  }

  const group = (AppState.groups || []).find(g => g.id === groupId);
  if (!group) {
    showToast('Group not found.', 'error');
    closeModal('modal-rename-group');
    return;
  }

  if (!isGroupAdmin(group, AppState.currentUser)) {
    showToast('Only group admins have permission to rename this group.', 'error');
    closeModal('modal-rename-group');
    return;
  }

  const oldName = group.name || 'Group';
  if (newName === oldName) {
    closeModal('modal-rename-group');
    showToast('Group name unchanged.', 'info');
    return;
  }

  group.name = newName;
  group.updatedAt = new Date().toISOString();

  saveData('groups');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, group);
  }

  const manageSubtitle = document.getElementById('manage-group-name-subtitle');
  if (manageSubtitle && AppState.selectedGroupId === group.id) {
    manageSubtitle.textContent = `Managing members of "${newName}"`;
  }

  logAction('RENAME_GROUP', `Renamed group "${oldName}" to "${newName}"`);
  closeModal('modal-rename-group');
  showToast(`Group renamed to "${newName}"!`, 'success');
  renderApp();
}

function handleToggleMemberRole(userId) {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup || !isGroupAdmin(activeGroup, AppState.currentUser)) {
    showToast('Only group admins can change member roles.', 'error');
    return;
  }

  activeGroup.admins = activeGroup.admins || [];
  if (activeGroup.admins.includes(userId)) {
    if (activeGroup.admins.length <= 1) {
      showToast('A group must have at least one admin.', 'warning');
      return;
    }
    activeGroup.admins = activeGroup.admins.filter(id => id !== userId);
  } else {
    activeGroup.admins.push(userId);
  }

  saveData('groups');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, activeGroup);
  }
  renderManageMembersList();
  renderApp();
}

function handleRemoveMemberFromGroup(userId) {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup || !isGroupAdmin(activeGroup, AppState.currentUser)) {
    showToast('Only group admins can remove members.', 'error');
    return;
  }

  if (AppState.currentUser && userId === AppState.currentUser.id) {
    handleLeaveGroup();
    return;
  }

  if (!confirm('Remove this member from the group?')) return;

  activeGroup.members = (activeGroup.members || []).filter(id => id !== userId);
  activeGroup.admins = (activeGroup.admins || []).filter(id => id !== userId);

  saveData('groups');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.GROUPS, activeGroup);
  }

  showToast('Member removed from group.', 'info');
  openManageMembersModal();
  renderApp();
}

// =============================================================================
// ADD EXPENSE (Strictly Locked to Active Group + 4 Split Modes + OCR)
// =============================================================================

function openAddExpenseModal() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) {
    showToast('Please select a group first before adding expenses.', 'warning');
    returnToGroupGate();
    return;
  }

  // Set locked group name (No dropdown of other groups!)
  const lockedNameEl = document.getElementById('expense-locked-group-name');
  const lockedHintEl = document.getElementById('expense-modal-locked-group-hint');
  if (lockedNameEl) lockedNameEl.textContent = activeGroup.name;
  if (lockedHintEl) lockedHintEl.textContent = `Adding to: ${activeGroup.name}`;

  // Populate categories
  const catSelect = document.getElementById('expense-category');
  if (catSelect) {
    catSelect.innerHTML = AppState.categories
      .filter(c => c.id !== 'cat_settlement')
      .map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  }

  // Populate Payer dropdown (only members of this group!)
  const payerSelect = document.getElementById('expense-payer');
  if (payerSelect) {
    const members = (activeGroup.members || []).map(uid => AppState.users.find(u => u.id === uid) || { id: uid, name: 'Member' });
    payerSelect.innerHTML = members.map(m => `
      <option value="${m.id}" ${AppState.currentUser && m.id === AppState.currentUser.id ? 'selected' : ''}>
        ${m.name} ${AppState.currentUser && m.id === AppState.currentUser.id ? '(You)' : ''}
      </option>
    `).join('');
  }

  // Reset form fields & split tracking
  AppState.uncheckedSplitMembers = [];
  document.getElementById('expense-title').value = '';
  document.getElementById('expense-amount').value = '';
  document.getElementById('expense-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('expense-notes').value = '';
  document.getElementById('expense-receipt').value = '';
  const ocrUploadEl = document.getElementById('expense-ocr-upload');
  if (ocrUploadEl) ocrUploadEl.value = '';

  // Reset split mode to 'equal'
  setSplitMode('equal');

  // Default visibility to strictly involved members
  const visibilityCb = document.getElementById('expense-visibility-involved');
  if (visibilityCb) visibilityCb.checked = true;

  // Clear magic text input and feedback
  const magicInput = document.getElementById('expense-magic-text-input');
  const magicFeedback = document.getElementById('expense-magic-feedback');
  if (magicInput) magicInput.value = '';
  if (magicFeedback) {
    magicFeedback.textContent = '';
    magicFeedback.classList.add('hidden');
  }

  openModal('modal-expense');
}

// Smart Natural Language & WhatsApp Message Auto-Parser
function parseMagicExpenseText(rawText) {
  const text = (rawText || '').trim();
  if (!text) {
    showToast('Please enter or paste a message to parse.', 'warning');
    return;
  }

  // 1. Extract amount
  const amountMatch = text.match(/(?:(?:₹|rs\.?|inr)\s*)?(\d+(?:\.\d{1,2})?)(?:\s*(?:₹|rs\.?|inr))?/i);
  let amount = null;
  if (amountMatch) {
    amount = parseFloat(amountMatch[1]);
  }

  let remainder = amountMatch ? text.replace(amountMatch[0], ' ').trim() : text;

  // 2. Extract payer
  let payerName = null;
  const payerMatch = remainder.match(/(?:paid\s+by|by)\s+([a-zA-Z0-9_\s]+?)(?:\s+(?:split|for|in)|$)/i);
  if (payerMatch) {
    payerName = payerMatch[1].trim();
    remainder = remainder.replace(payerMatch[0], ' ').trim();
  }

  // 3. Extract split mode
  const splitMatch = remainder.match(/split\s+([a-zA-Z0-9_\s,]+)/i);
  if (splitMatch) {
    remainder = remainder.replace(splitMatch[0], ' ').trim();
  }

  // 4. Clean up title
  let title = remainder
    .replace(/^(for|on)\s+/i, '')
    .replace(/\s+(for|on)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title) title = 'Expense';
  title = title.charAt(0).toUpperCase() + title.slice(1);

  // Apply to Form Controls
  const titleInput = document.getElementById('expense-title');
  const amountInput = document.getElementById('expense-amount');
  const payerSelect = document.getElementById('expense-payer');
  const catSelect = document.getElementById('expense-category');
  const feedbackEl = document.getElementById('expense-magic-feedback');

  if (titleInput) titleInput.value = title;
  if (amountInput && amount) amountInput.value = amount;

  // Auto-select category
  if (catSelect) {
    const lower = title.toLowerCase();
    let detectedCat = 'cat_food';
    if (/cab|uber|ola|auto|petrol|diesel|travel|trip|flight|train|metro|bus/i.test(lower)) detectedCat = 'cat_travel';
    else if (/rent|flat|maid|cook|wifi|electricity|maintenance/i.test(lower)) detectedCat = 'cat_rent';
    else if (/grocery|groceries|blinkit|zepto|instamart|milk|veggies|fruits/i.test(lower)) detectedCat = 'cat_groceries';
    else if (/movie|cinema|netflix|spotify|game|match|bowling/i.test(lower)) detectedCat = 'cat_entertainment';
    else if (/recharge|bill|gas|sim|jio|airtel/i.test(lower)) detectedCat = 'cat_utilities';

    const opt = Array.from(catSelect.options).find(o => o.value === detectedCat);
    if (opt) catSelect.value = detectedCat;
  }

  // Auto-select Payer if mentioned
  if (payerSelect && payerName) {
    const matchedOpt = Array.from(payerSelect.options).find(o => o.textContent.toLowerCase().includes(payerName.toLowerCase()));
    if (matchedOpt) payerSelect.value = matchedOpt.value;
  }

  if (feedbackEl) {
    feedbackEl.innerHTML = `<span class="inline-flex items-center gap-1.5 font-mono text-emerald-600 dark:text-emerald-400 font-bold text-xs"><i class="fa-solid fa-check text-[10px]"></i> Parsed: "${title}" ${amount ? `(₹${amount})` : ''} ${payerName ? `paid by ${payerName}` : ''}</span>`;
    feedbackEl.classList.remove('hidden');
  }

  showToast(`Auto-filled: "${title}" ${amount ? `(₹${amount})` : ''}!`, 'success');
}

// Paste from Clipboard and Auto-Parse
async function pasteFromClipboardAndParse() {
  const inputEl = document.getElementById('expense-magic-text-input');
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        if (inputEl) inputEl.value = text.trim();
        parseMagicExpenseText(text.trim());
        return;
      }
    }
  } catch (err) {
    console.warn('Clipboard read failed or permission denied:', err);
  }

  if (inputEl) {
    inputEl.focus();
    showToast('Clipboard access was blocked. Please paste your text into the box.', 'info');
  }
}

// Pro Split Modes: equal | exact | percent | shares
function setSplitMode(mode) {
  AppState.splitMode = mode;
  AppState.customSplits = {};

  ['equal', 'exact', 'percent', 'shares'].forEach(m => {
    const tabBtn = document.getElementById(`split-tab-${m}`);
    if (tabBtn) {
      if (m === mode) {
        tabBtn.className = 'split-mode-tab active font-bold text-indigo-600 dark:text-indigo-400 py-1.5 px-2 rounded-lg bg-white dark:bg-slate-700 shadow-sm text-xs';
      } else {
        tabBtn.className = 'split-mode-tab text-slate-500 py-1.5 px-2 rounded-lg text-xs';
      }
    }
  });

  const labelEl = document.getElementById('split-mode-label');
  if (labelEl) {
    const labels = {
      equal: 'Half-Half / Equal',
      exact: 'Exact Amounts (₹)',
      percent: 'Percentages (%)',
      shares: 'Shares / Weights'
    };
    labelEl.textContent = labels[mode] || 'Equal';
  }

  renderSplitMembersList();
}

function handleExpenseAmountChange(val) {
  renderSplitMembersList();
}

function handleSplitMemberToggle(userId, isChecked) {
  AppState.uncheckedSplitMembers = AppState.uncheckedSplitMembers || [];
  if (isChecked) {
    AppState.uncheckedSplitMembers = AppState.uncheckedSplitMembers.filter(id => id !== userId);
  } else if (!AppState.uncheckedSplitMembers.includes(userId)) {
    AppState.uncheckedSplitMembers.push(userId);
  }
  renderSplitMembersList();
}

function validateAndUpdateSplitUI() {
  const msgEl = document.getElementById('split-validation-msg');
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) return { valid: true };

  const total = parseFloat((document.getElementById('expense-amount') || {}).value) || 0;
  const checkedBoxes = Array.from(document.querySelectorAll('.split-member-cb:checked')).map(cb => cb.value);

  const showError = (msg) => {
    if (msgEl) {
      msgEl.textContent = msg;
      msgEl.classList.remove('hidden');
    }
    return { valid: false, message: msg };
  };
  const clearError = () => {
    if (msgEl) {
      msgEl.textContent = '';
      msgEl.classList.add('hidden');
    }
    return { valid: true };
  };

  if (checkedBoxes.length === 0) {
    return showError('Select at least one member to split this expense.');
  }

  const mode = AppState.splitMode;
  if (mode === 'exact') {
    const sum = checkedBoxes.reduce((acc, uid) => acc + (parseFloat(AppState.customSplits[uid]) || 0), 0);
    if (total > 0 && Math.abs(sum - total) > 0.05) {
      const diff = Math.round((total - sum) * 100) / 100;
      const hint = diff > 0 ? `₹${diff} remaining` : `₹${Math.abs(diff)} over total`;
      return showError(`Exact split sums to ₹${Math.round(sum * 100) / 100} instead of ₹${total} (${hint}).`);
    }
  } else if (mode === 'percent') {
    const sumPct = checkedBoxes.reduce((acc, uid) => acc + (parseFloat(AppState.customSplits[uid]) || 0), 0);
    if (Math.abs(sumPct - 100) > 0.1) {
      const diffPct = Math.round((100 - sumPct) * 100) / 100;
      const hint = diffPct > 0 ? `${diffPct}% remaining` : `${Math.abs(diffPct)}% over 100%`;
      return showError(`Percentages total ${Math.round(sumPct * 100) / 100}% instead of 100% (${hint}).`);
    }
  } else if (mode === 'shares') {
    const sumShares = checkedBoxes.reduce((acc, uid) => {
      const raw = AppState.customSplits[uid];
      const w = (raw !== undefined && raw !== null && raw !== '') ? Math.max(0, parseFloat(raw) || 0) : 1;
      return acc + w;
    }, 0);
    if (sumShares <= 0) {
      return showError('Total shares must be greater than 0.');
    }
  }

  return clearError();
}

function renderSplitMembersList() {
  const container = document.getElementById('expense-split-members-list');
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!container || !activeGroup) return;

  const total = parseFloat((document.getElementById('expense-amount') || {}).value) || 0;
  const members = (activeGroup.members || []).map(uid => AppState.users.find(u => u.id === uid) || { id: uid, name: 'Member' });
  const unchecked = AppState.uncheckedSplitMembers || [];
  const checkedCount = members.filter(m => !unchecked.includes(m.id)).length;
  const mode = AppState.splitMode;

  container.innerHTML = members.map(m => {
    const isChecked = !unchecked.includes(m.id);
    const savedVal = AppState.customSplits[m.id];
    const hasSaved = savedVal !== undefined && savedVal !== null && savedVal !== '';
    let inputControl = '';

    if (mode === 'exact') {
      inputControl = `
        <div class="flex items-center gap-1">
          <span class="text-xs text-slate-400">₹</span>
          <input
            type="number"
            step="any"
            min="0"
            placeholder="0"
            value="${hasSaved ? savedVal : ''}"
            ${!isChecked ? 'disabled' : ''}
            data-uid="${m.id}"
            oninput="handleCustomSplitInput('${m.id}', this.value)"
            class="w-20 px-2 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold font-currency text-right ${!isChecked ? 'opacity-40' : ''}"
          />
        </div>
      `;
    } else if (mode === 'percent') {
      inputControl = `
        <div class="flex items-center gap-1">
          <input
            type="number"
            step="any"
            min="0"
            max="100"
            placeholder="${checkedCount > 0 ? (100 / checkedCount).toFixed(0) : 0}"
            value="${hasSaved ? savedVal : ''}"
            ${!isChecked ? 'disabled' : ''}
            data-uid="${m.id}"
            oninput="handleCustomSplitInput('${m.id}', this.value)"
            class="w-16 px-2 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-right ${!isChecked ? 'opacity-40' : ''}"
          />
          <span class="text-xs text-slate-400">%</span>
        </div>
      `;
    } else if (mode === 'shares') {
      inputControl = `
        <div class="flex items-center gap-1">
          <input
            type="number"
            min="0"
            step="1"
            value="${hasSaved ? savedVal : 1}"
            ${!isChecked ? 'disabled' : ''}
            data-uid="${m.id}"
            oninput="handleCustomSplitInput('${m.id}', this.value)"
            class="w-14 px-2 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-right ${!isChecked ? 'opacity-40' : ''}"
          />
          <span class="text-xs text-slate-400">shr</span>
        </div>
      `;
    } else {
      // Equal (only divide among checked members)
      const eqShare = isChecked && checkedCount > 0 ? (total / checkedCount) : 0;
      inputControl = `
        <span class="font-bold ${isChecked ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 line-through'} font-currency">
          ${formatCurrency(eqShare)}
        </span>
      `;
    }

    return `
      <div class="flex items-center justify-between py-1 px-1.5 text-xs">
        <label class="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" ${isChecked ? 'checked' : ''} value="${m.id}" onchange="handleSplitMemberToggle('${m.id}', this.checked)" class="rounded text-indigo-600 split-member-cb" />
          <span class="font-semibold text-slate-800 dark:text-slate-200">${escapeHTML(m.name)}</span>
        </label>
        <div>${inputControl}</div>
      </div>
    `;
  }).join('');

  validateAndUpdateSplitUI();
}

function handleCustomSplitInput(userId, val) {
  if (val === '' || val === null || val === undefined) {
    delete AppState.customSplits[userId];
  } else {
    AppState.customSplits[userId] = parseFloat(val) || 0;
  }
  validateAndUpdateSplitUI();
}

// Client-Side Receipt Image Attachment Handler (Compresses image so Firestore 1 MiB limit is respected)
function handleReceiptScan(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('Please select an image file (JPG, PNG, WebP).', 'warning');
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    showToast('Receipt image size exceeds 10MB limit.', 'error');
    return;
  }

  showToast('Compressing & attaching receipt image...', 'info', 1500);

  const reader = new FileReader();
  reader.onload = function(evt) {
    const rawDataUrl = evt.target.result;
    const img = new Image();
    img.onload = function() {
      try {
        const MAX_DIM = 1000;
        let width = img.width;
        let height = img.height;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width > height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let compressed = canvas.toDataURL('image/jpeg', 0.7);
        if (compressed.length > 700000) {
          compressed = canvas.toDataURL('image/jpeg', 0.45);
        }
        const receiptInput = document.getElementById('expense-receipt');
        if (receiptInput) {
          receiptInput.value = compressed;
        }
        showToast(`Receipt attached (${Math.round(compressed.length / 1024)}KB)!`, 'success');
      } catch (err) {
        const receiptInput = document.getElementById('expense-receipt');
        if (receiptInput) receiptInput.value = rawDataUrl;
        showToast(`Receipt attached: ${file.name}`, 'success');
      }
    };
    img.onerror = function() {
      showToast('Failed to process receipt image.', 'error');
    };
    img.src = rawDataUrl;
  };
  reader.onerror = function() {
    showToast('Failed to load image file.', 'error');
  };
  reader.readAsDataURL(file);
}

// Add Expense Form Submit Handler
function handleExpenseFormSubmit(e) {
  e.preventDefault();
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) return;

  const title = document.getElementById('expense-title').value.trim();
  const amount = parseFloat(document.getElementById('expense-amount').value);
  const categoryId = document.getElementById('expense-category').value;
  const payerId = document.getElementById('expense-payer').value;
  const date = document.getElementById('expense-date').value;
  const notes = document.getElementById('expense-notes').value.trim();
  const receiptUrl = document.getElementById('expense-receipt').value.trim();

  const memberCheckboxes = document.querySelectorAll('.split-member-cb:checked');
  const splitBetween = Array.from(memberCheckboxes).map(cb => cb.value);

  if (splitBetween.length === 0) {
    showToast('Please include at least one member in the split.', 'error');
    return;
  }

  const splitValidation = validateAndUpdateSplitUI();
  if (!splitValidation.valid) {
    showToast(splitValidation.message || 'Please fix the split breakdown before saving.', 'error');
    return;
  }

  const scopedCustomSplits = {};
  splitBetween.forEach(uid => {
    if (AppState.customSplits[uid] !== undefined) {
      scopedCustomSplits[uid] = AppState.customSplits[uid];
    }
  });

  const visibilityCb = document.getElementById('expense-visibility-involved');
  const onlyInvolved = visibilityCb ? visibilityCb.checked : true;

  const newExpense = {
    id: 'exp_' + Date.now(),
    title,
    amount,
    currency: '₹',
    groupId: activeGroup.id,
    categoryId,
    payerId,
    splitBetween,
    splitMode: AppState.splitMode,
    customSplits: scopedCustomSplits,
    visibility: onlyInvolved ? 'involved' : 'public',
    isPrivate: onlyInvolved,
    date,
    notes,
    receiptUrl,
    status: 'active',
    isFlagged: false,
    createdAt: new Date().toISOString(),
    timestamp: Date.now()
  };

  AppState.expenses.unshift(newExpense);
  saveData('expenses');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.EXPENSES, newExpense);
  }

  logAction('ADD_EXPENSE', `Added ₹${amount} for "${title}" in ${activeGroup.name}`);
  closeModal('modal-expense');
  showToast(`Recorded "${title}" (₹${amount})!`, 'success');

  // Trigger dynamic email dispatch with payment link
  dispatchExpenseEmails(newExpense, activeGroup);

  renderApp();
}

// =============================================================================
// EMAIL DISPATCH & AUTOMATED NOTIFICATION SERVICE (Gmail SMTP Gateway)
// =============================================================================

// Purge legacy third-party email config from browser storage
['sharewise_email_provider', 'sharewise_resend_api_key', 'sharewise_brevo_api_key', 'sharewise_emailjs_public_key', 'sharewise_emailjs_service_id', 'sharewise_emailjs_template_id', 'sharewise_email_sender_name'].forEach(k => {
  try { localStorage.removeItem(k); } catch (_) {}
});

const EmailService = {
  provider: 'gmail-smtp',
  senderName: 'ShareWise',
  senderEmail: '',
  autoDispatchEnabled: true,

  currentEmailDraft: {
    recipients: '',
    subject: '',
    body: '',
    html: '',
    payUrl: '',
    expenseTitle: '',
    amount: 0
  },

  getLogs() {
    try {
      return JSON.parse(localStorage.getItem('sharewise_email_dispatch_logs') || '[]');
    } catch (_) {
      return [];
    }
  },

  addLog(entry) {
    const logs = this.getLogs();
    const logItem = {
      id: 'elog_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      timestamp: new Date().toISOString(),
      ...entry
    };
    logs.unshift(logItem);
    if (logs.length > 50) logs.length = 50;
    try {
      localStorage.setItem('sharewise_email_dispatch_logs', JSON.stringify(logs));
    } catch (_) {}
    if (DataStore.isCloudConnected) {
      DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.EMAIL_LOGS, logItem);
    }
  }
};

/**
 * Generates responsive, brand-styled HTML email markup for ShareWise notifications.
 */
function generateShareWiseEmailHtml({ headline, badgeText, badgeColor = '#059669', rows = [], ctaText, ctaUrl, noticeText }) {
  // Ensure ctaUrl is canonical HTTPS to prevent spam filters flagging localhost/IP
  let safeCtaUrl = ctaUrl || 'https://sharewise-gules.vercel.app/';
  if (safeCtaUrl.includes('localhost') || safeCtaUrl.includes('127.0.0.1')) {
    safeCtaUrl = safeCtaUrl.replace(/http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/g, 'https://sharewise-gules.vercel.app');
  }

  const rowsHtml = rows.map(r => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #edf2f7;color:#64748b;font-size:13px;width:40%;">${r.label}</td>
      <td style="padding:10px 0;border-bottom:1px solid #edf2f7;color:#0f172a;font-size:13px;font-weight:600;text-align:right;">${r.value}</td>
    </tr>
  `).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${headline}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#334155;">
  <!-- Preheader preview text (Hidden from body, shows in mailbox snippet) -->
  <div style="display:none;font-size:1px;color:#f1f5f9;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;">
    ${headline} &bull; Check your group expenses on ShareWise.
  </div>

  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="border-bottom:3px solid #059669;padding:20px 24px;background:#f8fafc;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td>
              <h1 style="margin:0;font-size:18px;color:#059669;font-weight:800;letter-spacing:-0.3px;">ShareWise</h1>
              <p style="margin:4px 0 0 0;font-size:13px;color:#475569;font-weight:500;">${headline}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;margin-bottom:20px;">
          ${rowsHtml}
        </table>

        ${ctaText && safeCtaUrl ? `
        <div style="margin:24px 0;text-align:center;">
          <a href="${safeCtaUrl}" style="background-color:#059669;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:10px;font-weight:700;font-size:13px;display:inline-block;box-shadow:0 2px 4px rgba(5,150,105,0.2);">
            ${ctaText}
          </a>
        </div>` : ''}

        ${noticeText ? `
        <div style="margin-top:16px;padding:12px 14px;border-radius:10px;background-color:#f8fafc;border:1px solid #e2e8f0;font-size:11px;color:#64748b;line-height:1.5;text-align:center;">
          ${noticeText}
        </div>` : ''}
      </td>
    </tr>
    <tr>
      <td style="background:#f8fafc;padding:16px 24px;border-top:1px solid #e2e8f0;text-align:center;font-size:11px;color:#94a3b8;line-height:1.6;">
        You received this notification because you are a member of a group on ShareWise.<br>
        Sent via ShareWise &bull; <a href="https://sharewise-gules.vercel.app" style="color:#059669;text-decoration:none;font-weight:600;">Visit ShareWise</a>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Sends the current draft directly via Google Gmail Web Composer in a new tab.
 */
function sendEmailViaGmail() {
  const draft = EmailService.currentEmailDraft;
  if (!draft || !draft.recipients) {
    showToast('No recipient email available.', 'warning');
    return;
  }
  const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(draft.recipients)}&su=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
  window.open(url, '_blank');
  showToast('Opened pre-filled draft in Gmail!', 'success');
}

/**
 * Sends the current draft via default desktop or mobile mail application.
 */
function sendEmailViaDefaultClient() {
  const draft = EmailService.currentEmailDraft;
  if (!draft || !draft.recipients) {
    showToast('No recipient email available.', 'warning');
    return;
  }
  const mailto = `mailto:${encodeURIComponent(draft.recipients)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
  window.location.href = mailto;
  showToast('Opening default mail client...', 'info');
}

/**
 * Shares the notification draft on WhatsApp.
 */
function sendEmailViaWhatsApp() {
  const draft = EmailService.currentEmailDraft;
  const text = encodeURIComponent(`*${draft.subject}*\n\n${draft.body}`);
  window.open(`https://wa.me/?text=${text}`, '_blank');
}

/**
 * Copies full email text to clipboard.
 */
function copyEmailDraftText() {
  const draft = EmailService.currentEmailDraft;
  navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`);
  showToast('Email content copied to clipboard!', 'success');
}

/**
 * Copies dynamic payment link.
 */
function copyDynamicPaymentLink() {
  const linkEl = document.getElementById('email-dispatch-link');
  if (linkEl && linkEl.value) {
    navigator.clipboard.writeText(linkEl.value);
    showToast('Link copied to clipboard!', 'success');
  }
}

function getEmailApiUrl() {
  if (typeof window !== 'undefined' && window.location) {
    if (window.location.origin && window.location.origin.includes('vercel.app')) {
      return '/api/send-email';
    }
    if (window.location.port === '3000') {
      return '/api/send-email';
    }
  }
  return 'https://sharewise-gules.vercel.app/api/send-email';
}

/**
 * Core Automated Email Dispatcher.
 * Transmits emails in the background strictly via Gmail SMTP (Google App Password).
 * Zero popups for normal users.
 */
async function sendAutomatedEmailNotification({ to, subject, html, text, type = 'GENERAL', meta = {} }) {
  if (!to) {
    console.warn('sendAutomatedEmailNotification: No recipient specified');
    return { success: false, reason: 'no_recipient' };
  }

  // Determine target array
  const recipients = Array.isArray(to) ? to : [to];
  const validRecipients = recipients.map(e => String(e).trim()).filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (validRecipients.length === 0) {
    console.warn('sendAutomatedEmailNotification: No valid email address found in', to);
    return { success: false, reason: 'invalid_email' };
  }

  EmailService.currentEmailDraft = {
    recipients: validRecipients.join(', '),
    subject: subject,
    body: text,
    html: html,
    payUrl: meta.payUrl || '',
    expenseTitle: meta.expenseTitle || '',
    amount: meta.amount || 0
  };

  try {
    const activeSenderName = (AppState.currentUser && AppState.currentUser.name) ? AppState.currentUser.name : 'ShareWise';
    const payload = {
      to: validRecipients,
      subject,
      html,
      text,
      senderName: activeSenderName
    };

    let apiUrl = getEmailApiUrl();
    let res;
    try {
      res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if ((res.status === 404 || res.status === 405) && apiUrl !== 'https://sharewise-gules.vercel.app/api/send-email') {
        apiUrl = 'https://sharewise-gules.vercel.app/api/send-email';
        res = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }
    } catch (netErr) {
      if (apiUrl !== 'https://sharewise-gules.vercel.app/api/send-email') {
        apiUrl = 'https://sharewise-gules.vercel.app/api/send-email';
        res = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        throw netErr;
      }
    }

    const data = await res.json().catch(() => ({}));

    if (res.ok && data.success) {
      EmailService.addLog({
        type: type || 'GENERAL',
        to: validRecipients.join(', '),
        subject,
        status: 'delivered',
        provider: 'gmail-smtp',
        deliveryId: data.id || ''
      });
      logAction('EMAIL_AUTO_SENT', `Auto-dispatched ${type} email to ${validRecipients.join(', ')} via Gmail`);
      showToast(`Dispatched email to ${validRecipients.join(', ')}.`, 'success');
      return { success: true, provider: 'gmail-smtp', id: data.id };
    }

    // On failure, log error but NEVER open manual modal
    EmailService.addLog({
      type: type || 'GENERAL',
      to: validRecipients.join(', '),
      subject,
      status: 'error',
      provider: 'gmail-smtp',
      error: data.error || 'Server dispatch error'
    });
    console.warn('Email dispatch server response:', data);
    return { success: false, error: data.error };

  } catch (netErr) {
    console.warn('Email dispatch network error:', netErr);
    EmailService.addLog({
      type: type || 'GENERAL',
      to: validRecipients.join(', '),
      subject,
      status: 'offline',
      provider: 'gmail-smtp',
      error: netErr.message
    });
    return { success: false, error: netErr.message };
  }
}

/**
 * Dispatches bill notifications with dynamic payment links when an expense is added.
 * Sends individual emails to each member's actual registered email address.
 */
function dispatchExpenseEmails(expense, group) {
  const payer = AppState.users.find(u => u.id === expense.payerId) || { name: 'Member' };
  const splits = getExpenseSplitShares(expense);
  const recipientMembers = (expense.splitBetween || []).filter(uid => uid !== expense.payerId);

  if (recipientMembers.length === 0) return;

  let baseUrl = window.location.origin + window.location.pathname;
  if (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1') || !baseUrl.startsWith('http')) {
    baseUrl = 'https://sharewise-gules.vercel.app/';
  }

  recipientMembers.forEach(uid => {
    // Resolve member details
    const memberUser = AppState.users.find(u => u.id === uid)
      || (group.members && group.members.find(m => (m.id === uid || m.uid === uid)))
      || { name: 'Member', email: '' };

    let memberEmail = (memberUser.email || '').trim();
    if (!memberEmail && memberUser.name) {
      const match = AppState.users.find(u => u.name && u.name.toLowerCase() === memberUser.name.toLowerCase() && u.email);
      if (match) memberEmail = match.email.trim();
    }

    if (!memberEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(memberEmail)) {
      console.log(`[Email Dispatch] Skipped notification for member "${memberUser.name}" (${uid}): No valid email on file.`);
      return;
    }

    const memberShare = splits[uid] || (expense.amount / expense.splitBetween.length);
    const roundedShare = Math.round(memberShare * 100) / 100;
    const dynamicPayUrl = `${baseUrl}?group=${group.id}&payExpense=${expense.id}&amount=${roundedShare}&to=${expense.payerId}`;

    const cleanTitle = (expense.title || 'expense').replace(/["'\[\]]/g, '').trim();
    const subject = `${payer.name} added ${cleanTitle} in ${group.name}`;

    const textBody = `Hi ${memberUser.name},

${payer.name} recorded an expense on ShareWise:

Expense: ${expense.title}
Total Amount: Rs ${expense.amount}
Group: ${group.name}
Your Share: Rs ${roundedShare}

View group details:
${dynamicPayUrl}

Thanks,
${payer.name} via ShareWise`;

    const htmlBody = generateShareWiseEmailHtml({
      headline: `${payer.name} added an expense in ${group.name}`,
      rows: [
        { label: 'Expense', value: expense.title },
        { label: 'Added By', value: payer.name },
        { label: 'Group', value: group.name },
        { label: 'Total Amount', value: `₹${expense.amount}` },
        { label: 'Your Share', value: `₹${roundedShare}` }
      ],
      ctaText: 'View Group on ShareWise',
      ctaUrl: dynamicPayUrl,
      noticeText: 'View the full ledger and settle balances anytime on ShareWise.'
    });

    sendAutomatedEmailNotification({
      to: memberEmail,
      subject,
      html: htmlBody,
      text: textBody,
      type: 'EXPENSE_SPLIT',
      meta: {
        payUrl: dynamicPayUrl,
        expenseTitle: expense.title,
        amount: memberShare
      }
    });
  });
}

/**
 * Dispatches verification request email to receiver when a settlement payment is submitted.
 */
function dispatchSettlementVerificationEmail(settlementRecord, receiverUser) {
  const payer = AppState.currentUser || { name: settlementRecord.payerName || 'Member' };
  const group = AppState.groups.find(g => g.id === settlementRecord.groupId) || { name: 'Group' };

  let receiverEmail = (receiverUser && receiverUser.email) ? receiverUser.email.trim() : (settlementRecord.receiverEmail || '').trim();
  if (!receiverEmail && receiverUser && receiverUser.name) {
    const matched = AppState.users.find(u => u.name && u.name.toLowerCase() === receiverUser.name.toLowerCase() && u.email);
    if (matched) receiverEmail = matched.email.trim();
  }
  if (!receiverEmail && settlementRecord.receiverId) {
    const u = AppState.users.find(u => u.id === settlementRecord.receiverId && u.email);
    if (u) receiverEmail = u.email.trim();
  }

  if (!receiverEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(receiverEmail)) {
    console.log(`[Settlement Verification] Receiver "${receiverUser ? receiverUser.name : 'Unknown'}" has no valid email. Notification skipped.`);
    return;
  }

  let baseUrl = window.location.origin + window.location.pathname;
  if (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1') || !baseUrl.startsWith('http')) {
    baseUrl = 'https://sharewise-gules.vercel.app/';
  }
  const verifyUrl = `${baseUrl}?group=${group.id}&action=verify_settlement&id=${settlementRecord.id}`;

  const subject = `Payment verification from ${payer.name} in ${group.name}`;
  
  const textBody = `Hi ${receiverUser ? receiverUser.name : 'Member'},

${payer.name} has submitted a payment of Rs ${settlementRecord.amount} for "${group.name}".

Amount: Rs ${settlementRecord.amount}
Method: UPI Transfer
${settlementRecord.utr ? `Transaction Ref / UTR: ${settlementRecord.utr}\n` : ''}
Verify and confirm on ShareWise:
${verifyUrl}

Thanks,
ShareWise Team`;

  const htmlBody = generateShareWiseEmailHtml({
    headline: `Payment Verification for "${group.name}"`,
    rows: [
      { label: 'Payer', value: payer.name },
      { label: 'Group', value: group.name },
      { label: 'Payment Amount', value: `₹${settlementRecord.amount}` },
      { label: 'Transfer Method', value: 'UPI Transfer' },
      { label: 'Reference / UTR', value: settlementRecord.utr || 'Direct Transfer' }
    ],
    ctaText: 'Verify Payment on ShareWise',
    ctaUrl: verifyUrl,
    noticeText: 'Check your bank or UPI app, then confirm the payment on ShareWise.'
  });

  sendAutomatedEmailNotification({
    to: receiverEmail,
    subject,
    html: htmlBody,
    text: textBody,
    type: 'SETTLEMENT_VERIFY_REQUEST',
    meta: {
      payUrl: verifyUrl,
      expenseTitle: settlementRecord.title,
      amount: settlementRecord.amount
    }
  });
}

/**
 * Dispatches confirmation notification to payer when payment has been verified.
 */
function dispatchSettlementConfirmationEmail(settlementRecord) {
  const receiver = AppState.currentUser || { name: settlementRecord.receiverName || 'Receiver' };
  let payer = (settlementRecord.payerId ? AppState.users.find(u => u.id === settlementRecord.payerId) : null)
    || (settlementRecord.payerName ? { name: settlementRecord.payerName, email: settlementRecord.payerEmail } : null);

  if (!payer && settlementRecord.title && settlementRecord.title.includes('paid')) {
    const match = settlementRecord.title.match(/Payment:\s*(.+?)\s+paid\s+/i);
    if (match && match[1]) {
      const pName = match[1].trim();
      const matchedUser = AppState.users.find(u => u.name && u.name.toLowerCase() === pName.toLowerCase());
      payer = matchedUser || { name: pName, email: '' };
    }
  }

  if (!payer) payer = { name: 'Member', email: '' };
  const group = AppState.groups.find(g => g.id === settlementRecord.groupId) || { name: 'Group' };

  let targetEmail = (settlementRecord.payerEmail || payer.email || '').trim();
  if (!targetEmail && payer && payer.name) {
    const matched = AppState.users.find(u => u.name && u.name.toLowerCase() === payer.name.toLowerCase() && u.email);
    if (matched) targetEmail = matched.email.trim();
  }
  if (!targetEmail && settlementRecord.payerId) {
    const u = AppState.users.find(u => u.id === settlementRecord.payerId && u.email);
    if (u) targetEmail = u.email.trim();
  }

  if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    console.log(`[Settlement Confirmation] Payer "${payer.name}" has no valid email. Confirmation notification skipped.`);
    return;
  }

  let baseUrl = window.location.origin + window.location.pathname;
  if (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1') || !baseUrl.startsWith('http')) {
    baseUrl = 'https://sharewise-gules.vercel.app/';
  }
  const groupUrl = `${baseUrl}?group=${group.id}`;
  const subject = `Payment confirmed by ${receiver.name} in ${group.name}`;
  
  const textBody = `Hi ${payer.name},

${receiver.name} has confirmed your payment of Rs ${settlementRecord.amount} for "${group.name}".

Status: Confirmed & Settled
Amount: Rs ${settlementRecord.amount}
Group: ${group.name}

View group ledger:
${groupUrl}

Thanks,
ShareWise Team`;

  const htmlBody = generateShareWiseEmailHtml({
    headline: `Payment Confirmed in "${group.name}"`,
    rows: [
      { label: 'Confirmed By', value: receiver.name },
      { label: 'Group', value: group.name },
      { label: 'Amount Settled', value: `₹${settlementRecord.amount}` },
      { label: 'Status', value: 'Verified & Settled' }
    ],
    ctaText: 'View Group Ledger',
    ctaUrl: groupUrl,
    noticeText: 'Your payment was acknowledged. The group balance has been updated.'
  });

  sendAutomatedEmailNotification({
    to: targetEmail,
    subject,
    html: htmlBody,
    text: textBody,
    type: 'SETTLEMENT_CONFIRMED',
    meta: {
      payUrl: groupUrl,
      expenseTitle: settlementRecord.title,
      amount: settlementRecord.amount
    }
  });
}

/**
 * Dispatches notification to payer when receiver declines payment.
 */
function dispatchSettlementDeclinedEmail(settlementRecord) {
  const receiver = AppState.currentUser || { name: 'Receiver' };
  const payer = AppState.users.find(u => u.id === settlementRecord.payerId) || { name: 'Payer', email: '' };
  const group = AppState.groups.find(g => g.id === settlementRecord.groupId) || { name: 'Group' };

  let targetEmail = (payer.email || settlementRecord.payerEmail || '').trim();
  if (!targetEmail && payer && payer.name) {
    const matched = AppState.users.find(u => u.name && u.name.toLowerCase() === payer.name.toLowerCase() && u.email);
    if (matched) targetEmail = matched.email.trim();
  }
  if (!targetEmail && settlementRecord.payerId) {
    const u = AppState.users.find(u => u.id === settlementRecord.payerId && u.email);
    if (u) targetEmail = u.email.trim();
  }

  if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    console.log(`[Settlement Declined] Payer "${payer.name}" has no valid email. Declined notification skipped.`);
    return;
  }

  let baseUrl = window.location.origin + window.location.pathname;
  if (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1') || !baseUrl.startsWith('http')) {
    baseUrl = 'https://sharewise-gules.vercel.app/';
  }
  const groupUrl = `${baseUrl}?group=${group.id}`;

  const subject = `Payment update from ${receiver.name} in ${group.name}`;

  const textBody = `Hi ${payer.name},

${receiver.name} was unable to verify your payment of Rs ${settlementRecord.amount} in "${group.name}".

Status: Declined / Not Received
Amount: Rs ${settlementRecord.amount}
Group: ${group.name}

Please double-check your bank or UPI transaction reference (UTR) and try settling again.

View group ledger:
${groupUrl}

Thanks,
ShareWise Team`;

  const htmlBody = generateShareWiseEmailHtml({
    headline: 'Payment Verification Declined',
    badgeText: 'Payment Not Found &bull; Debt Active',
    badgeColor: '#e11d48',
    rows: [
      { label: 'Reviewed By', value: receiver.name },
      { label: 'Group', value: group.name },
      { label: 'Amount', value: `₹${settlementRecord.amount}` },
      { label: 'Status', value: '<span style="color:#e11d48;font-weight:700;">Declined / Not Received</span>' }
    ],
    ctaText: 'Check Group Ledger & Retry',
    ctaUrl: groupUrl,
    noticeText: 'Please verify the recipient UPI ID and transaction UTR. If funds were debited, share the screenshot with the receiver directly.'
  });

  sendAutomatedEmailNotification({
    to: targetEmail,
    subject,
    html: htmlBody,
    text: textBody,
    type: 'SETTLEMENT_DECLINED',
    meta: {
      payUrl: groupUrl,
      expenseTitle: settlementRecord.title,
      amount: settlementRecord.amount
    }
  });
}

/**
 * Saves Email Gateway configuration
 */
function saveEmailGatewaySettings(settings) {
  if (settings.provider) {
    EmailService.provider = settings.provider;
    localStorage.setItem('sharewise_email_provider', settings.provider);
  }
  if (settings.resendApiKey !== undefined) {
    EmailService.resendApiKey = settings.resendApiKey.trim();
    localStorage.setItem('sharewise_resend_api_key', EmailService.resendApiKey);
  }
  if (settings.brevoApiKey !== undefined) {
    EmailService.brevoApiKey = settings.brevoApiKey.trim();
    localStorage.setItem('sharewise_brevo_api_key', EmailService.brevoApiKey);
  }
  if (settings.emailjsPublicKey !== undefined) {
    EmailService.emailjsPublicKey = settings.emailjsPublicKey.trim();
    localStorage.setItem('sharewise_emailjs_public_key', EmailService.emailjsPublicKey);
  }
  if (settings.emailjsServiceId !== undefined) {
    EmailService.emailjsServiceId = settings.emailjsServiceId.trim();
    localStorage.setItem('sharewise_emailjs_service_id', EmailService.emailjsServiceId);
  }
  if (settings.emailjsTemplateId !== undefined) {
    EmailService.emailjsTemplateId = settings.emailjsTemplateId.trim();
    localStorage.setItem('sharewise_emailjs_template_id', EmailService.emailjsTemplateId);
  }
  if (settings.senderName !== undefined) {
    EmailService.senderName = settings.senderName.trim() || 'ShareWise';
    localStorage.setItem('sharewise_email_sender_name', EmailService.senderName);
  }
  if (settings.senderEmail !== undefined) {
    EmailService.senderEmail = settings.senderEmail.trim();
    localStorage.setItem('sharewise_email_sender_email', EmailService.senderEmail);
  }
  if (settings.autoDispatchEnabled !== undefined) {
    EmailService.autoDispatchEnabled = !!settings.autoDispatchEnabled;
    localStorage.setItem('sharewise_auto_dispatch_enabled', EmailService.autoDispatchEnabled ? 'true' : 'false');
  }

  showToast('Email gateway settings saved successfully!', 'success');
}

/**
 * Tests live email dispatch from app or admin
 */
async function testEmailGateway(targetEmail) {
  if (!targetEmail) {
    showToast('Please provide a recipient email address.', 'warning');
    return { success: false, error: 'Recipient email required' };
  }

  const subject = `ShareWise notification test - ${new Date().toLocaleTimeString()}`;
  const html = generateShareWiseEmailHtml({
    headline: 'Email Gateway Test Successful',
    badgeText: 'Verified &bull; Realtime Automated Dispatch',
    badgeColor: '#059669',
    rows: [
      { label: 'Service', value: 'ShareWise Automated Email Dispatch' },
      { label: 'Dispatched At', value: new Date().toLocaleString() },
      { label: 'Recipient', value: targetEmail },
      { label: 'Status', value: '<span style="color:#059669;font-weight:700;">Delivered Successfully</span>' }
    ],
    ctaText: 'Open ShareWise Platform',
    ctaUrl: 'https://sharewise-gules.vercel.app',
    noticeText: 'This test confirms that your automated email dispatch system is operational and delivering live notifications.'
  });

  return await sendAutomatedEmailNotification({
    to: targetEmail,
    subject,
    html,
    text: `ShareWise Email Gateway Test: System operational at ${new Date().toLocaleString()}`,
    type: 'TEST_DISPATCH',
    meta: { payUrl: window.location.origin }
  });
}

function openEmailSettingsModal() {
  // Deprecated: Email gateway runs fully automated in the cloud via Gmail SMTP
}

function handleAppSaveEmailSettings(e) {
  if (e) e.preventDefault();
}

async function handleAppTestEmail() {
  // Deprecated
}

// =============================================================================
// SETTLE UP & DYNAMIC UPI QR / DIRECT PAY NOW
// =============================================================================

function openSettleModal(toUserId = null, suggestedAmount = null) {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) {
    showToast('Please select a group first to settle payments.', 'warning');
    return;
  }

  const toSelect = document.getElementById('settle-to-user');
  const amountInput = document.getElementById('settle-amount');
  const utrInput = document.getElementById('settle-utr-input');

  if (utrInput) utrInput.value = '';

  // Populate members of this group (excluding current user)
  const otherMembers = (activeGroup.members || [])
    .filter(uid => !AppState.currentUser || uid !== AppState.currentUser.id)
    .map(uid => AppState.users.find(u => u.id === uid) || { id: uid, name: 'Member' });

  if (toSelect) {
    if (otherMembers.length === 0) {
      toSelect.innerHTML = `<option value="">No other members in this group yet</option>`;
    } else {
      toSelect.innerHTML = otherMembers.map(m => `
        <option value="${m.id}" ${toUserId && m.id === toUserId ? 'selected' : ''}>
          ${escapeHTML(m.name)} (${m.upiId ? `UPI: ${escapeHTML(m.upiId)}` : 'No UPI set'})
        </option>
      `).join('');
    }
  }

  if (amountInput) {
    const numAmt = Number(suggestedAmount);
    amountInput.value = (suggestedAmount !== null && !isNaN(numAmt) && numAmt > 0)
      ? (Math.round(numAmt * 100) / 100)
      : '';
  }

  openModal('modal-settle');
  requestAnimationFrame(() => updateSettleQrPreview());
}

function updateSettleQrPreview() {
  const toSelect = document.getElementById('settle-to-user');
  const amount = parseFloat((document.getElementById('settle-amount') || {}).value) || 0;
  const upiBadge = document.getElementById('settle-recipient-upi-badge');
  const directPayBtn = document.getElementById('settle-direct-pay-btn');
  const qrContainer = document.getElementById('settle-dynamic-qr-container');

  const disableDirectPay = (reasonMsg) => {
    if (directPayBtn) {
      directPayBtn.href = '#';
      directPayBtn.classList.add('opacity-50', 'pointer-events-none');
      directPayBtn.onclick = function(e) {
        e.preventDefault();
        showToast(reasonMsg, 'warning');
      };
    }
  };

  if (!toSelect || !toSelect.value) {
    if (upiBadge) upiBadge.textContent = 'No Recipient';
    if (qrContainer) {
      qrContainer.innerHTML = `<div class="text-[11px] text-zinc-400 px-3 text-center">Invite a member to this group first to generate a UPI QR code.</div>`;
    }
    disableDirectPay('Invite at least one other member to settle with.');
    return;
  }

  const toUserId = toSelect.value;
  const toUser = AppState.users.find(u => u.id === toUserId);
  if (!toUser) return;

  if (!toUser.upiId || !String(toUser.upiId).trim()) {
    if (upiBadge) upiBadge.textContent = 'UPI: Not configured';
    if (qrContainer) {
      qrContainer.innerHTML = `<div class="text-[11px] text-amber-600 dark:text-amber-400 font-semibold px-3 text-center"><i class="fa-solid fa-triangle-exclamation mb-1 block text-sm"></i>${escapeHTML(toUser.name)} hasn't set a UPI ID yet.</div>`;
    }
    disableDirectPay(`${toUser.name} has not configured their UPI ID yet.`);
    return;
  }

  const upiId = toUser.upiId.trim();
  if (upiBadge) upiBadge.textContent = `UPI: ${upiId}`;

  if (amount <= 0) {
    if (qrContainer) {
      qrContainer.innerHTML = `<div class="text-[11px] text-zinc-400 px-3 text-center">Enter a settlement amount above to generate the UPI QR code.</div>`;
    }
    disableDirectPay('Enter a settlement amount greater than ₹0.');
    return;
  }

  const roundedAmt = Math.round(amount * 100) / 100;
  const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(toUser.name)}&am=${roundedAmt}&cu=INR&tn=${encodeURIComponent('ShareWise Group Settlement')}`;

  if (directPayBtn) {
    directPayBtn.href = upiUrl;
    directPayBtn.classList.remove('opacity-50', 'pointer-events-none');
    directPayBtn.onclick = function() {
      showToast(`Redirecting to UPI payment app for ₹${roundedAmt}...`, 'info');
    };
  }

  // Instant client-side QR generation (0ms latency, works offline, zero server delay)
  if (qrContainer) {
    qrContainer.innerHTML = '';
    if (typeof QRCode !== 'undefined') {
      try {
        new QRCode(qrContainer, {
          text: upiUrl,
          width: 128,
          height: 128,
          colorDark: '#0f172a',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.M
        });
      } catch (err) {
        qrContainer.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiUrl)}" alt="UPI QR" class="w-32 h-32 object-contain" />`;
      }
    } else {
      qrContainer.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiUrl)}" alt="UPI QR" class="w-32 h-32 object-contain" />`;
    }
  }
}

function copyRecipientUpiId() {
  const toSelect = document.getElementById('settle-to-user');
  if (!toSelect) return;
  const toUserId = toSelect.value;
  const toUser = AppState.users.find(u => u.id === toUserId);
  if (toUser && toUser.upiId) {
    navigator.clipboard.writeText(toUser.upiId);
    showToast(`Copied UPI ID: ${toUser.upiId}`, 'success');
  } else {
    showToast('Recipient has not configured their UPI ID yet.', 'warning');
  }
}

/**
 * Handle Settlement Submit
 * - Creates settlement record with status = 'pending' (Awaiting receiver manual confirmation)
 * - Debt remains until confirmed so no false payments are recorded
 * - Triggers email verification dispatch to the receiver
 */
function handleSettleSubmit(e) {
  e.preventDefault();
  const toSelect = document.getElementById('settle-to-user');
  if (!toSelect) return;
  const toUserId = toSelect.value;
  const amount = parseFloat(document.getElementById('settle-amount').value);
  const utrInput = document.getElementById('settle-utr-input');
  const utr = utrInput ? utrInput.value.trim() : '';
  const toUser = AppState.users.find(u => u.id === toUserId);

  if (!toUserId) {
    showToast('Please invite another member to this group before recording a settlement.', 'warning');
    return;
  }

  if (!amount || amount <= 0 || !AppState.currentUser) {
    showToast('Please enter a valid payment amount.', 'error');
    return;
  }

  const settlementRecord = {
    id: 'exp_settle_' + Date.now(),
    title: `Payment: ${AppState.currentUser.name} paid ${toUser ? toUser.name : 'Member'}`,
    amount,
    currency: '₹',
    groupId: AppState.selectedGroupId,
    categoryId: 'cat_settlement',
    payerId: AppState.currentUser.id,
    payerName: AppState.currentUser.name,
    payerEmail: AppState.currentUser.email || '',
    receiverId: toUserId,
    receiverName: toUser ? toUser.name : 'Member',
    receiverEmail: (toUser && toUser.email) ? toUser.email : '',
    splitBetween: [toUserId],
    date: new Date().toISOString().split('T')[0],
    isSettlement: true,
    visibility: 'involved',
    isPrivate: true,
    status: 'pending', // PENDING RECEIVER CONFIRMATION
    utr: utr,
    notes: utr ? `UPI Ref: ${utr} (Pending Receiver Verification)` : 'Direct UPI payment submitted. Pending receiver verification.',
    createdAt: new Date().toISOString(),
    timestamp: Date.now()
  };

  AppState.expenses.unshift(settlementRecord);
  saveData('expenses');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.EXPENSES, settlementRecord);
  }

  logAction('SUBMIT_SETTLEMENT', `${AppState.currentUser.name} submitted ₹${amount} payment to ${toUser ? toUser.name : 'Member'} (Pending verification)`);
  closeModal('modal-settle');
  showToast(`Payment of ₹${amount} submitted! Waiting for ${toUser ? toUser.name : 'receiver'} to confirm.`, 'info', 5000);

  // Trigger verification email dispatch to receiver
  dispatchSettlementVerificationEmail(settlementRecord, toUser);

  renderApp();
}

/**
 * Receiver confirms payment receipt manually after checking bank/UPI.
 */
function confirmSettlementPayment(expenseId) {
  const exp = AppState.expenses.find(e => e.id === expenseId);
  if (!exp) return;

  if (AppState.currentUser && exp.receiverId !== AppState.currentUser.id && AppState.currentUser.role !== 'admin') {
    showToast('Only the payment receiver can confirm this payment.', 'error');
    return;
  }

  exp.status = 'confirmed';
  exp.confirmedAt = new Date().toISOString();
  saveData('expenses');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.EXPENSES, exp);
  }

  const payer = AppState.users.find(u => u.id === exp.payerId) || { name: 'Member' };
  logAction('CONFIRM_SETTLEMENT', `Confirmed receipt of ₹${exp.amount} from ${payer.name}`);
  showToast(`Payment of ₹${exp.amount} confirmed. Debt settled.`, 'success');

  // Trigger confirmation email to payer
  dispatchSettlementConfirmationEmail(exp);

  renderApp();
}

/**
 * Receiver declines payment if not received in their bank account.
 */
function rejectSettlementPayment(expenseId) {
  const exp = AppState.expenses.find(e => e.id === expenseId);
  if (!exp) return;

  if (AppState.currentUser && exp.receiverId !== AppState.currentUser.id && AppState.currentUser.role !== 'admin') {
    showToast('Only the payment receiver can decline this payment.', 'error');
    return;
  }

  if (!confirm('Are you sure you want to decline this payment? The debt will remain active and the payer will be informed.')) {
    return;
  }

  exp.status = 'rejected';
  exp.rejectedAt = new Date().toISOString();
  saveData('expenses');
  if (DataStore.isCloudConnected) {
    DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.EXPENSES, exp);
  }

  const payer = AppState.users.find(u => u.id === exp.payerId) || { name: 'Member' };
  logAction('REJECT_SETTLEMENT', `Declined payment of ₹${exp.amount} from ${payer.name} (Not received)`);
  showToast(`Payment of ₹${exp.amount} declined. Debt remains active.`, 'info');

  // Trigger decline notification email to payer
  dispatchSettlementDeclinedEmail(exp);

  renderApp();
}

// =============================================================================
// "WHO PAYS NEXT?" ROULETTE WHEEL (Fair Payer Selector)
// =============================================================================

let rouletteAnimationId = null;
let rouletteCurrentAngle = 0;

function openRouletteModal() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) {
    showToast('Please open or enter a group ledger first.', 'warning');
    return;
  }

  const suggestionBox = document.getElementById('roulette-smart-suggestion');
  const resultBox = document.getElementById('roulette-result-box');
  const spinBtn = document.getElementById('roulette-spin-btn');

  if (resultBox) {
    resultBox.innerHTML = '<p class="text-xs text-[#6b7a74] font-medium">Click "Spin the Wheel" to pick a fair payer!</p>';
  }
  if (spinBtn) {
    spinBtn.disabled = false;
    spinBtn.classList.remove('opacity-50', 'cursor-not-allowed');
  }

  // Smart Debt Recommendation: Check who owes the highest net debt in this ledger
  const debts = calculatePairwiseDebts(activeGroup.id);
  const highestDebtor = debts.length > 0 ? AppState.users.find(u => u.id === debts[0].from) : null;

  if (suggestionBox) {
    if (highestDebtor && debts[0] && debts[0].amount > 0) {
      suggestionBox.innerHTML = `
        <div class="flex items-start gap-2.5">
          <div class="w-6 h-6 rounded-full bg-[#f87746]/10 text-[#f87746] flex items-center justify-center shrink-0 text-xs mt-0.5">
            <i class="fa-solid fa-lightbulb"></i>
          </div>
          <div>
            <strong class="text-[#193c34]">Fair-Turn Suggestion:</strong>
            <p class="text-[11px] text-[#6b7a74] mt-0.5">
              <span class="font-bold text-[#193c34]">${highestDebtor.name}</span> currently has the highest net debt (${formatCurrency(debts[0].amount)}). It's mathematically their fair turn to cover the next bill!
            </p>
          </div>
        </div>
      `;
    } else {
      suggestionBox.innerHTML = `
        <div class="flex items-center gap-2.5">
          <div class="w-6 h-6 rounded-full bg-[#10b981]/10 text-[#10b981] flex items-center justify-center shrink-0 text-xs">
            <i class="fa-solid fa-circle-check"></i>
          </div>
          <div class="text-[11px] text-[#193c34]">
            <strong>Balanced Ledger:</strong> All member balances are settled up. Spin the wheel for a random payer!
          </div>
        </div>
      `;
    }
  }

  openModal('modal-roulette');
  setTimeout(() => {
    drawRouletteWheel(rouletteCurrentAngle || 0);
  }, 40);
}

function drawRouletteWheel(angle) {
  const canvas = document.getElementById('roulette-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) return;

  const members = (activeGroup.members || []).map(uid => AppState.users.find(u => u.id === uid) || { id: uid, name: 'Member' });
  const count = members.length;

  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;
  const radius = canvas.width / 2 - 12;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (count === 0) {
    ctx.save();
    ctx.fillStyle = '#6b7a74';
    ctx.font = '12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('No members in group', centerX, centerY);
    ctx.restore();
    return;
  }

  const arc = (2 * Math.PI) / count;

  // Safar-AI Serene Color Palette
  const colors = [
    '#193c34', // Deep Pine
    '#f87746', // Sunset Terracotta
    '#2d5a4e', // Forest Sage
    '#e06334', // Warm Coral
    '#407768', // Soft Pine
    '#d45427', // Burnt Terracotta
    '#10b981', // Signal Emerald
    '#c2410c'  // Deep Rust
  ];

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(angle);

  for (let i = 0; i < count; i++) {
    const sliceAngle = i * arc;
    ctx.beginPath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, sliceAngle, sliceAngle + arc);
    ctx.fill();
    ctx.strokeStyle = AppState.isDarkMode ? '#13221e' : '#fafaf6';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Member text label
    ctx.save();
    ctx.rotate(sliceAngle + arc / 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 3;
    const displayName = (members[i].name || 'Member').split(' ')[0];
    ctx.fillText(displayName, radius - 16, 0);
    ctx.restore();
  }

  // Outer border ring
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  ctx.strokeStyle = AppState.isDarkMode ? '#264339' : '#e2e6de';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Center hub
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, 2 * Math.PI);
  ctx.fillStyle = AppState.isDarkMode ? '#13221e' : '#fafaf6';
  ctx.shadowColor = AppState.isDarkMode ? 'rgba(0, 0, 0, 0.4)' : 'rgba(25, 60, 52, 0.15)';
  ctx.shadowBlur = 6;
  ctx.fill();
  ctx.strokeStyle = AppState.isDarkMode ? '#f87746' : '#193c34';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Center inner dot
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, 2 * Math.PI);
  ctx.fillStyle = '#f87746';
  ctx.fill();

  ctx.restore();
}

function spinRouletteWheel() {
  const activeGroup = AppState.groups.find(g => g.id === AppState.selectedGroupId);
  if (!activeGroup) return;

  const spinBtn = document.getElementById('roulette-spin-btn');
  const resultBox = document.getElementById('roulette-result-box');

  const members = (activeGroup.members || []).map(uid => AppState.users.find(u => u.id === uid) || { id: uid, name: 'Member' });
  const count = members.length;
  if (count === 0) {
    showToast('Add members to this group first.', 'warning');
    return;
  }

  if (spinBtn) {
    spinBtn.disabled = true;
    spinBtn.classList.add('opacity-50', 'cursor-not-allowed');
  }

  if (typeof SoundFX !== 'undefined' && SoundFX.playClick) {
    SoundFX.playClick();
  }

  if (resultBox) {
    resultBox.innerHTML = `
      <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ecf1e8] border border-[#dfe5d5] text-xs font-semibold text-[#193c34] animate-pulse">
        <i class="fa-solid fa-spinner fa-spin text-[#f87746]"></i>
        <span>Spinning wheel... Who will pay next?</span>
      </div>
    `;
  }

  // Cancel any existing animation
  if (rouletteAnimationId) {
    cancelAnimationFrame(rouletteAnimationId);
    rouletteAnimationId = null;
  }

  const initialAngle = rouletteCurrentAngle;
  // Multiple full rotations (5-8 full spins) + random destination slice
  const extraFullSpins = (5 + Math.floor(Math.random() * 4)) * (2 * Math.PI);
  const randomOffset = Math.random() * (2 * Math.PI);
  const totalRotation = extraFullSpins + randomOffset;
  const spinDuration = 3500;
  let startTime = null;

  function animate(timestamp) {
    if (!startTime) startTime = timestamp;
    const elapsed = timestamp - startTime;
    const progress = Math.min(1, elapsed / spinDuration);
    // Quintic deceleration for smooth stop
    const easeOut = 1 - Math.pow(1 - progress, 4);

    rouletteCurrentAngle = initialAngle + (totalRotation * easeOut);
    drawRouletteWheel(rouletteCurrentAngle);

    if (progress < 1) {
      rouletteAnimationId = requestAnimationFrame(animate);
    } else {
      cancelAnimationFrame(rouletteAnimationId);
      rouletteAnimationId = null;
      if (spinBtn) {
        spinBtn.disabled = false;
        spinBtn.classList.remove('opacity-50', 'cursor-not-allowed');
      }

      // Pointer is at the top (angle = 3*pi/2 = 270 deg)
      const arc = (2 * Math.PI) / count;
      const normalizedAngle = (rouletteCurrentAngle % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const pointerAngle = (3 * Math.PI / 2 - normalizedAngle + 4 * Math.PI) % (2 * Math.PI);
      const winnerIndex = Math.floor(pointerAngle / arc) % count;
      const winner = members[winnerIndex] || members[0];

      if (typeof SoundFX !== 'undefined' && SoundFX.playSuccess) {
        SoundFX.playSuccess();
      }

      if (resultBox) {
        resultBox.innerHTML = `
          <div class="p-3 sm:p-3.5 rounded-[20px] bg-[#ecf1e8] border border-[#dfe5d5] text-[#193c34] font-bold text-xs flex items-center justify-between gap-3 w-full animate-fade-in shadow-2xs">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-8 h-8 rounded-full bg-[#193c34] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                ${(winner.name || 'M').charAt(0).toUpperCase()}
              </div>
              <div class="text-left truncate">
                <div class="text-[10px] font-mono uppercase text-[#6b7a74]">Selected Payer</div>
                <div class="text-sm font-extrabold text-[#193c34] truncate">${winner.name}</div>
              </div>
            </div>
            <button onclick="closeModal('modal-roulette'); openAddExpenseModal(); prefillExpensePayer('${winner.id}');" class="pill-button-accent py-1.5 px-3.5 text-[11px] shrink-0 flex items-center gap-1 shadow-2xs cursor-pointer">
              <i class="fa-solid fa-plus text-[9px]"></i>
              <span>Record Bill</span>
            </button>
          </div>
        `;
      }
    }
  }

  rouletteAnimationId = requestAnimationFrame(animate);
}

function prefillExpensePayer(payerId) {
  setTimeout(() => {
    const payerSelect = document.getElementById('expense-payer');
    if (payerSelect && payerId) {
      payerSelect.value = payerId;
    }
  }, 100);
}

// =============================================================================
// MODAL & REPORT HANDLERS
// =============================================================================

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeModal(id) {
  if (id === 'modal-roulette' && rouletteAnimationId) {
    cancelAnimationFrame(rouletteAnimationId);
    rouletteAnimationId = null;
    const spinBtn = document.getElementById('roulette-spin-btn');
    if (spinBtn) {
      spinBtn.disabled = false;
      spinBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    }
  }
  const modal = document.getElementById(id);
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function openReceiptLightboxById(expId) {
  const exp = (AppState.expenses || []).find(e => e.id === expId);
  if (!exp || !exp.receiptUrl) return;
  openReceiptLightbox(exp.receiptUrl, exp.title || 'Receipt');
}

function openReceiptLightbox(url, title) {
  const img = document.getElementById('lightbox-image');
  const caption = document.getElementById('lightbox-caption');
  if (img && caption) {
    img.src = url;
    caption.textContent = `Receipt Proof: ${title}`;
    openModal('modal-lightbox');
  }
}

function openReportModal(expId) {
  document.getElementById('report-expense-id').value = expId;
  document.getElementById('report-notes').value = '';
  openModal('modal-report');
}

function handleReportSubmit(e) {
  e.preventDefault();
  const expId = document.getElementById('report-expense-id').value;
  const reason = document.getElementById('report-reason-select').value;
  const notes = document.getElementById('report-notes').value.trim();

  const exp = AppState.expenses.find(x => x.id === expId);
  if (exp) {
    exp.isFlagged = true;
    exp.flagReason = `${reason}: ${notes}`;
    saveData('expenses');
    if (DataStore.isCloudConnected) {
      DataStore.saveToFirestore(FIRESTORE_COLLECTIONS.EXPENSES, exp);
    }
    logAction('FLAG_EXPENSE', `Flagged expense "${exp.title}" (${reason})`);
    closeModal('modal-report');
    showToast('Report submitted for Administrator review.', 'warning');
    renderApp();
  }
}


// =============================================================================
// PROGRESSIVE WEB APP (PWA) & NATIVE INSTALLATION SUITE
// =============================================================================

let pwaDeferredPrompt = null;

// Register Service Worker smoothly without reload loops
if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.update().catch(() => {});
    }).catch((err) => {
      console.warn('ShareWise ServiceWorker registration notice:', err);
    });
  });
}

// Listen for browser installability event
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pwaDeferredPrompt = e;
  
  const installBtn = document.getElementById('btn-install-pwa');
  const banner = document.getElementById('pwa-install-banner');

  if (installBtn) installBtn.classList.remove('hidden');
  if (banner && !sessionStorage.getItem('sharewise_pwa_banner_dismissed')) {
    banner.classList.remove('hidden');
  }
});

// Detect when user successfully installs the app
window.addEventListener('appinstalled', () => {
  pwaDeferredPrompt = null;
  const installBtn = document.getElementById('btn-install-pwa');
  const banner = document.getElementById('pwa-install-banner');

  if (installBtn) installBtn.classList.add('hidden');
  if (banner) banner.classList.add('hidden');
  showToast('ShareWise installed successfully on your device.', 'success');
});

/**
 * Triggers native app installation dialog or shows platform guide
 */
function triggerPWAInstall() {
  if (pwaDeferredPrompt) {
    pwaDeferredPrompt.prompt();
    pwaDeferredPrompt.userChoice.then((choiceResult) => {
      if (choiceResult.outcome === 'accepted') {
        showToast('Installing ShareWise App...', 'info');
      }
      pwaDeferredPrompt = null;
    });
  } else {
    // If browser doesn't support beforeinstallprompt (e.g. Safari iOS or already installed)
    openModal('modal-pwa-install-guide');
  }
}

/**
 * Dismisses floating install banner for this session
 */
function dismissPWABanner() {
  const banner = document.getElementById('pwa-install-banner');
  if (banner) banner.classList.add('hidden');
  sessionStorage.setItem('sharewise_pwa_banner_dismissed', 'true');
}

// Window resize listener to ensure header tabs are strictly hidden on mobile (<768px)
window.addEventListener('resize', () => {
  const navTabs = document.getElementById('header-nav-tabs');
  if (navTabs) {
    if (AppState.selectedGroupId && window.innerWidth >= 768) {
      navTabs.style.display = 'flex';
      navTabs.className = 'header-desktop-tabs hidden md:flex items-center bg-[#ecf1e8] p-1 rounded-full border border-[#dfe5d5] shrink-0 mx-2';
    } else {
      navTabs.style.display = 'none';
      navTabs.className = 'header-desktop-tabs hidden';
    }
  }
});

// Native Android / PWA Web Share Target Auto-Interceptor
window.addEventListener('DOMContentLoaded', () => {
  try {
    const params = new URLSearchParams(window.location.search);
    const sharedText = params.get('share_text') || params.get('text') || params.get('title');
    if (sharedText && sharedText.trim()) {
      setTimeout(() => {
        if (!AppState.selectedGroupId && AppState.groups.length > 0) {
          AppState.selectedGroupId = AppState.groups[0].id;
          saveData('selectedGroup');
        }
        openAddExpenseModal();
        parseMagicExpenseText(sharedText.trim());
      }, 700);
    }
  } catch (e) {
    console.warn('Share target error:', e);
  }
});
