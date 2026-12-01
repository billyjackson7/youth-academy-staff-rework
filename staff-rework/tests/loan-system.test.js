"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");
const loanSystem = require("../loan-system");

function environment(options) {
  const players = [
    { id: 11, name: "First Player", teamId: 1, contractSeasons: 3, home: "eu", rating: 60, morale: 70, wage: 1001 },
    { id: 12, name: "Second Player", teamId: 1, contractSeasons: 2, home: "eu", rating: 65, morale: 70, wage: 800 },
    { id: 13, name: "Short Contract", teamId: 1, contractSeasons: 1, home: "eu", rating: 55, morale: 70 },
    { id: 14, name: "Retired Player", teamId: 1, contractSeasons: 3, home: "eu", retired: true, rating: 55, morale: 70 },
    { id: 21, name: "Youth Player", teamId: 1, contractSeasons: 2, youthAcademy: true, rating: 50, morale: 70, wage: 100 }
  ];
  const state = {
    currentDate: "2026-09-01",
    startDate: "2026-09-01",
    season: 1,
    userTeamId: 1,
    staff: [{ id: 1, role: "loan_manager", tier: "bad" }],
    teams: [
      { id: 1, name: "Parent Club", region: "eu", playerIds: [11, 12, 13, 14, 21] },
      { id: 2, name: "Host Club", region: "na", playerIds: [] },
      { id: 3, name: "Second Host", region: "na", playerIds: [] },
      { id: 4, name: "Third Host", region: "na", playerIds: [] }
    ],
    players,
    fixtures: [],
    events: [],
    inbox: [],
    hubPlusData: options && options.hubPlusData || {}
  };
  let guardedTransfer;
  const wrappedPayroll = {};
  const baseTeamWages = (save, team) => team.playerIds.reduce((total, id) => {
    const player = save.players.find((item) => String(item.id) === String(id));
    return total + (player && !player.retired ? Number(player.wage) || 0 : 0);
  }, 0);
  const baseWageBill = (save) => {
    const team = save.teams.find((item) => String(item.id) === String(save.userTeamId));
    const playersWages = team ? baseTeamWages(save, team) : 0;
    return { players: playersWages, staff: 0, creators: 0, total: playersWages };
  };
  const engine = {
    isPlayerCareer: () => false,
    transferWindow: () => ({ open: true, kind: "summer" }),
    teamById: (save, id) => save.teams.find((team) => String(team.id) === String(id)),
    playerById: (save, id) => save.players.find((player) => String(player.id) === String(id)),
    advance: (save) => options && typeof options.simulateAdvance === "function"
      ? options.simulateAdvance(save)
      : ({ ok: true }),
    applyUserResult: (save, fixture) => {
      fixture.played = true;
      save.fixtures.push(fixture);
      return { ok: true };
    },
    startNextSeason: (save) => {
      save.season += 1;
      return { ok: true };
    }
  };
  const hub = {
    data: (save) => {
      if (!save.hubPlusData["staff-rework"]) save.hubPlusData["staff-rework"] = {};
      return save.hubPlusData["staff-rework"];
    },
    get: (_category, name) => ({
      completeTransfer: function () {},
      teamWages: baseTeamWages,
      wageBill: baseWageBill
    })[name] || null,
    replace: (_category, name, createWrapper) => {
      if (name === "completeTransfer") {
        guardedTransfer = createWrapper(() => true);
      } else {
        const base = name === "teamWages" ? baseTeamWages : baseWageBill;
        wrappedPayroll[name] = createWrapper(base);
      }
      return true;
    },
    log: () => {}
  };
  const controller = loanSystem.install(hub, engine);
  return {
    state,
    engine,
    hub,
    controller,
    options,
    teamWages: (team) => wrappedPayroll.teamWages(state, team),
    wageBill: () => wrappedPayroll.wageBill(state),
    guardedTransfer: () => guardedTransfer
  };
}

function listAndAdvance(env, playerId) {
  assert.equal(env.controller.handle(env.state, {
    op: "loan-list",
    playerId
  }).ok, true);
  env.engine.advance(env.state);
  return env.hub.data(env.state).nonYouthLoanOffers;
}

