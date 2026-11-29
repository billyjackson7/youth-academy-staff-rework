"use strict";

function paymentPeriods(state, record, matchesIn, dateAdd, dateDistance) {
  if (!record || !record.since ||
      (record.teamId != null && record.teamId !== state.userTeamId)) return [];

  const periods = [];
  let from = record.paidTo || record.since;
  while (periods.length < 60) {
    const to = dateAdd(from, 7);
    if (dateDistance(to, state.currentDate) < 0) break;
    periods.push({ from, to, matches: matchesIn(state, from, to) });
    from = to;
  }
  return periods;
}

function matchesIn(state, from, to, dateAdd) {
  let count = 0;
  for (const fixture of state.fixtures || []) {
    if (!fixture || !fixture.played || fixture.rlcTemp) continue;
    if (fixture.homeId !== state.userTeamId && fixture.awayId !== state.userTeamId) continue;
    if (String(fixture.date) > String(from) && String(fixture.date) <= String(to)) count++;
  }

  const modes = state.rlcModes;
  for (const event of modes && modes.events || []) {
    for (const key of Object.keys(event.regions || {})) {
      const region = event.regions[key];
      const field = Array.isArray(region.field) ? region.field : [];
      const teamIndex = field.findIndex((entry) => entry.teamId === state.userTeamId);
      if (teamIndex < 0) continue;
      for (const round of region.rounds || []) {
        for (const match of round || []) {
          if (!match.played || match.bye || (match.a !== teamIndex && match.b !== teamIndex)) continue;
          const date = dateAdd(event.startDate, match.day || 0);
          if (String(date) > String(from) && String(date) <= String(to)) count++;
        }
      }
    }
  }
  return count;
}

