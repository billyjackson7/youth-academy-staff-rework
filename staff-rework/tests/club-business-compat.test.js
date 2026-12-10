"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const clubBusinessAddon = require("../../club-business/main");
const compatibility = require("../club-business-compat");
const staffSystem = require("../staff-system");

function addDays(date, days) {
  const result = new Date(String(date) + "T00:00:00Z");
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function environment(options) {
  const state = {
    mode: "manager",
    currentDate: options && options.currentDate || "2026-09-10",
    season: 1,
    userTeamId: 1,
    staff: [
      { id: 1, role: "engineer", tier: "bad" },
      { id: 2, role: "media_trainer", tier: "bad" }
    ],
    teams: [
      { id: 1, region: "NA", name: "Home", followers: 1000000, playerIds: [11], budget: 8500000 },
      { id: 2, region: "NA", name: "Rival", followers: 500000, playerIds: [], budget: 0 }
    ],
    players: [{ id: 11, teamId: 1, followers: 10000 }],
    fixtures: [],
    events: [],
    inbox: [],
    ledger: []
  };
  const engine = {
    advance: () => ({ ok: true }),
    isPlayerCareer: (save) => save.mode === "player",
    teamById: (save, id) => save.teams.find((team) => team.id === id),
    playerById: (save, id) => save.players.find((player) => player.id === id),
    playerView: (_save, player) => ({
      ratingKnown: player.ratingKnown === true,
      value: player.marketValue
    }),
    rankingPoints: () => 100
  };
  const league = {
    isPlayerCareer: (save) => save.mode === "player",
    realMoney: () => false,
    teamById: engine.teamById,
    playerById: engine.playerById,
    rankingPoints: engine.rankingPoints,
    cmpDate: (a, b) => String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0,
    addDays,
    pressDate: (date) => String(date),
    fmtMoney: (amount) => "$" + Math.round(Number(amount) || 0).toLocaleString(),
    makeRand: () => () => 0.5,
    nameSeed: (value) => value,
    tl: (text, values) => String(text).replace(/\{(\w+)\}/g, (match, key) =>
      values && values[key] != null ? values[key] : match),
    pushInbox: (save, mail) => { save.inbox.push(mail); },
    ledgerMine: (save, _team, kind, amount, note) => {
      save.ledger.push({ date: save.currentDate, kind, amount, note });
    }
  };
  const hub = {
    engine,
    scope: () => league,
    onSnapshot() {},
    action() {},
    log: () => {}
  };

  clubBusinessAddon(hub);
  const dateDistance = (from, to) => Math.round(
    (new Date(String(to) + "T00:00:00Z") - new Date(String(from) + "T00:00:00Z")) / 86400000
  );
  if (options && options.installStaff) {
    Object.assign(engine, {
      generateLeague: () => state,
      startScouting: () => ({ ok: true }),
      trainingReady: () => true,
      trainingDaysLeft: () => 0,
      trainingGain: () => ({}),
      runTraining: () => ({ ok: true }),
      trainingPlan: () => [],
      trainableIds: () => [],
      setTrainingSlot() {},
      facilityUpgradeCost: () => 0,
      facilityBoard: () => ({ list: [] }),
      buyFacility: () => ({ ok: true }),
      daysBetween: dateDistance,
      addDays
    });
    Object.assign(hub, {
      data: (save) => {
        save.hubPlusData = save.hubPlusData || {};
        return save.hubPlusData["staff-rework"] || (save.hubPlusData["staff-rework"] = {});
      },
      get: () => () => {},
      replace: () => true,
      state: () => state,
      has: () => false
    });
    staffSystem.install(hub);
  } else {
    compatibility.install(hub, engine, {
      isManager: (save) => !!save && save.mode === "manager",
      teamFor: (save) => engine.teamById(save, save.userTeamId),
      engineerDiscount: (save) => save.staff.some((member) => member.role === "engineer") ? 0.15 : 0,
      mediaBonus: (save) => save.staff.some((member) => member.role === "media_trainer") ? 0.10 : 0,
      dateAdd: addDays,
      dateDistance
    });
  }
  return { state, engine };
}

test("Staff Rework applies Engineer discounts to default Club Business prices and purchases", () => {
  const env = environment();
  const { state, engine } = env;
  const store = engine.rlcBusiness.view(state).list.find((item) => item.key === "store");

  assert.equal(store.price, 7437500);
  assert.equal(store.affordable, true);

  const result = engine.rlcBusiness.buy(state, "store");
  assert.equal(result.ok, true);
  assert.equal(result.cost, 7437500);
  assert.equal(state.teams[0].budget, 1062500);
  assert.equal(state.ledger[0].amount, -7437500);
  assert.equal(engine.rlcBusiness.BUILDINGS.store.price, 250000);
});

test("the Staff Rework installer reads real hired tiers for default Club Business", () => {
  const { state, engine } = environment({ installStaff: true });

  const store = engine.rlcBusiness.view(state).list.find((item) => item.key === "store");
  assert.equal(store.price, 7437500);
  assert.equal(engine.rlcBusiness.buy(state, "store").cost, 7437500);
  const estimate = engine.rlcBusiness.weekly(state, "studio", 1);
  assert.equal(estimate.money, 77000);
  assert.equal(estimate.club, 3025);

  state.staff.forEach((member) => { member.tier = "best"; });
  const tierThreeStore = engine.rlcBusiness.view(state).list.find((item) => item.key === "store");
  const tierThreeEstimate = engine.rlcBusiness.weekly(state, "studio", 0);
  assert.equal(tierThreeStore.price, 5250000);
  assert.equal(tierThreeEstimate.money, 91000);
  assert.equal(tierThreeEstimate.club, 3250);
  assert.ok(Math.abs(tierThreeEstimate.player - 0.0052) < 1e-12);
});

test("Media Trainer bonuses match the default Club Business weekly income and studio growth", () => {
  const env = environment();
  const { state, engine } = env;
  state.rlcBiz = {
    store: null,
    bootcamp: null,
    studio: {
      teamId: 1,
      since: "2026-08-25",
      paidTo: "2026-09-01",
      earned: 0,
      weeks: 0,
      followers: 0,
      playerFollowers: 0
    }
  };
  state.fixtures.push({
    played: true,
    date: "2026-09-04",
    homeId: 1,
    awayId: 2
  });

  const estimate = engine.rlcBusiness.weekly(state, "studio", 1);
  assert.equal(estimate.money, 77000);
  assert.equal(estimate.club, 3025);
  assert.ok(Math.abs(estimate.player - 0.00484) < 1e-12);

  engine.advance(state);

  assert.equal(state.teams[0].followers, 1003025);
  assert.equal(state.players[0].followers, 10048);
  assert.equal(state.rlcBiz.studio.followers, 3025);
  assert.equal(state.rlcBiz.studio.playerFollowers, 48);
  assert.equal(state.rlcBiz.studio.last.club, 3025);
  assert.equal(state.rlcBiz.studio.earned, 77000);
  assert.equal(state.ledger[0].amount, 77000);
  assert.equal(engine.rlcBusiness.BUILDINGS.studio.price, 120000);
});

test("Media Trainer boosts new default Club Business bootcamp offers and their mail text", () => {
  const env = environment({ currentDate: "2026-09-11" });
  const { state, engine } = env;
  state.events = [{
    id: 1,
    kind: "major",
    name: "Regional Major",
    startDate: "2026-09-25",
    field: [2]
  }];
  state.rlcBiz = {
    store: null,
    studio: null,
    bootcamp: { teamId: 1, since: "2026-09-01", offers: [], rentals: [], seen: {} }
  };

  assert.equal(engine.rlcBusiness.bootcampPrice(state, 2), 1925000);
  engine.advance(state);

  assert.equal(state.rlcBiz.bootcamp.offers.length, 1);
  assert.equal(state.rlcBiz.bootcamp.offers[0].price, 1925000);
  assert.match(state.inbox[0].body, /\$1,925,000/);
});