function seedForRoll(loanId, fixtureId, chance, shouldPass) {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const seed = attempt.toString(16).padStart(32, "0");
    const value = crypto.createHash("sha256")
      .update(seed + ":" + loanId + ":id:" + fixtureId)
      .digest().readUInt32LE(0) / 4294967296;
    if ((value < chance) === shouldPass) return seed;
  }
  throw new Error("Unable to find a deterministic development test seed.");
}

test("non-youth loans list only contracted first-team players and offer terms during windows", () => {
  const env = environment();

  assert.equal(env.controller.handle(env.state, {
    op: "loan-list", playerId: 13
  }).ok, false);
  assert.equal(env.controller.handle(env.state, {
    op: "loan-list", playerId: 21
  }).ok, false);
  assert.equal(env.controller.handle(env.state, {
    op: "loan-list", playerId: 14
  }).ok, false);
  const offers = listAndAdvance(env, 11);

  assert.equal(offers.length, 1);
  assert.equal(offers[0].playerId, 11);
  assert.ok(offers[0].fixtures >= 10 && offers[0].fixtures <= 50);
  assert.equal(offers[0].fixtures % 5, 0);
  assert.ok(Number.isInteger(offers[0].wageSplit.parentPercent));
  assert.ok(offers[0].wageSplit.parentPercent >= 0);
  assert.ok(offers[0].wageSplit.parentPercent <= 100);
  assert.equal(offers[0].wageSplit.parentPercent % 10, 0);
  assert.equal(offers[0].wageSplit.parentPercent + offers[0].wageSplit.hostPercent, 100);
});

test("user-controlled player cannot be loan listed by flag or userPlayerId", () => {
  const env = environment();
  const userFlaggedPlayer = {
    id: 15, name: "Custom User Name", handle: "custom_handle", isUser: true,
    teamId: 1, contractSeasons: 3
  };
  const idIdentifiedPlayer = {
    id: 16, name: "Another Name", handle: "another_handle",
    teamId: 1, contractSeasons: 3
  };
  env.state.players.push(userFlaggedPlayer, idIdentifiedPlayer);
  env.state.teams[0].playerIds.push(userFlaggedPlayer.id, idIdentifiedPlayer.id);
  env.state.userPlayerId = idIdentifiedPlayer.id;

  for (const player of [userFlaggedPlayer, idIdentifiedPlayer]) {
    const result = env.controller.handle(env.state, {
      op: "loan-list", playerId: player.id
    });
    assert.equal(result.ok, false);
    assert.match(result.error, /player-manager character cannot be loaned/);
    assert.equal(player.nonYouthLoanListed, false);
  }

  const view = env.controller.view(env.state);
  for (const id of [userFlaggedPlayer.id, idIdentifiedPlayer.id]) {
    const player = view.players.find((item) => item.id === id);
    assert.equal(player.isUserPlayer, true);
    assert.equal(player.eligible, false);
    assert.equal(player.loanListed, false);
  }
});

test("stable wage-split seeds cover every 10-point option", () => {
  const splits = new Set();
  for (let index = 0; index < 100; index++) {
    splits.add(loanSystem.wageSplitForSeed("split-option-" + index).parentPercent);
  }
  assert.deepEqual(Array.from(splits).sort((a, b) => a - b),
    [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
});

test("accepted wage splits affect both payrolls without changing contract wages and restore on return", () => {
  const env = environment();
  const player = env.state.players.find((item) => item.id === 11);
  const parent = env.state.teams[0];
  const originalWage = player.wage;
  const parentBefore = env.teamWages(parent);
  const offers = listAndAdvance(env, player.id);
  const offer = offers[0];
  const host = env.state.teams.find((team) => String(team.id) === String(offer.clubId));
  offer.wageSplit = { parentPercent: 50, hostPercent: 50 };
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept", loanOfferId: offer.id
  });

  assert.equal(accepted.ok, true);
  assert.deepEqual(accepted.loan.wageSplit, offer.wageSplit);
  const parentShare = Math.round(originalWage * offer.wageSplit.parentPercent / 100);
  const hostShare = originalWage - parentShare;
  assert.equal(env.teamWages(parent), parentBefore - originalWage + parentShare);
  assert.equal(env.teamWages(host), hostShare);
  assert.equal(env.wageBill().players, parentBefore - originalWage + parentShare);
  const activeLoanView = env.controller.view(env.state).loans[0];
  assert.equal(activeLoanView.playerWage, originalWage);
  assert.equal(activeLoanView.parentWeeklyWage, parentShare);
  assert.equal(player.wage, originalWage);

  assert.equal(env.controller.handle(env.state, {
    op: "loan-recall", loanId: accepted.loan.id
  }).ok, true);
  assert.equal(env.teamWages(parent), parentBefore);
  assert.equal(env.teamWages(host), 0);
  assert.equal(player.wage, originalWage);
});