function install(hub, engine, effects) {
  const business = engine.rlcBusiness;
  if (!business) {
    if (typeof hub.log === "function") hub.log("Staff Rework: Club Business is not active; business staff bonuses are unavailable.");
    return false;
  }
  if (!business.BUILDINGS || typeof business.tick !== "function" ||
      typeof business.buy !== "function" || typeof business.view !== "function" ||
      typeof business.weekly !== "function" || typeof business.bootcampPrice !== "function") {
    if (typeof hub.log === "function") hub.log("Staff Rework: Club Business does not expose the expected compatibility hooks.");
    return false;
  }

  const buildings = business.BUILDINGS;
  const baseTick = business.tick;
  const baseBuy = business.buy;
  const baseView = business.view;
  const baseWeekly = business.weekly;
  const baseBootcampPrice = business.bootcampPrice;
  const baseAdvance = engine.advance;

  function engineerDiscount(state) {
    return effects.isManager(state) ? Math.max(0, Number(effects.engineerDiscount(state)) || 0) : 0;
  }

  function mediaMultiplier(state) {
    const bonus = effects.isManager(state) ? Math.max(0, Number(effects.mediaBonus(state)) || 0) : 0;
    return 1 + bonus;
  }

  function withBuildingPriceMultiplier(multiplier, callback) {
    const saved = [];
    for (const key of Object.keys(buildings)) {
      const building = buildings[key];
      if (!building || !Number.isFinite(Number(building.price))) continue;
      saved.push({ building, price: building.price });
      building.price *= multiplier;
    }
    try {
      return callback();
    } finally {
      for (const item of saved) item.building.price = item.price;
    }
  }

  function studioMatches(state, from, to) {
    return matchesIn(state, from, to, effects.dateAdd);
  }

  business.buy = function (state, key) {
    const building = buildings[key];
    const discount = engineerDiscount(state);
    if (!building || !discount) return baseBuy.apply(this, arguments);
    return withBuildingPriceMultiplier(1 - discount, () => baseBuy.apply(this, arguments));
  };

  business.weekly = function (state, key, matches) {
    const multiplier = mediaMultiplier(state);
    const result = withBuildingPriceMultiplier(multiplier, () => baseWeekly.apply(this, arguments));
    if (!result || typeof result !== "object" || key === "store") return result;

    const team = effects.teamFor(state);
    const followers = Math.max(0, Number(team && team.followers) || 0);
    const boost = 1 + 0.1 * Math.min(6, Number(matches) || 0);
    result.club = Math.round(Math.max(150, followers * 0.0025) * boost * multiplier);
    result.player = 0.004 * boost * multiplier;
    return result;
  };

  business.bootcampPrice = function (state, teamId) {
    return Math.round(baseBootcampPrice.apply(this, arguments) * mediaMultiplier(state));
  };

  business.view = function (state) {
    const result = baseView.apply(this, arguments);
    if (!result || !Array.isArray(result.list) || !effects.isManager(state)) return result;

    const team = effects.teamFor(state);
    const budget = Number(team && team.budget) || 0;
    const discount = engineerDiscount(state);
    const multiplier = mediaMultiplier(state);
    for (const item of result.list) {
      if (Number.isFinite(Number(item.price))) {
        item.price = Math.round(Number(item.price) * (1 - discount));
      }
      item.affordable = !item.owned && budget >= item.price;

      if (item.key === "bootcamp") {
        if (item.best && Number.isFinite(Number(item.best.price))) {
          item.best.price = Math.round(Number(item.best.price) * multiplier);
        }
        if (item.low && Number.isFinite(Number(item.low.price))) {
          item.low.price = Math.round(Number(item.low.price) * multiplier);
        }
        continue;
      }

      const ordinary = business.weekly(state, item.key, 0);
      const matchWeek = business.weekly(state, item.key, 2);
      item.est = Object.assign({}, item.est, {
        money: ordinary.money,
        moneyMatch: matchWeek.money
      });
      if (item.key !== "store") {
        item.est.club = ordinary.club;
        item.est.clubMatch = matchWeek.club;
        item.est.player = ordinary.player;
      }
    }
    return result;
  };

  business.tick = function (state) {
    const multiplier = mediaMultiplier(state);
    const beforeBusiness = state && state.rlcBiz;
    const beforeStudio = beforeBusiness && beforeBusiness.studio
      ? Object.assign({}, beforeBusiness.studio)
      : null;
    const beforeBootcampOffers = new Set(
      beforeBusiness && beforeBusiness.bootcamp && beforeBusiness.bootcamp.offers
        ? beforeBusiness.bootcamp.offers.map((offer) => String(offer.id))
        : []
    );
    const team = effects.teamFor(state);
    const initialTeamFollowers = Math.max(0, Number(team && team.followers) || 0);
    const initialPlayers = new Map();
    for (const id of team && team.playerIds || []) {
      const player = engine.playerById(state, id);
      if (player) {
        initialPlayers.set(id, {
          player,
          followers: Math.max(0, Number(player.followers) || 0),
          retired: !!player.retired
        });
      }
    }
      const periods = beforeStudio && multiplier > 1
        ? paymentPeriods(state, beforeStudio, studioMatches, effects.dateAdd, effects.dateDistance)
      : [];

    const result = withBuildingPriceMultiplier(multiplier, () => baseTick.apply(this, arguments));

    if (periods.length && team) {
      const studio = state.rlcBiz && state.rlcBiz.studio;
      if (studio) {
        let baseTeamFollowers = initialTeamFollowers;
        let boostedTeamFollowers = initialTeamFollowers;
        let boostedClubTotal = 0;
        let lastBoostedClub = 0;
        const playerTotals = new Map();
        for (const [id, playerState] of initialPlayers) {
          playerTotals.set(id, {
            state: playerState,
            base: playerState.followers,
            boosted: playerState.followers
          });
        }

        for (const period of periods) {
          const boost = 1 + 0.1 * Math.min(6, period.matches);
          const baseClub = Math.round(Math.max(150, baseTeamFollowers * 0.0025) * boost);
          const boostedClub = Math.round(Math.max(150, boostedTeamFollowers * 0.0025) * boost * multiplier);
          baseTeamFollowers += baseClub;
          boostedTeamFollowers += boostedClub;
          boostedClubTotal += boostedClub;
          lastBoostedClub = boostedClub;

          for (const totals of playerTotals.values()) {
            if (totals.state.retired) continue;
            const baseGain = Math.max(10, Math.round(totals.base * 0.004 * boost));
            const boostedGain = Math.max(10, Math.round(totals.boosted * 0.004 * boost * multiplier));
            totals.base += baseGain;
            totals.boosted += boostedGain;
          }
        }

        team.followers = boostedTeamFollowers;
        studio.followers = (Number(beforeStudio.followers) || 0) + boostedClubTotal;
        studio.playerFollowers = (Number(beforeStudio.playerFollowers) || 0) +
          Array.from(playerTotals.values()).reduce((sum, totals) => {
            return sum + totals.boosted - totals.state.followers;
          }, 0);
        if (studio.last) studio.last.club = lastBoostedClub;
        for (const totals of playerTotals.values()) {
          if (!totals.state.retired) totals.state.player.followers = totals.boosted;
        }
      }
    }

    if (multiplier > 1) {
      const offers = state && state.rlcBiz && state.rlcBiz.bootcamp && state.rlcBiz.bootcamp.offers || [];
      let formatMoney;
      try {
        const league = hub.scope("league");
        if (league && typeof league.fmtMoney === "function") formatMoney = league.fmtMoney;
      } catch (error) {
        if (typeof hub.log === "function") hub.log("Staff Rework could not format a Club Business offer: " + error.message);
        else throw error;
      }
      for (const offer of offers) {
        if (!offer || beforeBootcampOffers.has(String(offer.id))) continue;
        const oldPrice = Number(offer.price);
        if (!Number.isFinite(oldPrice)) continue;
        const newPrice = Math.round(oldPrice * multiplier);
        offer.price = newPrice;
        if (typeof formatMoney !== "function" || oldPrice === newPrice) continue;
        const message = (state.inbox || []).find((item) =>
          item && item.data && String(item.data.rlcBootcamp) === String(offer.id));
        if (message && typeof message.body === "string") {
          message.body = message.body.replace(formatMoney(oldPrice), formatMoney(newPrice));
        }
      }
    }
    return result;
  };

  if (typeof baseAdvance === "function") {
    engine.advance = function () {
      const state = arguments[0];
      if (!effects.isManager(state)) return baseAdvance.apply(this, arguments);

      const savedBuildings = Object.keys(buildings).map((key) => ({ key, value: buildings[key] }));
      const bootcamp = state.rlcBiz && state.rlcBiz.bootcamp;
      const originalTeamId = bootcamp && bootcamp.teamId;
      for (const item of savedBuildings) delete buildings[item.key];
      if (bootcamp) bootcamp.teamId = {};

      let result;
      try {
        result = baseAdvance.apply(this, arguments);
      } finally {
        for (const item of savedBuildings) buildings[item.key] = item.value;
        if (bootcamp) bootcamp.teamId = originalTeamId;
      }

      try {
        business.tick(state);
      } catch (error) {
        if (typeof hub.log === "function") hub.log("Staff Rework Club Business tick failed: " + error.stack);
        else throw error;
      }
      return result;
    };
  }

  return true;
}

module.exports = { install };
