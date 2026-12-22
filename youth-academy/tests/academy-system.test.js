"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const academySystem = require("../academy-system");
const countryRegions = require("../country-regions");

const REGIONS = ["eu", "na", "sam", "oce", "mena", "apac", "ssa"];

function environment(options) {
  const state = {
    currentDate: "2026-09-01",
    startDate: "2026-09-01",
    season: 1,
    real: true,
    userTeamId: 1,
    regions: REGIONS.map((id) => ({ id, name: id.toUpperCase() })),
    teams: [{
      id: 1,
      region: "eu",
      budget: options && options.budget != null ? options.budget : 5000000,
      wageBudget: options && options.wageBudget != null ? options.wageBudget : 1000000,
      playerIds: []
    }],
    players: [],
    fixtures: [],
    inbox: [],
    ledger: []
  };
  const handlers = {};
  const snapshotHandlers = [];
  const engine = {
    advance: (save) => options && typeof options.simulateAdvance === "function"
      ? options.simulateAdvance(save)
      : ({ ok: true }),
    applyUserResult: (save, fixture) => {
      fixture.played = true;
      save.fixtures.push(fixture);
      return { ok: true };
    },
    transferWindow: () => ({ open: false, kind: "closed" }),
    startNextSeason: (save) => {
      if (save.holdSeason) return { ok: false };
      save.season += 1;
      for (const player of save.players) {
        if (!player.retired) player.age += 1;
      }
      return { ok: true };
    },
    isPlayerCareer: () => false,
    teamById: (save, id) => save.teams.find((team) => team.id === id),
    playerById: (save, id) => save.players.find((player) => player.id === id),
    setSquadRole: (player, role) => {
      if (role === "sub") {
        player.squadRole = "sub";
        player.benchedRun = 0;
      } else {
        delete player.squadRole;
      }
    },
    wageBill: (save) => {
      const players = (save.players || []).reduce((sum, player) =>
        String(player.teamId) === String(save.userTeamId) ? sum + (Number(player.wage) || 0) : sum, 0);
      const staff = (save.staff || []).reduce((sum, member) => sum + (Number(member.wage) || 0), 0);
      return { players, staff, creators: 0, total: players + staff };
    }
  };
  const hub = {
    engine,
    data: (save) => {
      if (!save.hubPlusData) save.hubPlusData = {};
      if (!save.hubPlusData["youth-academy"]) save.hubPlusData["youth-academy"] = {};
      return save.hubPlusData["youth-academy"];
    },
    onSnapshot: (handler) => { snapshotHandlers.push(handler); },
    action: (name, handler) => { handlers[name] = handler; },
    log: () => {}
  };
  academySystem.install(hub);
  return { state, engine, hub, handlers, snapshotHandlers };
}

function addScouts(env, count, tier) {
  env.state.staff = env.state.staff || [];
  for (let index = 0; index < count; index++) {
    env.state.staff.push({
      id: index + 1,
      role: "scout",
      tier: tier || "bad",
      name: "Hired Scout " + (index + 1)
    });
  }
}

function addSignedYouthPlayer(env, options) {
  const academy = academySystem.academyData(env.hub, env.state);
  const id = 100 + env.state.players.length;
  academy.academyProspects.push({
    id,
    reportId: id,
    name: "Youth Prospect " + id,
    age: 17,
    rating: 60,
    ratingExact: 60,
    potentialBase: 85,
    potential: 85,
    nation: options && options.nation || "France",
    style: "bruiser",
    signedDate: env.state.currentDate,
    status: "academy"
  });
  const result = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: id
  });
  assert.equal(result.ok, true);
  return env.state.players[env.state.players.length - 1];
}

function assertNewLoanLength(fixtures) {
  assert.ok(Number.isInteger(fixtures));
  assert.ok(fixtures >= 10 && fixtures <= 50);
  assert.equal(fixtures % 5, 0);
}

test("each save gets a unique, persistent prospect random seed", () => {
  const first = environment();
  const second = environment();
  const firstAcademy = academySystem.academyData(first.hub, first.state);
  const secondAcademy = academySystem.academyData(second.hub, second.state);

  assert.match(firstAcademy.randomSeed, /^[0-9a-f]{32}$/);
  assert.match(secondAcademy.randomSeed, /^[0-9a-f]{32}$/);
  assert.notEqual(firstAcademy.randomSeed, secondAcademy.randomSeed);
  assert.equal(academySystem.academyData(first.hub, first.state).randomSeed, firstAcademy.randomSeed);
});

test("prospect reports vary across save seeds and repeat for the same seed", () => {
  function reportForSeed(seed) {
    const env = environment();
    addScouts(env, 1, "mid");
    academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
    academySystem.academyData(env.hub, env.state).randomSeed = seed;
    assert.equal(academySystem.assignScout(env.hub, env.engine, env.state, {
      country: "France", playstyle: "trickster", scoutId: 1, durationMonths: 4
    }).ok, true);

    env.state.currentDate = "2027-01-01";
    env.engine.advance(env.state);
    return env.hub.data(env.state).youthAcademy.reports[0];
  }

  const first = reportForSeed("00000000000000000000000000000001");
  const second = reportForSeed("00000000000000000000000000000002");
  const firstAgain = reportForSeed("00000000000000000000000000000001");

  assert.notDeepEqual(first.prospects.map((prospect) => prospect.name),
    second.prospects.map((prospect) => prospect.name));
  assert.notDeepEqual(first.prospects.map((prospect) => prospect.potential),
    second.prospects.map((prospect) => prospect.potential));
  assert.deepEqual(first, firstAgain);
});

test("facility purchase and upgrades unlock all ten academy capacities and costs", () => {
  const costs = [
    200000, 500000, 1000000, 1200000, 1400000,
    1600000, 1800000, 2000000, 3000000, 5000000
  ];
  const env = environment({ budget: 20000000 });

  assert.deepEqual(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy"), {
    ok: true, tier: 1, capacity: 2, cost: costs[0]
  });
  for (let level = 2; level <= 10; level++) {
    assert.deepEqual(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade"), {
      ok: true, tier: level, capacity: level + 1, cost: costs[level - 1]
    });
  }
  assert.equal(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade").ok, false);
  assert.equal(env.state.teams[0].budget, 2300000);
  assert.equal(env.state.ledger.length, 10);
  assert.equal(env.hub.data(env.state).youthAcademy.paid, 17700000);
});

test("Academy expenses are forwarded to Staff Rework finance reporting", () => {
  const env = environment({ budget: 5000000 });
  const recorded = [];
  let refreshes = 0;
  env.engine.staffReworkRecordFinancialTransaction = (...args) => recorded.push(args);
  env.engine.staffReworkFinanceChanged = () => { refreshes++; };

  const result = env.handlers.academy({ op: "buy" }, env.state);

  assert.equal(result.rlc.ok, true);
  assert.deepEqual(recorded[0], [
    env.state, "facility", -200000, "Youth Academy Tier I", "2026-09-01"
  ]);
  assert.equal(refreshes, 1);
});

test("the Engineer discounts Academy build and upgrade prices", () => {
  const baseCosts = [
    200000, 500000, 1000000, 1200000, 1400000,
    1600000, 1800000, 2000000, 3000000, 5000000
  ];
  const discounts = { bad: 0.15, mid: 0.25, best: 0.40 };

  for (const [tier, discount] of Object.entries(discounts)) {
    const costs = baseCosts.map((cost) => Math.round(cost * (1 - discount)));
    const env = environment({ budget: 30000000 });
    env.state.staff = [{ role: "engineer", tier }];
    assert.equal(academySystem.view(env.hub, env.engine, env.state).initialCost, costs[0]);
    assert.equal(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy").cost, costs[0]);
    for (let level = 2; level <= 10; level++) {
      assert.equal(academySystem.view(env.hub, env.engine, env.state).nextUpgradeCost, costs[level - 1]);
      assert.equal(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade").cost, costs[level - 1]);
    }
    assert.equal(env.hub.data(env.state).youthAcademy.paid, costs.reduce((sum, cost) => sum + cost, 0));
  }
});

test("Academy view exposes each level's cost, capacity, growth, and retry benefit", () => {
  const env = environment({ budget: 20000000 });
  const benefits = academySystem.view(env.hub, env.engine, env.state).levelBenefits;

  assert.equal(benefits.length, 10);
  assert.deepEqual(benefits[0], {
    level: 1, capacity: 2, weeklyChancePercent: 15.5,
    ratingGain: 0.01, retryChance: 0, cost: 200000
  });
  assert.deepEqual(benefits[8], {
    level: 9, capacity: 10, weeklyChancePercent: 19.5,
    ratingGain: 0.09, retryChance: 0.2, cost: 3000000
  });
  assert.deepEqual(benefits[9], {
    level: 10, capacity: 11, weeklyChancePercent: 20,
    ratingGain: 0.1, retryChance: 1, cost: 5000000
  });
});

test("legacy Academy saves keep their original facility cost for rent calculations", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.tier = 3;
  delete academy.paid;

  assert.equal(academySystem.academyData(env.hub, env.state).paid, 1850000);
});

test("scouting duration controls report timing and quantity independently of Scout tier", () => {
  const env = environment();
  addScouts(env, 1, "mid");
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");

  const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "fRaNcE", playstyle: "trickster", scoutId: 1, durationMonths: 2
  });
  assert.equal(assigned.ok, true);
  assert.equal(assigned.assignment.country, "France");
  assert.equal(assigned.assignment.region, "eu");
  assert.equal(assigned.assignment.durationMonths, 2);
  assert.equal(assigned.assignment.completionDate, "2026-11-01");
  assert.equal(assigned.assignment.nextReportMonth, "2026-11");

  env.state.currentDate = "2026-10-31";
  env.engine.advance(env.state);
  assert.equal(env.hub.data(env.state).youthAcademy.reports.length, 0);
  assert.equal(env.state.inbox.length, 0);
  env.state.currentDate = "2026-11-01";
  env.engine.advance(env.state);
  const data = env.hub.data(env.state).youthAcademy;
  assert.equal(data.reports.length, 1);
  const report = data.reports[0];
  assert.ok(report.prospects.length >= 0 && report.prospects.length <= 1);
  assert.equal(report.playstyle, "trickster");
  assert.equal(report.country, "France");
  assert.equal(report.scoutId, 1);
  assert.equal(report.scoutName, "Hired Scout 1");
  assert.equal(report.scoutTier, "mid");
  assert.equal(data.assignments.length, 0);
  assert.equal(env.state.inbox.length, 1);
  assert.equal(env.state.inbox[0].data.rlcYouthReport, report.id);
  assert.match(env.state.inbox[0].body, /2-month search/);
  assert.match(env.state.inbox[0].title, /France.*EU/);
  for (const prospect of report.prospects) {
    assert.equal(prospect.age, 15);
    assert.ok(prospect.rating >= 40 && prospect.rating <= 69);
    assert.ok(prospect.potential >= prospect.rating && prospect.potential <= 99);
    assert.ok(prospect.potential >= prospect.potentialBase);
    assert.equal(prospect.style, "trickster");
    assert.ok(prospect.styleProfile.botId);
    assert.ok(prospect.styleProfile.main === prospect.style ||
      prospect.styleProfile.extra.includes(prospect.style));
    assert.equal(prospect.nation, "France");
    assert.match(prospect.name, /^[A-Za-z0-9]+$/);
  }
});

test("four- and six-month searches wait for completion and produce their duration-based quantities", () => {
  for (const [durationMonths, minimum, maximum] of [[4, 1, 2], [6, 1, 3]]) {
    const env = environment();
    addScouts(env, 1, "bad");
    academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
    const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
      country: "France", playstyle: "any", scoutId: 1, durationMonths
    });
    const completion = new Date(assigned.assignment.completionDate + "T00:00:00Z");
    completion.setUTCDate(completion.getUTCDate() - 1);
    env.state.currentDate = completion.toISOString().slice(0, 10);
    env.engine.advance(env.state);
    assert.equal(env.hub.data(env.state).youthAcademy.reports.length, 0);
    assert.equal(env.state.inbox.length, 0);

    env.state.currentDate = assigned.assignment.completionDate;
    env.engine.advance(env.state);
    const report = env.hub.data(env.state).youthAcademy.reports[0];
    assert.equal(report.durationMonths, durationMonths);
    assert.ok(report.prospects.length >= minimum && report.prospects.length <= maximum);
    assert.equal(env.state.inbox.length, 1);
  }
});

