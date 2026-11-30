"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const academySystem = require("../academy-system");
const countryRegions = require("../country-regions");

const REGIONS = ["eu", "na", "sam", "oce", "mena", "apac", "ssa"];

function environment(options) {
  const state = {
    currentDate: "2026-09-01",
    season: 1,
    real: true,
    userTeamId: 1,
    regions: REGIONS.map((id) => ({ id, name: id.toUpperCase() })),
    teams: [{
      id: 1,
      budget: options && options.budget != null ? options.budget : 5000000,
      playerIds: []
    }],
    players: [],
    inbox: [],
    ledger: []
  };
  const handlers = {};
  const snapshotHandlers = [];
  const engine = {
    advance: () => ({ ok: true }),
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
    playerById: (save, id) => save.players.find((player) => player.id === id)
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
      country: "France", playstyle: "trickster", scoutId: 1
    }).ok, true);

    env.state.currentDate = "2026-10-01";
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

test("facility purchase and upgrades unlock the three academy capacities", () => {
  const env = environment({ budget: 10000000 });

  assert.deepEqual(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy"), {
    ok: true, tier: 1, capacity: 2, cost: 200000
  });
  assert.deepEqual(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade"), {
    ok: true, tier: 2, capacity: 3, cost: 500000
  });
  assert.deepEqual(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade"), {
    ok: true, tier: 3, capacity: 4, cost: 1000000
  });
  assert.equal(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade").ok, false);
  assert.equal(env.state.teams[0].budget, 8300000);
  assert.equal(env.state.ledger.length, 3);
  assert.equal(env.hub.data(env.state).youthAcademy.paid, 1700000);
});

test("the Engineer discounts Academy build and upgrade prices", () => {
  const expected = {
    bad: [190000, 475000, 950000],
    mid: [180000, 450000, 900000],
    best: [160000, 400000, 800000]
  };

  for (const [tier, costs] of Object.entries(expected)) {
    const env = environment({ budget: 5000000 });
    env.state.staff = [{ role: "engineer", tier }];
    assert.equal(academySystem.view(env.hub, env.engine, env.state).initialCost, costs[0]);
    assert.equal(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy").cost, costs[0]);
    assert.equal(academySystem.view(env.hub, env.engine, env.state).nextUpgradeCost, costs[1]);
    assert.equal(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade").cost, costs[1]);
    assert.equal(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade").cost, costs[2]);
    assert.equal(env.hub.data(env.state).youthAcademy.paid, costs.reduce((sum, cost) => sum + cost, 0));
  }
});

test("legacy Academy saves keep their original facility cost for rent calculations", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.tier = 3;
  delete academy.paid;

  assert.equal(academySystem.academyData(env.hub, env.state).paid, 1850000);
});

test("tier-II monthly reports contain 2-3 age-15 prospects matching the requested playstyle", () => {
  const env = environment();
  addScouts(env, 1, "mid");
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");

  const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "fRaNcE", playstyle: "trickster", scoutId: 1
  });
  assert.equal(assigned.ok, true);
  assert.equal(assigned.assignment.country, "France");
  assert.equal(assigned.assignment.region, "eu");
  assert.equal(assigned.assignment.nextReportMonth, "2026-10");

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  const data = env.hub.data(env.state).youthAcademy;
  assert.equal(data.reports.length, 1);
  const report = data.reports[0];
  assert.ok(report.prospects.length >= 2 && report.prospects.length <= 3);
  assert.equal(report.playstyle, "trickster");
  assert.equal(report.country, "France");
  assert.equal(report.scoutId, 1);
  assert.equal(report.scoutName, "Hired Scout 1");
  assert.equal(report.scoutTier, "mid");
  assert.equal(env.state.inbox.length, 1);
  assert.equal(env.state.inbox[0].data.rlcYouthReport, report.id);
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

test("prospect handles vary their casing and leetspeak while remaining unique", () => {
  const env = environment();
  addScouts(env, 3, "best");
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  REGIONS.slice(0, 3).forEach((region, index) => {
    assert.equal(academySystem.assignScout(env.hub, env.engine, env.state, {
      region, playstyle: "any", scoutId: index + 1
    }).ok, true);
  });

  env.state.currentDate = "2027-01-01";
  env.engine.advance(env.state);
  const names = env.hub.data(env.state).youthAcademy.reports
    .flatMap((report) => report.prospects.map((prospect) => prospect.name));

  assert.ok(names.length >= 40);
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
    country: "France", playstyle: "trickster", scoutId: 1
  });
  const second = academySystem.assignScout(env.hub, env.engine, env.state, {
    country: "France", playstyle: "bruiser", scoutId: 2
  });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.notEqual(first.assignment.id, second.assignment.id);
  assert.notEqual(first.assignment.scoutName, second.assignment.scoutName);
  assert.equal(env.hub.data(env.state).youthAcademy.assignments.length, 2);

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  const academy = env.hub.data(env.state).youthAcademy;
  assert.equal(academy.reports.length, 2);
  assert.deepEqual(academy.reports.map((report) => report.assignmentId), [
    first.assignment.id, second.assignment.id
  ]);
  assert.deepEqual(academy.reports.map((report) => report.playstyle), ["trickster", "bruiser"]);

  const removed = env.handlers.academy({
    op: "unassign", assignmentId: first.assignment.id
  }, env.state).rlc;
  assert.equal(removed.ok, true);
  assert.deepEqual(academy.assignments.map((assignment) => assignment.id), [second.assignment.id]);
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

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  const report = env.hub.data(env.state).youthAcademy.reports[0];
  assert.equal(report.scoutId, 1);
  assert.equal(report.scoutName, "Hired Scout 1");
  assert.equal(report.scoutTier, "best");
});

