"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "ui.js"), "utf8");

function render(model, facilities, inbox) {
  let html = "";
  const styles = [];
  const listeners = {};
  const hubCalls = [];
  const career = {
    inbox: Array.isArray(inbox) ? inbox : [],
    userTeamId: 1,
    startDate: "2026-09-01",
    currentDate: "2026-09-01",
    mediaOffers: model && Array.isArray(model.mediaOffers) ? model.mediaOffers : []
  };
  const uiState = { mediaPick: null, bigList: null, officeOpen: true, windowJustOpened: false, renders: 0 };
  const sandbox = {
    console,
    tl: (text, vars) => String(text).replace(/\{(\w+)\}/g, (match, key) => (
      vars && vars[key] != null ? vars[key] : match
    )),
    fmtMoney: (value) => "$" + Math.round(Number(value) || 0).toLocaleString(),
    fmtDateShort: (value) => String(value),
    showToast: () => {},
    render: () => { uiState.renders += 1; },
    mediaPick: uiState.mediaPick,
    bigList: uiState.bigList,
    officeOpen: uiState.officeOpen,
    windowJustOpened: uiState.windowJustOpened,
    mediaDetailHtml: (offer) => '<div class="mo-mail">Offer ' + offer.id + "</div>",
    tab: "staff-rework",
    tabInnerHtml: () => "",
    topbarHtml: () => "",
    transfersHtml: () => "<main>Transfers</main>",
    squadHtml: () => '<div class="player-row" data-action="player-detail" data-pid="11"><span>First Player</span></div>',
    financesViewHtml: () => '<div class="ec-block">Wages</div><div class="fin-slider"></div>',
    C: () => career,
    inboxPaneHtml: () => '<div class="ib-split">' +
      career.inbox.map((message) => message.title).join("|") +
      '</div><div class="ib-read-body">Body</div>',
    inboxRowsHtml: () => "",
    mailBodyHtml: () => "default mail",
    msgNeedsYou: () => false,
    isPlayerMode: () => false,
    localStorage: { getItem: () => null, setItem: () => {} },
    hubPlus: { call: (...args) => {
      hubCalls.push(args);
      return Promise.resolve({ ok: true });
    } },
    S: {
      staffRework: Object.assign({ weeklyWageRoom: 1000000000 }, model),
      youthAcademy: model.youthAcademy,
      facilities
    },
    facilitiesWindowHtml: () => '<div class="fac-card-foot"></div>',
    document: {
      createElement: () => ({ textContent: "" }),
      head: { appendChild: (style) => styles.push(style.textContent) },
      addEventListener: (type, handler) => {
        if (!listeners[type]) listeners[type] = [];
        listeners[type].push(handler);
      },
      querySelector: () => null
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  html = sandbox.tabInnerHtml();
  return {
    html,
    css: styles.join(""),
    transfersHtml: sandbox.transfersHtml,
    squadHtml: sandbox.squadHtml,
    financesViewHtml: sandbox.financesViewHtml,
    mailBodyHtml: sandbox.mailBodyHtml,
    mediaDetailHtml: sandbox.mediaDetailHtml,
    uiState,
    facilitiesWindowHtml: sandbox.facilitiesWindowHtml,
    inboxPaneHtml: sandbox.inboxPaneHtml,
    career,
    listeners,
    hubCalls,
    sandbox
  };
}

function role(key, name, max, hired, tiers) {
  return { key, name, max, hired, summary: name + " summary.", tiers };
}

const TIERS = [
  { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect." },
  { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect." },
  { key: "best", label: "Tier III", fee: 180000, wage: 550, desc: "Tier III effect." }
];

test("staff rework UI avoids the game's .sr-* stylesheet classes", () => {
  for (const selector of [".sr-card", ".sr-count", ".sr-none", ".sr-row", ".sr-acts", ".sr-pending"]) {
    assert.equal(source.includes(selector), false, selector + " is already defined by the game stylesheet");
  }
  assert.ok(source.includes(".srw-card"));
  assert.ok(source.includes(".srw-member"));
  assert.ok(source.includes(".srw-roster"));
});

test("a full scout roster renders one clean row per scout", () => {
  const html = render({
    budget: 8800000,
    totalWage: 850,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [
      role("scout", "Scout", 3, [
        { id: 1, name: "Sora Kim", tier: "best", tierLabel: "Tier III", wage: 550 },
        { id: 2, name: "Noor Haddad", tier: "bad", tierLabel: "Tier I", wage: 150 },
        { id: 3, name: "Luca Petrov", tier: "bad", tierLabel: "Tier I", wage: 150 }
      ], TIERS),
      role("mental_coach", "Mental Coach", 1, [], TIERS)
    ]
  }).html;

  assert.equal((html.match(/class="srw-member"/g) || []).length, 3);
  assert.match(html, /class="srw-roster"/);
  assert.match(html, /class="srw-count">3 \/ 3 hired</);
  assert.match(html, /Role capacity reached \(3\/3\)\./);
  assert.match(html, /value="best" selected/);
  assert.match(html, /data-srw-effect="scout"><b>Selected tier effect<\/b>Tier III effect\./);
  assert.doesNotMatch(html, /class="sr-card"/);
});

test("staff hire controls reflect weekly wage room", () => {
  const model = {
    weeklyWageRoom: 149,
    budget: 1000000,
    totalWage: 0,
    roles: [role("engineer", "Engineer", 1, [], [
      { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect." },
      { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect." },
      { key: "best", label: "Tier III", fee: 0, wage: 550, desc: "Tier III effect." }
    ])]
  };
  const html = render(model).html;
  assert.match(html, /weekly wage budget room/);
  assert.match(html, /data-srw-hire="engineer"[^>]*disabled/);
  assert.match(html, /Not enough weekly wage budget room: \$149 available; this action adds \$150 per week/);

  model.weeklyWageRoom = 150;
  const affordableHtml = render(model).html;
  assert.doesNotMatch(affordableHtml, /data-srw-hire="engineer"[^>]*disabled/);
  assert.match(affordableHtml, /data-srw-wage-warning hidden/);

  const upgradeHtml = render({
    weeklyWageRoom: 100,
    budget: 1000000,
    totalWage: 150,
    roles: [role("engineer", "Engineer", 1, [
      { id: 1, name: "Engineer One", tier: "bad", tierLabel: "Tier I", wage: 150 }
    ], [
      { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect." },
      { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect." },
      { key: "best", label: "Tier III", fee: 0, wage: 550, desc: "Tier III effect." }
    ])]
  }).html;
  assert.match(upgradeHtml, /data-srw-hire="engineer"[^>]*disabled/);
  assert.match(upgradeHtml, /Not enough weekly wage budget room: \$100 available; this action adds \$150 per week/);
});

test("Financial Preferences expose both policies only when a Director is hired", () => {
  const unlocked = render({
    roles: [],
    financialPreferencesUnlocked: true,
    autoManageFinances: true,
    autoManagePolicy: "transfer-surplus",
    sendMonthlyExpenseReport: false
  }).html;
  assert.match(unlocked, /data-srw-setting="autoManageFinances" checked/);
  assert.match(unlocked, /value="shortfall"/);
  assert.match(unlocked, /value="transfer-surplus" selected/);
  assert.match(unlocked, /data-srw-setting="sendMonthlyExpenseReport"/);

  const locked = render({ roles: [], financialPreferencesUnlocked: false }).html;
  assert.match(locked, /Hire a Financial Director to unlock Financial Preferences/);
  assert.doesNotMatch(locked, /data-srw-setting="autoManageFinances"/);
});

test("a full roster of Tier III scouts only offers the fire action", () => {
  const best = { tier: "best", tierLabel: "Tier III", wage: 550 };
  const html = render({
    budget: 0,
    totalWage: 1650,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("scout", "Scout", 3, [
      Object.assign({ id: 1, name: "Sora Kim" }, best),
      Object.assign({ id: 2, name: "Noor Haddad" }, best),
      Object.assign({ id: 3, name: "Luca Petrov" }, best)
    ], TIERS)]
  }).html;

  assert.match(html, /Fire a Scout to free a slot\./);
  assert.doesNotMatch(html, /data-srw-tier="scout"/);
  assert.doesNotMatch(html, /srw-hire/);
});

test("an empty single-slot role shows the hire form", () => {
  const html = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: true,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("mental_coach", "Mental Coach", 1, [], TIERS)]
  }).html;

  assert.match(html, /Hire Mental Coach/);
  assert.match(html, /data-srw-hire="mental_coach"/);
  assert.match(html, /data-srw-name="mental_coach"/);
  assert.match(html, /value="bad" selected/);
  assert.doesNotMatch(html, /srw-limit/);
});

test("Media Trainer preferences expose mutually exclusive auto-acceptance and recommendation modes", () => {
  const html = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    mediaPreferencesUnlocked: true,
    mediaAutoAcceptSafeOffers: false,
    mediaRecommendSafeOffers: true,
    mediaScheduleBlockedReports: true,
    mediaAutoAcceptReports: true,
    roles: []
  }).html;

  assert.match(html, /Media offer preferences/);
  assert.match(html, /data-srw-media-mode/);
  assert.match(html, /<option value="manual">Manual — I choose whether to accept offers<\/option>/);
  assert.match(html, /<option value="auto">Automatically accept the highest-paying safe offer<\/option>/);
  assert.match(html, /<option value="recommend" selected>Email me the highest-paying safe offer for each player<\/option>/);
  assert.match(html, /data-srw-setting="mediaScheduleBlockedReports"/);
  assert.match(html, /data-srw-setting="mediaScheduleBlockedReports" checked/);
  assert.match(html, /Notify me when offers are blocked by the schedule or when players might miss games/);
  assert.match(html, /data-srw-setting="mediaAutoAcceptReports"/);
  assert.match(html, /Report when players are automatically sent on media offers/);
  assert.match(html, /known or uncertain schedule conflicts/);
  const autoHtml = render({
    roles: [],
    mediaPreferencesUnlocked: true,
    mediaAutoAcceptSafeOffers: true,
    mediaRecommendSafeOffers: false
  }).html;
  assert.match(autoHtml, /<option value="auto" selected>/);
  const idleHtml = render({
    roles: [],
    mediaPreferencesUnlocked: true,
    mediaAutoAcceptSafeOffers: false,
    mediaRecommendSafeOffers: false,
    mediaScheduleBlockedReports: true
  }).html;
  assert.match(idleHtml, /data-srw-setting="mediaScheduleBlockedReports" disabled checked/);
  assert.match(idleHtml, /Enable automatic acceptance or recommendations to receive blocked-offer notifications/);

  const recommendationChange = render({ roles: [], mediaPreferencesUnlocked: true });
  const target = {
    value: "recommend",
    matches: (selector) => selector === "[data-srw-media-mode]"
  };
  recommendationChange.listeners.change.forEach((listener) => {
    listener({ target });
  });
  assert.deepEqual(JSON.parse(JSON.stringify(recommendationChange.hubCalls[0][2])), {
    op: "settings",
    mediaAutoAcceptSafeOffers: false,
    mediaRecommendSafeOffers: true
  });
});

test("recommendation mail opens the media screen and highlights the referenced offer", () => {
  const rendered = render({
    roles: [],
    mediaRecommendedOfferIds: [42],
    mediaOffers: [{ id: 42, pid: 11, accepted: false, expires: "2026-09-10" }]
  });
  const body = rendered.mailBodyHtml({
    body: "Recommended offer details",
    data: { staffReworkMediaRecommendationReport: { recommendations: [{ offerId: 42 }] } }
  });
  assert.match(body, /default mail/);
  assert.match(body, /data-srw-media-recommendations-open/);
  assert.match(body, /data-srw-media-offer-ids="42"/);

  const target = {
    disabled: false,
    getAttribute: (name) => name === "data-srw-media-offer-ids" ? "42" : null,
    closest: (selector) => selector === "[data-srw-media-recommendations-open]" ? target : null
  };
  const event = {
    target,
    preventDefault: () => {},
    stopPropagation: () => {},
    stopImmediatePropagation: () => {}
  };
  for (const listener of rendered.listeners.click) listener(event);
  assert.equal(rendered.sandbox.bigList, "media");
  assert.equal(rendered.sandbox.mediaPick, 42);
  assert.equal(rendered.sandbox.officeOpen, false);
  assert.match(rendered.mediaDetailHtml({ id: 42 }), /Recommended by Media Trainer/);
  assert.doesNotMatch(rendered.mediaDetailHtml({ id: 43 }), /Recommended by Media Trainer/);
});

test("staff tier selectors label facility requirements and disable locked upgrades", () => {
  const tiers = [
    { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect.", requiredFacilityTier: 0, unlocked: true },
    { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect.", requiredFacilityTier: 1, requiredFacilityName: "Gaming house", unlocked: true },
    { key: "best", label: "Tier III", fee: 180000, wage: 550, desc: "Tier III effect.", requiredFacilityTier: 4, requiredFacilityName: "Performance centre", unlocked: false }
  ];
  const html = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("media_trainer", "Media Trainer", 1, [], tiers)]
  }).html;

  assert.match(html, /value="mid" data-wage="300">Tier II - Requires Gaming house \(HQ Tier 1\)/);
  assert.match(html, /value="best" data-wage="550" disabled>Tier III - Locked - requires Performance centre \(HQ Tier 4\)/);
});

test("grandfathered staff remain visible with a facility warning and disabled upgrade", () => {
  const tiers = [
    { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect.", requiredFacilityTier: 0, unlocked: true },
    { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect.", requiredFacilityTier: 1, requiredFacilityName: "Gaming house", unlocked: false },
    { key: "best", label: "Tier III", fee: 180000, wage: 550, desc: "Tier III effect.", requiredFacilityTier: 4, requiredFacilityName: "Performance centre", unlocked: false }
  ];
  const html = render({
    budget: 0,
    totalWage: 550,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("media_trainer", "Media Trainer", 1, [
      {
        id: 1,
        name: "Existing Media Trainer",
        tier: "best",
        tierLabel: "Tier III",
        wage: 550,
        requiredFacilityTier: 4,
        requiredFacilityName: "Performance centre",
        grandfathered: true
      }
    ], tiers)]
  }).html;

  assert.match(html, /Existing staff retained; Performance centre \(HQ Tier 4\) is required for new hires and upgrades/);
  assert.match(html, /data-srw-upgrade="1"[^>]*disabled/);
});

test("the hire selector shows zero Tier II signing fees and the Tier III fee", () => {
  const tiers = [
    { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect." },
    { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect." },
    { key: "best", label: "Tier III", fee: 180000, wage: 550, desc: "Tier III effect." }
  ];
  const html = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("scout", "Scout", 3, [], tiers)]
  }).html;

  assert.match(html, /Tier I - No signing fee \/ \$150 weekly/);
  assert.match(html, /Tier II - No signing fee \/ \$300 weekly/);
  assert.match(html, /Tier III - \$180,000 signing fee \/ \$550 weekly/);
});

test("a hired single-slot role suggests the next tier for an upgrade", () => {
  const html = render({
    budget: 0,
    totalWage: 150,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("engineer", "Engineer", 1, [
      { id: 1, name: "Pavel Rios", tier: "bad", tierLabel: "Tier I", wage: 160 }
    ], TIERS)]
  }).html;

  assert.match(html, /Change Engineer/);
  assert.match(html, /Upgrade \/ replace/);
  assert.match(html, /value="mid" selected/);
  assert.match(html, /Current effect: Tier I effect\./);
  assert.match(html, /data-srw-effect="engineer"><b>Selected tier effect<\/b>Tier II effect\./);
});