test("prospect handles vary their casing and leetspeak while remaining unique", () => {
  const env = environment();
  addScouts(env, 3, "best");
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academySystem.academyData(env.hub, env.state).randomSeed =
    "00000000000000000000000000000001";
  function assignAllScouts() {
    REGIONS.slice(0, 3).forEach((region, index) => {
      assert.equal(academySystem.assignScout(env.hub, env.engine, env.state, {
        region, playstyle: "any", scoutId: index + 1, durationMonths: 6
      }).ok, true);
    });
  }
  assignAllScouts();
  for (const date of ["2027-03-01", "2027-09-01", "2028-03-01"]) {
    if (date !== "2027-03-01") assignAllScouts();
    env.state.currentDate = date;
    env.engine.advance(env.state);
  }
  const names = env.hub.data(env.state).youthAcademy.reports
    .flatMap((report) => report.prospects.map((prospect) => prospect.name));

  assert.ok(names.length >= 9);
  assert.equal(new Set(names.map((name) => name.toLowerCase())).size, names.length);
  assert.ok(names.some((name) => name === name.toLowerCase() && /[a-z]/.test(name)));
  assert.ok(names.some((name) => /[a-z][A-Z]/.test(name)));
  assert.ok(names.some((name) => /[a-z][0-9][a-z]/.test(name)));
});

test("multiple scouts can search the same country and be removed individually", () => {
  const env = environment();
  addScouts(env, 2);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");

  const first = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "France", playstyle: "trickster", scoutId: 1, durationMonths: 2
  });
  const second = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "France", playstyle: "bruiser", scoutId: 2, durationMonths: 2
  });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.notEqual(first.assignment.id, second.assignment.id);
  assert.notEqual(first.assignment.scoutName, second.assignment.scoutName);
  assert.equal(env.hub.data(env.state).youthAcademy.assignments.length, 2);

  env.state.currentDate = "2027-01-01";
  env.engine.advance(env.state);
  const academy = env.hub.data(env.state).youthAcademy;
  assert.equal(academy.reports.length, 2);
  assert.deepEqual(academy.reports.map((report) => report.assignmentId), [
    first.assignment.id, second.assignment.id
  ]);
  assert.deepEqual(academy.reports.map((report) => report.playstyle), ["trickster", "bruiser"]);
  assert.deepEqual(academy.assignments, []);
});

test("paid Academy searches use duration, destination region, and Engineer discounts", () => {
  const env = environment({ budget: 20000000 });
  env.state.real = false;
  env.state.teams[0].region = "eu";
  env.state.staff = [
    { id: 1, role: "scout", tier: "mid", name: "Mid Scout" },
    { id: 2, role: "engineer", tier: "best", name: "Best Engineer" }
  ];
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");

  const beforeSameRegion = env.state.teams[0].budget;
  const sameRegion = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "France", playstyle: "any", scoutId: 1, durationMonths: 2
  });
  assert.equal(sameRegion.ok, true);
  assert.equal(env.state.teams[0].budget, beforeSameRegion - 420000);
  assert.equal(sameRegion.assignment.cost, 420000);

  academySystem.unassignScout(env.hub, env.engine, env.state, sameRegion.assignment.id);
  const beforeDifferentRegion = env.state.teams[0].budget;
  const differentRegion = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "United States", playstyle: "any", scoutId: 1, durationMonths: 2
  });
  assert.equal(differentRegion.ok, true);
  assert.equal(env.state.teams[0].budget, beforeDifferentRegion - 840000);
  assert.equal(differentRegion.assignment.cost, 840000);

  env.state.real = true;
  env.state.teams[0].budget = 1000;
  academySystem.unassignScout(env.hub, env.engine, env.state, differentRegion.assignment.id);
  const tooExpensive = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "United States", playstyle: "any", scoutId: 1, durationMonths: 2
  });
  assert.equal(tooExpensive.ok, false);
  assert.match(tooExpensive.error, /Not enough club budget/);
});

test("duration pricing is independent of Scout tier and retains economy and Engineer modifiers", () => {
  const env = environment({ budget: 20000000 });
  env.state.real = false;
  env.state.staff = [
    { id: 1, role: "scout", tier: "bad", name: "Tier I Scout" },
    { id: 2, role: "scout", tier: "mid", name: "Tier II Scout" },
    { id: 3, role: "scout", tier: "best", name: "Tier III Scout" },
    { id: 4, role: "engineer", tier: "best" }
  ];
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");

  const costs = academySystem.view(env.hub, env.engine, env.state).scoutSearchCosts;
  assert.deepEqual(costs.map((item) => [
    item.durationMonths, item.sameRegionCost, item.differentRegionCost
  ]), [
    [2, 420000, 840000],
    [4, 735000, 1470000],
    [6, 1050000, 2100000]
  ]);
  for (const [index, durationMonths] of [2, 4, 6].entries()) {
    const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
      country: "France", playstyle: "any", scoutId: index + 1, durationMonths
    });
    assert.equal(assigned.ok, true);
    assert.equal(assigned.assignment.cost, costs[index].sameRegionCost);
  }
});

test("canceling a paid search forfeits its fee and prevents a report", () => {
  const env = environment({ budget: 1000000 });
  addScouts(env, 1, "best");
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  const budgetBefore = env.state.teams[0].budget;
  const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "France", playstyle: "any", scoutId: 1, durationMonths: 2
  });
  assert.equal(assigned.ok, true);
  assert.equal(env.state.teams[0].budget, budgetBefore - assigned.assignment.cost);

  assert.deepEqual(
    academySystem.unassignScout(env.hub, env.engine, env.state, assigned.assignment.id),
    { ok: true, forfeitedCost: assigned.assignment.cost }
  );
  assert.equal(env.state.teams[0].budget, budgetBefore - assigned.assignment.cost);
  env.state.currentDate = assigned.assignment.completionDate;
  env.engine.advance(env.state);
  assert.equal(env.hub.data(env.state).youthAcademy.reports.length, 0);
  assert.equal(env.state.inbox.length, 0);
  assert.equal(academySystem.view(env.hub, env.engine, env.state).scouts[0].assigned, false);
});

test("out-of-region searches increase only the Prodigy base-potential odds", () => {
  const env = environment();
  addScouts(env, 1, "best");
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "Japan", playstyle: "any", scoutId: 1, durationMonths: 2
  });
  assert.equal(assigned.assignment.differentRegionSearch, true);
  env.state.currentDate = assigned.assignment.completionDate;
  env.engine.advance(env.state);

  const report = env.hub.data(env.state).youthAcademy.reports[0];
  assert.deepEqual(report.potentialQualityOdds, {
    standard: 0.4, promising: 0.4, prodigy: 0.2
  });
  assert.ok(report.prospects.every((prospect) =>
    prospect.potentialBase >= prospect.rating && prospect.potentialBase <= 99));
});

test("Academy searches require a unique hired Scout who is not busy elsewhere", () => {
  const env = environment();
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");

  const noHiredScout = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "France", playstyle: "any"
  });
  assert.equal(noHiredScout.ok, false);

  addScouts(env, 2);
  env.state.scouts = { jobs: [{ scoutId: 1 }] };
  const busyScout = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "France", playstyle: "any", scoutId: 1
  });
  assert.equal(busyScout.ok, false);

  const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "France", playstyle: "any", scoutId: 2
  });
  assert.equal(assigned.ok, true);
  assert.equal(assigned.assignment.scoutName, "Hired Scout 2");
  assert.equal(academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "Japan", playstyle: "any", scoutId: 2
  }).ok, false);
  assert.equal(env.engine.isYouthAcademyScoutAssigned(env.state, 2), true);

  const snapshot = academySystem.view(env.hub, env.engine, env.state);
  assert.deepEqual(snapshot.scouts.map((scout) => [scout.id, scout.assigned, scout.busy]), [
    [1, false, true], [2, true, false]
  ]);
});

test("Academy-assigned Scouts are omitted from normal scouting picker snapshots", () => {
  const env = environment();
  addScouts(env, 2);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  assert.equal(academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "eu", playstyle: "any", scoutId: 1
  }).ok, true);

  const snapshot = {
    scouting: {
      slots: 2,
      staff: [{ id: 1, name: "Hired Scout 1" }, { id: 2, name: "Hired Scout 2" }]
    }
  };
  env.snapshotHandlers[0](snapshot, env.state);

  assert.deepEqual(snapshot.scouting.staff.map((scout) => scout.id), [2]);
  assert.equal(snapshot.scouting.slots, 1);
  assert.equal(snapshot.youthAcademy.scouts.find((scout) => scout.id === 1).assigned, true);
});

test("legacy Academy assignments link to hired Scout identities", () => {
  const env = environment();
  addScouts(env, 1, "best");
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  const academy = env.hub.data(env.state).youthAcademy;
  academy.assignments.push({
    id: 1,
    scoutName: "Legacy Academy Scout",
    region: "eu",
    country: "France",
    playstyle: "any",
    assignedDate: "2026-09-01",
    nextReportMonth: "2026-10"
  });

  const snapshot = academySystem.view(env.hub, env.engine, env.state);
  assert.equal(snapshot.assignments[0].scoutId, 1);
  assert.equal(snapshot.assignments[0].scoutName, "Hired Scout 1");
  assert.equal(snapshot.assignments[0].scoutTier, "best");

  env.state.currentDate = "2026-11-01";
  env.engine.advance(env.state);
  const report = env.hub.data(env.state).youthAcademy.reports[0];
  assert.equal(report.scoutId, 1);
  assert.equal(report.scoutName, "Hired Scout 1");
  assert.equal(report.scoutTier, "best");
});

test("completed searches retain reports from all three hired Scouts", () => {
  const env = environment();
  addScouts(env, 3);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  for (let index = 0; index < 3; index++) {
    const result = academySystem.assignScout(env.hub, env.engine, env.state, {
      country: "France", playstyle: "any", scoutId: index + 1
    });
    assert.equal(result.ok, true);
  }

  env.state.currentDate = "2026-12-01";
  env.engine.advance(env.state);
  const reports = env.hub.data(env.state).youthAcademy.reports;
  assert.equal(reports.length, 3);
  assert.equal(new Set(reports.map((report) => report.assignmentId)).size, 3);
});

test("Scout tiers affect quality and estimate precision, not duration-based report quantity", () => {
  function getReport(scoutTier, coachTier) {
    const env = environment();
    env.state.staff = [{ id: 1, role: "scout", tier: scoutTier, name: "Actual Scout" }];
    if (coachTier) env.state.staff.push({ id: 2, role: "youth_coach", tier: coachTier });
    academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
    academySystem.academyData(env.hub, env.state).randomSeed = "00000000000000000000000000000001";
    academySystem.assignScout(env.hub, env.engine, env.state, {
      region: "eu", playstyle: "any", scoutId: 1, durationMonths: 4
    });
    env.state.currentDate = "2027-01-01";
    env.engine.advance(env.state);
    return { env, report: env.hub.data(env.state).youthAcademy.reports[0] };
  }

  const scoutI = getReport("bad");
  const scoutII = getReport("mid");
  const scoutIII = getReport("best");
  const prospectI = scoutI.report.prospects[0];
  const prospectII = scoutII.report.prospects[0];
  const prospectIII = scoutIII.report.prospects[0];
  const rangeWidth = (prospect) => prospect.potentialMax - prospect.potentialMin;

  for (const result of [scoutI, scoutII, scoutIII]) {
    assert.ok(result.report.prospects.length >= 1 && result.report.prospects.length <= 2);
  }
  assert.equal(scoutI.report.prospects.length, scoutII.report.prospects.length);
  assert.equal(scoutII.report.prospects.length, scoutIII.report.prospects.length);
  assert.deepEqual(scoutI.report.potentialQualityOdds, {
    standard: 0.7, promising: 0.25, prodigy: 0.05
  });
  assert.deepEqual(scoutII.report.potentialQualityOdds, {
    standard: 0.55, promising: 0.35, prodigy: 0.1
  });
  assert.deepEqual(scoutIII.report.potentialQualityOdds, {
    standard: 0.45, promising: 0.4, prodigy: 0.15
  });
  assert.equal(prospectI.scoutRangeWidth, 30);
  assert.equal(prospectII.scoutRangeWidth, 20);
  assert.equal(prospectIII.scoutRangeWidth, 15);
  for (const [report, expectedWidth] of [[scoutI.report, 30], [scoutII.report, 20], [scoutIII.report, 15]]) {
    for (const prospect of report.prospects) {
      assert.ok(prospect.potentialMax - prospect.potentialMin <= expectedWidth);
      assert.equal(prospect.potentialMin,
        Math.max(prospect.rating, prospect.potential - Math.floor(expectedWidth / 2)));
      assert.equal(prospect.potentialMax,
        Math.min(99, prospect.potential + Math.ceil(expectedWidth / 2)));
    }
  }
  assert.ok(rangeWidth(prospectIII) <= rangeWidth(prospectII));
  assert.ok(rangeWidth(prospectII) <= rangeWidth(prospectI));
  assert.equal(prospectI.ratingRangeWidth, 15);
  assert.equal(prospectII.ratingRangeWidth, 10);
  assert.equal(prospectIII.ratingRangeWidth, 5);
  for (const prospect of [prospectI, prospectII, prospectIII]) {
    assert.ok(prospect.ratingMax - prospect.ratingMin <= prospect.ratingRangeWidth);
  }
  assert.equal(scoutIII.report.prospects[0].scoutTier, "best");

  const coached = getReport("best", "best");
  const coachedProspect = coached.report.prospects[0];
  assert.equal(coachedProspect.coachBonus, 3);
  assert.equal(coachedProspect.potential, Math.min(99, scoutIII.report.prospects[0].potential + 3));
  assert.equal(coachedProspect.potentialMin, Math.max(coachedProspect.rating, coachedProspect.potential - 7));
  assert.equal(academySystem.view(coached.env.hub, coached.env.engine, coached.env.state)
    .reports[0].prospects[0].potential, undefined);
  assert.equal(academySystem.view(coached.env.hub, coached.env.engine, coached.env.state)
    .reports[0].prospects[0].potentialBase, undefined);
});

