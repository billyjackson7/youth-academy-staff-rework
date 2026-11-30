"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "ui.js"), "utf8");

function render(model, facilities) {
  let html = "";
  const styles = [];
  const sandbox = {
    console,
    tl: (text, vars) => String(text).replace(/\{(\w+)\}/g, (match, key) => (
      vars && vars[key] != null ? vars[key] : match
    )),
    fmtMoney: (value) => "$" + Math.round(Number(value) || 0).toLocaleString(),
    fmtDateShort: (value) => String(value),
    showToast: () => {},
    render: () => {},
    tab: "staff-rework",
    tabInnerHtml: () => "",
    topbarHtml: () => "",
    mailBodyHtml: () => "default mail",
    hubPlus: { call: () => Promise.resolve({ ok: true }) },
    S: { staffRework: model, facilities },
    facilitiesWindowHtml: () => '<div class="fac-card-foot"></div>',
    document: {
      createElement: () => ({ textContent: "" }),
      head: { appendChild: (style) => styles.push(style.textContent) },
      addEventListener() {},
      querySelector: () => null
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  html = sandbox.tabInnerHtml();
  return {
    html,
    css: styles.join(""),
    mailBodyHtml: sandbox.mailBodyHtml,
    facilitiesWindowHtml: sandbox.facilitiesWindowHtml
  };
}

function role(key, name, max, hired, tiers) {
  return { key, name, max, hired, summary: name + " summary.", tiers };
}

const TIERS = [
  { key: "bad", label: "Tier I", fee: 8000, wage: 150, desc: "Tier I effect." },
  { key: "mid", label: "Tier II", fee: 45000, wage: 300, desc: "Tier II effect." },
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
    autoFill: true,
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
