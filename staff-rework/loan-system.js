"use strict";

const crypto = require("node:crypto");
const schedule = require("./loan-schedule");
const staffMarket = require("./staff-market");

const LOAN_FIXTURE_OPTIONS = [10, 15, 20, 25, 30, 35, 40, 45, 50];
const LOAN_CAPACITY = { bad: 2, mid: 3, best: 5 };
const NON_YOUTH_LOAN_DEVELOPMENT_ODDS = {
  bad: { win: 0.20, loss: 0.10 },
  mid: { win: 0.30, loss: 0.15 },
  best: { win: 0.40, loss: 0.20 }
};
const TIER_ORDER = ["bad", "mid", "best"];
const ROSTER_MAX = 7;
const IMPORT_LIMIT = 1;
const HISTORY_LIMIT = 20;
let transferGuardsInstalled = false;
const wageSplitHubs = new WeakSet();

function isManager(engine, state) {
  return !!state && (typeof engine.isPlayerCareer !== "function" || !engine.isPlayerCareer(state));
}

function namespace(state, id) {
  return state && state.hubPlusData && state.hubPlusData[id] &&
    typeof state.hubPlusData[id] === "object" ? state.hubPlusData[id] : null;
}

function dataFor(hub, state) {
  const data = hub.data(state);
  if (!Array.isArray(data.nonYouthLoans)) data.nonYouthLoans = [];
  if (!Array.isArray(data.nonYouthLoanOffers)) data.nonYouthLoanOffers = [];
  if (!Array.isArray(data.nonYouthLoanHistory)) data.nonYouthLoanHistory = [];
  if (!Array.isArray(data.nonYouthLoanOffersSeen)) data.nonYouthLoanOffersSeen = [];
  if (!Number.isInteger(data.nextNonYouthLoanId) || data.nextNonYouthLoanId < 1) {
    data.nextNonYouthLoanId = 1;
  }
  if (!Number.isInteger(data.nextNonYouthLoanOfferId) || data.nextNonYouthLoanOfferId < 1) {
    data.nextNonYouthLoanOfferId = 1;
  }
  if (!/^[0-9a-f]{32}$/i.test(String(data.nonYouthLoanSeed || ""))) {
    data.nonYouthLoanSeed = crypto.randomBytes(16).toString("hex");
  }
  if (data.nonYouthLoanOfferWindow !== null &&
      typeof data.nonYouthLoanOfferWindow !== "string") {
    data.nonYouthLoanOfferWindow = null;
  }
  for (const offer of data.nonYouthLoanOffers) {
    if (offer) ensureOfferWageSplit(offer, data.nonYouthLoanSeed + ":offer:" + offer.id);
  }
  const userPlayers = (Array.isArray(state.players) ? state.players : [])
    .filter((player) => isUserPlayer(state, player));
  if (userPlayers.length) {
    const userPlayerIds = new Set(userPlayers.map((player) => String(player.id)));
    for (const player of userPlayers) player.nonYouthLoanListed = false;
    data.nonYouthLoanOffers = data.nonYouthLoanOffers.filter((offer) =>
      offer && !userPlayerIds.has(String(offer.playerId)));
  }
  return data;
}

function loanManagerTier(state) {
  let tierIndex = -1;
  for (const member of Array.isArray(state && state.staff) ? state.staff : []) {
    if (!member || member.role !== "loan_manager") continue;
    tierIndex = Math.max(tierIndex, TIER_ORDER.indexOf(member.tier));
  }
  return tierIndex >= 0 ? TIER_ORDER[tierIndex] : null;
}

function loanManagerCapacity(state) {
  const tier = loanManagerTier(state);
  return tier ? LOAN_CAPACITY[tier] : 0;
}

function sharedActiveLoanCount(state) {
  const staffData = namespace(state, "staff-rework");
  const academyData = namespace(state, "youth-academy");
  const genericLoans = staffData && Array.isArray(staffData.nonYouthLoans)
    ? staffData.nonYouthLoans : [];
  const academy = academyData && academyData.youthAcademy;
  const youthLoans = academy && Array.isArray(academy.loans) ? academy.loans : [];
  return genericLoans.filter((loan) => loan && loan.status !== "returned").length +
    youthLoans.filter((loan) => loan && loan.status !== "returned").length;
}

function findTeam(engine, state, id) {
  if (typeof engine.teamById === "function") return engine.teamById(state, id);
  return (state.teams || []).find((team) => team && String(team.id) === String(id)) || null;
}

function findPlayer(engine, state, id) {
  if (typeof engine.playerById === "function") return engine.playerById(state, id);
  return (state.players || []).find((player) => player && String(player.id) === String(id)) || null;
}

function currentTeam(engine, state) {
  return findTeam(engine, state, state && state.userTeamId);
}

function hasId(ids, id) {
  return Array.isArray(ids) && ids.some((item) => String(item) === String(id));
}

function isUserPlayer(state, player) {
  return !!(player && (player.isUser === true ||
    state && state.userPlayerId != null &&
      String(player.id) === String(state.userPlayerId)));
}

function activeLoanForPlayer(data, playerId) {
  return data.nonYouthLoans.find((loan) => loan && loan.status !== "returned" &&
    String(loan.playerId) === String(playerId)) || null;
}

function activeLoansForParent(data, teamId) {
  return data.nonYouthLoans.filter((loan) => loan && loan.status !== "returned" &&
    String(loan.parentTeamId) === String(teamId));
}

function youthLoansForParent(state, teamId) {
  const academyData = namespace(state, "youth-academy");
  const academy = academyData && academyData.youthAcademy;
  return academy && Array.isArray(academy.loans)
    ? academy.loans.filter((loan) => loan && loan.status !== "returned" &&
      String(loan.parentTeamId) === String(teamId))
    : [];
}

function parentLoanReservations(state, teamId, staffData) {
  const data = staffData || namespace(state, "staff-rework");
  const nonYouthLoans = data && Array.isArray(data.nonYouthLoans)
    ? data.nonYouthLoans : [];
  return nonYouthLoans.filter((loan) => loan && loan.status !== "returned" &&
    String(loan.parentTeamId) === String(teamId))
    .concat(youthLoansForParent(state, teamId));
}

function allLoansForParent(data, state, teamId) {
  return parentLoanReservations(state, teamId, data);
}

function regionKey(region) {
  return String(region || "").toLowerCase().replace(/_b$/, "");
}

function isImportForTeam(player, team) {
  const home = regionKey(player && player.home);
  const region = regionKey(team && team.region);
  return !!home && !!region && home !== region;
}

