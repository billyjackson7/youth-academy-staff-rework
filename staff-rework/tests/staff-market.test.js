"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const market = require("../staff-market");

function environment(facilityTier, currentDate) {
  const hubPlusData = {};
  const hub = { data: () => hubPlusData };
  const state = {
    currentDate: currentDate || "2026-09-01",
    facility: facilityTier > 0 ? { tier: facilityTier } : null,
    staff: [],
    hubPlusData: { "staff-rework": hubPlusData }
  };
  return { hub, state };
}

test("PRNG is deterministic for the same seed and differs across seeds", () => {
  const a = market.makePrng("seed-1");
  const b = market.makePrng("seed-1");
  const c = market.makePrng("seed-2");
  const valuesA = [a(), a(), a()];
  const valuesB = [b(), b(), b()];
  const valuesC = [c(), c(), c()];
  assert.deepEqual(valuesA, valuesB);
  assert.notDeepEqual(valuesA, valuesC);
  for (const value of valuesA) {
    assert.ok(value >= 0 && value < 1, "PRNG output in [0,1)");
  }
});

test("A new save at HQ 0 generates exactly 52 listings with the spec composition", () => {
  const env = environment(0);
  const listings = market.generateUnlockedListings(env.hub, env.state);
  assert.equal(listings.length, 52);

  const summary = market.getMarketSummary(env.state);
  // 8 gated roles Tier I (Scout 4, others 3 each = 25) + Engineer/FD/DA all tiers (27)
  assert.equal(summary.byRole.scout, 4);
  assert.equal(summary.byRole.mental_coach, 3);
  assert.equal(summary.byRole.media_trainer, 3);
  assert.equal(summary.byRole.assistant_coach, 3);
  assert.equal(summary.byRole.physio, 3);
  assert.equal(summary.byRole.youth_coach, 3);
  assert.equal(summary.byRole.playstyle_coach, 3);
  assert.equal(summary.byRole.loan_manager, 3);
  assert.equal(summary.byRole.engineer, 9);
  assert.equal(summary.byRole.financial_director, 9);
  assert.equal(summary.byRole.data_analyst, 9);
  assert.equal(summary.byTier.bad, 34);
  assert.equal(summary.byTier.mid, 9);
  assert.equal(summary.byTier.best, 9);

  // No gated Tier II/III listings exist at HQ 0
  for (const role of market.GATED_ROLES) {
    assert.equal(market.getCandidateListings(env.state, role, "mid", "2026-09").length, 0,
      role + " has no Tier II listings at HQ 0");
    assert.equal(market.getCandidateListings(env.state, role, "best", "2026-09").length, 0,
      role + " has no Tier III listings at HQ 0");
  }
});

test("Market generation is deterministic across repeated loads of the same save", () => {
  const env = environment(0);
  const first = market.generateUnlockedListings(env.hub, env.state);
  const snapshot = JSON.stringify(first);
  // Reload the same save data and regenerate
  market.generateUnlockedListings(env.hub, env.state);
  const second = env.hub.data(env.state).market.listings;
  assert.equal(JSON.stringify(second), snapshot);
});

test("Listing attributes fall inside their tier band and are unique names", () => {
  const env = environment(0);
  const listings = market.generateUnlockedListings(env.hub, env.state);
  const bands = { bad: [3, 8], mid: [9, 14], best: [15, 20] };
  const names = new Set();
  for (const listing of listings) {
    assert.ok(!names.has(listing.name), "duplicate name: " + listing.name);
    names.add(listing.name);
    const [min, max] = bands[listing.tier];
    for (const value of Object.values(listing.attributes)) {
      assert.ok(Number.isInteger(value) && value >= min && value <= max,
        listing.role + " " + listing.tier + " attribute out of band: " + value);
    }
  }
});

test("HQ does not shift attribute bands: rolls stay inside the tier band at any HQ", () => {
  // Fresh save at HQ 3: bands are never shifted by the HQ.
  const env = environment(3);
  market.generateUnlockedListings(env.hub, env.state);
  const engineerBest = market.getCandidateListings(env.state, "engineer", "best", "2026-09");
  assert.equal(engineerBest.length, 3);
  for (const listing of engineerBest) {
    assert.equal(listing.bonus, 0);
    assert.equal(listing.hq, 3);
    // Band 15-20 stays 15-20 regardless of HQ.
    assert.ok(listing.attributes.cost_control >= 15 && listing.attributes.cost_control <= 20);
  }
  // Scout Tier II rolls inside 9-14 at HQ 3.
  const scoutMid = market.getCandidateListings(env.state, "scout", "mid", "2026-09");
  assert.equal(scoutMid.length, 4);
  for (const listing of scoutMid) {
    assert.equal(listing.bonus, 0);
    assert.ok(listing.attributes.efficiency >= 9 && listing.attributes.efficiency <= 14);
  }
  // Existing listings never change when HQ changes.
  const env0 = environment(0);
  market.generateUnlockedListings(env0.hub, env0.state);
  env0.state.facility = { tier: 6 };
  market.generateUnlockedListings(env0.hub, env0.state);
  const scoutBad = market.getCandidateListings(env0.state, "scout", "bad", "2026-09");
  for (const listing of scoutBad) {
    assert.equal(listing.bonus, 0, "HQ upgrade does not change existing listings");
  }
});

