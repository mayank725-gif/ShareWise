# ShareWise Pro — Group Expense Sharing & UPI Settlement Platform
**College Web Capstone Project • Modern Splitwise Architecture**

---

## 📌 Project Overview
**ShareWise Pro** is a modern, mobile-friendly group expense sharing and instant UPI settlement platform built for college project teams, flatmates, and travel groups. It features real-time Firebase Firestore cloud sync, dynamic Google Pay/PhonePe QR code generation, advanced split calculation modes (including clear Half-Half breakdowns), group budget limits, smart roulette payer decisions, client-side receipt OCR, and automated email payment links.

---

## 🚀 Key Features Implemented

| Category | Feature | Description |
| :--- | :--- | :--- |
| **Authentication & Profile** | **Direct Google Sign-In** | • 1-click login directly via Google (`firebase.auth().signInWithPopup`).<br>• Automatically creates user profile with name, email, and Google avatar.<br>• **No manual registration forms** required.<br>• Immediately redirects user to enter their **UPI ID** on first sign-in. |
| **Privacy & Group Isolation** | **Group Selection Gate** | • When users log in, they enter the **Group Selection Gate** first.<br>• **Strict Privacy Filter**: Only groups in which the user is an active member are displayed—other website groups remain hidden.<br>• Locked workspace: Recording expenses, feed, and chat belong strictly to the chosen group (no accidental cross-group dropdowns). |
| **Group Membership** | **Invite Keys & Direct Links** | • Unique 6-character group invite keys (e.g. `SW-CAP1`).<br>• Shareable direct links (`?join=CODE`) that automatically join and enter the group.<br>• 1-click **Share on WhatsApp** button with pre-filled message. |
| **Group Management** | **Manage Members (Delete / Modify)** | • Modal to view all members in the active group.<br>• Promote/demote members between **Admin** and **Member** roles.<br>• Delete/remove members from the group.<br>• Add registered platform users directly to the group. |
| **Split System** | **Clear Half-Half & Split Breakdown** | • Displays clear split breakdown on every expense card: e.g. `Total: ₹400 • Split: Half-Half (₹200 each)`.<br>• Individual per-member share pills showing who owes what.<br>• Clear perspective tags: `+₹200 you lent` (green) or `-₹200 you owe` (rose). |
| **Split Modes** | **4 Advanced Split Modes** | • **= Equal**: Splits evenly (Half-Half for 2 members).<br>• **₹ Exact**: Enter specific Rupee amounts per person.<br>• **% Percent**: Enter custom percentages totaling 100%.<br>• **Shares**: Weighted proportional split. |
| **Settlements & UPI** | **Dynamic UPI QR Code Generator** | • Instant scannable QR code generated for any settlement amount.<br>• Directly encodes recipient's UPI ID (PhonePe, Google Pay, Paytm, BHIM).<br>• "Copy Recipient UPI ID" button. |
| **Ledger Accounting** | **Settlement Balance Reflection (Bug Fix)** | • Settlement transactions properly credit payer debt reduction and debit receiver owed amounts.<br>• **Received payment immediately reflects on the receiver's dashboard**, zeroing out pending debts on both accounts. |
| **Social Reminders** | **WhatsApp "Debt Reminder" Nudge** | • Green WhatsApp button next to any member who owes money.<br>• Opens WhatsApp with pre-filled message including group name, debt amount, and direct UPI payment link. |
| **Budgeting** | **Monthly Group Budget Progress Bar** | • Set an optional monthly group budget limit (₹).<br>• Visual color-coded progress bar:<br>  - `< 60%`: Emerald (safe)<br>  - `60% - 85%`: Amber (caution)<br>  - `> 85%`: Rose (danger / over-budget warning banner). |
| **Smart Decision** | **"Who Pays Next?" Smart Roulette** | • Debt analyzer recommends the member who owes the most.<br>• Interactive HTML5 canvas wheel with smooth deceleration physics that randomly picks a payer. |
| **Smart OCR** | **Receipt Scanner (Client-side OCR)** | • Upload receipt photo.<br>• Automatically extracts bill total, merchant title, and sets category. |
| **Notifications** | **Email Dispatch & Dynamic Payment Link** | • When an expense is recorded, a simulated email notification is dispatched to all other split members.<br>• Generates a dynamic settlement URL (`?group=...&payExpense=...&amount=...&to=...`) that pre-fills settlement on click. |
| **Timestamps** | **Real Local Time Formatting** | • Wrong/static relative times replaced with real formatted dates: e.g. `27 Oct 2026, 11:45 AM`. |
| **Mobile Experience** | **Mobile-First Responsive Interface** | • Fixed bottom navigation bar for mobile devices (Home, Expenses, Add +, Chat, Groups).<br>• Touch-friendly cards and responsive layout. |

---

## 🛠️ Technology Stack
- **Frontend Architecture**: Single Page Application (SPA), HTML5, Tailwind CSS
- **Logic & Calculations**: Vanilla JavaScript (ES6+), Event-Driven Architecture
- **Cloud Database**: **Firebase Cloud Firestore** (`sharewise-c1695`) with offline `localStorage` fallback
- **Authentication**: **Firebase Auth** (Google Provider) with smooth test simulation fallback
- **Data Visualization**: Chart.js for category spend breakdown
- **Icons**: Font Awesome 6 Icons