function importCount(engine, state, team) {
  return (Array.isArray(team && team.playerIds) ? team.playerIds : [])
    .map((id) => findPlayer(engine, state, id))
    .filter((player) => player && !player.retired && isImportForTeam(player, team)).length;
}

function reservedImports(engine, state, data, teamId) {
  const team = findTeam(engine, state, teamId);
  if (!team) return 0;
  return allLoansForParent(data, state, teamId)
    .map((loan) => findPlayer(engine, state, loan.playerId))
    .filter((player) => player && isImportForTeam(player, team)).length;
}

function parentLoanImportReservations(engine, state, teamId) {
  const data = namespace(state, "staff-rework") || {};
  return reservedImports(engine, state, data, teamId);
}

function fixtureIdentity(state, fixture, index) {
  if (fixture && fixture.id != null) return "id:" + String(fixture.id);
  return [
    String(state.currentDate || ""),
    String(fixture && fixture.homeId),
    String(fixture && fixture.awayId),
    String(fixture && fixture.homeWins),
    String(fixture && fixture.awayWins),
    String(index)
  ].join(":");
}

function monthOf(date) {
  const value = String(date || "").slice(0, 7);
  return /^\d{4}-\d{2}$/.test(value) ? value : null;
}

function nextMonth(month) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 7);
}

function stableRandom(seed) {
  const bytes = crypto.createHash("sha256").update(String(seed)).digest();
  return bytes.readUInt32LE(0) / 4294967296;
}

function validWagePercent(value) {
  return Number.isInteger(value) && value >= 0 && value <= 100 && value % 10 === 0;
}

function wageSplit(parentPercent) {
  return {
    parentPercent,
    hostPercent: 100 - parentPercent
  };
}

function wageSplitForSeed(seed) {
  return wageSplit(Math.floor(stableRandom(seed) * 11) * 10);
}

function ensureOfferWageSplit(offer, seed) {
  const parentPercent = Number(offer && offer.wageSplit && offer.wageSplit.parentPercent);
  if (offer && validWagePercent(parentPercent)) {
    offer.wageSplit = wageSplit(parentPercent);
  } else if (offer) {
    offer.wageSplit = wageSplitForSeed(seed);
  }
  return offer && offer.wageSplit;
}

function loanWageSplit(loan) {
  const parentPercent = Number(loan && loan.wageSplit && loan.wageSplit.parentPercent);
  return validWagePercent(parentPercent) ? wageSplit(parentPercent) : wageSplit(0);
}

function weeklyWage(player) {
  return Math.max(0, Math.round(Number(player && player.wage) || 0));
}

function parentWeeklyWage(loan, player) {
  return Math.round(weeklyWage(player) * loanWageSplit(loan).parentPercent / 100);
}

function activeLoanRecords(state) {
  const staffData = namespace(state, "staff-rework");
  const academyData = namespace(state, "youth-academy");
  const academy = academyData && academyData.youthAcademy;
  const staffLoans = staffData && Array.isArray(staffData.nonYouthLoans)
    ? staffData.nonYouthLoans : [];
  const youthLoans = academy && Array.isArray(academy.loans) ? academy.loans : [];
  return staffLoans.concat(youthLoans).filter((loan) => loan && loan.status !== "returned");
}

function wageShareDeltaForTeam(engine, state, team) {
  if (!state || !team || team.id == null) return 0;
  let delta = 0;
  for (const loan of activeLoanRecords(state)) {
    const player = findPlayer(engine, state, loan.playerId);
    if (!player || player.retired) continue;
    const fullWage = weeklyWage(player);
    if (!fullWage) continue;
    const split = loanWageSplit(loan);
    const parentWage = parentWeeklyWage(loan, player);
    const hostWage = fullWage - parentWage;
    if (String(team.id) === String(loan.parentTeamId) &&
        String(player.teamId) === String(loan.hostTeamId) &&
        !hasId(team.playerIds, player.id)) {
      delta += parentWage;
    } else if (String(team.id) === String(loan.hostTeamId) &&
        String(player.teamId) === String(loan.hostTeamId) &&
        hasId(team.playerIds, player.id)) {
      delta += hostWage - fullWage;
    }
  }
  return delta;
}

function installWageSplitPayroll(hub, engine) {
  if (wageSplitHubs.has(hub)) return;
  if (typeof hub.get !== "function" || typeof hub.replace !== "function") {
    throw new Error("Staff Rework wage splits require the Hub league replacement API.");
  }
  for (const name of ["teamWages", "wageBill"]) {
    const original = hub.get("league", name);
    if (typeof original !== "function") {
      throw new Error("Staff Rework wage splits require the beta.35 league " + name + " hook.");
    }
    const replaced = hub.replace("league", name, (base) => {
      if (typeof base !== "function") {
        throw new Error("Staff Rework could not install the league " + name + " wage-split hook.");
      }
      return function () {
        const result = base.apply(this, arguments);
        const state = arguments[0];
        if (!isManager(engine, state)) return result;
        if (name === "teamWages") {
          return Number(result) + wageShareDeltaForTeam(engine, state, arguments[1]);
        }
        const team = currentTeam(engine, state);
        if (!team || !result || typeof result !== "object") return result;
        const delta = wageShareDeltaForTeam(engine, state, team);
        if (!delta) return result;
        const adjusted = Object.assign({}, result);
        adjusted.players = (Number(adjusted.players) || 0) + delta;
        adjusted.total = (Number(adjusted.total) || 0) + delta;
        return adjusted;
      };
    });
    if (replaced === false) {
      throw new Error("Staff Rework failed to install the league " + name + " wage-split hook.");
    }
  }
  wageSplitHubs.add(hub);
}

function appendInboxMessage(state, title, body, data) {
  if (!Array.isArray(state.inbox)) state.inbox = [];
  const maxId = state.inbox.reduce((max, message) =>
    Math.max(max, Number(message && message.id) || 0), 0);
  const id = Math.max(Number(state.nextId) || 1, maxId + 1);
  state.nextId = id + 1;
  state.inbox.push({
    id,
    date: state.currentDate || null,
    unread: true,
    resolved: false,
    type: "board",
    title,
    body,
    data: data || {}
  });
}

function reportStats(loan, month) {
  if (!loan.monthlyReportData || typeof loan.monthlyReportData !== "object") {
    loan.monthlyReportData = {};
  }
  if (!loan.monthlyReportData[month]) {
    loan.monthlyReportData[month] = {
      fixtures: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      aggregateSwiss: 0,
      ratingBefore: null,
      ratingAfter: null,
      ratingGain: 0,
      rollsByTier: {}
    };
  }
  const stats = loan.monthlyReportData[month];
  if (!stats.rollsByTier || typeof stats.rollsByTier !== "object") stats.rollsByTier = {};
  if (!Number.isFinite(Number(stats.ratingGain))) stats.ratingGain = 0;
  return stats;
}