test("HQ upgrade unlocks Tier II listings immediately with bonus 0 at the requirement", () => {
  const env = environment(0);
  market.generateUnlockedListings(env.hub, env.state);
  env.state.facility = { tier: 3 };
  market.generateUnlockedListings(env.hub, env.state);
  // Scout, Youth Dev. Coach and Loan Manager Tier II appear (requirements 3)
  assert.equal(market.getCandidateListings(env.state, "scout", "mid", "2026-09").length, 4);
  assert.equal(market.getCandidateListings(env.state, "youth_coach", "mid", "2026-09").length, 3);
  assert.equal(market.getCandidateListings(env.state, "loan_manager", "mid", "2026-09").length, 3);
  // Media Trainer Tier II (requirement 1) and Assistant Coach Tier II (requirement 2) also unlock
  assert.equal(market.getCandidateListings(env.state, "media_trainer", "mid", "2026-09").length, 3);
  assert.equal(market.getCandidateListings(env.state, "assistant_coach", "mid", "2026-09").length, 3);
  // Mental Coach Tier II (requirement 4) does not
  assert.equal(market.getCandidateListings(env.state, "mental_coach", "mid", "2026-09").length, 0);
});

test("Asking wage = tier base * attribute factor * personal factor, rounded to 100", () => {
  // Tier III anchor 15: attribute 15 gives the plain tier wage.
  assert.equal(market.calculateAskingWage(10000, { efficiency: 15 }, 1.0, false, "best"), 10000);
  // Tier I anchor 3: attribute 3 gives the plain tier wage.
  assert.equal(market.calculateAskingWage(10000, { efficiency: 3 }, 1.0, false, "bad"), 10000);
  // Attribute 20 at Tier III: factor 1.15 -> 11500
  assert.equal(market.calculateAskingWage(10000, { efficiency: 20 }, 1.0, false, "best"), 11500);
  // Two-attribute average at Tier II: (12 + 8)/2 = 10, anchor 9 -> factor 1.03 -> 10300
  assert.equal(market.calculateAskingWage(10000, { a: 12, b: 8 }, 1.0, false, "mid"), 10300);
  // Attribute 20 at Tier III + personal factor 1.05: 10000 * 1.15 * 1.05 = 12075 -> 12100 (nearest 100)
  assert.equal(market.calculateAskingWage(10000, { efficiency: 20 }, 1.05, false, "best"), 12100);
  // No tier falls back to anchor 10 (neutral)
  assert.equal(market.calculateAskingWage(10000, { efficiency: 10 }, 1.0, false), 10000);
  assert.equal(market.calculateAskingWage(10000, { efficiency: 15 }, 1.0, false), 11500);
  // Real-money rounding is to the nearest 5
  assert.equal(market.calculateAskingWage(100, { efficiency: 11 }, 1.0, true, "bad"), 125);
});

test("Signing fee scales by the same multiplier; Engineer stays 0; max wage is about x1.21", () => {
  // Tier III anchor 15: attribute 15 gives the plain tier fee.
  assert.equal(market.calculateSigningFee(3200000, { efficiency: 15 }, 1.0, false, "best"), 3200000);
  // Attribute 20 at Tier III: factor 1.15 -> 3680000
  assert.equal(market.calculateSigningFee(3200000, { efficiency: 20 }, 1.0, false, "best"), 3680000);
  assert.equal(market.calculateSigningFee(0, { efficiency: 15 }, 1.0, false), 0);
  // Max: attribute 20 at Tier III (factor 1.15) * personal 1.05 = 1.2075 -> 12100
  const max = market.calculateAskingWage(10000, { efficiency: 20 }, 1.05, false, "best");
  assert.equal(max, 12100);
});