test("the hired Playstyle Coach exposes its saved focus selector", () => {
  const html = render({
    budget: 0,
    totalWage: 300,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    playstyleFocus: "anticipate",
    playstyleOptions: [
      { id: "bruiser", name: "Bruiser" },
      { id: "anticipate", name: "Anticipate" }
    ],
    roles: [role("playstyle_coach", "Playstyle Coach", 1, [
      { id: 1, name: "Rae Sullivan", tier: "mid", tierLabel: "Tier II", wage: 300 }
    ], TIERS)]
  }).html;

  assert.match(html, /data-srw-playstyle-focus/);
  assert.match(html, /<option value="anticipate" selected>Anticipate<\/option>/);
});

test("multi-slot staff cards span the layout and keep each member in its own grid row", () => {
  const rendered = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("scout", "Scout", 3, [], TIERS)]
  });

  assert.match(rendered.html, /class="srw-card srw-card-multiple"/);
  assert.match(rendered.css, /\.srw-grid>\.srw-card-multiple\{grid-column:1\/-1\}/);
  assert.match(rendered.css, /\.srw-card \.srw-roster\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
  assert.match(rendered.css, /\.srw-card \.srw-member\{display:grid;grid-template-columns:minmax\(0,1fr\) auto/);
});

test("Staff Rework renders stored expense messages for compatibility", () => {
  const mailBody = render({ roles: [] }).mailBodyHtml({
    data: {
      rlcExpenses: {
        from: "2026-08-01",
        to: "2026-08-31",
        lines: [
          { k: "wages", amount: 100 },
          { k: "staff-role-wages", name: "Scout wages", amount: 200 },
          { k: "staff", amount: 300 },
          { k: "staff-role-fees", name: "Engineer signing fees", amount: 400 },
          { k: "rent", amount: 500 },
          { k: "business", amount: 600 }
        ],
        total: 2100,
        budget: 5000
      }
    }
  });

  assert.match(mailBody, /Player and staff wages/);
  assert.match(mailBody, /Scout wages/);
  assert.match(mailBody, /Staff signing fees/);
  assert.match(mailBody, /Engineer signing fees/);
  assert.match(mailBody, /Rent and upkeep/);
  assert.match(mailBody, /Club business purchases/);
  assert.match(mailBody, /\$2,100/);
  assert.match(mailBody, /\$5,000/);
});

