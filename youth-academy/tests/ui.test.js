"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function renderWithAcademy(data) {
  const listeners = {};
  const regionLabel = { textContent: "" };
  const assignButton = { disabled: true };
  const countryInput = { value: "" };
  const countryList = { innerHTML: "" };
  const scoutSelect = { value: "" };
  const styleSelect = { value: "bruiser" };
  const actionCalls = [];
  const styles = [];
  const document = {
    addEventListener: (type, handler) => {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(handler);
    },
    createElement: () => ({ textContent: "" }),
    head: { appendChild: (element) => styles.push(element) },
    querySelector: (selector) => ({
      "[data-ya-country-region]": regionLabel,
      '[data-ya-action="assign"]': assignButton,
      "[data-ya-country]": countryInput,
      "[data-ya-country-list]": countryList,
      "[data-ya-scout]": scoutSelect,
      "[data-ya-style]": styleSelect
    })[selector] || null
  };
  const context = {
    S: { youthAcademy: data },
    BIG_LISTS: {
      "rlc-biz": { render: () =>
        '<div class="two-blocks fac-screen"><div class="tb-light"><div class="fac-cards">' +
        '<div class="fac-card on" data-action="rlc-biz-pick" data-key="store">Club Store</div>' +
        '</div></div><div class="tb-dark"><div class="tb-scroll"><div class="default-building-detail">' +
        "Club Store details</div></div></div></div>"
      }
    },
    transfersHtml: () => "<main><div>Transfers</div></main>",
    mailBodyHtml: () => "<div>Existing mail</div>",
    document,
    console,
    tl: (text, vars) => String(text).replace(/\{(\w+)\}/g, (_match, key) =>
      vars && vars[key] != null ? String(vars[key]) : "{" + key + "}"),
    fmtMoney: (amount) => "$" + amount,
    playstyleName: (id) => ({
      anticipate: "Anticipate",
      technical: "Technical"
    })[id] || id,
    hubPlus: { call: (_addon, _action, payload) => {
      actionCalls.push(payload);
      return Promise.resolve({ ok: true, snapshot: null, result: { rlc: { ok: true } } });
    } },
    showToast: () => {},
    render: () => {}
  };
  const source = fs.readFileSync(path.join(__dirname, "..", "ui.js"), "utf8");
  vm.runInNewContext(source, context);
  context.listeners = listeners;
  context.regionLabel = regionLabel;
  context.assignButton = assignButton;
  context.countryInput = countryInput;
  context.countryList = countryList;
  context.scoutSelect = scoutSelect;
  context.actionCalls = actionCalls;
  context.styles = styles;
  return context;
}