function appendMonthlyReport(state, loan, month, stats, reportType) {
  const finalReport = reportType === "completed" || reportType === "recalled";
  stats = stats || reportStats(loan, month);
  const summary = stats.fixtures
    ? loan.hostClubName + " completed " + stats.fixtures +
      (stats.fixtures === 1 ? " host-club fixture in " : " host-club fixtures in ") + month +
      ": " + stats.wins + (stats.wins === 1 ? " win, " : " wins, ") +
      stats.losses + (stats.losses === 1 ? " loss." : " losses.")
    : "No host-club fixtures were recorded for " + month + ".";
  const details = [];
  if (stats.aggregateSwiss) {
    details.push("Aggregate Swiss records do not include individual opponents.");
  }
  const split = loanWageSplit(loan);
  details.push("Weekly wage split (parent club / host club): " +
    split.parentPercent + "% / " + split.hostPercent + "%.");
  for (const [tier, rolls] of Object.entries(stats.rollsByTier)) {
    const tierIndex = TIER_ORDER.indexOf(tier);
    const tierName = tierIndex >= 0 ? ["I", "II", "III"][tierIndex] : "I";
    const odds = NON_YOUTH_LOAN_DEVELOPMENT_ODDS[tier] || NON_YOUTH_LOAN_DEVELOPMENT_ODDS.bad;
    const outcomes = [];
    if (rolls.wins) outcomes.push(rolls.wins + (rolls.wins === 1 ? " win roll at " : " win rolls at ") +
      Math.round(odds.win * 100) + "%");
    if (rolls.losses) outcomes.push(rolls.losses + (rolls.losses === 1 ? " loss roll at " : " loss rolls at ") +
      Math.round(odds.loss * 100) + "%");
    if (outcomes.length) details.push("Tier " + tierName + ": " + outcomes.join(", ") + ".");
  }
  details.push(stats.ratingGain > 0
    ? "Development this month: +" + Number(stats.ratingGain).toFixed(2) + " rating."
    : "No rating gain this month.");
  if (Number.isFinite(Number(stats.ratingBefore)) &&
      Number.isFinite(Number(stats.ratingAfter))) {
    details.push("Rating: " + Number(stats.ratingBefore).toFixed(2) +
      " to " + Number(stats.ratingAfter).toFixed(2) + ".");
  }
  if (reportType === "completed") {
    details.push("The agreed fixture term is complete; the player has returned to your club.");
  } else if (reportType === "recalled") {
    details.push("The player was recalled and has returned to your club.");
  } else if (loan.status === "returned") {
    details.push("The loan ended because the season was ending; the player has returned to your club.");
  } else if (loan.returnPending) {
    details.push("The loan return is pending because a roster or import place needs to be freed.");
  } else {
    details.push(loan.fixturesRemaining + " host-club fixtures remain.");
  }
  const title = reportType === "completed"
    ? "Loan Manager final report: "
    : reportType === "recalled"
      ? "Loan Manager recall report: "
      : "Loan Manager monthly report: ";
  appendInboxMessage(state, title + loan.playerName + " (" + month + ")",
    [summary].concat(details).join(" "), {
      rlcStaffLoanId: loan.id,
      rlcStaffLoanMonth: month,
      rlcStaffLoanFinal: finalReport,
      rlcStaffLoanReason: reportType || null
    });
}

function flushPreviousReports(state, loan, currentMonth) {
  let reportMonth = loan.reportMonth || currentMonth;
  let sent = 0;
  while (reportMonth < currentMonth && sent < 36) {
    const stats = reportStats(loan, reportMonth);
    appendMonthlyReport(state, loan, reportMonth, stats, null);
    delete loan.monthlyReportData[reportMonth];
    reportMonth = nextMonth(reportMonth);
    sent++;
  }
  loan.reportMonth = reportMonth;
}

function recordFixtureStats(state, loan, outcome, aggregateSwiss, development) {
  const month = monthOf(state.currentDate);
  if (!month) return null;
  if (!loan.reportMonth) loan.reportMonth = month;
  const stats = reportStats(loan, month);
  stats.fixtures++;
  if (outcome === "win") stats.wins++;
  else stats.losses++;
  if (aggregateSwiss) stats.aggregateSwiss++;
  const tierRolls = stats.rollsByTier[development.managerTier] ||
    (stats.rollsByTier[development.managerTier] = { wins: 0, losses: 0 });
  if (outcome === "win") tierRolls.wins++;
  else tierRolls.losses++;
  if (stats.ratingBefore == null) stats.ratingBefore = development.ratingBefore;
  stats.ratingAfter = development.ratingAfter;
  stats.ratingGain += Number(development.ratingGain) || 0;
  return { month, stats };
}

function appendOfferMail(state, offer) {
  const split = offer.wageSplit || wageSplit(0);
  appendInboxMessage(state, "Loan offer for " + offer.playerName,
    offer.clubName + " have offered to loan " + offer.playerName + " for " +
      offer.fixtures + " fixtures with a weekly wage split of " + split.parentPercent +
      "% for your club and " + split.hostPercent + "% for the host. Review the offer in Transfers > Staff Rework loans.",
    { rlcStaffLoanOffer: offer.id });
}

function loanHostCandidates(engine, state, player) {
  return (state.teams || []).filter((team) => {
    if (!team || String(team.id) === String(state.userTeamId) ||
        team.national || team.nation || !team.region) return false;
    if (!Array.isArray(team.playerIds) || team.playerIds.length >= ROSTER_MAX) return false;
    return importCount(engine, state, team) +
      (isImportForTeam(player, team) ? 1 : 0) <= IMPORT_LIMIT;
  });
}