test("Staff Rework displays facility rent without the incompatible Facility Rent add-on", () => {
  const facilitiesWindowHtml = render({ roles: [] }, {
    list: [{ upkeep: 1500 }]
  }).facilitiesWindowHtml;

  assert.match(facilitiesWindowHtml(), /Rent: \$1,500/);
  assert.match(facilitiesWindowHtml(), /<div class="fac-card-foot">/);
});

test("Notifications Staff Reports tab filters Staff Rework, Youth Academy, and Finance Director reports", () => {
  const rendered = render({ roles: [] }, null, [
    { id: 1, title: "Playstyle report", data: { staffReworkPlaystyleReport: {} } },
    { id: 2, title: "Youth scouting report", data: { rlcYouthReport: 1 } },
    { id: 3, title: "Academy development report", data: { rlcYouthDevelopmentReport: 1 } },
    { id: 4, title: "Loan monthly report", data: { rlcYouthLoanId: 1, rlcYouthLoanMonth: "2026-11" } },
    { id: 5, title: "Monthly expense report", data: { rlcExpenses: {} } },
    { id: 6, title: "Non-youth loan report", data: { rlcStaffLoanId: 1, rlcStaffLoanMonth: "2026-11" } },
    { id: 7, title: "Loan offer", data: { rlcYouthLoanOffer: 1 } },
    { id: 8, title: "Non-youth loan offer", data: { rlcStaffLoanOffer: 1 } },
    { id: 9, title: "Ordinary message", type: "news" },
    { id: 10, title: "Media Trainer automation report", data: { staffReworkMediaReport: {} } },
    { id: 11, title: "Media Trainer recommendations", data: { staffReworkMediaRecommendationReport: { recommendations: [] } } },
    { id: 12, title: "Financial Director report", data: { rlcFinancialDirectorReport: "1:2026-11" } }
  ]);
  const allHtml = rendered.inboxPaneHtml();
  assert.match(allHtml, /data-srw-inbox-tab="all">All<span class="n">12<\/span>/);
  assert.match(allHtml, /data-srw-inbox-tab="staff-reports">Staff Reports<span class="n">8<\/span>/);

  const button = {
    getAttribute: () => "staff-reports",
    closest: (selector) => selector === "[data-srw-inbox-tab]" ? button : null
  };
  rendered.listeners.click[0]({
    target: button,
    preventDefault: () => {},
    stopPropagation: () => {}
  });

  const reportsHtml = rendered.inboxPaneHtml();
  assert.match(reportsHtml, /data-srw-report-filter/);
  assert.match(reportsHtml, /Youth Development Coach/);
  for (const title of [
    "Playstyle report",
    "Youth scouting report",
    "Academy development report",
    "Loan monthly report",
    "Non-youth loan report",
    "Media Trainer automation report",
    "Media Trainer recommendations",
    "Financial Director report"
  ]) {
    assert.match(reportsHtml, new RegExp(title));
  }
  assert.doesNotMatch(reportsHtml, /Monthly expense report|Loan offer|Ordinary message|Club Expenses/);
  assert.equal(rendered.career.inbox.length, 12);

  const mediaFilter = {
    value: "media-trainer",
    matches: (selector) => selector === "[data-srw-report-filter]"
  };
  for (const listener of rendered.listeners.change) listener({ target: mediaFilter });
  const mediaReportsHtml = rendered.inboxPaneHtml();
  assert.match(mediaReportsHtml, /Media Trainer automation report/);
  assert.match(mediaReportsHtml, /Media Trainer recommendations/);
  assert.doesNotMatch(mediaReportsHtml, /Playstyle report|Youth scouting report|Loan monthly report/);
});