test("academy monthly rent uses the Engineer discount and records unpaid rent", () => {
  const env = environment({ budget: 5000000 });
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  env.state.staff = [{ role: "engineer", tier: "best" }];
  assert.equal(academySystem.view(env.hub, env.engine, env.state).monthlyRent, 1800);

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  assert.equal(env.state.teams[0].budget, 4798200);
  assert.equal(env.state.ledger[1].amount, -1800);
  assert.equal(env.state.ledger[1].note, "Youth Academy rent and upkeep");

  const arrearsEnv = environment({ budget: 200000 });
  academySystem.buyOrUpgrade(arrearsEnv.hub, arrearsEnv.engine, arrearsEnv.state, "buy");
  arrearsEnv.state.currentDate = "2026-10-01";
  arrearsEnv.engine.advance(arrearsEnv.state);
  assert.equal(arrearsEnv.hub.data(arrearsEnv.state).youthAcademy.rentArrears, 3000);
  arrearsEnv.state.teams[0].budget = 6000;
  arrearsEnv.state.currentDate = "2026-11-01";
  arrearsEnv.engine.advance(arrearsEnv.state);
  assert.equal(arrearsEnv.state.teams[0].budget, 0);
  assert.equal(arrearsEnv.hub.data(arrearsEnv.state).youthAcademy.rentArrears, 0);
  assert.equal(arrearsEnv.state.ledger[1].amount, -6000);
});

test("existing Academy saves migrate facility spend into monthly rent", () => {
  const env = environment();
  env.hub.data(env.state).youthAcademy = {
    schemaVersion: 1,
    tier: 2,
    assignments: [],
    reports: [],
    youthIds: [],
    nextScoutId: 1,
    nextReportId: 1,
    nextProspectId: 1
  };
  const current = academySystem.view(env.hub, env.engine, env.state);
  assert.equal(current.paid, 1500000);
  assert.equal(current.monthlyRent, 22500);

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  assert.equal(env.state.ledger[0].amount, -22500);
  assert.equal(env.state.ledger[0].note, "Youth Academy rent and upkeep");
});

test("the country picker covers all game countries and maps each country to one region", () => {
  assert.equal(countryRegions.COUNTRIES.length, 204);
  assert.equal(new Set(countryRegions.COUNTRIES).size, 204);
  for (const country of countryRegions.COUNTRIES) {
    assert.ok(["eu", "na", "sam", "oce", "mena", "apac", "ssa"].includes(countryRegions.regionForCountry(country)));
  }
  assert.equal(countryRegions.regionForCountry("United States"), "na");
  assert.equal(countryRegions.regionForCountry("Brazil"), "sam");
  assert.equal(countryRegions.regionForCountry("Australia"), "oce");
  assert.equal(countryRegions.regionForCountry("Saudi Arabia"), "mena");
  assert.equal(countryRegions.regionForCountry("Japan"), "apac");
  assert.equal(countryRegions.regionForCountry("South Africa"), "ssa");
  assert.equal(countryRegions.regionForCountry("France"), "eu");
  assert.equal(countryRegions.regionForCountry("Not a country"), null);
});

test("all seven regions are available and Any playstyle searches existing styles", () => {
  const env = environment();
  addScouts(env, 3);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");

  for (let index = 0; index < REGIONS.length; index++) {
    const assignedOn = new Date(Date.UTC(2026, 8 + index * 2, 1)).toISOString().slice(0, 10);
    const completesOn = new Date(Date.UTC(2026, 10 + index * 2, 1)).toISOString().slice(0, 10);
    env.state.currentDate = assignedOn;
    const scoutId = index % 3 + 1;
    const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
      region: REGIONS[index], playstyle: "any", scoutId, durationMonths: 2
    });
    assert.equal(assigned.ok, true);
    env.state.currentDate = completesOn;
    env.engine.advance(env.state);
    assert.equal(env.handlers.academy({
      op: "unassign", assignmentId: assigned.assignment.id
    }, env.state).rlc.ok, false);
  }
  assert.deepEqual(academySystem.view(env.hub, env.engine, env.state).regions.map((item) => item.id), REGIONS);

  const reports = env.hub.data(env.state).youthAcademy.reports;
  assert.equal(reports.length, REGIONS.length);
  for (const report of reports) {
    assert.ok(report.prospects.every((prospect) => academySystem.STYLE_IDS.includes(prospect.style)));
  }
});

test("prospects enter the academy roster without contracts before receiving a sub contract", () => {
  const env = environment();
  addScouts(env, 1);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "na", playstyle: "bruiser", scoutId: 1, durationMonths: 2
  });
  env.state.currentDate = "2026-11-01";
  env.engine.advance(env.state);

  const report = env.hub.data(env.state).youthAcademy.reports[0];
  const prospect = report.prospects[0];
  const academyEntry = academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: report.id, prospectId: prospect.id
  });
  assert.equal(academyEntry.ok, true);
  assert.equal(env.state.players.length, 0);
  assert.deepEqual(env.state.teams[0].playerIds, []);
  assert.equal(env.hub.data(env.state).youthAcademy.academyProspects.length, 1);
  assert.equal(env.hub.data(env.state).youthAcademy.academyProspects[0].rating,
    prospect.rating);
  assert.equal(prospect.status, "academy");

  env.state.teams[0].wageBudget = -1;
  const negativeRoom = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: prospect.id
  });
  assert.equal(negativeRoom.ok, false);
  assert.match(negativeRoom.error, /weekly wage budget room/);
  assert.equal(env.state.players.length, 0);

  env.state.teams[0].wageBudget = 99;
  const insufficientRoom = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: prospect.id
  });
  assert.equal(insufficientRoom.ok, false);
  assert.equal(env.state.players.length, 0);

  env.state.teams[0].wageBudget = 100;
  const signed = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: prospect.id,
    role: "sub"
  });
  assert.equal(signed.ok, true);
  assert.equal(signed.player.wage, 100);
  assert.equal(signed.player.role, "sub");
  assert.equal(signed.player.contractSeasons, 2);
  assert.equal(env.state.players[0].squadRole, "sub");
  assert.equal(env.state.players[0].age, 15);
  assert.deepEqual(env.state.teams[0].playerIds, [signed.player.id]);
  assert.equal(env.state.hubPlusData["youth-academy"].youthAcademy.youthIds.length, 1);
  assert.ok(prospect.styleProfile.main === prospect.style ||
    prospect.styleProfile.extra.includes(prospect.style));
  const snapshot = {
    playstyles: {
      [signed.player.id]: { main: "trickster", plus: false, extra: [] },
      other: { main: "technical", plus: false, extra: [] }
    }
  };
  env.snapshotHandlers[0](snapshot, env.state);
  assert.equal(env.state.playstyles[signed.player.id].main, prospect.styleProfile.main);
  assert.equal(env.state.playstyles[signed.player.id].plus, prospect.styleProfile.plus);
  assert.deepEqual(env.state.playstyles[signed.player.id].extra, prospect.styleProfile.extra);
  assert.equal(snapshot.playstyles[signed.player.id].main, prospect.styleProfile.main);
  assert.equal(snapshot.playstyles[signed.player.id].plus, prospect.styleProfile.plus);
  assert.deepEqual(snapshot.playstyles[signed.player.id].extra, prospect.styleProfile.extra);
  assert.equal(snapshot.playstyles.other.main, "technical");
});

test("starter promotion pays 200 per week and clears the native sub role", () => {
  const env = environment({ wageBudget: 200 });
  const academy = academySystem.academyData(env.hub, env.state);
  academy.academyProspects.push({
    id: 1,
    reportId: 1,
    name: "Starter Prospect",
    age: 17,
    rating: 60,
    ratingExact: 60,
    potentialBase: 80,
    potential: 80,
    nation: "France",
    style: "bruiser",
    status: "academy"
  });

  const signed = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: 1,
    role: "starter"
  });
  assert.equal(signed.ok, true);
  assert.equal(signed.player.role, "starter");
  assert.equal(signed.player.wage, 200);
  assert.equal(signed.player.contractSeasons, 2);
  assert.equal("squadRole" in env.state.players[0], false);
});

test("contract promotion rejects unsupported roles without changing the prospect", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.academyProspects.push({
    id: 1,
    reportId: 1,
    name: "Youth Prospect",
    age: 17,
    rating: 60,
    ratingExact: 60,
    potentialBase: 80,
    potential: 80,
    nation: "France",
    style: "bruiser",
    status: "academy"
  });

  const result = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: 1,
    role: "rotation"
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /starter or sub/);
  assert.equal(env.state.players.length, 0);
  assert.equal(academy.academyProspects.length, 1);
});

test("contract promotion fails clearly when the game cannot set squad roles", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.academyProspects.push({
    id: 1,
    reportId: 1,
    name: "Youth Prospect",
    age: 17,
    rating: 60,
    ratingExact: 60,
    potentialBase: 80,
    potential: 80,
    nation: "France",
    style: "bruiser",
    status: "academy"
  });
  delete env.engine.setSquadRole;

  const result = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: 1,
    role: "sub"
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /squad-role contract support is unavailable/i);
  assert.equal(env.state.players.length, 0);
  assert.equal(academy.academyProspects.length, 1);
});

test("renewing a signed Academy player's main-squad contract reclassifies them as non-youth", () => {
  const options = { renewYouthContract: false };
  const env = environment(options);
  let player;
  options.simulateAdvance = () => {
    if (options.renewYouthContract) {
      player.contractSeasons = 2;
      options.renewYouthContract = false;
    }
    return { ok: true };
  };
  player = addSignedYouthPlayer(env);
  const academy = academySystem.academyData(env.hub, env.state);

  env.engine.advance(env.state);
  player.contractSeasons = 1;
  env.engine.advance(env.state);
  assert.equal(player.youthAcademy, true);

  player.youthAcademyLoanListed = true;
  academy.loanOffers.push({ id: 1, playerId: player.id });
  options.renewYouthContract = true;
  env.engine.advance(env.state);

  assert.equal(player.youthAcademy, false);
  assert.equal(player.youthAcademyLoanListed, false);
  assert.deepEqual(academy.loanOffers, []);
  assert.equal(academySystem.view(env.hub, env.engine, env.state).players
    .some((item) => item.id === player.id), false);
});

test("academy prospects age only when a new season starts", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.tier = 1;
  academy.academyProspects = [{
    id: 1, name: "Academy Prospect", age: 15, status: "academy"
  }];
  academy.developmentProgress = [{ prospectId: 1, age: 15 }];
  env.state.players.push({ id: 2, age: 15, retired: false });

  env.state.holdSeason = true;
  assert.equal(env.engine.startNextSeason(env.state).ok, false);
  assert.equal(academy.academyProspects[0].age, 15);

  env.state.holdSeason = false;
  assert.equal(env.engine.startNextSeason(env.state).ok, true);
  assert.equal(academy.academyProspects[0].age, 16);
  assert.equal(academy.developmentProgress[0].age, 16);
  assert.equal(env.state.players[0].age, 16);
});

test("successful season rollover removes report prospects not enrolled in the Academy", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.reports = [
    {
      id: 1,
      prospects: [
        { id: 1, status: "academy" },
        { id: 2, status: "available" },
        { id: 3, status: "passed" }
      ]
    },
    {
      id: 2,
      prospects: [
        { id: 4, status: "signed" },
        { id: 5, status: "available" }
      ]
    },
    { id: 3, prospects: [{ id: 6, status: "passed" }] }
  ];

  env.state.holdSeason = true;
  assert.equal(env.engine.startNextSeason(env.state).ok, false);
  assert.equal(academy.reports[0].prospects.length, 3);

  env.state.holdSeason = false;
  assert.equal(env.engine.startNextSeason(env.state).ok, true);
  assert.deepEqual(academy.reports.map((report) => report.id), [1, 2]);
  assert.deepEqual(academy.reports[0].prospects.map((prospect) => prospect.id), [1]);
  assert.deepEqual(academy.reports[1].prospects.map((prospect) => prospect.id), [4]);
});

