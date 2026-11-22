// =============================================================================
// ShareWise Telegram Bot Gateway (Full Conversational Finance Suite)
// 100% Free Forever • Sandboxed & Private • Zero personal chat access
//
// Optimized for Blazing Speed:
// - Fast In-Memory Cache with TTL (Groups, Users, Expenses, Sessions)
// - Parallel Non-blocking Network Requests
// - Direct Webhook Fast Replies
//
// Features:
// 1. Group Selection on Start (Numbered list -> View group details -> Choose Action)
// 2. Start Menu "Pending Payments & Pay Now" (See all dues across groups & pay via UPI QR)
// 3. Full Add Expense Wizard matching website:
//    - Title -> Amount -> Category -> Payer -> Split Method
// 4. Pro Split Types (Equal, Exact Amounts ₹, Percent %, Shares / Ratio)
// 5. Automated notifications to involved members with "Pay Now" dynamic UPI QR code
// 6. 1-Tap interactive payment verification between peers
// =============================================================================

const PROJECT_ID = 'sharewise-c1695';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';

// =============================================================================
// SPEED OPTIMIZATION: IN-MEMORY CACHE WITH TTL
// =============================================================================
const CACHE_TTL_USERS = 60000;    // 60s
const CACHE_TTL_GROUPS = 60000;   // 60s
const CACHE_TTL_EXPENSES = 15000; // 15s

const memoryCache = {
  users: null,
  usersTime: 0,
  groups: null,
  groupsTime: 0,
  expenses: null,
  expensesTime: 0,
  sessions: new Map()
};

function invalidateExpenseCache() {
  memoryCache.expenses = null;
  memoryCache.expensesTime = 0;
}

// =============================================================================
// FIRESTORE TYPED HELPERS
// =============================================================================
function toFirestoreFields(obj) {
  const fields = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined || val === null) continue;
    if (typeof val === 'string') {
      fields[key] = { stringValue: val };
    } else if (typeof val === 'number') {
      fields[key] = Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    } else if (typeof val === 'boolean') {
      fields[key] = { booleanValue: val };
    } else if (Array.isArray(val)) {
      fields[key] = {
        arrayValue: {
          values: val.map(v => typeof v === 'string' ? { stringValue: v } : { stringValue: String(v) })
        }
      };
    } else if (typeof val === 'object') {
      fields[key] = { mapValue: { fields: toFirestoreFields(val) } };
    }
  }
  return fields;
}

function fromFirestoreDoc(doc) {
  if (!doc || !doc.fields) return null;
  const res = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    if (v.stringValue !== undefined) res[k] = v.stringValue;
    else if (v.integerValue !== undefined) res[k] = parseInt(v.integerValue, 10);
    else if (v.doubleValue !== undefined) res[k] = v.doubleValue;
    else if (v.booleanValue !== undefined) res[k] = v.booleanValue;
    else if (v.arrayValue !== undefined) {
      res[k] = (v.arrayValue.values || []).map(item => item.stringValue !== undefined ? item.stringValue : item.integerValue !== undefined ? parseInt(item.integerValue, 10) : item);
    } else if (v.mapValue !== undefined) {
      res[k] = fromFirestoreDoc(v.mapValue);
    }
  }
  return res;
}

async function getFirestoreCollection(collectionName) {
  try {
    const res = await fetch(`${FIRESTORE_BASE}/${collectionName}?pageSize=100`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.documents || []).map(doc => {
      const parsed = fromFirestoreDoc(doc);
      if (parsed) {
        const docId = doc.name.split('/').pop();
        if (!parsed.id) parsed.id = docId;
      }
      return parsed;
    }).filter(Boolean);
  } catch (err) {
    console.error(`Error reading ${collectionName} from Firestore:`, err);
    return [];
  }
}

async function getFirestoreDoc(collectionName, docId) {
  try {
    const res = await fetch(`${FIRESTORE_BASE}/${collectionName}/${encodeURIComponent(docId)}`);
    if (!res.ok) return null;
    const doc = await res.json();
    const parsed = fromFirestoreDoc(doc);
    if (parsed && !parsed.id) parsed.id = docId;
    return parsed;
  } catch (_) {
    return null;
  }
}

async function insertFirestoreDoc(collectionName, docId, data) {
  const url = `${FIRESTORE_BASE}/${collectionName}?documentId=${encodeURIComponent(docId)}`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: toFirestoreFields(data) })
    });
    if (!res.ok) {
      const patchUrl = `${FIRESTORE_BASE}/${collectionName}/${encodeURIComponent(docId)}`;
      const patchRes = await fetch(patchUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: toFirestoreFields(data) })
      });
      return patchRes.json();
    }
    return res.json();
  } catch (err) {
    console.error(`Firestore insert error for ${collectionName}:`, err);
  }
}

async function deleteFirestoreDoc(collectionName, docId) {
  try {
    const url = `${FIRESTORE_BASE}/${collectionName}/${encodeURIComponent(docId)}`;
    await fetch(url, { method: 'DELETE' });
  } catch (_) {}
}

// Cached Getters
async function getCachedUsers() {
  const now = Date.now();
  if (memoryCache.users && (now - memoryCache.usersTime) < CACHE_TTL_USERS) {
    return memoryCache.users;
  }
  const users = await getFirestoreCollection('users');
  memoryCache.users = users;
  memoryCache.usersTime = now;
  return users;
}

async function getCachedGroups() {
  const now = Date.now();
  if (memoryCache.groups && (now - memoryCache.groupsTime) < CACHE_TTL_GROUPS) {
    return memoryCache.groups;
  }
  const groups = await getFirestoreCollection('groups');
  memoryCache.groups = groups;
  memoryCache.groupsTime = now;
  return groups;
}

async function getCachedExpenses() {
  const now = Date.now();
  if (memoryCache.expenses && (now - memoryCache.expensesTime) < CACHE_TTL_EXPENSES) {
    return memoryCache.expenses;
  }
  const expenses = await getFirestoreCollection('expenses');
  memoryCache.expenses = expenses;
  memoryCache.expensesTime = now;
  return expenses;
}

async function getSession(chatId) {
  if (memoryCache.sessions.has(chatId)) {
    return memoryCache.sessions.get(chatId);
  }
  const session = await getFirestoreDoc('telegram_sessions', chatId);
  if (session) memoryCache.sessions.set(chatId, session);
  return session;
}

async function saveSession(chatId, session) {
  memoryCache.sessions.set(chatId, session);
  insertFirestoreDoc('telegram_sessions', chatId, session).catch(console.error);
}

async function clearSession(chatId) {
  memoryCache.sessions.delete(chatId);
  deleteFirestoreDoc('telegram_sessions', chatId).catch(console.error);
}

async function parseRequestBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return new Promise((resolve) => {
    let bodyStr = '';
    req.on('data', chunk => { bodyStr += chunk; });
    req.on('end', () => {
      if (!bodyStr) return resolve({});
      try {
        resolve(JSON.parse(bodyStr));
      } catch (_) {
        resolve({});
      }
    });
  });
}