test("monthly report history retains reports from all three hired Scouts", () => {
  const env = environment();
  addScouts(env, 3);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  for (let index = 0; index < 3; index++) {
    const result = academySystem.assignScout(env.hub, env.engine, env.state, {
      country: "France", playstyle: "any", scoutId: index + 1
    });
    assert.equal(result.ok, true);
  }

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  const reports = env.hub.data(env.state).youthAcademy.reports;
  assert.equal(reports.length, 3);
  assert.equal(new Set(reports.map((report) => report.assignmentId)).size, 3);
});

test("staff tiers narrow youth-prospect potential ranges and boost prospect potential without changing monthly reports", () => {
  function getReport(scoutTier, coachTier) {
    const env = environment();
    env.state.staff = [{ id: 1, role: "scout", tier: scoutTier, name: "Actual Scout" }];
    if (coachTier) env.state.staff.push({ id: 2, role: "youth_coach", tier: coachTier });
    academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
    academySystem.academyData(env.hub, env.state).randomSeed = "00000000000000000000000000000001";
    academySystem.assignScout(env.hub, env.engine, env.state, {
      region: "eu", playstyle: "any", scoutId: 1
    });
    env.state.currentDate = "2026-10-01";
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

  assert.ok(scoutI.report.prospects.length >= 1 && scoutI.report.prospects.length <= 2);
  assert.ok(scoutII.report.prospects.length >= 2 && scoutII.report.prospects.length <= 3);
  assert.ok(scoutIII.report.prospects.length >= 4 && scoutIII.report.prospects.length <= 5);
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
  assert.equal(scoutIII.env.hub.data(scoutIII.env.state).youthAcademy.assignments[0].nextReportMonth, "2026-11");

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
  assert.equal(academySystem.view(env.hub, env.engine, env.state).monthlyRent, 2400);

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  assert.equal(env.state.teams[0].budget, 4797600);
  assert.equal(env.state.ledger[1].amount, -2400);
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
    const scoutId = index % 3 + 1;
    const assigned = academySystem.assignScout(env.hub, env.engine, env.state, {
      region: REGIONS[index], playstyle: "any", scoutId
    });
    assert.equal(assigned.ok, true);
    env.state.currentDate = new Date(Date.UTC(2026, 9 + index, 1)).toISOString().slice(0, 10);
    env.engine.advance(env.state);
    assert.equal(env.handlers.academy({
      op: "unassign", assignmentId: assigned.assignment.id
    }, env.state).rlc.ok, true);
  }
  assert.deepEqual(academySystem.view(env.hub, env.engine, env.state).regions.map((item) => item.id), REGIONS);

  const reports = env.hub.data(env.state).youthAcademy.reports;
  assert.equal(reports.length, REGIONS.length);
  for (const report of reports) {
    assert.ok(report.prospects.every((prospect) => academySystem.STYLE_IDS.includes(prospect.style)));
  }
});