test("academy coach makes weekly probabilistic rating gains only while players remain in the academy", () => {
  const env = environment();
  env.state.staff = [
    { id: 1, role: "scout", tier: "best", name: "Scout" },
    { id: 2, role: "youth_coach", tier: "mid", name: "Coach" }
  ];
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "eu", playstyle: "bruiser", scoutId: 1, durationMonths: 4
  });
  env.state.currentDate = "2027-01-01";
  env.engine.advance(env.state);

  const report = env.hub.data(env.state).youthAcademy.reports[0];
  const prospect = report.prospects[0];
  const originalRating = prospect.rating;
  academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: report.id, prospectId: prospect.id
  });

  env.state.currentDate = "2026-12-01";
  env.engine.advance(env.state);
  const academyProspect = env.hub.data(env.state).youthAcademy.academyProspects[0];
  assert.equal(academyProspect.scoutName, report.scoutName);
  assert.equal(academyProspect.region, report.region);
  assert.equal(academyProspect.age, 15);
  const gain = academyProspect.ratingExact - originalRating;
  assert.ok(gain >= 0 && gain <= academyProspect.potential - originalRating);
  assert.ok(Math.abs(gain / 0.26 - Math.round(gain / 0.26)) < 1e-8);
  assert.equal(academyProspect.rating, Math.round(academyProspect.ratingExact));

  const signed = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: prospect.id
  });
  assert.equal(signed.ok, true);
  const signedRating = env.state.players[0].rating;

  env.state.currentDate = "2027-01-01";
  env.engine.advance(env.state);
  assert.equal(env.state.players[0].rating, signedRating);
  assert.equal(env.hub.data(env.state).youthAcademy.academyProspects.length, 0);
});

test("weekly academy-coach growth follows each tier's chance and increase", () => {
  function growthFor(coachTier) {
    const env = environment();
    const academy = academySystem.academyData(env.hub, env.state);
    academy.randomSeed = "00000000000000000000000000000001";
    academy.academyProspects = Array.from({ length: 400 }, (_unused, index) => ({
      id: index + 1, name: "Prospect " + index, age: 15, status: "academy",
      rating: 50, ratingExact: 50, potential: 99
    }));
    env.state.staff = [{ role: "youth_coach", tier: coachTier }];
    academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
    academy.developmentMonth = "2026-09";
    academy.developmentLastDate = "2026-09-01";
    for (let day = 2; day <= 8; day++) {
      env.state.currentDate = "2026-09-" + String(day).padStart(2, "0");
      academySystem.tickYouthDevelopment(env.hub, env.state);
    }
    return {
      prospects: academy.academyProspects,
      progress: academy.developmentProgress
    };
  }

  const tierI = growthFor("bad");
  const tierII = growthFor("mid");
  const tierIII = growthFor("best");
  const countGrowth = (academy) =>
    academy.prospects.filter((prospect) => prospect.ratingExact > 50).length;
  assert.ok(countGrowth(tierI) >= 80 && countGrowth(tierI) <= 125);
  assert.ok(countGrowth(tierII) >= 120 && countGrowth(tierII) <= 170);
  assert.ok(countGrowth(tierIII) >= 160 && countGrowth(tierIII) <= 210);
  for (const academy of [tierI, tierII, tierIII]) {
    const progressById = new Map(academy.progress.map((entry) => [entry.prospectId, entry]));
    assert.ok(academy.prospects.some((prospect) =>
      progressById.get(prospect.id).successfulRolls >= 2));
    for (const prospect of academy.prospects) {
      const progress = progressById.get(prospect.id);
      assert.equal(progress.age, 15);
      assert.equal(progress.successfulRollsComplete, true);
      assert.ok(Math.abs((prospect.ratingExact - 50) - progress.successfulRolls * 0.26) < 1e-8);
    }
  }
});

test("youth coach growth weeks require at least one enrolled prospect", () => {
  function weeksFor(roster, untilDate) {
    const env = environment();
    const academy = academySystem.academyData(env.hub, env.state);
    academy.randomSeed = "00000000000000000000000000000001";
    academy.academyProspects = roster;
    env.state.staff = [{ role: "youth_coach", tier: "bad" }];
    academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
    academy.developmentMonth = "2026-09";
    academy.developmentLastDate = "2026-09-01";
    env.state.currentDate = untilDate;
    return academySystem.tickYouthDevelopment(env.hub, env.state);
  }
  const prospect = (id, status) => ({
    id, name: "Prospect " + id, age: 15, status,
    rating: 50, ratingExact: 50, potential: 99
  });

  // An empty academy roster pays no growth weeks: nobody to develop.
  assert.equal(weeksFor([], "2026-09-08"), 0);
  // A roster whose prospects are all signed pays nothing either.
  assert.equal(weeksFor([prospect(1, "signed")], "2026-09-08"), 0);
  // One enrolled prospect: the week counts.
  assert.equal(weeksFor([prospect(1, "academy")], "2026-09-08"), 1);
  // Catch-up weeks still count while a prospect is enrolled.
  assert.equal(weeksFor([prospect(1, "academy")], "2026-09-22"), 3);
});

test("Academy growth works without a Coach, stops at potential, and handles old records", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.randomSeed = "00000000000000000000000000000001";
  academy.academyProspects = Array.from({ length: 400 }, (_unused, index) => ({
    id: index + 1,
    name: "Near-cap prospect " + index,
    status: "academy",
    rating: 50,
    ratingExact: 50,
    potential: 50.01
  }));
  academy.academyProspects.push({
    id: 401, name: "Legacy prospect", status: "academy", rating: 50, ratingExact: 50
  });
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academy.developmentMonth = "2026-09";
  academy.developmentLastDate = "2026-09-01";
  env.state.currentDate = "2026-09-08";

  academySystem.tickYouthDevelopment(env.hub, env.state);

  assert.ok(academy.academyProspects.slice(0, 400)
    .every((prospect) => prospect.ratingExact <= prospect.potential));
  assert.ok(academy.academyProspects.slice(0, 400)
    .some((prospect) => prospect.ratingExact === prospect.potential));
  assert.equal(academy.academyProspects[400].ratingExact, 50);
  assert.ok(academy.academyProspects.slice(0, 400)
    .some((prospect) => prospect.ratingExact > 50));
});

test("monthly Academy development reports list actual rating gains and create inbox mail", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.tier = 1;
  academy.academyProspects = [{
    id: 1, name: "Academy Prospect", age: 15, status: "academy",
    rating: 50, ratingExact: 50, potential: 99
  }];
  academy.developmentProgress = [{
    prospectId: 1,
    name: "Academy Prospect",
    startingRating: 50,
    currentRating: 50,
    ratingGain: 0,
    successfulRolls: 0,
    successfulRollsComplete: true
  }];
  academy.developmentMonth = "2026-09";
  academy.developmentLastDate = "2026-09-01";
  env.state.staff = [{ role: "youth_coach", tier: "best" }];
  env.state.currentDate = "2026-10-01";

  academySystem.tickYouthDevelopment(env.hub, env.state);

  const report = academy.developmentReports[0];
  assert.equal(report.month, "2026-09");
  assert.equal(report.prospects[0].name, "Academy Prospect");
  assert.equal(report.prospects[0].age, academy.academyProspects[0].age);
  assert.equal(report.prospects[0].startingRating, 50);
  assert.equal(report.prospects[0].currentRating, academy.academyProspects[0].ratingExact);
  assert.ok(Math.abs(report.prospects[0].ratingGain -
    (report.prospects[0].currentRating - 50)) < 1e-8);
  assert.ok(Number.isInteger(report.prospects[0].successfulRolls));
  assert.ok(Math.abs(report.prospects[0].ratingGain -
    report.prospects[0].successfulRolls * 0.26) < 1e-8);
  assert.equal(env.state.inbox[0].data.rlcYouthDevelopmentReport, report.id);
  assert.match(env.state.inbox[0].title, /2026-09/);
});

test("players signed to a main-squad contract are excluded from future Academy development reports", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.tier = 1;
  academy.academyProspects = [
    {
      id: 1, reportId: 1, name: "Signed Prospect", age: 17, rating: 50, ratingExact: 50,
      potentialBase: 70, potential: 70, potentialMin: 70, potentialMax: 70,
      nation: "France", style: "bruiser", signedDate: env.state.currentDate, status: "academy"
    },
    {
      id: 2, reportId: 1, name: "Remaining Prospect", age: 16, rating: 52, ratingExact: 52,
      potentialBase: 75, potential: 75, potentialMin: 75, potentialMax: 75,
      nation: "France", style: "bruiser", signedDate: env.state.currentDate, status: "academy"
    }
  ];
  academy.developmentProgress = [
    { prospectId: 1, name: "Signed Prospect", startingRating: 50, currentRating: 50, ratingGain: 0 },
    { prospectId: 2, name: "Remaining Prospect", startingRating: 52, currentRating: 52, ratingGain: 0 }
  ];
  academy.developmentMonth = "2026-09";
  academy.developmentLastDate = "2026-09-01";

  const signed = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: 1
  });
  assert.equal(signed.ok, true);
  assert.deepEqual(academy.developmentProgress.map((entry) => entry.prospectId), [2]);
  academy.developmentProgress.push({
    prospectId: 1, name: "Signed Prospect", startingRating: 50, currentRating: 50, ratingGain: 0
  });

  env.state.currentDate = "2026-10-01";
  academySystem.tickYouthDevelopment(env.hub, env.state);

  assert.equal(academy.developmentReports.length, 1);
  assert.deepEqual(academy.developmentReports[0].prospects.map((entry) => entry.name), [
    "Remaining Prospect"
  ]);
});

test("Youth Coach weekly growth changes by three-year age bands and stops at tier floors", () => {
  const expected = [
    { age: 15, values: [[0.10, 0.25], [0.20, 0.25], [0.30, 0.25]] },
    { age: 17, values: [[0.10, 0.25], [0.20, 0.25], [0.30, 0.25]] },
    { age: 18, values: [[0.05, 0.20], [0.15, 0.20], [0.25, 0.20]] },
    { age: 20, values: [[0.05, 0.20], [0.15, 0.20], [0.25, 0.20]] },
    { age: 21, values: [[0.05, 0.15], [0.10, 0.15], [0.20, 0.15]] },
    { age: 24, values: [[0.05, 0.10], [0.10, 0.10], [0.15, 0.10]] },
    { age: 27, values: [[0.05, 0.05], [0.10, 0.05], [0.15, 0.05]] },
    { age: 30, values: [[0.05, 0.05], [0.10, 0.05], [0.15, 0.05]] }
  ];
  const tiers = ["bad", "mid", "best"];

  for (const row of expected) {
    row.values.forEach(([chance, amount], index) => {
      assert.deepEqual(
        academySystem.youthCoachGrowthForAge(tiers[index], row.age),
        { chance, amount }
      );
    });
  }
});

test("Academy level bonuses stack with age-banded Coach bonuses", () => {
  assert.deepEqual(academySystem.academyGrowthForLevel(1, 15, null), {
    chance: 0.155, amount: 0.01, retryChance: 0
  });
  assert.deepEqual(academySystem.academyGrowthForLevel(10, 15, "best"), {
    chance: 0.5, amount: 0.35, retryChance: 1
  });
  assert.deepEqual(academySystem.academyGrowthForLevel(10, 18, "best"), {
    chance: 0.45, amount: 0.3, retryChance: 1
  });
  assert.deepEqual(academySystem.academyGrowthForLevel(10, 21, "best"), {
    chance: 0.4, amount: 0.25, retryChance: 1
  });
});

test("Level 9 retries failed rolls 20% of the time and Level 10 always retries", () => {
  function succeeds(sequence, chance, retryChance) {
    let index = 0;
    const result = academySystem.developmentRollSucceeds(
      () => sequence[index++], chance, retryChance
    );
    return { result, rolls: index };
  }

  assert.deepEqual(succeeds([0.9, 0.5], 0.5, 0.2), { result: false, rolls: 2 });
  assert.deepEqual(succeeds([0.9, 0.1, 0.4], 0.5, 0.2), { result: true, rolls: 3 });
  assert.deepEqual(succeeds([0.9, 0.7], 0.5, 1), { result: false, rolls: 2 });
  assert.deepEqual(succeeds([0.9, 0.4], 0.5, 1), { result: true, rolls: 2 });
});