test("legacy active loans without split data keep the full wage with the host", () => {
  const env = environment();
  const parentBefore = env.teamWages(env.state.teams[0]);
  const offer = listAndAdvance(env, 11)[0];
  const host = env.state.teams.find((team) => String(team.id) === String(offer.clubId));
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept", loanOfferId: offer.id
  });
  assert.equal(accepted.ok, true);
  delete accepted.loan.wageSplit;

  assert.equal(env.teamWages(env.state.teams[0]), parentBefore - 1001);
  assert.equal(env.teamWages(host), 1001);
});

test("shared payroll applies wage splits to active Youth Academy loans too", () => {
  const env = environment();
  const player = env.state.players.find((item) => item.id === 21);
  const parent = env.state.teams[0];
  const host = env.state.teams[1];
  const parentBefore = env.teamWages(parent);
  parent.playerIds = parent.playerIds.filter((id) => id !== player.id);
  host.playerIds.push(player.id);
  player.teamId = host.id;
  const loan = {
    playerId: player.id,
    parentTeamId: parent.id,
    hostTeamId: host.id,
    status: "active",
    wageSplit: { parentPercent: 60, hostPercent: 40 }
  };
  env.state.hubPlusData["youth-academy"] = { youthAcademy: { loans: [loan] } };

  assert.equal(env.teamWages(parent), parentBefore - 40);
  assert.equal(env.teamWages(host), 40);

  loan.status = "returned";
  host.playerIds = host.playerIds.filter((id) => id !== player.id);
  parent.playerIds.push(player.id);
  player.teamId = parent.id;
  assert.equal(env.teamWages(parent), parentBefore);
  assert.equal(env.teamWages(host), 0);
});

test("declining an offer permits a replacement on a later advance in the same window", () => {
  const env = environment();
  const firstOffers = listAndAdvance(env, 11);
  const firstId = firstOffers[0].id;

  env.engine.advance(env.state);
  assert.equal(env.hub.data(env.state).nonYouthLoanOffers.length, 1);
  assert.equal(env.controller.handle(env.state, {
    op: "loan-decline", loanOfferId: firstId
  }).ok, true);
  env.engine.advance(env.state);

  const replacement = env.hub.data(env.state).nonYouthLoanOffers;
  assert.equal(replacement.length, 1);
  assert.notEqual(replacement[0].id, firstId);
  assert.equal(replacement[0].playerId, 11);
});

