"use strict";

const LOAN_FIXTURE_OPTIONS = [10, 15, 20, 25, 30, 35, 40, 45, 50];

function regionKey(region) {
  return String(region || "").toLowerCase().replace(/_b$/, "");
}

function fixtureIdentity(fixture) {
  if (fixture && fixture.id != null) return "id:" + String(fixture.id);
  return [
    fixture && fixture.date || "",
    fixture && fixture.homeId,
    fixture && fixture.awayId,
    fixture && fixture.homeWins,
    fixture && fixture.awayWins
  ].join(":");
}

function transferWindowFor(hub, engine, state) {
  let getWindow = typeof engine.transferWindow === "function" ? engine.transferWindow : null;
  if (!getWindow && typeof hub.get === "function") getWindow = hub.get("league", "transferWindow");
  return typeof getWindow === "function" ? getWindow.call(engine, state) : null;
}

function seasonDates(state) {
  const startDate = String(state && state.startDate || "").slice(0, 10);
  const season = Number(state && state.season);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
      !Number.isInteger(season) || season < 1) return null;
  const parsed = new Date(startDate + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== startDate) return null;
  const anniversary = (yearOffset) => {
    const year = parsed.getUTCFullYear() + yearOffset;
    const month = parsed.getUTCMonth();
    const day = Math.min(parsed.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  };
  const currentStart = anniversary(season - 1);
  const nextStart = anniversary(season);
  const recallDate = new Date(nextStart + "T00:00:00Z");
  recallDate.setUTCDate(recallDate.getUTCDate() - 7);
  return {
    currentStart,
    nextStart,
    recallDate: recallDate.toISOString().slice(0, 10)
  };
}