test("legacy Academy development progress keeps its unknown roll count safe", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.tier = 1;
  academy.academyProspects = [{
    id: 1, name: "Legacy Prospect", status: "academy", rating: 50, ratingExact: 50, potential: 99
  }];
  academy.developmentProgress = [{
    prospectId: 1,
    name: "Legacy Prospect",
    startingRating: 50,
    currentRating: 50,
    ratingGain: 0
  }];
  academy.developmentMonth = "2026-09";
  academy.developmentLastDate = "2026-09-01";
  env.state.staff = [{ role: "youth_coach", tier: "best" }];
  env.state.currentDate = "2026-10-01";

  academySystem.tickYouthDevelopment(env.hub, env.state);

  const entry = academy.developmentReports[0].prospects[0];
  assert.ok(Number.isInteger(entry.successfulRolls));
  assert.equal(entry.successfulRollsComplete, false);
});

test("signing a youth contract removes it from the academy roster and frees academy capacity", () => {
  const env = environment();
  addScouts(env, 1);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "eu", playstyle: "bruiser", scoutId: 1, durationMonths: 4
  });
  env.state.currentDate = "2027-01-01";
  env.engine.advance(env.state);

  const report = env.hub.data(env.state).youthAcademy.reports[0];
  const prospect = report.prospects[0];
  academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: report.id, prospectId: prospect.id
  });
  assert.equal(academySystem.view(env.hub, env.engine, env.state).placesUsed, 1);
  const academyProspect = env.hub.data(env.state).youthAcademy.academyProspects[0];
  academyProspect.age = 18;

  assert.equal(academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: prospect.id
  }).ok, true);
  const player = env.state.players[0];
  assert.equal(player.age, 18);
  assert.equal(player.home, "eu");
  assert.equal(player.potentialBase, prospect.potentialBase);
  assert.equal(player.trainSeeded, false);
  assert.equal(player.formLossCarry, 0);
  assert.deepEqual(player.duels, []);
  assert.equal(env.hub.data(env.state).youthAcademy.academyProspects.length, 0);
  assert.equal(academySystem.view(env.hub, env.engine, env.state).placesUsed, 0);
  assert.equal(prospect.status, "signed");
});

test("academy roster shows prospect origin, recovers legacy data, and removal frees its place", () => {
  const env = environment();
  addScouts(env, 1);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "eu", playstyle: "bruiser", scoutId: 1, durationMonths: 4
  });
  env.state.currentDate = "2027-01-01";
  env.engine.advance(env.state);

  const report = env.hub.data(env.state).youthAcademy.reports[0];
  const prospect = report.prospects[0];
  assert.equal(academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: report.id, prospectId: prospect.id
  }).ok, true);
  let snapshot = academySystem.view(env.hub, env.engine, env.state);
  assert.equal(snapshot.placesUsed, 1);
  assert.equal(snapshot.academyProspects[0].scoutName, report.scoutName);
  assert.equal(snapshot.academyProspects[0].regionName, "EU");
  assert.equal(snapshot.academyProspects[0].nation, prospect.nation);

  const savedProspect = env.hub.data(env.state).youthAcademy.academyProspects[0];
  delete savedProspect.scoutName;
  delete savedProspect.region;
  snapshot = academySystem.view(env.hub, env.engine, env.state);
  assert.equal(snapshot.academyProspects[0].scoutName, report.scoutName);
  assert.equal(snapshot.academyProspects[0].regionName, "EU");

  assert.equal(academySystem.removeAcademyProspect(env.hub, env.engine, env.state, {
    academyProspectId: prospect.id
  }).ok, true);
  assert.equal(env.hub.data(env.state).youthAcademy.academyProspects.length, 0);
  assert.equal(academySystem.view(env.hub, env.engine, env.state).placesUsed, 0);
  assert.equal(prospect.status, "removed");
});

test("passing a prospect preserves its report history and marks it passed", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.reports.push({
    id: 1,
    prospects: [{ id: 1, name: "Prospect", rating: 50, status: "available" }]
  });

  assert.deepEqual(academySystem.passProspect(env.hub, env.engine, env.state, {
    reportId: 1, prospectId: 1
  }), { ok: true });
  assert.equal(academy.reports.length, 1);
  assert.equal(academy.reports[0].prospects[0].status, "passed");
});

test("all six scouted playstyles map to an existing full bot profile", () => {
  for (const style of academySystem.STYLE_IDS) {
    const env = environment();
    addScouts(env, 1);
    academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
    assert.equal(academySystem.assignScout(env.hub, env.engine, env.state, {
      region: "eu", playstyle: style, scoutId: 1
    }).ok, true);

    env.state.currentDate = "2026-11-01";
    env.engine.advance(env.state);
    const report = env.hub.data(env.state).youthAcademy.reports[0];
    assert.ok(report.prospects.every((prospect) =>
      prospect.style === style &&
      prospect.styleProfile.botId &&
      (prospect.styleProfile.main === style || prospect.styleProfile.extra.includes(style))));
  }
});

test("youth players with one contract season cannot be listed or offered", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  const player = addSignedYouthPlayer(env);
  player.contractSeasons = 1;

  const listed = env.handlers.academy({
    op: "loan-list", playerId: player.id
  }, env.state).rlc;
  assert.equal(listed.ok, false);
  assert.match(listed.error, /one or fewer contract seasons/);

  player.contractSeasons = 2;
  assert.equal(env.handlers.academy({
    op: "loan-list", playerId: player.id
  }, env.state).rlc.ok, true);
  player.contractSeasons = 1;
  env.engine.advance(env.state);
  assert.equal(env.hub.data(env.state).youthAcademy.loanOffers.length, 0);
});

test("new loan offers use 10-50 fixtures in steps of five and do not regenerate after being declined", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  let windowKind = "summer";
  env.engine.transferWindow = () => ({ open: true, kind: windowKind });
  const player = addSignedYouthPlayer(env);
  assert.equal(env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state).rlc.ok, true);

  env.engine.advance(env.state);
  const academy = env.hub.data(env.state).youthAcademy;
  assert.equal(academy.loanOffers.length, 1);
  assertNewLoanLength(academy.loanOffers[0].fixtures);
  const offerId = academy.loanOffers[0].id;
  assert.equal(env.handlers.academy({
    op: "loan-decline", loanOfferId: offerId
  }, env.state).rlc.ok, true);
  env.engine.advance(env.state);
  assert.equal(academy.loanOffers.length, 0);

  windowKind = "winter";
  env.engine.advance(env.state);
  assert.equal(academy.loanOffers.length, 1);
  assertNewLoanLength(academy.loanOffers[0].fixtures);
});

test("Youth Academy acceptance respects non-youth loans in the shared manager capacity", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  env.state.hubPlusData = {
    "staff-rework": {
      nonYouthLoans: [
        { id: 1, parentTeamId: 1, status: "active" },
        { id: 2, parentTeamId: 1, status: "active" }
      ]
    }
  };
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  env.engine.advance(env.state);

  const academy = env.hub.data(env.state).youthAcademy;
  assert.equal(academy.loanOffers.length, 1);
  const result = env.handlers.academy({
    op: "loan-accept", loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(result.ok, false);
  assert.match(result.error, /active-loan capacity/);
});

test("Youth Academy acceptance respects roster places reserved by non-youth loans", () => {
  const env = environment();
  const parent = env.state.teams[0];
  const player = addSignedYouthPlayer(env);
  parent.playerIds.push(901, 902, 903, 904, 905, 906);
  const host = { id: 2, name: "Host Club", region: "eu", playerIds: [900] };
  env.state.teams.push(host);
  env.state.players.push({
    id: 900,
    teamId: host.id,
    home: "eu",
    retired: false
  });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.state.hubPlusData = {
    "staff-rework": {
      nonYouthLoans: [{
        id: 1,
        playerId: 900,
        parentTeamId: parent.id,
        hostTeamId: host.id,
        status: "active"
      }]
    }
  };
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });

  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  env.engine.advance(env.state);
  const academy = env.hub.data(env.state).youthAcademy;
  assert.equal(academy.loanOffers.length, 1);

  const result = env.handlers.academy({
    op: "loan-accept",
    loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(result.ok, false);
  assert.match(result.error, /roster and reserved loan-return places/);
  assert.equal(parent.playerIds.includes(player.id), true);
  assert.equal(host.playerIds.includes(player.id), false);
});

test("loan offers are capped by the host club's best-case fixtures remaining this season", () => {
  const env = environment();
  const host = { id: 2, name: "Host Club", region: "na", playerIds: [] };
  env.state.teams.push(host);
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  const player = addSignedYouthPlayer(env);
  env.state.fixtures = Array.from({ length: 13 }, (_unused, index) => ({
    id: "host-played-" + index,
    season: 1,
    date: "2026-10-01",
    homeId: host.id,
    awayId: 99,
    played: true
  }));
  env.state.uxMajors = {
    events: [{
      id: 77,
      season: 1,
      swiss: true,
      sw: [{ key: "A", sw: { rec: { [host.id]: { w: 2, l: 3 } } } }]
    }]
  };
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);

  env.engine.advance(env.state);

  const offers = env.hub.data(env.state).youthAcademy.loanOffers;
  assert.equal(offers.length, 1);
  assert.ok(offers[0].fixtures <= 45);
  assertNewLoanLength(offers[0].fixtures);
});

test("completed events reduce the offer estimate even when prior fixtures are absent", () => {
  const env = environment();
  const host = { id: 2, name: "Host Club", region: "na", playerIds: [] };
  env.state.teams.push(host);
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "winter" });
  env.state.events = Array.from({ length: 5 }, (_unused, index) => ({
    id: index + 1,
    season: 1,
    kind: "open",
    stage: "done",
    startDate: "2026-02-01",
    endDate: "2026-02-07"
  })).concat([
    { id: 6, season: 1, kind: "open", stage: "pending", startDate: "2026-10-01", endDate: "2026-10-07" },
    { id: 7, season: 1, kind: "major", stage: "pending", startDate: "2026-11-01", endDate: "2026-11-07" },
    { id: 8, season: 1, kind: "major", stage: "pending", startDate: "2026-12-01", endDate: "2026-12-07" },
    { id: 9, season: 1, kind: "worlds", stage: "pending", startDate: "2026-12-15", endDate: "2026-12-21" }
  ]);
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);

  const offers = env.hub.data(env.state).youthAcademy.loanOffers;
  assert.equal(offers.length, 1);
  assert.ok(offers[0].fixtures <= 25);
  assertNewLoanLength(offers[0].fixtures);
});

test("loan offers are skipped when fewer than ten best-case fixtures remain", () => {
  const env = environment();
  const host = { id: 2, name: "Host Club", region: "na", playerIds: [] };
  env.state.teams.push(host);
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "winter" });
  const player = addSignedYouthPlayer(env);
  env.state.fixtures = Array.from({ length: 55 }, (_unused, index) => ({
    id: "host-played-" + index,
    season: 1,
    date: "2027-06-01",
    homeId: host.id,
    awayId: 99,
    played: true
  }));
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);

  env.engine.advance(env.state);

  assert.equal(env.hub.data(env.state).youthAcademy.loanOffers.length, 0);
});

test("pending loan offers cannot be accepted within seven days of the next season", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  const academy = env.hub.data(env.state).youthAcademy;
  assert.equal(academy.loanOffers.length, 1);
  const offerId = academy.loanOffers[0].id;

  env.state.currentDate = "2027-08-25";
  const result = env.handlers.academy({
    op: "loan-accept", loanOfferId: offerId
  }, env.state).rlc;
  assert.equal(result.ok, false);
  assert.match(result.error, /within seven days of the next season/);
});

