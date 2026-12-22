"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const staff = require("../staff-system");

function environment(options) {
  const state = {
    mode: "manager",
    currentDate: "2026-09-01",
    userTeamId: 1,
    staff: [],
    teams: [{
      id: 1,
      budget: options && options.budget != null ? options.budget : 10000000,
      wageBudget: options && options.wageBudget != null ? options.wageBudget : 1000000000
    }],
    ledger: []
  };
  const snapshotHandlers = [];
  const engine = {
    isPlayerCareer: (save) => save.mode === "player",
    realMoney: () => false,
    teamById: (save, id) => save.teams.find((team) => team.id === id),
    playerView: (_save, player) => ({
      ratingKnown: player.ratingKnown === true,
      value: player.marketValue
    }),
    wageBill: (save) => {
      const staffWages = (save.staff || []).reduce((sum, member) => sum + (Number(member.wage) || 0), 0);
      return { players: 0, staff: staffWages, creators: 0, total: staffWages };
    },
    pushLedger: (save, kind, amount, note) => save.ledger.push({ date: save.currentDate, kind, amount, note }),
    applyFormLoss: (_save, player) => {
      player.form = Math.max(-5, Math.min(5, player.form - 1));
    }
  };
  const hub = {
    data: (save) => {
      if (!save.hubPlusData) save.hubPlusData = {};
      if (!save.hubPlusData["staff-rework"]) save.hubPlusData["staff-rework"] = {};
      return save.hubPlusData["staff-rework"];
    },
    has: (save, addon) => !!save && !!save.hubPlus && Array.isArray(save.hubPlus.on) &&
      save.hubPlus.on.includes(addon)
  };
  return { state, engine, hub, snapshotHandlers };
}

function setFacilityTier(env, tier) {
  env.state.facility = tier > 0 ? { tier } : null;
}

function installStaffAction(env, overrides) {
  const handlers = {};
  const engine = Object.assign({
    FACILITIES: [],
    TRAIN_COOLDOWN_DAYS: 7,
    generateLeague: () => env.state,
    wageBill: (state) => {
      const staffWages = (state.staff || []).reduce((sum, member) => sum + (Number(member.wage) || 0), 0);
      return { players: 0, staff: staffWages, creators: 0, total: staffWages };
    },
    seedStaff: (state) => {
      if (!Array.isArray(state.staff)) state.staff = [];
      if (state.staff.length) return;
      state.staff.push(
        { id: 1, role: "scout", name: "Scout One", wage: 300 },
        { id: 2, role: "scout", name: "Scout Two", wage: 300 },
        { id: 3, role: "scout", name: "Scout Three", wage: 300 }
      );
    },
    advance: () => ({ ok: true }),
    startScouting: () => ({ ok: true }),
    trainingReady: () => true,
    trainingDaysLeft: () => 0,
    trainingGain: () => ({}),
    runTraining: () => ({ ok: true }),
    trainingPlan: () => [],
    trainableIds: () => [],
    setTrainingSlot: () => {},
    applyUserResult: (_state, fixture) => {
      fixture.played = true;
      return { seriesOver: true };
    },
    simulateFixture: (_state, fixture) => {
      fixture.played = true;
      return fixture;
    },
    simulateNextGame: (_state, fixture) => {
      fixture.played = true;
      return fixture;
    },
    nextUserSeries: () => null,
    progressEvents: () => null,
    teamById: (state, id) => state.teams.find((team) => team.id === id),
    playerById: () => null,
    playerView: (_state, player) => ({
      ratingKnown: player.ratingKnown === true,
      value: player.marketValue
    }),
    facilityUpgradeCost: () => 0,
    facilityBoard: () => ({ list: [] }),
    buyFacility: () => ({ ok: true })
  }, overrides || {});
  const leagueHooks = {
    applyUserResult: engine.applyUserResult,
    simulateFixture: engine.simulateFixture,
    simulateNextGame: engine.simulateNextGame,
    contractInfo: () => ({ demand: 10000 }),
    creatorDemand: (_state, creator) =>
      creator && creator.demand != null ? creator.demand : 500,
    applyFormLoss: (_state, player) => {
      player.form = Math.max(-5, Math.min(5, player.form - 1));
    }
  };
  if (typeof engine.setTransferBudget === "function") {
    leagueHooks.setTransferBudget = engine.setTransferBudget;
  }
  Object.assign(env.hub, {
    engine,
    onSnapshot: (handler) => { env.snapshotHandlers.push(handler); },
    action: (name, handler) => { handlers[name] = handler; },
    log: () => {},
    get: (_category, name) => {
      if (Object.prototype.hasOwnProperty.call(leagueHooks, name)) return leagueHooks[name];
      if (name === "applyFormLoss") return leagueHooks.applyFormLoss;
      if (name === "teamWages") return () => 0;
      if (name === "wageBill") return () => ({ players: 0, staff: 0, creators: 0, total: 0 });
      if (name === "completeTransfer") return () => true;
      return () => {};
    },
    replace: (_category, name, createWrapper) => {
      if (Object.prototype.hasOwnProperty.call(leagueHooks, name)) {
        const original = leagueHooks[name];
        leagueHooks[name] = createWrapper(original);
        if (engine[name] === original) engine[name] = leagueHooks[name];
      } else if (name === "applyFormLoss") {
        leagueHooks.applyFormLoss = createWrapper(leagueHooks.applyFormLoss);
      }
      if (name === "teamWages") createWrapper(() => 0);
      if (name === "wageBill") {
        createWrapper(() => ({ players: 0, staff: 0, creators: 0, total: 0 }));
      }
      return true;
    },
    state: () => env.state
  });
  env.engine = engine;
  env.leagueHooks = leagueHooks;
  staff.install(env.hub);
  return handlers.staff;
}

test("Staff Rework keeps empty Manager staff empty during the base save migration", () => {
  const env = environment();
  const seedStaff = (state) => {
    if (!Array.isArray(state.staff)) state.staff = [];
    if (state.staff.length) return;
    state.staff.push(
      { id: 1, role: "scout", name: "Scout One", wage: 300 },
      { id: 2, role: "scout", name: "Scout Two", wage: 300 },
      { id: 3, role: "scout", name: "Scout Three", wage: 300 }
    );
  };
  installStaffAction(env, {
    seedStaff,
    isPlayerCareer: (state) => state.mode === "player"
  });

  env.state.hubPlus = { on: ["staff-rework"] };
  env.engine.seedStaff(env.state);
  assert.deepEqual(env.state.staff, []);

  env.state.hubPlus.on = [];
  env.engine.seedStaff(env.state);
  assert.equal(env.state.staff.length, 3);

  const playerState = {
    mode: "player",
    staff: [],
    hubPlus: { on: ["staff-rework"] }
  };
  env.engine.seedStaff(playerState);
  assert.equal(playerState.staff.length, 3);
});

test("Data Analyst report preferences default on at their tier and enforce tier gates", () => {
  const env = environment();
  const action = installStaffAction(env);
  assert.equal(staff.hire(env.hub, env.engine, env.state, {
    role: "data_analyst", tier: "mid"
  }).ok, true);

  let report = staff.reportFor(env.hub, env.state, env.engine);
  assert.deepEqual(report.analysisPreferences, {
    monthlyAvailable: true,
    monthlyEnabled: true,
    opponentAvailable: false,
    opponentEnabled: false
  });
  assert.equal(action({
    op: "settings", analysisOpponentPreviewEnabled: true
  }, env.state).staff.ok, false);

  assert.equal(staff.hire(env.hub, env.engine, env.state, {
    role: "data_analyst", tier: "best"
  }).ok, true);
  report = staff.reportFor(env.hub, env.state, env.engine);
  assert.equal(report.analysisPreferences.opponentEnabled, true);

  assert.equal(action({
    op: "settings",
    analysisMonthlyReportEnabled: false,
    analysisOpponentPreviewEnabled: false
  }, env.state).staff.ok, true);
  report = staff.reportFor(env.hub, env.state, env.engine);
  assert.equal(report.analysisPreferences.monthlyEnabled, false);
  assert.equal(report.analysisPreferences.opponentEnabled, false);
});

test("Data Analyst monthly report summarizes the completed month once", () => {
  const env = environment();
  env.state.inbox = [];
  env.state.nextId = 1;
  env.state.teams[0].name = "Home Club";
  env.state.teams.push({ id: 2, name: "Rival Club", region: "EU" });
  const fixture = (id, date, homeGoals, awayGoals, homeWins, awayWins, points, assists) => ({
    id, date, played: true, homeId: 1, awayId: 2,
    homeGoals, awayGoals, homeWins, awayWins,
    games: [{
      homeLines: [
        {
          id: 99, name: "Standout", points, goals: homeGoals - 2,
          assists, shots: 4, saves: points === 400 ? 3 : 1
        },
        { id: 98, name: "Contributor B", goals: 1, assists: 0, shots: 4 },
        { id: 97, name: "Contributor C", goals: 0, assists: 1, shots: 4 },
        {
          id: 96, name: "Contributor D", goals: 0,
          assists: points === 400 ? 1 : 0, shots: 4
        }
      ],
      awayLines: []
    }]
  });
  env.state.fixtures = [
    fixture(7, "2026-08-05", 4, 2, 2, 1, 200, 0),
    fixture(8, "2026-08-12", 4, 2, 2, 1, 200, 0),
    fixture(9, "2026-08-20", 4, 2, 2, 1, 200, 0),
    fixture(10, "2026-09-05", 2, 4, 1, 2, 400, 1),
    fixture(11, "2026-09-12", 2, 4, 1, 2, 400, 1),
    fixture(12, "2026-09-20", 2, 4, 1, 2, 400, 1)
  ];
  assert.equal(staff.hire(env.hub, env.engine, env.state, {
    role: "data_analyst", tier: "mid"
  }).ok, true);
  installStaffAction(env, {
    advance: (state) => {
      state.currentDate = "2026-10-01";
      return { ok: true };
    },
    pushInbox: (state, message) => {
      state.inbox.push(Object.assign({ id: state.nextId++ }, message));
    }
  });

  env.engine.advance(env.state);
  env.engine.advance(env.state);

  const reports = env.state.inbox.filter((message) =>
    message.data && message.data.rlcDataAnalystMonthlyReport);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].data.rlcDataAnalystMonthlyReport.month, "2026-09");
  assert.equal(reports[0].data.rlcDataAnalystMonthlyReport.losses, 3);
  assert.equal(reports[0].data.rlcDataAnalystMonthlyReport.players[0].name, "Standout");
  assert.equal(reports[0].data.rlcDataAnalystMonthlyReport.comparisonMonth, "2026-08");
  assert.equal(reports[0].data.rlcDataAnalystMonthlyReport.previous.fixtures, 3);
  assert.equal(reports[0].data.rlcDataAnalystMonthlyReport.players[0].previousMonth.change, 200);
  const monthlyReport = reports[0].data.rlcDataAnalystMonthlyReport;
  assert.equal(monthlyReport.playerComparisonCount, 4);
  const standoutChange = monthlyReport.playerChanges.find((player) =>
    player.name === "Standout");
  assert.deepEqual(standoutChange.goalContributions, {
    previous: 2,
    previousSamples: 3,
    current: 1,
    currentSamples: 3,
    change: -1
  });
  assert.deepEqual(standoutChange.shotConversion, {
    previous: 50,
    previousGoals: 6,
    previousShots: 12,
    previousSamples: 3,
    current: 0,
    currentGoals: 0,
    currentShots: 12,
    currentSamples: 3,
    change: -50
  });
  const concentration = monthlyReport.contributionConcentration;
  assert.equal(concentration.available, true);
  assert.equal(concentration.playersWithData, 4);
  assert.equal(concentration.lineSamples, 12);
  assert.equal(concentration.totalContributions, 12);
  assert.equal(concentration.leaderCount, 3);
  assert.equal(concentration.leadingContributions, 9);
  assert.equal(concentration.leadingShare, 75);
  assert.deepEqual(
    concentration.leaders.map((player) => player.name),
    ["Contributor B", "Contributor C", "Contributor D"]
  );
  assert.deepEqual(
    monthlyReport.contributionConcentration.leaders.map((player) => player.contributions),
    [3, 3, 3]
  );
  assert.equal(Object.prototype.hasOwnProperty.call(
    reports[0].data.rlcDataAnalystMonthlyReport, "saveLeaders"
  ), false);
  assert.deepEqual(reports[0].data.rlcDataAnalystMonthlyReport.areasToWatch, [
    "below_half_series_wins",
    "negative_goal_difference",
    "declining_goal_output",
    "increasing_goals_conceded",
    "declining_win_rate"
  ]);
});

test("Data Analyst opponent preview is delivered before the fixture and deduplicated", () => {
  const env = environment();
  env.state.currentDate = "2026-09-10";
  env.state.inbox = [];
  env.state.nextId = 1;
  env.state.teams[0].name = "Home Club";
  env.state.teams.push(
    { id: 2, name: "Opponent", region: "EU" },
    { id: 3, name: "Other Club", region: "EU" }
  );
  env.state.players = [
    { id: 20, name: "Opponent Star", teamId: 2 },
    { id: 30, name: "Home Star", teamId: 1 }
  ];
  const upcoming = {
    id: 12, date: "2026-09-12", played: false, homeId: 1, awayId: 2
  };
  env.state.fixtures = [{
    id: 13,
    date: "2026-09-05",
    played: true,
    homeId: 2,
    awayId: 3,
    homeGoals: 4,
    awayGoals: 2,
    homeWins: 2,
    awayWins: 0,
    games: [{ homeLines: [
      { id: 20, name: "Opponent Star", points: 250, saves: 2 },
      { id: 99, name: "Departed Opponent", points: 1000, saves: 20 }
    ],
      awayLines: [] }]
  }, {
    id: 11,
    date: "2026-09-06",
    played: true,
    homeId: 1,
    awayId: 2,
    homeGoals: 3,
    awayGoals: 2,
    homeWins: 2,
    awayWins: 1,
    games: [{ homeLines: [{ id: 30, name: "Home Star", points: 150 }],
      awayLines: [{ id: 20, name: "Opponent Star", points: 100, saves: 4 }] }]
  }, upcoming];
  assert.equal(staff.hire(env.hub, env.engine, env.state, {
    role: "data_analyst", tier: "best"
  }).ok, true);
  installStaffAction(env, {
    pushInbox: (state, message) => {
      state.inbox.push(Object.assign({ id: state.nextId++ }, message));
    }
  });

  env.engine.applyUserResult(env.state, upcoming);
  env.engine.applyUserResult(env.state, upcoming);

  const reports = env.state.inbox.filter((message) =>
    message.data && message.data.rlcDataAnalystOpponentReport);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].data.rlcDataAnalystOpponentReport.opponentName, "Opponent");
  assert.equal(reports[0].data.rlcDataAnalystOpponentReport.wins, 1);
  assert.deepEqual(reports[0].data.rlcDataAnalystOpponentReport.form, ["L", "W"]);
  assert.equal(reports[0].data.rlcDataAnalystOpponentReport.players[0].name, "Opponent Star");
  assert.equal(Object.prototype.hasOwnProperty.call(
    reports[0].data.rlcDataAnalystOpponentReport, "saveLeaders"
  ), false);
  assert.equal(reports[0].data.rlcDataAnalystOpponentReport.keyFindings.find((finding) =>
    finding.type === "leading_player").value, 175);
  assert.equal(reports[0].data.rlcDataAnalystOpponentReport.keyFindings.some((finding) =>
    finding.type === "save_leader"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(
    reports[0].data.rlcDataAnalystOpponentReport, "playerComparisons"
  ), false);
  assert.equal(reports[0].data.rlcDataAnalystOpponentReport.headToHeadSamples, 1);
  assert.equal(reports[0].data.rlcDataAnalystOpponentReport.players.some((player) =>
    player.name === "Departed Opponent"), false);
});

test("Data Analyst market values cover all regions at every tier and exclude unknown ratings", () => {
  const env = environment();
  env.state.teams[0].region = "APAC";
  env.state.teams.push(
    { id: 2, name: "Regional Club", region: "APAC" },
    { id: 3, name: "Far Club", region: "EU" }
  );
  env.state.players = [
    { id: 11, teamId: 1, ratingKnown: true, marketValue: 2500000 },
    { id: 12, teamId: 1, ratingKnown: false, marketValue: 1000000 },
    { id: 22, teamId: 2, ratingKnown: true, marketValue: 1250000 },
    { id: 33, teamId: 3, ratingKnown: true, marketValue: 5000000 }
  ];
  env.state.staff.push({
    id: 1, role: "data_analyst", tier: "mid", name: "Analyst", wage: 11000
  });
  installStaffAction(env);

  const snapshot = {};
  env.snapshotHandlers[0](snapshot, env.state);
  assert.deepEqual(snapshot.staffRework.marketValues, {
    "11": 2500000, "22": 1250000, "33": 5000000
  });

  env.state.staff[0].tier = "bad";
  env.snapshotHandlers[0](snapshot, env.state);
  assert.deepEqual(snapshot.staffRework.marketValues, {
    "11": 2500000, "22": 1250000, "33": 5000000
  });

  env.state.staff[0].tier = "best";
  env.snapshotHandlers[0](snapshot, env.state);
  assert.deepEqual(snapshot.staffRework.marketValues, {
    "11": 2500000, "22": 1250000, "33": 5000000
  });
});

test("Tier II hiring has no signing fee and stores a staff wage", () => {
  const env = environment();
  setFacilityTier(env, 2);
  const result = staff.hire(env.hub, env.engine, env.state, {
    role: "assistant_coach",
    tier: "mid",
    name: "Coach Example"
  });
  assert.equal(result.ok, true);
  assert.equal(result.fee, 0);
  assert.equal(env.state.teams[0].budget, 10000000);
  assert.equal(env.state.staff[0].name, "Coach Example");
  assert.equal(env.state.staff[0].wage, 12500);
  assert.deepEqual(env.state.ledger, []);
});

test("Financial Director discounts player contract demands by tier", () => {
  const env = environment();
  const action = installStaffAction(env);
  assert.equal(env.leagueHooks.contractInfo(env.state, "renew", 10).demand, 10000);

  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });
  assert.equal(env.leagueHooks.contractInfo(env.state, "renew", 10).demand, 9500);
  env.state.staff[0].tier = "mid";
  assert.equal(env.leagueHooks.contractInfo(env.state, "buy", 10).demand, 9000);
  env.state.staff[0].tier = "best";
  assert.equal(env.leagueHooks.contractInfo(env.state, "renew", 10).demand, 8500);

  env.state.staff = [];
  assert.equal(env.leagueHooks.contractInfo(env.state, "renew", 10).demand, 10000);
  assert.equal(action({ op: "unknown" }, env.state).staff.ok, false);
});

test("Financial Director discounts new content-creator DM demands by tier", () => {
  const env = environment();
  installStaffAction(env);
  const creator = { demand: 500 };

  assert.equal(env.leagueHooks.creatorDemand(env.state, creator), 500);
  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });
  assert.equal(env.leagueHooks.creatorDemand(env.state, creator), 475);
  creator.demand = 50;
  assert.equal(env.leagueHooks.creatorDemand(env.state, creator), 48);

  creator.demand = 500;
  env.state.staff[0].tier = "mid";
  assert.equal(env.leagueHooks.creatorDemand(env.state, creator), 450);
  env.state.staff[0].tier = "best";
  assert.equal(env.leagueHooks.creatorDemand(env.state, creator), 425);
  env.state.staff = [];
  assert.equal(env.leagueHooks.creatorDemand(env.state, creator), 500);
});

