"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const academySystem = require("../academy-system");
const countryRegions = require("../country-regions");

const REGIONS = ["eu", "na", "sam", "oce", "mena", "apac", "ssa"];

function environment(options) {
  const state = {
    currentDate: "2026-09-01",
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
    ok: true, tier: 1, capacity: 2, cost: 1000000
  });
  assert.deepEqual(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade"), {
    ok: true, tier: 2, capacity: 3, cost: 2000000
  });
  assert.deepEqual(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade"), {
    ok: true, tier: 3, capacity: 4, cost: 3000000
  });
  assert.equal(academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "upgrade").ok, false);
  assert.equal(env.state.teams[0].budget, 4000000);
  assert.equal(env.state.ledger.length, 3);
  assert.equal(env.hub.data(env.state).youthAcademy.paid, 6000000);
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
  for (const prospect of report.prospects) {
    assert.equal(prospect.age, 15);
    assert.ok(prospect.rating >= 40 && prospect.rating <= 69);
    assert.ok(prospect.potential >= prospect.rating && prospect.potential <= 99);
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
  assert.equal(prospectI.scoutRangeWidth, 20);
  assert.equal(prospectII.scoutRangeWidth, 15);
  assert.equal(prospectIII.scoutRangeWidth, 10);
  for (const [report, expectedWidth] of [[scoutI.report, 20], [scoutII.report, 15], [scoutIII.report, 10]]) {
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
  assert.equal(scoutIII.report.prospects[0].scoutTier, "best");
  assert.equal(scoutIII.env.hub.data(scoutIII.env.state).youthAcademy.assignments[0].nextReportMonth, "2026-11");

  const coached = getReport("best", "best");
  const coachedProspect = coached.report.prospects[0];
  assert.equal(coachedProspect.coachBonus, 3);
  assert.equal(coachedProspect.potential, Math.min(99, scoutIII.report.prospects[0].potential + 3));
  assert.equal(coachedProspect.potentialMin, Math.max(coachedProspect.rating, coachedProspect.potential - 5));
  assert.equal(academySystem.view(coached.env.hub, coached.env.engine, coached.env.state)
    .reports[0].prospects[0].potential, undefined);
});

test("academy monthly rent uses the Engineer discount and records unpaid rent", () => {
  const env = environment({ budget: 5000000 });
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  env.state.staff = [{ role: "engineer", tier: "best" }];
  assert.equal(academySystem.view(env.hub, env.engine, env.state).monthlyRent, 12000);

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  assert.equal(env.state.teams[0].budget, 3988000);
  assert.equal(env.state.ledger[1].amount, -12000);
  assert.equal(env.state.ledger[1].note, "Youth Academy rent and upkeep");

  const arrearsEnv = environment({ budget: 1000000 });
  academySystem.buyOrUpgrade(arrearsEnv.hub, arrearsEnv.engine, arrearsEnv.state, "buy");
  arrearsEnv.state.currentDate = "2026-10-01";
  arrearsEnv.engine.advance(arrearsEnv.state);
  assert.equal(arrearsEnv.hub.data(arrearsEnv.state).youthAcademy.rentArrears, 15000);
  arrearsEnv.state.teams[0].budget = 30000;
  arrearsEnv.state.currentDate = "2026-11-01";
  arrearsEnv.engine.advance(arrearsEnv.state);
  assert.equal(arrearsEnv.state.teams[0].budget, 0);
  assert.equal(arrearsEnv.hub.data(arrearsEnv.state).youthAcademy.rentArrears, 0);
  assert.equal(arrearsEnv.state.ledger[1].amount, -30000);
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

test("prospects require a wage of at least 100 and sign with one-year contracts", () => {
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
  const rejected = academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: report.id, prospectId: prospect.id, wage: 99
  });
  assert.equal(rejected.ok, false);
  assert.equal(env.state.players.length, 0);

  const signed = academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: report.id, prospectId: prospect.id, wage: 100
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

test("full club roster blocks academy signing without changing the prospect", () => {
  const env = environment();
  academySystem.buyOrUpgrade(env.hub, env.engine, env.state, "buy");
  const data = env.hub.data(env.state).youthAcademy;
  data.reports.push({
    id: 1,
    region: "eu",
    prospects: [{ id: 1, name: "Prospect", rating: 50, potential: 80, nation: "France", style: "bruiser", status: "available" }]
  });
  env.state.teams[0].playerIds = [1, 2, 3, 4, 5, 6, 7];

  const result = academySystem.signProspect(env.hub, env.engine, env.state, {
    reportId: 1, prospectId: 1, wage: 100
  });
  assert.equal(result.ok, false);
  assert.equal(data.reports[0].prospects[0].status, "available");
  assert.equal(env.state.players.length, 0);
});
