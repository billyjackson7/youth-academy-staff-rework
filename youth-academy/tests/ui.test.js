"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function levelBenefits() {
  const costs = [200000, 500000, 1000000, 1200000, 1400000, 1600000, 1800000, 2000000, 3000000, 5000000];
  return costs.map((cost, index) => ({
    level: index + 1,
    capacity: index + 2,
    weeklyChancePercent: 15.5 + index * 0.5,
    ratingGain: (index + 1) / 100,
    retryChance: index === 8 ? 0.2 : index === 9 ? 1 : 0,
    cost
  }));
}

function renderWithAcademy(data) {
  const listeners = {};
  const regionLabel = { textContent: "" };
  const costLabel = { textContent: "" };
  const assignButton = { disabled: true };
  const countryInput = { value: "" };
  const countryList = { innerHTML: "" };
  const scoutSelect = { value: "" };
  const durationSelect = { value: "2" };
  const styleSelect = { value: "bruiser" };
  const transferPage = { scrollTop: 0, scrollLeft: 0 };
  const squadPage = { scrollTop: 0, scrollLeft: 0 };
  const reportsScroller = { scrollTop: 0, scrollLeft: 0 };
  const actionCalls = [];
  const styles = [];
  const context = {
    squadMarkup: '<div class="fifa-tiles"><div class="tile tall">Training</div></div>' +
      '<div class="player-row" data-action="player-detail" data-pid="22">' +
      "<span>Loan Prospect</span></div>" +
      '<div class="player-row" data-action="player-detail" data-pid="23">' +
      "<span>Regular Player</span></div>"
  };
  const document = {
    addEventListener: (type, handler) => {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(handler);
    },
    createElement: () => ({ textContent: "" }),
    head: { appendChild: (element) => styles.push(element) },
    querySelector: (selector) => ({
      "[data-ya-country-region]": regionLabel,
      "[data-ya-scout-cost]": costLabel,
      '[data-ya-action="assign"]': assignButton,
      "[data-ya-country]": countryInput,
      "[data-ya-country-list]": countryList,
      "[data-ya-scout]": scoutSelect,
      "[data-ya-duration]": durationSelect,
      "[data-ya-style]": styleSelect,
      ".ya-transfer-page": transferPage,
      ".ya-squad-page": squadPage,
      ".ya-reports": reportsScroller
    })[selector] || null
  };
  Object.assign(context, {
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
    squadHtml: () => context.squadMarkup,
    tileHtml: (tile) => '<div class="tile ' + tile.cls + '"' +
      (tile.action ? ' data-action="' + tile.action + '"' : "") +
      (tile.data || "") + "><span>" + tile.icon + "</span><b>" + tile.title +
      "</b><small>" + tile.desc + "</small></div>",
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
  });
  const source = fs.readFileSync(path.join(__dirname, "..", "ui.js"), "utf8");
  vm.runInNewContext(source, context);
  context.listeners = listeners;
  context.regionLabel = regionLabel;
  context.costLabel = costLabel;
  context.assignButton = assignButton;
  context.countryInput = countryInput;
  context.countryList = countryList;
  context.scoutSelect = scoutSelect;
  context.durationSelect = durationSelect;
  context.transferPage = transferPage;
  context.squadPage = squadPage;
  context.reportsScroller = reportsScroller;
  context.actionCalls = actionCalls;
  context.styles = styles;
  return context;
}