test("Financial Preferences require a Director and persist both user choices", () => {
  const env = environment();
  const action = installStaffAction(env);
  const locked = action({
    op: "settings",
    autoManageFinances: true
  }, env.state);
  assert.equal(locked.staff.ok, false);

  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });
  const saved = action({
    op: "settings",
    autoManageFinances: true,
    autoManagePolicy: "transfer-surplus",
    sendMonthlyExpenseReport: true,
    autoPayArrears: true
  }, env.state);
  assert.equal(saved.staff.ok, true);
  const data = env.hub.data(env.state);
  assert.equal(data.autoManageFinances, true);
  assert.equal(data.autoManagePolicy, "transfer-surplus");
  assert.equal(data.sendMonthlyExpenseReport, true);
  assert.equal(data.autoPayArrears, true);
  assert.equal(data.financialReport.month, "2026-09");

  env.state.staff = [];
  const report = staff.reportFor(env.hub, env.state, env.engine);
  assert.equal(report.financialPreferencesUnlocked, false);
  assert.equal(report.autoManageFinances, false);
  assert.equal(report.sendMonthlyExpenseReport, false);
  assert.equal(report.autoPayArrears, false);
});

test("Financial Director auto-pay settles outstanding rent immediately when the club can afford it", () => {
  const env = environment();
  const action = installStaffAction(env);
  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });
  env.state.facility = { tier: 2, paid: 100000 };
  env.state.teams[0].budget = 2000;
  const data = env.hub.data(env.state);
  Object.assign(data, {
    schemaVersion: 1,
    rentMonth: "2026-09",
    rentArrears: 1500,
    rentMissedMonths: 2
  });

  const saved = action({ op: "settings", autoPayArrears: true }, env.state);

  assert.equal(saved.staff.ok, true);
  assert.equal(data.autoPayArrears, true);
  assert.equal(data.rentArrears, 0);
  assert.equal(data.rentMissedMonths, 0);
  assert.equal(env.state.teams[0].budget, 500);
  assert.ok(env.state.ledger.some((entry) =>
    entry.kind === "facility" && entry.amount === -1500 &&
    entry.note === "Outstanding facility rent"));
});

test("Financial Director auto-pay waits until the budget can cover all arrears", () => {
  const env = environment();
  installStaffAction(env);
  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });
  env.state.facility = { tier: 2, paid: 100000 };
  env.state.teams[0].budget = 1000;
  const data = env.hub.data(env.state);
  Object.assign(data, {
    schemaVersion: 1,
    autoPayArrears: true,
    rentMonth: "2026-09",
    rentArrears: 1500,
    rentMissedMonths: 1,
    wagePaidTo: env.state.currentDate
  });

  env.engine.advance(env.state);
  assert.equal(data.rentArrears, 1500);
  assert.equal(env.state.teams[0].budget, 1000);

  env.state.teams[0].budget = 1500;
  env.engine.advance(env.state);
  assert.equal(data.rentArrears, 0);
  assert.equal(env.state.teams[0].budget, 0);
});

test("Financial Director auto-pay reacts to a transfer budget increase", () => {
  const env = environment();
  installStaffAction(env, {
    setTransferBudget: (state, amount) => {
      state.teams[0].budget = amount;
      return { ok: true };
    }
  });
  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });
  const data = env.hub.data(env.state);
  Object.assign(data, {
    schemaVersion: 1,
    autoPayArrears: true,
    rentMonth: "2026-09",
    rentArrears: 1500,
    rentMissedMonths: 1
  });
  env.state.teams[0].budget = 500;

  env.engine.setTransferBudget(env.state, 2000);

  assert.equal(data.rentArrears, 0);
  assert.equal(data.rentMissedMonths, 0);
  assert.equal(env.state.teams[0].budget, 500);
});

test("invalid or duplicate Financial Director records are discarded", () => {
  const env = environment();
  installStaffAction(env);
  env.state.staff = [
    { id: 1, role: "financial_director", tier: "bad", name: "Duplicate", wage: 5000 },
    { id: 1, role: "scout", tier: "bad", name: "Scout", wage: 4500 },
    { id: 2, role: "financial_director", tier: "invalid", name: "Invalid", wage: 5000 }
  ];

  const report = staff.reportFor(env.hub, env.state, env.engine);

  assert.equal(report.financialPreferencesUnlocked, false);
  assert.deepEqual(env.state.staff.map((member) => member.role), ["scout"]);
});

test("Financial Director retries a failed monthly report without duplicating it", () => {
  const env = environment();
  let pushAttempts = 0;
  const action = installStaffAction(env, {
    advance: (state) => {
      state.currentDate = "2026-10-01";
      return { ok: true };
    },
    pushInbox: (state, message) => {
      pushAttempts++;
      if (pushAttempts === 1) throw new Error("Inbox temporarily unavailable.");
      const id = Number(state.nextId) || 1;
      state.nextId = id + 1;
      state.inbox.push(Object.assign({
        id, date: state.currentDate, unread: true, resolved: false
      }, message));
    }
  });
  env.state.inbox = [];
  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });
  assert.equal(action({
    op: "settings",
    sendMonthlyExpenseReport: true
  }, env.state).staff.ok, true);
  env.engine.staffReworkRecordFinancialTransaction(
    env.state, "facility", -1000, "Test facility expense", "2026-09-15"
  );

  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 0);
  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 1);
  assert.match(env.state.inbox[0].body, /Facility costs/);
  assert.match(env.state.inbox[0].body, /Wages paid this month: The game does not provide a complete total\./);
  assert.match(env.state.inbox[0].body, /Current weekly payroll at month end/);
  assert.match(env.state.inbox[0].body, /About this report/);
  assert.match(env.state.inbox[0].body, /Some wage payments are not recorded/);
  assert.doesNotMatch(env.state.inbox[0].body, /Data reliability\/compatibility note|Total wages paid: Not fully recorded/);
  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 1);
  assert.equal(pushAttempts, 2);
});

test("Financial Director shortfall policy raises wage allocation to cover full payroll", () => {
  const env = environment({ budget: 1000000, wageBudget: 10000 });
  let applied = 0;
  const action = installStaffAction(env, {
    wageBill: () => ({ players: 20000, staff: 5000, creators: 0, total: 25000 }),
    budgetSplit: () => ({ committed: 20000, maxTransfer: 10000000 }),
    setTransferBudget: (state, requested) => {
      applied++;
      const team = state.teams[0];
      const transfer = Math.min(10000000, Math.round(requested / 10000) * 10000);
      const delta = transfer - team.budget;
      let change = Math.floor(delta / 52 / 1000) * 1000;
      const maximumChange = Math.round((team.wageBudget - 20000) / 1000) * 1000;
      if (change > maximumChange) change = maximumChange;
      const wage = team.wageBudget - change;
      if (wage < 20000) return { ok: false, error: "Unsafe split." };
      team.budget = transfer;
      team.wageBudget = wage;
      return { ok: true, split: { transfer, wage } };
    }
  });
  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });

  const result = action({
    op: "settings",
    autoManageFinances: true,
    autoManagePolicy: "shortfall"
  }, env.state);

  assert.equal(result.staff.ok, true);
  assert.equal(applied, 1);
  assert.equal(env.state.teams[0].wageBudget, 25000);
  assert.equal(env.state.teams[0].budget, 220000);
});

test("Financial Director wage-priority policy minimizes transfers while keeping payroll covered", () => {
  const env = environment({ budget: 1000000, wageBudget: 30000 });
  let applied = 0;
  const action = installStaffAction(env, {
    wageBill: () => ({ players: 20000, staff: 5000, creators: 0, total: 25000 }),
    budgetSplit: () => ({ committed: 20000, maxTransfer: 10000000 }),
    setTransferBudget: (state, requested) => {
      applied++;
      const team = state.teams[0];
      const transfer = Math.min(10000000, Math.round(requested / 10000) * 10000);
      const delta = transfer - team.budget;
      let change = Math.floor(delta / 52 / 1000) * 1000;
      const maximumChange = Math.round((team.wageBudget - 20000) / 1000) * 1000;
      if (change > maximumChange) change = maximumChange;
      const wage = team.wageBudget - change;
      if (wage < 20000) return { ok: false, error: "Unsafe split." };
      team.budget = transfer;
      team.wageBudget = wage;
      return { ok: true, split: { transfer, wage } };
    }
  });
  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });

  const result = action({
    op: "settings",
    autoManageFinances: true,
    autoManagePolicy: "wage-priority"
  }, env.state);

  assert.equal(result.staff.ok, true);
  assert.equal(applied, 1);
  assert.equal(env.hub.data(env.state).autoManagePolicy, "wage-priority");
  assert.equal(env.state.teams[0].budget, 10000);
  assert.equal(env.state.teams[0].wageBudget, 50000);
});

test("manual budget slider changes are preserved until a later finance change", () => {
  const env = environment({ budget: 1000000, wageBudget: 30000 });
  let applied = 0;
  const action = installStaffAction(env, {
    wageBill: () => ({ players: 20000, staff: 5000, creators: 0, total: 25000 }),
    budgetSplit: () => ({ committed: 20000, maxTransfer: 10000000 }),
    setTransferBudget: (state, requested) => {
      applied++;
      const team = state.teams[0];
      const transfer = Math.min(10000000, Math.round(requested / 10000) * 10000);
      let change = Math.floor((transfer - team.budget) / 52 / 1000) * 1000;
      const maximumChange = Math.round((team.wageBudget - 20000) / 1000) * 1000;
      if (change > maximumChange) change = maximumChange;
      const wage = team.wageBudget - change;
      if (wage < 20000) return { ok: false, error: "Unsafe split." };
      team.budget = transfer;
      team.wageBudget = wage;
      return { ok: true, split: { transfer, wage } };
    }
  });
  env.state.staff.push({
    id: 1, role: "financial_director", tier: "bad", name: "Financial Director", wage: 5000
  });
  assert.equal(action({
    op: "settings",
    autoManageFinances: true,
    autoManagePolicy: "transfer-surplus"
  }, env.state).staff.ok, true);
  assert.equal(applied, 1);

  assert.equal(env.engine.setTransferBudget(env.state, 300000).ok, true);
  env.engine.advance(env.state);

  assert.equal(applied, 2);
  assert.equal(env.state.teams[0].budget, 300000);
});

test("Scout role descriptions show player-scouting speed and report precision by tier", () => {
  const env = environment();
  const scoutRole = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "scout");

  assert.match(scoutRole.summary, /up to three Scouts.*shorten player-scouting jobs/);
  assert.match(scoutRole.tiers[0].desc, /Standard.*±3 points.*one report the following month.*20,000\/40,000/);
  assert.match(scoutRole.tiers[1].desc, /1\.3x speed.*±2 points.*one report the following month.*40,000\/80,000/);
  assert.match(scoutRole.tiers[2].desc, /1\.8x speed.*±1 point.*one report the following month.*80,000\/100,000/);
});

test("Assistant Coach tier descriptions explain the Auto-Train preference unlocks", () => {
  const env = environment();
  const coachRole = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "assistant_coach");

  assert.match(coachRole.tiers[0].desc, /1 day.*5%.*Auto-Train runs only sessions you manually fill.*will not fill empty slots/);
  assert.match(coachRole.tiers[0].desc, /Auto-Fill, skip-ceiling, and slot-strategy preferences stay locked/);
  assert.match(coachRole.tiers[1].desc, /2 days.*7%.*Auto-Fill.*skip-ceiling.*strategies stay locked/);
  assert.match(coachRole.tiers[2].desc, /2 days.*10%.*all slot-selection strategies.*prioritize learning a selected kickoff strategy instead of training players/);
});

test("Assistant Coach tiers apply the documented cooldown and training-gain values", () => {
  for (const [tier, cooldown, gain] of [
    ["bad", 6, 1.05],
    ["mid", 5, 1.07],
    ["best", 5, 1.10]
  ]) {
    const env = environment();
    env.state.staff.push({ id: 1, role: "assistant_coach", tier, name: "Coach", wage: 6000 });
    installStaffAction(env, { trainingGain: () => ({ 10: 1 }) });
    assert.equal(staff.reportFor(env.hub, env.state, env.engine).trainingCooldown, cooldown, tier);
    assert.equal(env.engine.trainingGain(env.state)[10], gain, tier);
  }
});

test("Engineer tiers describe their facility purchase and upkeep discounts", () => {
  const env = environment();
  const engineerRole = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "engineer");

  assert.match(engineerRole.summary, /facility purchase and upgrade costs.*monthly facility rent\/upkeep/);
  assert.match(engineerRole.tiers[0].desc, /15% off facility purchase and upgrade costs.*monthly facility rent\/upkeep.*Youth Academy costs.*Club Business building purchases/);
  assert.match(engineerRole.tiers[1].desc, /25% off facility purchase and upgrade costs.*monthly facility rent\/upkeep.*Youth Academy costs.*Club Business building purchases/);
  assert.match(engineerRole.tiers[2].desc, /40% off facility purchase and upgrade costs.*monthly facility rent\/upkeep.*Youth Academy costs.*Club Business building purchases/);
});

test("role descriptions document specialism bonuses and the staff-demand discount", () => {
  const env = environment();
  const report = staff.reportFor(env.hub, env.state, env.engine);
  const byKey = {};
  report.roles.forEach((role) => { byKey[role.key] = role; });

  // Scout: abroad-region shift and regional specialism bonus are documented.
  assert.match(byKey.scout.tiers[0].desc, /outside your region trade 5 points of Standard for Prodigy.*specialism region, 3 points move from Standard to Promising/);
  assert.match(byKey.scout.tiers[1].desc, /specialism region, 4 points move from Standard to Promising/);
  assert.match(byKey.scout.tiers[2].desc, /specialism region, 5 points move from Standard to Promising/);

  // Playstyle Coach: the specialism-match chance bonus is documented.
  assert.match(byKey.playstyle_coach.summary, /specialism matches your focus/);
  assert.match(byKey.playstyle_coach.tiers[0].desc, /specialism matches the focus, the win chance gains 4 points and the loss chance 2, capped at 50%/);
  assert.match(byKey.playstyle_coach.tiers[2].desc, /specialism matches the focus, the win chance gains 4 points and the loss chance 2, capped at 50%/);

  // Financial Director: the staff-demand discount is documented.
  assert.match(byKey.financial_director.summary, /player, content-creator, and staff wage demands/);
  assert.match(byKey.financial_director.tiers[0].desc, /staff hiring wages, signing fees, and renewal asks by 5% \(never for Financial Director hires themselves\)/);
  assert.match(byKey.financial_director.tiers[2].desc, /staff hiring wages, signing fees, and renewal asks by 15%/);
});

test("Youth Development Coach descriptions explain weekly Academy rating chances", () => {
  const env = environment();
  const coachRole = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "youth_coach");

  assert.match(coachRole.summary, /reachable potential.*season-start rating decline.*Youth Academy prospect growth/);
  assert.match(coachRole.tiers[0].desc, /aged 22 or younger.*15%.*aged 24\+.*10% weekly growth chance and \+0\.25 rating per success at ages 15-17.*chance falls by 5 percentage points and gain by 0\.05 every three years.*floors of 5% and \+0\.05/);
  assert.match(coachRole.tiers[1].desc, /aged 22 or younger.*30%.*aged 24\+.*20% weekly growth chance and \+0\.25 rating per success at ages 15-17.*chance falls by 5 percentage points and gain by 0\.05 every three years.*floors of 10% and \+0\.05/);
  assert.match(coachRole.tiers[2].desc, /aged 22 or younger.*50%.*aged 24\+.*30% weekly growth chance and \+0\.25 rating per success at ages 15-17.*chance falls by 5 percentage points and gain by 0\.05 every three years.*floors of 15% and \+0\.05/);
});

test("Playstyle Coach tiers disclose the confirmed win and loss development odds", () => {
  const env = environment();
  const coachRole = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "playstyle_coach");

  assert.match(coachRole.summary, /one of six playstyle focuses.*appear in a completed series/);
  assert.match(coachRole.tiers[0].desc, /main, secondary, or tertiary style.*25% chance of \+0\.05 after a win, or 12\.5% after a loss.*No roll on a draw/);
  assert.match(coachRole.tiers[1].desc, /40% chance of \+0\.05 after a win, or 20% after a loss/);
  assert.match(coachRole.tiers[2].desc, /40% chance of \+0\.1 after a win, or 20% after a loss/);
});

test("Loan Manager tiers disclose shared capacity and youth and non-youth development odds", () => {
  const env = environment();
  const role = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((item) => item.key === "loan_manager");

  assert.ok(role);
  assert.match(role.summary, /loan lists and incoming offers.*monthly reports.*immediate completion reports.*Happy \(70\)/);
  assert.match(role.tiers[0].desc, /2 active loans combined.*youth: 30%.*15%.*non-youth: 20%.*10%.*Appearance is not required/);
  assert.match(role.tiers[1].desc, /3 active loans combined.*youth: 40%.*20%.*non-youth: 30%.*15%.*Appearance is not required/);
  assert.match(role.tiers[2].desc, /5 active loans combined.*youth: 50%.*25%.*non-youth: 40%.*20%.*Appearance is not required/);
});

test("staff tier requirements follow the role-specific HQ mapping", () => {
  const hqNames = {
    1: "Gaming house",
    2: "Bootcamp house",
    3: "Training centre",
    4: "Performance centre",
    5: "Esports campus",
    6: "Flagship headquarters"
  };
  const expected = {
    scout: [3, 5],
    mental_coach: [4, 6],
    media_trainer: [1, 4],
    assistant_coach: [2, 4],
    engineer: [0, 0],
    physio: [4, 5],
    youth_coach: [3, 5],
    playstyle_coach: [4, 6],
    loan_manager: [3, 5],
    financial_director: [0, 0],
    data_analyst: [0, 0]
  };

  for (const [key, [tier2HQ, tier3HQ]] of Object.entries(expected)) {
    const env = environment();
    const role = staff.reportFor(env.hub, env.state, env.engine).roles
      .find((item) => item.key === key);
    assert.equal(role.tiers[0].unlocked, true, key + " Tier I is always available");
    assert.equal(role.tiers[1].requiredFacilityTier, tier2HQ, key + " Tier II HQ requirement");
    assert.equal(role.tiers[2].requiredFacilityTier, tier3HQ, key + " Tier III HQ requirement");
    if (tier2HQ) {
      assert.equal(role.tiers[1].requiredFacilityName, hqNames[tier2HQ], key + " Tier II HQ name");
    }
    if (tier3HQ) {
      assert.equal(role.tiers[2].requiredFacilityName, hqNames[tier3HQ], key + " Tier III HQ name");
    }

    if (tier2HQ > 0) {
      const lockedEnv = environment();
      const locked = staff.hire(lockedEnv.hub, lockedEnv.engine, lockedEnv.state, {
        role: key,
        tier: "mid"
      });
      assert.equal(locked.ok, false, key + " Tier II blocked without its HQ");
      assert.match(locked.error, new RegExp("requires " + hqNames[tier2HQ] + " \\(HQ Tier " + tier2HQ + "\\)"));

      const unlockedEnv = environment();
      setFacilityTier(unlockedEnv, tier2HQ);
      assert.equal(staff.hire(unlockedEnv.hub, unlockedEnv.engine, unlockedEnv.state, {
        role: key,
        tier: "mid"
      }).ok, true, key + " Tier II unlocked at its HQ");
    }

    if (tier3HQ > 0) {
      const lockedEnv = environment();
      setFacilityTier(lockedEnv, tier3HQ - 1);
      const locked = staff.hire(lockedEnv.hub, lockedEnv.engine, lockedEnv.state, {
        role: key,
        tier: "best"
      });
      assert.equal(locked.ok, false, key + " Tier III blocked below its HQ");
      assert.match(locked.error, new RegExp("requires " + hqNames[tier3HQ] + " \\(HQ Tier " + tier3HQ + "\\)"));

      const unlockedEnv = environment();
      setFacilityTier(unlockedEnv, tier3HQ);
      assert.equal(staff.hire(unlockedEnv.hub, unlockedEnv.engine, unlockedEnv.state, {
        role: key,
        tier: "best"
      }).ok, true, key + " Tier III unlocked at its HQ");
    }
  }

  const engineerEnv = environment();
  assert.equal(staff.hire(engineerEnv.hub, engineerEnv.engine, engineerEnv.state, {
    role: "engineer",
    tier: "best"
  }).ok, true, "Tier III Engineer is available without an HQ");

  const analystEnv = environment();
  assert.equal(staff.hire(analystEnv.hub, analystEnv.engine, analystEnv.state, {
    role: "data_analyst",
    tier: "best"
  }).ok, true, "Tier III Data Analyst is available without an HQ");
});