test("loan offers cannot be accepted after the transfer window closes", () => {
  const env = environment();
  const offers = listAndAdvance(env, 11);
  env.engine.transferWindow = () => ({ open: false, kind: "closed" });

  const result = env.controller.handle(env.state, {
    op: "loan-accept", loanOfferId: offers[0].id
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /only be accepted during transfer windows/);
  assert.equal(env.hub.data(env.state).nonYouthLoanOffers.length, 0);
});

test("offer lengths are capped and revalidated against remaining season fixtures", () => {
  const env = environment();
  env.state.events = [
    { id: 1, season: 1, kind: "open", stage: "pending", startDate: "2026-10-01", endDate: "2026-10-07" },
    { id: 2, season: 1, kind: "major", stage: "pending", startDate: "2026-11-01", endDate: "2026-11-07" }
  ];
  const offers = listAndAdvance(env, 11);
  assert.equal(offers.length, 1);
  assert.equal(offers[0].fixtures, 10);

  for (const event of env.state.events) event.stage = "done";
  const result = env.controller.handle(env.state, {
    op: "loan-accept", loanOfferId: offers[0].id
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /enough estimated fixtures/);
});

test("acceptance revalidates host roster and import capacity", () => {
  for (const limit of ["roster", "import"]) {
    const env = environment();
    const offers = listAndAdvance(env, 11);
    const offer = offers[0];
    const host = env.state.teams.find((team) => String(team.id) === String(offer.clubId));
    if (limit === "roster") {
      host.playerIds = [901, 902, 903, 904, 905, 906, 907];
    } else {
      host.playerIds = [901];
      env.state.players.push({
        id: 901, name: "Existing Import", teamId: host.id, home: "eu"
      });
    }

    const result = env.controller.handle(env.state, {
      op: "loan-accept", loanOfferId: offer.id
    });
    assert.equal(result.ok, false);
    assert.match(result.error, limit === "roster" ? /roster space/ : /import limit/);
  }
});

test("youth and non-youth loans share the Loan Manager acceptance capacity", () => {
  const env = environment({
    hubPlusData: {
      "youth-academy": {
        youthAcademy: {
          loans: [{ id: 7, playerId: 21, parentTeamId: 1, status: "active" }]
        }
      }
    }
  });
  env.state.staff[0].tier = "best";
  listAndAdvance(env, 11);
  assert.equal(loanSystem.sharedActiveLoanCount(env.state), 1);

  const first = env.controller.handle(env.state, {
    op: "loan-accept",
    loanOfferId: env.hub.data(env.state).nonYouthLoanOffers[0].id
  });
  assert.equal(first.ok, true);
  assert.equal(loanSystem.sharedActiveLoanCount(env.state), 2);

  env.state.staff[0].tier = "bad";
  const offers = listAndAdvance(env, 12);
  assert.equal(offers.length, 1);
  const second = env.controller.handle(env.state, {
    op: "loan-accept",
    loanOfferId: offers[0].id
  });
  assert.equal(second.ok, false);
  assert.match(second.error, /shared active-loan capacity/);
  assert.equal(loanSystem.sharedActiveLoanCount(env.state), 2);

  assert.equal(env.controller.handle(env.state, {
    op: "loan-recall", loanId: first.loan.id
  }).ok, true);
  assert.equal(loanSystem.sharedActiveLoanCount(env.state), 1);
  assert.equal(env.controller.handle(env.state, {
    op: "loan-accept", loanOfferId: offers[0].id
  }).ok, true);
  assert.equal(loanSystem.sharedActiveLoanCount(env.state), 2);
});

test("completed host fixtures count without appearances and completion returns the player", () => {
  const env = environment();
  const offers = listAndAdvance(env, 11);
  const player = env.state.players.find((item) => item.id === 11);
  player.morale = 35;
  player.moraleStage = "wantsout";
  player.wantsOut = true;
  player.refusing = true;
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept",
    loanOfferId: offers[0].id
  });
  assert.equal(accepted.ok, true);
  accepted.loan.fixturesRemaining = 1;
  const originalRating = player.rating;

  env.engine.applyUserResult(env.state, {
    id: "host-no-appearance",
    homeId: accepted.loan.hostTeamId,
    awayId: 1,
    homeWins: 1,
    awayWins: 0,
    games: []
  });

  assert.equal(env.hub.data(env.state).nonYouthLoans.length, 0);
  assert.equal(env.hub.data(env.state).nonYouthLoanHistory[0].returnReason, "completed");
  assert.equal(player.teamId, 1);
  assert.equal(player.rating, originalRating);
  assert.equal(player.morale, 70);
  assert.equal(player.moraleStage, "happy");
  assert.equal(player.wantsOut, false);
  assert.equal(player.refusing, false);
  const finalReport = env.state.inbox.find((message) =>
    message.data && message.data.rlcStaffLoanFinal === true);
  assert.ok(finalReport);
  assert.match(finalReport.title, /Loan Manager final report/);
});

test("active non-youth loans stay in the Squad player model after leaving the parent roster", () => {
  const env = environment();
  const offers = listAndAdvance(env, 11);
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept", loanOfferId: offers[0].id
  });
  assert.equal(accepted.ok, true);

  const player = env.controller.view(env.state).players.find((item) => item.id === 11);
  assert.ok(player);
  assert.equal(player.loan.id, accepted.loan.id);
  assert.equal(player.loan.hostClubName, accepted.loan.hostClubName);
  assert.equal(player.eligible, false);
});