function refreshOffers(hub, engine, state) {
  if (!isManager(engine, state) || !loanManagerCapacity(state)) return;
  const data = dataFor(hub, state);
  const window = schedule.transferWindowFor(hub, engine, state);
  if (!window || typeof window.open !== "boolean") return;
  if (!window.open) {
    if (data.nonYouthLoanOfferWindow) {
      data.nonYouthLoanOffers = [];
      data.nonYouthLoanOfferWindow = null;
    }
    return;
  }
  const windowKey = String(state.season || 0) + ":" + String(window.kind || "transfer");
  if (data.nonYouthLoanOfferWindow !== windowKey) {
    data.nonYouthLoanOffers = [];
    data.nonYouthLoanOfferWindow = windowKey;
  }
  const dates = schedule.seasonDates(state);
  if (!dates) return;
  if (String(state.currentDate || "").slice(0, 10) >= dates.recallDate) {
    data.nonYouthLoanOffers = [];
    return;
  }
  const parent = currentTeam(engine, state);
  if (!parent) return;
  const players = (Array.isArray(parent.playerIds) ? parent.playerIds : [])
    .map((id) => findPlayer(engine, state, id))
    .filter((player) => player && !player.retired && player.youthAcademy !== true &&
      !isUserPlayer(state, player) && player.nonYouthLoanListed === true &&
      !activeLoanForPlayer(data, player.id) &&
      Number(player.contractSeasons) > 1);
  for (const player of players) {
    if (data.nonYouthLoanOffers.some((offer) =>
      offer && String(offer.playerId) === String(player.id))) continue;
    const candidates = loanHostCandidates(engine, state, player).filter((host) =>
      schedule.seasonOfferOptions(
        schedule.bestCaseRemainingFixtures(hub, state, host, dates)
      ).length > 0);
    if (!candidates.length) continue;
    const sequence = data.nextNonYouthLoanOfferId;
    const random = stableRandom(data.nonYouthLoanSeed + ":" + windowKey + ":" +
      player.id + ":" + sequence);
    const host = candidates[Math.floor(random * candidates.length)];
    const lengths = schedule.seasonOfferOptions(
      schedule.bestCaseRemainingFixtures(hub, state, host, dates)
    );
    const fixtures = lengths[Math.floor(stableRandom(
      data.nonYouthLoanSeed + ":length:" + windowKey + ":" + player.id + ":" + sequence
    ) * lengths.length)];
    const offer = {
      id: data.nextNonYouthLoanOfferId++,
      playerId: player.id,
      playerName: player.name,
      clubId: host.id,
      clubName: host.name || host.tag || "Club",
      region: host.region,
      fixtures,
      wageSplit: wageSplitForSeed(data.nonYouthLoanSeed + ":wagesplit:" +
        windowKey + ":" + player.id + ":" + sequence),
      windowKey,
      date: state.currentDate || null
    };
    data.nonYouthLoanOffers.push(offer);
    appendOfferMail(state, offer);
  }
}

function listPlayer(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Loans are only available in Manager Career." };
  if (!loanManagerCapacity(state)) return { ok: false, error: "Hire a Loan Manager before listing players." };
  const data = dataFor(hub, state);
  const team = currentTeam(engine, state);
  const player = findPlayer(engine, state, Number(payload.playerId));
  if (!team || !player || player.retired || player.youthAcademy === true ||
      isUserPlayer(state, player) ||
      String(player.teamId) !== String(team.id) || !hasId(team.playerIds, player.id)) {
    return { ok: false, error: "Only a non-youth player on your first-team roster can be listed; your player-manager character cannot be loaned." };
  }
  if (!Number.isFinite(Number(player.contractSeasons)) || Number(player.contractSeasons) <= 1) {
    return { ok: false, error: "Players with one or fewer contract seasons cannot be listed for loan." };
  }
  if (activeLoanForPlayer(data, player.id)) return { ok: false, error: "This player is already on loan." };
  player.nonYouthLoanListed = true;
  return { ok: true, playerId: player.id };
}

function unlistPlayer(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Loans are only available in Manager Career." };
  const data = dataFor(hub, state);
  const player = findPlayer(engine, state, Number(payload.playerId));
  if (!player || player.youthAcademy === true) {
    return { ok: false, error: "This non-youth player could not be found." };
  }
  if (activeLoanForPlayer(data, player.id)) {
    return { ok: false, error: "Recall the player before removing them from the loan list." };
  }
  player.nonYouthLoanListed = false;
  data.nonYouthLoanOffers = data.nonYouthLoanOffers.filter((offer) =>
    offer && String(offer.playerId) !== String(player.id));
  return { ok: true, playerId: player.id };
}

function acceptOffer(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Loans are only available in Manager Career." };
  if (state.pendingMatch != null) return { ok: false, error: "Finish the current match first." };
  const data = dataFor(hub, state);
  const capacity = loanManagerCapacity(state);
  if (!capacity) return { ok: false, error: "Hire a Loan Manager before accepting a loan offer." };
  if (sharedActiveLoanCount(state) >= capacity) {
    return { ok: false, error: "The Loan Manager has reached the shared active-loan capacity for this tier." };
  }
  const dates = schedule.seasonDates(state);
  if (!dates) return { ok: false, error: "The season dates are unavailable, so this loan cannot be accepted safely." };
  if (String(state.currentDate || "").slice(0, 10) >= dates.recallDate) {
    return { ok: false, error: "New loans cannot be accepted within seven days of the next season." };
  }
  refreshOffers(hub, engine, state);
  const transferWindow = schedule.transferWindowFor(hub, engine, state);
  if (!transferWindow || transferWindow.open !== true) {
    return { ok: false, error: "Loan offers can only be accepted during transfer windows." };
  }
  const offer = data.nonYouthLoanOffers.find((item) =>
    item && Number(item.id) === Number(payload.loanOfferId));
  if (!offer || !LOAN_FIXTURE_OPTIONS.includes(Number(offer.fixtures))) {
    return { ok: false, error: "This loan offer is no longer available." };
  }
  const parent = currentTeam(engine, state);
  const host = findTeam(engine, state, offer.clubId);
  const player = findPlayer(engine, state, offer.playerId);
  if (!parent || !host || !player || player.retired || player.youthAcademy === true ||
      isUserPlayer(state, player) ||
      player.nonYouthLoanListed !== true || String(player.teamId) !== String(parent.id) ||
      !hasId(parent.playerIds, player.id)) {
    return { ok: false, error: "The player or club for this loan offer is no longer available." };
  }
  if (!Number.isFinite(Number(player.contractSeasons)) || Number(player.contractSeasons) <= 1) {
    return { ok: false, error: "Players with one or fewer contract seasons cannot be loaned." };
  }
  if (Number(offer.fixtures) > schedule.bestCaseRemainingFixtures(hub, state, host, dates)) {
    return { ok: false, error: "The host club no longer has enough estimated fixtures before the season recall." };
  }
  if (!Array.isArray(host.playerIds) || host.playerIds.length >= ROSTER_MAX) {
    return { ok: false, error: "The offering club no longer has roster space." };
  }
  if (importCount(engine, state, host) + (isImportForTeam(player, host) ? 1 : 0) > IMPORT_LIMIT) {
    return { ok: false, error: "The offering club has reached its import limit." };
  }
  const parentLoans = allLoansForParent(data, state, parent.id);
  if (parent.playerIds.length + parentLoans.length > ROSTER_MAX) {
    return { ok: false, error: "The club's roster and reserved loan-return places exceed the roster limit." };
  }
  if (importCount(engine, state, parent) +
      reservedImports(engine, state, data, parent.id) > IMPORT_LIMIT) {
    return { ok: false, error: "The club's import limit is already exceeded." };
  }

  const offerSplit = ensureOfferWageSplit(
    offer, data.nonYouthLoanSeed + ":offer:" + offer.id
  );
  parent.playerIds = parent.playerIds.filter((id) => String(id) !== String(player.id));
  if (!hasId(host.playerIds, player.id)) host.playerIds.push(player.id);
  player.teamId = host.id;
  player.nonYouthLoanListed = false;
  const loan = {
    id: data.nextNonYouthLoanId++,
    playerId: player.id,
    playerName: player.name,
    parentTeamId: parent.id,
    hostTeamId: host.id,
    hostClubName: host.name || host.tag || "Club",
    region: host.region,
    fixturesTotal: Number(offer.fixtures),
    fixturesRemaining: Number(offer.fixtures),
    wageSplit: Object.assign({}, offerSplit),
    startedDate: state.currentDate || null,
    reportMonth: monthOf(state.currentDate),
    monthlyReportData: {},
    processedSeries: [],
    swissProgress: snapshotSwissRecordsForTeam(state, host.id),
    status: "active",
    lastOutcome: null
  };
  data.nonYouthLoans.push(loan);
  data.nonYouthLoanOffers = data.nonYouthLoanOffers.filter((item) =>
    item && String(item.playerId) !== String(player.id));
  return { ok: true, loan };
}