test("higher-tier staff already hired remain active after losing their HQ unlock", () => {
  const env = environment();
  env.state.staff.push({
    id: 1,
    role: "assistant_coach",
    tier: "mid",
    name: "Existing Coach",
    wage: 12500
  });

  const model = staff.reportFor(env.hub, env.state, env.engine);
  const coachRole = model.roles.find((role) => role.key === "assistant_coach");
  assert.equal(coachRole.hired[0].grandfathered, true);
  assert.equal(model.autoFillUnlocked, true);

  const upgrade = staff.hire(env.hub, env.engine, env.state, {
    role: "assistant_coach",
    tier: "best"
  });
  assert.equal(upgrade.ok, false);
  assert.match(upgrade.error, /requires Performance centre \(HQ Tier 4\)/);
  assert.equal(env.state.staff[0].tier, "mid");
});

test("Mental Coach, Media Trainer, and Physiotherapist descriptions explain their current effects", () => {
  const env = environment();
  const roles = staff.reportFor(env.hub, env.state, env.engine).roles;
  const byKey = Object.fromEntries(roles.map((role) => [role.key, role]));

  assert.match(byKey.mental_coach.tiers[0].desc, /restores 5%.*adds 3%.*chat replies, refusals, and accepted media offers/);
  assert.match(byKey.mental_coach.tiers[2].desc, /restores 20% of morale drops.*accepted media offers/);
  assert.match(byKey.mental_coach.tiers[0].desc, /reduces form loss after defeats by 10%/);
  assert.match(byKey.mental_coach.tiers[1].desc, /reduces form loss after defeats by 20%/);
  assert.match(byKey.mental_coach.tiers[2].desc, /reduces form loss after defeats by 30%/);
  assert.match(byKey.media_trainer.tiers[0].desc, /10% more club sponsorship income.*up to 3 days.*Club Business.*10% boost.*highest-paying offer/);
  assert.match(byKey.media_trainer.tiers[1].desc, /20% more club sponsorship income.*up to 4 days.*Club Business.*20% boost.*highest-paying offer/);
  assert.match(byKey.media_trainer.tiers[2].desc, /30% more club sponsorship income.*up to 5 days.*Club Business.*30% boost.*highest-paying offer/);
  assert.match(byKey.physio.summary, /newly applied player absences.*not shortened retroactively/);
  assert.match(byKey.physio.tiers[2].desc, /up to 35%.*at least 1 day/);
});

test("Media Trainer cooldown reductions use their tier limits and leave at least one day", () => {
  const expectedReductions = [
    { tier: "bad", days: 3 },
    { tier: "mid", days: 4 },
    { tier: "best", days: 5 }
  ];

  for (const { tier, days } of expectedReductions) {
    const env = environment();
    const player = { id: 10, teamId: 1, mediaFreeOn: "2026-09-20" };
    env.state.staff.push({ id: 1, role: "media_trainer", tier, name: "Media" });
    env.state.players = [player];
    env.state.mediaOffers = [{ id: 7, pid: player.id }];
    installStaffAction(env, {
      playerById: (state, id) => state.players.find((item) => item.id === id),
      acceptMediaOffer: () => ({ ok: true, until: "2026-09-10" })
    });

    env.engine.acceptMediaOffer(env.state, 7);
    const expectedDate = new Date(Date.UTC(2026, 8, 20 - days)).toISOString().slice(0, 10);
    assert.equal(player.mediaFreeOn, expectedDate);
  }

  const env = environment();
  const player = { id: 10, teamId: 1, mediaFreeOn: "2026-09-12" };
  env.state.staff.push({ id: 1, role: "media_trainer", tier: "best", name: "Media" });
  env.state.players = [player];
  env.state.mediaOffers = [{ id: 7, pid: player.id }];
  installStaffAction(env, {
    playerById: (state, id) => state.players.find((item) => item.id === id),
    acceptMediaOffer: () => ({ ok: true, until: "2026-09-10" })
  });

  env.engine.acceptMediaOffer(env.state, 7);
  assert.equal(player.mediaFreeOn, "2026-09-11");
});

test("Mental Coach tiers reduce morale loss from manually accepted media offers", () => {
  const expected = [
    { tier: "bad", morale: 60.5 },
    { tier: "mid", morale: 61 },
    { tier: "best", morale: 62 }
  ];

  for (const { tier, morale } of expected) {
    const env = environment();
    const player = { id: 10, teamId: 1, morale: 70 };
    env.state.staff.push({ id: 1, role: "mental_coach", tier, name: "Mental" });
    env.state.players = [player];
    env.state.teams[0].playerIds = [player.id];
    env.state.mediaOffers = [{ id: 7, pid: player.id }];
    installStaffAction(env, {
      playerById: (state, id) => state.players.find((item) => item.id === id),
      acceptMediaOffer: () => {
        player.morale -= 10;
        return { ok: true, until: "2026-09-10" };
      }
    });

    assert.equal(env.engine.acceptMediaOffer(env.state, 7).ok, true);
    assert.equal(player.morale, morale);
  }
});

test("Media Trainer offer preferences require the role and are configurable at every tier", () => {
  const env = environment();
  const action = installStaffAction(env);
  const data = env.hub.data(env.state);
  let response = action({ op: "settings", mediaAutoAcceptSafeOffers: true }, env.state);
  assert.equal(response.staff.ok, false);
  assert.match(response.staff.error, /Hire a Media Trainer/);
  assert.equal(staff.addonData(env.hub, env.state).mediaAutoAcceptSafeOffers, false);

  env.state.staff.push({ id: 1, role: "media_trainer", tier: "bad", name: "Media" });
  for (const tier of ["bad", "mid", "best"]) {
    env.state.staff[0].tier = tier;
    response = action({
      op: "settings",
      mediaAutoAcceptSafeOffers: true,
      mediaRecommendSafeOffers: false,
      mediaScheduleBlockedReports: true,
      mediaAutoAcceptReports: true
    }, env.state);
    assert.equal(response.staff.ok, true);
    assert.equal(data.mediaAutoAcceptSafeOffers, true);
    assert.equal(data.mediaRecommendSafeOffers, false);
    assert.equal(data.mediaScheduleBlockedReports, true);
    assert.equal(data.mediaAutoAcceptReports, true);
  }
  response = action({ op: "settings", mediaRecommendSafeOffers: true }, env.state);
  assert.equal(response.staff.ok, true);
  assert.equal(data.mediaRecommendSafeOffers, true);
  assert.equal(data.mediaAutoAcceptSafeOffers, false);
  response = action({ op: "settings", mediaAutoAcceptSafeOffers: true }, env.state);
  assert.equal(response.staff.ok, true);
  assert.equal(data.mediaAutoAcceptSafeOffers, true);
  assert.equal(data.mediaRecommendSafeOffers, false);
  response = action({ op: "settings", mediaAutoAcceptReports: "yes" }, env.state);
  assert.equal(response.staff.ok, false);
  assert.match(response.staff.error, /must be enabled or disabled/);
});

test("Media Trainer auto-accepts the highest-paying safe offer and reports availability", () => {
  const env = environment();
  const player = { id: 10, name: "Media Prospect", teamId: 1, morale: 70 };
  env.state.players = [player];
  env.state.teams[0].playerIds = [player.id];
  env.state.staff.push({ id: 1, role: "media_trainer", tier: "mid", name: "Media" });
  env.state.fixtures = [{ homeId: 1, awayId: 2, date: "2026-09-04", played: false }];
  const offers = [
    { id: 1, pid: player.id, kind: "regular", days: 4, fee: 500, brandName: "High Payout", expires: "2026-09-05" },
    { id: 2, pid: player.id, kind: "regular", days: 2, fee: 350, brandName: "Safe Payout", expires: "2026-09-05" },
    { id: 3, pid: player.id, kind: "regular", days: 1, fee: 300, brandName: "Lower Payout", expires: "2026-09-05" }
  ];
  env.state.hubPlusData = { "staff-rework": {
    schemaVersion: 1,
    mediaAutoAcceptSafeOffers: true,
    mediaAutoAcceptReports: true
  } };
  installStaffAction(env, {
    advance: (state) => {
      state.mediaOffers = offers;
      return { ok: true };
    },
    playerById: (state, id) => state.players.find((item) => item.id === id),
    acceptMediaOffer: (state, id) => {
      const offer = state.mediaOffers.find((item) => item.id === id);
      offer.accepted = true;
      player.absence = { media: true, until: "2026-09-02" };
      player.mediaFreeOn = "2026-09-10";
      return { ok: true, fee: offer.fee, until: player.absence.until };
    }
  });

  env.engine.advance(env.state);

  assert.equal(env.state.mediaOffers.find((offer) => offer.id === 1).accepted, undefined);
  assert.equal(env.state.mediaOffers.find((offer) => offer.id === 2).accepted, true);
  assert.equal(env.state.mediaOffers.find((offer) => offer.id === 3).accepted, undefined);
  const report = env.state.inbox[0].data.staffReworkMediaReport;
  assert.equal(report.sent.length, 1);
  assert.equal(report.sent[0].offerId, 2);
  assert.equal(report.sent[0].availableDate, "2026-09-03");
  assert.equal(report.sent[0].nextItem.name, "Scheduled match");
  assert.match(env.state.inbox[0].body, /Safe Payout for \$350/);
  assert.match(env.state.inbox[0].body, /available from 2026-09-03/);
  assert.match(env.state.inbox[0].body, /available before their next known schedule/);
  assert.match(env.state.inbox[0].body, /2026-09-04/);
});

test("Media Trainer recommends the highest-paying safe offer per player without accepting it", () => {
  const env = environment();
  const players = [
    { id: 10, name: "Player One", teamId: 1 },
    { id: 11, name: "Player Two", teamId: 1 },
    { id: 12, name: "Player Three", teamId: 1 }
  ];
  env.state.players = players;
  env.state.teams[0].playerIds = players.map((player) => player.id);
  env.state.staff.push({ id: 1, role: "media_trainer", tier: "mid", name: "Media" });
  env.state.fixtures = [{ homeId: 1, awayId: 2, date: "2026-09-03", played: false }];
  const offers = [
    { id: 1, pid: 10, kind: "regular", days: 4, fee: 1000, brandName: "Unsafe High", expires: "2026-09-06" },
    { id: 2, pid: 10, kind: "regular", days: 1, fee: 500, brandName: "Safe One", expires: "2026-09-06" },
    { id: 3, pid: 11, kind: "regular", days: 1, fee: 400, brandName: "Safe Two", expires: "2026-09-06" },
    { id: 4, pid: 12, kind: "regular", days: 4, fee: 900, brandName: "Blocked", expires: "2026-09-06" }
  ];
  env.state.mediaOffers = offers;
  env.state.hubPlusData = { "staff-rework": {
    schemaVersion: 1,
    mediaRecommendSafeOffers: true,
    mediaScheduleBlockedReports: true
  } };
  installStaffAction(env, {
    advance: () => ({ ok: true }),
    playerById: (state, id) => state.players.find((item) => item.id === id),
    acceptMediaOffer: () => assert.fail("Recommendation mode must leave acceptance to the user.")
  });

  env.engine.advance(env.state);

  assert.equal(env.state.inbox.length, 1);
  const message = env.state.inbox[0];
  const recommendations = message.data.staffReworkMediaRecommendationReport.recommendations;
  assert.deepEqual(recommendations.map((entry) => [entry.playerId, entry.offerId]), [[10, 2], [11, 3]]);
  assert.deepEqual(env.hub.data(env.state).mediaRecommendedOfferIds, [2, 3]);
  assert.equal(message.data.staffReworkMediaReport.blocked.length, 1);
  assert.match(message.body, /Safe One/);
  assert.match(message.body, /Safe Two/);
  assert.match(message.body, /No safe offer was found for Player Three/);
  assert.equal(offers.some((offer) => offer.accepted), false);

  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 1);
  env.state.mediaOffers.push({
    id: 5, pid: 10, kind: "regular", days: 1, fee: 700,
    brandName: "New Safe One", expires: "2026-09-06"
  });
  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 2);
  assert.equal(env.state.inbox[1].data.staffReworkMediaRecommendationReport.recommendations
    .find((entry) => entry.playerId === 10).offerId, 5);
});

test("Media Trainer skips known and possible schedule conflicts and reports once per pending batch", () => {
  const env = environment();
  const player = { id: 10, name: "Busy Player", teamId: 1, morale: 70 };
  env.state.players = [player];
  env.state.teams[0].playerIds = [player.id];
  env.state.staff.push({ id: 1, role: "media_trainer", tier: "bad", name: "Media" });
  env.state.fixtures = [{ homeId: 1, awayId: 2, date: "2026-09-03", played: false }];
  env.state.events = [{
    name: "World Championship",
    international: true,
    field: [],
    startDate: "2026-09-02",
    endDate: "2026-09-03"
  }];
  env.state.hubPlusData = { "staff-rework": {
    schemaVersion: 1,
    mediaAutoAcceptSafeOffers: true,
    mediaScheduleBlockedReports: true
  } };
  let offersAdded = false;
  installStaffAction(env, {
    advance: (state) => {
      if (!offersAdded) {
        state.mediaOffers = [
          { id: 1, pid: player.id, kind: "regular", days: 4, fee: 500, brandName: "Sponsor A" },
          { id: 2, pid: player.id, kind: "regular", days: 3, fee: 400, brandName: "Sponsor B" }
        ];
        offersAdded = true;
      }
      return { ok: true };
    },
    playerById: (state, id) => state.players.find((item) => item.id === id),
    acceptMediaOffer: () => {
      assert.fail("Conflicting offers must not be auto-accepted.");
    }
  });

  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 1);
  assert.match(env.state.inbox[0].body, /manually, but the player may miss games/);
  assert.match(env.state.inbox[0].body, /possible qualification/);
  assert.equal(env.state.inbox[0].data.staffReworkMediaReport.blocked.length, 1);
  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 1);
});

test("Media Trainer treats undrawn Modifier tournaments as possible schedule conflicts", () => {
  const env = environment();
  const player = { id: 10, name: "Tournament Player", teamId: 1 };
  env.state.players = [player];
  env.state.teams[0].playerIds = [player.id];
  env.state.staff.push({ id: 1, role: "media_trainer", tier: "mid", name: "Media" });
  env.state.uxMajors = { events: [{
    name: "Kick-Off Weekend",
    stage: "pending",
    field: [],
    startDate: "2026-09-03",
    endDate: "2026-09-05"
  }, {
    name: "Regional Challenger Cup",
    stage: "pending",
    region: "na",
    field: [],
    startDate: "2026-09-03",
    endDate: "2026-09-05"
  }] };
  env.state.userRegion = "eu";
  env.state.customTournaments = { events: [{
    name: "Custom Invitational",
    status: "pending",
    field: [],
    startDate: "2026-09-04",
    endDate: "2026-09-06"
  }] };
  env.state.mediaOffers = [{
    id: 1,
    pid: player.id,
    kind: "regular",
    days: 5,
    fee: 500,
    brandName: "Sponsor"
  }];
  env.state.hubPlusData = { "staff-rework": {
    schemaVersion: 1,
    mediaAutoAcceptSafeOffers: true,
    mediaScheduleBlockedReports: true
  } };
  let acceptCount = 0;
  installStaffAction(env, {
    advance: () => ({ ok: true }),
    playerById: (state, id) => state.players.find((item) => item.id === id),
    acceptMediaOffer: () => {
      acceptCount += 1;
      return { ok: true };
    }
  });

  env.engine.advance(env.state);

  assert.equal(acceptCount, 0);
  const conflicts = env.state.inbox[0].data.staffReworkMediaReport.blocked[0].conflicts;
  assert.deepEqual(conflicts.map((item) => [item.name, item.possible]), [
    ["Kick-Off Weekend", true],
    ["Custom Invitational", true]
  ]);
});

test("Media Trainer ignores Modifier tournaments whose drawn fields exclude the user's team", () => {
  const env = environment();
  const player = { id: 10, name: "Tournament Player", teamId: 1 };
  env.state.players = [player];
  env.state.teams[0].playerIds = [player.id];
  env.state.staff.push({ id: 1, role: "media_trainer", tier: "mid", name: "Media" });
  env.state.uxMajors = { events: [{
    name: "Kick-Off Weekend",
    stage: "groups",
    field: [2, 3],
    startDate: "2026-09-03",
    endDate: "2026-09-05"
  }] };
  env.state.customTournaments = { events: [{
    name: "Custom Invitational",
    status: "live",
    field: [{ teamId: 2 }, { teamId: 3 }],
    startDate: "2026-09-04",
    endDate: "2026-09-06"
  }] };
  env.state.mediaOffers = [{
    id: 1,
    pid: player.id,
    kind: "regular",
    days: 5,
    fee: 500,
    brandName: "Sponsor"
  }];
  env.state.hubPlusData = { "staff-rework": {
    schemaVersion: 1,
    mediaAutoAcceptSafeOffers: true
  } };
  let acceptCount = 0;
  installStaffAction(env, {
    advance: () => ({ ok: true }),
    playerById: (state, id) => state.players.find((item) => item.id === id),
    acceptMediaOffer: () => {
      acceptCount += 1;
      return { ok: true };
    }
  });

  env.engine.advance(env.state);

  assert.equal(acceptCount, 1);
});

test("Mental Coach reduces user-team form loss by its tier percentage", () => {
  const expected = [
    { tier: "bad", loss: 0.9 },
    { tier: "mid", loss: 0.8 },
    { tier: "best", loss: 0.7 }
  ];

  for (const { tier, loss } of expected) {
    const env = environment();
    installStaffAction(env);
    env.state.staff.push({ role: "mental_coach", tier });
    const player = { teamId: 1, form: 0, formLossCarry: 0 };

    for (let i = 0; i < 5; i += 1) {
      env.leagueHooks.applyFormLoss(env.state, player);
    }

    assert.equal(player.form, -Math.floor(loss * 5));
    assert.ok(Math.abs(player.formLossCarry - (loss * 5 % 1)) < 1e-9);
  }
});