test("Data Analyst listings are attribute-free, plain tier wage/fee, and never leave", () => {
  const env = environment(6);
  market.generateUnlockedListings(env.hub, env.state);
  for (const tier of ["bad", "mid", "best"]) {
    const listings = market.getCandidateListings(env.state, "data_analyst", tier, "2026-09");
    assert.equal(listings.length, 3);
    for (const listing of listings) {
      assert.deepEqual(listing.attributes, {});
      assert.equal(listing.bonus, 0);
      const table = market.TIER_WAGE_TABLE.data_analyst[tier];
      assert.equal(listing.wage, table.wage);
      assert.equal(listing.fee, table.fee);
    }
  }
  // Ten monthly turnovers: Data Analyst listings never leave
  const before = market.getCandidateListings(env.state, "data_analyst", "bad", "2026-09")
    .map((l) => l.name).join("|");
  for (let month = 1; month <= 10; month++) {
    const date = new Date(Date.UTC(2026, 8 + month, 1));
    env.state.currentDate = date.toISOString().slice(0, 10);
    market.processMonthlyTurnover(env.hub, null, env.state);
  }
  const after = market.getCandidateListings(env.state, "data_analyst", "bad", "2027-07")
    .map((l) => l.name).join("|");
  assert.equal(after, before);
});

test("Monthly turnover replaces about a third of listings deterministically", () => {
  const env = environment(0);
  market.generateUnlockedListings(env.hub, env.state);
  env.state.currentDate = "2026-10-01";
  const result = market.processMonthlyTurnover(env.hub, null, env.state);
  assert.equal(result.processed, 1);
  // 43 turnover-eligible listings (52 minus 9 Data Analyst): about 1/3 leave
  assert.ok(result.replaced >= 8 && result.replaced <= 20,
    "replaced " + result.replaced + " is near one third of 43");
  // Slot counts stay constant
  assert.equal(market.getMarketSummary(env.state).count, 52);
  // Idempotent within the same month
  const snapshot = JSON.stringify(env.hub.data(env.state).market.listings);
  const rerun = market.processMonthlyTurnover(env.hub, null, env.state);
  assert.equal(rerun.processed, 0);
  assert.equal(JSON.stringify(env.hub.data(env.state).market.listings), snapshot);

  // A fresh save with the same seed produces identical turnover results
  const env2 = environment(0);
  env2.hub.data(env2.state).market = {
    listings: [],
    lastProcessedMonth: null,
    seed: env.hub.data(env.state).market.seed
  };
  market.generateUnlockedListings(env2.hub, env2.state);
  env2.state.currentDate = "2026-10-01";
  const result2 = market.processMonthlyTurnover(env2.hub, null, env2.state);
  assert.deepEqual(result2, result);
  assert.equal(
    JSON.stringify(env2.hub.data(env2.state).market.listings.map((l) =>
      l.role + ":" + l.tier + ":" + l.name + ":" + l.wage)),
    JSON.stringify(env.hub.data(env.state).market.listings.map((l) =>
      l.role + ":" + l.tier + ":" + l.name + ":" + l.wage))
  );
});

test("Several months passing in one advance are processed in order, up to 12", () => {
  const env = environment(0);
  market.generateUnlockedListings(env.hub, env.state);
  env.state.currentDate = "2027-02-01"; // 5 months after 2026-09
  const result = market.processMonthlyTurnover(env.hub, null, env.state);
  assert.equal(result.processed, 5);
  assert.equal(market.getMarketSummary(env.state).count, 52);
  assert.equal(env.hub.data(env.state).market.lastProcessedMonth, "2027-02");

  // A huge jump is capped at 12 months
  const env2 = environment(0);
  market.generateUnlockedListings(env2.hub, env2.state);
  env2.state.currentDate = "2035-01-01";
  const result2 = market.processMonthlyTurnover(env2.hub, null, env2.state);
  assert.equal(result2.processed, 12);
  assert.equal(env2.hub.data(env2.state).market.lastProcessedMonth, "2035-01");
});

test("Hiring removes a listing at once and its slot refills at the next refresh", () => {
  const env = environment(0);
  market.generateUnlockedListings(env.hub, env.state);
  const listing = market.getCandidateListings(env.state, "scout", "bad", "2026-09")[0];
  assert.ok(listing);
  assert.equal(market.removeListing(env.hub, env.state, listing.id), true);
  assert.equal(market.getMarketSummary(env.state).count, 51);
  // Regeneration does not refill an awaiting slot
  market.generateUnlockedListings(env.hub, env.state);
  assert.equal(market.getMarketSummary(env.state).count, 51);
  // The next monthly refresh refills it
  env.state.currentDate = "2026-10-01";
  market.processMonthlyTurnover(env.hub, null, env.state);
  assert.equal(market.getMarketSummary(env.state).count, 52);
  assert.equal(market.getCandidateListings(env.state, "scout", "bad", "2026-10").length, 4);
});