function returnLoan(engine, state, data, loan, reason) {
  const parent = findTeam(engine, state, loan.parentTeamId);
  const host = findTeam(engine, state, loan.hostTeamId);
  const player = findPlayer(engine, state, loan.playerId);
  if (!parent || !host || !player || !Array.isArray(parent.playerIds) || !Array.isArray(host.playerIds)) {
    return { ok: false, error: "The loaned player or one of its clubs could not be found." };
  }
  const sharedOccupancy = parent.playerIds.length + allLoansForParent(data, state, parent.id).length;
  if (sharedOccupancy > ROSTER_MAX) return { ok: false, error: "Free a roster place before recalling this player." };
  if (importCount(engine, state, parent) +
      reservedImports(engine, state, data, parent.id) > IMPORT_LIMIT) {
    return { ok: false, error: "Free an import place before recalling this player." };
  }
  if (String(player.teamId) !== String(host.id) && !hasId(host.playerIds, player.id)) {
    return { ok: false, error: "The player is no longer registered with the loan club." };
  }
  host.playerIds = host.playerIds.filter((id) => String(id) !== String(player.id));
  if (!hasId(parent.playerIds, player.id)) parent.playerIds.push(player.id);
  player.teamId = parent.id;
  const morale = Number(player.morale);
  if (player.moraleStage !== "happy" || !Number.isFinite(morale) || morale < 70 ||
      player.wantsOut === true || player.refusing === true) {
    player.morale = Math.min(100, Math.max(70, Number.isFinite(morale) ? morale : 70));
    player.moraleStage = "happy";
    player.wantsOut = false;
    player.refusing = false;
  }
  player.nonYouthLoanListed = false;
  data.nonYouthLoans = data.nonYouthLoans.filter((item) => item !== loan);
  loan.status = "returned";
  loan.returnedDate = state.currentDate || null;
  loan.returnReason = reason;
  data.nonYouthLoanHistory.unshift(Object.assign({}, loan));
  if (data.nonYouthLoanHistory.length > HISTORY_LIMIT) {
    data.nonYouthLoanHistory.length = HISTORY_LIMIT;
  }
  return {
    ok: true,
    playerId: player.id,
    playerName: player.name,
    archivedLoan: data.nonYouthLoanHistory[0]
  };
}

function recallLoan(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Loans are only available in Manager Career." };
  if (state.pendingMatch != null) return { ok: false, error: "Finish the current match first." };
  const data = dataFor(hub, state);
  const loan = data.nonYouthLoans.find((item) => item &&
    Number(item.id) === Number(payload.loanId) &&
    String(item.parentTeamId) === String(state.userTeamId));
  if (!loan) return { ok: false, error: "This non-youth loan is no longer active for your club." };
  const result = returnLoan(engine, state, data, loan, "recalled");
  if (result.ok) {
    const month = monthOf(state.currentDate) || loan.reportMonth;
    if (month) {
      flushPreviousReports(state, loan, month);
      appendMonthlyReport(state, loan, month, reportStats(loan, month), "recalled");
      loan.finalReportSent = true;
      if (result.archivedLoan) result.archivedLoan.finalReportSent = true;
    }
  }
  return result;
}

function declineOffer(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Loans are only available in Manager Career." };
  const data = dataFor(hub, state);
  const before = data.nonYouthLoanOffers.length;
  data.nonYouthLoanOffers = data.nonYouthLoanOffers.filter((offer) =>
    offer && Number(offer.id) !== Number(payload.loanOfferId));
  return before === data.nonYouthLoanOffers.length
    ? { ok: false, error: "This loan offer is no longer available." }
    : { ok: true };
}

function snapshotSwissRecords(state) {
  const result = {};
  const events = state.uxMajors && Array.isArray(state.uxMajors.events)
    ? state.uxMajors.events : [];
  for (const event of events) {
    if (!event || !event.swiss) continue;
    for (const group of Array.isArray(event.sw) ? event.sw : []) {
      const record = group && group.sw && group.sw.rec;
      if (!record) continue;
      const groupId = String(event.id) + ":" + String(group.key);
      result[groupId] = {};
      for (const [teamId, value] of Object.entries(record)) {
        result[groupId][String(teamId)] = {
          wins: Math.max(0, Number(value && value.w) || 0),
          losses: Math.max(0, Number(value && value.l) || 0)
        };
      }
    }
  }
  return result;
}

function snapshotSwissRecordsForTeam(state, teamId) {
  const records = snapshotSwissRecords(state);
  const teamKey = String(teamId);
  const result = {};
  for (const [groupId, teams] of Object.entries(records)) {
    if (teams && teams[teamKey]) result[groupId] = teams[teamKey];
  }
  return result;
}