test("Mental Coach reduction stacks with facility form-loss rates and excludes other teams", () => {
  const env = environment();
  installStaffAction(env, {
    FACILITIES: [{ loss: 0.85, floor: -5 }]
  });
  env.state.facility = { tier: 1 };
  env.state.staff.push({ role: "mental_coach", tier: "best" });
  const player = { teamId: 1, form: 0, formLossCarry: 0 };

  for (let i = 0; i < 5; i += 1) {
    env.leagueHooks.applyFormLoss(env.state, player);
  }

  assert.equal(player.form, -2);
  assert.ok(Math.abs(player.formLossCarry - 0.975) < 1e-9);

  const opponent = { teamId: 2, form: 0, formLossCarry: 0 };
  env.leagueHooks.applyFormLoss(env.state, opponent);
  assert.equal(opponent.form, -1);
});

test("Mental Coach preserves the facility form floor", () => {
  const facilities = Array.from({ length: 6 }, () => ({ loss: 0.85, floor: -5 }));
  facilities[5] = { loss: 0.25, floor: 0 };
  const env = environment();
  installStaffAction(env, { FACILITIES: facilities });
  env.state.facility = { tier: 6 };
  env.state.staff.push({ role: "mental_coach", tier: "bad" });
  const player = { teamId: 1, form: 0, formLossCarry: 0 };

  for (let i = 0; i < 5; i += 1) {
    env.leagueHooks.applyFormLoss(env.state, player);
  }

  assert.equal(player.form, 0);
  assert.ok(Math.abs(player.formLossCarry - 0.125) < 1e-9);
});

test("all Tier I staff roles have no signing fee in either economy", () => {
  const roles = [
    "scout", "mental_coach", "media_trainer", "assistant_coach", "engineer",
    "physio", "youth_coach", "playstyle_coach", "loan_manager", "data_analyst"
  ];

  for (const realMoney of [false, true]) {
    const env = environment({ budget: 0 });
    env.engine.realMoney = () => realMoney;
    for (const role of roles) {
      const hired = staff.hire(env.hub, env.engine, env.state, { role, tier: "bad" });
      assert.equal(hired.ok, true, role + " hire");
      assert.equal(hired.fee, 0, role + " fee");
      assert.equal(hired.wage > 0, true, role + " wage is still charged weekly");
      assert.equal(env.state.teams[0].budget, 0, role + " budget");
    }
    assert.deepEqual(env.state.ledger, []);
    const model = staff.reportFor(env.hub, env.state, env.engine);
    for (const role of model.roles) assert.equal(role.tiers[0].fee, 0, role.key);
  }
});

test("all Tier II staff roles have no signing fee in either economy", () => {
  const roles = [
    "scout", "mental_coach", "media_trainer", "assistant_coach", "engineer",
    "physio", "youth_coach", "playstyle_coach", "loan_manager", "data_analyst"
  ];

  for (const realMoney of [false, true]) {
    const env = environment({ budget: 0 });
    env.engine.realMoney = () => realMoney;
    setFacilityTier(env, 6);
    for (const role of roles) {
      const hired = staff.hire(env.hub, env.engine, env.state, { role, tier: "mid" });
      assert.equal(hired.ok, true, role + " Tier II hire");
      assert.equal(hired.fee, 0, role + " Tier II fee");
      assert.equal(hired.wage > 0, true, role + " Tier II wage is still charged weekly");
      assert.equal(env.state.teams[0].budget, 0, role + " Tier II does not affect budget");
    }
    assert.deepEqual(env.state.ledger, []);
    const model = staff.reportFor(env.hub, env.state, env.engine);
    for (const role of model.roles) assert.equal(role.tiers[1].fee, 0, role.key);
  }
});

test("Tier III signing fees are charged from the market candidate in both economy modes", () => {
  const expectedFees = {
    scout: [3200000, 144000],
    mental_coach: [3680000, 168000],
    media_trainer: [4000000, 184000],
    assistant_coach: [4800000, 224000],
    engineer: [0, 0],
    physio: [3520000, 160000],
    youth_coach: [4400000, 200000],
    playstyle_coach: [4400000, 200000],
    loan_manager: [4400000, 200000],
    financial_director: [4000000, 184000],
    data_analyst: [4000000, 184000]
  };

  for (const realMoney of [false, true]) {
    const env = environment({ budget: 100000000 });
    env.engine.realMoney = () => realMoney;
    setFacilityTier(env, 6);

    for (const [role, fees] of Object.entries(expectedFees)) {
      const expectedFee = fees[realMoney ? 1 : 0];
      const reportedRole = staff.reportFor(env.hub, env.state, env.engine).roles
        .find((item) => item.key === role);
      assert.equal(reportedRole.tiers[2].fee, expectedFee, role + " reported Tier III fee");

      const hired = staff.hire(env.hub, env.engine, env.state, { role, tier: "best" });
      assert.equal(hired.ok, true, role + " Tier III hire");
      // Phase B: the charged fee is the candidate's attribute-scaled asking fee;
      // it equals the plain tier fee only when the candidate's attributes average 10.
      const candidate = reportedRole.candidates.find((entry) => entry.tier === "best");
      assert.equal(hired.fee, candidate ? candidate.fee : expectedFee, role + " Tier III charged fee");
    }
  }
});

test("Engineer has no signing fee at any tier in either economy", () => {
  for (const realMoney of [false, true]) {
    const env = environment({ budget: 200000 });
    env.engine.realMoney = () => realMoney;
    // Engineer is a single-slot role, so mid/best are training upgrades that
    // carry a flat training cost but never a signing fee.
    const trainingCosts = { bad: 0, mid: 25000, best: 100000 };
    let expectedBudget = 200000;
    for (const tier of ["bad", "mid", "best"]) {
      const hired = staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier });
      assert.equal(hired.ok, true, "Engineer " + tier + " hire");
      assert.equal(hired.fee, 0, "Engineer " + tier + " signing fee");
      assert.equal(hired.trainingCost, trainingCosts[tier], "Engineer " + tier + " training cost");
      expectedBudget -= trainingCosts[tier];
      assert.equal(env.state.teams[0].budget, expectedBudget, "Engineer " + tier + " budget");
    }
    // Only the two training costs hit the ledger; no signing fees.
    assert.equal(env.state.ledger.length, 2);
    assert.ok(env.state.ledger.every((entry) => /training cost/.test(entry.note)));
    const engineer = staff.reportFor(env.hub, env.state, env.engine).roles
      .find((role) => role.key === "engineer");
    assert.deepEqual(engineer.tiers.map((tier) => tier.fee), [0, 0, 0]);
  }
});

test("Playstyle Coach focus is validated, saved, and exposed to the UI model", () => {
  const env = environment();
  setFacilityTier(env, 4);
  staff.hire(env.hub, env.engine, env.state, { role: "playstyle_coach", tier: "mid" });
  const action = installStaffAction(env);

  const invalid = action({ op: "playstyle-focus", focus: "plus" }, env.state);
  assert.equal(invalid.staff.ok, false);
  assert.equal(env.hub.data(env.state).playstyleFocus, "bruiser");

  const selected = action({ op: "playstyle-focus", focus: "anticipate" }, env.state);
  assert.equal(selected.staff.ok, true);
  const model = staff.reportFor(env.hub, env.state, env.engine);
  assert.equal(model.playstyleFocus, "anticipate");
  assert.deepEqual(model.playstyleOptions.map((style) => style.id), [
    "bruiser", "relentless", "tiki_taka", "anticipate", "technical", "trickster"
  ]);
});

test("Playstyle Coach develops only participating matching players once per completed series", () => {
  const env = environment();
  const players = [
    { id: 1, name: "Main Match", rating: 70, ratingExact: 70, potential: 90 },
    { id: 2, name: "Secondary Match", rating: 71, ratingExact: 71, potential: 90 },
    { id: 3, name: "Tertiary Match", rating: 72, ratingExact: 72, potential: 90 },
    { id: 4, name: "Unused Substitute", rating: 73, ratingExact: 73, potential: 90 },
    { id: 5, name: "At Ceiling", rating: 99, ratingExact: 99, potential: 99 }
  ];
  env.state.teams[0].playerIds = players.map((player) => player.id);
  env.state.players = players;
  env.state.playstyles = {
    1: { main: "anticipate", extra: [] },
    2: { main: "technical", extra: ["anticipate"] },
    3: { main: "technical", extra: ["relentless", "anticipate"] },
    4: { main: "anticipate", extra: [] },
    5: { main: "anticipate", extra: [] }
  };
  env.state.inbox = [];
  env.state.nextId = 12;
  setFacilityTier(env, 4);
  staff.hire(env.hub, env.engine, env.state, { role: "playstyle_coach", tier: "mid" });
  staff.addonData(env.hub, env.state).playstyleFocus = "anticipate";
  const fixture = {
    id: 88,
    homeId: 1,
    awayId: 2,
    homeWins: 2,
    awayWins: 1,
    played: false,
    games: [
      { homeLines: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 5 }], awayLines: [{ id: 90 }] },
      { homeLines: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 5 }], awayLines: [{ id: 90 }] }
    ]
  };
  env.state.fixtures = [fixture];
  installStaffAction(env, {
    playerById: (state, id) => state.players.find((player) => player.id === id),
    reachableCeiling: (player) => player.potential,
    simulateFixture: (state, match) => {
      match.played = true;
      return match;
    }
  });

  env.hub.engine.simulateFixture(env.state, fixture, () => 0.2);
  assert.equal(players[0].ratingExact, 70.05);
  assert.equal(players[1].ratingExact, 71.05);
  assert.equal(players[2].ratingExact, 72.05);
  assert.equal(players[3].ratingExact, 73);
  assert.equal(players[4].ratingExact, 99);
  assert.equal(env.state.inbox.length, 1);
  assert.equal(env.state.inbox[0].type, "board");
  assert.equal(env.state.nextId, 13);
  assert.match(env.state.inbox[0].body, /gained \+0\.05 rating/);
  const report = env.state.inbox[0].data.staffReworkPlaystyleReport;
  assert.deepEqual(report.players.map((player) => player.match), ["main", "secondary", "tertiary", "main"]);
  assert.deepEqual(report.players.map((player) => player.developed), [true, true, true, false]);
  assert.deepEqual(report.players.map((player) => player.reason), [
    "developed", "developed", "developed", "at-ceiling"
  ]);
  assert.match(env.state.inbox[0].body, /already at the rating ceiling/);

  env.hub.engine.simulateFixture(env.state, fixture, () => 0);
  assert.equal(env.state.inbox.length, 1);
  assert.equal(players[0].ratingExact, 70.05);
});

test("Playstyle Coach reports missed rolls and draws as distinct outcomes", () => {
  const env = environment();
  const player = { id: 1, name: "Focused Player", rating: 80, ratingExact: 80, potential: 90 };
  env.state.teams[0].playerIds = [player.id];
  env.state.players = [player];
  env.state.playstyles = { 1: { main: "anticipate", extra: [] } };
  env.state.inbox = [];
  setFacilityTier(env, 4);
  staff.hire(env.hub, env.engine, env.state, { role: "playstyle_coach", tier: "mid" });
  staff.addonData(env.hub, env.state).playstyleFocus = "anticipate";
  installStaffAction(env, {
    playerById: (state, id) => state.players.find((item) => item.id === id),
    reachableCeiling: (item) => item.potential,
    simulateFixture: (_state, fixture) => {
      fixture.played = true;
      return fixture;
    }
  });

  const fixture = (id, homeWins, awayWins) => ({
    id,
    homeId: 1,
    awayId: 2,
    homeWins,
    awayWins,
    played: false,
    games: [{ homeLines: [{ id: player.id }], awayLines: [{ id: 90 }] }]
  });
  const loss = fixture(89, 0, 1);
  env.hub.engine.simulateFixture(env.state, loss, () => 0.99);
  const missedReport = env.state.inbox[0].data.staffReworkPlaystyleReport;
  assert.equal(missedReport.players[0].reason, "chance-missed");
  assert.match(env.state.inbox[0].body, /development roll did not trigger an increase \(20% chance\)/);

  const draw = fixture(90, 1, 1);
  env.hub.engine.simulateFixture(env.state, draw, () => {
    throw new Error("A draw should not roll for development.");
  });
  const drawReport = env.state.inbox[1].data.staffReworkPlaystyleReport;
  assert.equal(drawReport.players[0].reason, "draw-no-roll");
  assert.match(env.state.inbox[1].body, /no development roll because the series was a draw/);
});

test("Playstyle Coach reads built-in player profiles from the game snapshot", () => {
  const env = environment();
  const player = { id: 1, name: "Built-in Trickster", rating: 80, ratingExact: 80, potential: 90 };
  const playerWithStaleSaveProfile = { id: 2, name: "Snapshot Profile", rating: 81, ratingExact: 81, potential: 90 };
  env.state.teams[0].playerIds = [player.id, playerWithStaleSaveProfile.id];
  env.state.players = [player, playerWithStaleSaveProfile];
  env.state.playstyles = { 2: { main: "technical", plus: false, extra: [] } };
  setFacilityTier(env, 4);
  staff.hire(env.hub, env.engine, env.state, { role: "playstyle_coach", tier: "mid" });
  staff.addonData(env.hub, env.state).playstyleFocus = "trickster";
  const fixture = {
    id: 91,
    homeId: 1,
    awayId: 3,
    homeWins: 2,
    awayWins: 1,
    played: false,
    games: [{ homeLines: [{ id: player.id }, { id: playerWithStaleSaveProfile.id }], awayLines: [] }]
  };
  env.state.fixtures = [fixture];
  installStaffAction(env, {
    playerById: (state, id) => state.players.find((candidate) => candidate.id === id),
    reachableCeiling: (candidate) => candidate.potential,
    simulateFixture: (state, match) => {
      match.played = true;
      return match;
    }
  });
  env.snapshotHandlers[0]({
    playstyles: {
      1: { main: "trickster", plus: true, extra: ["technical"] },
      2: { main: "trickster", plus: true, extra: ["technical"] }
    }
  }, env.state);

  env.hub.engine.simulateFixture(env.state, fixture, () => 0);

  assert.equal(player.ratingExact, 80.05);
  assert.equal(playerWithStaleSaveProfile.ratingExact, 81.05);
  assert.deepEqual(env.state.inbox[0].data.staffReworkPlaystyleReport.players.map((entry) => entry.match), [
    "main", "main"
  ]);
});

test("Playstyle Coach uses half its win chance after a loss", () => {
  const env = environment();
  const player = { id: 1, name: "Focused Player", rating: 80, ratingExact: 80, potential: 90 };
  env.state.teams[0].playerIds = [player.id];
  env.state.players = [player];
  env.state.playstyles = { 1: { main: "technical", extra: [] } };
  setFacilityTier(env, 4);
  staff.hire(env.hub, env.engine, env.state, { role: "playstyle_coach", tier: "mid" });
  staff.addonData(env.hub, env.state).playstyleFocus = "technical";
  const fixture = {
    id: 89,
    homeId: 1,
    awayId: 2,
    homeWins: 1,
    awayWins: 2,
    played: false,
    games: [{ homeLines: [{ id: player.id }], awayLines: [] }]
  };
  env.state.fixtures = [fixture];
  installStaffAction(env, {
    playerById: (state, id) => state.players.find((candidate) => candidate.id === id),
    reachableCeiling: (candidate) => candidate.potential,
    simulateFixture: (state, match) => {
      match.played = true;
      return match;
    }
  });

  env.hub.engine.simulateFixture(env.state, fixture, () => 0.2);

  assert.equal(player.ratingExact, 80);
  const report = env.state.inbox[0].data.staffReworkPlaystyleReport;
  assert.equal(report.outcome, "loss");
  assert.equal(report.players[0].chance, 0.20);
  assert.equal(report.players[0].developed, false);
});

test("Playstyle Coach rolls match the configured tier odds at their thresholds", () => {
  const scenarios = [
    { tier: "bad", outcome: "win", roll: 0.249, chance: 0.25, gain: 0.05, developed: true },
    { tier: "bad", outcome: "win", roll: 0.25, chance: 0.25, gain: 0.05, developed: false },
    { tier: "bad", outcome: "loss", roll: 0.124, chance: 0.125, gain: 0.05, developed: true },
    { tier: "bad", outcome: "loss", roll: 0.125, chance: 0.125, gain: 0.05, developed: false },
    { tier: "mid", outcome: "win", roll: 0.399, chance: 0.40, gain: 0.05, developed: true },
    { tier: "mid", outcome: "win", roll: 0.40, chance: 0.40, gain: 0.05, developed: false },
    { tier: "mid", outcome: "loss", roll: 0.199, chance: 0.20, gain: 0.05, developed: true },
    { tier: "mid", outcome: "loss", roll: 0.20, chance: 0.20, gain: 0.05, developed: false },
    { tier: "best", outcome: "win", roll: 0.399, chance: 0.40, gain: 0.1, developed: true },
    { tier: "best", outcome: "win", roll: 0.40, chance: 0.40, gain: 0.1, developed: false },
    { tier: "best", outcome: "loss", roll: 0.199, chance: 0.20, gain: 0.1, developed: true },
    { tier: "best", outcome: "loss", roll: 0.20, chance: 0.20, gain: 0.1, developed: false }
  ];

  for (const scenario of scenarios) {
    const env = environment();
    setFacilityTier(env, scenario.tier === "best" ? 6 : scenario.tier === "mid" ? 4 : 0);
    const player = { id: 1, name: "Focused Player", rating: 80, ratingExact: 80, potential: 90 };
    env.state.teams[0].playerIds = [player.id];
    env.state.players = [player];
    env.state.playstyles = { 1: { main: "technical", extra: [] } };
    staff.hire(env.hub, env.engine, env.state, { role: "playstyle_coach", tier: scenario.tier });
    staff.addonData(env.hub, env.state).playstyleFocus = "technical";
    const fixture = {
      id: 90,
      homeId: 1,
      awayId: 2,
      homeWins: scenario.outcome === "win" ? 2 : 1,
      awayWins: scenario.outcome === "win" ? 1 : 2,
      played: false,
      games: [{ homeLines: [{ id: player.id }], awayLines: [] }]
    };
    env.state.fixtures = [fixture];
    installStaffAction(env, {
      playerById: (state, id) => state.players.find((candidate) => candidate.id === id),
      reachableCeiling: (candidate) => candidate.potential,
      simulateFixture: (state, match) => {
        match.played = true;
        return match;
      }
    });

    env.hub.engine.simulateFixture(env.state, fixture, () => scenario.roll);
    const report = env.state.inbox[0].data.staffReworkPlaystyleReport;
    assert.equal(report.players[0].chance, scenario.chance, scenario.tier + " " + scenario.outcome);
    assert.equal(report.players[0].ratingGain, scenario.gain, scenario.tier + " gain");
    assert.equal(report.players[0].developed, scenario.developed, scenario.tier + " roll " + scenario.roll);
    assert.equal(player.ratingExact, scenario.developed ? 80 + scenario.gain : 80);
  }
});

test("default hires take distinct market candidate names without reusing staff names", () => {
  const env = environment();
  const first = staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" });
  const second = staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.notEqual(env.state.staff[0].name, env.state.staff[1].name);
  // Phase B: hired names come from the persistent market; the hired candidates
  // leave the market, so no remaining candidate duplicates a current staff name.
  const remaining = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "scout").candidates
    .filter((candidate) => candidate.tier === "bad")
    .map((candidate) => candidate.name);
  assert.ok(!remaining.includes(env.state.staff[0].name));
  assert.ok(!remaining.includes(env.state.staff[1].name));
});