test("Club Business, Transfers, and scout mail display Youth Academy content", () => {
  const data = {
    tier: 1,
    capacity: 2,
    placesUsed: 0,
    monthlyRent: 15000,
    engineerDiscount: 0,
    rentArrears: 0,
    initialCost: 200000,
    nextUpgradeCost: 500000,
    budget: 2000000,
    rosterSpace: 7,
    regions: [{ id: "eu", name: "Europe" }, { id: "apac", name: "Asia-Pacific" }],
    countries: [
      { name: "France", region: "eu", regionName: "Europe" },
      { name: "Japan", region: "apac", regionName: "Asia-Pacific" }
    ],
    styles: [{ id: "any" }, { id: "bruiser" }],
    staffReworkEnabled: true,
    scouts: [
      { id: 1, name: "Scout A", tier: "best", assigned: true, busy: false },
      { id: 2, name: "Scout B", tier: "mid", assigned: true, busy: false },
      { id: 3, name: "Scout C", tier: "bad", assigned: false, busy: false }
    ],
    assignments: [{
      id: 1,
      scoutId: 1,
      scoutName: "Scout A",
      scoutTier: "best",
      country: "France",
      region: "eu",
      regionName: "Europe",
      playstyle: "any",
      nextReportMonth: "2026-11"
    }, {
      id: 2,
      scoutId: 2,
      scoutName: "Scout B",
      scoutTier: "mid",
      country: "France",
      region: "eu",
      regionName: "Europe",
      playstyle: "bruiser",
      nextReportMonth: "2026-11"
    }],
    players: [],
    academyProspects: [{
      id: 1,
      name: "Academy Prospect",
      age: 16,
      rating: 51,
      potentialMin: 70,
      potentialMax: 80
    }],
    developmentReports: [{
      id: 5,
      month: "2026-10",
      prospects: [{
        prospectId: 1,
        name: "Academy Prospect",
        startingRating: 50,
        currentRating: 51,
        ratingGain: 1
      }]
    }],
    reports: [{
      id: 1,
      month: "2026-10",
      region: "eu",
      assignmentId: 1,
      country: "France",
      scoutName: "Scout A",
      playstyle: "any",
      scoutTier: "best",
      coachBonus: 2,
      prospects: [{
        id: 1,
        name: "Alex Costa",
        rating: 60,
        potential: 90,
        potentialMin: 88,
        potentialMax: 92,
        style: "anticipate",
        styleProfile: {
          botId: "fury",
          botName: "Fury",
          main: "anticipate",
          plus: true,
          extra: ["technical"]
        },
        nation: "France",
        status: "available"
      }]
    }, {
      id: 2,
      month: "2026-10",
      region: "eu",
      assignmentId: 2,
      country: "France",
      scoutName: "Scout B",
      playstyle: "any",
      prospects: [{
        id: 2,
        name: "Second Prospect",
        rating: 55,
        potential: 80,
        style: "bruiser",
        nation: "Japan",
        status: "available"
      }]
    }]
  };
  const context = renderWithAcademy(data);

  data.tier = 0;
  let businessHtml = context.BIG_LISTS["rlc-biz"].render();
  assert.match(businessHtml, /class="fac-card ya-biz-card/);
  assert.match(businessHtml, /data-ya-business-pick/);
  assert.match(businessHtml, /Build a Youth Academy to scout and sign future players\./);
  assert.doesNotMatch(businessHtml, /class="ya-business"/);
  assert.match(context.transfersHtml(), /Facility not built/);
  assert.match(context.transfersHtml(), /disabled aria-disabled="true"/);
  const academyCard = {
    closest: (selector) => selector === "[data-ya-business-pick]" ? academyCard : null
  };
  context.listeners.click[0]({
    target: academyCard,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  businessHtml = context.BIG_LISTS["rlc-biz"].render();
  assert.match(businessHtml, /class="fac-card ya-biz-card on/);
  assert.match(businessHtml, /data-ya-action="buy"/);
  assert.match(businessHtml, /Build for \$200000/);

  const buyAction = {
    disabled: false,
    getAttribute: () => "buy",
    closest: (selector) => selector === "[data-ya-action]" ? buyAction : null
  };
  context.listeners.click[0]({
    target: buyAction,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.equal(context.actionCalls[0].op, "buy");

  data.tier = 1;
  businessHtml = context.BIG_LISTS["rlc-biz"].render();
  assert.match(businessHtml, /data-ya-action="upgrade"/);
  assert.match(businessHtml, /Upgrade for \$500000/);
  assert.match(businessHtml, /Monthly rent/);
  const storeCard = {
    closest: (selector) => selector === '[data-action="rlc-biz-pick"]' ? storeCard : null
  };
  context.listeners.click[0]({
    target: storeCard,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  businessHtml = context.BIG_LISTS["rlc-biz"].render();
  assert.match(businessHtml, /default-building-detail/);
  assert.doesNotMatch(businessHtml, /class="fac-card ya-biz-card on/);

  var transferHtml = context.transfersHtml();
  assert.match(transferHtml, /ya-transfer-page/);
  assert.doesNotMatch(transferHtml, /<datalist/);
  assert.match(context.styles[0].textContent, /ya-country-list\{max-height:180px;overflow-y:auto/);
  const openButton = {
    disabled: false,
    closest: (selector) => selector === "[data-ya-open]" ? openButton : null
  };
  context.listeners.click[0]({
    target: openButton,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  transferHtml = context.transfersHtml();
  assert.match(transferHtml, /Search countries/);
  assert.match(transferHtml, /data-ya-scout/);
  assert.match(transferHtml, /Scout C · Scout tier: I/);
  assert.match(transferHtml, /data-ya-country-option="France"/);
  assert.match(transferHtml, /data-assignment="1"/);
  assert.match(transferHtml, /data-assignment="2"/);
  assert.match(transferHtml, /Academy roster \(0\/2\)/);
  assert.match(transferHtml, /Multiple scouts can search the same country or region/);
  assert.match(transferHtml, /Filter reports by scout/);
  assert.match(transferHtml, /Second Prospect/);
  assert.match(transferHtml, /Potential 88-92/);
  assert.match(transferHtml, /Scout tier: III/);
  assert.match(transferHtml, /Youth Coach potential boost: \+2/);
  assert.match(transferHtml, /Anticipate\+ · Technical · Fury/);
  assert.match(context.mailBodyHtml({ data: { rlcYouthReport: 1 } }), /Anticipate\+ · Technical · Fury/);
  const developmentMail = context.mailBodyHtml({ data: { rlcYouthDevelopmentReport: 5 } });
  assert.match(developmentMail, /Monthly Academy roster development for 2026-10/);
  assert.match(developmentMail, /Academy Prospect/);
  assert.match(developmentMail, /Rating gained this month/);
  assert.match(transferHtml, /<summary>Rating history<\/summary>/);
  assert.match(transferHtml, /2026-10/);
  assert.match(transferHtml, /\+1\.0/);
  assert.match(transferHtml, /Youth Development Coach gives Academy prospects a weekly chance to improve/);

  context.countryInput.value = "France";
  context.countryInput.closest = (selector) => selector === "[data-ya-country]" ? context.countryInput : null;
  context.listeners.input[0]({ target: context.countryInput });
  assert.equal(context.regionLabel.textContent, "Scout region: Europe");
  assert.equal(context.assignButton.disabled, true);
  assert.match(context.countryList.innerHTML, /data-ya-country-option="France"/);
  assert.doesNotMatch(context.countryList.innerHTML, /Japan/);
  context.scoutSelect.value = "3";
  context.scoutSelect.closest = (selector) => selector === "[data-ya-scout]" ? context.scoutSelect : null;
  context.listeners.change[0]({ target: context.scoutSelect });
  assert.equal(context.assignButton.disabled, false);
  context.countryInput.value = "Jap";
  context.listeners.input[0]({ target: context.countryInput });
  assert.equal(context.assignButton.disabled, true);
  assert.match(context.countryList.innerHTML, /data-ya-country-option="Japan"/);
  assert.doesNotMatch(context.countryList.innerHTML, /France/);
  const japanChoice = {
    getAttribute: () => "Japan",
    closest: (selector) => selector === "[data-ya-country-option]" ? japanChoice : null
  };
  context.listeners.click[0]({
    target: japanChoice,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.equal(context.countryInput.value, "Japan");
  assert.equal(context.regionLabel.textContent, "Scout region: Asia-Pacific");
  assert.equal(context.assignButton.disabled, false);

  const assignAction = {
    disabled: false,
    getAttribute: () => "assign",
    closest: (selector) => selector === "[data-ya-action]" ? assignAction : null
  };
  context.listeners.click[0]({
    target: assignAction,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.equal(context.actionCalls[1].op, "assign");
  assert.equal(context.actionCalls[1].country, "Japan");
  assert.equal(context.actionCalls[1].playstyle, "bruiser");
  assert.equal(context.actionCalls[1].scoutId, 3);

  const scoutFilter = {
    value: "1",
    closest: (selector) => selector === "[data-ya-report-filter]" ? scoutFilter : null
  };
  context.listeners.change[0]({ target: scoutFilter });
  transferHtml = context.transfersHtml();
  assert.match(transferHtml, /Alex Costa/);
  assert.doesNotMatch(transferHtml, /Second Prospect/);

  const allScoutsFilter = {
    value: "all",
    closest: (selector) => selector === "[data-ya-report-filter]" ? allScoutsFilter : null
  };
  context.listeners.change[0]({ target: allScoutsFilter });
  data.placesUsed = 1;
  assert.match(context.transfersHtml(), /Academy roster \(1\/2\)/);
  data.reports[0].prospects[0].status = "passed";
  transferHtml = context.transfersHtml();
  assert.doesNotMatch(transferHtml, /Alex Costa/);
  assert.match(transferHtml, /Second Prospect/);
  data.reports[1].prospects[0].status = "passed";
  assert.match(context.transfersHtml(), /No prospects to review\./);
});
