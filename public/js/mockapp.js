// mockapp.js - a deliberately ordinary, busy state-utility bill-payment app in the
// style of Tamil Nadu electricity-board portals. The operator is the fictional
// "TN Power Connect" (not any real utility's name, logo or domain). It is the
// PROBLEM Thunai solves: small text, banners, dense rows, a tab bar.
//
// What is real and what is simulated: the ONLY simulated thing here is the
// payment rail itself - there is no real UPI to call. Everything else is genuine
// state the user moves through: the account, the outstanding bill, the PIN check
// with attempt counting and lockout, the transaction history and the generated
// reference number all really change as the user taps.
//
// It knows nothing about Thunai; the only coupling is the DOM attribute contract
// in docs/ARCHITECTURE.md section 2 and two callbacks.

// The demo PIN. Exported so the demo script can state it out loud.
export const CORRECT_PIN = '1942';
export const PIN_LENGTH = 4;
const MAX_ATTEMPTS = 3;

const INR = '₹';
const MODE_NAMES = { upi: 'UPI', card: 'Debit / Credit Card', netbanking: 'Net Banking' };

// Seed state. reset() rebuilds the live account from this, so it is never mutated.
// arrears + current === outstanding.
const SEED = {
  name: 'Ramasamy K',
  number: '04123456789',          // service connection number (9-12 digits)
  period: '01 Oct - 30 Nov 2026', // bimonthly assessment period
  units: 214,
  prev: 18462,
  curr: 18676,
  arrears: 96,
  current: 746,
  outstanding: 842,
  due: '05 Dec 2026',
  history: [
    { ref: 'TN2610120417', date: '12 Oct 2026', amount: 796, desc: 'Bill paid - Sep 2026', mode: 'UPI' },
    { ref: 'TN2608090233', date: '09 Aug 2026', amount: 731, desc: 'Bill paid - Jul 2026', mode: 'Card' },
    { ref: 'TN2606110158', date: '11 Jun 2026', amount: 688, desc: 'Bill paid - May 2026', mode: 'UPI' },
  ],
};

// Home tiles. These five are the clickable ones the planner knows about.
const TILES = [
  { act: 'electricity', icon: '\u{1F4A1}', label: 'Electricity Bill', tint: '#f6e7b4' },
  { act: 'gas',         icon: '\u{1F525}', label: 'Gas Cylinder',     tint: '#f1d3d3' },
  { act: 'recharge',    icon: '\u{1F4F1}', label: 'Mobile Recharge',  tint: '#d6dcec' },
  { act: 'balance',     icon: '\u{1F4B0}', label: 'Check Balance',    tint: '#cfe6d8' },
  { act: 'family',      icon: '\u{1F46A}', label: 'Family Accounts',  tint: '#e8dfca' },
];

// Names shown on the `soon` screen for the stub tiles (balance is real, below).
const STUB_NAMES = {
  gas: 'Gas Cylinder Booking',
  recharge: 'Mobile Recharge',
  family: 'Family Accounts',
};

const todayString = () => new Date().toLocaleDateString('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric',
});

// Reference like TN261130482913: TN + yymmdd + 6 random digits.
function makeRef() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const rnd = String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
  return 'TN' + String(d.getFullYear()).slice(-2) + p(d.getMonth() + 1) + p(d.getDate()) + rnd;
}

const freshAccount = () => JSON.parse(JSON.stringify(SEED));

// The live account, module-level so getAccount() can expose a read-only copy.
// (Thunai must not use it; it reads only the DOM via the adapter.)
let account = freshAccount();
export function getAccount() {
  return JSON.parse(JSON.stringify(account));
}