test("single-slot roles are upgraded rather than duplicated", () => {
  const env = environment();
  const first = staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "bad" });
  const memberId = env.state.staff[0].id;
  const upgraded = staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "best" });
  assert.equal(first.ok, true);
  assert.equal(upgraded.ok, true);
  assert.equal(env.state.staff.length, 1);
  assert.equal(env.state.staff[0].id, memberId);
  assert.equal(env.state.staff[0].tier, "best");
  const budgetBeforeInvalidUpgrade = env.state.teams[0].budget;
  const invalidUpgrade = staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "mid" });
  assert.equal(invalidUpgrade.ok, false);
  assert.equal(env.state.teams[0].budget, budgetBeforeInvalidUpgrade);
  assert.equal(env.state.staff[0].tier, "best");
});

test("staff hires and upgrades must fit the weekly wage budget", () => {
  const hireEnv = environment({ wageBudget: 0 });
  installStaffAction(hireEnv);
  const rejectedHire = staff.hire(hireEnv.hub, hireEnv.engine, hireEnv.state, {
    role: "engineer",
    tier: "bad"
  });
  assert.equal(rejectedHire.ok, false);
  assert.match(rejectedHire.error, /weekly wage budget room/);
  assert.equal(hireEnv.state.staff.length, 0);

  const upgradeEnv = environment();
  setFacilityTier(upgradeEnv, 6);
  installStaffAction(upgradeEnv);
  const first = staff.hire(upgradeEnv.hub, upgradeEnv.engine, upgradeEnv.state, {
    role: "engineer",
    tier: "bad"
  });
  assert.equal(first.ok, true);
  const member = upgradeEnv.state.staff.find((item) => item.role === "engineer");
  const currentWage = member.wage;
  // Upgrading is training: it keeps the member's wage, so even with zero wage
  // budget room the upgrade succeeds and the wage does not change.
  upgradeEnv.state.teams[0].wageBudget = currentWage;

  const trainingUpgrade = staff.hire(upgradeEnv.hub, upgradeEnv.engine, upgradeEnv.state, {
    role: "engineer",
    tier: "best"
  });
  assert.equal(trainingUpgrade.ok, true);
  assert.equal(member.tier, "best");
  assert.equal(member.wage, currentWage);
});

test("staff hiring is blocked when the existing weekly wage room is negative", () => {
  const env = environment({ wageBudget: 299 });
  installStaffAction(env);
  env.state.staff.push({ id: 1, role: "engineer", tier: "bad", wage: 300 });

  const result = staff.hire(env.hub, env.engine, env.state, {
    role: "scout",
    tier: "bad"
  });

  assert.equal(result.ok, false);
  assert.match(result.error, /weekly wage budget room/);
  assert.equal(env.state.staff.length, 1);
});

test("staff capacity is validated", () => {
  const env = environment({ budget: 1000000 });
  assert.equal(staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" }).ok, true);
  assert.equal(staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" }).ok, true);
  assert.equal(staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" }).ok, true);
  const fourth = staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" });
  assert.equal(fourth.ok, false);
  assert.equal(env.state.staff.length, 3);
});

test("busy scouts cannot be fired", () => {
  const env = environment();
  staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" });
  env.state.scouts = { jobs: [{ scoutId: env.state.staff[0].id }] };
  const result = staff.fire(env.engine, env.state, env.state.staff[0].id);
  assert.equal(result.ok, false);
  assert.equal(env.state.staff.length, 1);
});

test("Scouts assigned to the Youth Academy cannot be fired", () => {
  const env = environment();
  setFacilityTier(env, 3);
  staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "mid" });
  const scoutId = env.state.staff[0].id;
  env.engine.isYouthAcademyScoutAssigned = (_state, id) => id === scoutId;

  const result = staff.fire(env.engine, env.state, scoutId);
  assert.equal(result.ok, false);
  assert.match(result.error, /assigned to the Youth Academy/);
  assert.equal(env.state.staff.length, 1);
});

test("normal scouting jobs use a hired Scout who is not assigned to the Youth Academy", () => {
  const env = environment();
  staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" });
  staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" });
  const academyScoutId = env.state.staff[0].id;
  const availableScoutId = env.state.staff[1].id;
  env.state.scouts = { jobs: [] };

  const engine = {
    isYouthAcademyScoutAssigned: (_state, scoutId) => scoutId === academyScoutId
  };
  installStaffAction(env, {
    ...engine,
    startScouting: (state) => {
      const selected = state.staff.find((member) => member.role === "scout");
      state.scouts.jobs.push({
        scoutId: selected.id,
        startDate: state.currentDate,
        endDate: "2026-09-10"
      });
      return { ok: true };
    }
  });

  const result = env.hub.engine.startScouting(env.state, 10, () => 0);
  assert.equal(result.ok, true);
  assert.equal(env.state.scouts.jobs[0].scoutId, availableScoutId);
  assert.equal(env.state.staff.length, 2);
});

test("player careers cannot hire manager staff", () => {
  const env = environment();
  env.state.mode = "player";
  const result = staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" });
  assert.equal(result.ok, false);
  assert.equal(env.state.staff.length, 0);
});

test("staff with insufficient Tier III signing budget are rejected", () => {
  const env = environment({ budget: 1000 });
  setFacilityTier(env, 5);
  const result = staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "best" });
  assert.equal(result.ok, false);
  assert.equal(env.state.staff.length, 0);
  assert.equal(env.state.teams[0].budget, 1000);
});

test("Finance bill rows show Staff Rework roles for numeric, string, or missing IDs", () => {
  const env = environment();
  setFacilityTier(env, 2);
  staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" });
  staff.hire(env.hub, env.engine, env.state, { role: "assistant_coach", tier: "mid" });
  installStaffAction(env);
  const snapshot = {
    econ: {
      billRows: [
        { kind: "staff", id: env.state.staff[0].id, sub: "Scout" },
        { kind: "staff", id: String(env.state.staff[1].id), sub: "Scout" },
        { kind: "staff", id: "missing-id", name: env.state.staff[1].name, sub: "Scout" },
        { kind: "staff", id: 999, name: "Unknown", sub: "Unmatched staff" }
      ]
    }
  };
  env.snapshotHandlers[0](snapshot, env.state);

  assert.equal(snapshot.econ.billRows[0].sub, "Scout · Tier I");
  assert.equal(snapshot.econ.billRows[1].sub, "Assistant Coach · Tier II");
  assert.equal(snapshot.econ.billRows[2].sub, "Assistant Coach · Tier II");
  assert.equal(snapshot.econ.billRows[3].sub, "Unmatched staff");
});

test("Staff Rework does not generate monthly expense mail", () => {
  const env = environment();
  const state = env.state;
  state.ledger = [
    { date: "2026-07-31", kind: "staff", amount: -999, note: "Old signing fee" },
    { date: "2026-08-05", kind: "wages", amount: -100, note: "Staff wages" },
    { date: "2026-08-10", kind: "staff", amount: -200, note: "Signing fee" },
    { date: "2026-08-12", kind: "staff", amount: -60, note: "Signed Tier II Mental Coach: Prior Hire" },
    { date: "2026-08-15", kind: "facility", amount: -300, note: "Facility rent and upkeep" },
    { date: "2026-08-20", kind: "facility", amount: -400, note: "Club store" },
    { date: "2026-08-25", kind: "sponsor", amount: 500, note: "Business revenue" }
  ];
  assert.equal(staff.hire(env.hub, env.engine, state, { role: "scout", tier: "bad" }).ok, true);
  assert.equal(staff.hire(env.hub, env.engine, state, { role: "engineer", tier: "bad" }).ok, true);
  env.hub.has = () => false;
  installStaffAction(env, { advance: () => ({ ok: true }) });
  const data = env.hub.data(state);
  Object.assign(data, {
    schemaVersion: 1,
    autoTrainEnabled: false,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    wagePaidTo: "2026-08-25",
    rentMonth: state.currentDate.slice(0, 7)
  });

  env.hub.engine.advance(state);
  assert.deepEqual(state.inbox || [], []);
  assert.ok(state.ledger.some((entry) => entry.note === "Staff Rework wages: Scout"));
  state.currentDate = "2026-10-01";
  env.hub.engine.advance(state);
  assert.deepEqual(state.inbox || [], []);
});

test("Staff Rework supplies facility upkeep without the incompatible Facility Rent add-on", () => {
  const env = environment();
  env.hub.has = () => false;
  installStaffAction(env, {
    facilityBoard: () => ({ list: [{ price: 100000 }] })
  });

  const board = env.hub.engine.facilityBoard(env.state);
  assert.equal(board.list[0].upkeep, 1500);
  assert.equal(board.upkeep, 0);
  assert.equal(board.upkeepRate, 0.015);
});

test("assistant coach training settings unlock by tier", () => {
  const env = environment();
  const action = installStaffAction(env);
  const data = env.hub.data(env.state);

  let response = action({ op: "settings", autoTrainEnabled: false }, env.state);
  assert.equal(response.staff.ok, false);
  assert.match(response.staff.error, /Hire an Assistant Coach/);
  assert.deepEqual(data, {});

  env.state.staff.push({ id: 1, role: "assistant_coach", tier: "bad", name: "Coach", wage: 6000 });
  response = action({ op: "settings", autoTrainEnabled: false }, env.state);
  assert.equal(response.staff.ok, true);
  assert.equal(data.autoTrainEnabled, false);
  response = action({ op: "settings", autoFill: false }, env.state);
  assert.equal(response.staff.ok, false);
  assert.match(response.staff.error, /Tier II Assistant Coach/);
  response = action({ op: "settings", trainingStrategy: "focus-repeat" }, env.state);
  assert.equal(response.staff.ok, false);
  assert.match(response.staff.error, /Tier III Assistant Coach/);

  env.state.staff[0].tier = "mid";
  response = action({ op: "settings", autoFill: false }, env.state);
  assert.equal(response.staff.ok, true);
  assert.equal(data.autoFill, false);
  response = action({ op: "settings", skipCapped: true }, env.state);
  assert.equal(response.staff.ok, true);
  assert.equal(data.skipCapped, true);
  response = action({ op: "settings", trainingStrategy: "focus-repeat" }, env.state);
  assert.equal(response.staff.ok, false);
  assert.match(response.staff.error, /Tier III Assistant Coach/);

  env.state.staff[0].tier = "best";
  response = action({ op: "settings", trainingStrategy: "focus-repeat" }, env.state);
  assert.equal(response.staff.ok, true);
  assert.equal(data.trainingStrategy, "focus-repeat");
  response = action({ op: "settings", trainingStrategy: "unknown" }, env.state);
  assert.equal(response.staff.ok, false);
  assert.equal(data.trainingStrategy, "focus-repeat");

  for (const [tier, autoFillUnlocked, trainingStrategyUnlocked] of [
    ["bad", false, false],
    ["mid", true, false],
    ["best", true, true]
  ]) {
    env.state.staff[0].tier = tier;
    const model = staff.reportFor(env.hub, env.state, env.engine);
    assert.equal(model.autoTrainUnlocked, true);
    assert.equal(model.autoFillUnlocked, autoFillUnlocked);
    assert.equal(model.trainingStrategyUnlocked, trainingStrategyUnlocked);
  }
});

test("kickoff training preference is Tier III-only and validates available strategies", () => {
  const env = environment();
  let spanishLearned = false;
  const action = installStaffAction(env, {
    kickoffBookView: () => ({
      strats: ["delay", "fake", "directional", "spanish", "wall"]
        .map((id) => ({ id, learned: id === "spanish" && spanishLearned }))
    }),
    trainKickoffStrat: () => ({ ok: true })
  });
  const data = env.hub.data(env.state);
  env.state.staff.push({ id: 1, role: "assistant_coach", tier: "bad", name: "Coach", wage: 6000 });

  let response = action({ op: "settings", kickoffTrainingEnabled: true }, env.state);
  assert.equal(response.staff.ok, false);
  assert.match(response.staff.error, /Tier III Assistant Coach/);
  env.state.staff[0].tier = "mid";
  response = action({ op: "settings", kickoffTrainingStrategy: "fake" }, env.state);
  assert.equal(response.staff.ok, false);
  assert.match(response.staff.error, /Tier III Assistant Coach/);

  env.state.staff[0].tier = "best";
  response = action({ op: "settings", kickoffTrainingEnabled: true }, env.state);
  assert.equal(response.staff.ok, true);
  response = action({ op: "settings", kickoffTrainingStrategy: "spanish" }, env.state);
  assert.equal(response.staff.ok, true);
  assert.equal(data.kickoffTrainingEnabled, true);
  assert.equal(data.kickoffTrainingStrategy, "spanish");
  response = action({ op: "settings", kickoffTrainingStrategy: "unknown" }, env.state);
  assert.equal(response.staff.ok, false);
  assert.equal(data.kickoffTrainingStrategy, "spanish");

  const model = staff.reportFor(env.hub, env.state, env.engine);
  assert.equal(model.kickoffTrainingUnlocked, true);
  assert.equal(model.kickoffTrainingAvailable, true);
  assert.equal(model.kickoffTrainingEnabled, true);
  assert.equal(model.kickoffTrainingActive, true);
  assert.deepEqual(model.kickoffTrainingOptions.map((option) => option.id),
    ["delay", "fake", "directional", "spanish", "wall"]);
  spanishLearned = true;
  assert.equal(staff.reportFor(env.hub, env.state, env.engine).kickoffTrainingActive, false);
});

test("Auto-Train runs for Assistant Coach Tiers I, II, and III", () => {
  for (const tier of ["bad", "mid", "best"]) {
    const env = environment();
    const state = env.state;
    state.staff.push({ id: 1, role: "assistant_coach", tier, name: "Coach", wage: 6000 });
    state.training = { lastDate: null, slots: [{ pid: 10 }] };
    let runs = 0;
    let ready = true;
    installStaffAction(env, {
      advance: () => ({ ok: true }),
      trainingPlan: () => state.training.slots,
      trainingReady: () => ready,
      runTraining: () => { runs++; ready = false; return { ok: true }; }
    });
    Object.assign(env.hub.data(state), {
      schemaVersion: 1,
      autoTrainEnabled: true,
      autoFill: false,
      skipCapped: false,
      trainingStrategy: "random",
      wagePaidTo: state.currentDate,
      rentMonth: state.currentDate.slice(0, 7)
    });

    env.hub.engine.advance(state);
    assert.equal(runs, 1, tier);
  }
});

test("Auto-Train spends sessions on the selected kickoff strategy, then resumes player training", () => {
  const env = environment();
  const state = env.state;
  state.staff.push({ id: 1, role: "assistant_coach", tier: "best", name: "Coach", wage: 24000 });
  state.training = { lastDate: null, slots: [{ pid: 10 }] };
  let ready = true;
  let kickoffSessions = 0;
  let playerTrainingRuns = 0;
  installStaffAction(env, {
    advance: () => ({ ok: true }),
    trainingReady: () => ready,
    trainingPlan: () => state.training.slots,
    kickoffBookView: () => ({
      strats: [{ id: "fake", learned: kickoffSessions >= 2 }]
    }),
    trainKickoffStrat: (_save, strategy) => {
      assert.equal(strategy, "fake");
      kickoffSessions += 1;
      ready = false;
      return { ok: true };
    },
    runTraining: () => {
      playerTrainingRuns += 1;
      ready = false;
      return { ok: true };
    }
  });
  Object.assign(env.hub.data(state), {
    schemaVersion: 1,
    autoTrainEnabled: true,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    kickoffTrainingEnabled: true,
    kickoffTrainingStrategy: "fake",
    wagePaidTo: state.currentDate,
    rentMonth: state.currentDate.slice(0, 7)
  });

  env.hub.engine.advance(state);
  assert.equal(kickoffSessions, 1);
  assert.equal(playerTrainingRuns, 0);
  ready = true;
  env.hub.engine.advance(state);
  assert.equal(kickoffSessions, 2);
  assert.equal(playerTrainingRuns, 0);
  ready = true;
  env.hub.engine.advance(state);
  assert.equal(kickoffSessions, 2);
  assert.equal(playerTrainingRuns, 1);
});

test("saved kickoff preference does not fall back to player training when the game API is unavailable", () => {
  const env = environment();
  const state = env.state;
  state.staff.push({ id: 1, role: "assistant_coach", tier: "best", name: "Coach", wage: 24000 });
  state.training = { lastDate: null, slots: [{ pid: 10 }] };
  let playerTrainingRuns = 0;
  const logs = [];
  installStaffAction(env, {
    advance: () => ({ ok: true }),
    trainingReady: () => true,
    trainingPlan: () => state.training.slots,
    runTraining: () => { playerTrainingRuns += 1; return { ok: true }; }
  });
  env.hub.log = (message) => logs.push(message);
  Object.assign(env.hub.data(state), {
    schemaVersion: 1,
    autoTrainEnabled: true,
    autoFill: false,
    kickoffTrainingEnabled: true,
    kickoffTrainingStrategy: "delay",
    wagePaidTo: state.currentDate,
    rentMonth: state.currentDate.slice(0, 7)
  });

  env.hub.engine.advance(state);
  assert.equal(playerTrainingRuns, 0);
  assert.match(logs[0], /kickoff-training APIs are unavailable/);
});

test("Auto-Train runs when ready before an advance clears training readiness", () => {
  const env = environment();
  const state = env.state;
  state.staff.push({ id: 1, role: "assistant_coach", tier: "bad", name: "Coach", wage: 6000 });
  state.training = { lastDate: null, slots: [{ pid: 10 }] };
  let ready = true;
  let runs = 0;
  installStaffAction(env, {
    advance: () => {
      ready = false;
      return { ok: true };
    },
    trainingPlan: () => state.training.slots,
    trainingReady: () => ready,
    runTraining: () => {
      runs += 1;
      ready = false;
      return { ok: true };
    }
  });
  Object.assign(env.hub.data(state), {
    schemaVersion: 1,
    autoTrainEnabled: true,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    wagePaidTo: state.currentDate,
    rentMonth: state.currentDate.slice(0, 7)
  });

  env.hub.engine.advance(state);
  assert.equal(runs, 1);
});

test("Tier I Auto-Train does not fill empty slots or run when all slots are empty", () => {
  const env = environment();
  const state = env.state;
  state.staff.push({ id: 1, role: "assistant_coach", tier: "bad", name: "Coach", wage: 6000 });
  state.players = [{ id: 10, teamId: 1, age: 18, rating: 60, potential: 90 }];
  state.training = { lastDate: null, slots: Array.from({ length: 5 }, () => ({ pid: null })) };
  let slotUpdates = 0;
  let runs = 0;
  let ready = true;
  installStaffAction(env, {
    advance: () => ({ ok: true }),
    trainingPlan: (save) => save.training.slots,
    trainableIds: (save) => save.players.map((player) => player.id),
    playerById: (save, id) => save.players.find((player) => player.id === id),
    setTrainingSlot: () => { slotUpdates += 1; },
    trainingReady: () => ready,
    runTraining: () => { runs += 1; ready = false; return { ok: true }; }
  });
  Object.assign(env.hub.data(state), {
    schemaVersion: 1,
    autoTrainEnabled: true,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    wagePaidTo: state.currentDate,
    rentMonth: state.currentDate.slice(0, 7)
  });

  env.hub.engine.advance(state);
  assert.equal(slotUpdates, 0);
  assert.equal(runs, 0);
  assert.deepEqual(state.training.slots.map((slot) => slot.pid), [null, null, null, null, null]);
});