test("64-club Modifier saves include the additional Swiss, Play-In, cup, and EWC fixtures", () => {
  const env = environment();
  env.hub.has = (_state, addonId) => addonId === "modifier" || addonId === "ewc";
  const host = { id: 2, name: "Host Club", region: "na", playerIds: [] };
  env.state.teams.push(host);
  for (let id = 3; id <= 65; id++) {
    env.state.teams.push({
      id,
      region: "na",
      playerIds: [id + 1000, id + 2000, id + 3000, id + 4000, id + 5000, id + 6000, id + 7000]
    });
  }
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  env.state.fixtures = Array.from({ length: 86 }, (_unused, index) => ({
    id: "host-played-" + index,
    season: 1,
    date: "2026-10-01",
    homeId: host.id,
    awayId: 99,
    played: true
  }));
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  const academy = env.hub.data(env.state).youthAcademy;
  assert.equal(academy.loanOffers.length, 1);
  academy.loanOffers[0].fixtures = 50;

  const accepted = env.handlers.academy({
    op: "loan-accept", loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(accepted.ok, true);
  assert.equal(accepted.loan.fixturesTotal, 50);
});

test("pending offers from earlier versions retain their original fixture terms", () => {
  for (const fixtures of [3, 5, 7]) {
    const env = environment();
    env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
    env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
    env.engine.transferWindow = () => ({ open: true, kind: "summer" });
    const player = addSignedYouthPlayer(env);
    env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
    env.engine.advance(env.state);

    const academy = env.hub.data(env.state).youthAcademy;
    academy.loanOffers[0].fixtures = fixtures;
    const accepted = env.handlers.academy({
      op: "loan-accept", loanOfferId: academy.loanOffers[0].id
    }, env.state).rlc;

    assert.equal(accepted.ok, true);
    assert.equal(accepted.loan.fixturesTotal, fixtures);
  }
});

test("accepted loans count host fixtures, develop players, and return them at term end", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  const player = addSignedYouthPlayer(env);
  player.morale = 58;
  player.moraleStage = "settled";
  assert.equal(env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state).rlc.ok, true);
  env.engine.advance(env.state);

  const academy = env.hub.data(env.state).youthAcademy;
  const offer = academy.loanOffers[0];
  assert.ok(Number.isInteger(offer.wageSplit.parentPercent));
  assert.equal(offer.wageSplit.parentPercent % 10, 0);
  assert.equal(offer.wageSplit.parentPercent + offer.wageSplit.hostPercent, 100);
  const accepted = env.handlers.academy({
    op: "loan-accept", loanOfferId: offer.id
  }, env.state).rlc;
  assert.equal(accepted.ok, true);
  assert.deepEqual(accepted.loan.wageSplit, offer.wageSplit);
  assertNewLoanLength(accepted.loan.fixturesTotal);
  assert.equal(env.state.teams[0].playerIds.includes(player.id), false);
  assert.equal(env.state.teams[1].playerIds.includes(player.id), true);
  const academyView = academySystem.view(env.hub, env.engine, env.state);
  assert.equal(academyView.rosterSpace, 6);
  assert.equal(academyView.loans[0].parentWeeklyWage,
    Math.round(player.wage * offer.wageSplit.parentPercent / 100));
  assert.equal(env.handlers.academy({
    op: "loan-accept", loanOfferId: -1
  }, env.state).rlc.ok, false);

  for (let fixtureNo = 1; fixtureNo <= accepted.loan.fixturesTotal; fixtureNo++) {
    env.engine.applyUserResult(env.state, {
      id: "host-series-" + fixtureNo,
      homeId: 2,
      awayId: 1,
      homeWins: fixtureNo === 2 || fixtureNo === 3 ? 0 : 1,
      awayWins: fixtureNo === 2 || fixtureNo === 3 ? 1 : 0,
      games: [{ homeLines: fixtureNo === 3 ? [] : [{ id: player.id }], awayLines: [] }]
    });
    if (fixtureNo === 1) assert.equal(accepted.loan.lastDevelopment.chance, 0.3);
    if (fixtureNo === 2 || fixtureNo === 3) assert.equal(accepted.loan.lastDevelopment.chance, 0.15);
    if (fixtureNo === 3) assert.equal("appeared" in accepted.loan.lastDevelopment, false);
    if (fixtureNo < accepted.loan.fixturesTotal) {
      assert.equal(accepted.loan.fixturesRemaining, accepted.loan.fixturesTotal - fixtureNo);
    }
  }

  assert.equal(academy.loans.length, 0);
  assert.equal(academy.loanHistory[0].returnReason, "completed");
  assert.equal(academy.loanHistory[0].lastDevelopment.chance, 0.3);
  assert.ok(player.ratingExact <= player.potential);
  assert.equal(player.morale, 70);
  assert.equal(player.moraleStage, "happy");
  assert.equal(env.state.teams[0].playerIds.includes(player.id), true);
  assert.equal(env.state.teams[1].playerIds.includes(player.id), false);
});

test("completed host fixtures are consolidated into a monthly Loan Manager report", () => {
  const options = {};
  const env = environment(options);
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "mid" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  const player = addSignedYouthPlayer(env);
  player.morale = 20;
  player.moraleStage = "wantsout";
  player.wantsOut = true;
  player.refusing = true;
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  env.engine.advance(env.state);

  const academy = env.hub.data(env.state).youthAcademy;
  const accepted = env.handlers.academy({
    op: "loan-accept", loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(accepted.ok, true);
  const fixture = {
    id: "advance-host-series",
    date: "2026-09-10",
    homeId: 2,
    awayId: 1,
    homeWins: 1,
    awayWins: 0,
    played: false,
    games: [{ homeLines: [{ id: player.id }], awayLines: [] }]
  };
  env.state.fixtures.push(fixture);
  options.simulateAdvance = (save) => {
    const due = save.fixtures.find((item) => item.id === fixture.id);
    due.played = true;
    return { ok: true };
  };

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  assert.equal(accepted.loan.fixturesRemaining, accepted.loan.fixturesTotal - 1);
  const reports = () => env.state.inbox.filter((message) =>
    message.data && message.data.rlcYouthLoanId === accepted.loan.id);
  assert.equal(reports().length, 1);
  assert.match(reports()[0].title, /Loan Manager monthly report: Youth Prospect.*2026-09/);
  assert.match(reports()[0].body, /Host Club completed 1 host-club fixture in 2026-09: 1 win,/);
  assert.match(reports()[0].body, /Tier II: 1 win roll at 40%/);
  assert.match(reports()[0].body, /Weekly wage split \(parent club \/ host club\): \d+% \/ \d+%/);
  assert.doesNotMatch(reports()[0].body, /appearance/i);
  assert.match(reports()[0].body, /Rating: 60\.00 to /);

  env.engine.advance(env.state);
  assert.equal(accepted.loan.fixturesRemaining, accepted.loan.fixturesTotal - 1);
  assert.equal(reports().length, 1);
});

test("monthly loan reports are sent even when the host played no fixtures", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "mid" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  env.engine.advance(env.state);

  const academy = env.hub.data(env.state).youthAcademy;
  const accepted = env.handlers.academy({
    op: "loan-accept", loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(accepted.ok, true);

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  const reports = env.state.inbox.filter((message) =>
    message.data && message.data.rlcYouthLoanId === accepted.loan.id);
  assert.equal(reports.length, 1);
  assert.match(reports[0].title, /2026-09/);
  assert.match(reports[0].body, /No host-club fixtures were recorded for 2026-09/);

  env.engine.advance(env.state);
  assert.equal(env.state.inbox.filter((message) =>
    message.data && message.data.rlcYouthLoanId === accepted.loan.id).length, 1);
});

test("completing the agreed loan length sends an immediate final report instead of a monthly report", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "mid" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  env.engine.advance(env.state);

  const academy = env.hub.data(env.state).youthAcademy;
  const accepted = env.handlers.academy({
    op: "loan-accept", loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(accepted.ok, true);
  accepted.loan.fixturesRemaining = 1;

  env.engine.applyUserResult(env.state, {
    id: "final-host-series",
    date: "2026-09-10",
    homeId: 2,
    awayId: 1,
    homeWins: 1,
    awayWins: 0,
    games: [{ homeLines: [{ id: player.id }], awayLines: [] }]
  });

  const reports = () => env.state.inbox.filter((message) =>
    message.data && message.data.rlcYouthLoanId === accepted.loan.id);
  assert.equal(reports().length, 1);
  assert.match(reports()[0].title, /Loan Manager final report: Youth Prospect/);
  assert.equal(reports()[0].data.rlcYouthLoanFinal, true);
  assert.match(reports()[0].body, /loan term is complete/);

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  assert.equal(reports().length, 1);
});

test("aggregate Swiss win-loss totals advance loans with one development roll per result", () => {
  const options = {};
  const env = environment(options);
  env.state.teams.push(
    { id: 2, name: "SSA Host", region: "ssa", playerIds: [] },
    { id: 3, name: "Full Club", region: "ssa", playerIds: [301, 302, 303, 304, 305, 306, 307] }
  );
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "mid" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  env.state.uxMajors = {
    events: [{
      id: 70,
      swiss: true,
      sw: [{ key: "A", sw: { rec: { "2": { w: 0, l: 0 } }, played: [] } }]
    }]
  };
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  env.engine.advance(env.state);

  const academy = env.hub.data(env.state).youthAcademy;
  const accepted = env.handlers.academy({
    op: "loan-accept", loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(accepted.ok, true);

  options.simulateAdvance = (save) => {
    const record = save.uxMajors.events[0].sw[0].sw.rec["2"];
    record.w += 2;
    record.l += 1;
    save.uxMajors.events[0].sw[0].sw.played.push("2-4", "2-5", "2-6");
    return { ok: true };
  };
  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);

  assert.equal(accepted.loan.fixturesRemaining, accepted.loan.fixturesTotal - 3);
  assert.equal(accepted.loan.processedSeries.length, 3);
  assert.equal(accepted.loan.lastDevelopment.outcome, "loss");
  assert.equal(accepted.loan.lastDevelopment.chance, 0.2);
  const reports = () => env.state.inbox.filter((message) =>
    message.data && message.data.rlcYouthLoanId === accepted.loan.id);
  assert.equal(reports().length, 1);
  assert.match(reports()[0].body, /No host-club fixtures were recorded for 2026-09/);

  env.state.currentDate = "2026-11-01";
  env.engine.advance(env.state);
  assert.equal(accepted.loan.processedSeries.length, 3);
  assert.equal(reports().length, 2);
  assert.match(reports()[1].title, /2026-10/);
  assert.match(reports()[1].body, /2 wins, 1 loss\./);
  assert.match(reports()[1].body, /2 win rolls at 40%/);
  assert.doesNotMatch(reports()[1].body, /appearance/i);
});

test("aggregate Swiss processing stops at the remaining loan term", () => {
  const options = {};
  const env = environment(options);
  env.state.teams.push(
    { id: 2, name: "SSA Host", region: "ssa", playerIds: [] },
    { id: 3, name: "Full Club", region: "ssa", playerIds: [301, 302, 303, 304, 305, 306, 307] }
  );
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  env.state.uxMajors = {
    events: [{
      id: 71,
      swiss: true,
      sw: [{ key: "A", sw: { rec: { "2": { w: 0, l: 0 } }, played: [] } }]
    }]
  };
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  env.engine.advance(env.state);

  const academy = env.hub.data(env.state).youthAcademy;
  const accepted = env.handlers.academy({
    op: "loan-accept", loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(accepted.ok, true);
  accepted.loan.fixturesRemaining = 2;

  options.simulateAdvance = (save) => {
    const record = save.uxMajors.events[0].sw[0].sw.rec["2"];
    record.w += 2;
    record.l += 2;
    return { ok: true };
  };
  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);

  assert.equal(accepted.loan.fixturesRemaining, 0);
  assert.equal(accepted.loan.processedSeries.length, 2);
  assert.equal(academy.loans.length, 0);
  const report = env.state.inbox.find((message) =>
    message.data && message.data.rlcYouthLoanId === accepted.loan.id);
  assert.ok(report);
  assert.match(report.body, /No host-club fixtures were recorded for 2026-09/);

  env.state.currentDate = "2026-11-01";
  env.engine.advance(env.state);
  const monthlyReport = env.state.inbox.filter((message) =>
    message.data && message.data.rlcYouthLoanId === accepted.loan.id)[1];
  assert.match(monthlyReport.body,
    /completed 2 host-club fixtures in 2026-10: \d+ wins?, \d+ loss(?:es)?/);
  assert.match(monthlyReport.body, /loan term is complete/);
});

test("higher Loan Manager tiers improve development odds on active loans", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  const manager = { id: 1, role: "loan_manager", tier: "bad" };
  env.state.staff = [manager];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  env.engine.advance(env.state);

  const academy = env.hub.data(env.state).youthAcademy;
  const accepted = env.handlers.academy({
    op: "loan-accept", loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(accepted.ok, true);

  function completeFixture(id, wins, losses, appears) {
    env.engine.applyUserResult(env.state, {
      id,
      homeId: 2,
      awayId: 1,
      homeWins: wins,
      awayWins: losses,
      games: [{ homeLines: appears ? [{ id: player.id }] : [], awayLines: [] }]
    });
    return accepted.loan.lastDevelopment;
  }

  const tierOne = completeFixture("tier-one-win", 1, 0, true);
  assert.equal(tierOne.managerTier, "bad");
  assert.equal(tierOne.chance, 0.3);

  manager.tier = "mid";
  const tierTwo = completeFixture("tier-two-loss", 0, 1, true);
  assert.equal(tierTwo.managerTier, "mid");
  assert.equal(tierTwo.chance, 0.2);

  manager.tier = "best";
  const tierThree = completeFixture("tier-three-loss", 0, 1, false);
  assert.equal(tierThree.managerTier, "best");
  assert.equal(tierThree.chance, 0.25);
});

test("recalling a loan returns the prospect immediately and frees the manager slot", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  env.state.staff = [{ id: 1, role: "loan_manager", tier: "bad" }];
  env.engine.transferWindow = () => ({ open: true, kind: "summer" });
  const player = addSignedYouthPlayer(env);
  env.handlers.academy({ op: "loan-list", playerId: player.id }, env.state);
  env.engine.advance(env.state);
  const academy = env.hub.data(env.state).youthAcademy;
  const accepted = env.handlers.academy({
    op: "loan-accept", loanOfferId: academy.loanOffers[0].id
  }, env.state).rlc;
  assert.equal(accepted.ok, true);

  const recalled = env.handlers.academy({
    op: "loan-recall", loanId: accepted.loan.id
  }, env.state).rlc;
  assert.equal(recalled.ok, true);
  assert.equal(env.state.teams[0].playerIds.includes(player.id), true);
  assert.equal(env.state.teams[1].playerIds.includes(player.id), false);
  assert.equal(academy.loans.length, 0);
  assert.equal(academy.loanHistory[0].returnReason, "recalled");
  assert.equal(player.morale, 70);
  assert.equal(player.moraleStage, "happy");
  assert.equal(player.wantsOut, false);
  assert.equal(player.refusing, false);
});

test("loan-return reservations guard ordinary transfers against roster and import overflow", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  const player = addSignedYouthPlayer(env, { nation: "Philippines" });
  const parent = env.state.teams[0];
  const host = env.state.teams[1];
  parent.playerIds = [];
  host.playerIds.push(player.id);
  player.teamId = host.id;
  const academy = env.hub.data(env.state).youthAcademy;
  academy.loans.push({
    id: 1,
    playerId: player.id,
    parentTeamId: parent.id,
    hostTeamId: host.id,
    fixturesRemaining: 3
  });

  let transferCalls = 0;
  let completeTransfer = (state, incoming, fromTeam, toTeam) => {
    transferCalls++;
    if (fromTeam) fromTeam.playerIds = fromTeam.playerIds.filter((id) => id !== incoming.id);
    if (toTeam) toTeam.playerIds.push(incoming.id);
    incoming.teamId = toTeam ? toTeam.id : -1;
    return true;
  };
  env.hub.get = (_addon, name) => name === "completeTransfer" ? completeTransfer : null;
  env.hub.replace = (_addon, name, wrap) => {
    if (name !== "completeTransfer") return false;
    completeTransfer = wrap(completeTransfer);
    return true;
  };
  academySystem.install(env.hub);

  parent.playerIds = [901, 902, 903, 904, 905, 906];
  const localIncoming = { id: 1001, name: "Local", home: "eu", teamId: -1 };
  env.state.players.push(localIncoming);
  assert.equal(completeTransfer(env.state, localIncoming, null, parent), false);
  assert.equal(transferCalls, 0);

  parent.playerIds = [901, 902, 903, 904, 905];
  const foreignIncoming = { id: 1002, name: "Foreign", home: "apac", teamId: -1 };
  env.state.players.push(foreignIncoming);
  assert.equal(completeTransfer(env.state, foreignIncoming, null, parent), false);
  assert.equal(transferCalls, 0);
  assert.equal(completeTransfer(env.state, localIncoming, null, parent), true);
  assert.equal(transferCalls, 1);
});

test("failed season rollover leaves expiring youth loans untouched", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  const player = addSignedYouthPlayer(env);
  const parent = env.state.teams[0];
  const host = env.state.teams[1];
  parent.playerIds = [];
  host.playerIds.push(player.id);
  player.teamId = host.id;
  player.contractSeasons = 1;
  const academy = env.hub.data(env.state).youthAcademy;
  academy.loans.push({
    id: 1,
    playerId: player.id,
    parentTeamId: parent.id,
    hostTeamId: host.id,
    fixturesRemaining: 3
  });

  env.state.holdSeason = true;
  assert.equal(env.engine.startNextSeason(env.state).ok, false);
  assert.equal(academy.loans.length, 1);
  assert.equal(host.playerIds.includes(player.id), true);

  env.state.holdSeason = false;
  assert.equal(env.engine.startNextSeason(env.state).ok, true);
  assert.equal(academy.loans.length, 0);
  assert.equal(parent.playerIds.includes(player.id), true);
  assert.equal(player.contractSeasons, 1);
});

test("season rollover returns active youth loans even when their contracts are not expiring", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  const player = addSignedYouthPlayer(env);
  const parent = env.state.teams[0];
  const host = env.state.teams[1];
  parent.playerIds = [];
  host.playerIds.push(player.id);
  player.teamId = host.id;
  player.contractSeasons = 3;
  const academy = env.hub.data(env.state).youthAcademy;
  academy.loans.push({
    id: 1,
    playerId: player.id,
    parentTeamId: parent.id,
    hostTeamId: host.id,
    fixturesRemaining: 3,
    startedDate: env.state.currentDate
  });

  assert.equal(env.engine.startNextSeason(env.state).ok, true);
  assert.equal(academy.loans.length, 0);
  assert.equal(parent.playerIds.includes(player.id), true);
  assert.equal(host.playerIds.includes(player.id), false);
  assert.equal(academy.loanHistory[0].returnReason, "season-ending");
});

test("active youth loans are recalled seven days before the next season", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  const player = addSignedYouthPlayer(env);
  const parent = env.state.teams[0];
  const host = env.state.teams[1];
  parent.playerIds = [];
  host.playerIds.push(player.id);
  player.teamId = host.id;
  player.home = "eu";
  const academy = env.hub.data(env.state).youthAcademy;
  academy.loans.push({
    id: 1,
    playerId: player.id,
    parentTeamId: parent.id,
    hostTeamId: host.id,
    fixturesRemaining: 3,
    startedDate: env.state.currentDate
  });

  env.state.currentDate = "2027-08-24";
  env.engine.advance(env.state);
  assert.equal(academy.loans.length, 1);

  env.state.currentDate = "2027-08-25";
  env.engine.advance(env.state);
  assert.equal(academy.loans.length, 0);
  assert.equal(parent.playerIds.includes(player.id), true);
  assert.equal(host.playerIds.includes(player.id), false);
  assert.equal(academy.loanHistory[0].returnReason, "season-ending");
});

test("Youth Academy loan views expose the host region and player's playstyle", () => {
  const env = environment();
  env.state.teams.push({ id: 2, name: "Host Club", region: "na", playerIds: [] });
  const player = addSignedYouthPlayer(env);
  const parent = env.state.teams[0];
  const host = env.state.teams[1];
  parent.playerIds = [];
  host.playerIds.push(player.id);
  player.teamId = host.id;
  const academy = env.hub.data(env.state).youthAcademy;
  academy.loans.push({
    id: 1,
    playerId: player.id,
    parentTeamId: parent.id,
    hostTeamId: host.id,
    fixturesRemaining: 7
  });

  const loanedPlayer = academySystem.view(env.hub, env.engine, env.state).players[0];
  assert.equal(loanedPlayer.loan.hostRegion, "NA");
  assert.equal(loanedPlayer.styleProfile.main, "bruiser");
});

test("contract promotion respects a club's import limit", () => {
  const env = environment();
  const team = env.state.teams[0];
  team.playerIds.push(900);
  env.state.players.push({
    id: 900,
    teamId: team.id,
    home: "apac",
    retired: false
  });
  const academy = academySystem.academyData(env.hub, env.state);
  academy.academyProspects.push({
    id: 1,
    reportId: 1,
    name: "Foreign Prospect",
    age: 17,
    rating: 60,
    ratingExact: 60,
    potentialBase: 80,
    potential: 80,
    nation: "Philippines",
    style: "bruiser",
    status: "academy"
  });

  const result = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: 1
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /import limit/);
  assert.equal(env.state.players.length, 1);
});

test("contract promotion respects roster places reserved by non-youth loans", () => {
  const env = environment();
  const team = env.state.teams[0];
  team.playerIds = [101, 102, 103, 104, 105, 106];
  env.state.teams.push({ id: 2, region: "na", playerIds: [900] });
  env.state.players.push({
    id: 900,
    teamId: 2,
    home: "eu",
    retired: false
  });
  env.state.hubPlusData = {
    "staff-rework": {
      nonYouthLoans: [{
        id: 1,
        playerId: 900,
        parentTeamId: team.id,
        hostTeamId: 2,
        status: "active"
      }]
    }
  };
  const academy = academySystem.academyData(env.hub, env.state);
  academy.academyProspects.push({
    id: 1,
    reportId: 1,
    name: "Local Prospect",
    age: 17,
    rating: 60,
    ratingExact: 60,
    potentialBase: 80,
    potential: 80,
    nation: "France",
    style: "bruiser",
    status: "academy"
  });

  const result = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: 1
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /roster is full/);
  assert.equal(team.playerIds.length, 6);
});