test("Club Business, Squad Academy, and scout mail display Youth Academy content", async () => {
  const data = {
    tier: 1,
    capacity: 2,
    placesUsed: 0,
    monthlyRent: 15000,
    engineerDiscount: 0,
    rentArrears: 0,
    initialCost: 200000,
    nextUpgradeCost: 500000,
    levelBenefits: levelBenefits(),
    budget: 2000000,
    rosterSpace: 7,
    weeklyWageRoom: 1000,
    academyStarterWage: 200,
    academySubWage: 100,
    regions: [{ id: "eu", name: "Europe" }, { id: "apac", name: "Asia-Pacific" }],
    countries: [
      { name: "France", region: "eu", regionName: "Europe" },
      { name: "Japan", region: "apac", regionName: "Asia-Pacific" }
    ],
    styles: [{ id: "any" }, { id: "bruiser" }],
    staffReworkEnabled: true,
    clubRegion: "eu",
    clubRegionName: "Europe",
    scoutSearchCosts: [
      { durationMonths: 2, sameRegionCost: 20000, differentRegionCost: 40000 },
      { durationMonths: 4, sameRegionCost: 35000, differentRegionCost: 70000 },
      { durationMonths: 6, sameRegionCost: 50000, differentRegionCost: 100000 }
    ],
    scouts: [
      { id: 1, name: "Scout A", tier: "best", assigned: true, busy: false },
      { id: 2, name: "Scout B", tier: "mid", assigned: true, busy: false },
      {
        id: 3, name: "Scout C", tier: "bad", assigned: false, busy: false,
        specialism: "apac", eyeForTalent: 10,
        odds: {
          eyeForTalent: 10,
          base: { standard: 70, promising: 25, prodigy: 5 },
          same: { standard: 70, promising: 25, prodigy: 5 },
          diff: { standard: 65, promising: 25, prodigy: 10 },
          sameSpec: { standard: 67, promising: 28, prodigy: 5 },
          diffSpec: { standard: 62, promising: 28, prodigy: 10 }
        }
      }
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
      durationMonths: 6,
      completionDate: "2027-02-15",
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
      durationMonths: 4,
      nextReportMonth: "2026-11"
    }],
    players: [],
    academyProspects: [{
      id: 1,
      name: "Academy Prospect",
      age: 16,
      rating: 51,
      region: "eu",
      regionName: "Europe",
      nation: "France",
      scoutName: "Scout A",
      potentialMin: 70,
      potentialMax: 80,
      style: "bruiser",
      styleProfile: {
        main: "bruiser",
        plus: false,
        extra: [],
        botName: "Ripple 1.0"
      }
    }],
    developmentReports: [{
      id: 5,
      month: "2026-10",
      prospects: [{
        prospectId: 1,
        name: "Academy Prospect",
        age: 17,
        startingRating: 50.2,
        currentRating: 51,
        ratingGain: 0.8,
        successfulRolls: 4,
        successfulRollsComplete: true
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
      durationMonths: 6,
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
  const academyCss = context.styles.map((style) => style.textContent).join("");
  assert.match(academyCss, /\.ya-transfer small[^}]*font-size:max\(var\(--f-tiny\),13px\)/);
  assert.match(academyCss, /\.ya-mail th,.ya-mail td[^}]*font-size:max\(var\(--f-tiny\),13px\)/);
  assert.match(academyCss, /\.ya-biz-card \.fac-card-desc,\.ya-biz-card \.fac-card-foot,\.ya-biz-card \.fac-card-price\{font-size:max\(var\(--f-small\),13px\)\}/);

  data.tier = 0;
  let businessHtml = context.BIG_LISTS["rlc-biz"].render();
  assert.match(businessHtml, /class="fac-card ya-biz-card/);
  assert.match(businessHtml, /data-ya-business-pick/);
  assert.match(businessHtml, /Build a Youth Academy to scout and sign future players\./);
  assert.doesNotMatch(businessHtml, /class="ya-business"/);
  assert.match(context.squadHtml(), /Build the facility in Club Business to unlock scouting/);
  assert.match(context.squadHtml(), /aria-disabled="true"/);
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
  assert.match(businessHtml, /Academy level benefits/);
  assert.match(businessHtml, /\$5000000/);
  assert.match(businessHtml, /20\.0%/);
  assert.match(businessHtml, /100%/);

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
  assert.doesNotMatch(transferHtml, /Search countries/);
  assert.doesNotMatch(transferHtml, /data-ya-report-filter/);
  var squadHtml = context.squadHtml();
  assert.ok(squadHtml.indexOf("Training") < squadHtml.indexOf("Youth Academy"));
  assert.match(squadHtml, /data-ya-squad-open/);
  assert.doesNotMatch(squadHtml, /Search countries/);
  assert.match(context.styles[0].textContent, /ya-country-list\{max-height:180px;overflow-y:auto/);
  const openButton = {
    disabled: false,
    closest: (selector) => selector === "[data-ya-squad-open]" ? openButton : null
  };
  context.render = () => {
    context.transferPage.scrollTop = 0;
    context.squadPage.scrollTop = 0;
    context.reportsScroller.scrollTop = 0;
  };
  context.listeners.click[0]({
    target: openButton,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.equal(context.squadPage.scrollTop, 0);
  squadHtml = context.squadHtml();
  assert.match(squadHtml, /Back to Squad/);
  assert.match(squadHtml, /Academy level benefits/);
  assert.match(squadHtml, /Retry chance after failure/);
  assert.match(squadHtml, /Academy prospects develop weekly without a Coach/);
  assert.match(squadHtml, /<td>20%<\/td>/);
  assert.match(squadHtml, /<td>100%<\/td>/);
  assert.match(squadHtml, /Monthly academy rent: \$15000/);
  assert.match(squadHtml, /Search countries/);
  assert.match(squadHtml, /data-ya-scout/);
  assert.match(squadHtml, /Scout C · Scout tier: I - Specialty: APAC/);
  assert.match(squadHtml, /data-ya-country-option="France"/);
  assert.match(squadHtml, /data-assignment="1"/);
  assert.match(squadHtml, /data-assignment="2"/);
  assert.match(squadHtml, /Academy roster \(0\/2\)/);
  assert.match(squadHtml, /Region: Europe · Country: France/);
  assert.match(squadHtml, /Found by: Scout A/);
  assert.match(squadHtml, /Playstyle: Bruiser · Ripple 1\.0/);
  assert.match(squadHtml, /Sign as starter \(2 years, \$200\/week\)/);
  assert.match(squadHtml, /Sign as sub \(2 years, \$100\/week\)/);
  assert.doesNotMatch(squadHtml, /data-ya-role="starter"[^>]*disabled/);
  assert.doesNotMatch(squadHtml, /data-ya-role="sub"[^>]*disabled/);
  const backButton = {
    closest: (selector) => selector === "[data-ya-squad-back]" ? backButton : null
  };
  context.listeners.click[0]({
    target: backButton,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.doesNotMatch(context.squadHtml(), /Search countries/);
  context.listeners.click[0]({
    target: openButton,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  data.weeklyWageRoom = 99;
  squadHtml = context.squadHtml();
  assert.match(squadHtml, /data-ya-role="starter"[^>]*disabled/);
  assert.match(squadHtml, /data-ya-role="sub"[^>]*disabled/);
  assert.match(squadHtml, /Not enough weekly wage budget room for either contract option/);
  data.weeklyWageRoom = 100;
  squadHtml = context.squadHtml();
  assert.match(squadHtml, /data-ya-role="starter"[^>]*disabled/);
  assert.doesNotMatch(squadHtml, /data-ya-role="sub"[^>]*disabled/);
  data.weeklyWageRoom = 200;
  squadHtml = context.squadHtml();
  assert.doesNotMatch(squadHtml, /data-ya-role="starter"[^>]*disabled/);
  assert.doesNotMatch(squadHtml, /data-ya-role="sub"[^>]*disabled/);
  data.weeklyWageRoom = 1000;
  squadHtml = context.squadHtml();
  assert.match(squadHtml, /Duration determines prospect quantity/);
  assert.match(squadHtml, /2 months \(0-1 prospects\)/);
  assert.match(squadHtml, /4 months \(1-2 prospects\)/);
  assert.match(squadHtml, /6 months \(1-3 prospects\)/);
  assert.match(squadHtml, /Select a scout to see the quality odds for this search\./);
  assert.match(squadHtml, /not refunded if canceled/);
  assert.match(squadHtml, /Assigned for 6 months; report due 2027-02-15/);
  assert.match(squadHtml, /Specialty APAC: this search is outside the Scout's specialty region, so no Academy quality bonus applies\./);
  assert.match(squadHtml, /Cancel search/);
  assert.match(squadHtml, /Filter reports by scout/);
  assert.match(squadHtml, /Second Prospect/);
  assert.match(squadHtml, /Potential 88-92/);
  assert.match(squadHtml, /Scout tier: III/);
  assert.match(squadHtml, /Youth Coach potential boost: \+2/);
  assert.match(squadHtml, /Anticipate\+ · Technical · Fury/);
  const contractButton = {
    disabled: false,
    getAttribute: (name) => ({
      "data-ya-action": "contract",
      "data-academy-prospect": "1",
      "data-ya-role": "starter"
    })[name] || null,
    closest: (selector) => selector === "[data-ya-action]" ? contractButton : null
  };
  context.squadPage.scrollTop = 620;
  context.listeners.click[0]({
    target: contractButton,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  await new Promise((resolve) => setImmediate(resolve));
  const contractCall = context.actionCalls[context.actionCalls.length - 1];
  assert.equal(contractCall.op, "contract");
  assert.equal(contractCall.academyProspectId, 1);
  assert.equal(contractCall.role, "starter");
  assert.equal(context.squadPage.scrollTop, 620);
  const scoutingMail = context.mailBodyHtml({ data: { rlcYouthReport: 1 } });
  assert.match(scoutingMail, /Anticipate\+ · Technical · Fury/);
  assert.match(scoutingMail, /6-month search/);
  assert.match(scoutingMail, /Squad &gt; Youth Academy/);
  const developmentMail = context.mailBodyHtml({ data: { rlcYouthDevelopmentReport: 5 } });
  assert.match(developmentMail, /Monthly Academy roster development for 2026-10/);
  assert.match(developmentMail, /Academy Prospect/);
  assert.match(developmentMail, /<td>17<\/td>/);
  assert.match(developmentMail, /Rating gained this month/);
  assert.match(developmentMail, /50\.20/);
  assert.match(developmentMail, /51\.00/);
  assert.match(developmentMail, /\+0\.80/);
  assert.match(developmentMail, /Successful rolls/);
  assert.match(developmentMail, />4</);
  assert.match(squadHtml, /<summary>Rating history<\/summary>/);
  assert.match(squadHtml, /2026-10/);
  assert.match(squadHtml, /<td>17<\/td>/);
  assert.match(squadHtml, /\+0\.80/);
  assert.match(squadHtml, /Successful rolls/);
  assert.match(squadHtml, /Academy prospects develop weekly without a Coach/);

  context.countryInput.value = "France";
  context.countryInput.closest = (selector) => selector === "[data-ya-country]" ? context.countryInput : null;
  context.listeners.input[0]({ target: context.countryInput });
  assert.equal(context.regionLabel.textContent, "Scout region: Europe");
  assert.equal(context.costLabel.textContent, "Search cost for 2 months: $20000 · Same-region search");
  assert.equal(context.assignButton.disabled, true);
  assert.match(context.countryList.innerHTML, /data-ya-country-option="France"/);
  assert.doesNotMatch(context.countryList.innerHTML, /Japan/);
  context.scoutSelect.value = "3";
  context.scoutSelect.closest = (selector) => selector === "[data-ya-scout]" ? context.scoutSelect : null;
  context.listeners.change[0]({ target: context.scoutSelect });
  assert.equal(context.assignButton.disabled, false);
  // Scout C's APAC specialty is described, and France (Europe) is outside it.
  assert.match(context.squadHtml(), /Specialty APAC: Academy searches in APAC move 3 points from Standard to Promising \(Tier I\)\./);
  assert.match(context.squadHtml(), /This search is outside that region, so the bonus does not apply\./);
  // The live odds preview shows the exact same-region split with no bonus.
  assert.match(context.squadHtml(), /Odds for this search: 70\/25\/5%/);
  assert.match(context.squadHtml(), /Tier I base 70\/25\/5%/);
  assert.equal(context.costLabel.textContent, "Search cost for 2 months: $20000 · Same-region search");
  squadHtml = context.squadHtml();
  assert.match(squadHtml, /Search cost for 2 months:/);
  assert.match(squadHtml, /Same-region search/);
  assert.match(squadHtml, /\$20000/);
  assert.ok(squadHtml.indexOf("Search cost for 2 months:") < squadHtml.indexOf('data-ya-action="assign"'));
  context.countryInput.value = "Jap";
  context.listeners.input[0]({ target: context.countryInput });
  assert.equal(context.assignButton.disabled, true);
  assert.equal(context.costLabel.textContent, "Choose a country and duration to see the exact search cost.");
  assert.match(context.countryList.innerHTML, /data-ya-country-option="Japan"/);
  assert.doesNotMatch(context.countryList.innerHTML, /France/);
  // With only a partial country typed, the preview shows the scout's regional overview.
  assert.match(context.squadHtml(), /70\/25\/5% in your club region · 65\/25\/10% in other regions/);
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
  assert.equal(context.costLabel.textContent, "Search cost for 2 months: $40000 · Different-region search");
  assert.equal(context.assignButton.disabled, false);
  // Japan is APAC: different-region search applies and Scout C's specialty matches.
  assert.match(context.squadHtml(), /Odds for this search: 62\/28\/10%/);
  assert.match(context.squadHtml(), /different-region search \+5% Prodigy/);
  assert.match(context.squadHtml(), /This search is in that region, so the bonus applies\./);

  context.durationSelect.value = "4";
  context.durationSelect.closest = (selector) =>
    selector === "[data-ya-duration]" ? context.durationSelect : null;
  context.listeners.change[0]({ target: context.durationSelect });
  assert.equal(context.costLabel.textContent, "Search cost for 4 months: $70000 · Different-region search");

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
  assert.equal(context.actionCalls[2].op, "assign");
  assert.equal(context.actionCalls[2].country, "Japan");
  assert.equal(context.actionCalls[2].playstyle, "bruiser");
  assert.equal(context.actionCalls[2].durationMonths, 4);
  assert.equal(context.actionCalls[2].scoutId, 3);

  const scoutFilter = {
    value: "1",
    closest: (selector) => selector === "[data-ya-report-filter]" ? scoutFilter : null
  };
  context.listeners.change[0]({ target: scoutFilter });
  squadHtml = context.squadHtml();
  assert.match(squadHtml, /Alex Costa/);
  assert.doesNotMatch(squadHtml, /Second Prospect/);

  const allScoutsFilter = {
    value: "all",
    closest: (selector) => selector === "[data-ya-report-filter]" ? allScoutsFilter : null
  };
  context.listeners.change[0]({ target: allScoutsFilter });
  data.placesUsed = 1;
  assert.match(context.squadHtml(), /Academy roster \(1\/2\)/);
  data.reports[0].prospects[0].status = "passed";
  squadHtml = context.squadHtml();
  assert.doesNotMatch(squadHtml, /Alex Costa/);
  assert.match(squadHtml, /Second Prospect/);
  data.reports[1].prospects[0].status = "passed";
  assert.match(context.squadHtml(), /No prospects to review\./);

  data.loanManager = { hired: true, capacity: 2, activeCount: 0 };
  data.players = [{
    id: 22,
    name: "Loan Prospect",
    age: 17,
    rating: 60,
    potential: 85,
    style: "bruiser",
    styleProfile: {
      main: "bruiser",
      plus: false,
      extra: [],
      botName: "Ripple 1.0"
    },
    loanListed: true,
    loan: null
  }];
  data.loanOffers = [{
    id: 7,
    playerName: "Loan Prospect",
    clubName: "Host Club",
    region: "na",
    fixtures: 5,
    wageSplit: { parentPercent: 30, hostPercent: 70 }
  }];
  transferHtml = context.transfersHtml();
  assert.match(transferHtml, /Youth loans/);
  assert.match(transferHtml, /Shared Loan Manager capacity: 0\/2 youth and non-youth loans/);
  assert.match(transferHtml, /Listed for loan/);
  assert.match(transferHtml, /Loan length: 5 fixtures/);
  assert.match(transferHtml, /Wage split \(you\/host\): 30% \/ 70%\./);
  assert.match(transferHtml, /capped to the host club&#39;s best-case fixtures remaining this season/);
  assert.match(transferHtml, /recalled seven days before the next season/);
  assert.match(transferHtml, /Youth-loan development odds after a host-club win\/loss.*Tier I 30%\/15%, Tier II 40%\/20%, Tier III 50%\/25%/);
  assert.match(transferHtml, /appearances do not affect development/);
  assert.match(transferHtml, /data-ya-action="loan-accept"/);
  assert.match(transferHtml, /data-ya-action="loan-unlist"/);

  data.players[0].loan = {
    id: 9,
    hostClubName: "Host Club",
    hostRegion: "North America",
    fixturesRemaining: 7,
    wageSplit: { parentPercent: 40, hostPercent: 60 }
  };
  data.loanOffers = [];
  transferHtml = context.transfersHtml();
  assert.match(transferHtml, /Region: North America · Playstyle: Bruiser · Ripple 1\.0/);
  assert.match(transferHtml, /On loan at Host Club: 7 fixtures remaining/);
  assert.match(transferHtml, /Wage split \(you\/host\): 40% \/ 60%\./);
});

test("Squad rows let signed Youth Academy players be added to or removed from the loan list", () => {
  const data = {
    loanManager: { hired: true, capacity: 2, activeCount: 0 },
    players: [{
      id: 22,
      name: "Loan Prospect",
      loanListed: false,
      loan: null
    }]
  };
  const context = renderWithAcademy(data);
  let html = context.squadHtml();
  assert.match(html, /class="ya-squad-page"/);
  assert.match(html, /data-ya-action="loan-list" data-player="22">Add to Loan List/);
  assert.equal((html.match(/data-ya-action="loan-list"/g) || []).length, 1);
  assert.doesNotMatch(html, /data-player="23"/);

  const addButton = {
    disabled: false,
    getAttribute: (name) => ({
      "data-ya-action": "loan-list",
      "data-player": "22"
    })[name],
    closest: (selector) => selector === "[data-ya-action]" ? addButton : null
  };
  context.listeners.click[0]({
    target: addButton,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.equal(context.actionCalls[0].op, "loan-list");
  assert.equal(context.actionCalls[0].playerId, 22);

  data.players[0].loanListed = true;
  html = context.squadHtml();
  assert.match(html, /data-ya-action="loan-unlist" data-player="22">Remove from loan list/);
});

test("loaned Youth Academy players stay visible but disabled with fixtures remaining", () => {
  const data = {
    loanManager: { hired: false, capacity: 0, activeCount: 1 },
    players: [{
      id: 22,
      name: "Loan Prospect",
      loan: { fixturesRemaining: 7 }
    }]
  };
  const context = renderWithAcademy(data);

  context.squadMarkup = '<div class="fifa-tiles"><div class="tile tall">Training</div></div>' +
    '<div class="player-row" data-action="player-detail" data-pid="22">' +
    "<span>Loan Prospect</span></div>";
  let html = context.squadHtml();
  assert.match(html, /class="player-row ya-squad-loaned-player"/);
  assert.match(html, /aria-disabled="true" tabindex="-1"/);
  assert.doesNotMatch(html, /data-action="player-detail" data-pid="22"/);
  assert.match(html, /On Loan · 7 fixtures remaining/);
  assert.doesNotMatch(html, /data-ya-action="loan-list"/);
  assert.doesNotMatch(html, /ya-squad-loaned-list/);

  context.squadMarkup = '<div class="fifa-tiles"><div class="tile tall">Training</div></div><main>Squad roster</main>';
  html = context.squadHtml();
  assert.match(html, /class="ya-squad-loaned-list"/);
  assert.match(html, /data-ya-loaned-player="22" aria-disabled="true" tabindex="-1"/);
  assert.match(html, /Loan Prospect/);
  assert.match(html, /On Loan · 7 fixtures remaining/);
  assert.match(context.styles.map((style) => style.textContent).join(""), /pointer-events:none/);
  assert.match(context.styles.map((style) => style.textContent).join(""),
    /ya-squad-page\{height:100%;min-height:0;overflow-y:auto/);
});

test("Phase A UI warns and prompts when assigning a Scout whose contract ends before report due date", () => {
  const inserted = [];
  const context = renderWithAcademy({
    currentDate: "2026-09-01",
    tier: 1,
    capacity: 2,
    placesUsed: 0,
    monthlyRent: 3000,
    staffReworkEnabled: true,
    scouts: [{ id: 1, name: "Short Scout", tier: "bad", contractEnd: "2026-10-15", assigned: false, busy: false }],
    regions: [{ id: "eu", name: "Europe" }],
    countries: [{ name: "France", region: "eu", regionName: "Europe" }],
    styles: [{ id: "any", name: "Any playstyle" }],
    scoutSearchCosts: [{ durationMonths: 2, sameRegionCost: 20000, differentRegionCost: 40000 }],
    assignments: [],
    reports: [],
    academyProspects: [],
    developmentReports: [],
    players: [],
    loanOffers: [],
    loans: []
  });
  context.document.body = { insertAdjacentHTML: (_pos, html) => inserted.push(html) };
  // Open academy panel via click
  const openBtn = {
    disabled: false,
    closest: (sel) => sel === "[data-ya-squad-open]" ? openBtn : null
  };
  context.listeners.click[0]({ target: openBtn, preventDefault: () => {}, stopPropagation: () => {} });
  // Select scout via change event
  const scoutEl = { value: "1", closest: (sel) => sel === "[data-ya-scout]" ? scoutEl : null };
  context.listeners.change[0]({ target: scoutEl });
  const html = context.squadHtml();
  assert.match(html, /Warning: Short Scout&#39;s contract ends on 2026-10-15, before this report is due \(2026-11-01\)/);

  // Trigger assign click -> opens modal instead of immediate call
  context.countryInput.value = "France";
  context.scoutSelect.value = "1";
  context.durationSelect.value = "2";
  const assignBtn = {
    disabled: false,
    getAttribute: (n) => n === "data-ya-action" ? "assign" : null,
    closest: (sel) => sel === "[data-ya-action]" ? assignBtn : null
  };
  context.listeners.click[0]({ target: assignBtn, preventDefault: () => {}, stopPropagation: () => {} });
  assert.equal(context.actionCalls.length, 0);
  assert.equal(inserted.length, 1);
  assert.match(inserted[0], /Scout contract ends before report/);

  // Confirm modal -> sends assign action
  const confirmBtn = {
    disabled: false,
    closest: (sel) => sel === "[data-ya-modal-confirm]" ? confirmBtn : null
  };
  context.listeners.click[0]({ target: confirmBtn, preventDefault: () => {}, stopPropagation: () => {} });
  assert.equal(context.actionCalls.length, 1);
  assert.equal(context.actionCalls[0].op, "assign");
  assert.equal(context.actionCalls[0].scoutId, 1);
});