test("Tier I Auto-Train runs manually filled slots without filling the rest", () => {
  const env = environment();
  const state = env.state;
  state.staff.push({ id: 1, role: "assistant_coach", tier: "bad", name: "Coach", wage: 6000 });
  state.players = [{ id: 10, teamId: 1, age: 18, rating: 60, potential: 90 }];
  state.training = {
    lastDate: null,
    slots: [{ pid: 10 }, { pid: null }, { pid: null }, { pid: null }, { pid: null }]
  };
  let slotUpdates = 0;
  let runs = 0;
  let ready = true;
  installStaffAction(env, {
    advance: () => ({ ok: true }),
    trainingPlan: (save) => save.training.slots,
    trainableIds: (save) => save.players.map((player) => player.id),
    playerById: (save, id) => save.players.find((player) => player.id === id),
    setTrainingSlot: () => { slotUpdates += 1; },
    trainingReady: () => ready,
    runTraining: () => { runs += 1; ready = false; return { ok: true }; }
  });
  Object.assign(env.hub.data(state), {
    schemaVersion: 1,
    autoTrainEnabled: true,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    wagePaidTo: state.currentDate,
    rentMonth: state.currentDate.slice(0, 7)
  });

  env.hub.engine.advance(state);
  assert.equal(slotUpdates, 0);
  assert.equal(runs, 1);
  assert.deepEqual(state.training.slots.map((slot) => slot.pid), [10, null, null, null, null]);
});

test("Staff Rework staff persist and Auto-Train runs for orgless teams", () => {
  const env = environment();
  const state = env.state;
  state.teams[0].orgless = true;
  state.u64 = {};
  state.training = { lastDate: null, slots: [{ pid: 10 }] };
  let ready = true;
  let runs = 0;
  const action = installStaffAction(env, {
    advance: () => {
      state.staff = [];
      ready = false;
      return { ok: true };
    },
    trainingPlan: (save) => save.training.slots,
    trainingReady: () => ready,
    runTraining: () => {
      runs += 1;
      ready = false;
      return { ok: true };
    }
  });
  const hired = action({ op: "hire", role: "assistant_coach", tier: "bad" }, state);
  assert.equal(hired.staff.ok, true);
  assert.equal(env.hub.data(state).orglessStaffRoster.length, 1);

  state.staff = [];
  env.hub.engine.advance(state);
  assert.equal(runs, 1);
  assert.equal(state.staff.length, 1);
  assert.equal(state.staff[0].role, "assistant_coach");

  state.staff = [];
  const model = staff.reportFor(env.hub, state, env.engine);
  assert.equal(model.roster.length, 1);
  assert.equal(state.staff[0].role, "assistant_coach");
});

test("Orgless Playstyle Coach reports and rolls on the internal league result path", () => {
  const env = environment();
  const state = env.state;
  const player = { id: 1, name: "Orgless Player", rating: 70, ratingExact: 70, potential: 90 };
  const fixture = {
    id: 41,
    homeId: 1,
    awayId: 2,
    homeWins: 2,
    awayWins: 1,
    played: false,
    games: [{ homeLines: [{ id: player.id }], awayLines: [{ id: 2 }] }]
  };
  state.teams[0].orgless = true;
  state.u64 = {};
  state.teams[0].playerIds = [player.id];
  state.players = [player];
  state.playstyles = { 1: { main: "anticipate", extra: [] } };
  state.fixtures = [fixture];
  state.inbox = [];
  installStaffAction(env, {
    playerById: (save, id) => save.players.find((item) => item.id === id),
    reachableCeiling: (item) => item.potential
  });
  staff.hire(env.hub, env.engine, state, { role: "playstyle_coach", tier: "bad" });
  staff.addonData(env.hub, state).playstyleFocus = "anticipate";

  state.staff = [];
  env.engine.applyUserResult(state, fixture, { homeGoals: 2, oppGoals: 1 }, () => 0);

  assert.equal(state.inbox.length, 1);
  assert.equal(state.inbox[0].title, "Playstyle Coach development report");
  assert.equal(state.inbox[0].data.staffReworkPlaystyleReport.fixtureId, fixture.id);
  assert.equal(player.ratingExact, 70.05);
  assert.equal(state.staff.length, 1);
  assert.equal(state.staff[0].role, "playstyle_coach");
});

test("Orgless Playstyle Coach processes a completed fixture on nextUserSeries", () => {
  const env = environment();
  const state = env.state;
  const player = { id: 1, name: "Orgless Player", rating: 70, ratingExact: 70, potential: 90 };
  const fixture = {
    id: 42,
    homeId: 1,
    awayId: 2,
    homeWins: 2,
    awayWins: 1,
    played: true,
    games: [{ homeLines: [{ id: player.id }], awayLines: [{ id: 2 }] }]
  };
  state.teams[0].orgless = true;
  state.u64 = {};
  state.teams[0].playerIds = [player.id];
  state.players = [player];
  state.playstyles = { 1: { main: "anticipate", extra: [] } };
  state.fixtures = [fixture];
  state.inbox = [];
  installStaffAction(env, {
    playerById: (save, id) => save.players.find((item) => item.id === id),
    reachableCeiling: (item) => item.potential,
    nextUserSeries: (save, _random, fixtureId) => {
      save.fixtures = save.fixtures.filter((item) => item.id !== fixtureId);
      return null;
    }
  });
  staff.hire(env.hub, env.engine, state, { role: "playstyle_coach", tier: "bad" });
  staff.addonData(env.hub, state).playstyleFocus = "anticipate";

  state.staff = [];
  env.engine.nextUserSeries(state, () => 0, fixture.id);
  state.inbox = state.inbox.filter((message) => message.type !== "board");

  assert.equal(state.inbox.length, 1);
  assert.equal(state.inbox[0].type, "info");
  assert.equal(state.inbox[0].title, "Playstyle Coach development report");
  assert.equal(state.inbox[0].data.staffReworkPlaystyleReport.fixtureId, fixture.id);
  assert.equal(player.ratingExact, 70.05);
  assert.equal(state.staff.length, 1);
  assert.equal(state.staff[0].role, "playstyle_coach");
});

test("orgless Staff Rework staff are restored when the club signs with an organization", () => {
  const env = environment();
  const state = env.state;
  state.teams[0].orgless = true;
  state.u64 = {};
  const action = installStaffAction(env);
  const hired = action({ op: "hire", role: "assistant_coach", tier: "bad" }, state);
  assert.equal(hired.staff.ok, true);

  state.staff = [];
  state.teams[0].orgless = false;
  const model = staff.reportFor(env.hub, state, env.engine);
  assert.equal(model.roster.length, 1);
  assert.equal(model.roster[0].role, "assistant_coach");
  assert.equal(state.staff[0].role, "assistant_coach");
  assert.equal(Object.prototype.hasOwnProperty.call(
    env.hub.data(state), "orglessStaffRoster"
  ), false);
});

test("auto-fill completes all slots and follows the selected growth strategy", () => {
  const env = environment();
  const state = env.state;
  state.staff.push({ id: 1, role: "assistant_coach", tier: "best", name: "Coach", wage: 24000 });
  state.players = [
    { id: 10, teamId: 1, age: 19, rating: 60, ratingExact: 60, potential: 95 },
    { id: 20, teamId: 1, age: 17, rating: 70, ratingExact: 70, potential: 80 },
    { id: 30, teamId: 1, age: 20, rating: 70, ratingExact: 70, potential: 90 }
  ];
  state.training = { lastDate: null, slots: Array.from({ length: 5 }, () => ({ pid: null })) };
  const engine = {
    advance: () => ({ ok: true }),
    trainingPlan: (save) => save.training.slots,
    trainableIds: (save) => save.players.map((player) => player.id),
    playerById: (save, id) => save.players.find((player) => player.id === id),
    setTrainingSlot: (save, index, playerId) => { save.training.slots[index] = { pid: playerId }; },
    trainingReady: () => true,
    runTraining: () => ({ ok: true })
  };
  const action = installStaffAction(env, engine);
  const data = env.hub.data(state);
  Object.assign(data, {
    schemaVersion: 1,
    autoTrainEnabled: true,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "focus-repeat",
    wagePaidTo: state.currentDate,
    rentMonth: state.currentDate.slice(0, 7),
    rentArrears: 0,
    rentMissedMonths: 0,
    facilityBanUntil: null
  });

  env.hub.engine.advance(state, () => 0);
  assert.deepEqual(state.training.slots.map((slot) => slot.pid), [10, 10, 10, 10, 10]);

  assert.equal(action({ op: "settings", trainingStrategy: "focus-varied" }, state).staff.ok, true);
  env.hub.engine.advance(state, () => 0);
  assert.deepEqual(state.training.slots.map((slot) => slot.pid), [10, 30, 20, 10, 30]);

  assert.equal(action({ op: "settings", trainingStrategy: "random" }, state).staff.ok, true);
  env.hub.engine.advance(state, () => 0.99);
  assert.deepEqual(state.training.slots.map((slot) => slot.pid), [20, 20, 20, 20, 20]);
});

test("assistant coach cooldown and training gain apply through engine hooks", () => {
  const env = environment();
  const state = env.state;
  state.currentDate = "2026-09-06";
  state.training = { lastDate: "2026-09-01", slots: [{ pid: 10 }] };
  state.teams[0].playerIds = [10];
  state.teams[0].followers = 10000;
  state.players = [{ id: 10, teamId: 1, rating: 70, ratingExact: 70, potential: 90 }];
  state.staff.push({ id: 1, role: "assistant_coach", tier: "best", name: "Coach", wage: 24000 });
  state.staff.push({ id: 2, role: "media_trainer", tier: "best", name: "Media", wage: 21000 });
  state.staff.push({ id: 3, role: "youth_coach", tier: "best", name: "Youth Coach", wage: 21500 });

  function daysBetween(from, to) {
    return Math.round((new Date(to + "T00:00:00Z") - new Date(from + "T00:00:00Z")) / 86400000);
  }
  function addDays(date, days) {
    const result = new Date(date + "T00:00:00Z");
    result.setUTCDate(result.getUTCDate() + days);
    return result.toISOString().slice(0, 10);
  }
  function baseTrainingReady(save) {
    return !save.training.lastDate || daysBetween(save.training.lastDate, save.currentDate) >= 7;
  }

  Object.assign(env.engine, {
    TRAIN_COOLDOWN_DAYS: 7,
    generateLeague: () => state,
    advance: () => ({ ok: true }),
    startScouting: () => ({ ok: true }),
    trainingReady: baseTrainingReady,
    trainingDaysLeft: (save) => Math.max(0, 7 - daysBetween(save.training.lastDate, save.currentDate)),
    trainingGain: () => ({ 10: 1 }),
    trainingPlan: (save) => save.training.slots,
    trainableIds: () => [10],
    setTrainingSlot: (save, index, playerId) => {
      save.training.slots[index] = { pid: playerId };
    },
    playerById: (save, id) => save.players.find((player) => player.id === id),
    daysBetween,
    addDays,
    runTraining: (save) => {
      if (!baseTrainingReady(save)) return { ok: false, error: "cooldown" };
      save.players[0].ratingExact += 1;
      save.players[0].rating = Math.floor(save.players[0].ratingExact);
      save.training.lastDate = save.currentDate;
      return { ok: true };
    },
    reachableCeiling: () => 90,
    teamWages: () => 0,
    wageBill: () => ({ players: 0, staff: 0, creators: 0, total: 0 }),
    sponsorIncome: () => 1000,
    bumpFollowers: (_save, target, amount) => {
      target.followers = (target.followers || 0) + amount;
      return amount;
    },
    facilityUpgradeCost: () => 1000,
    facilityBoard: () => ({ list: [] }),
    buyFacility: () => ({ ok: true })
  });
  env.hub.state = () => state;
  env.hub.engine = env.engine;
  env.hub.onSnapshot = () => {};
  env.hub.action = () => {};
  env.hub.log = () => {};
  env.hub.get = (where, name) => where === "league" ? env.engine[name] : undefined;
  env.hub.replace = (where, name, wrap) => {
    if (where !== "league" || typeof env.engine[name] !== "function") return false;
    env.engine[name] = wrap(env.engine[name]);
    return true;
  };

  staff.install(env.hub);
  assert.equal(env.engine.reachableCeiling({ teamId: 1, age: 18, potential: 90 }), 93);
  assert.equal(env.engine.reachableCeiling({
    teamId: 1, age: 18, potential: 90, youthAcademyCoachBonusApplied: 3
  }), 90);
  assert.equal(env.engine.trainingReady(state), true);
  assert.equal(staff.reportFor(env.hub, state, env.engine).trainingCooldown, 5);
  assert.equal(env.engine.trainingGain(state)[10], 1.1);
  const result = env.engine.runTraining(state);
  assert.equal(result.ok, true);
  assert.equal(state.training.lastDate, state.currentDate);
  assert.ok(state.players[0].ratingExact > 71);
  assert.equal(env.engine.sponsorIncome(state, state.teams[0]), 1300);
  assert.equal(env.engine.bumpFollowers(state, state.players[0], 100), 130);

  const data = env.hub.data(state);
  Object.assign(data, {
    schemaVersion: 1,
    autoTrainEnabled: false,
    autoFill: false,
    skipCapped: false,
    wagePaidTo: "2026-11-30",
    rentMonth: "2026-08",
    rentArrears: 0,
    rentMissedMonths: 0,
    facilityBanUntil: null
  });
  state.currentDate = "2026-11-30";
  state.teams[0].budget = 0;
  state.facility = { tier: 2, paid: 100000 };
  env.engine.advance(state);
  assert.equal(state.facility, null);
  assert.ok(data.facilityBanUntil);
  assert.equal(env.engine.buyFacility(state, 2).ok, false);
});

test("kickoff menu readiness and training action use the Assistant Coach cooldown", () => {
  const env = environment();
  const state = env.state;
  state.currentDate = "2026-09-06";
  state.training = { lastDate: "2026-09-01", slots: [] };
  state.staff.push({ id: 1, role: "assistant_coach", tier: "best", name: "Coach", wage: 24000 });
  const daysBetween = (from, to) => Math.round(
    (new Date(to + "T00:00:00Z") - new Date(from + "T00:00:00Z")) / 86400000
  );
  installStaffAction(env, {
    daysBetween,
    addDays: (date, days) => {
      const result = new Date(date + "T00:00:00Z");
      result.setUTCDate(result.getUTCDate() + days);
      return result.toISOString().slice(0, 10);
    },
    kickoffBookView: (save) => {
      const elapsed = daysBetween(save.training.lastDate, save.currentDate);
      return {
        club: true,
        ready: elapsed >= 7,
        daysLeft: Math.max(0, 7 - elapsed),
        strats: [{ id: "delay", learned: false }]
      };
    },
    trainKickoffStrat: (save) => {
      if (daysBetween(save.training.lastDate, save.currentDate) < 7) {
        return { ok: false, error: "cooldown" };
      }
      save.training.lastDate = save.currentDate;
      save.training.lastKind = "kickoff";
      return { ok: true };
    }
  });

  const available = env.engine.kickoffBookView(state);
  assert.equal(available.ready, true);
  assert.equal(available.daysLeft, 0);
  assert.equal(available.club, true);
  const trained = env.engine.trainKickoffStrat(state, "delay");
  assert.equal(trained.ok, true);
  assert.equal(state.training.lastDate, state.currentDate);
  assert.equal(state.training.lastKind, "kickoff");

  state.currentDate = "2026-09-10";
  const waiting = env.engine.kickoffBookView(state);
  assert.equal(waiting.ready, false);
  assert.equal(waiting.daysLeft, 1);
  const premature = env.engine.trainKickoffStrat(state, "delay");
  assert.equal(premature.ok, false);
  assert.equal(state.training.lastDate, "2026-09-06");
});

test("Phase A contracts: hire sets 1-5 season end date and rejects invalid lengths", () => {
  const env = environment();
  setFacilityTier(env, 6);
  assert.equal(staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad", seasons: 0 }).ok, false);
  assert.equal(staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad", seasons: 6 }).ok, false);
  const res = staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad", name: "Scout A", seasons: 3 });
  assert.equal(res.ok, true);
  assert.equal(res.contractSeasons, 3);
  assert.equal(res.contractEnd, "2029-09-01");
  assert.equal(env.state.staff[0].contractEnd, "2029-09-01");
  assert.equal(env.state.staff[0].wage, 4500);
});

test("Phase A contracts: old saves get 2-season contracts from current date and keep existing wage", () => {
  const env = environment();
  env.state.currentDate = "2028-03-15";
  env.state.staff.push({ id: 1, role: "engineer", tier: "bad", name: "Legacy Eng", wage: 4321, hiredOn: "2024-01-01" });
  const report = staff.reportFor(env.hub, env.state, env.engine);
  assert.equal(env.state.staff[0].contractSeasons, 2);
  assert.equal(env.state.staff[0].contractEnd, "2030-03-15");
  assert.equal(env.state.staff[0].wage, 4321);
  assert.equal(report.roster[0].wage, 4321);
  assert.equal(report.roster[0].contractEnd, "2030-03-15");
});

test("Phase A contracts: renewal-window, 1-week, and expiry emails cancel searches and remove staff", () => {
  const env = environment();
  env.state.currentDate = "2026-09-01";
  env.state.inbox = [];
  env.state.nextId = 1;
  let academyAssigned = true;
  let academyCancelled = 0;
  installStaffAction(env, {
    advance: (save) => {
      const d = new Date(save.currentDate + "T00:00:00Z");
      d.setUTCDate(d.getUTCDate() + 1);
      save.currentDate = d.toISOString().slice(0, 10);
    },
    isYouthAcademyScoutAssigned: (_save, id) => academyAssigned && id === 1,
    cancelYouthAcademyScoutSearch: (_save, id) => {
      if (academyAssigned && id === 1) {
        academyAssigned = false;
        academyCancelled += 1;
        return { ok: true, cancelled: 1, forfeitedCost: 20000 };
      }
      return { ok: true, cancelled: 0, forfeitedCost: 0 };
    }
  });
  staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad", name: "Expiring Scout", seasons: 1 });
  // Jump into the 11-month renewal window (contract ends 2027-09-01, so the
  // window opens 335 days earlier; 2026-10-02 leaves 334 days)
  env.state.currentDate = "2026-10-02";
  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 1);
  assert.match(env.state.inbox[0].title, /renewal window open/);
  assert.match(env.state.inbox[0].body, /about 11 months left/);
  assert.match(env.state.inbox[0].body, /currently on a scouting search/);

  // Advancing again inside the window does not resend the renewal email.
  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 1);

  // Jump near 1-week threshold (2027-08-25)
  env.state.currentDate = "2027-08-24";
  env.engine.advance(env.state);
  assert.equal(env.state.inbox.length, 2);
  assert.match(env.state.inbox[1].title, /1 week/);
  assert.match(env.state.inbox[1].body, /currently on a scouting search/);

  // Advance onto expiry day (2027-09-01)
  env.state.currentDate = "2027-08-31";
  env.engine.advance(env.state);
  assert.equal(academyCancelled, 1);
  assert.equal(academyAssigned, false);
  assert.equal(env.state.staff.length, 0);
  assert.equal(env.state.inbox.length, 3);
  assert.match(env.state.inbox[2].title, /expired/);
  assert.match(env.state.inbox[2].body, /not refunded and no report was produced/);
});