test("prospects enter the academy roster without contracts before receiving a 100/week contract", () => {
  const env = environment();
  addScouts(env, 1);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "na", playstyle: "bruiser", scoutId: 1
  });
  env.state.currentDate = "2026-10-01";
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

  const signed = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: prospect.id
  });
  assert.equal(signed.ok, true);
  assert.equal(signed.player.wage, 100);
  assert.equal(signed.player.contractSeasons, 1);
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

test("academy prospects age only when a new season starts", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.tier = 1;
  academy.academyProspects = [{
    id: 1, name: "Academy Prospect", age: 15, status: "academy"
  }];
  env.state.players.push({ id: 2, age: 15, retired: false });

  env.state.holdSeason = true;
  assert.equal(env.engine.startNextSeason(env.state).ok, false);
  assert.equal(academy.academyProspects[0].age, 15);

  env.state.holdSeason = false;
  assert.equal(env.engine.startNextSeason(env.state).ok, true);
  assert.equal(academy.academyProspects[0].age, 16);
  assert.equal(env.state.players[0].age, 16);
});

test("academy coach makes weekly probabilistic rating gains only while players remain in the academy", () => {
  const env = environment();
  env.state.staff = [
    { id: 1, role: "scout", tier: "best", name: "Scout" },
    { id: 2, role: "youth_coach", tier: "mid", name: "Coach" }
  ];
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "eu", playstyle: "bruiser", scoutId: 1
  });
  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);

  const report = env.hub.data(env.state).youthAcademy.reports[0];
  const prospect = report.prospects[0];
  const originalRating = prospect.rating;
  academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: report.id, prospectId: prospect.id
  });

  env.state.currentDate = "2026-11-01";
  env.engine.advance(env.state);
  let academyProspect = env.hub.data(env.state).youthAcademy.academyProspects[0];
  const gain = academyProspect.ratingExact - originalRating;
  assert.ok(gain >= 0 && gain <= 2);
  assert.equal(gain * 2, Math.round(gain * 2));
  assert.equal(academyProspect.rating, Math.round(academyProspect.ratingExact));

  const signed = academySystem.signYouthContract(env.hub, env.engine, env.state, {
    academyProspectId: prospect.id
  });
  assert.equal(signed.ok, true);
  const signedRating = env.state.players[0].rating;

  env.state.currentDate = "2026-12-01";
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
      id: index + 1, name: "Prospect " + index, status: "academy", rating: 50, ratingExact: 50, potential: 99
    }));
    env.state.staff = [{ role: "youth_coach", tier: coachTier }];
    academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
    academy.developmentMonth = "2026-09";
    academy.developmentLastDate = "2026-09-01";
    for (let day = 2; day <= 8; day++) {
      env.state.currentDate = "2026-09-" + String(day).padStart(2, "0");
      academySystem.tickYouthDevelopment(env.hub, env.state);
    }
    return academy.academyProspects;
  }

  const tierI = growthFor("bad");
  const tierII = growthFor("mid");
  const tierIII = growthFor("best");
  const countGrowth = (prospects, amount) =>
    prospects.filter((prospect) => prospect.ratingExact === 50 + amount).length;
  assert.ok(countGrowth(tierI, 0.5) >= 20 && countGrowth(tierI, 0.5) <= 60);
  assert.ok(countGrowth(tierII, 0.5) >= 60 && countGrowth(tierII, 0.5) <= 100);
  assert.ok(countGrowth(tierIII, 0.5) >= 100 && countGrowth(tierIII, 0.5) <= 140);
  assert.ok(tierI.every((prospect) => prospect.ratingExact === 50 || prospect.ratingExact === 50.5));
  assert.ok(tierII.every((prospect) => prospect.ratingExact === 50 || prospect.ratingExact === 50.5));
  assert.ok(tierIII.every((prospect) => prospect.ratingExact === 50 || prospect.ratingExact === 50.5));
});