// =============================================================================
// TELEGRAM MESSAGING HELPERS
// =============================================================================
function sendTelegramReply(res, chatId, text, replyMarkup = null) {
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  const body = {
    method: 'sendMessage',
    chat_id: chatId,
    text,
    parse_mode: 'Markdown'
  };
  if (replyMarkup) body.reply_markup = replyMarkup;
  res.end(JSON.stringify(body));
}

async function sendDirectTelegramMessage(chatId, text, replyMarkup = null) {
  try {
    const body = {
      chat_id: chatId,
      text,
      parse_mode: 'Markdown'
    };
    if (replyMarkup) body.reply_markup = replyMarkup;
    return await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch (e) {
    console.error('Error sending direct telegram message:', e);
  }
}

async function sendDirectTelegramPhoto(chatId, photoUrl, caption, replyMarkup = null) {
  try {
    const body = {
      chat_id: chatId,
      photo: photoUrl,
      caption,
      parse_mode: 'Markdown'
    };
    if (replyMarkup) body.reply_markup = replyMarkup;
    return await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch (e) {
    console.error('Error sending direct photo:', e);
  }
}

function answerCallbackQuery(callbackQueryId, text = '') {
  fetch(`https://api.telegram.org/bot${BOT_TOKEN}/answerCallbackQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ callback_query_id: callbackQueryId, text })
  }).catch(() => {});
}

// =============================================================================
// SPLIT CALCULATION & DEBT RESOLVER (Matches Website 100%)
// =============================================================================
function calculateExpenseShares(exp, total, members) {
  const splitUsers = (exp.splitBetween && exp.splitBetween.length > 0) ? exp.splitBetween : members;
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
      shares[uid] = Math.round(((pct / 100) * total) * 100) / 100;
    });
  } else if (mode === 'shares') {
    let totalWeights = 0;
    splitUsers.forEach(uid => { totalWeights += (Number(custom[uid]) || 1); });
    splitUsers.forEach(uid => {
      const weight = Number(custom[uid]) || 1;
      const val = totalWeights > 0 ? (weight / totalWeights) * total : (total / splitUsers.length);
      shares[uid] = Math.round(val * 100) / 100;
    });
  } else {
    // Equal
    const eqShare = Math.round((total / splitUsers.length) * 100) / 100;
    splitUsers.forEach(uid => {
      shares[uid] = eqShare;
    });
  }

  return shares;
}

function calculateDebts(expenses, members, users) {
  const netBalances = {};
  members.forEach(mId => { netBalances[mId] = 0; });

  expenses.forEach(e => {
    if (e.status === 'rejected') return;
    const amount = Number(e.amount) || 0;
    const payerId = e.payerId;

    if (e.isSettlement || e.type === 'settlement' || (e.title && e.title.startsWith('Payment:'))) {
      if (e.status === 'confirmed' || e.status === 'settled') {
        const receiverId = e.receiverId || (e.splitBetween && e.splitBetween[0]);
        if (payerId && receiverId) {
          netBalances[payerId] = (netBalances[payerId] || 0) + amount;
          netBalances[receiverId] = (netBalances[receiverId] || 0) - amount;
        }
      }
      return;
    }

    const shares = calculateExpenseShares(e, amount, members);
    netBalances[payerId] = (netBalances[payerId] || 0) + amount;
    Object.entries(shares).forEach(([mId, share]) => {
      netBalances[mId] = (netBalances[mId] || 0) - share;
    });
  });

  const creditors = [];
  const debtors = [];
  Object.entries(netBalances).forEach(([userId, bal]) => {
    const val = Math.round(bal * 100) / 100;
    if (val > 0.05) creditors.push({ userId, amount: val });
    else if (val < -0.05) debtors.push({ userId, amount: -val });
  });

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const debts = [];
  let cIdx = 0, dIdx = 0;
  while (cIdx < creditors.length && dIdx < debtors.length) {
    const c = creditors[cIdx];
    const d = debtors[dIdx];
    const settleAmt = Math.min(c.amount, d.amount);
    if (settleAmt > 0.05) {
      debts.push({ from: d.userId, to: c.userId, amount: Math.round(settleAmt * 100) / 100 });
    }
    c.amount -= settleAmt;
    d.amount -= settleAmt;
    if (c.amount < 0.05) cIdx++;
    if (d.amount < 0.05) dIdx++;
  }

  return { netBalances, debts };
}

// Global Pending Dues Across All User Groups
function getUserPendingDues(userId, groups, allExpenses, allUsers) {
  const userGroups = groups.filter(g => (g.members || []).includes(userId));
  const dues = []; // What user owes others
  const receivables = []; // What others owe user

  for (const group of userGroups) {
    const groupExpenses = allExpenses.filter(e => e.groupId === group.id);
    const { debts } = calculateDebts(groupExpenses, group.members || [], allUsers);

    for (const d of debts) {
      if (d.from === userId) {
        const toUser = allUsers.find(u => u.id === d.to) || { id: d.to, name: 'Member' };
        dues.push({
          groupId: group.id,
          groupName: group.name,
          toUserId: toUser.id,
          toUserName: toUser.name,
          toUserUpi: toUser.upiId || null,
          amount: d.amount
        });
      } else if (d.to === userId) {
        const fromUser = allUsers.find(u => u.id === d.from) || { id: d.from, name: 'Member' };
        receivables.push({
          groupId: group.id,
          groupName: group.name,
          fromUserId: fromUser.id,
          fromUserName: fromUser.name,
          amount: d.amount
        });
      }
    }
  }

  return { dues, receivables };
}

// Flexible parser for member-value pairs (e.g. "Mayank 400, Pushkar 300" or "Mayank 60%, Pushkar 40%")
function parseMemberValues(text, groupMembers) {
  const result = {};
  const entries = text.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);

  if (entries.length === 1 && text.includes(' ') && !text.includes(',')) {
    const regex = /([a-zA-Z\s]+?)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*%?/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const namePart = match[1].trim().toLowerCase();
      const val = parseFloat(match[2]);
      const member = groupMembers.find(m => m.name.toLowerCase().includes(namePart) || namePart.includes(m.name.toLowerCase()));
      if (member) result[member.id] = val;
    }
    return result;
  }

  for (const entry of entries) {
    const match = entry.match(/([a-zA-Z\s]+?)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*%?/);
    if (match) {
      const namePart = match[1].trim().toLowerCase();
      const val = parseFloat(match[2]);
      const member = groupMembers.find(m => m.name.toLowerCase().includes(namePart) || namePart.includes(m.name.toLowerCase()));
      if (member) result[member.id] = val;
    }
  }
  return result;
}

// Generate Start Menu with Groups and Prominent Pending Payments Option
function renderStartMenu(user, activeGroupPool, allExpenses, allUsers) {
  const { dues, receivables } = getUserPendingDues(user.id, activeGroupPool, allExpenses, allUsers);
  const totalOwed = dues.reduce((sum, d) => sum + d.amount, 0);
  const totalReceivable = receivables.reduce((sum, r) => sum + r.amount, 0);

  const groupLines = activeGroupPool.map((g, idx) => `*${idx + 1}.* 👥 *${g.name}* (Code: \`${g.inviteCode || g.inviteKey || 'N/A'}\`)`).join('\n');

  let dueBadgeText = '';
  if (totalOwed > 0) {
    dueBadgeText = `\n💳 *Pending Dues:* You owe *₹${totalOwed.toLocaleString('en-IN')}* to group members.\n`;
  } else if (totalReceivable > 0) {
    dueBadgeText = `\n💰 *You are owed:* *₹${totalReceivable.toLocaleString('en-IN')}* by group members.\n`;
  } else {
    dueBadgeText = `\n🎉 *All Settled Up:* You have ₹0 pending dues.\n`;
  }

  const text = `👋 *Welcome to ShareWise, ${user.name}!*
${dueBadgeText}
📁 *Your ShareWise Groups:*
${groupLines}

👉 *Reply with a group number (e.g. \`1\`) or tap below:*`;

  const inlineKeyboard = [];

  // PROMINENT PENDING PAYMENTS BUTTON
  if (totalOwed > 0) {
    inlineKeyboard.push([{ text: `💳 Pay Pending Dues (₹${totalOwed.toLocaleString('en-IN')})`, callback_data: 'view_pending_dues' }]);
  } else {
    inlineKeyboard.push([{ text: '💳 View Pending Payments', callback_data: 'view_pending_dues' }]);
  }

  // Groups buttons
  activeGroupPool.forEach((g, idx) => {
    inlineKeyboard.push([{ text: `${idx + 1}. 👥 ${g.name}`, callback_data: `select_grp:${g.id}` }]);
  });

  return { text, keyboard: { inline_keyboard: inlineKeyboard } };
}

// Generate Group Details Screen Text & Menu
function renderGroupDashboard(group, expenses, allUsers) {
  const members = group.members || [];
  const groupExpenses = expenses.filter(e => e.groupId === group.id && !e.isSettlement && e.status !== 'rejected');
  const totalSpend = groupExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const { debts } = calculateDebts(expenses.filter(e => e.groupId === group.id), members, allUsers);

  const memberNames = members.map(mId => {
    const u = allUsers.find(user => user.id === mId);
    return u ? u.name : 'Member';
  }).join(', ');

  let debtText = debts.length === 0 ? '🎉 All settled up! No pending debts.' : debts.map(d => {
    const fromU = allUsers.find(u => u.id === d.from) || { name: 'Member' };
    const toU = allUsers.find(u => u.id === d.to) || { name: 'Member' };
    return `• *${fromU.name}* owes *${toU.name}* ₹${d.amount}`;
  }).slice(0, 5).join('\n');

  const text = `📁 *${group.name}*
🏷️ Code: \`${group.inviteCode || group.inviteKey || 'N/A'}\`
👥 Members (${members.length}): ${memberNames}
💰 Total Group Spend: *₹${totalSpend.toLocaleString('en-IN')}*

📊 *Current Settlements:*
${debtText}

👇 *What would you like to do in "${group.name}"?*`;

  const keyboard = {
    inline_keyboard: [
      [{ text: '💸 Add Expense', callback_data: `menu_add_expense:${group.id}` }],
      [
        { text: '📊 View Balance', callback_data: `menu_balance:${group.id}` },
        { text: '📋 Recent Expenses', callback_data: `menu_recent:${group.id}` }
      ],
      [{ text: '🔙 Choose Another Group', callback_data: 'menu_list_groups' }]
    ]
  };

  return { text, keyboard };
}

// Helper: Finalize Expense & Send Fast Parallel Notifications
async function finalizeExpense(chatId, draft, group, allUsers) {
  const expenseId = 'exp_' + Date.now();
  const splitBetween = draft.splitBetween || group.members || [draft.payerId];
  const totalAmount = draft.amount;
  const splitMode = draft.splitMode || 'equal';
  const customSplits = draft.customSplits || {};

  const newExpense = {
    id: expenseId,
    groupId: group.id,
    title: draft.title,
    amount: totalAmount,
    payerId: draft.payerId,
    categoryId: draft.categoryId || 'cat_food',
    splitMode,
    customSplits,
    splitBetween,
    visibility: 'public',
    notes: `Added via Telegram Bot`,
    createdAt: new Date().toISOString()
  };

  // Invalidate cache and persist
  invalidateExpenseCache();
  await insertFirestoreDoc('expenses', expenseId, newExpense);
  await clearSession(chatId);

  // Compute each person's exact share
  const shares = calculateExpenseShares(newExpense, totalAmount, group.members || []);

  const modeLabels = {
    equal: '= Equal',
    exact: '₹ Exact Amounts',
    percent: '% Percentage',
    shares: '⚖️ Shares'
  };

  let splitSummary = '';
  if (splitMode === 'equal') {
    const eqAmt = shares[splitBetween[0]] || (totalAmount / splitBetween.length).toFixed(0);
    splitSummary = `*₹${eqAmt} each* (${splitBetween.length} members)`;
  } else {
    splitSummary = splitBetween.map(uid => {
      const u = allUsers.find(user => user.id === uid) || { name: 'Member' };
      return `${u.name}: ₹${shares[uid] || 0}`;
    }).join(', ');
  }

  // Confirmation to user
  await sendDirectTelegramMessage(chatId,
`🎉 *Expense Successfully Recorded in "${group.name}"!*

📋 *${draft.title}*
💰 Total Amount: *₹${totalAmount.toLocaleString('en-IN')}*
👤 Paid by: *${draft.payerName}*
⚖️ Split (${modeLabels[splitMode]}): ${splitSummary}

🔗 [View in ShareWise](https://sharewise-gules.vercel.app)`
  );

  // Send fast parallel notifications to involved debtors
  const payerUser = allUsers.find(u => u.id === draft.payerId) || { name: draft.payerName };
  const notifyPromises = [];

  for (const memberId of splitBetween) {
    if (memberId === draft.payerId) continue;
    const shareAmt = shares[memberId];
    if (!shareAmt || shareAmt <= 0) continue;

    const memberUser = allUsers.find(u => u.id === memberId);
    if (memberUser && memberUser.telegramId) {
      const notifyText = `🔔 *New Expense Added in ${group.name}!*
📋 Item: *${draft.title}* (Total: ₹${totalAmount.toLocaleString('en-IN')})
👤 Paid by: *${payerUser.name}*

💸 *Your Share: ₹${shareAmt}*

You can settle this instantly via UPI:`;

      const payNowButton = {
        inline_keyboard: [
          [{ text: '💳 Pay Now (UPI QR)', callback_data: `pay_now:${expenseId}:${memberUser.id}:${payerUser.id}:${shareAmt}` }]
        ]
      };

      notifyPromises.push(sendDirectTelegramMessage(memberUser.telegramId, notifyText, payNowButton));
    }
  }

  await Promise.all(notifyPromises);
}

// =============================================================================
// MAIN WEBHOOK ROUTER
// =============================================================================
module.exports = async (req, res) => {
  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<h2>🟢 ShareWise Telegram Gateway Active</h2><p>Bot: @sharewiseprojectbot</p>`);
  }

  try {
    const update = await parseRequestBody(req);

    // -------------------------------------------------------------------------
    // 1. INLINE CALLBACK BUTTONS HANDLER
    // -------------------------------------------------------------------------
    if (update.callback_query) {
      const cb = update.callback_query;
      const data = cb.data || '';
      const chatId = String(cb.message.chat.id);
      const tgUserId = String(cb.from.id);

      // Fast ACK to Telegram
      answerCallbackQuery(cb.id);

      // Load fast cached users & groups
      const [allGroups, allUsers] = await Promise.all([
        getCachedGroups(),
        getCachedUsers()
      ]);

      const user = allUsers.find(u => u.telegramId && String(u.telegramId) === tgUserId) || {
        id: 'usr_tg_' + tgUserId,
        name: cb.from.first_name || 'Member',
        telegramId: tgUserId
      };

      // Action: View & Pay Pending Dues across all groups
      if (data === 'view_pending_dues') {
        const allExpenses = await getCachedExpenses();
        const userGroups = allGroups.filter(g => (g.members || []).includes(user.id));
        const activeGroupPool = userGroups.length > 0 ? userGroups : allGroups;
        const { dues, receivables } = getUserPendingDues(user.id, activeGroupPool, allExpenses, allUsers);
        const totalOwed = dues.reduce((sum, d) => sum + d.amount, 0);

        if (dues.length === 0) {
          let recText = '';
          if (receivables.length > 0) {
            const recList = receivables.map(r => `• *${r.fromUserName}* owes you *₹${r.amount}* in _${r.groupName}_`).join('\n');
            recText = `\n💰 *Members who owe you money:*\n${recList}\n`;
          }

          await sendDirectTelegramMessage(chatId,
`🎉 *All Settled Up!*

You do not owe any money in any of your groups. Outstanding balance: *₹0*.
${recText}
🔗 [Open ShareWise](https://sharewise-gules.vercel.app)`,
            {
              inline_keyboard: [
                [{ text: '📁 Back to Groups Menu', callback_data: 'menu_list_groups' }]
              ]
            }
          );
        } else {
          const duesList = dues.map((d, i) => `${i + 1}. In *${d.groupName}*:\n   You owe *${d.toUserName}* *₹${d.amount}*`).join('\n\n');

          const payButtons = dues.map(d => [{
            text: `💳 Pay ${d.toUserName} ₹${d.amount} (UPI QR)`,
            callback_data: `pay_debt:${d.groupId}:${user.id}:${d.toUserId}:${d.amount}`
          }]);

          payButtons.push([{ text: '🔙 Back to Groups Menu', callback_data: 'menu_list_groups' }]);

          await sendDirectTelegramMessage(chatId,
`💳 *Your Pending Dues (${dues.length}):*
💰 Total to pay: *₹${totalOwed.toLocaleString('en-IN')}*

${duesList}

👇 *Tap a button below to generate UPI QR and pay:*`,
            { inline_keyboard: payButtons }
          );
        }
      }

      // Action: Generate UPI QR for a specific debt settlement
      if (data.startsWith('pay_debt:')) {
        const [, grpId, debtorId, creditorId, amountStr] = data.split(':');
        const amount = parseFloat(amountStr);
        const creditorUser = allUsers.find(u => u.id === creditorId) || { name: 'Member' };
        const grp = allGroups.find(g => g.id === grpId) || { name: 'Group' };

        const upiId = creditorUser.upiId;

        if (!upiId) {
          await sendDirectTelegramMessage(chatId,
`⚠️ *${creditorUser.name} has not set their UPI ID yet in ShareWise.*

Please ask ${creditorUser.name} to enter their UPI ID in ShareWise (Profile ➔ UPI ID), or pay them directly in cash/personal UPI.`,
            {
              inline_keyboard: [
                [{ text: '🔙 Back to Pending Dues', callback_data: 'view_pending_dues' }]
              ]
            }
          );
        } else {
          const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(creditorUser.name)}&am=${amount}&tn=${encodeURIComponent(`ShareWise_${grp.name}`)}&cu=INR`;
          const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(upiUri)}`;

          const caption = `💳 *Pay ₹${amount} to ${creditorUser.name}*
📁 Group: *${grp.name}*
📱 UPI ID: \`${upiId}\`

1. Scan this QR using GPay / PhonePe / Paytm / BHIM.
2. After paying, tap **"I Have Paid (Verify)"** below so ${creditorUser.name} can confirm!`;

          const verifyButton = {
            inline_keyboard: [
              [{ text: '✅ I Have Paid (Verify)', callback_data: `verify_debt_settle:${grpId}:${debtorId}:${creditorId}:${amount}` }],
              [{ text: '🔙 Back to Pending Dues', callback_data: 'view_pending_dues' }]
            ]
          };

          await sendDirectTelegramPhoto(chatId, qrCodeUrl, caption, verifyButton);
        }
      }

      // Action: Verify general debt settlement request
      if (data.startsWith('verify_debt_settle:')) {
        const [, grpId, debtorId, creditorId, amountStr] = data.split(':');
        const amount = parseFloat(amountStr);
        const creditorUser = allUsers.find(u => u.id === creditorId) || { name: 'Member' };
        const debtorUser = allUsers.find(u => u.id === debtorId) || { name: 'Member' };
        const grp = allGroups.find(g => g.id === grpId) || { name: 'Group' };

        const settlementId = 'settle_' + Date.now();
        const settlementRecord = {
          id: settlementId,
          groupId: grpId,
          payerId: debtorId,
          receiverId: creditorId,
          amount: amount,
          title: `Settlement to ${creditorUser.name}`,
          isSettlement: true,
          status: 'pending',
          createdAt: new Date().toISOString()
        };

        await insertFirestoreDoc('expenses', settlementId, settlementRecord);
        invalidateExpenseCache();

        await sendDirectTelegramMessage(chatId,
`⏳ *Payment Reported!*

We have sent a verification prompt to *${creditorUser.name}*.
Once they check their bank/UPI app and tap **Confirm**, you will be notified and your debt in *${grp.name}* will be marked as settled!`,
          {
            inline_keyboard: [
              [{ text: '💳 View Remaining Dues', callback_data: 'view_pending_dues' }],
              [{ text: '📁 Groups Menu', callback_data: 'menu_list_groups' }]
            ]
          }
        );

        if (creditorUser.telegramId) {
          const receiverPrompt = `🔔 *Payment Verification Request*

*${debtorUser.name}* reported paying *₹${amount}* to your UPI (\`${creditorUser.upiId}\`) to settle their debt in *${grp.name}*.

Did you receive this money in your bank account?`;

          const verifyActions = {
            inline_keyboard: [
              [
                { text: '✅ Confirm Received', callback_data: `confirm_settle:${settlementId}:${debtorId}:${creditorId}:${amount}` },
                { text: '❌ Decline / Not Received', callback_data: `reject_settle:${settlementId}:${debtorId}:${creditorId}:${amount}` }
              ]
            ]
          };

          await sendDirectTelegramMessage(creditorUser.telegramId, receiverPrompt, verifyActions);
        }
      }

      // Action: Choose Group via inline button
      if (data.startsWith('select_grp:')) {
        const grpId = data.replace('select_grp:', '');
        const grp = allGroups.find(g => g.id === grpId);
        if (grp) {
          const allExpenses = await getCachedExpenses();
          const { text, keyboard } = renderGroupDashboard(grp, allExpenses, allUsers);
          await clearSession(chatId);
          await sendDirectTelegramMessage(chatId, text, keyboard);
        }
      }

      // Action: Return to Group List (Start Menu)
      if (data === 'menu_list_groups') {
        await clearSession(chatId);
        const allExpenses = await getCachedExpenses();
        const userGroups = allGroups.filter(g => (g.members || []).includes(user.id));
        const listGroups = userGroups.length > 0 ? userGroups : allGroups;

        const { text, keyboard } = renderStartMenu(user, listGroups, allExpenses, allUsers);
        await sendDirectTelegramMessage(chatId, text, keyboard);
      }

      // Action: Start Add Expense wizard from menu
      if (data.startsWith('menu_add_expense:')) {
        const grpId = data.replace('menu_add_expense:', '');
        const grp = allGroups.find(g => g.id === grpId) || allGroups[0];

        await saveSession(chatId, {
          step: 'awaiting_title',
          draft: { groupId: grp.id },
          updatedAt: new Date().toISOString()
        });

        await sendDirectTelegramMessage(chatId,
`📝 *Adding New Expense in "${grp.name}"*

Step 1 of 5:
🏷️ *What was this expense for?*
_(e.g. "Dinner at Haldiram's", "Uber Ride", "Groceries")_

_(Type "cancel" at any time to abort)_`
        );
      }

      // Action: View Balance
      if (data.startsWith('menu_balance:')) {
        const grpId = data.replace('menu_balance:', '');
        const grp = allGroups.find(g => g.id === grpId);
        if (grp) {
          const allExpenses = await getCachedExpenses();
          const { debts } = calculateDebts(allExpenses.filter(e => e.groupId === grp.id), grp.members || [], allUsers);
          let summary = debts.length === 0 ? '🎉 *All settled up!* No pending debts.' : debts.map(d => {
            const fromU = allUsers.find(u => u.id === d.from) || { name: 'Member' };
            const toU = allUsers.find(u => u.id === d.to) || { name: 'Member' };
            return `• *${fromU.name}* owes *${toU.name}* ₹${d.amount}`;
          }).join('\n');

          await sendDirectTelegramMessage(chatId,
`📊 *${grp.name} - Pairwise Debts:*
${summary}

🔗 [Open App](https://sharewise-gules.vercel.app)`,
            {
              inline_keyboard: [
                [{ text: '💸 Add Expense', callback_data: `menu_add_expense:${grp.id}` }],
                [{ text: '🔙 Back to Group Menu', callback_data: `select_grp:${grp.id}` }]
              ]
            }
          );
        }
      }

      // Action: View Recent Expenses
      if (data.startsWith('menu_recent:')) {
        const grpId = data.replace('menu_recent:', '');
        const grp = allGroups.find(g => g.id === grpId);
        if (grp) {
          const allExpenses = await getCachedExpenses();
          const recent = allExpenses.filter(e => e.groupId === grp.id && !e.isSettlement).slice(-5).reverse();
          const list = recent.length === 0 ? 'No expenses recorded yet.' : recent.map(e => {
            const payer = allUsers.find(u => u.id === e.payerId) || { name: 'Member' };
            return `• *${e.title}*: ₹${e.amount} (Paid by ${payer.name})`;
          }).join('\n');

          await sendDirectTelegramMessage(chatId,
`📋 *Recent Expenses in "${grp.name}":*
${list}

🔗 [Open ShareWise](https://sharewise-gules.vercel.app)`,
            {
              inline_keyboard: [
                [{ text: '💸 Add Expense', callback_data: `menu_add_expense:${grp.id}` }],
                [{ text: '🔙 Back to Group Menu', callback_data: `select_grp:${grp.id}` }]
              ]
            }
          );
        }
      }

      // Wizard Step: Category Selected
      if (data.startsWith('set_cat:')) {
        const catId = data.replace('set_cat:', '');
        const session = await getSession(chatId);
        if (session && session.draft) {
          session.draft.categoryId = catId;
          session.step = 'awaiting_payer';
          await saveSession(chatId, session);

          const grp = allGroups.find(g => g.id === session.draft.groupId) || allGroups[0];
          const members = (grp.members || []).map(mid => allUsers.find(u => u.id === mid) || { id: mid, name: 'Member' });

          const payerButtons = members.map(m => [{
            text: `👤 ${m.name}${m.id === user.id ? ' (You)' : ''}`,
            callback_data: `set_payer:${m.id}`
          }]);

          await sendDirectTelegramMessage(chatId,
`Step 4 of 5:
👤 *Who paid for this bill?*
Tap a member below:`,
            { inline_keyboard: payerButtons }
          );
        }
      }

      // Wizard Step: Payer Selected -> ASK FOR SPLIT TYPE
      if (data.startsWith('set_payer:')) {
        const payerId = data.replace('set_payer:', '');
        const session = await getSession(chatId);
        if (session && session.draft) {
          const payerUser = allUsers.find(u => u.id === payerId) || { id: payerId, name: 'Member' };
          session.draft.payerId = payerUser.id;
          session.draft.payerName = payerUser.name;
          session.step = 'awaiting_split_mode';
          await saveSession(chatId, session);

          // PRESENT ALL PRO SPLIT MODES
          await sendDirectTelegramMessage(chatId,
`👤 Paid by: *${payerUser.name}*
💰 Amount: *₹${session.draft.amount.toLocaleString('en-IN')}*

Step 5 of 5:
⚖️ *Choose Split Method:*
How should this expense be split?`,
            {
              inline_keyboard: [
                [
                  { text: '👥 = Equal', callback_data: 'split_type:equal' },
                  { text: '💵 ₹ Exact Amounts', callback_data: 'split_type:exact' }
                ],
                [
                  { text: '📊 % Percentage', callback_data: 'split_type:percent' },
                  { text: '⚖️ Shares / Ratio', callback_data: 'split_type:shares' }
                ]
              ]
            }
          );
        }
      }

      // Wizard Step: Split Mode Chosen
      if (data.startsWith('split_type:')) {
        const mode = data.replace('split_type:', '');
        const session = await getSession(chatId);
        if (session && session.draft) {
          const draft = session.draft;
          const grp = allGroups.find(g => g.id === draft.groupId) || allGroups[0];
          const groupMembers = (grp.members || []).map(mid => allUsers.find(u => u.id === mid) || { id: mid, name: 'Member' });
          const memberNamesList = groupMembers.map(m => m.name).join(', ');

          // MODE 1: EQUAL
          if (mode === 'equal') {
            await sendDirectTelegramMessage(chatId,
`👥 *= Equal Split*
Total: *₹${draft.amount.toLocaleString('en-IN')}*

Who shares this bill equally?`,
              {
                inline_keyboard: [
                  [{ text: `👥 Everyone in Group (${groupMembers.length} members)`, callback_data: 'split_eq:all' }],
                  [{ text: '✋ Only Specific Members', callback_data: 'split_eq:custom' }]
                ]
              }
            );
          }

          // MODE 2: EXACT AMOUNTS
          else if (mode === 'exact') {
            session.step = 'awaiting_exact_split';
            session.draft.splitMode = 'exact';
            await saveSession(chatId, session);

            await sendDirectTelegramMessage(chatId,
`💵 *Exact Amounts Split (₹)*
Total Bill: *₹${draft.amount.toLocaleString('en-IN')}*

👥 Available Members: ${memberNamesList}

Send the exact amount for each member like:
\`${groupMembers[0] ? groupMembers[0].name : 'Mayank'} 300, ${groupMembers[1] ? groupMembers[1].name : 'Pushkar'} 400\`

_(Total must sum up to ₹${draft.amount})_`
            );
          }

          // MODE 3: PERCENTAGE
          else if (mode === 'percent') {
            session.step = 'awaiting_percent_split';
            session.draft.splitMode = 'percent';
            await saveSession(chatId, session);

            await sendDirectTelegramMessage(chatId,
`📊 *Percentage Split (%)*
Total Bill: *₹${draft.amount.toLocaleString('en-IN')}*

👥 Available Members: ${memberNamesList}

Send percentage for each member like:
\`${groupMembers[0] ? groupMembers[0].name : 'Mayank'} 60%, ${groupMembers[1] ? groupMembers[1].name : 'Pushkar'} 40%\`

_(Percentages must sum up to 100%)_`
            );
          }

          // MODE 4: SHARES
          else if (mode === 'shares') {
            session.step = 'awaiting_shares_split';
            session.draft.splitMode = 'shares';
            await saveSession(chatId, session);

            await sendDirectTelegramMessage(chatId,
`⚖️ *Shares / Ratio Split*
Total Bill: *₹${draft.amount.toLocaleString('en-IN')}*

👥 Available Members: ${memberNamesList}

Send shares for each member like:
\`${groupMembers[0] ? groupMembers[0].name : 'Mayank'} 2, ${groupMembers[1] ? groupMembers[1].name : 'Pushkar'} 1\`
_(e.g. Mayank gets 2 shares, Pushkar gets 1 share)_`
            );
          }
        }
      }

      // Equal Split Sub-Choices
      if (data === 'split_eq:all') {
        const session = await getSession(chatId);
        if (session && session.draft) {
          const grp = allGroups.find(g => g.id === session.draft.groupId) || allGroups[0];
          session.draft.splitMode = 'equal';
          session.draft.splitBetween = grp.members || [session.draft.payerId];
          await finalizeExpense(chatId, session.draft, grp, allUsers);
        }
      }

      if (data === 'split_eq:custom') {
        const session = await getSession(chatId);
        if (session && session.draft) {
          session.step = 'awaiting_custom_split_names';
          session.draft.splitMode = 'equal';
          await saveSession(chatId, session);

          await sendDirectTelegramMessage(chatId,
`👥 *Type the names of the members involved in this split:*
_(e.g. "Mayank Pushkar" or "Mayank, Rahul")_`
          );
        }
      }

      // -----------------------------------------------------------------------
      // PAY NOW (UPI QR CODE GENERATION FOR EXPENSE)
      // -----------------------------------------------------------------------
      if (data.startsWith('pay_now:')) {
        const [, expenseId, debtorId, payerId, amountStr] = data.split(':');
        const amount = parseFloat(amountStr);
        const payerUser = allUsers.find(u => u.id === payerId) || { name: 'Payer' };
        const debtorUser = allUsers.find(u => u.id === debtorId) || { name: 'Member' };
        const allExpenses = await getCachedExpenses();
        const expense = allExpenses.find(e => e.id === expenseId) || { title: 'Expense' };

        const upiId = payerUser.upiId;

        if (!upiId) {
          await sendDirectTelegramMessage(chatId,
`⚠️ *${payerUser.name} has not set their UPI ID yet in ShareWise.*

Please ask ${payerUser.name} to enter their UPI ID in the ShareWise app (Profile ➔ UPI ID), or settle with them in cash/personal UPI.`
          );
        } else {
          const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payerUser.name)}&am=${amount}&tn=${encodeURIComponent(`ShareWise_${expense.title}`)}&cu=INR`;
          const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(upiUri)}`;

          const caption = `💳 *Pay ₹${amount} to ${payerUser.name}*
📱 UPI ID: \`${upiId}\`
📋 For: *${expense.title}*

1. Scan this QR with GPay / PhonePe / Paytm / BHIM.
2. After paying, tap **"I Have Paid (Verify)"** below so ${payerUser.name} can confirm!`;

          const verifyButton = {
            inline_keyboard: [
              [{ text: '✅ I Have Paid (Verify)', callback_data: `verify_paid:${expenseId}:${debtorId}:${payerId}:${amount}` }]
            ]
          };

          await sendDirectTelegramPhoto(chatId, qrCodeUrl, caption, verifyButton);
        }
      }

      // -----------------------------------------------------------------------
      // PAYMENT VERIFICATION REQUEST TO RECEIVER (FOR EXPENSE)
      // -----------------------------------------------------------------------
      if (data.startsWith('verify_paid:')) {
        const [, expenseId, debtorId, payerId, amountStr] = data.split(':');
        const amount = parseFloat(amountStr);
        const payerUser = allUsers.find(u => u.id === payerId) || { name: 'Payer' };
        const debtorUser = allUsers.find(u => u.id === debtorId) || { name: 'Member' };
        const allExpenses = await getCachedExpenses();
        const expense = allExpenses.find(e => e.id === expenseId) || { title: 'Expense', groupId: allGroups[0].id };

        const settlementId = 'settle_' + Date.now();
        const settlementRecord = {
          id: settlementId,
          groupId: expense.groupId,
          payerId: debtorId,
          receiverId: payerId,
          amount: amount,
          title: `Payment: ${expense.title}`,
          isSettlement: true,
          status: 'pending',
          createdAt: new Date().toISOString()
        };
        await insertFirestoreDoc('expenses', settlementId, settlementRecord);
        invalidateExpenseCache();

        await sendDirectTelegramMessage(chatId,
`⏳ *Payment Reported!*

We have sent a confirmation prompt to *${payerUser.name}*.
Once they check their bank/UPI app and tap **Confirm**, you will be notified and your balance will be updated automatically!`
        );

        if (payerUser.telegramId) {
          const receiverPrompt = `🔔 *Payment Verification Request*

*${debtorUser.name}* reported paying *₹${amount}* to your UPI (\`${payerUser.upiId}\`) for *${expense.title}*.

Did you receive this money in your bank account?`;

          const verifyActions = {
            inline_keyboard: [
              [
                { text: '✅ Confirm Received', callback_data: `confirm_settle:${settlementId}:${debtorId}:${payerId}:${amount}` },
                { text: '❌ Decline / Not Received', callback_data: `reject_settle:${settlementId}:${debtorId}:${payerId}:${amount}` }
              ]
            ]
          };

          await sendDirectTelegramMessage(payerUser.telegramId, receiverPrompt, verifyActions);
        }
      }

      // Action: Payer Confirms Payment
      if (data.startsWith('confirm_settle:')) {
        const [, settlementId, debtorId, payerId, amountStr] = data.split(':');
        const debtorUser = allUsers.find(u => u.id === debtorId) || { name: 'Member' };
        const payerUser = allUsers.find(u => u.id === payerId) || { name: 'Payer' };

        const settleDoc = await getFirestoreDoc('expenses', settlementId) || {};
        settleDoc.status = 'confirmed';
        await insertFirestoreDoc('expenses', settlementId, settleDoc);
        invalidateExpenseCache();

        await sendDirectTelegramMessage(chatId, `✅ *Payment Confirmed!* Marked ₹${amountStr} from ${debtorUser.name} as settled.`);

        if (debtorUser.telegramId) {
          await sendDirectTelegramMessage(debtorUser.telegramId, 
`🎉 *Payment Verified & Settled!*

*${payerUser.name}* confirmed receiving your payment of *₹${amountStr}*.
Your debt has been cleared in ShareWise!`
          );
        }
      }

      // Action: Payer Rejects Payment
      if (data.startsWith('reject_settle:')) {
        const [, settlementId, debtorId, payerId, amountStr] = data.split(':');
        const debtorUser = allUsers.find(u => u.id === debtorId) || { name: 'Member' };
        const payerUser = allUsers.find(u => u.id === payerId) || { name: 'Payer' };

        const settleDoc = await getFirestoreDoc('expenses', settlementId) || {};
        settleDoc.status = 'rejected';
        await insertFirestoreDoc('expenses', settlementId, settleDoc);
        invalidateExpenseCache();

        await sendDirectTelegramMessage(chatId, `❌ *Payment Declined.*`);

        if (debtorUser.telegramId) {
          await sendDirectTelegramMessage(debtorUser.telegramId,
`❌ *Payment Verification Declined*

*${payerUser.name}* checked their account and did not find ₹${amountStr}.
Please check your transaction reference / UTR or contact ${payerUser.name}.`
          );
        }
      }

      res.writeHead(200);
      return res.end(JSON.stringify({ status: 'ok' }));
    }

    // -------------------------------------------------------------------------
    // 2. STANDARD TEXT MESSAGE HANDLER
    // -------------------------------------------------------------------------
    const msg = update.message || update.edited_message;
    if (!msg || !msg.text) {
      res.writeHead(200);
      return res.end(JSON.stringify({ status: 'ok' }));
    }

    const chatId = String(msg.chat.id);
    const incomingText = msg.text.trim();
    const fromUser = msg.from || {};
    const tgUserId = String(fromUser.id);
    const senderName = fromUser.first_name || fromUser.username || 'Member';
    const cleanCmd = incomingText.toLowerCase().replace(/@\w+bot/i, '').trim();

    // Fast cached users & groups
    const [allGroups, allUsers] = await Promise.all([
      getCachedGroups(),
      getCachedUsers()
    ]);

    // Fast user sync
    let user = allUsers.find(u => u.telegramId && String(u.telegramId) === tgUserId);
    if (!user) {
      user = allUsers.find(u => u.name && u.name.toLowerCase() === senderName.toLowerCase());
      if (user) {
        user.telegramId = tgUserId;
        insertFirestoreDoc('users', user.id, user).catch(console.error);
      } else {
        const newUserId = 'usr_tg_' + Date.now();
        user = {
          id: newUserId,
          name: senderName,
          telegramId: tgUserId,
          email: `${fromUser.id}@telegram.user`,
          createdAt: new Date().toISOString()
        };
        allUsers.push(user);
        insertFirestoreDoc('users', newUserId, user).catch(console.error);
      }
    }

    // CANCEL active wizard
    if (cleanCmd === 'cancel' || cleanCmd === '/cancel') {
      await clearSession(chatId);
      return sendTelegramReply(res, chatId, '❌ *Cancelled.* Send `/start` to view your groups and menu.');
    }

    // DIRECT COMMAND: /dues, /pay, /settle
    if (cleanCmd === '/dues' || cleanCmd === '/pay' || cleanCmd === '/settle' || cleanCmd === 'dues' || cleanCmd === 'pay') {
      await clearSession(chatId);
      const allExpenses = await getCachedExpenses();
      const userGroups = allGroups.filter(g => (g.members || []).includes(user.id));
      const activeGroupPool = userGroups.length > 0 ? userGroups : allGroups;
      const { dues, receivables } = getUserPendingDues(user.id, activeGroupPool, allExpenses, allUsers);
      const totalOwed = dues.reduce((sum, d) => sum + d.amount, 0);

      if (dues.length === 0) {
        let recText = '';
        if (receivables.length > 0) {
          const recList = receivables.map(r => `• *${r.fromUserName}* owes you *₹${r.amount}* in _${r.groupName}_`).join('\n');
          recText = `\n💰 *Members who owe you money:*\n${recList}\n`;
        }

        return sendTelegramReply(res, chatId,
`🎉 *All Settled Up!*

You do not owe any money in any of your groups. Outstanding balance: *₹0*.
${recText}
🔗 [Open ShareWise](https://sharewise-gules.vercel.app)`,
          {
            inline_keyboard: [
              [{ text: '📁 Back to Groups Menu', callback_data: 'menu_list_groups' }]
            ]
          }
        );
      } else {
        const duesList = dues.map((d, i) => `${i + 1}. In *${d.groupName}*:\n   You owe *${d.toUserName}* *₹${d.amount}*`).join('\n\n');

        const payButtons = dues.map(d => [{
          text: `💳 Pay ${d.toUserName} ₹${d.amount} (UPI QR)`,
          callback_data: `pay_debt:${d.groupId}:${user.id}:${d.toUserId}:${d.amount}`
        }]);

        payButtons.push([{ text: '🔙 Back to Groups Menu', callback_data: 'menu_list_groups' }]);

        return sendTelegramReply(res, chatId,
`💳 *Your Pending Dues (${dues.length}):*
💰 Total to pay: *₹${totalOwed.toLocaleString('en-IN')}*

${duesList}

👇 *Tap a button below to generate UPI QR and pay:*`,
          { inline_keyboard: payButtons }
        );
      }
    }

    // Check active conversational session
    const session = await getSession(chatId);

    if (session && session.step) {
      // Step: Awaiting Title
      if (session.step === 'awaiting_title') {
        session.draft.title = incomingText;
        session.step = 'awaiting_amount';
        await saveSession(chatId, session);

        return sendTelegramReply(res, chatId,
`🏷️ Item: *${incomingText}*

Step 2 of 5:
💰 *How much did it cost in total?*
_(Send amount, e.g. \`650\` or \`1200\`)_`
        );
      }

      // Step: Awaiting Amount
      if (session.step === 'awaiting_amount') {
        const numMatch = incomingText.match(/(\d+(?:\.\d{1,2})?)/);
        if (!numMatch) {
          return sendTelegramReply(res, chatId, '⚠️ Please enter a valid number (e.g. `650` or `1200`). Type `cancel` to abort.');
        }

        const amount = parseFloat(numMatch[1]);
        session.draft.amount = amount;
        session.step = 'awaiting_category';
        await saveSession(chatId, session);

        const catButtons = [
          [
            { text: '🍔 Food & Dining', callback_data: 'set_cat:cat_food' },
            { text: '✈️ Travel & Trips', callback_data: 'set_cat:cat_travel' }
          ],
          [
            { text: '🛒 Groceries', callback_data: 'set_cat:cat_groceries' },
            { text: '🎬 Entertainment', callback_data: 'set_cat:cat_entertainment' }
          ],
          [
            { text: '🏠 Rent & Living', callback_data: 'set_cat:cat_rent' },
            { text: '⚡ Utilities', callback_data: 'set_cat:cat_utilities' }
          ]
        ];

        return sendTelegramReply(res, chatId,
`💰 Amount: *₹${amount.toLocaleString('en-IN')}*

Step 3 of 5:
📂 *Select a category:*`,
          { inline_keyboard: catButtons }
        );
      }

      // Step: Awaiting Equal Custom Members
      if (session.step === 'awaiting_custom_split_names') {
        const draft = session.draft;
        const grp = allGroups.find(g => g.id === draft.groupId) || allGroups[0];
        const groupMembers = (grp.members || []).map(mid => allUsers.find(u => u.id === mid) || { id: mid, name: 'Member' });

        const matched = [];
        const words = incomingText.split(/[\s,]+/);
        words.forEach(w => {
          const found = groupMembers.find(m => m.name.toLowerCase().includes(w.toLowerCase()));
          if (found && !matched.includes(found.id)) matched.push(found.id);
        });

        draft.splitMode = 'equal';
        draft.splitBetween = matched.length > 0 ? matched : grp.members;
        await finalizeExpense(chatId, draft, grp, allUsers);
        res.writeHead(200);
        return res.end(JSON.stringify({ status: 'ok' }));
      }

      // Step: Awaiting Exact Amounts
      if (session.step === 'awaiting_exact_split') {
        const draft = session.draft;
        const grp = allGroups.find(g => g.id === draft.groupId) || allGroups[0];
        const groupMembers = (grp.members || []).map(mid => allUsers.find(u => u.id === mid) || { id: mid, name: 'Member' });

        const parsedValues = parseMemberValues(incomingText, groupMembers);
        const uids = Object.keys(parsedValues);

        if (uids.length === 0) {
          return sendTelegramReply(res, chatId,
`⚠️ Could not recognize member names. Please send like:
\`${groupMembers[0] ? groupMembers[0].name : 'Mayank'} 400, ${groupMembers[1] ? groupMembers[1].name : 'Pushkar'} 300\`
Or type "cancel" to abort.`
          );
        }

        const sum = Object.values(parsedValues).reduce((a, b) => a + b, 0);
        const diff = Math.abs(sum - draft.amount);
        if (diff > 1) {
          return sendTelegramReply(res, chatId,
`⚠️ The amounts sum to *₹${sum}*, but the total bill is *₹${draft.amount}* (difference: ₹${Math.abs(sum - draft.amount)}).

Please send the exact amounts again so they equal ₹${draft.amount}, or type "cancel".`
          );
        }

        draft.splitMode = 'exact';
        draft.customSplits = parsedValues;
        draft.splitBetween = uids;
        await finalizeExpense(chatId, draft, grp, allUsers);
        res.writeHead(200);
        return res.end(JSON.stringify({ status: 'ok' }));
      }

      // Step: Awaiting Percentages
      if (session.step === 'awaiting_percent_split') {
        const draft = session.draft;
        const grp = allGroups.find(g => g.id === draft.groupId) || allGroups[0];
        const groupMembers = (grp.members || []).map(mid => allUsers.find(u => u.id === mid) || { id: mid, name: 'Member' });

        const parsedValues = parseMemberValues(incomingText, groupMembers);
        const uids = Object.keys(parsedValues);

        if (uids.length === 0) {
          return sendTelegramReply(res, chatId,
`⚠️ Could not recognize member names. Please send like:
\`${groupMembers[0] ? groupMembers[0].name : 'Mayank'} 60%, ${groupMembers[1] ? groupMembers[1].name : 'Pushkar'} 40%\`
Or type "cancel" to abort.`
          );
        }

        const sumPct = Object.values(parsedValues).reduce((a, b) => a + b, 0);
        if (Math.abs(sumPct - 100) > 1) {
          return sendTelegramReply(res, chatId,
`⚠️ Percentages sum to *${sumPct}%*, but must equal 100%.

Please send the percentages again so they sum to 100%, or type "cancel".`
          );
        }

        draft.splitMode = 'percent';
        draft.customSplits = parsedValues;
        draft.splitBetween = uids;
        await finalizeExpense(chatId, draft, grp, allUsers);
        res.writeHead(200);
        return res.end(JSON.stringify({ status: 'ok' }));
      }

      // Step: Awaiting Shares
      if (session.step === 'awaiting_shares_split') {
        const draft = session.draft;
        const grp = allGroups.find(g => g.id === draft.groupId) || allGroups[0];
        const groupMembers = (grp.members || []).map(mid => allUsers.find(u => u.id === mid) || { id: mid, name: 'Member' });

        const parsedValues = parseMemberValues(incomingText, groupMembers);
        const uids = Object.keys(parsedValues);

        if (uids.length === 0) {
          return sendTelegramReply(res, chatId,
`⚠️ Could not recognize member names. Please send like:
\`${groupMembers[0] ? groupMembers[0].name : 'Mayank'} 2, ${groupMembers[1] ? groupMembers[1].name : 'Pushkar'} 1\`
Or type "cancel" to abort.`
          );
        }

        draft.splitMode = 'shares';
        draft.customSplits = parsedValues;
        draft.splitBetween = uids;
        await finalizeExpense(chatId, draft, grp, allUsers);
        res.writeHead(200);
        return res.end(JSON.stringify({ status: 'ok' }));
      }
    }

    // -------------------------------------------------------------------------
    // USER REPLIED WITH A SERIAL NUMBER (Group selection)
    // -------------------------------------------------------------------------
    const userGroups = allGroups.filter(g => (g.members || []).includes(user.id));
    const activeGroupPool = userGroups.length > 0 ? userGroups : allGroups;

    const numChoice = parseInt(incomingText, 10);
    if (!isNaN(numChoice) && numChoice >= 1 && numChoice <= activeGroupPool.length) {
      const selectedGroup = activeGroupPool[numChoice - 1];
      const allExpenses = await getCachedExpenses();
      const { text, keyboard } = renderGroupDashboard(selectedGroup, allExpenses, allUsers);
      return sendTelegramReply(res, chatId, text, keyboard);
    }

    // -------------------------------------------------------------------------
    // DEFAULT / START COMMAND: RENDER MAIN MENU WITH PENDING PAYMENTS & GROUPS
    // -------------------------------------------------------------------------
    if (activeGroupPool.length === 0) {
      return sendTelegramReply(res, chatId,
`👋 Welcome to ShareWise!

You are not part of any group yet.
Please join a group using:
\`/join <InviteCode>\` (e.g. \`/join SW-SM5S\`)
Or create one in the app: https://sharewise-gules.vercel.app`
      );
    }

    const allExpenses = await getCachedExpenses();
    const { text, keyboard } = renderStartMenu(user, activeGroupPool, allExpenses, allUsers);
    return sendTelegramReply(res, chatId, text, keyboard);

  } catch (err) {
    console.error('Telegram Bot Error:', err);
    res.writeHead(200);
    return res.end(JSON.stringify({ status: 'error' }));
  }
};