function isInCurrentSeason(item, state, dates) {
  if (item && item.season != null) return String(item.season) === String(state.season);
  const date = String(item && (item.date || item.startDate) || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return false;
  return date >= dates.currentStart && date < dates.nextStart;
}

function bestCaseSeasonFixtureLimit(hub, state, host) {
  let limit = 63;
  const region = regionKey(host && host.region);
  const regionalTeams = (state.teams || []).filter((team) =>
    team && !team.national && !team.nation && team.tier !== "B" &&
    regionKey(team.region) === region).length;
  if (typeof hub.has === "function" && hub.has(state, "modifier")) {
    limit += 12;
    if (regionalTeams >= 32) limit += 6 * 5;
    if (regionalTeams >= 64) limit += 6 * 3 + 7;
  }
  if (host && host.region && typeof hub.has === "function" && hub.has(state, "ewc")) {
    limit += 6;
  }
  return limit;
}

function playedFixturesForTeam(state, teamId, dates) {
  const fixtures = Array.isArray(state.fixtures) ? state.fixtures : [];
  const identities = new Set();
  const swissFixtureCounts = new Map();
  const teamKey = String(teamId);
  for (const fixture of fixtures) {
    if (!fixture || !fixture.played || !isInCurrentSeason(fixture, state, dates) ||
        (String(fixture.homeId) !== teamKey && String(fixture.awayId) !== teamKey)) continue;
    const identity = fixtureIdentity(fixture);
    if (identities.has(identity)) continue;
    identities.add(identity);
    if (fixture.xevId != null) {
      const eventKey = String(fixture.xevId);
      if (!swissFixtureCounts.has(eventKey)) swissFixtureCounts.set(eventKey, new Set());
      swissFixtureCounts.get(eventKey).add(identity);
    }
  }

  const events = state.uxMajors && Array.isArray(state.uxMajors.events)
    ? state.uxMajors.events : [];
  let aggregateSwissFixtures = 0;
  for (const event of events) {
    if (!event || !event.swiss || !isInCurrentSeason(event, state, dates)) continue;
    let recorded = 0;
    for (const group of Array.isArray(event.sw) ? event.sw : []) {
      const record = group && group.sw && group.sw.rec && group.sw.rec[teamKey];
      if (record) recorded += Math.max(0, Number(record.w) || 0) +
        Math.max(0, Number(record.l) || 0);
    }
    const actual = swissFixtureCounts.get(String(event.id));
    aggregateSwissFixtures += Math.max(0, recorded - (actual ? actual.size : 0));
  }
  return identities.size + aggregateSwissFixtures;
}

function scheduledBestCaseRemainingFixtures(hub, state, host, dates) {
  const coreEvents = Array.isArray(state.events) ? state.events : [];
  if (!coreEvents.length) return null;
  const modifierEnabled = typeof hub.has === "function" && hub.has(state, "modifier");
  const ewcEnabled = typeof hub.has === "function" && hub.has(state, "ewc");
  const modifierEvents = state.uxMajors && Array.isArray(state.uxMajors.events)
    ? state.uxMajors.events : [];
  const rlcEvents = state.rlcModes && Array.isArray(state.rlcModes.events)
    ? state.rlcModes.events : [];
  if ((modifierEnabled && !state.uxMajors) || (ewcEnabled && !state.rlcModes)) return null;

  const currentDate = String(state.currentDate || "").slice(0, 10);
  const fixtures = Array.isArray(state.fixtures) ? state.fixtures : [];
  const teamKey = String(host.id);
  let remaining = 0;
  const addEvent = (event, capacity, source) => {
    if (!event || !isInCurrentSeason(event, state, dates) ||
        event.stage === "done" || event.stage === "skipped") return;
    const endDate = String(event.endDate || event.startDate || "").slice(0, 10);
    if (endDate && endDate < currentDate) return;
    if (source === "modifier" && event.region &&
        regionKey(event.region) !== regionKey(host.region)) return;

    const eventId = String(event.id);
    const played = new Set();
    for (const fixture of fixtures) {
      if (!fixture || !fixture.played || !isInCurrentSeason(fixture, state, dates) ||
          (String(fixture.homeId) !== teamKey && String(fixture.awayId) !== teamKey)) continue;
      if (String(fixture.eventId) !== eventId && String(fixture.xevId) !== eventId) continue;
      played.add(fixtureIdentity(fixture));
    }

    let completed = played.size;
    if (event.swiss) {
      let recorded = 0;
      for (const group of Array.isArray(event.sw) ? event.sw : []) {
        const record = group && group.sw && group.sw.rec && group.sw.rec[teamKey];
        if (record) recorded += Math.max(0, Number(record.w) || 0) +
          Math.max(0, Number(record.l) || 0);
      }
      completed = Math.max(completed, recorded);
    }
    remaining += Math.max(0, capacity - completed);
  };

  for (const event of coreEvents) {
    if (event && ["open", "major", "worlds"].includes(event.kind)) addEvent(event, 7, "core");
  }
  if (modifierEnabled) {
    for (const event of modifierEvents) {
      if (!event) continue;
      if (event.swiss) addEvent(event, event.playin ? 3 : 5, "modifier");
      else if (event.kind === "kickoff") addEvent(event, 5, "modifier");
      else if (event.kind === "ewc") addEvent(event, 7, "modifier");
      else if (event.kind === "challenger" && event.winter) addEvent(event, 7, "modifier");
    }
  }
  if (ewcEnabled) {
    for (const event of rlcEvents) {
      if (event && event.mode === "3v3" && event.kind === "ewc") addEvent(event, 6, "rlc");
    }
  }
  return remaining;
}

function bestCaseRemainingFixtures(hub, state, host, dates) {
  const totalRemaining = Math.max(0, bestCaseSeasonFixtureLimit(hub, state, host) -
    playedFixturesForTeam(state, host.id, dates));
  const scheduledRemaining = scheduledBestCaseRemainingFixtures(hub, state, host, dates);
  return scheduledRemaining == null
    ? totalRemaining
    : Math.min(totalRemaining, scheduledRemaining);
}

function seasonOfferOptions(remainingFixtures) {
  return LOAN_FIXTURE_OPTIONS.filter((fixtures) => fixtures <= remainingFixtures);
}

module.exports = {
  bestCaseRemainingFixtures,
  seasonDates,
  seasonOfferOptions,
  transferWindowFor
};