export function mountMockApp(rootEl, { onScreenChange, onTap } = {}) {
  account = freshAccount();
  let currentScreen = 'home';
  let stub = null;        // which `soon` tile was chosen ('balance' has its own view)
  let pinBuf = '';        // digits entered so far; never rendered, only counted
  let attemptsLeft = MAX_ATTEMPTS;
  let locked = false;
  let pinMsg = '';        // error / hint shown on the pad
  let receipt = null;     // { ref, amount, date, time, mode } of the payment just made
  let payMode = 'upi';    // method chosen on the `method` screen

  // ---------- static markup builders ----------

  const tile = (t) => `
    <button type="button" class="ma-tile" data-node data-act="${t.act}" data-desc="${t.label}">
      <span class="ma-tile-ico" style="background:${t.tint}" aria-hidden="true">${t.icon}</span>
      <span class="ma-tile-lbl">${t.label}</span>
    </button>`;

  // Fake, non-clickable tiles padding the grid so it looks like a real busy home.
  const decoy = (icon, label) => `
    <div class="ma-tile ma-tile-off" data-node data-desc="${label}">
      <span class="ma-tile-ico" aria-hidden="true">${icon}</span>
      <span class="ma-tile-lbl">${label}</span>
    </div>`;

  // Every PIN key is sensitive: the adapter blanks its text and Thunai never rings it.
  const key = (act, label) => `
    <button type="button" class="ma-key" data-node data-act="${act}" data-sensitive="true">${label}</button>`;

  const keypad = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => key('pin-' + n, n)).join('')
    + key('pin-back', '⌫') + key('pin-0', '0') + key('pin-ok', 'OK');

  const appBar = (title, back, sub) => `
    <div class="ma-bar">
      ${back
        ? '<button type="button" class="ma-bar-back" data-node data-act="back" data-desc="Back">&#8592;</button>'
        : '<span class="ma-bar-logo" aria-hidden="true">&#9889;</span>'}
      <span class="ma-bar-text">
        <span class="ma-bar-title" data-node>${title}</span>
        ${sub ? `<span class="ma-bar-sub">${sub}</span>` : ''}
      </span>
      <span class="ma-bar-lang" data-node data-desc="Language">&#2980;&#2990;&#3007;&#2996;&#3021; / EN</span>
      <span class="ma-bar-bell" data-node data-desc="Notifications">&#128276;<i>3</i></span>
    </div>`;

  rootEl.classList.add('mockapp');
  rootEl.innerHTML = `
    <div class="ma-status" aria-hidden="true"><span>9:41</span><span>4G &#9650; 87%</span></div>
    <div class="ma-screens">

      <section class="screen" data-screen="home">
        ${appBar('TN Power Connect', false, 'Electricity Distribution Circle &middot; Consumer Services')}
        <div class="ma-nav" data-node data-desc="Menu"><span>Home</span><span>FAQ</span><span>Help</span><span>Bill Calculator</span><span>e-Receipt</span><span>e-Invoice</span><span>Login</span><span>QuickPay</span><span>NEFT/RTGS</span><span>Link Aadhar</span></div>
        <div class="ma-hello" data-node id="ma-hello"></div>
        <div class="ma-fraud" data-node data-desc="Fraud warning">
          <b>&#9888; FRAUDULENT MESSAGES ARE BEING CIRCULATED THROUGH TEXT AND WHATSAPP</b>
          Messages saying your power will be disconnected tonight and asking you to message a mobile number are FAKE. TN Power Connect sends no such messages. Pay only through this app. <u>Report</u>
          <span class="ma-fraud-x" aria-hidden="true">&#10005;</span>
        </div>
        <div class="ma-ticker" data-node><span class="ma-ticker-in">&#128226; Pay early to avoid unexpected network issues on the last date &nbsp;&bull;&nbsp; Maintenance: Saturday 23:30 Hrs to Sunday 00:30 Hrs &nbsp;&bull;&nbsp; Planned outage Sun 6am-9am: Anna Nagar, T. Nagar feeders &nbsp;&bull;&nbsp; Pay before due date to avoid reconnection charges &nbsp;&bull;&nbsp; Beware of fake SMS asking you to pay immediately or face disconnection &nbsp;&bull;&nbsp;</span></div>
        <div class="ma-quick" data-node data-desc="Quick Pay">
          <span class="ma-quick-t">QUICK PAY</span>
          <span class="ma-quick-s">Pay without login &middot; Card / UPI / QR / Net Banking</span>
        </div>
        <div class="ma-grid">
          ${TILES.map(tile).join('')}
          ${decoy('\u{1F4C4}', 'Apply New Connection')}
          ${decoy('\u{1F4DE}', 'Complaints (Minnagam)')}
          ${decoy('\u{1F4CA}', 'View Usage')}
          ${decoy('\u{1F9EE}', 'Bill Calculator')}
          ${decoy('\u{1F4CD}', 'Find Office')}
        </div>
        <div class="ma-ad" data-node data-desc="Notice">
          <span class="ma-ad-tag">Notice</span> Register your mobile number against your service connection to receive bill SMS &mdash; <u>Update now</u>
        </div>
        <div class="ma-kind" data-node>KIND ATTENTION LT ELECTRICTY CONSUMERS</div>
        <h3 class="ma-h" data-node>Recent transactions</h3>
        <table class="ma-tbl" id="ma-activity"></table>
        <div class="ma-counters" data-node>
          <span>Visitors Count : 629922550</span><span>Avg.Time : 2.1</span><span>Transactions : 251190154</span><span>Feedback Rating 3.42</span>
        </div>
        <div class="ma-useful" data-node>
          <b>Useful Links</b>
          <span>Grievances/Complaints</span><span>Electronic/Digital Signature</span><span>Incident Reporting</span><span>Cyber Resilence</span><span>Android app</span><span>IOS app</span>
        </div>
        <div class="ma-foot" data-node>
          About Us &middot; Contact Us &middot; Cyber Security Policy &middot; Safe and Ethical Policy &middot; Privacy Policy<br>
          Minnagam helpline 94987 94987 &middot; Power complaints 1912<br>
          v4.2.7 &middot; Privacy &middot; Terms &middot; Help
          <span class="ma-proto">Prototype &mdash; not a real utility</span>
        </div>
      </section>

      <section class="screen" data-screen="bill" hidden>
        ${appBar('Electricity Bill', true, 'Bill summary')}
        <div id="ma-bill-body"></div>
      </section>

      <section class="screen" data-screen="method" hidden>
        ${appBar('Choose payment method', true, 'Payment gateway')}
        <div class="ma-fine ma-note" data-node id="ma-method-note"></div>
        <ul class="ma-methods">
          <li><button type="button" class="ma-method" data-node data-act="card"><span>&#128179; Debit / Credit Card</span><small>Visa, Mastercard, RuPay &middot; gateway charges as applicable</small></button></li>
          <li><button type="button" class="ma-method" data-node data-act="upi"><span>&#128241; UPI</span><small>Any UPI app &middot; you will enter your UPI PIN</small></button></li>
          <li><div class="ma-method ma-method-off" data-node data-desc="QR code"><span>&#9638; QR Code</span><small>Scan with any UPI app</small></div></li>
          <li><button type="button" class="ma-method" data-node data-act="netbanking"><span>&#127974; Net Banking</span><small>All major banks</small></button></li>
        </ul>
        <div class="ma-ad" data-node data-desc="Notice"><span class="ma-ad-tag">Note</span> Do not press Back or Refresh while payment is in progress. Amount debited but not updated is reconciled in 3 working days.</div>
        <button type="button" class="ma-secondary" data-node data-act="back">Back to bill</button>
      </section>

      <section class="screen" data-screen="pin" hidden>
        ${appBar('Enter UPI PIN', false, 'Sample Bank &middot; A/c XX4821')}
        <div class="ma-bankstrip" data-node>&#127974; SAMPLE BANK &middot; UNIFIED PAYMENTS INTERFACE</div>
        <div class="ma-pin-info" data-node id="ma-pin-info"></div>
        <div class="ma-dots" aria-hidden="true">
          ${Array.from({ length: PIN_LENGTH }, () => '<i class="ma-dot"></i>').join('')}
        </div>
        <div class="ma-pin-msg" id="ma-pin-msg"></div>
        <div class="ma-keypad">${keypad}</div>
        <div class="ma-warn" data-node>Do not share your UPI PIN with anyone, including bank or utility staff.</div>
      </section>

      <section class="screen" data-screen="success" hidden>
        ${appBar('Payment e-receipt', false, 'Transaction status')}
        <div class="ma-success" id="ma-success-body"></div>
        <button type="button" class="ma-primary" data-node data-act="done">Done</button>
      </section>

      <section class="screen" data-screen="soon" hidden>
        ${appBar('Service', true, 'Consumer Services')}
        <div class="ma-soon" id="ma-soon-body"></div>
        <button type="button" class="ma-secondary" data-node data-act="back">Back</button>
      </section>

    </div>
    <nav class="ma-tabs" aria-label="Main">
      <span class="ma-tab on">&#127968;<small>Home</small></span>
      <span class="ma-tab">&#128196;<small>Bills</small></span>
      <span class="ma-tab">&#128340;<small>History</small></span>
      <span class="ma-tab">&#128200;<small>Usage</small></span>
      <span class="ma-tab">&#128100;<small>Profile</small></span>
    </nav>`;

  const $ = (sel) => rootEl.querySelector(sel);
  const screens = Array.from(rootEl.querySelectorAll('.screen'));
  const dots = Array.from(rootEl.querySelectorAll('.ma-dot'));

  // ---------- state -> DOM ----------

  // Every dynamic region is re-rendered from `account` etc., so the DOM can never
  // drift from the state.
  function renderDynamic() {
    $('#ma-hello').innerHTML =
      `<span>Consumer: <b>${account.name}</b></span><span>Service Conn. No: <b>${account.number}</b></span>`;

    $('#ma-activity').innerHTML =
      '<tr class="ma-th"><th>Date</th><th>Receipt ref</th><th>Mode</th><th>Amount</th></tr>'
      + account.history.slice(0, 6).map((h) => `
      <tr class="ma-row" data-node data-desc="${h.desc}">
        <td class="ma-row-when">${h.date}</td>
        <td class="ma-row-what">${h.ref}</td>
        <td>${h.mode || 'UPI'}</td>
        <td class="ma-row-val">${INR}${h.amount}</td>
      </tr>`).join('');

    const owing = account.outstanding > 0;
    const arrears = owing ? account.arrears : 0;
    const curr = owing ? account.current : 0;
    $('#ma-bill-body').innerHTML = `
      <div class="ma-card">
        <div class="ma-card-h">Bill details</div>
        <div class="ma-kv"><span>Service connection no.</span><b data-node data-desc="Service connection number">${account.number}</b></div>
        <div class="ma-kv"><span>Consumer name</span><b data-node data-desc="Consumer name">${account.name}</b></div>
        <div class="ma-kv"><span>Assessment period</span><b data-node>${account.period}</b></div>
        <div class="ma-kv"><span>Meter reading (prev / curr)</span><b data-node>${account.prev} / ${account.curr}</b></div>
        <div class="ma-kv"><span>Units consumed</span><b data-node>${account.units} kWh</b></div>
        <div class="ma-kv"><span>Due date</span><b data-node data-desc="Due date">${owing ? account.due : '-'}</b></div>
      </div>
      <div class="ma-card">
        <table class="ma-brk">
          <tr><td>Arrears</td><td data-node>${INR}${arrears}</td></tr>
          <tr><td>Current charges (energy, fixed, duty)</td><td data-node>${INR}${curr}</td></tr>
          <tr class="ma-brk-t"><td>Total payable</td><td data-node>${INR}${arrears + curr}</td></tr>
        </table>
        <div class="ma-amount-row">
          <span>Amount due</span>
          <span class="ma-amount" data-node data-desc="Amount due">${owing ? INR + account.outstanding : 'No dues'}</span>
        </div>
      </div>
      <div class="ma-links"><span class="ma-link" data-node>Download bill</span><span class="ma-link" data-node>View usage</span><span class="ma-link" data-node>Dispute bill</span></div>
      ${owing
        ? `<div class="ma-fine" data-node>Pay by the due date. A late payment surcharge applies after the due date and supply may be disconnected for non-payment as per tariff regulations. Taxes included.</div>
           <button type="button" class="ma-primary" data-node data-act="pay-now">Pay Now</button>`
        : '<div class="ma-nodues" data-node>No dues. Your last payment has been received. Thank you.</div>'}`;

    $('#ma-method-note').innerHTML =
      `Paying ${INR}${account.outstanding} &middot; Service Conn. No ${account.number}`;
    $('#ma-pin-info').innerHTML = `Paying ${INR}${account.outstanding} to TN Power Connect`;

    $('#ma-success-body').innerHTML = receipt ? `
      <div class="ma-tick" aria-hidden="true">&#10003;</div>
      <h2 data-node>Payment successful</h2>
      <p class="ma-rc-amt" data-node>${INR}${receipt.amount} paid</p>
      <table class="ma-rc">
        <tr><td>Reference no.</td><td data-node>Ref ${receipt.ref}</td></tr>
        <tr><td>Date</td><td data-node>${receipt.date}</td></tr>
        <tr><td>Time</td><td data-node>${receipt.time}</td></tr>
        <tr><td>Mode of payment</td><td data-node>${receipt.mode}</td></tr>
        <tr><td>Service conn. no.</td><td data-node>${account.number}</td></tr>
        <tr><td>Consumer</td><td data-node>${account.name}</td></tr>
      </table>
      <div class="ma-links"><span class="ma-link" data-node>Share receipt</span><span class="ma-link" data-node>Download e-receipt</span></div>` : '<h2 data-node>No payment made</h2>';

    // `soon` doubles as the real balance view for the balance tile.
    $('#ma-soon-body').innerHTML = stub === 'balance' ? `
      <h2 data-node>Outstanding balance</h2>
      <div class="ma-amount ma-amount-lg" data-node data-desc="Outstanding balance">${account.outstanding > 0 ? INR + account.outstanding : 'No dues'}</div>
      <p data-node>${account.outstanding > 0 ? 'Due by ' + account.due : 'All bills are paid'}</p>` : `
      <div class="ma-soon-ico" aria-hidden="true">&#128679;</div>
      <h2 data-node>${STUB_NAMES[stub] || 'This service'}</h2>
      <p data-node>Coming soon</p>`;

    paintPin();
  }

  function paintPin() {
    dots.forEach((d, i) => d.classList.toggle('on', i < pinBuf.length));
    const msg = $('#ma-pin-msg');
    msg.textContent = pinMsg;
    msg.hidden = !pinMsg;
    if (pinMsg) msg.setAttribute('data-node', ''); else msg.removeAttribute('data-node');
    rootEl.classList.toggle('ma-locked', locked);
  }

  function show(id) {
    currentScreen = id;
    if (id === 'pin') pinMsg = locked ? lockedMessage() : '';
    renderDynamic();
    screens.forEach((s) => { s.hidden = s.dataset.screen !== id; });
    rootEl.dataset.current = id;
    const active = screens.find((s) => !s.hidden);
    if (active) active.scrollTop = 0;
    // Notify only once layout has settled, so a reader sees final bounds.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (typeof onScreenChange === 'function') onScreenChange(id);
    }));
  }

  const lockedMessage = () => 'PIN locked after 3 wrong attempts. Please try later.';

  // Used for resets: make exactly n digits "entered". Placeholder digits can never
  // match the real PIN, so a pad forced to 4 digits simply fails validation.
  function setPinDigits(n) {
    const k = Math.max(0, Math.min(PIN_LENGTH, Math.floor(Number(n) || 0)));
    pinBuf = pinBuf.slice(0, k).padEnd(k, '?');
    paintPin();
  }

  // ---------- the payment rail (the one simulated part) ----------

  function submitPin() {
    if (locked) { pinMsg = lockedMessage(); paintPin(); return; }
    if (pinBuf.length < PIN_LENGTH) {
      pinMsg = 'Enter all 4 digits';
      paintPin();
      return;
    }
    if (pinBuf === CORRECT_PIN) {
      const amount = account.outstanding;
      receipt = {
        ref: makeRef(), amount, date: todayString(), mode: MODE_NAMES[payMode],
        time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      };
      if (amount > 0) {
        account.history.unshift({
          ref: receipt.ref, date: receipt.date, amount,
          desc: 'Bill paid - Nov 2026', mode: receipt.mode.split(' ')[0],
        });
        account.outstanding = 0;
        account.due = null;
      }
      pinBuf = '';
      show('success');
      return;
    }
    // Wrong PIN: count it, clear the pad, say how many tries remain.
    attemptsLeft -= 1;
    pinBuf = '';
    if (attemptsLeft <= 0) {
      locked = true;
      pinMsg = lockedMessage();
    } else {
      pinMsg = `Incorrect PIN, ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left`;
    }
    paintPin();
  }

  // ---------- taps ----------

  function handleAct(act) {
    const digit = /^pin-(\d)$/.exec(act);
    if (digit) {
      if (locked) { pinMsg = lockedMessage(); }
      else if (pinBuf.length < PIN_LENGTH) { pinBuf += digit[1]; pinMsg = ''; }
      paintPin();
      return;
    }
    switch (act) {
      case 'electricity': show('bill'); break;
      case 'gas': case 'recharge': case 'balance': case 'family':
        stub = act; show('soon'); break;
      case 'pay-now': show('method'); break;
      case 'upi': case 'card': case 'netbanking': payMode = act; pinBuf = ''; show('pin'); break;
      case 'pin-back': pinBuf = pinBuf.slice(0, -1); paintPin(); break;
      case 'pin-ok': submitPin(); break;
      case 'done': show('home'); break;
      case 'back': show(currentScreen === 'method' ? 'bill' : 'home'); break;
      default: break;
    }
  }

  // One delegated listener. Real user taps are the only thing that navigates.
  rootEl.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (el && rootEl.contains(el)) {
      if (typeof onTap === 'function') onTap(el.dataset.act, currentScreen);
      handleAct(el.dataset.act);
      return;
    }
    // Tapping decorative chrome is still a tap; report it as 'other'.
    const chrome = ev.target.closest('[data-node], .ma-tab');
    if (chrome && typeof onTap === 'function') onTap('other', currentScreen);
  });

  show('home');

  return {
    goto(id) {
      if (!screens.some((s) => s.dataset.screen === id)) return;
      show(id);
    },
    current: () => currentScreen,
    // Full restore: seeded account, history, attempts, lock, receipt, stub.
    reset() {
      account = freshAccount();
      stub = null; receipt = null; payMode = 'upi'; pinBuf = ''; pinMsg = '';
      attemptsLeft = MAX_ATTEMPTS; locked = false;
      show('home');
    },
    setPinDigits,
  };
}