test("non-youth loans use tiered win/loss odds and report deterministic +0.02 growth", () => {
  const env = environment();
  const player = env.state.players.find((item) => item.id === 11);
  player.rating = 60;
  player.ratingExact = 60;
  player.potential = 61;
  const offers = listAndAdvance(env, 11);
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept", loanOfferId: offers[0].id
  });
  assert.equal(accepted.ok, true);
  accepted.loan.fixturesRemaining = 20;

  const cases = [
    { tier: "bad", outcome: "win", chance: 0.20, pass: true },
    { tier: "bad", outcome: "loss", chance: 0.10, pass: false },
    { tier: "mid", outcome: "win", chance: 0.30, pass: true },
    { tier: "mid", outcome: "loss", chance: 0.15, pass: true },
    { tier: "best", outcome: "win", chance: 0.40, pass: true },
    { tier: "best", outcome: "loss", chance: 0.20, pass: true }
  ];
  for (let index = 0; index < cases.length; index++) {
    const item = cases[index];
    const fixtureId = "development-" + index;
    env.state.staff[0].tier = item.tier;
    env.hub.data(env.state).nonYouthLoanSeed =
      seedForRoll(accepted.loan.id, fixtureId, item.chance, item.pass);
    const hostWon = item.outcome === "win";
    env.engine.applyUserResult(env.state, {
      id: fixtureId,
      homeId: accepted.loan.hostTeamId,
      awayId: 1,
      homeWins: hostWon ? 1 : 0,
      awayWins: hostWon ? 0 : 1,
      played: false
    });

    assert.equal(accepted.loan.lastDevelopment.managerTier, item.tier);
    assert.equal(accepted.loan.lastDevelopment.outcome, item.outcome);
    assert.equal(accepted.loan.lastDevelopment.chance, item.chance);
    assert.equal(accepted.loan.lastDevelopment.ratingGain, item.pass ? 0.02 : 0);
  }
  assert.equal(player.ratingExact, 60.10);

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  const report = env.state.inbox.find((message) =>
    message.data && message.data.rlcStaffLoanId === accepted.loan.id);
  assert.ok(report);
  assert.match(report.body, /Tier I: 1 win roll at 20%, 1 loss roll at 10%/);
  assert.match(report.body, /Tier II: 1 win roll at 30%, 1 loss roll at 15%/);
  assert.match(report.body, /Tier III: 1 win roll at 40%, 1 loss roll at 20%/);
  assert.match(report.body, /Development this month: \+0\.10 rating/);
  assert.match(report.body, /Rating: 60\.00 to 60\.10/);
});

test("non-youth loan development respects reachable potential and the 99 cap", () => {
  const env = environment();
  const player = env.state.players.find((item) => item.id === 11);
  player.rating = 60;
  player.ratingExact = 60;
  player.potential = 60;
  const offers = listAndAdvance(env, 11);
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept", loanOfferId: offers[0].id
  });
  assert.equal(accepted.ok, true);
  env.hub.data(env.state).nonYouthLoanSeed =
    seedForRoll(accepted.loan.id, "at-potential", 0.20, true);

  env.engine.applyUserResult(env.state, {
    id: "at-potential",
    homeId: accepted.loan.hostTeamId,
    awayId: 1,
    homeWins: 1,
    awayWins: 0,
    played: false
  });

  assert.equal(accepted.loan.lastDevelopment.reason, "at-ceiling");
  assert.equal(accepted.loan.lastDevelopment.ratingGain, 0);
  assert.equal(player.ratingExact, 60);

  player.rating = 98;
  player.ratingExact = 98.99;
  player.potential = 100;
  env.hub.data(env.state).nonYouthLoanSeed =
    seedForRoll(accepted.loan.id, "global-cap", 0.20, true);
  env.engine.applyUserResult(env.state, {
    id: "global-cap",
    homeId: accepted.loan.hostTeamId,
    awayId: 1,
    homeWins: 1,
    awayWins: 0,
    played: false
  });
  assert.equal(player.ratingExact, 99);
  assert.equal(accepted.loan.lastDevelopment.ratingGain, 0.01);
});

test("aggregate Swiss wins and losses count without inventing appearances", () => {
  const options = {};
  const env = environment(options);
  const record = {};
  env.state.uxMajors = {
    events: [{
      id: 70,
      swiss: true,
      sw: [{ key: "A", sw: { rec: record } }]
    }]
  };
  const offers = listAndAdvance(env, 11);
  const hostKey = String(offers[0].clubId);
  record[hostKey] = { w: 0, l: 0 };
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept", loanOfferId: offers[0].id
  });
  assert.equal(accepted.ok, true);
  accepted.loan.fixturesRemaining = 2;
  const player = env.state.players.find((item) => item.id === 11);
  player.ratingExact = 60;
  options.simulateAdvance = () => {
    record[hostKey].w = 1;
    record[hostKey].l = 1;
    return { ok: true };
  };

  env.engine.advance(env.state);

  const report = env.state.inbox.find((message) =>
    message.data && message.data.rlcStaffLoanFinal === true);
  assert.ok(report);
  assert.match(report.body, /completed 2 host-club fixtures/);
  assert.match(report.body, /1 win, 1 loss/);
  assert.match(report.body, /Aggregate Swiss records do not include individual opponents/);
  assert.match(report.body, /Tier I: 1 win roll at 20%, 1 loss roll at 10%/);
  assert.match(report.body, /Rating: 60\.00 to /);
  assert.equal(env.state.players.find((player) => player.id === 11).teamId, 1);
});