function hostOutcome(fixture, hostTeamId) {
  const hostHome = String(fixture.homeId) === String(hostTeamId);
  const hostWins = Number(hostHome ? fixture.homeWins : fixture.awayWins);
  const awayWins = Number(hostHome ? fixture.awayWins : fixture.homeWins);
  return hostWins > awayWins ? "win" : "loss";
}

function processLoanFixture(hub, engine, state, fixture, index, options) {
  if (!fixture || !fixture.played) return;
  options = options || {};
  const data = dataFor(hub, state);
  const key = fixtureIdentity(state, fixture, index);
  for (const loan of data.nonYouthLoans.slice()) {
    if (!loan || Number(loan.fixturesRemaining) <= 0 ||
        (String(fixture.homeId) !== String(loan.hostTeamId) &&
          String(fixture.awayId) !== String(loan.hostTeamId)) ||
        (options.loanId != null && String(options.loanId) !== String(loan.id))) continue;
    if (!Array.isArray(loan.processedSeries)) loan.processedSeries = [];
    if (loan.processedSeries.includes(key)) continue;
    loan.processedSeries.push(key);
    const outcome = hostOutcome(fixture, loan.hostTeamId);
    const managerTier = loanManagerTier(state) || "bad";
    const baseOdds = NON_YOUTH_LOAN_DEVELOPMENT_ODDS[managerTier];
    // Mentoring scales the development chance (neutral at 10, shared helper).
    const mentoringMultiplier = staffMarket.attributeMultiplierFor(state, "loan_manager", "mentoring");
    const chance = Math.min(1, baseOdds[outcome] * mentoringMultiplier);
    const player = findPlayer(engine, state, loan.playerId);
    const currentRating = player
      ? Number(player.ratingExact == null ? player.rating : player.ratingExact)
      : NaN;
    let ratingAfter = currentRating;
    let ratingGain = 0;
    let reason = "chance-missed";
    if (player && Number.isFinite(currentRating) &&
        stableRandom(data.nonYouthLoanSeed + ":" + loan.id + ":" + key) < chance) {
      const reachable = typeof engine.reachableCeiling === "function"
        ? Number(engine.reachableCeiling(player))
        : Number(player.potential);
      const ceiling = Math.min(99, Number.isFinite(reachable) ? reachable : 99);
      ratingAfter = Math.min(ceiling, Number((currentRating + 0.02).toFixed(10)));
      ratingGain = Math.max(0, Number((ratingAfter - currentRating).toFixed(10)));
      reason = ratingGain > 0 ? "developed" : "at-ceiling";
      if (ratingGain > 0) {
        player.ratingExact = ratingAfter;
        player.rating = Math.floor(ratingAfter + 1e-9);
      }
    }
    const development = {
      managerTier,
      outcome,
      chance,
      ratingBefore: currentRating,
      ratingAfter: ratingGain > 0 ? ratingAfter : currentRating,
      ratingGain,
      reason
    };
    loan.lastDevelopment = development;
    if (development.ratingGain > 0) {
      // Loan Manager XP: Staff Rework diffs this counter around the advance
      // to grant the loan manager XP for each successful development roll.
      data.loanDevelopmentSuccesses = (Number(data.loanDevelopmentSuccesses) || 0) + 1;
    }
    loan.lastOutcome = outcome;
    loan.fixturesRemaining = Math.max(0, Number(loan.fixturesRemaining) - 1);
    const recorded = recordFixtureStats(
      state, loan, outcome, options.aggregateSwiss === true, development
    );
    if (loan.fixturesRemaining !== 0 || !recorded) continue;
    const returned = returnLoan(engine, state, data, loan, "completed");
    if (!returned.ok) {
      loan.returnPending = true;
      loan.returnReason = "completed";
      if (typeof hub.log === "function") {
        hub.log("Staff Rework loan return failed: " + returned.error);
      }
    } else {
      flushPreviousReports(state, loan, recorded.month);
      appendMonthlyReport(state, loan, recorded.month, recorded.stats, "completed");
      loan.finalReportSent = true;
      const archivedLoan = data.nonYouthLoanHistory.find((item) =>
        item && Number(item.id) === Number(loan.id));
      if (archivedLoan) archivedLoan.finalReportSent = true;
    }
  }
}

function processNewFixtures(hub, engine, state, previouslyPlayed, extraFixture) {
  const fixtures = (Array.isArray(state && state.fixtures) ? state.fixtures : []).slice();
  if (extraFixture && !fixtures.includes(extraFixture)) fixtures.push(extraFixture);
  const seen = new Set();
  for (let index = 0; index < fixtures.length; index++) {
    const fixture = fixtures[index];
    if (!fixture || !fixture.played) continue;
    const identity = fixtureIdentity(state, fixture, index);
    if (seen.has(identity)) continue;
    seen.add(identity);
    if (!previouslyPlayed.has(identity)) processLoanFixture(hub, engine, state, fixture, index);
  }
}

function processNewSwissResults(hub, engine, state, previousRecords) {
  const data = dataFor(hub, state);
  if (!data.nonYouthLoans.length) return;
  const currentRecords = snapshotSwissRecords(state);
  for (const loan of data.nonYouthLoans.slice()) {
    if (!loan || Number(loan.fixturesRemaining) <= 0) continue;
    if (!loan.swissProgress || typeof loan.swissProgress !== "object") {
      loan.swissProgress = snapshotSwissRecordsForTeam(state, loan.hostTeamId);
    }
    const progress = loan.swissProgress;
    for (const [groupId, teams] of Object.entries(currentRecords)) {
      const current = teams && teams[String(loan.hostTeamId)];
      if (!current) continue;
      const previous = progress[groupId] ||
        (previousRecords[groupId] && previousRecords[groupId][String(loan.hostTeamId)]) ||
        { wins: 0, losses: 0 };
      const wins = Math.max(0, current.wins - previous.wins);
      const losses = Math.max(0, current.losses - previous.losses);
      const total = Math.min(wins + losses, Number(loan.fixturesRemaining));
      const outcomes = [];
      for (let index = 0; index < wins; index++) outcomes.push("win");
      for (let index = 0; index < losses; index++) outcomes.push("loss");
      const selected = outcomes.length > total
        ? outcomes.map((outcome, index) => ({
          outcome,
          key: stableRandom(data.nonYouthLoanSeed + ":" + loan.id + ":" + groupId +
            ":" + current.wins + ":" + current.losses + ":" + index)
        })).sort((left, right) => left.key - right.key).slice(0, total)
          .map((item) => item.outcome)
        : outcomes;
      for (let index = 0; index < selected.length; index++) {
        const outcome = selected[index];
        const fixture = {
          id: "staff-swiss:" + groupId + ":" + String(loan.hostTeamId) +
            ":" + current.wins + ":" + current.losses + ":" + outcome + ":" + index,
          homeId: loan.hostTeamId,
          awayId: "__aggregate_swiss__",
          homeWins: outcome === "win" ? 1 : 0,
          awayWins: outcome === "loss" ? 1 : 0,
          played: true
        };
        processLoanFixture(hub, engine, state, fixture, index, {
          aggregateSwiss: true,
          loanId: loan.id
        });
      }
      progress[groupId] = { wins: current.wins, losses: current.losses };
    }
    loan.swissProgress = Object.assign(progress, snapshotSwissRecordsForTeam(state, loan.hostTeamId));
  }
}