---

## 📂 Project Structure
```text
ShareWise/
├── index.html           # Main application entry point
├── standalone.html      # Fully self-contained single-file bundle (all CSS & JS inlined)
├── css/
│   └── styles.css       # Custom styles, animations, and modal backdrops
├── js/
│   ├── data.js          # Firestore client, collections, and state storage
│   └── app.js           # Core application logic, split math, ledger, modals, & UI
├── styles.css           # Mirrored root stylesheet
├── data.js              # Mirrored root data module
├── app.js               # Mirrored root application script
└── README.md            # Comprehensive documentation
```

---

## 🏃 How to Run the Project

### Option 1: Direct Browser Launch
1. Double-click **`index.html`** or **`standalone.html`** in your browser (Google Chrome, Edge, Safari, Firefox).
2. The application will initialize with clean team profiles and start at the **Group Selection Gate**.

### Option 2: Local HTTP Server (Recommended for Google Auth)
```powershell
# Using Python
python -m http.server 8000

# Or using Node.js
npx serve .
```
Open `http://localhost:8000` in your browser.

---

## 🧪 Testing the New Features & User Flow

### 1. Test Login & UPI Setup
1. Click **Login** in the top header.
2. Click **Continue with Google** (or select one of the test profiles: Pushkar, Taran, Sarah).
3. If logging in for the first time or if UPI ID is not configured, the **Add Your UPI ID** onboarding modal opens immediately.
4. Enter your UPI ID (e.g. `pushkar@okhdfcbank`) and click **Save UPI ID & Enter**.
5. Your UPI ID badge appears in the top navigation bar.

### 2. Test Group Gate & Privacy Isolation
1. Notice that on login, you land on the **Group Selection Gate**.
2. **Only groups that you belong to are displayed**. Other groups are hidden.
3. Click **Enter Group Feed** on "Capstone Project Team".
4. You are taken into the group dashboard. The header displays `Group: Capstone Project Team`.
5. Click **Switch Group** or the ShareWise logo anytime to return to the Group Gate.

### 3. Test Invite Key & Direct Join Link
1. Inside a group, click **Invite Members** in the top bar.
2. The modal displays:
   - **Group Invite Key**: e.g. `SW-CAP1` (with a **Copy Key** button).
   - **Direct Shareable Link**: `.../?join=SW-CAP1` (with a **Copy Link** button).
   - **Share Invite Link via WhatsApp** button.
3. Open a new incognito window or paste `?join=SW-CAP1` in the browser URL to test instant joining!

### 4. Test Add Expense & Half-Half Split Display
1. Inside the group, click **Add Expense**.
2. Notice the group is **locked to the active group** (no confusing multi-group dropdown).
3. (Optional) Click **Scan Receipt (OCR)** and pick any photo to see it auto-fill amount and description.
4. Enter Title: `Team Lunch`, Amount: `₹600`.
5. Notice the Split Method is set to `= Equal` (`Half-Half / Equal`).
6. Click **Save & Notify Group**.
7. An **Email Dispatched to Members** modal immediately pops up with the dynamic settlement URL!
8. View the expense card in the feed:
   - It clearly states: `Split: Equal (₹200 / person • 3 members)`.
   - Your badge shows: `+₹400 you lent`.
   - Per-member share pills display: `Pushkar: ₹200`, `Taran: ₹200`, `Sarah: ₹200`.

### 5. Test Payment Reflection Bug Fix (Receiver Dashboard)
1. In the header user switcher, switch account to **Taranjeet Singh**.
2. Taran's dashboard immediately shows:
   - Net Balance: `-₹200`
   - You Owe: `₹200` (to Pushkar)
3. Under **Settlement Matrix**, click **Pay** next to Pushkar.
4. The **Settle Up** modal opens with:
   - Recipient: Pushkar Kargwal
   - Amount: `₹200`
   - **Dynamic UPI QR Code** automatically generated for Pushkar's UPI ID (`pushkar@okhdfcbank`).
5. Click **Confirm & Record Payment**.
6. Switch back to **Pushkar Kargwal**:
   - Pushkar's dashboard **immediately reflects the received payment**!
   - Pending debt from Taran is now **₹0 (All Settled Up)**!
   - Net balance adjusts from `+₹400` to `+₹200` (Sarah still owes ₹200).
   - Feed logs: `Payment: Taranjeet Singh paid Pushkar Kargwal ₹200 (Settled)`.

### 6. Test WhatsApp Debt Reminder Nudge
1. As Pushkar, look at the Settlement Matrix where Sarah owes ₹200.
2. Click the green **Nudge** button.
3. WhatsApp opens with a pre-filled debt reminder message and dynamic settlement link!

### 7. Test "Who Pays Next?" Roulette
1. Click the **Roulette** button in the header.
2. The modal analyzes group debt and recommends who should cover the next bill.
3. Click **Spin the Wheel!** to watch the animated canvas roulette spin with deceleration physics and crown the payer!