test("Phase A contracts: renewal only opens in last 11 months, checks wage room, and extends end date", () => {
  const env = environment({ wageBudget: 10000 });
  env.state.currentDate = "2026-09-01";
  staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad", name: "Renew Scout", seasons: 1 });
  // Too early (> 335 days remaining)
  const early = staff.renew(env.hub, env.engine, env.state, { id: 1, seasons: 2 });
  assert.equal(early.ok, false);
  assert.match(early.error, /11 months/);

  // Move into the final 11 months and simulate an old lower wage to exercise wage-room check
  env.state.currentDate = "2027-04-01";
  env.state.staff[0].wage = 1000;
  env.state.teams[0].wageBudget = 3000; // only 2000 room, asking wage 4500 needs +3500
  const blocked = staff.renew(env.hub, env.engine, env.state, { id: 1, seasons: 2 });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /wage budget room/);

  env.state.teams[0].wageBudget = 10000;
  const renewed = staff.renew(env.hub, env.engine, env.state, { id: 1, seasons: 2 });
  assert.equal(renewed.ok, true);
  assert.equal(renewed.contractEnd, "2029-09-01");
  assert.equal(renewed.wage, 4500);
});

test("Phase A contracts: firing charges 50% severance capped at 52 weeks and blocks if unaffordable", () => {
  const env = environment({ budget: 10000000 });
  env.state.currentDate = "2026-09-01";
  // 5-year contract at 4500/wk: 50% of ~260 weeks = 130 weeks, capped at 52 weeks = 234,000
  staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "bad", name: "Cap Eng", seasons: 5 });
  assert.equal(staff.severanceFor(env.engine, env.state, env.state.staff[0]), 52 * 4500);

  env.state.teams[0].budget = 100000;
  const blocked = staff.fire(env.engine, env.state, 1, env.hub);
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /severance/);
  assert.equal(env.state.staff.length, 1);

  env.state.teams[0].budget = 500000;
  const fired = staff.fire(env.engine, env.state, 1, env.hub);
  assert.equal(fired.ok, true);
  assert.equal(fired.severance, 234000);
  assert.equal(env.state.teams[0].budget, 500000 - 234000);
  assert.equal(env.state.ledger.at(-1).amount, -234000);
});

test("Phase A contracts: upgrading is training and keeps the wage and contract untouched", () => {
  const env = environment({ budget: 500000 });
  setFacilityTier(env, 3);
  env.state.currentDate = "2026-09-01";
  staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "bad", name: "Up Eng", seasons: 5 });
  const hiredWage = env.state.staff[0].wage;
  const upgraded = staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "best", seasons: 3 });
  assert.equal(upgraded.ok, true);
  assert.equal(upgraded.contractEnd, "2031-09-01");
  assert.equal(env.state.staff[0].wage, hiredWage);
  assert.equal(env.state.staff[0].hiredOn, "2026-09-01");
  assert.equal(env.state.staff[0].contractSeasons, 5);
  // Training charges a flat training cost but no signing fee and no severance
  assert.equal(upgraded.trainingCost, 100000);
  assert.equal(upgraded.fee, 0);
  assert.equal(env.state.teams[0].budget, 400000);
  assert.equal(env.state.ledger.length, 1);

  // The higher tier only takes financial effect at renewal.
  env.state.currentDate = "2031-04-01";
  const renewed = staff.renew(env.hub, env.engine, env.state, { id: 1, seasons: 1 });
  assert.equal(renewed.ok, true);
  assert.ok(renewed.wage > hiredWage);
  assert.equal(renewed.contractEnd, "2032-09-01");
});

test("training upgrades set attributes to the new tier band floor without touching wage or contract", () => {
  const env = environment();
  env.state.hubPlusData = { "staff-rework": { saveSeed: "reroll-test-seed" } };
  setFacilityTier(env, 2);
  env.state.currentDate = "2026-09-01";
  staff.reportFor(env.hub, env.state, env.engine);
  staff.hire(env.hub, env.engine, env.state, { role: "assistant_coach", tier: "bad", name: "Roll Coach", seasons: 2 });
  const member = env.state.staff[0];
  // Tier I rolls inside the 3-8 band (the HQ no longer shifts the band).
  assert.ok(member.attributes.training >= 3 && member.attributes.training <= 8,
    "training is " + member.attributes.training);
  const wageBefore = member.wage;
  const endBefore = member.contractEnd;

  const upgraded = staff.hire(env.hub, env.engine, env.state, { role: "assistant_coach", tier: "mid" });
  assert.equal(upgraded.ok, true);
  // The attribute is set to the Tier II band floor (9) ...
  assert.equal(member.attributes.training, 9);
  // ... while wage and contract stay untouched.
  assert.equal(member.wage, wageBefore);
  assert.equal(member.contractEnd, endBefore);
  assert.equal(member.tier, "mid");

  // Tier III sets the floor of the 15-20 band (15).
  setFacilityTier(env, 6);
  const maxed = staff.hire(env.hub, env.engine, env.state, { role: "assistant_coach", tier: "best" });
  assert.equal(maxed.ok, true);
  assert.equal(member.attributes.training, 15);

  // The floor is deterministic: the same setup reproduces it exactly.
  const env2 = environment();
  env2.state.hubPlusData = { "staff-rework": { saveSeed: "reroll-test-seed" } };
  setFacilityTier(env2, 2);
  env2.state.currentDate = "2026-09-01";
  staff.reportFor(env2.hub, env2.state, env2.engine);
  staff.hire(env2.hub, env2.engine, env2.state, { role: "assistant_coach", tier: "bad", name: "Roll Coach", seasons: 2 });
  staff.hire(env2.hub, env2.engine, env2.state, { role: "assistant_coach", tier: "mid" });
  assert.equal(env2.state.staff[0].attributes.training, upgraded.attributes.training);

  // A member whose attribute already exceeds the new band keeps it: training
  // never makes anyone worse.
  const physioEnv = environment();
  physioEnv.state.hubPlusData = { "staff-rework": { saveSeed: "reroll-test-seed" } };
  setFacilityTier(physioEnv, 4);
  physioEnv.state.currentDate = "2026-09-01";
  staff.reportFor(physioEnv.hub, physioEnv.state, physioEnv.engine);
  staff.hire(physioEnv.hub, physioEnv.engine, physioEnv.state, { role: "physio", tier: "bad", name: "Roll Physio" });
  physioEnv.state.staff[0].attributes.treatment = 20;
  const physioUpgrade = staff.hire(physioEnv.hub, physioEnv.engine, physioEnv.state, { role: "physio", tier: "mid" });
  assert.equal(physioUpgrade.ok, true);
  assert.equal(physioEnv.state.staff[0].attributes.treatment, 20);
});

test("Phase B market: a new save generates the market and hires take candidate attributes", () => {
  const env = environment();
  setFacilityTier(env, 0);
  // reportFor initializes the persistent market
  const model = staff.reportFor(env.hub, env.state, env.engine);
  const scoutRole = model.roles.find((role) => role.key === "scout");
  assert.ok(scoutRole.candidates.length >= 4, "Scout Tier I candidates exist");
  const candidate = scoutRole.candidates.find((entry) => entry.tier === "bad");
  assert.ok(candidate && candidate.name && candidate.listedOn);
  assert.ok(candidate.attributes && Object.keys(candidate.attributes).length > 0);

  const hired = staff.hire(env.hub, env.engine, env.state, { role: "scout", tier: "bad" });
  assert.equal(hired.ok, true);
  assert.equal(hired.name, candidate.name);
  assert.deepEqual(env.state.staff[0].attributes, candidate.attributes);
  // The hired candidate left the market
  const after = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "scout").candidates;
  assert.ok(!after.some((entry) => entry.id === candidate.id));
});

test("Phase B market: an explicit listingId that already left is rejected", () => {
  const env = environment();
  setFacilityTier(env, 0);
  const model = staff.reportFor(env.hub, env.state, env.engine);
  const candidate = model.roles.find((role) => role.key === "scout")
    .candidates.find((entry) => entry.tier === "bad");
  const first = staff.hire(env.hub, env.engine, env.state, {
    role: "scout", tier: "bad", listingId: candidate.id
  });
  assert.equal(first.ok, true);
  const second = staff.hire(env.hub, env.engine, env.state, {
    role: "scout", tier: "bad", listingId: candidate.id
  });
  assert.equal(second.ok, false);
  assert.match(second.error, /no longer available/);
});

test("Phase B market: hires and renewals are reduced by the Financial Director discount", () => {
  const env = environment();
  setFacilityTier(env, 6);
  // Hire a Financial Director first (its own demand is never discounted)
  const fd = staff.hire(env.hub, env.engine, env.state, { role: "financial_director", tier: "bad" });
  assert.equal(fd.ok, true);
  const fdMember = env.state.staff.find((member) => member.role === "financial_director");
  fdMember.attributes = { negotiation: 10 };

  // A Physiotherapist hire is discounted by the FD's 5% tier discount
  const before = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "physio").candidates.find((entry) => entry.tier === "bad");
  const hired = staff.hire(env.hub, env.engine, env.state, { role: "physio", tier: "bad" });
  assert.equal(hired.ok, true);
  // The reported candidate wage and the charged wage both carry the single FD discount
  assert.equal(hired.wage, before.wage);

  // Renewal asking wage is also discounted
  const member = env.state.staff.find((entry) => entry.role === "physio");
  member.contractEnd = "2026-10-01";
  env.state.currentDate = "2026-09-15";
  const renewed = staff.renew(env.hub, env.engine, env.state, { id: member.id, seasons: 1 });
  assert.equal(renewed.ok, true);
  const undiscounted = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "physio");
  assert.ok(renewed.wage < 5000 * 1.26, "discounted renewal wage stays bounded");
});

test("Phase B effects: roleEffect scales tier values by the member's attribute", () => {
  const env = environment();
  setFacilityTier(env, 6);
  staff.hire(env.hub, env.engine, env.state, { role: "media_trainer", tier: "mid" });
  const member = env.state.staff.find((entry) => entry.role === "media_trainer");
  // Tier II anchor 9: marketing 20 is 11 points above -> factor 1.33
  member.attributes = { marketing: 20 };
  const scaled = staff.roleEffect(env.state, "media_trainer");
  assert.equal(scaled.tier.sponsor, 0.266); // 0.20 * 1.33
  // Marketing 9 (at anchor) is neutral
  member.attributes = { marketing: 9 };
  const neutral = staff.roleEffect(env.state, "media_trainer");
  assert.equal(neutral.tier.sponsor, 0.20);
  // Legacy members without attributes stay neutral
  delete member.attributes;
  const legacy = staff.roleEffect(env.state, "media_trainer");
  assert.equal(legacy.tier.sponsor, 0.20);
});

test("Phase B contracts: an expired member returns to the market as a 30-day listing", () => {
  const env = environment();
  setFacilityTier(env, 0);
  staff.reportFor(env.hub, env.state, env.engine); // initialize the market
  const hired = staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "bad" });
  assert.equal(hired.ok, true);
  const member = env.state.staff[0];
  member.contractEnd = "2026-09-30";
  env.state.currentDate = "2026-10-01";
  staff.processStaffContracts(env.hub, env.engine, env.state);
  assert.equal(env.state.staff.length, 0);
  const returning = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "engineer").candidates
    .find((entry) => entry.name === member.name);
  assert.ok(returning, "the expired member is back on the market");
  assert.equal(returning.formerStaff, true);
  assert.deepEqual(returning.attributes, member.attributes);
});

test("Phase C effects: the Engineer discount scales by Cost Control and caps at 45%", () => {
  const env = environment();
  setFacilityTier(env, 6);
  staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "best" });
  const member = env.state.staff.find((entry) => entry.role === "engineer");
  // Tier III anchor 15: cost_control 20 is 5 above -> 0.40 * 1.15 = 0.46 caps at 0.45
  member.attributes = { cost_control: 20 };
  assert.equal(staff.roleEffect(env.state, "engineer").tier.discount, 0.45);
  // Cost control 15 (at anchor) is neutral
  member.attributes = { cost_control: 15 };
  assert.equal(staff.roleEffect(env.state, "engineer").tier.discount, 0.40);
  // Cost control 10 is 5 below anchor -> 0.40 * 0.85 = 0.34
  member.attributes = { cost_control: 10 };
  assert.equal(staff.roleEffect(env.state, "engineer").tier.discount, 0.34);
  // The shared on/off flag turns every attribute effect neutral
  env.hub.data(env.state).attributeEffectsEnabled = false;
  assert.equal(staff.roleEffect(env.state, "engineer").tier.discount, 0.40);
});

test("Phase D: the Playstyle Coach style specialism boosts the matching focus", () => {
  const env = environment();
  const player = { id: 1, name: "Focused Player", rating: 80, ratingExact: 80, potential: 90 };
  env.state.teams[0].playerIds = [player.id];
  env.state.players = [player];
  env.state.playstyles = { 1: { main: "anticipate", extra: [] } };
  env.state.inbox = [];
  setFacilityTier(env, 4);
  staff.hire(env.hub, env.engine, env.state, { role: "playstyle_coach", tier: "mid" });
  const coach = env.state.staff.find((entry) => entry.role === "playstyle_coach");
  coach.specialism = "anticipate";
  staff.addonData(env.hub, env.state).playstyleFocus = "anticipate";
  installStaffAction(env, {
    playerById: (state, id) => state.players.find((item) => item.id === id),
    reachableCeiling: (item) => item.potential,
    simulateFixture: (_state, fixture) => {
      fixture.played = true;
      return fixture;
    }
  });

  const fixture = (id, homeWins, awayWins) => ({
    id, homeId: 1, awayId: 2, homeWins, awayWins, played: false,
    games: [{ homeLines: [{ id: player.id }], awayLines: [{ id: 90 }] }]
  });

  // Win: Tier II 40% + 4 specialism points = 44%
  env.hub.engine.simulateFixture(env.state, fixture(88, 2, 1), () => 0.43);
  let report = env.state.inbox[0].data.staffReworkPlaystyleReport;
  assert.ok(Math.abs(report.players[0].chance - 0.44) < 1e-9);
  assert.equal(report.players[0].developed, true);

  // Loss: Tier II 20% + 2 specialism points = 22%
  env.hub.engine.simulateFixture(env.state, fixture(89, 0, 1), () => 0.21);
  report = env.state.inbox[1].data.staffReworkPlaystyleReport;
  assert.ok(Math.abs(report.players[0].chance - 0.22) < 1e-9);
  assert.equal(report.players[0].developed, true);

  // A non-matching specialism gives no boost
  coach.specialism = "bruiser";
  env.hub.engine.simulateFixture(env.state, fixture(90, 2, 1), () => 0.41);
  report = env.state.inbox[2].data.staffReworkPlaystyleReport;
  assert.ok(Math.abs(report.players[0].chance - 0.40) < 1e-9);
  assert.equal(report.players[0].developed, false);
});

test("Phase D: the specialism-boosted win chance is capped at 50%", () => {
  const env = environment();
  const player = { id: 1, name: "Focused Player", rating: 80, ratingExact: 80, potential: 90 };
  env.state.teams[0].playerIds = [player.id];
  env.state.players = [player];
  env.state.playstyles = { 1: { main: "anticipate", extra: [] } };
  env.state.inbox = [];
  setFacilityTier(env, 6);
  staff.hire(env.hub, env.engine, env.state, { role: "playstyle_coach", tier: "best" });
  const coach = env.state.staff.find((entry) => entry.role === "playstyle_coach");
  coach.attributes = { tactics: 20 }; // 0.40 * 1.15 = 0.46
  coach.specialism = "anticipate";
  staff.addonData(env.hub, env.state).playstyleFocus = "anticipate";
  installStaffAction(env, {
    playerById: (state, id) => state.players.find((item) => item.id === id),
    reachableCeiling: (item) => item.potential,
    simulateFixture: (_state, fixture) => {
      fixture.played = true;
      return fixture;
    }
  });

  const fixture = {
    id: 88, homeId: 1, awayId: 2, homeWins: 2, awayWins: 1, played: false,
    games: [{ homeLines: [{ id: player.id }], awayLines: [{ id: 90 }] }]
  };
  env.hub.engine.simulateFixture(env.state, fixture, () => 0.5);
  const report = env.state.inbox[0].data.staffReworkPlaystyleReport;
  // 0.46 + 0.04 = 0.50 exactly; the cap keeps it at 50%
  assert.ok(report.players[0].chance <= 0.50 + 1e-9);
  assert.ok(Math.abs(report.players[0].chance - 0.50) < 1e-9);
  assert.equal(report.players[0].developed, false); // 0.5 >= 0.5 misses
});

test("the Youth Development Coach reports its Teaching effect attribute", () => {
  const env = environment();
  const coachRole = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "youth_coach");
  assert.equal(coachRole.effectAttribute, "teaching");
});

test("the Scout summary explains the Efficiency and Eye for Talent attributes", () => {
  const env = environment();
  const scoutRole = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((role) => role.key === "scout");
  assert.match(scoutRole.summary, /Efficiency attribute speeds up scouting jobs/);
  assert.match(scoutRole.summary, /Eye for Talent improves Youth Academy prospect quality/);
});

function hireMember(env, role, tier) {
  const result = staff.hire(env.hub, env.engine, env.state, { role, tier });
  assert.equal(result.ok, true);
  return env.state.staff.find((member) => member.role === role);
}

test("staff XP: every member earns 5 XP per newly played club fixture", () => {
  const env = environment();
  env.state.fixtures = [];
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 3 };
  let fixtureId = 10;
  let addFixture = true;
  installStaffAction(env, {
    advance: (state) => {
      if (addFixture) state.fixtures.push({ id: fixtureId++, played: true, homeId: 1, awayId: 2 });
      return { ok: true };
    }
  });
  env.engine.advance(env.state);
  assert.equal(member.xp, 5);
  env.engine.advance(env.state);
  assert.equal(member.xp, 10);
  // An advance without a new played fixture pays nothing.
  addFixture = false;
  env.engine.advance(env.state);
  assert.equal(member.xp, 10);
  // A fixture already played before the advance does not pay out again.
  addFixture = false;
  env.state.fixtures.push({ id: fixtureId++, played: true, homeId: 1, awayId: 2 });
  env.engine.advance(env.state);
  assert.equal(member.xp, 10);
});

test("staff XP: AI fixtures resolved in the same round grant no fixture XP", () => {
  const env = environment();
  env.state.fixtures = [];
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 3 };
  installStaffAction(env, {
    advance: (state) => {
      // The round resolves the user's match plus two AI-vs-AI fixtures.
      state.fixtures.push({ id: 61, played: true, homeId: 1, awayId: 2 });
      state.fixtures.push({ id: 62, played: true, homeId: 2, awayId: 3 });
      state.fixtures.push({ id: 63, played: true, homeId: 3, awayId: 4 });
      return { ok: true };
    }
  });
  env.engine.advance(env.state);
  // Only the user's own fixture pays XP; the AI fixtures do not.
  assert.equal(member.xp, 5);
});

test("staff XP: financial director and staff engineer earn fixture XP too", () => {
  const env = environment();
  env.state.fixtures = [];
  const director = hireMember(env, "financial_director", "bad");
  const engineer = hireMember(env, "engineer", "bad");
  director.attributes = { negotiation: 3 };
  engineer.attributes = { cost_control: 3 };
  installStaffAction(env, {
    advance: (state) => {
      state.fixtures.push({ id: 20, played: true, homeId: 1, awayId: 2 });
      return { ok: true };
    }
  });
  env.engine.advance(env.state);
  assert.equal(director.xp, 5);
  assert.equal(engineer.xp, 5);
});

