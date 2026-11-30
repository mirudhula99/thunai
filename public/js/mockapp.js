// mockapp.js - a deliberately ordinary, busy electricity-utility app ("Tamil Nadu
// Power" style, in English). It is the PROBLEM Thunai solves: small text, banners,
// dense rows, a tab bar.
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

// Seed state. reset() rebuilds the live account from this, so it is never mutated.
const SEED = {
  name: 'Ramasamy K',
  number: '0412 3456 7890',
  period: '01 Oct - 30 Nov 2026',
  units: 214,
  outstanding: 842,
  due: '05 Dec 2026',
  history: [
    { ref: 'TN2610120417', date: '12 Oct 2026', amount: 796, desc: 'Bill paid - Sep 2026' },
    { ref: 'TN2608090233', date: '09 Aug 2026', amount: 731, desc: 'Bill paid - Jul 2026' },
    { ref: 'TN2606110158', date: '11 Jun 2026', amount: 688, desc: 'Bill paid - May 2026' },
  ],
};

// Home tiles. These five are the clickable ones the planner knows about.
const TILES = [
  { act: 'electricity', icon: '\u{1F4A1}', label: 'Electricity Bill', tint: '#e0f2fe' },
  { act: 'gas',         icon: '\u{1F525}', label: 'Gas Cylinder',     tint: '#fee2e2' },
  { act: 'recharge',    icon: '\u{1F4F1}', label: 'Mobile Recharge',  tint: '#ede9fe' },
  { act: 'balance',     icon: '\u{1F4B0}', label: 'Check Balance',    tint: '#dcfce7' },
  { act: 'family',      icon: '\u{1F46A}', label: 'Family Accounts',  tint: '#fef9c3' },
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
  let receipt = null;     // { ref, amount, date } of the payment just made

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

  const appBar = (title, back) => `
    <div class="ma-bar">
      ${back
        ? '<button type="button" class="ma-bar-back" data-node data-act="back" data-desc="Back">&#8592;</button>'
        : '<span class="ma-bar-logo" aria-hidden="true">⚡</span>'}
      <span class="ma-bar-title" data-node>${title}</span>
      <span class="ma-bar-bell" data-node data-desc="Notifications">&#128276;<i>3</i></span>
    </div>`;

  rootEl.classList.add('mockapp');
  rootEl.innerHTML = `
    <div class="ma-status" aria-hidden="true"><span>9:41</span><span>4G &#9650; 87%</span></div>
    <div class="ma-screens">

      <section class="screen" data-screen="home">
        ${appBar('TN Power Connect', false)}
        <div class="ma-hello" data-node id="ma-hello"></div>
        <div class="ma-ticker" data-node>&#128226; Scheduled maintenance Sun 6am-9am &middot; Anna Nagar, T. Nagar &middot; Beware of fake SMS</div>
        <div class="ma-promo" data-node data-desc="Promotion">
          <b>PAY &amp; WIN!</b> Get 5% cashback up to &#8377;50 on first UPI bill payment. <u>T&amp;C apply</u>
        </div>
        <div class="ma-grid">
          ${TILES.map(tile).join('')}
          ${decoy('\u{1F4C4}', 'Apply New Connection')}
          ${decoy('\u{1F4DE}', 'Complaints')}
          ${decoy('\u{1F4CD}', 'Find Office')}
        </div>
        <div class="ma-ad" data-node data-desc="Advertisement">
          <span class="ma-ad-tag">Ad</span> Solar rooftop subsidy up to 40% &mdash; <u>Know more</u>
        </div>
        <h3 class="ma-h" data-node>Recent activity</h3>
        <ul class="ma-list" id="ma-activity"></ul>
        <div class="ma-foot" data-node>Helpline 1912 &middot; v4.2.7 &middot; Privacy &middot; Terms</div>
      </section>

      <section class="screen" data-screen="bill" hidden>
        ${appBar('Electricity Bill', true)}
        <div id="ma-bill-body"></div>
      </section>

      <section class="screen" data-screen="method" hidden>
        ${appBar('Choose payment method', true)}
        <div class="ma-fine" data-node id="ma-method-note"></div>
        <ul class="ma-methods">
          <li><button type="button" class="ma-method" data-node data-act="upi"><span>&#128241; UPI</span><small>GPay, PhonePe, Paytm &middot; 5% cashback</small></button></li>
          <li><button type="button" class="ma-method" data-node data-act="card"><span>&#128179; Debit / Credit Card</span><small>Convenience fee 0.9%</small></button></li>
          <li><button type="button" class="ma-method" data-node data-act="netbanking"><span>&#127974; Net Banking</span><small>All major banks</small></button></li>
        </ul>
        <div class="ma-promo" data-node data-desc="Promotion"><b>Tip:</b> Save your card for faster checkout next time.</div>
        <button type="button" class="ma-secondary" data-node data-act="back">Back to bill</button>
      </section>

      <section class="screen" data-screen="pin" hidden>
        ${appBar('Enter UPI PIN', false)}
        <div class="ma-pin-info" data-node id="ma-pin-info"></div>
        <div class="ma-dots" aria-hidden="true">
          ${Array.from({ length: PIN_LENGTH }, () => '<i class="ma-dot"></i>').join('')}
        </div>
        <div class="ma-pin-msg" id="ma-pin-msg"></div>
        <div class="ma-keypad">${keypad}</div>
      </section>

      <section class="screen" data-screen="success" hidden>
        ${appBar('Payment status', false)}
        <div class="ma-success" id="ma-success-body"></div>
        <button type="button" class="ma-primary" data-node data-act="done">Done</button>
      </section>

      <section class="screen" data-screen="soon" hidden>
        ${appBar('Service', true)}
        <div class="ma-soon" id="ma-soon-body"></div>
        <button type="button" class="ma-secondary" data-node data-act="back">Back</button>
      </section>

    </div>
    <nav class="ma-tabs" aria-label="Main">
      <span class="ma-tab on">&#127968;<small>Home</small></span>
      <span class="ma-tab">&#128196;<small>Bills</small></span>
      <span class="ma-tab">&#128340;<small>History</small></span>
      <span class="ma-tab">&#127873;<small>Offers</small></span>
      <span class="ma-tab">&#128100;<small>Profile</small></span>
    </nav>`;

  const $ = (sel) => rootEl.querySelector(sel);
  const screens = Array.from(rootEl.querySelectorAll('.screen'));
  const dots = Array.from(rootEl.querySelectorAll('.ma-dot'));

  // ---------- state -> DOM ----------

  // Every dynamic region is re-rendered from `account` etc., so the DOM can never
  // drift from the state.
  function renderDynamic() {
    $('#ma-hello').innerHTML = `Welcome, ${account.name} &middot; Cons. No. ${account.number}`;

    $('#ma-activity').innerHTML = account.history.slice(0, 6).map((h) => `
      <li class="ma-row" data-node data-desc="${h.desc}">
        <span class="ma-row-what">${h.desc}<small>Ref ${h.ref}</small></span>
        <span class="ma-row-val">${INR} ${h.amount}</span>
        <span class="ma-row-when">${h.date.slice(0, 6)}</span>
      </li>`).join('');

    const owing = account.outstanding > 0;
    $('#ma-bill-body').innerHTML = `
      <div class="ma-card">
        <div class="ma-kv"><span>Consumer name</span><b data-node data-desc="Consumer name">${account.name}</b></div>
        <div class="ma-kv"><span>Consumer no.</span><b data-node>${account.number}</b></div>
        <div class="ma-kv"><span>Billing period</span><b data-node>${account.period}</b></div>
        <div class="ma-kv"><span>Units consumed</span><b data-node>${account.units} kWh</b></div>
        <div class="ma-kv"><span>Due date</span><b data-node data-desc="Due date">${owing ? account.due : '-'}</b></div>
        <div class="ma-amount-row">
          <span>Amount due</span>
          <span class="ma-amount" data-node data-desc="Amount due">${owing ? INR + account.outstanding : 'No dues'}</span>
        </div>
      </div>
      <div class="ma-ad" data-node data-desc="Advertisement">
        <span class="ma-ad-tag">Ad</span> Switch to e-bill, save paper &mdash; <u>Register</u>
      </div>
      ${owing
        ? `<div class="ma-fine" data-node>Late payment surcharge of 2% applies after due date. Taxes included. Disconnection notice may be issued after 15 days.</div>
           <button type="button" class="ma-primary" data-node data-act="pay-now">Pay Now</button>`
        : '<div class="ma-nodues" data-node>No dues. Your last payment has been received. Thank you.</div>'}
      <span class="ma-link" data-node>Download PDF &middot; View bill history &middot; Dispute bill</span>`;

    $('#ma-method-note').innerHTML =
      `Paying ${INR}${account.outstanding} to TANGEDCO &middot; Cons. ${account.number}`;
    $('#ma-pin-info').innerHTML = `Paying ${INR}${account.outstanding} &middot; TANGEDCO`;

    $('#ma-success-body').innerHTML = receipt ? `
      <div class="ma-tick" aria-hidden="true">&#10003;</div>
      <h2 data-node>Payment successful</h2>
      <p data-node>${INR}${receipt.amount} paid</p>
      <p data-node>Ref ${receipt.ref}</p>
      <p data-node>${receipt.date}</p>` : '<h2 data-node>No payment made</h2>';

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
      receipt = { ref: makeRef(), amount, date: todayString() };
      if (amount > 0) {
        account.history.unshift({
          ref: receipt.ref, date: receipt.date, amount,
          desc: 'Bill paid - Nov 2026',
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
      case 'upi': case 'card': case 'netbanking': pinBuf = ''; show('pin'); break;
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
      stub = null; receipt = null; pinBuf = ''; pinMsg = '';
      attemptsLeft = MAX_ATTEMPTS; locked = false;
      show('home');
    },
    setPinDigits,
  };
}
