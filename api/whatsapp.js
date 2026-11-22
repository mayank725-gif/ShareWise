// =============================================================================
// ShareWise WhatsApp Bot Gateway (Twilio WhatsApp Sandbox + Firebase Firestore)
// Automatically parses incoming WhatsApp messages into group expenses & balances
// =============================================================================

const PROJECT_ID = 'sharewise-c1695';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

// Helper: Convert plain JS object to Firestore Typed Fields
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

// Helper: Convert Firestore Typed Fields to plain JS object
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

// Helper: Query Firestore Collection
async function getFirestoreCollection(collectionName) {
  try {
    const res = await fetch(`${FIRESTORE_BASE}/${collectionName}?pageSize=100`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.documents || []).map(doc => {
      const parsed = fromFirestoreDoc(doc);
      if (parsed) {
        // Extract document ID if not in fields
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

// Helper: Insert a document into Firestore
async function insertFirestoreDoc(collectionName, docId, data) {
  const url = `${FIRESTORE_BASE}/${collectionName}?documentId=${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFirestoreFields(data) })
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore insert error: ${res.status} ${errText}`);
  }
  return res.json();
}

// Helper: Parse request body (JSON or urlencoded from Twilio)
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
        // Handle application/x-www-form-urlencoded from Twilio
        const params = new URLSearchParams(bodyStr);
        const obj = {};
        for (const [key, value] of params.entries()) {
          obj[key] = value;
        }
        resolve(obj);
      }
    });
  });
}