test("staff XP: the data analyst is exempt", () => {
  const env = environment();
  env.state.fixtures = [];
  const analyst = hireMember(env, "data_analyst", "bad");
  installStaffAction(env, {
    advance: (state) => {
      state.fixtures.push({ id: 30, played: true, homeId: 1, awayId: 2 });
      return { ok: true };
    }
  });
  env.engine.advance(env.state);
  assert.equal(analyst.xp, 0);
  const report = staff.reportFor(env.hub, env.state, env.engine);
  assert.equal(report.roster[0].xpExempt, true);
});

test("staff XP: scouts earn 15 XP per delivered scouting report, once per report", () => {
  const env = environment();
  const scout = hireMember(env, "scout", "bad");
  scout.attributes = { efficiency: 3, eye_for_talent: 3 };
  env.state.scouts = {
    jobs: [{ id: 1, playerId: 5, scoutId: scout.id }],
    reports: {}
  };
  let stamp = 0;
  installStaffAction(env, {
    advance: (state) => {
      state.scouts.jobs = [];
      state.scouts.reports["5"] = { playerId: 5, accuracy: 80, stamp: ++stamp };
      return { ok: true };
    }
  });
  env.engine.advance(env.state);
  assert.equal(scout.xp, 15);
  // No active job and the same report object: nothing new to pay for.
  env.engine.advance(env.state);
  assert.equal(scout.xp, 15);
  // A completed job with a fresh report object pays again.
  env.state.scouts.jobs = [{ id: 2, playerId: 5, scoutId: scout.id }];
  env.engine.advance(env.state);
  assert.equal(scout.xp, 30);
});

test("staff XP: a full bar means one training point ready and the bar holds full", () => {
  const env = environment();
  env.state.fixtures = [];
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 3 };
  let fixtureId = 40;
  installStaffAction(env, {
    advance: (state) => {
      state.fixtures.push({ id: fixtureId++, played: true, homeId: 1, awayId: 2 });
      return { ok: true };
    }
  });
  member.xp = 95;
  env.engine.advance(env.state);
  assert.equal(member.xpPoints, 1);
  assert.equal(member.xp, 100);
  // The bar holds at full: further XP is discarded until the point is spent.
  member.xp = 95;
  env.engine.advance(env.state);
  assert.equal(member.xp, 100);
  assert.equal(member.xpPoints, 1);
});

test("staff training: spending a point raises one attribute within the tier cap", () => {
  const env = environment();
  env.state.fixtures = [];
  const scout = hireMember(env, "scout", "bad");
  scout.attributes = { efficiency: 5, eye_for_talent: 7 };
  scout.xp = 100;
  const action = installStaffAction(env);
  const trained = action({ op: "train", id: scout.id, attribute: "efficiency" }, env.state).staff;
  assert.equal(trained.ok, true);
  assert.equal(trained.attribute, "efficiency");
  assert.equal(scout.attributes.efficiency, 6);
  assert.equal(scout.xpPoints, 0);
  assert.equal(scout.xp, 0);
  // Without a choice, the weakest trainable attribute is trained.
  scout.xp = 100;
  const auto = action({ op: "train", id: scout.id }, env.state).staff;
  assert.equal(auto.ok, true);
  assert.equal(auto.attribute, "efficiency");
  assert.equal(scout.attributes.efficiency, 7);
  assert.equal(scout.xpPoints, 0);
});

test("staff training: points cannot exceed the raw tier cap and cannot train unknown attributes", () => {
  const env = environment();
  env.state.fixtures = [];
  const scout = hireMember(env, "scout", "bad");
  scout.attributes = { efficiency: 8, eye_for_talent: 6 };
  scout.xp = 100;
  const action = installStaffAction(env);
  const capped = action({ op: "train", id: scout.id, attribute: "efficiency" }, env.state).staff;
  assert.equal(capped.ok, false);
  assert.match(capped.error, /cannot be trained further/i);
  const bogus = action({ op: "train", id: scout.id, attribute: "pace" }, env.state).staff;
  assert.equal(bogus.ok, false);
  assert.equal(scout.xpPoints, 1);
  // With every attribute at the cap, training is refused outright.
  scout.attributes = { efficiency: 8, eye_for_talent: 8 };
  const maxed = action({ op: "train", id: scout.id }, env.state).staff;
  assert.equal(maxed.ok, false);
  assert.match(maxed.error, /maximum/i);
  // The data analyst does not use the training point system.
  const analyst = hireMember(env, "data_analyst", "bad");
  const analystTrain = action({ op: "train", id: analyst.id }, env.state).staff;
  assert.equal(analystTrain.ok, false);
});

test("staff XP: accrual pauses while every attribute sits at the tier cap", () => {
  const env = environment();
  env.state.fixtures = [];
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 8 };
  member.xp = 0;
  let fixtureId = 50;
  installStaffAction(env, {
    advance: (state) => {
      state.fixtures.push({ id: fixtureId++, played: true, homeId: 1, awayId: 2 });
      return { ok: true };
    }
  });
  env.engine.advance(env.state);
  assert.equal(member.xp, 100);
  assert.equal(member.xpPoints, 1);
  // Lowering an attribute re-enables accrual.
  member.attributes.training = 7;
  member.xp = 0;
  env.engine.advance(env.state);
  assert.equal(member.xp, 5);
});

test("staff training upgrades: cost is charged and blocks when unaffordable", () => {
  const env = environment();
  env.state.facility = { tier: 2 };
  hireMember(env, "assistant_coach", "bad");
  env.state.teams[0].budget = 10000;
  const blocked = staff.hire(env.hub, env.engine, env.state, {
    role: "assistant_coach", tier: "mid"
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /training cost/i);
  assert.equal(env.state.staff.length, 1);
  env.state.teams[0].budget = 500000;
  const upgraded = staff.hire(env.hub, env.engine, env.state, {
    role: "assistant_coach", tier: "mid"
  });
  assert.equal(upgraded.ok, true);
  assert.equal(upgraded.trainingCost, 25000);
  assert.equal(env.state.teams[0].budget, 475000);
  assert.equal(env.state.staff.length, 1);
});

test("staff replacement: hiring a candidate over a contracted member charges their severance", () => {
  const env = environment({ budget: 5000000 });
  setFacilityTier(env, 2);
  env.state.currentDate = "2026-09-01";
  staff.reportFor(env.hub, env.state, env.engine);
  staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "bad" });
  const member = env.state.staff[0];
  const outgoingName = member.name;
  // A fresh 2-season contract: severance caps at 52 weeks of wages.
  const expectedSeverance = 52 * member.wage;
  assert.ok(expectedSeverance > 0, "the replaced member is under contract");
  const role = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((item) => item.key === "engineer");
  const candidate = role.candidates.find((entry) => entry.tier === "mid");
  assert.ok(candidate, "a Tier II engineer candidate is listed");

  const replaced = staff.hire(env.hub, env.engine, env.state, {
    role: "engineer", tier: "mid", listingId: candidate.id
  });
  assert.equal(replaced.ok, true);
  assert.equal(replaced.severance, expectedSeverance);
  assert.equal(env.state.teams[0].budget, 5000000 - replaced.fee - expectedSeverance);
  // The ledger line names the outgoing member, not the incoming hire.
  const severanceEntry = env.state.ledger.find((entry) =>
    entry.amount === -expectedSeverance &&
    /severance \(replacement\)/.test(entry.note));
  assert.ok(severanceEntry, "a replacement severance ledger entry exists");
  assert.ok(severanceEntry.note.includes(outgoingName));

  // A training upgrade keeps the same person: no severance is charged.
  const upgraded = staff.hire(env.hub, env.engine, env.state, {
    role: "engineer", tier: "best"
  });
  assert.equal(upgraded.ok, true);
  assert.equal(upgraded.severance, 0);
  assert.equal(upgraded.trainingCost, 100000);
});

test("staff replacement: is blocked when the budget cannot cover fee plus severance", () => {
  const env = environment({ budget: 5000000 });
  setFacilityTier(env, 2);
  env.state.currentDate = "2026-09-01";
  staff.reportFor(env.hub, env.state, env.engine);
  staff.hire(env.hub, env.engine, env.state, { role: "engineer", tier: "bad" });
  const member = env.state.staff[0];
  const role = staff.reportFor(env.hub, env.state, env.engine).roles
    .find((item) => item.key === "engineer");
  const candidate = role.candidates.find((entry) => entry.tier === "mid");
  assert.ok(candidate, "a Tier II engineer candidate is listed");
  // Leave less than the severance payout in the budget.
  env.state.teams[0].budget = 52 * member.wage - 1;

  const blocked = staff.hire(env.hub, env.engine, env.state, {
    role: "engineer", tier: "mid", listingId: candidate.id
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /signing fee and the outgoing member's severance/);
  assert.equal(env.state.staff.length, 1);
  assert.equal(env.state.staff[0].name, member.name);
});

test("staff XP: a training upgrade resets the XP bar", () => {
  const env = environment();
  env.state.facility = { tier: 2 };
  const member = hireMember(env, "assistant_coach", "bad");
  member.xp = 50;
  const upgraded = staff.hire(env.hub, env.engine, env.state, {
    role: "assistant_coach", tier: "mid"
  });
  assert.equal(upgraded.ok, true);
  assert.equal(member.tier, "mid");
  assert.equal(member.xp, 0);
  assert.equal(member.xpPoints, 0);
});

test("staff XP: the staff report exposes XP fields and upgrade costs", () => {
  const env = environment();
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 5 };
  const report = staff.reportFor(env.hub, env.state, env.engine);
  assert.deepEqual(report.upgradeCosts, { mid: 25000, best: 100000 });
  const row = report.roster[0];
  assert.equal(row.xp, 0);
  assert.equal(row.xpBar, 100);
  assert.equal(row.xpCap, 8);
  assert.equal(row.xpMaxed, false);
  assert.equal(row.xpExempt, false);
  assert.equal(row.trainable, false);
  member.xp = 100;
  const updated = staff.reportFor(env.hub, env.state, env.engine);
  assert.equal(updated.roster[0].trainable, true);
});

test("staff XP: academy events grant XP through the engine hook", () => {
  const env = environment();
  installStaffAction(env);
  const coach = hireMember(env, "youth_coach", "bad");
  const scout = hireMember(env, "scout", "bad");
  const manager = hireMember(env, "loan_manager", "bad");
  coach.attributes = { teaching: 3 };
  scout.attributes = { efficiency: 3, eye_for_talent: 3 };
  manager.attributes = { mentoring: 3 };
  assert.equal(typeof env.engine.staffReworkGrantAcademyXp, "function");
  env.engine.staffReworkGrantAcademyXp(env.state, {
    growthWeeks: 2,
    scoutReports: [scout.id],
    loanDevelopments: 1
  });
  assert.equal(coach.xp, 10);
  assert.equal(scout.xp, 15);
  assert.equal(manager.xp, 5);
});

// Regression: the game resolves the user's own match through applyUserResult /
// simulateNextGame (advance only simulates AI fixtures and stops at the user's
// match), so staff XP must be granted on those paths too, not just on advance.
test("staff XP: the user's own match grants fixture XP through applyUserResult", () => {
  const env = environment();
  env.state.fixtures = [];
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 3 };
  installStaffAction(env);
  // A fresh, unplayed fixture is resolved through the applyUserResult hook.
  const fixture = { id: 60, played: false, homeId: 1, awayId: 2 };
  env.state.fixtures.push(fixture);
  env.engine.applyUserResult(env.state, fixture, { homeGoals: 2, awayGoals: 1 }, () => 0.5);
  assert.equal(fixture.played, true);
  assert.equal(member.xp, 5);
  // Resolving the same fixture again does not pay out twice.
  env.engine.applyUserResult(env.state, fixture, { homeGoals: 1, awayGoals: 0 }, () => 0.5);
  assert.equal(member.xp, 5);
});

test("staff XP: simulating the user's match grants fixture XP through simulateNextGame", () => {
  const env = environment();
  env.state.fixtures = [];
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 3 };
  installStaffAction(env);
  const fixture = { id: 70, played: false, homeId: 1, awayId: 2 };
  env.state.fixtures.push(fixture);
  env.engine.simulateNextGame(env.state, fixture);
  assert.equal(fixture.played, true);
  assert.equal(member.xp, 5);
});

test("staff XP: a match resolved by a per-match hook is not double-counted by advance", () => {
  const env = environment();
  env.state.fixtures = [];
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 3 };
  installStaffAction(env, {
    advance: (state) => {
      // advance simulates a different, already-played fixture only.
      return { ok: true };
    }
  });
  const fixture = { id: 80, played: false, homeId: 1, awayId: 2 };
  env.state.fixtures.push(fixture);
  env.engine.applyUserResult(env.state, fixture, { homeGoals: 2, awayGoals: 1 }, () => 0.5);
  assert.equal(member.xp, 5);
  // The fixture is already played before advance runs, so advance adds nothing.
  env.engine.advance(env.state);
  assert.equal(member.xp, 5);
});

test("staff training mail: a full XP bar sends one inbox report naming the trainable attribute", () => {
  const env = environment();
  env.state.fixtures = [];
  env.state.inbox = [];
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 3 };
  let fixtureId = 100;
  installStaffAction(env, {
    pushInbox: (state, message) => {
      state.inbox.push(Object.assign({ id: state.nextId++ }, message));
    },
    advance: (state) => {
      state.fixtures.push({ id: fixtureId++, played: true, homeId: 1, awayId: 2 });
      return { ok: true };
    }
  });
  member.xp = 95;
  env.engine.advance(env.state);
  assert.equal(member.xpPoints, 1);
  const mails = env.state.inbox.filter((message) =>
    message && message.data && message.data.rlcStaffTrainingReady);
  assert.equal(mails.length, 1);
  assert.match(mails[0].title, /Staff Training Ready/);
  assert.match(mails[0].body, /Train \+1 will raise Training by \+1/);
  // The bar holds at full: no second mail for the same full bar.
  env.engine.advance(env.state);
  assert.equal(env.state.inbox.filter((message) =>
    message && message.data && message.data.rlcStaffTrainingReady).length, 1);
});

test("staff training mail: spending the point and refilling the bar mails again", () => {
  const env = environment();
  env.state.fixtures = [];
  env.state.inbox = [];
  const scout = hireMember(env, "scout", "bad");
  scout.attributes = { efficiency: 3, eye_for_talent: 5 };
  let fixtureId = 110;
  const action = installStaffAction(env, {
    pushInbox: (state, message) => {
      state.inbox.push(Object.assign({ id: state.nextId++ }, message));
    },
    advance: (state) => {
      state.fixtures.push({ id: fixtureId++, played: true, homeId: 1, awayId: 2 });
      return { ok: true };
    }
  });
  scout.xp = 95;
  env.engine.advance(env.state);
  let mails = env.state.inbox.filter((message) =>
    message && message.data && message.data.rlcStaffTrainingReady);
  assert.equal(mails.length, 1);
  // Without a choice, Train +1 raises the weakest attribute (efficiency 3).
  assert.match(mails[0].body, /raise Efficiency by \+1/);
  const trained = action({ op: "train", id: scout.id }, env.state).staff;
  assert.equal(trained.ok, true);
  assert.equal(scout.attributes.efficiency, 4);
  // Refill the bar: the marker was cleared by Train +1, so a new mail arrives.
  scout.xp = 95;
  env.engine.advance(env.state);
  mails = env.state.inbox.filter((message) =>
    message && message.data && message.data.rlcStaffTrainingReady);
  assert.equal(mails.length, 2);
  // Efficiency is now 4, still the weakest, so the second mail names it again.
  assert.match(mails[1].body, /raise Efficiency by \+1/);
});

test("staff training mail: a tier upgrade resets the marker without mailing", () => {
  const env = environment();
  env.state.fixtures = [];
  env.state.inbox = [];
  env.state.facility = { tier: 2 };
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 3 };
  let fixtureId = 120;
  installStaffAction(env, {
    pushInbox: (state, message) => {
      state.inbox.push(Object.assign({ id: state.nextId++ }, message));
    },
    advance: (state) => {
      state.fixtures.push({ id: fixtureId++, played: true, homeId: 1, awayId: 2 });
      return { ok: true };
    }
  });
  member.xp = 95;
  env.engine.advance(env.state);
  assert.equal(env.state.inbox.filter((message) =>
    message && message.data && message.data.rlcStaffTrainingReady).length, 1);
  // Upgrade to Tier II: the XP bar resets and the mail marker clears.
  const upgraded = staff.hire(env.hub, env.engine, env.state, {
    role: "assistant_coach", tier: "mid"
  });
  assert.equal(upgraded.ok, true);
  assert.equal(member.xp, 0);
  assert.equal(member.tier, "mid");
  // A fresh full bar at Tier II mails again (bar size 150).
  member.xp = 145;
  env.engine.advance(env.state);
  const mails = env.state.inbox.filter((message) =>
    message && message.data && message.data.rlcStaffTrainingReady);
  assert.equal(mails.length, 2);
});

test("staff training mail: no mail while the bar is not full or nothing is trainable", () => {
  const env = environment();
  env.state.fixtures = [];
  env.state.inbox = [];
  const member = hireMember(env, "assistant_coach", "bad");
  member.attributes = { training: 3 };
  let fixtureId = 130;
  installStaffAction(env, {
    pushInbox: (state, message) => {
      state.inbox.push(Object.assign({ id: state.nextId++ }, message));
    },
    advance: (state) => {
      state.fixtures.push({ id: fixtureId++, played: true, homeId: 1, awayId: 2 });
      return { ok: true };
    }
  });
  // One fixture pays 5 XP: the bar is far from full, no mail.
  env.engine.advance(env.state);
  assert.equal(member.xp, 5);
  assert.equal(env.state.inbox.filter((message) =>
    message && message.data && message.data.rlcStaffTrainingReady).length, 0);
  // Attributes at the tier cap: the bar sits full, but with nothing left to
  // train there is no point to announce, so no mail is sent.
  member.attributes = { training: 8 };
  member.xp = 0;
  env.engine.advance(env.state);
  assert.equal(member.xp, 100);
  assert.equal(member.xpPoints, 1);
  assert.equal(env.state.inbox.filter((message) =>
    message && message.data && message.data.rlcStaffTrainingReady).length, 0);
});

test("staff XP: a scout report delivered during a per-match hook grants scout XP", () => {
  const env = environment();
  env.state.fixtures = [];
  const scout = hireMember(env, "scout", "bad");
  scout.attributes = { efficiency: 3, eye_for_talent: 3 };
  env.state.scouts = { jobs: [{ id: 1, playerId: 5, scoutId: scout.id }], reports: {} };
  // The scouting job completes and a fresh report lands while a fixture hook runs.
  installStaffAction(env, {
    simulateNextGame: (state, fixture) => {
      fixture.played = true;
      state.scouts.jobs = [];
      state.scouts.reports["5"] = { playerId: 5, accuracy: 80 };
      return fixture;
    }
  });
  const fixture = { id: 90, played: false, homeId: 1, awayId: 2 };
  env.state.fixtures.push(fixture);
  env.engine.simulateNextGame(env.state, fixture);
  // The played fixture also pays fixture XP (5) on top of the report XP (15).
  assert.equal(scout.xp, 20);
});