test("contract promotion respects import places reserved by non-youth loans", () => {
  const env = environment();
  const team = env.state.teams[0];
  env.state.teams.push({ id: 2, region: "na", playerIds: [900] });
  env.state.players.push({
    id: 900,
    teamId: 2,
    home: "apac",
    retired: false
  });
  env.state.hubPlusData = {
    "staff-rework": {
      nonYouthLoans: [{
        id: 1,
        playerId: 900,
        parentTeamId: team.id,
        hostTeamId: 2,
        status: "active"
      }]
    }
  };
  const academy = academySystem.academyData(env.hub, env.state);
  academy.academyProspects.push({
    id: 1,
    reportId: 1,
    name: "Foreign Prospect",
    age: 17,
    rating: 60,
    ratingExact: 60,
    potentialBase: 80,
    potential: 80,
    nation: "Philippines",
    style: "bruiser",
    status: "academy"
  });

  const result = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: 1
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /import limit/);
  assert.equal(team.playerIds.length, 0);
});

test("full club roster does not block academy entry but blocks the later first-team contract", () => {
  const env = environment();
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  const data = env.hub.data(env.state).youthAcademy;
  data.reports.push({
    id: 1,
    region: "eu",
    prospects: [{ id: 1, name: "Prospect", rating: 50, potential: 80, nation: "France", style: "bruiser", status: "available" }]
  });
  env.state.teams[0].playerIds = [1, 2, 3, 4, 5, 6, 7];

  const academyEntry = academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: 1, prospectId: 1
  });
  assert.equal(academyEntry.ok, true);
  assert.equal(data.reports[0].prospects[0].status, "academy");
  assert.equal(env.state.players.length, 0);

  const contract = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: 1
  });
  assert.equal(contract.ok, false);
  assert.equal(data.academyProspects.length, 1);
});

test("Phase A integration: cancelYouthAcademyScoutSearch forfeits fee and produces no report", () => {
  const env = environment();
  addScouts(env, 1);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  const assign = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "France",
    playstyle: "any",
    durationMonths: 2,
    scoutId: 1
  });
  assert.equal(assign.ok, true);
  const budgetAfterAssign = env.state.teams[0].budget;
  const cancelled = env.engine.cancelYouthAcademyScoutSearch(env.state, 1);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.cancelled, 1);
  assert.equal(env.state.teams[0].budget, budgetAfterAssign);
  const academy = academySystem.academyData(env.hub, env.state);
  assert.equal(academy.assignments.length, 0);
  assert.equal(academy.reports.length, 0);
});

test("Phase C: Eye for Talent shifts prospect quality odds on top of the regional shift", () => {
  // Tier II anchor 9: missing attribute counts as anchor (neutral)
  const neutral = academySystem.scoutProspectQualityOdds("mid", false);
  assert.deepEqual(neutral, { standard: 0.55, promising: 0.35, prodigy: 0.10 });
  // Tier I anchor 3: attribute 10 is 7 points above anchor
  const missing = academySystem.scoutProspectQualityOdds("bad", false, 10);
  assert.ok(Math.abs(missing.standard - 0.665) < 1e-9);
  assert.ok(Math.abs(missing.promising - 0.2745) < 1e-9);
  assert.ok(Math.abs(missing.prodigy - 0.0605) < 1e-9);

  // Attribute 20 at Tier I: 17 points above anchor, split 70% Promising / 30% Prodigy
  const high = academySystem.scoutProspectQualityOdds("bad", false, 20);
  assert.ok(Math.abs(high.standard - 0.615) < 1e-9);
  assert.ok(Math.abs(high.promising - 0.3095) < 1e-9);
  assert.ok(Math.abs(high.prodigy - 0.0755) < 1e-9);

  // Attribute 1 at Tier I: 2 points below anchor, the move reverses back into Standard
  const low = academySystem.scoutProspectQualityOdds("bad", false, 1);
  assert.ok(Math.abs(low.standard - 0.71) < 1e-9);
  assert.ok(Math.abs(low.promising - 0.243) < 1e-9);
  assert.ok(Math.abs(low.prodigy - 0.047) < 1e-9);

  // Stacks on top of the regional shift, with a floor of 0 on every category
  // Tier III anchor 15: attribute 20 is 5 points above
  const regionHigh = academySystem.scoutProspectQualityOdds("best", true, 20);
  assert.ok(Math.abs(regionHigh.standard - 0.375) < 1e-9);
  assert.ok(Math.abs(regionHigh.promising - 0.4175) < 1e-9);
  assert.ok(Math.abs(regionHigh.prodigy - 0.2075) < 1e-9);
  const floored = academySystem.scoutProspectQualityOdds("bad", true, 1);
  assert.ok(floored.standard >= 0 && floored.promising >= 0 && floored.prodigy >= 0);
});