test("Former staff return as a 30-day listing with current attributes and asking terms", () => {
  const env = environment(0);
  market.generateUnlockedListings(env.hub, env.state);
  const member = {
    role: "scout",
    tier: "bad",
    name: "Returning Scout",
    attributes: { efficiency: 12, eye_for_talent: 8 },
    personalFactor: 1.0,
    specialism: "eu"
  };
  const listing = market.addFormerStaffToMarket(env.hub, env.state, member, "2026-09");
  assert.ok(listing);
  assert.equal(listing.name, "Returning Scout");
  assert.equal(listing.expiresOn, "2026-09");
  assert.deepEqual(listing.attributes, { efficiency: 12, eye_for_talent: 8 });
  // Average 10 at the Tier I anchor 3 -> factor 1.21 -> wage 5445 -> 5400
  assert.equal(listing.wage, 5400);
  // Active in the listing month, expired the next month
  assert.ok(market.isListingActive(listing, "2026-09"));
  assert.ok(!market.isListingActive(listing, "2026-10"));
  assert.ok(!market.getCandidateListings(env.state, "scout", "bad", "2026-10")
    .some((entry) => entry.name === "Returning Scout"));
});

test("Financial Director discount scales with Negotiation and is capped at 20%", () => {
  // Tier I anchor 3: base 5% at anchor, x1.15 at 20 (17 points above anchor)
  assert.ok(Math.abs(market.financialDirectorDiscountPercent("bad", 10) - 0.0605) < 1e-9);
  assert.ok(Math.abs(market.financialDirectorDiscountPercent("bad", 20) - 0.0755) < 1e-9);
  // Tier III anchor 15: base 15% at anchor; at Negotiation 20 it is x1.15 = 17.25% (below the 20% cap)
  assert.ok(Math.abs(market.financialDirectorDiscountPercent("best", 10) - 0.1275) < 1e-9);
  assert.ok(Math.abs(market.financialDirectorDiscountPercent("best", 20) - 0.1725) < 1e-9);
  assert.ok(Math.abs(market.financialDirectorDiscountPercent("best", 1) - 0.087) < 1e-9);
  // Tier II anchor 9: base 10% at anchor
  assert.ok(Math.abs(market.financialDirectorDiscountPercent("mid", 9) - 0.10) < 1e-9);
  // No FD -> no discount
  assert.equal(market.financialDirectorDiscountPercent(null, null), 0);
  // Discount applied to a value rounds after the discount
  assert.equal(market.applyDiscountToValue(10000, 0.10), 9000);
  assert.equal(market.applyDiscountToValue(9500, 0.05), 9025);
});

test("Attribute effect multiplier anchors at tier floor: x1.00 at anchor, +3% per point above", () => {
  // Tier I anchor 3: x1.00 at 3
  assert.equal(market.memberAttributeMultiplier({ tier: "bad", attributes: { x: 3 } }, "x"), 1);
  // Tier II anchor 9: x1.09 at 12 (3 points above)
  assert.ok(Math.abs(market.memberAttributeMultiplier({ tier: "mid", attributes: { x: 12 } }, "x") - 1.09) < 1e-9);
  // Tier III anchor 15: x1.15 at 20 (5 points above)
  assert.ok(Math.abs(market.memberAttributeMultiplier({ tier: "best", attributes: { x: 20 } }, "x") - 1.15) < 1e-9);
  // Below anchor: x0.58 at 1 (14 points below anchor 15)
  assert.ok(Math.abs(market.memberAttributeMultiplier({ tier: "best", attributes: { x: 1 } }, "x") - 0.58) < 1e-9);
  // No tier falls back to anchor 10
  assert.ok(Math.abs(market.memberAttributeMultiplier({ attributes: { x: 20 } }, "x") - 1.30) < 1e-9);
  // Missing attribute counts as neutral
  assert.equal(market.memberAttributeMultiplier({ attributes: {} }, "x"), 1);
  assert.equal(market.memberAttributeMultiplier(null, "x"), 1);
});

