"use strict";

// Cross-addon rule (spec section 7): the Staff and Academy addons must compute
// the same Engineer discount through one shared multiplier function. This test
// compares both implementations on the same states.

const test = require("node:test");
const assert = require("node:assert/strict");
const academySystem = require("../academy-system");
const staffSystem = require("../../staff-rework/staff-system");

function stateWithEngineer(tier, attributes, flagOff) {
  const staffReworkData = {};
  if (flagOff) staffReworkData.attributeEffectsEnabled = false;
  return {
    currentDate: "2026-09-01",
    staff: tier ? [{ id: 1, role: "engineer", tier, attributes }] : [],
    hubPlusData: { "staff-rework": staffReworkData }
  };
}

const hub = { data: (state) => state.hubPlusData["staff-rework"], log: () => {} };

function academyDiscount(state) {
  return academySystem.engineerDiscount(hub, state);
}

function staffDiscount(state) {
  const effect = staffSystem.roleEffect(state, "engineer");
  return effect ? effect.tier.discount : 0;
}

test("both addons compute the same Engineer discount", () => {
  const scenarios = [
    ["no engineer", stateWithEngineer(null), 0],
    // Tier III anchor 15: Cost Control 10 is 5 below -> 0.40 * 0.85 = 0.34
    ["Tier III, Cost Control 10", stateWithEngineer("best", { cost_control: 10 }), 0.34],
    // Cost Control 20 is 5 above -> 0.40 * 1.15 = 0.46 caps at 0.45
    ["Tier III, Cost Control 20 (capped)", stateWithEngineer("best", { cost_control: 20 }), 0.45],
    // Cost Control 15 sits at the anchor -> plain 0.40
    ["Tier III, Cost Control 15", stateWithEngineer("best", { cost_control: 15 }), 0.40],
    // Cost Control 1 is 14 below -> 0.40 * 0.58 = 0.232
    ["Tier III, Cost Control 1", stateWithEngineer("best", { cost_control: 1 }), 0.232],
    // Tier II anchor 9: Cost Control 20 is 11 above -> 0.25 * 1.33 = 0.3325
    ["Tier II, Cost Control 20", stateWithEngineer("mid", { cost_control: 20 }), 0.3325],
    ["Tier I, missing attribute", stateWithEngineer("bad", {}), 0.15],
    ["Tier I, no attributes object", stateWithEngineer("bad"), 0.15],
    ["flag off", stateWithEngineer("best", { cost_control: 20 }, true), 0.40]
  ];
  for (const [label, state, expected] of scenarios) {
    assert.equal(academyDiscount(state), expected, label + " (Academy)");
    assert.equal(staffDiscount(state), expected, label + " (Staff)");
    assert.equal(academyDiscount(state), staffDiscount(state), label + " (parity)");
  }
});