test("active non-youth loans receive quiet-month and manual-recall reports", () => {
  const env = environment();
  const offers = listAndAdvance(env, 11);
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept",
    loanOfferId: offers[0].id
  });
  assert.equal(accepted.ok, true);

  env.state.currentDate = "2026-10-01";
  env.engine.advance(env.state);
  const monthly = env.state.inbox.find((message) =>
    message.data && message.data.rlcStaffLoanId === accepted.loan.id);
  assert.ok(monthly);
  assert.match(monthly.title, /2026-09/);
  assert.match(monthly.body, /No host-club fixtures were recorded/);
  assert.match(monthly.body, /Weekly wage split \(parent club \/ host club\): \d+% \/ \d+%/);

  assert.equal(env.controller.handle(env.state, {
    op: "loan-recall", loanId: accepted.loan.id
  }).ok, true);
  const finalReport = env.state.inbox.find((message) =>
    message.data && message.data.rlcStaffLoanFinal === true);
  assert.ok(finalReport);
  assert.match(finalReport.title, /Loan Manager recall report/);
  assert.match(finalReport.body, /player was recalled/i);
});

test("season rollover returns any remaining non-youth loans", () => {
  const env = environment();
  const offers = listAndAdvance(env, 11);
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept",
    loanOfferId: offers[0].id
  });
  assert.equal(accepted.ok, true);

  env.engine.startNextSeason(env.state);

  assert.equal(env.hub.data(env.state).nonYouthLoans.length, 0);
  assert.equal(env.hub.data(env.state).nonYouthLoanHistory[0].returnReason, "season-ending");
  assert.equal(env.state.players.find((player) => player.id === 11).teamId, 1);
});

test("a loan reserves the parent club's import place until return", () => {
  const env = environment();
  const player = env.state.players.find((item) => item.id === 11);
  player.home = "na";
  const offers = listAndAdvance(env, player.id);
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept",
    loanOfferId: offers[0].id
  });
  assert.equal(accepted.ok, true);

  const incoming = {
    id: 98,
    name: "Incoming Import",
    home: "na",
    teamId: 4
  };
  env.state.players.push(incoming);
  assert.equal(env.guardedTransfer()(env.state, incoming, env.state.teams[1], env.state.teams[0]), false);
  assert.match(env.state.inbox[env.state.inbox.length - 1].title, /Loan return place reserved/);
  assert.match(env.state.inbox[env.state.inbox.length - 1].body, /import place/);
});

test("active loans block transfers until recalled", () => {
  const env = environment();
  env.state.teams[0].playerIds.push(31, 32);
  const offers = listAndAdvance(env, 11);
  const accepted = env.controller.handle(env.state, {
    op: "loan-accept",
    loanOfferId: offers[0].id
  });
  assert.equal(accepted.ok, true);

  const player = env.state.players.find((item) => item.id === 11);
  assert.equal(env.guardedTransfer()(env.state, player, env.state.teams[1], env.state.teams[3]), false);
  assert.match(env.state.inbox[env.state.inbox.length - 1].title, /Loan transfer blocked/);

  const incoming = {
    id: 99,
    name: "Incoming Player",
    home: "eu",
    teamId: 4
  };
  env.state.players.push(incoming);
  assert.equal(env.guardedTransfer()(env.state, incoming, env.state.teams[1], env.state.teams[0]), false);
  assert.match(env.state.inbox[env.state.inbox.length - 1].title, /Loan return place reserved/);

  assert.equal(env.controller.handle(env.state, {
    op: "loan-recall", loanId: accepted.loan.id
  }).ok, true);
  assert.equal(env.guardedTransfer()(env.state, player, env.state.teams[1], env.state.teams[3]), true);
});