test("attributeMultiplierFor is neutral without a market and reads the best member", () => {
  // No market: neutral (half-updated install stays neutral)
  assert.equal(market.attributeMultiplierFor({ staff: [] }, "loan_manager", "mentoring"), 1);
  // With a market: best-tier member wins
  const env = environment(0);
  market.generateUnlockedListings(env.hub, env.state);
  env.state.staff = [
    { role: "loan_manager", tier: "bad", attributes: { mentoring: 20 } },
    { role: "loan_manager", tier: "best", attributes: { mentoring: 4 } }
  ];
  assert.ok(Math.abs(market.attributeMultiplierFor(env.state, "loan_manager", "mentoring") - 0.67) < 1e-9);
});

test("Specialisms: Scouts get one of seven regions, Playstyle Coaches one of six styles", () => {
  const env = environment(0);
  market.generateUnlockedListings(env.hub, env.state);
  const regions = new Set(["eu", "na", "sam", "oce", "mena", "apac", "ssa"]);
  const styles = new Set(["bruiser", "relentless", "tiki_taka", "anticipate", "technical", "trickster"]);
  for (const listing of env.hub.data(env.state).market.listings) {
    if (listing.role === "scout") assert.ok(regions.has(listing.specialism), listing.specialism);
    if (listing.role === "playstyle_coach") assert.ok(styles.has(listing.specialism), listing.specialism);
    if (!["scout", "playstyle_coach"].includes(listing.role)) assert.equal(listing.specialism, undefined);
  }
});

test("Playstyle Coach has a Tactics attribute in the role attribute table", () => {
  assert.deepEqual(market.ROLE_ATTRIBUTES.playstyle_coach, ["tactics"]);
  assert.deepEqual(market.ROLE_ATTRIBUTES.scout, ["efficiency", "eye_for_talent"]);
  assert.deepEqual(market.ROLE_ATTRIBUTES.loan_manager, ["mentoring"]);
  assert.deepEqual(market.ROLE_ATTRIBUTES.financial_director, ["negotiation"]);
  assert.deepEqual(market.ROLE_ATTRIBUTES.data_analyst, []);
});

test("Phase C: engineerDiscountFor scales the tier discount by Cost Control and caps at 45%", () => {
  const env = environment(0);
  assert.equal(market.engineerDiscountFor(env.state), 0, "no engineer means no discount");

  // Tier III anchor 15: attribute 10 is 5 points below -> factor 0.85
  env.state.staff = [{ id: 1, role: "engineer", tier: "best", attributes: { cost_control: 10 } }];
  assert.equal(market.engineerDiscountFor(env.state), 0.34);

  // Attribute 15 (at anchor): base 0.40
  env.state.staff[0].attributes = { cost_control: 15 };
  assert.equal(market.engineerDiscountFor(env.state), 0.40);

  // Attribute 20 (5 above anchor): 0.40 * 1.15 = 0.46 caps at 0.45
  env.state.staff[0].attributes = { cost_control: 20 };
  assert.equal(market.engineerDiscountFor(env.state), 0.45, "0.40 * 1.15 = 0.46 caps at 0.45");

  // Attribute 1 (14 below anchor): 0.40 * 0.58 = 0.232
  env.state.staff[0].attributes = { cost_control: 1 };
  assert.equal(market.engineerDiscountFor(env.state), 0.232, "0.40 * 0.58 = 0.232");

  // A missing attribute counts as the tier anchor (neutral)
  env.state.staff[0].attributes = {};
  assert.equal(market.engineerDiscountFor(env.state), 0.40);
  delete env.state.staff[0].attributes;
  assert.equal(market.engineerDiscountFor(env.state), 0.40);

  // Lower tiers scale from their own base (Tier I anchor 3)
  env.state.staff = [{ id: 1, role: "engineer", tier: "bad", attributes: { cost_control: 20 } }];
  assert.equal(market.engineerDiscountFor(env.state), 0.2265, "0.15 * 1.51 = 0.2265");

  // The best-tier engineer wins when several are hired
  env.state.staff = [
    { id: 1, role: "engineer", tier: "bad", attributes: { cost_control: 20 } },
    { id: 2, role: "engineer", tier: "best", attributes: { cost_control: 10 } }
  ];
  assert.equal(market.engineerDiscountFor(env.state), 0.34);
});

test("Phase C: the shared flag turns attribute effects neutral", () => {
  const env = environment(0);
  env.state.staff = [{ id: 1, role: "engineer", tier: "best", attributes: { cost_control: 20 } }];
  assert.equal(market.attributeEffectsEnabled(env.state), true);
  env.state.hubPlusData["staff-rework"].attributeEffectsEnabled = false;
  assert.equal(market.attributeEffectsEnabled(env.state), false);
  assert.equal(market.engineerDiscountFor(env.state), 0.40, "flag off falls back to the tier base");
});