// Format TwiML XML Response for Twilio WhatsApp
function sendTwiML(res, messageText) {
  res.writeHead(200, {
    'Content-Type': 'text/xml; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  const escaped = messageText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>${escaped}</Message>
</Response>`;
  res.end(xml);
}

// Auto-detect Expense Category
function detectCategory(title) {
  const lower = (title || '').toLowerCase();
  if (/dinner|lunch|breakfast|food|pizza|burger|chai|coffee|cafe|mcdonald|swiggy|zomato|restaurant|snacks|beer|drinks|party/i.test(lower)) {
    return 'cat_food';
  }
  if (/cab|uber|ola|auto|petrol|diesel|flight|train|metro|bus|toll|travel|trip/i.test(lower)) {
    return 'cat_travel';
  }
  if (/rent|flat|maid|cook|wifi|electricity|maintenance|water/i.test(lower)) {
    return 'cat_rent';
  }
  if (/grocery|groceries|blinkit|zepto|instamart|milk|veggies|fruits|bigbasket/i.test(lower)) {
    return 'cat_groceries';
  }
  if (/movie|cinema|netflix|spotify|game|match|bowling|concert/i.test(lower)) {
    return 'cat_entertainment';
  }
  if (/recharge|bill|gas|sim|jio|airtel/i.test(lower)) {
    return 'cat_utilities';
  }
  return 'cat_food';
}

// =============================================================================
// Natural Language Expense Parser
// =============================================================================
function parseExpenseMessage(rawText) {
  const text = (rawText || '').trim();
  if (!text) return null;

  // Extract amount: ₹ or Rs or inr followed by digits, or standalone digits
  // Examples: "Dinner 600", "₹650 for Lunch", "Cab 240 by Pushkar", "Pizza Rs 400"
  const amountMatch = text.match(/(?:(?:₹|rs\.?|inr)\s*)?(\d+(?:\.\d{1,2})?)(?:\s*(?:₹|rs\.?|inr))?/i);
  if (!amountMatch) return null;

  const amount = parseFloat(amountMatch[1]);
  if (isNaN(amount) || amount <= 0) return null;

  // Remove the amount portion to get the remaining text
  let remainder = text.replace(amountMatch[0], ' ').trim();

  // Check for custom payer: "paid by Rahul" / "by Rahul"
  let payerName = null;
  const payerMatch = remainder.match(/(?:paid\s+by|by)\s+([a-zA-Z0-9_\s]+?)(?:\s+(?:split|for|in)|$)/i);
  if (payerMatch) {
    payerName = payerMatch[1].trim();
    remainder = remainder.replace(payerMatch[0], ' ').trim();
  }

  // Check for custom group prefix: "Class mates: Dinner 600"
  let groupHint = null;
  const groupPrefixMatch = remainder.match(/^([a-zA-Z0-9_\s]+?):/i);
  if (groupPrefixMatch) {
    groupHint = groupPrefixMatch[1].trim();
    remainder = remainder.replace(groupPrefixMatch[0], ' ').trim();
  }

  // Check for split keyword: "split Mayank Pushkar" or "split equally" or "half-half"
  let splitMode = 'equal';
  let splitNames = [];
  const splitMatch = remainder.match(/split\s+([a-zA-Z0-9_\s,]+)/i);
  if (splitMatch) {
    const splitTarget = splitMatch[1].trim().toLowerCase();
    if (splitTarget.includes('equal')) {
      splitMode = 'equal';
    } else if (splitTarget.includes('half')) {
      splitMode = 'equal';
    } else {
      splitNames = splitTarget.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
    }
    remainder = remainder.replace(splitMatch[0], ' ').trim();
  }

  // Clean up title
  let title = remainder
    .replace(/^(for|on)\s+/i, '')
    .replace(/\s+(for|on)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title) title = 'Expense';

  // Capitalize title
  title = title.charAt(0).toUpperCase() + title.slice(1);

  return {
    title,
    amount,
    payerName,
    groupHint,
    splitMode,
    splitNames
  };
}

// Calculate pairwise debts for balance command
function calculateDebts(expenses, members, users) {
  const netBalances = {};
  members.forEach(mId => { netBalances[mId] = 0; });

  expenses.forEach(e => {
    if (e.status === 'rejected') return;
    const amount = Number(e.amount) || 0;
    const payerId = e.payerId;
    if (e.isSettlement) {
      const receiverId = e.receiverId || (e.splitBetween && e.splitBetween[0]);
      if (payerId && receiverId) {
        netBalances[payerId] = (netBalances[payerId] || 0) + amount;
        netBalances[receiverId] = (netBalances[receiverId] || 0) - amount;
      }
      return;
    }

    const splitBetween = (e.splitBetween && e.splitBetween.length > 0) ? e.splitBetween : members;
    const share = amount / splitBetween.length;

    netBalances[payerId] = (netBalances[payerId] || 0) + amount;
    splitBetween.forEach(mId => {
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

// =============================================================================
// Main Webhook Handler
// =============================================================================
module.exports = async (req, res) => {
  // Handle GET (Health check & setup instructions)
  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`
      <html>
        <head><title>ShareWise WhatsApp Bot API</title></head>
        <body style="font-family: system-ui; max-width: 600px; margin: 40px auto; padding: 20px; line-height: 1.6;">
          <h2>🟢 ShareWise WhatsApp Webhook is ACTIVE</h2>
          <p>This endpoint receives incoming WhatsApp messages from Twilio Sandbox and creates expenses in ShareWise.</p>
          <hr />
          <h3>Twilio Sandbox Webhook Configuration:</h3>
          <p>Set <strong>"WHEN A MESSAGE COMES IN"</strong> to:</p>
          <code style="background: #f1f5f9; padding: 8px 12px; border-radius: 6px; display: block; font-weight: bold;">
            https://sharewise-gules.vercel.app/api/whatsapp
          </code>
          <p>Method: <strong>HTTP POST</strong></p>
        </body>
      </html>
    `);
  }

  try {
    const payload = await parseRequestBody(req);
    const incomingText = (payload.Body || '').trim();
    const fromWhatsApp = payload.From || ''; // e.g. "whatsapp:+919876543210"
    const profileName = payload.ProfileName || 'Member';
    const cleanPhone = fromWhatsApp.replace('whatsapp:', '').trim();

    if (!incomingText) {
      return sendTwiML(res, '👋 Welcome to ShareWise! Type *Help* to see how to add expenses from WhatsApp.');
    }

    const command = incomingText.toLowerCase();

    // -------------------------------------------------------------------------
    // Command: HELP
    // -------------------------------------------------------------------------
    if (command === 'help' || command === 'hi' || command === 'hello' || command === 'start') {
      return sendTwiML(res, 
`👋 *Welcome to ShareWise WhatsApp Assistant!*

Easily add expenses and check balances straight from WhatsApp:

💸 *Add an Expense:*
• *Dinner 600* (Splits ₹600 equally)
• *Pizza 450 paid by Pushkar*
• *Cab 240 split Mayank Pushkar*
• *Class mates: Snacks 350*

📊 *Check Group Debts:*
• *Balance* (Shows who owes who)
• *Recent* (Shows last 3 expenses)
• *Groups* (Lists your active groups)

🔗 *Link Group:*
• *Join CODE* (e.g. *Join SW-SM5S*)

🌐 *Web App:* https://sharewise-gules.vercel.app`
      );
    }

    // Fetch existing Groups & Users from Firestore
    const [allGroups, allUsers] = await Promise.all([
      getFirestoreCollection('groups'),
      getFirestoreCollection('users')
    ]);

    if (allGroups.length === 0) {
      return sendTwiML(res, '⚠️ No groups found in ShareWise yet. Please create a group in the app first: https://sharewise-gules.vercel.app');
    }

    // Match sender user by phone or profile name
    let senderUser = allUsers.find(u => {
      if (u.phone && cleanPhone && u.phone.replace(/[^0-9]/g, '') === cleanPhone.replace(/[^0-9]/g, '')) return true;
      if (u.name && profileName && u.name.toLowerCase() === profileName.toLowerCase()) return true;
      return false;
    });

    // -------------------------------------------------------------------------
    // Command: JOIN <INVITE_CODE>
    // -------------------------------------------------------------------------
    const joinMatch = incomingText.match(/^join\s+([a-zA-Z0-9\-_]+)/i);
    if (joinMatch) {
      const code = joinMatch[1].toUpperCase().trim();
      const targetGroup = allGroups.find(g => (g.inviteCode || '').toUpperCase() === code || (g.inviteKey || '').toUpperCase() === code);
      if (!targetGroup) {
        return sendTwiML(res, `❌ Group with invite code *${code}* not found. Please verify the code in the ShareWise app.`);
      }

      // If user doesn't exist, create one
      if (!senderUser) {
        const newUserId = 'usr_wa_' + Date.now();
        senderUser = {
          id: newUserId,
          name: profileName,
          phone: cleanPhone,
          email: `${cleanPhone}@whatsapp.user`,
          createdAt: new Date().toISOString()
        };
        await insertFirestoreDoc('users', newUserId, senderUser);
      }

      // Add user to group members if not present
      const members = targetGroup.members || [];
      if (!members.includes(senderUser.id)) {
        members.push(senderUser.id);
        await insertFirestoreDoc('groups', targetGroup.id, { ...targetGroup, members });
      }

      return sendTwiML(res, 
`✅ *Joined "${targetGroup.name}"!*

You can now add expenses by texting:
• *Dinner 500*
• *Cab 180*
• *Balance*`
      );
    }

    // Determine target group
    let targetGroup = null;

    // Check if message has group hint (e.g. "Class mates: Dinner 600")
    if (incomingText.includes(':')) {
      const parts = incomingText.split(':');
      const hint = parts[0].trim().toLowerCase();
      targetGroup = allGroups.find(g => g.name.toLowerCase().includes(hint));
    }

    // Otherwise find group where sender is member
    if (!targetGroup && senderUser) {
      targetGroup = allGroups.find(g => (g.members || []).includes(senderUser.id));
    }

    // Fallback to the most recent group
    if (!targetGroup) {
      targetGroup = allGroups[0];
    }

    // -------------------------------------------------------------------------
    // Command: GROUPS
    // -------------------------------------------------------------------------
    if (command === 'groups' || command === 'list') {
      const groupList = allGroups.map((g, idx) => `*${idx + 1}. ${g.name}* (Code: \`${g.inviteCode || 'N/A'}\`)`).join('\n');
      return sendTwiML(res, 
`📁 *ShareWise Groups:*
${groupList}

To link to a specific group, send:
*Join <CODE>*`
      );
    }

    // Fetch expenses for the target group
    const allExpenses = await getFirestoreCollection('expenses');
    const groupExpenses = allExpenses.filter(e => e.groupId === targetGroup.id);

    // -------------------------------------------------------------------------
    // Command: BALANCE / STATUS
    // -------------------------------------------------------------------------
    if (command === 'balance' || command === 'status' || command === 'debts') {
      const members = targetGroup.members || [];
      const { debts } = calculateDebts(groupExpenses, members, allUsers);

      const totalPool = groupExpenses.filter(e => !e.isSettlement).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

      let debtsSummary = '';
      if (debts.length === 0) {
        debtsSummary = '🎉 *All settled up!* No pending debts.';
      } else {
        debtsSummary = debts.map(d => {
          const fromU = allUsers.find(u => u.id === d.from) || { name: 'Member' };
          const toU = allUsers.find(u => u.id === d.to) || { name: 'Member' };
          return `• *${fromU.name}* owes *${toU.name}* ₹${d.amount}`;
        }).join('\n');
      }

      return sendTwiML(res, 
`📊 *${targetGroup.name} Balance Summary*
💰 Total Group Pool: *₹${totalPool.toLocaleString('en-IN')}*

*Pairwise Settlements:*
${debtsSummary}

🔗 Open App: https://sharewise-gules.vercel.app`
      );
    }

    // -------------------------------------------------------------------------
    // Command: RECENT
    // -------------------------------------------------------------------------
    if (command === 'recent' || command === 'history') {
      const recent = groupExpenses
        .filter(e => !e.isSettlement)
        .slice(-4)
        .reverse();

      if (recent.length === 0) {
        return sendTwiML(res, `📋 No expenses recorded yet in *"${targetGroup.name}"*. Text *Dinner 500* to add the first one!`);
      }

      const list = recent.map(e => {
        const payer = allUsers.find(u => u.id === e.payerId) || { name: 'Member' };
        return `• *${e.title}*: ₹${e.amount} (Paid by ${payer.name})`;
      }).join('\n');

      return sendTwiML(res, 
`📋 *Recent Expenses in "${targetGroup.name}":*
${list}

🔗 View all: https://sharewise-gules.vercel.app`
      );
    }

    // -------------------------------------------------------------------------
    // Default Action: Parse as Expense Addition
    // -------------------------------------------------------------------------
    const parsed = parseExpenseMessage(incomingText);
    if (!parsed) {
      return sendTwiML(res, 
`❓ Couldn't understand that command.

To record an expense, just text:
• *Dinner 600*
• *Pizza 450 paid by Pushkar*
• *Cab 240 split Mayank Pushkar*

Or text *Help* for full command list.`
      );
    }

    // Ensure sender user exists in Firestore
    if (!senderUser) {
      const newUserId = 'usr_wa_' + Date.now();
      senderUser = {
        id: newUserId,
        name: profileName,
        phone: cleanPhone,
        email: `${cleanPhone}@whatsapp.user`,
        createdAt: new Date().toISOString()
      };
      await insertFirestoreDoc('users', newUserId, senderUser);
    }

    // Determine Payer
    let actualPayerId = senderUser.id;
    let actualPayerName = senderUser.name;
    if (parsed.payerName) {
      const matchedPayer = allUsers.find(u => u.name.toLowerCase().includes(parsed.payerName.toLowerCase()));
      if (matchedPayer) {
        actualPayerId = matchedPayer.id;
        actualPayerName = matchedPayer.name;
      }
    }

    // Determine Split Members
    let splitBetween = targetGroup.members || [senderUser.id];
    if (parsed.splitNames && parsed.splitNames.length > 0) {
      const matchedMembers = [];
      parsed.splitNames.forEach(name => {
        const found = allUsers.find(u => u.name.toLowerCase().includes(name.toLowerCase()));
        if (found && (targetGroup.members || []).includes(found.id)) {
          matchedMembers.push(found.id);
        }
      });
      if (matchedMembers.length > 0) {
        splitBetween = matchedMembers;
      }
    }

    // Category auto-detection
    const categoryId = detectCategory(parsed.title);

    // Create New Expense Object
    const expenseId = 'exp_' + Date.now();
    const newExpense = {
      id: expenseId,
      groupId: targetGroup.id,
      title: parsed.title,
      amount: parsed.amount,
      payerId: actualPayerId,
      categoryId,
      splitMode: 'equal',
      splitBetween,
      visibility: 'public',
      notes: `Recorded via WhatsApp by ${profileName}`,
      createdAt: new Date().toISOString()
    };

    // Save to Firebase Firestore
    await insertFirestoreDoc('expenses', expenseId, newExpense);

    const perPersonShare = (parsed.amount / splitBetween.length).toFixed(0);

    return sendTwiML(res, 
`✅ *Expense Added to "${targetGroup.name}"!*

📋 *${parsed.title}*
💰 Amount: *₹${parsed.amount.toLocaleString('en-IN')}*
👤 Paid by: *${actualPayerName}*
👥 Split: *₹${perPersonShare} each* (${splitBetween.length} members)

🔗 View in ShareWise:
https://sharewise-gules.vercel.app`
    );

  } catch (err) {
    console.error('ShareWise WhatsApp Webhook Error:', err);
    return sendTwiML(res, `⚠️ Error recording expense: ${err.message || 'Internal error'}. Please try again.`);
  }
};