test("Phase C: Teaching scales the coach's weekly growth chance under the 95% cap", () => {
  // Level 1 Academy (10%) + Tier III coach at age 15 (30%) = 40%
  const base = academySystem.academyGrowthForLevel(1, 15, "best", null);
  assert.ok(Math.abs(base.chance - 0.40) < 1e-9);

  // Teaching 20 multiplies the coach's age-adjusted chance by 1.15
  const scaled = academySystem.academyGrowthForLevel(1, 15, "best", null, 1.15);
  assert.ok(Math.abs(scaled.chance - 0.445) < 1e-9);

  // Teaching 1 scales it down by 0.865
  const reduced = academySystem.academyGrowthForLevel(1, 15, "best", null, 0.865);
  assert.ok(Math.abs(reduced.chance - (10 + 30 * 0.865) / 100) < 1e-9);

  // The 95% total cap stays
  const capped = academySystem.academyGrowthForLevel(10, 15, "best", null, 100);
  assert.equal(capped.chance, 0.95);
});

test("Phase C: a Teaching-20 Youth Development Coach grows prospects faster", () => {
  function growthCount(teaching) {
    const env = environment();
    const academy = academySystem.academyData(env.hub, env.state);
    academy.randomSeed = "00000000000000000000000000000001";
    academy.academyProspects = Array.from({ length: 400 }, (_unused, index) => ({
      id: index + 1, name: "Prospect " + index, age: 15, status: "academy",
      rating: 50, ratingExact: 50, potential: 99
    }));
    env.state.staff = [{ role: "youth_coach", tier: "best", attributes: { teaching } }];
    academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
    academy.developmentMonth = "2026-09";
    academy.developmentLastDate = "2026-09-01";
    for (let day = 2; day <= 8; day++) {
      env.state.currentDate = "2026-09-" + String(day).padStart(2, "0");
      academySystem.tickYouthDevelopment(env.hub, env.state);
    }
    return academy.academyProspects.filter((prospect) => prospect.ratingExact > 50).length;
  }
  const neutral = growthCount(10);
  const gifted = growthCount(20);
  // Same seed and per-prospect PRNG: the higher chance must not produce fewer growers
  assert.ok(gifted >= neutral, "Teaching 20 grows at least as many prospects as Teaching 10");
  // 44.5% expected chance over 400 prospects (~178 expected)
  assert.ok(gifted >= 150 && gifted <= 206, "Teaching 20 growth count sits near the scaled expectation");
});

test("Phase C: the Engineer's Cost Control discount reduces Academy search costs", () => {
  const env = environment();
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  const base = academySystem.scoutSearchCost(env.hub, env.engine, env.state, 2, "eu");
  env.state.staff = [{ id: 1, role: "engineer", tier: "best", attributes: { cost_control: 20 } }];
  const discounted = academySystem.scoutSearchCost(env.hub, env.engine, env.state, 2, "eu");
  assert.equal(discounted, Math.round(base * (1 - 0.45)));
});

test("Phase D: the Scout regional specialism adds Standard to Promising in its region", () => {
  // Tier I anchor 3: attribute 10 is 7 points above anchor
  const tierI = academySystem.scoutProspectQualityOdds("bad", false, 10, 0.03);
  assert.ok(Math.abs(tierI.standard - 0.635) < 1e-9);
  assert.ok(Math.abs(tierI.promising - 0.3045) < 1e-9);
  assert.ok(Math.abs(tierI.prodigy - 0.0605) < 1e-9);

  // Tier III anchor 15: attribute 10 is 5 points below anchor
  const tierIII = academySystem.scoutProspectQualityOdds("best", false, 10, 0.05);
  assert.ok(Math.abs(tierIII.standard - 0.425) < 1e-9);
  assert.ok(Math.abs(tierIII.promising - 0.4325) < 1e-9);

  // No specialism points: only Eye for Talent applies (attr 10 is 5 below the
  // Tier III anchor 15, so odds shift toward Standard).
  const none = academySystem.scoutProspectQualityOdds("best", false, 10, 0);
  assert.ok(Math.abs(none.standard - 0.475) < 1e-9);
  assert.ok(Math.abs(none.promising - 0.3825) < 1e-9);
  assert.ok(Math.abs(none.prodigy - 0.1425) < 1e-9);

  // Stacks on top of Eye for Talent and the regional shift
  // Tier III anchor 15: attribute 20 is 5 points above
  const stacked = academySystem.scoutProspectQualityOdds("best", true, 20, 0.05);
  assert.ok(Math.abs(stacked.standard - 0.325) < 1e-9);
  assert.ok(Math.abs(stacked.promising - 0.4675) < 1e-9);
  assert.ok(Math.abs(stacked.prodigy - 0.2075) < 1e-9);

  // Standard never falls below 20% when combined with Eye for Talent
  const floored = academySystem.scoutProspectQualityOdds("best", true, 20, 1);
  assert.ok(floored.standard >= 0.20 - 1e-9);
  assert.ok(floored.promising >= 0);
  assert.ok(Math.abs(floored.standard + floored.promising + floored.prodigy - 1) < 1e-9);
});

test("Phase D: a search in the assigned Scout's specialism region reports the shifted odds", () => {
  const env = environment();
  env.state.staff = [{ id: 1, role: "scout", tier: "mid", name: "Regional Scout", specialism: "eu" }];
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "eu", playstyle: "any", scoutId: 1, durationMonths: 2
  });
  assert.equal(assigned.ok, true);
  env.state.currentDate = "2026-11-01";
  env.engine.advance(env.state);
  const report = env.hub.data(env.state).youthAcademy.reports[0];
  assert.ok(report, "the report was generated");
  // Tier II base 0.55/0.35/0.10, same region, specialism +4 points
  assert.ok(Math.abs(report.potentialQualityOdds.standard - 0.51) < 1e-9);
  assert.ok(Math.abs(report.potentialQualityOdds.promising - 0.39) < 1e-9);
  assert.ok(Math.abs(report.potentialQualityOdds.prodigy - 0.10) < 1e-9);
});

test("scout odds previews expose the exact engine splits per region and specialty", () => {
  const env = environment();
  env.state.staff = [{
    id: 1, role: "scout", tier: "mid", name: "Regional Scout",
    specialism: "eu", attributes: { eye_for_talent: 14 }
  }];
  const scout = academySystem.view(env.hub, env.engine, env.state).scouts[0];
  assert.equal(scout.eyeForTalent, 14);
  // Tier II anchor 9: Eye for Talent 14 is 5 points above anchor, moves 2.5 points (70/30 split).
  assert.deepEqual(scout.odds.base, { standard: 55, promising: 35, prodigy: 10 });
  // Same club region (eu), no specialty match: 52.5/36.8/10.8.
  assert.deepEqual(scout.odds.same, { standard: 52.5, promising: 36.8, prodigy: 10.8 });
  // Same region and specialty match: +4 points from Standard to Promising.
  assert.deepEqual(scout.odds.sameSpec, { standard: 48.5, promising: 40.8, prodigy: 10.8 });
  // Different region: +5 points from Standard to Prodigy, then Eye for Talent.
  assert.deepEqual(scout.odds.diff, { standard: 47.5, promising: 36.8, prodigy: 15.8 });
  assert.deepEqual(scout.odds.diffSpec, { standard: 43.5, promising: 40.8, prodigy: 15.8 });
  // The direct preview helper matches the variant for a real region search.
  const preview = academySystem.scoutQualityPreview(env.hub, env.engine, env.state, 1, "eu");
  assert.equal(preview.differentRegion, false);
  assert.equal(preview.specialismMatches, true);
  assert.equal(preview.standard, scout.odds.sameSpec.standard);
  assert.equal(preview.promising, scout.odds.sameSpec.promising);
  assert.equal(preview.prodigy, scout.odds.sameSpec.prodigy);
});

test("Phase D: a search outside the Scout's specialism region gets no bonus", () => {
  const env = environment();
  env.state.staff = [{ id: 1, role: "scout", tier: "mid", name: "Regional Scout", specialism: "na" }];
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "eu", playstyle: "any", scoutId: 1, durationMonths: 2
  });
  assert.equal(assigned.ok, true);
  env.state.currentDate = "2026-11-01";
  env.engine.advance(env.state);
  const report = env.hub.data(env.state).youthAcademy.reports[0];
  assert.ok(report, "the report was generated");
  assert.deepEqual(report.potentialQualityOdds, { standard: 0.55, promising: 0.35, prodigy: 0.10 });
});

test("the level benefits view shows the Teaching-scaled coach chances", () => {
  const env = environment();
  env.state.staff = [{ role: "youth_coach", tier: "bad", attributes: { teaching: 20 } }];
  const data = academySystem.view(env.hub, env.engine, env.state);
  // Tier I anchor 3: Teaching 20 is 17 points above -> multiplier 1.51; Tier I peak 10% -> 15.1%, floor 5% -> 7.55%.
  assert.equal(data.youthCoachGrowth.chancePercent, 15.1);
  assert.equal(data.youthCoachGrowth.minChancePercent, 7.55);
  // The rating gain per success is not scaled by Teaching.
  assert.equal(data.youthCoachGrowth.amount, 0.25);
  assert.equal(data.youthCoachGrowth.teachingMultiplier, 1.51);

  // A neutral Teaching-3 coach (at anchor) shows the unscaled tier values.
  env.state.staff = [{ role: "youth_coach", tier: "bad", attributes: { teaching: 3 } }];
  const neutral = academySystem.view(env.hub, env.engine, env.state);
  assert.equal(neutral.youthCoachGrowth.chancePercent, 10);
  assert.equal(neutral.youthCoachGrowth.minChancePercent, 5);
  assert.equal(neutral.youthCoachGrowth.teachingMultiplier, 1);
});

test("academy players can be renamed before signing to the first team", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.reports.push({
    id: 7,
    scoutName: "Hired Scout 1",
    region: "eu",
    prospects: [{ id: 42, name: "zq7 bruiser", status: "academy" }]
  });
  academy.academyProspects.push({
    id: 42,
    reportId: 7,
    name: "zq7 bruiser",
    age: 16,
    rating: 60,
    ratingExact: 60,
    potentialBase: 85,
    potential: 85,
    nation: "France",
    style: "bruiser",
    signedDate: env.state.currentDate,
    status: "academy"
  });

  const renamed = academySystem.renameAcademyProspect(env.hub, env.engine, env.state, {
    academyProspectId: 42,
    name: "  Marvin   Park  "
  });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.name, "Marvin Park");
  assert.equal(academy.academyProspects[0].name, "Marvin Park");
  assert.equal(academy.reports[0].prospects[0].name, "Marvin Park");

  const signed = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: 42,
    role: "sub"
  });
  assert.equal(signed.ok, true);
  assert.equal(signed.player.name, "Marvin Park");
  assert.equal(env.state.players[env.state.players.length - 1].name, "Marvin Park");
});

test("rename rejects blank, short, long, or control-character names", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.academyProspects.push({
    id: 43,
    reportId: 99,
    name: "Original Name",
    age: 16,
    rating: 60,
    ratingExact: 60,
    potentialBase: 85,
    potential: 85,
    nation: "France",
    style: "bruiser",
    signedDate: env.state.currentDate,
    status: "academy"
  });
  for (const name of ["", "   ", "A", "x".repeat(25), "bad\u0000name"]) {
    const result = academySystem.renameAcademyProspect(env.hub, env.engine, env.state, {
      academyProspectId: 43,
      name
    });
    assert.equal(result.ok, false, "expected rejection for " + JSON.stringify(name));
    assert.ok(result.error);
  }
  assert.equal(academy.academyProspects[0].name, "Original Name");
  const missing = academySystem.renameAcademyProspect(env.hub, env.engine, env.state, {
    academyProspectId: 1234,
    name: "Someone New"
  });
  assert.equal(missing.ok, false);
});

test("rename is reachable through the academy action dispatcher", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.academyProspects.push({
    id: 44,
    reportId: 98,
    name: "Old Handle",
    age: 16,
    rating: 60,
    ratingExact: 60,
    potentialBase: 85,
    potential: 85,
    nation: "France",
    style: "bruiser",
    signedDate: env.state.currentDate,
    status: "academy"
  });
  const response = env.handlers["academy"]({
    op: "rename",
    academyProspectId: 44,
    name: "Dispatcher Name"
  }, env.state);
  assert.equal(response.rlc.ok, true);
  assert.equal(response.rlc.name, "Dispatcher Name");
  assert.equal(academy.academyProspects[0].name, "Dispatcher Name");
});