test("non-youth loans render in Transfers and Squad, with shared capacity gating acceptance", () => {
  const rendered = render({
    nonYouthLoans: {
      available: true,
      manager: { hired: true, capacity: 2, activeCount: 2 },
      players: [{
        id: 11,
        name: "First Player",
        contractSeasons: 3,
        eligible: true,
        loanListed: true,
        loan: null
      }, {
        id: 15,
        name: "Custom User Name",
        contractSeasons: 3,
        eligible: false,
        isUserPlayer: true,
        loanListed: false,
        loan: null
      }],
      offers: [{
        id: 4,
        playerName: "First Player",
        clubName: "Host Club",
        fixtures: 15,
        wageSplit: { parentPercent: 20, hostPercent: 80 }
      }],
      loans: [{
        id: 8,
        playerName: "Another Player",
        hostClubName: "Second Host",
        fixturesRemaining: 10,
        wageSplit: { parentPercent: 60, hostPercent: 40 }
      }],
      history: []
    },
    roles: []
  });
  const transfers = rendered.transfersHtml();
  assert.match(transfers, /Non-youth loans/);
  assert.match(transfers, /Shared Loan Manager capacity: 2\/2 youth and non-youth loans/);
  assert.match(transfers, /class="srw-loan-player-header"><span>Player<\/span><span>Contract<\/span><span>Status<\/span><span>Action<\/span>/);
  assert.match(transfers, /class="srw-loan-row srw-loan-player-row"/);
  assert.match(transfers, /class="srw-loan-player-cell"><span class="srw-loan-mobile-label">Contract<\/span><span>3 seasons<\/span>/);
  assert.match(rendered.css, /\.srw-loan-player-header,\.srw-loan-player-row\{display:grid;grid-template-columns:/);
  assert.match(transfers, /data-srw-loan-action="loan-unlist"/);
  assert.match(transfers, /data-srw-loan-action="loan-accept"[^>]*disabled/);
  assert.match(transfers, /Wage split \(you\/host\): 20% \/ 80%/);
  assert.match(transfers, /Wage split \(you\/host\): 60% \/ 40%/);
  assert.match(transfers, /Your player-manager character cannot be loaned/);
  assert.doesNotMatch(transfers, /data-srw-loan-player="15"/);
  assert.match(transfers, /class="btn sm srw-loan-accept" data-srw-loan-action="loan-accept"/);
  assert.match(transfers, /class="btn sm srw-loan-decline" data-srw-loan-action="loan-decline"/);
  assert.match(rendered.css, /\.srw-loan-accept\{background:#2563eb/);
  assert.match(rendered.css, /\.srw-loan-decline\{background:#b91c1c/);

  const squad = rendered.squadHtml();
  assert.match(squad, /data-srw-loan-action="loan-unlist"/);
});

test("Finance lists the parent club's weekly share for youth and non-youth loans", () => {
  const noLoans = render({ roles: [] }).financesViewHtml();
  assert.equal(noLoans, '<div class="ec-block">Wages</div><div class="fin-slider"></div>');

  const rendered = render({
    nonYouthLoans: {
      loans: [{
        playerId: 11,
        playerName: "Loaned Pro",
        hostClubName: "Host Club",
        wageSplit: { parentPercent: 90, hostPercent: 10 },
        parentWeeklyWage: 5220
      }]
    },
    youthAcademy: {
      loans: [{
        playerId: 22,
        playerName: "Loaned Prospect",
        hostClubName: "Youth Host",
        wageSplit: { parentPercent: 30, hostPercent: 70 },
        parentWeeklyWage: 30
      }]
    },
    roles: []
  });
  const finance = rendered.financesViewHtml();

  assert.match(finance, /Players out on loan/);
  assert.match(finance, /Loaned Pro/);
  assert.match(finance, /On Loan at Host Club; your club pays 90% of wages/);
  assert.match(finance, /\$5,220 \/ wk/);
  assert.match(finance, /Loaned Prospect/);
  assert.match(finance, /On Loan at Youth Host; your club pays 30% of wages/);
  assert.match(finance, /\$30 \/ wk/);
  assert.ok(finance.indexOf("Players out on loan") < finance.indexOf('class="fin-slider"'));
});

test("Assistant Coach training controls unlock progressively by tier", () => {
  const tierOne = render({
    autoTrainUnlocked: true,
    autoFillUnlocked: false,
    trainingStrategyUnlocked: false,
    autoTrainEnabled: true,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    roles: []
  }).html;
  assert.match(tierOne, /data-srw-setting="autoTrainEnabled" checked/);
  assert.match(tierOne, /data-srw-setting="autoFill" disabled/);
  assert.doesNotMatch(tierOne, /data-srw-setting="autoFill" disabled checked/);
  assert.match(tierOne, /At Tier I, Auto-Train only processes manually filled sessions; it will not fill empty slots/);
  assert.match(tierOne, /data-srw-setting="skipCapped" disabled/);
  assert.match(tierOne, /data-srw-training-strategy disabled/);

  const tierTwo = render({
    autoTrainUnlocked: true,
    autoFillUnlocked: true,
    trainingStrategyUnlocked: false,
    autoTrainEnabled: true,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: []
  }).html;
  assert.match(tierTwo, /data-srw-setting="autoFill" checked/);
  assert.match(tierTwo, /data-srw-setting="skipCapped"/);
  assert.match(tierTwo, /data-srw-training-strategy disabled/);

  const tierThree = render({
    autoTrainUnlocked: true,
    autoFillUnlocked: true,
    trainingStrategyUnlocked: true,
    autoTrainEnabled: true,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: []
  }).html;
  assert.match(tierThree, /data-srw-training-strategy>/);
  assert.doesNotMatch(tierThree, /data-srw-training-strategy disabled/);
});

test("non-youth loan listing is not offered when transfer protection is unavailable", () => {
  const rendered = render({
    nonYouthLoans: {
      available: false,
      manager: { hired: true, capacity: 2, activeCount: 0 },
      players: [{
        id: 11,
        name: "First Player",
        contractSeasons: 3,
        eligible: true,
        loanListed: false,
        loan: null
      }],
      offers: [],
      loans: [],
      history: []
    },
    roles: []
  });

  assert.doesNotMatch(rendered.transfersHtml(), /data-srw-loan-action="loan-list"/);
  assert.doesNotMatch(rendered.squadHtml(), /data-srw-loan-action="loan-list"/);
});

test("loaned non-youth players are greyed out and unselectable in Squad", () => {
  const rendered = render({
    nonYouthLoans: {
      available: false,
      manager: { hired: false, capacity: 0, activeCount: 1 },
      players: [
        {
          id: 11,
          name: "First Player",
          contractSeasons: 3,
          eligible: false,
          loanListed: false,
          loan: { id: 7, fixturesRemaining: 8 }
        },
        {
          id: 22,
          name: "Away Player",
          contractSeasons: 2,
          eligible: false,
          loanListed: false,
          loan: { id: 8, fixturesRemaining: 6 }
        }
      ],
      offers: [],
      loans: [],
      history: []
    },
    roles: []
  });
  const squad = rendered.squadHtml();

  assert.match(squad, /class="player-row srw-squad-loaned-player"[^>]*aria-disabled="true" tabindex="-1"/);
  assert.doesNotMatch(squad, /data-action="player-detail"/);
  assert.match(squad, /class="srw-squad-loan-status">On Loan<\/span>/);
  assert.match(squad, /class="srw-squad-loaned-list"/);
  assert.match(squad, /data-srw-loaned-player="22" aria-disabled="true" tabindex="-1"/);
  assert.match(rendered.css, /\.srw-squad-loaned-player\{[^}]*pointer-events:none/);
});

test("Notifications Staff Reports tab displays an empty state without reports", () => {
  const rendered = render({ roles: [] }, null, [
    { id: 1, title: "Loan offer", data: { rlcYouthLoanOffer: 1 } }
  ]);
  const button = {
    getAttribute: () => "staff-reports",
    closest: (selector) => selector === "[data-srw-inbox-tab]" ? button : null
  };
  rendered.listeners.click[0]({
    target: button,
    preventDefault: () => {},
    stopPropagation: () => {}
  });

  assert.match(rendered.inboxPaneHtml(), /No staff reports yet\./);
});