function returnPendingLoans(hub, engine, state) {
  const data = dataFor(hub, state);
  for (const loan of data.nonYouthLoans.slice()) {
    if (!loan || !loan.returnPending) continue;
    const result = returnLoan(engine, state, data, loan, loan.returnReason || "completed");
    if (!result.ok && typeof hub.log === "function") {
      hub.log("Staff Rework loan return failed: " + result.error);
    }
    if (result.ok && loan.returnReason === "completed" && !loan.finalReportSent) {
      const month = monthOf(loan.returnedDate) || monthOf(state.currentDate);
      if (month) {
        flushPreviousReports(state, loan, month);
        appendMonthlyReport(state, loan, month, reportStats(loan, month), "completed");
        loan.finalReportSent = true;
        const archivedLoan = data.nonYouthLoanHistory.find((item) =>
          item && Number(item.id) === Number(loan.id));
        if (archivedLoan) archivedLoan.finalReportSent = true;
      }
    }
  }
}

function recallSeasonEndingLoans(hub, engine, state) {
  const data = dataFor(hub, state);
  if (!data.nonYouthLoans.length) return;
  const dates = schedule.seasonDates(state);
  if (!dates) return;
  if (String(state.currentDate || "").slice(0, 10) >= dates.recallDate) {
    for (const loan of data.nonYouthLoans.slice()) {
      const result = returnLoan(engine, state, data, loan, "season-ending");
      if (!result.ok) {
        loan.returnPending = true;
        loan.returnReason = "season-ending";
        if (typeof hub.log === "function") {
          hub.log("Staff Rework season-end loan return failed: " + result.error);
        }
      }
    }
  }
}

function tickMonthlyReports(hub, state) {
  const currentMonth = monthOf(state.currentDate);
  if (!currentMonth) return;
  const data = dataFor(hub, state);
  for (const loan of data.nonYouthLoans.concat(data.nonYouthLoanHistory)) {
    if (!loan || loan.finalReportSent) continue;
    if (!loan.reportMonth) {
      loan.reportMonth = loan.status === "returned"
        ? monthOf(loan.returnedDate) || currentMonth
        : currentMonth;
    }
    const returnedMonth = loan.status === "returned"
      ? monthOf(loan.returnedDate) || loan.reportMonth
      : null;
    let reportMonth = loan.reportMonth;
    let monthsSent = 0;
    while (reportMonth < currentMonth &&
        (!returnedMonth || reportMonth <= returnedMonth) && monthsSent < 36) {
      const stats = reportStats(loan, reportMonth);
      appendMonthlyReport(state, loan, reportMonth, stats, null);
      delete loan.monthlyReportData[reportMonth];
      reportMonth = nextMonth(reportMonth);
      monthsSent++;
    }
    loan.reportMonth = reportMonth;
  }
}

function view(hub, engine, state) {
  const data = dataFor(hub, state);
  const team = currentTeam(engine, state);
  const capacity = loanManagerCapacity(state);
  const active = sharedActiveLoanCount(state);
  const loans = activeLoansForParent(data, state.userTeamId).map((loan) => {
    const host = findTeam(engine, state, loan.hostTeamId);
    const player = findPlayer(engine, state, loan.playerId);
    return Object.assign({}, loan, {
      hostClubName: host && (host.name || host.tag) || loan.hostClubName,
      playerWage: weeklyWage(player),
      parentWeeklyWage: parentWeeklyWage(loan, player)
    });
  });
  const players = (Array.isArray(team && team.playerIds) ? team.playerIds : [])
    .map((id) => findPlayer(engine, state, id))
    .filter((player) => player && !player.retired && player.youthAcademy !== true)
    .map((player) => {
      const loan = activeLoanForPlayer(data, player.id);
      return {
        id: player.id,
        name: player.name,
        rating: player.rating,
        contractSeasons: player.contractSeasons,
        isUserPlayer: isUserPlayer(state, player),
        loanListed: player.nonYouthLoanListed === true && !isUserPlayer(state, player),
        loan: loan ? {
          id: loan.id,
          hostClubName: loan.hostClubName,
          fixturesRemaining: loan.fixturesRemaining,
          wageSplit: loanWageSplit(loan),
          returnPending: loan.returnPending === true
        } : null,
        eligible: !isUserPlayer(state, player) && Number(player.contractSeasons) > 1
      };
    });
  const playerIds = new Set(players.map((player) => String(player.id)));
  for (const loan of activeLoansForParent(data, state.userTeamId)) {
    const player = findPlayer(engine, state, loan.playerId);
    if (!player || player.retired || player.youthAcademy === true ||
        playerIds.has(String(player.id))) continue;
    const host = findTeam(engine, state, loan.hostTeamId);
    playerIds.add(String(player.id));
    players.push({
      id: player.id,
      name: player.name,
      rating: player.rating,
      contractSeasons: player.contractSeasons,
      loanListed: false,
      loan: {
        id: loan.id,
        hostClubName: host && (host.name || host.tag) || loan.hostClubName,
        fixturesRemaining: loan.fixturesRemaining,
        wageSplit: loanWageSplit(loan),
        returnPending: loan.returnPending === true
      },
      eligible: false
    });
  }
  return {
    available: transferGuardsInstalled,
    manager: { hired: capacity > 0, capacity, activeCount: active },
    players,
    offers: data.nonYouthLoanOffers.filter((offer) =>
      offer && !isUserPlayer(state, findPlayer(engine, state, offer.playerId)) &&
        loans.every((loan) => String(loan.playerId) !== String(offer.playerId)))
      .map((offer) => Object.assign({}, offer)),
    loans,
    history: data.nonYouthLoanHistory.filter((loan) =>
      loan && String(loan.parentTeamId) === String(state.userTeamId))
      .slice(0, HISTORY_LIMIT).map((loan) => Object.assign({}, loan))
  };
}