test("weekly Academy growth stops at potential and safely handles old records without potential", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.randomSeed = "00000000000000000000000000000001";
  academy.academyProspects = Array.from({ length: 400 }, (_unused, index) => ({
    id: index + 1,
    name: "Near-cap prospect " + index,
    status: "academy",
    rating: 50,
    ratingExact: 50,
    potential: 50.25
  }));
  academy.academyProspects.push({
    id: 401, name: "Legacy prospect", status: "academy", rating: 50, ratingExact: 50
  });
  env.state.staff = [{ role: "youth_coach", tier: "best" }];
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
});

test("monthly Academy development reports list actual rating gains and create inbox mail", () => {
  const env = environment();
  const academy = academySystem.academyData(env.hub, env.state);
  academy.tier = 1;
  academy.academyProspects = [{
    id: 1, name: "Academy Prospect", status: "academy", rating: 50, ratingExact: 50
  }];
  academy.developmentProgress = [{
    prospectId: 1, name: "Academy Prospect", startingRating: 50, currentRating: 50, ratingGain: 0
  }];
  academy.developmentMonth = "2026-09";
  academy.developmentLastDate = "2026-09-01";
  env.state.staff = [{ role: "youth_coach", tier: "best" }];
  env.state.currentDate = "2026-10-01";

  academySystem.tickYouthDevelopment(env.hub, env.state);

  const report = academy.developmentReports[0];
  assert.equal(report.month, "2026-09");
  assert.equal(report.prospects[0].name, "Academy Prospect");
  assert.equal(report.prospects[0].startingRating, 50);
  assert.equal(report.prospects[0].currentRating, academy.academyProspects[0].ratingExact);
  assert.equal(report.prospects[0].ratingGain, report.prospects[0].currentRating - 50);
  assert.equal(env.state.inbox[0].data.rlcYouthDevelopmentReport, report.id);
  assert.match(env.state.inbox[0].title, /2026-09/);
});

test("signing a youth contract removes it from the academy roster and frees academy capacity", () => {
  const env = environment();
  addScouts(env, 1);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "eu", playstyle: "bruiser", scoutId: 1
  });
  env.state.currentDate = "2026-10-01";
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

test("removing an academy player frees its academy place", () => {
  const env = environment();
  addScouts(env, 1);
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  academySystem.assignScout(env.hub, env.engine, env.state, {
    region: "eu", playstyle: "bruiser", scoutId: 1
  });
  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);

  const report = env.hub.data(env.state).youthAcademy.reports[0];
  const prospect = report.prospects[0];
  assert.equal(academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: report.id, prospectId: prospect.id
  }).ok, true);
  assert.equal(academySystem.view(env.hub, env.engine, env.state).placesUsed, 1);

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

    env.state.currentDate = "2026-10-01";
    env.engine.advance(env.state);
    const report = env.hub.data(env.state).youthAcademy.reports[0];
    assert.ok(report.prospects.every((prospect) =>
      prospect.style === style &&
      prospect.styleProfile.botId &&
      (prospect.styleProfile.main === style || prospect.styleProfile.extra.includes(style))));
  }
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