function handle(hub, engine, state, command) {
  command = command || {};
  if (["loan-list", "loan-accept"]
    .includes(command.op) && !transferGuardsInstalled) {
    return { ok: false, error: "Non-youth loans are unavailable because roster transfer protection could not be installed." };
  }
  if (command.op === "loan-list") return listPlayer(hub, engine, state, command);
  if (command.op === "loan-unlist") return unlistPlayer(hub, engine, state, command);
  if (command.op === "loan-accept") return acceptOffer(hub, engine, state, command);
  if (command.op === "loan-decline") return declineOffer(hub, engine, state, command);
  if (command.op === "loan-recall") return recallLoan(hub, engine, state, command);
  return null;
}

function installTransferGuards(hub, engine) {
  if (typeof hub.get !== "function" || typeof hub.replace !== "function" ||
      typeof hub.get("league", "completeTransfer") !== "function") {
    if (typeof hub.log === "function") {
      hub.log("Staff Rework non-youth loans are unavailable because the completeTransfer hook is missing.");
    }
    return false;
  }
  const result = hub.replace("league", "completeTransfer", (original) => {
    if (typeof original !== "function") {
      throw new Error("Staff Rework could not wrap the completeTransfer hook for non-youth loans.");
    }
    return function () {
      const state = arguments[0];
      const player = arguments[1];
      const toTeam = arguments[3];
      if (!isManager(engine, state)) return original.apply(this, arguments);
      const data = dataFor(hub, state);
      const loan = player && activeLoanForPlayer(data, player.id);
      if (loan) {
        appendInboxMessage(state, "Loan transfer blocked",
          "A player on an active loan cannot be transferred until the loan ends or is recalled.",
          { rlcStaffLoanPlayer: player.id });
        return false;
      }
      const parent = toTeam && String(toTeam.id) === String(state.userTeamId) ? toTeam : null;
      if (parent && !hasId(parent.playerIds, player && player.id)) {
        const reservations = allLoansForParent(data, state, parent.id);
        const occupancy = parent.playerIds.length + reservations.length;
        const importOverflow = importCount(engine, state, parent) +
          reservedImports(engine, state, data, parent.id) +
          (isImportForTeam(player, parent) ? 1 : 0) > IMPORT_LIMIT;
        if (occupancy >= ROSTER_MAX || importOverflow) {
          appendInboxMessage(state, "Loan return place reserved",
            occupancy >= ROSTER_MAX
              ? "The transfer was blocked because a loan has reserved the club's roster place."
              : "The transfer was blocked because a loan has reserved the club's import place.",
            { rlcStaffLoanTransferBlocked: player && player.id });
          return false;
        }
      }
      return original.apply(this, arguments);
    };
  });
  if (result === false) throw new Error("Staff Rework failed to install non-youth loan transfer guards.");
  return true;
}

function install(hub, engine) {
  installWageSplitPayroll(hub, engine);
  transferGuardsInstalled = installTransferGuards(hub, engine);

  function wrap(name, callback) {
    const original = engine[name];
    if (typeof original !== "function") return;
    engine[name] = function () {
      return callback.call(this, original, arguments);
    };
  }

  wrap("advance", function (original, args) {
    const state = args[0];
    const previousFixtures = new Set((Array.isArray(state && state.fixtures) ? state.fixtures : [])
      .filter((fixture) => fixture && fixture.played)
      .map((fixture, index) => fixtureIdentity(state, fixture, index)));
    const previousSwiss = snapshotSwissRecords(state);
    const result = original.apply(this, args);
    if (isManager(engine, state)) {
      processNewFixtures(hub, engine, state, previousFixtures);
      processNewSwissResults(hub, engine, state, previousSwiss);
      returnPendingLoans(hub, engine, state);
      recallSeasonEndingLoans(hub, engine, state);
      refreshOffers(hub, engine, state);
      tickMonthlyReports(hub, state);
    }
    return result;
  });

  for (const hookName of ["applyUserResult", "simulateFixture", "simulateNextGame"]) {
    wrap(hookName, function (original, args) {
      const state = args[0];
      const fixture = args[1];
      const previousFixtures = new Set((Array.isArray(state && state.fixtures) ? state.fixtures : [])
        .filter((item) => item && item.played)
        .map((item, index) => fixtureIdentity(state, item, index)));
      if (fixture && fixture.played) previousFixtures.add(fixtureIdentity(state, fixture, -1));
      const previousSwiss = snapshotSwissRecords(state);
      const result = original.apply(this, args);
      if (isManager(engine, state)) {
        processNewFixtures(hub, engine, state, previousFixtures, fixture);
        processNewSwissResults(hub, engine, state, previousSwiss);
        returnPendingLoans(hub, engine, state);
        recallSeasonEndingLoans(hub, engine, state);
      }
      return result;
    });
  }

  for (const hookName of ["nextUserSeries", "progressEvents"]) {
    wrap(hookName, function (original, args) {
      const state = args[0];
      const previousSwiss = snapshotSwissRecords(state);
      const result = original.apply(this, args);
      if (isManager(engine, state)) {
        processNewSwissResults(hub, engine, state, previousSwiss);
        returnPendingLoans(hub, engine, state);
        recallSeasonEndingLoans(hub, engine, state);
      }
      return result;
    });
  }

  wrap("startNextSeason", function (original, args) {
    const state = args[0];
    const previousSeason = state && state.season;
    const result = original.apply(this, args);
    if (isManager(engine, state) && state.season !== previousSeason &&
        !(result && result.ok === false)) {
      const data = dataFor(hub, state);
      for (const loan of data.nonYouthLoans.slice()) {
        const returned = returnLoan(engine, state, data, loan, "season-ending");
        if (!returned.ok) {
          loan.returnPending = true;
          loan.returnReason = "season-ending";
          if (typeof hub.log === "function") {
            hub.log("Staff Rework season rollover loan return failed: " + returned.error);
          }
        }
      }
    }
    return result;
  });

  return {
    canGuardTransfers: transferGuardsInstalled,
    view: (state) => view(hub, engine, state),
    handle: (state, command) => handle(hub, engine, state, command)
  };
}

module.exports = {
  LOAN_CAPACITY,
  dataFor,
  ensureOfferWageSplit,
  handle,
  install,
  loanManagerCapacity,
  loanManagerTier,
  loanWageSplit,
  parentLoanImportReservations,
  parentLoanReservations,
  parentWeeklyWage,
  sharedActiveLoanCount,
  wageSplitForSeed,
  weeklyWage,
  view
};
