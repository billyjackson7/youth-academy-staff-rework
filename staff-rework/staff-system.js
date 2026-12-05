"use strict";

const clubBusinessCompat = require("./club-business-compat");
const loanSystem = require("./loan-system");

const TIER_ORDER = ["bad", "mid", "best"];
const TIER_LABELS = { bad: "Tier I", mid: "Tier II", best: "Tier III" };
const FINANCIAL_DIRECTOR_ROLE = "financial_director";
const FINANCIAL_POLICY_KEYS = ["shortfall", "transfer-surplus"];
const FINANCIAL_LEDGER_LIMIT = 1000;
const HQ_FACILITY_NAMES = {
  1: "Gaming house",
  2: "Bootcamp house",
  3: "Training centre",
  4: "Performance centre",
  5: "Esports campus",
  6: "Flagship headquarters"
};
const TIER_FACILITY_REQUIREMENTS = {
  scout: { bad: 0, mid: 3, best: 5 },
  mental_coach: { bad: 0, mid: 4, best: 6 },
  media_trainer: { bad: 0, mid: 1, best: 4 },
  assistant_coach: { bad: 0, mid: 2, best: 4 },
  engineer: { bad: 0, mid: 0, best: 0 },
  physio: { bad: 0, mid: 4, best: 5 },
  youth_coach: { bad: 0, mid: 3, best: 5 },
  playstyle_coach: { bad: 0, mid: 4, best: 6 },
  loan_manager: { bad: 0, mid: 3, best: 5 }
};
const RENT_RATE = 0.015;
const MAX_WAGE_WEEKS = 60;
const MAX_RENT_MONTHS = 60;
const TRAINING_STRATEGIES = ["random", "focus-repeat", "focus-varied"];
const MEDIA_OFFER_SETTING_KEYS = [
  "mediaAutoAcceptSafeOffers",
  "mediaRecommendSafeOffers",
  "mediaScheduleBlockedReports",
  "mediaAutoAcceptReports"
];
const PLAYSTYLE_OPTIONS = [
  { id: "bruiser", name: "Bruiser" },
  { id: "relentless", name: "Relentless" },
  { id: "tiki_taka", name: "Tiki Taka" },
  { id: "anticipate", name: "Anticipate" },
  { id: "technical", name: "Technical" },
  { id: "trickster", name: "Trickster" }
];
const PLAYSTYLE_IDS = PLAYSTYLE_OPTIONS.map((style) => style.id);
const PLAYSTYLE_CACHE = new WeakMap();
let autoApplyingFinancialBudget = false;

const ROLES = {
  scout: {
    name: "Scout",
    max: 3,
    summary: "Hire up to three Scouts. Higher tiers shorten player-scouting jobs and narrow potential estimates; Scouts assigned to Youth Academy improve prospect estimates but cannot take regular scouting jobs.",
    names: ["Rin Sato", "Milo Vega", "Asha Mwangi", "Luca Petrov", "Noor Haddad", "Tariq Vale", "Sora Kim", "Dara Mensah", "Inez Costa", "Arjun Bose", "Theo Novak", "Mika Tan"],
    tiers: {
      bad: { wage: 4500, realWage: 150, fee: 0, realFee: 0, speed: 1, spread: 3, desc: "Standard player-scouting job duration and potential estimates (±3 points). A paid Youth Academy search sends one report the following month; cost is 20,000/40,000 legacy for same/different region." },
      mid: { wage: 9500, realWage: 300, fee: 0, realFee: 0, speed: 1.3, spread: 2, desc: "Player-scouting jobs run at 1.3x speed (about 23% shorter); regular reports narrow potential estimates to ±2 points. A paid Youth Academy search sends one report the following month and costs 40,000/80,000 legacy for same/different region." },
      best: { wage: 16500, realWage: 550, fee: 3200000, realFee: 144000, speed: 1.8, spread: 1, desc: "Player-scouting jobs run at 1.8x speed (about 44% shorter); regular reports narrow potential estimates to ±1 point. A paid Youth Academy search sends one report the following month and costs 80,000/100,000 legacy for same/different region." }
    }
  },
  mental_coach: {
    name: "Mental Coach",
    max: 1,
    summary: "Softens morale losses, strengthens morale gains, cushions negative morale changes from player-chat replies and refusals, and reduces form loss after defeats.",
    names: ["Selene Ward", "Amir Nasser", "Liora Voss", "Jun Park", "Mara Quinn", "Idris Cole", "Yara Solis", "Evan Mori", "Nadia Fox", "Owen Reed"],
    tiers: {
      bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0, ego: 0.05, morale: 0.03, chat: 0.05, formLoss: 0.10, desc: "On each game advance, restores 5% of squad morale lost and adds 3% to morale gained; restores 5% of morale drops from player-chat replies, refusals, and accepted media offers; reduces form loss after defeats by 10%." },
      mid: { wage: 11500, realWage: 360, fee: 0, realFee: 0, ego: 0.10, morale: 0.06, chat: 0.10, formLoss: 0.20, desc: "On each game advance, restores 10% of squad morale lost and adds 6% to morale gained; restores 10% of morale drops from player-chat replies, refusals, and accepted media offers; reduces form loss after defeats by 20%." },
      best: { wage: 20000, realWage: 650, fee: 3680000, realFee: 168000, ego: 0.15, morale: 0.10, chat: 0.20, formLoss: 0.30, desc: "On each game advance, restores 15% of squad morale lost and adds 10% to morale gained; restores 20% of morale drops from player-chat replies, refusals, and accepted media offers; reduces form loss after defeats by 30%." }
    }
  },
  media_trainer: {
    name: "Media Trainer",
    max: 1,
    summary: "Boosts club sponsorship and follower growth, reduces player media-offer cooldowns, improves supported Club Business income, and can recommend or automatically accept schedule-safe media offers.",
    names: ["Kiko Monroe", "Vera Miles", "Rafi Bennett", "Talia Cruz", "Jules Park", "Zane Rivera", "Niko Salem", "Cleo Santos", "Rhea Morgan", "Davi Chen"],
    tiers: {
      bad: { wage: 5000, realWage: 175, fee: 0, realFee: 0, sponsor: 0.10, followers: 0.10, cooldownDays: 3, desc: "10% more club sponsorship income and follower growth; reduces the cooldown after an accepted media offer by up to 3 days. With Club Business, supported income also receives a 10% boost. Optional preferences can recommend or auto-accept the highest-paying offer that passes schedule checks." },
      mid: { wage: 11000, realWage: 350, fee: 0, realFee: 0, sponsor: 0.20, followers: 0.20, cooldownDays: 4, desc: "20% more club sponsorship income and follower growth; reduces the cooldown after an accepted media offer by up to 4 days. With Club Business, supported income also receives a 20% boost. Optional preferences can recommend or auto-accept the highest-paying offer that passes schedule checks." },
      best: { wage: 21000, realWage: 680, fee: 4000000, realFee: 184000, sponsor: 0.30, followers: 0.30, cooldownDays: 5, desc: "30% more club sponsorship income and follower growth; reduces the cooldown after an accepted media offer by up to 5 days. With Club Business, supported income also receives a 30% boost. Optional preferences can recommend or auto-accept the highest-paying offer that passes schedule checks." }
    }
  },
  assistant_coach: {
    name: "Assistant Coach",
    max: 1,
    summary: "Improves training cadence and gains. Every tier unlocks Auto-Train; higher tiers unlock more training preferences.",
    names: ["Ari Novak", "Tessa Wren", "Ren Calder", "Kai Moreau", "Mina Brooks", "Ezra Kim", "Sami Ortega", "Ivy Chen", "Leo Finch", "Nora Vale"],
    tiers: {
      bad: { wage: 6000, realWage: 200, fee: 0, realFee: 0, cooldown: 1, gain: 0.05, auto: true, desc: "Shortens the training cooldown by 1 day and increases gains by 5%. Auto-Train runs only sessions you manually fill; it will not fill empty slots. Auto-Fill, skip-ceiling, and slot-strategy preferences stay locked." },
      mid: { wage: 12500, realWage: 400, fee: 0, realFee: 0, cooldown: 2, gain: 0.10, auto: true, desc: "Shortens the training cooldown by 2 days and increases gains by 10%. Unlocks Auto-Train, Auto-Fill, and skip-ceiling; slot-selection strategies stay locked." },
      best: { wage: 24000, realWage: 750, fee: 4800000, realFee: 224000, cooldown: 3, gain: 0.15, auto: true, desc: "Shortens the training cooldown by 3 days and increases gains by 15%. Unlocks Auto-Train, Auto-Fill, skip-ceiling, and all slot-selection strategies." }
    }
  },
  engineer: {
    name: "Engineer",
    max: 1,
    summary: "Discounts your club's facility purchase and upgrade costs, plus monthly facility rent/upkeep. Engineer tiers can be hired without an HQ unlock.",
    names: ["Pavel Rios", "Mira Stone", "Kenji Hale", "Amara Blake", "Dimitri Lane", "Nori Patel", "Sasha Quinn", "Felix Tan", "Ravi Mercer", "Yuna Park"],
    tiers: {
      bad: { wage: 4500, realWage: 160, fee: 0, realFee: 0, discount: 0.15, desc: "15% off facility purchase and upgrade costs, monthly facility rent/upkeep, and Youth Academy scout-search costs." },
      mid: { wage: 10000, realWage: 320, fee: 0, realFee: 0, discount: 0.25, desc: "25% off facility purchase and upgrade costs, monthly facility rent/upkeep, and Youth Academy scout-search costs." },
      best: { wage: 18500, realWage: 600, fee: 0, realFee: 0, discount: 0.40, desc: "40% off facility purchase and upgrade costs, monthly facility rent/upkeep, and Youth Academy scout-search costs." }
    }
  },
  physio: {
    name: "Physiotherapist",
    max: 1,
    summary: "Shortens newly applied player absences after game advances; existing absences are not shortened retroactively.",
    names: ["Aya Laurent", "Malik Reed", "Cora Ito", "Elias Finch", "Imani Cole", "Viktor Chen", "Zuri Bell", "Rene Kapoor", "Lena Moss", "Tomas Grey"],
    tiers: {
      bad: { wage: 5000, realWage: 165, fee: 0, realFee: 0, recovery: 0.10, desc: "Shortens each newly applied absence by up to 10% (rounded down to whole days); at least 1 day of absence remains." },
      mid: { wage: 10500, realWage: 340, fee: 0, realFee: 0, recovery: 0.20, desc: "Shortens each newly applied absence by up to 20% (rounded down to whole days); at least 1 day of absence remains." },
      best: { wage: 19000, realWage: 620, fee: 3520000, realFee: 160000, recovery: 0.35, desc: "Shortens each newly applied absence by up to 35% (rounded down to whole days); at least 1 day of absence remains." }
    }
  },
  youth_coach: {
    name: "Youth Development Coach",
    max: 1,
    summary: "Raises reachable potential for eligible young first-team players, cushions older players' season-start rating decline, and supports Youth Academy prospect growth.",
    names: ["Nia Okoye", "Tomas Vale", "Freya Sol", "Noah Idris", "Amara Keane", "Jae Moreno", "Kiana Brooks", "Tariq Bell", "Sana Wolfe", "Emil Park"],
    tiers: {
      bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0, potential: 1, decay: 0.15, desc: "Adds +1 to reachable potential for club players aged 22 or younger (up to 99); restores 15% of rating lost by players aged 24+ at season start. In Youth Academy at age 15, prospects have a 25% chance per roll to gain +0.25 rating each week. Each season they age in the Academy, both values fall by 0.05, to minimums of +0.05 and 5%. Rolls repeat after each success until one fails; growth is capped at potential." },
      mid: { wage: 11500, realWage: 370, fee: 0, realFee: 0, potential: 2, decay: 0.30, desc: "Adds +2 to reachable potential for club players aged 22 or younger (up to 99); restores 30% of rating lost by players aged 24+ at season start. In Youth Academy at age 15, prospects have a 35% chance per roll to gain +0.25 rating each week. Each season they age in the Academy, both values fall by 0.05, to minimums of +0.05 and 10%. Rolls repeat after each success until one fails; growth is capped at potential." },
      best: { wage: 21500, realWage: 700, fee: 4400000, realFee: 200000, potential: 3, decay: 0.50, desc: "Adds +3 to reachable potential for club players aged 22 or younger (up to 99); restores 50% of rating lost by players aged 24+ at season start. In Youth Academy at age 15, prospects have a 45% chance per roll to gain +0.25 rating each week. Each season they age in the Academy, both values fall by 0.05, to minimums of +0.05 and 15%. Rolls repeat after each success until one fails; growth is capped at potential." }
    }
  },
  playstyle_coach: {
    name: "Playstyle Coach",
    max: 1,
    summary: "Choose one of six playstyle focuses. Matching players who appear in a completed series get one development roll; draws and unused substitutes do not.",
    names: ["Rae Sullivan", "Mikael Torres", "Sana Kim", "Drew Okafor", "Inez Park", "Luca Bennett", "Noor Castillo", "Ari Laurent", "Tariq Brooks", "Mina Vale"],
    tiers: {
      bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0, winChance: 0.25, lossChance: 0.125, ratingGain: 0.05, desc: "A player whose main, secondary, or tertiary style matches the focus and who appears gets a 25% chance of +0.05 after a win, or 12.5% after a loss. No roll on a draw; growth stops at reachable potential and 99." },
      mid: { wage: 11500, realWage: 370, fee: 0, realFee: 0, winChance: 0.40, lossChance: 0.20, ratingGain: 0.05, desc: "Each player whose main, secondary, or tertiary style matches the focus and who appears gets a 40% chance of +0.05 after a win, or 20% after a loss. No roll on a draw; growth stops at reachable potential and 99." },
      best: { wage: 21500, realWage: 700, fee: 4400000, realFee: 200000, winChance: 0.40, lossChance: 0.20, ratingGain: 0.1, desc: "Each player whose main, secondary, or tertiary style matches the focus and who appears gets a 40% chance of +0.1 after a win, or 20% after a loss. No roll on a draw; growth stops at reachable potential and 99." }
    }
  },
  loan_manager: {
    name: "Loan Manager",
    max: 1,
    summary: "Enables youth and non-youth loan lists and incoming offers with a random weekly wage split in 10-point increments from 0/100 to 100/0. Sends monthly reports (including quiet months) and immediate completion reports. Loans are recalled seven days before the next season; returned players' morale is restored to Happy (70), with wants-out/refusal flags cleared.",
    names: ["Ellis Morgan", "Rina Kade", "Marco Vale", "Nadia Brooks", "Theo Laurent", "Avery Chen", "Samira Cole", "Jonah Park", "Mika Reed", "Dara Quinn"],
    tiers: {
      bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0, activeLoans: 2, desc: "Allows 2 active loans combined. Per completed host fixture, youth: 30% chance of +0.05 after a win / 15% after a loss; non-youth: 20% chance of +0.02 after a win / 10% after a loss. Appearance is not required; growth stops at reachable potential and 99." },
      mid: { wage: 11500, realWage: 370, fee: 0, realFee: 0, activeLoans: 3, desc: "Allows 3 active loans combined. Per completed host fixture, youth: 40% chance of +0.05 after a win / 20% after a loss; non-youth: 30% chance of +0.02 after a win / 15% after a loss. Appearance is not required; growth stops at reachable potential and 99." },
      best: { wage: 21500, realWage: 700, fee: 4400000, realFee: 200000, activeLoans: 5, desc: "Allows 5 active loans combined. Per completed host fixture, youth: 50% chance of +0.05 after a win / 25% after a loss; non-youth: 40% chance of +0.02 after a win / 20% after a loss. Appearance is not required; growth stops at reachable potential and 99." }
    }
  },
  financial_director: {
    name: "Financial Director",
    max: 1,
    summary: "Reduces player and content-creator wage demands during new negotiations. Financial Preferences can automatically manage the budget split and send monthly expense reports.",
    names: ["Elena Cross", "Marcus Vale", "Nadia Laurent", "Theo Mercer", "Amara Wells", "Julian Park", "Mira Bennett", "Rafael Quinn", "Sana Reed", "Dorian Chen"],
    tiers: {
      bad: { wage: 5000, realWage: 175, fee: 0, realFee: 0, negotiationDiscount: 0.05, desc: "Reduces player demands on new contracts and renewals by 5%, and content-creator demands by 5% when a new DM is opened. Existing DMs and your entered offers are unchanged." },
      mid: { wage: 11000, realWage: 350, fee: 0, realFee: 0, negotiationDiscount: 0.10, desc: "Reduces player demands on new contracts and renewals by 10%, and content-creator demands by 10% when a new DM is opened. Existing DMs and your entered offers are unchanged." },
      best: { wage: 21000, realWage: 680, fee: 4000000, realFee: 184000, negotiationDiscount: 0.15, desc: "Reduces player demands on new contracts and renewals by 15%, and content-creator demands by 15% when a new DM is opened. Existing DMs and your entered offers are unchanged." }
    }
  }
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function dateDistance(engine, from, to) {
  if (typeof engine.daysBetween === "function") return engine.daysBetween(from, to);
  const start = new Date(String(from) + "T00:00:00Z");
  const end = new Date(String(to) + "T00:00:00Z");
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
    throw new Error("Staff Rework received an invalid career date.");
  }
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

function dateAdd(engine, date, days) {
  if (typeof engine.addDays === "function") return engine.addDays(date, days);
  const result = new Date(String(date) + "T00:00:00Z");
  if (!Number.isFinite(result.getTime())) throw new Error("Staff Rework received an invalid career date.");
  result.setUTCDate(result.getUTCDate() + Number(days));
  return result.toISOString().slice(0, 10);
}

function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) &&
    Number.isFinite(new Date(String(value) + "T00:00:00Z").getTime());
}

function isWeekendDate(value) {
  if (!validDate(value)) return null;
  const day = new Date(String(value) + "T00:00:00Z").getUTCDay();
  return day === 0 || day === 6;
}

function mediaOfferDates(engine, state, offer) {
  const days = offer && offer.kind === "campaign"
    ? Number(offer.weeks) * 7
    : Number(offer && offer.days);
  if (!validDate(state && state.currentDate) || !Number.isInteger(days) || days < 1 || days > 400) {
    return null;
  }
  const awayUntil = dateAdd(engine, state.currentDate, days - 1);
  return validDate(awayUntil) ? { from: state.currentDate, until: awayUntil } : null;
}

function eventAppliesToTeam(event, teamId) {
  const field = Array.isArray(event && event.field) ? event.field : [];
  const isListed = field.some((entry) => {
    if (entry && typeof entry === "object") {
      return String(entry.teamId == null ? entry.id : entry.teamId) === String(teamId);
    }
    return String(entry) === String(teamId);
  });
  return isListed ||
    (!event.international && event.kind === "open") ||
    (!!event.international && field.length === 0);
}

function addTournamentScheduleItems(items, events, teamId, userRegion) {
  for (const event of Array.isArray(events) ? events : []) {
    if (!event || event.stage === "done" || event.stage === "skipped" ||
        event.status === "done" || event.status === "skipped" || event.skipped) continue;
    if (event.region != null && userRegion != null &&
        String(event.region) !== String(userRegion)) continue;
    const field = Array.isArray(event.field) ? event.field : null;
    const isListed = field && field.some((entry) => {
      const id = entry && typeof entry === "object"
        ? entry.teamId == null ? entry.id : entry.teamId
        : entry;
      return String(id) === String(teamId);
    });
    if (field && field.length && !isListed) continue;
    items.push({
      name: event.name || "Scheduled tournament",
      from: event.startDate || null,
      until: event.endDate || event.startDate || null,
      uncertain: !validDate(event.startDate) || !validDate(event.endDate || event.startDate),
      possible: !isListed
    });
  }
}

function mediaScheduleItems(engine, state, player) {
  const items = [];
  const teamId = state.userTeamId;
  for (const fixture of Array.isArray(state.fixtures) ? state.fixtures : []) {
    if (!fixture || fixture.played ||
        (String(fixture.homeId) !== String(teamId) && String(fixture.awayId) !== String(teamId))) continue;
    items.push({
      name: fixture.name || "Scheduled match",
      from: fixture.date || null,
      until: fixture.date || null,
      uncertain: !validDate(fixture.date)
    });
  }
  for (const event of Array.isArray(state.events) ? state.events : []) {
    if (!event || event.stage === "done" || event.stage === "skipped" ||
        !eventAppliesToTeam(event, teamId)) continue;
    items.push({
      name: event.name || "Scheduled event",
      from: event.startDate || null,
      until: event.endDate || event.startDate || null,
      uncertain: !validDate(event.startDate) || !validDate(event.endDate || event.startDate),
      possible: !Array.isArray(event.field) || event.field.length === 0 ||
        !event.field.some((entry) => String(entry && typeof entry === "object"
          ? entry.teamId == null ? entry.id : entry.teamId
          : entry) === String(teamId))
    });
  }
  const modes = state.rlcModes;
  for (const event of modes && Array.isArray(modes.events) ? modes.events : []) {
    if (!event || event.stage === "done" || event.stage === "skipped") continue;
    const mode = event.mode;
    if (mode === "1v1" || mode === "2v2") {
      const picks = modes.picks && (mode === "1v1" ? modes.picks.solo : modes.picks.duo);
      if (!Array.isArray(picks) || !picks.some((id) => String(id) === String(player.id))) continue;
    } else if (event.kind !== "ewc" && event.kind !== "ewclcq" &&
        !eventAppliesToTeam(event, teamId)) {
      continue;
    }
    items.push({
      name: event.name || "Scheduled " + (mode || "event"),
      from: event.startDate || null,
      until: event.endDate || event.startDate || null,
      uncertain: !validDate(event.startDate) || !validDate(event.endDate || event.startDate),
      possible: event.kind === "ewc" || event.kind === "ewclcq"
    });
  }
  addTournamentScheduleItems(items, state.uxMajors && state.uxMajors.events, teamId, state.userRegion);
  addTournamentScheduleItems(items, state.customTournaments && state.customTournaments.events, teamId, state.userRegion);
  return items;
}

function mediaScheduleStatus(engine, state, player, offer) {
  const dates = mediaOfferDates(engine, state, offer);
  if (!dates) {
    return { safe: false, conflicts: [{ name: "Offer schedule could not be verified.", uncertain: true }] };
  }
  const conflicts = [];
  let nextItem = null;
  const weekendsOnly = offer.kind === "campaign";
  for (const item of mediaScheduleItems(engine, state, player)) {
    if (item.uncertain) {
      conflicts.push(Object.assign({}, item, { uncertain: true }));
      continue;
    }
    const first = item.from < dates.from ? dates.from : item.from;
    const last = item.until > dates.until ? dates.until : item.until;
    if (first <= last) {
      let overlap = null;
      let cursor = first;
      let checked = 0;
      while (cursor <= last && checked++ < 401) {
        const weekend = isWeekendDate(cursor);
        if (weekend === null) break;
        if (!weekendsOnly || weekend) {
          overlap = cursor;
          break;
        }
        cursor = dateAdd(engine, cursor, 1);
      }
      if (overlap) {
        conflicts.push(Object.assign({}, item, { date: overlap, uncertain: false }));
        continue;
      }
    }
    if (item.from > dates.until && (!nextItem || item.from < nextItem.from)) nextItem = item;
  }
  return {
    safe: conflicts.length === 0,
    from: dates.from,
    awayUntil: dates.until,
    availableDate: dateAdd(engine, dates.until, 1),
    conflicts,
    nextItem
  };
}

function tierRank(tier) {
  const index = TIER_ORDER.indexOf(tier);
  return index < 0 ? 0 : index;
}

function facilityTierFor(state) {
  return Math.max(0, Math.min(6, Math.floor(Number(state && state.facility && state.facility.tier) || 0)));
}

function requiredFacilityTier(role, tier) {
  const requirements = TIER_FACILITY_REQUIREMENTS[role];
  return requirements ? requirements[tier] || 0 : 0;
}

function requiredFacilityName(tier) {
  return HQ_FACILITY_NAMES[tier] || null;
}

function isManager(engine, state) {
  return !!state && (typeof engine.isPlayerCareer !== "function" || !engine.isPlayerCareer(state));
}

function teamFor(engine, state) {
  return state && typeof engine.teamById === "function"
    ? engine.teamById(state, state.userTeamId)
    : null;
}

function weeklyWageRoom(engine, state, team) {
  if (!team || typeof engine.wageBill !== "function") return null;
  const budget = Number(team.wageBudget);
  const bill = engine.wageBill(state);
  const total = Number(bill && bill.total);
  return Number.isFinite(budget) && Number.isFinite(total) ? budget - total : null;
}

function staffFor(state) {
  if (!Array.isArray(state.staff)) state.staff = [];
  return state.staff;
}

function financialDirectorFor(state) {
  const roster = staffFor(state);
  const kept = [];
  let director = null;
  for (const member of roster) {
    if (!member || member.role !== FINANCIAL_DIRECTOR_ROLE) {
      kept.push(member);
      continue;
    }
    const id = Number(member.id);
    const wage = Number(member.wage);
    const duplicateId = roster.some((other) =>
      other !== member && other && Number(other.id) === id);
    const tierValid = !!(ROLES[FINANCIAL_DIRECTOR_ROLE].tiers[member.tier]);
    const valid = Number.isInteger(id) && id > 0 && !duplicateId &&
      typeof member.name === "string" && !!member.name.trim() &&
      tierValid && member.wage !== null && member.wage !== undefined && member.wage !== "" &&
      Number.isFinite(wage) && wage >= 0;
    if (!valid || director) continue;
    member.id = id;
    director = member;
    kept.push(member);
  }
  if (kept.length !== roster.length) state.staff = kept;
  return director;
}

function financialDirectorDiscount(state) {
  const director = financialDirectorFor(state);
  const tier = director && ROLES[FINANCIAL_DIRECTOR_ROLE].tiers[director.tier];
  return tier ? tier.negotiationDiscount : 0;
}

function addonData(hub, state) {
  const data = hub.data(state);
  const legacy = state.cpStaff && typeof state.cpStaff === "object" ? state.cpStaff : {};
  if (!data.schemaVersion) {
    data.schemaVersion = 1;
    data.autoTrainEnabled = typeof legacy.autoTrainEnabled === "boolean" ? legacy.autoTrainEnabled : true;
    data.autoFill = typeof legacy.autoFill === "boolean" ? legacy.autoFill : true;
    data.skipCapped = typeof legacy.skipCapped === "boolean" ? legacy.skipCapped : false;
    data.trainingStrategy = "random";
    data.wagePaidTo = state.currentDate || null;
    data.rentMonth = String(state.currentDate || "").slice(0, 7) || null;
    data.rentArrears = 0;
    data.rentMissedMonths = 0;
    data.facilityBanUntil = null;
  }
  if (state.careerPlus && state.careerPlus.autoTrain === true) state.careerPlus.autoTrain = false;
  if (typeof data.autoTrainEnabled !== "boolean") data.autoTrainEnabled = true;
  if (typeof data.autoFill !== "boolean") data.autoFill = true;
  if (typeof data.skipCapped !== "boolean") data.skipCapped = false;
  for (const key of MEDIA_OFFER_SETTING_KEYS) {
    if (typeof data[key] !== "boolean") data[key] = false;
  }
  if (typeof data.autoManageFinances !== "boolean") data.autoManageFinances = false;
  if (typeof data.sendMonthlyExpenseReport !== "boolean") data.sendMonthlyExpenseReport = false;
  if (!FINANCIAL_POLICY_KEYS.includes(data.autoManagePolicy)) data.autoManagePolicy = "shortfall";
  if (!Number.isInteger(data.financialReportSequence) || data.financialReportSequence < 1) {
    data.financialReportSequence = 1;
  }
  if (!Array.isArray(data.mediaScheduleNotifiedOffers)) data.mediaScheduleNotifiedOffers = [];
  if (!Array.isArray(data.mediaRecommendedOfferIds)) data.mediaRecommendedOfferIds = [];
  if (typeof data.mediaRecommendationSignature !== "string") data.mediaRecommendationSignature = "";
  if (!TRAINING_STRATEGIES.includes(data.trainingStrategy)) data.trainingStrategy = "random";
  if (!PLAYSTYLE_IDS.includes(data.playstyleFocus)) data.playstyleFocus = PLAYSTYLE_IDS[0];
  if (!Number.isFinite(data.rentArrears)) data.rentArrears = 0;
  if (!Number.isFinite(data.rentMissedMonths)) data.rentMissedMonths = 0;
  if (data.facilityBanUntil === undefined) data.facilityBanUntil = null;
  return data;
}

function isOrglessManagerCareer(engine, state) {
  const team = teamFor(engine, state);
  return isManager(engine, state) && !!(state && state.u64 && team && team.orgless);
}

function persistOrglessStaff(hub, engine, state) {
  if (!isOrglessManagerCareer(engine, state)) return;
  const data = addonData(hub, state);
  data.orglessStaffRoster = staffFor(state)
    .filter((member) => member && ROLES[member.role])
    .map((member) => Object.assign({}, member));
}

function restoreOrglessStaff(hub, engine, state) {
  const team = teamFor(engine, state);
  if (!isManager(engine, state) || !state || !state.u64 || !team) return;
  const data = addonData(hub, state);
  if (!team.orgless) {
    if (Array.isArray(data.orglessStaffRoster)) {
      if (data.orglessStaffRoster.length) {
        state.staff = data.orglessStaffRoster.map((member) => Object.assign({}, member));
      }
      delete data.orglessStaffRoster;
    }
    return;
  }
  const currentRoster = staffFor(state).filter((member) => member && ROLES[member.role]);
  if (currentRoster.length) {
    data.orglessStaffRoster = currentRoster.map((member) => Object.assign({}, member));
    return;
  }
  if (!Array.isArray(data.orglessStaffRoster)) data.orglessStaffRoster = [];
  if (data.orglessStaffRoster.length) {
    state.staff = data.orglessStaffRoster.map((member) => Object.assign({}, member));
  }
}

function memberList(state, role) {
  return staffFor(state).filter((member) => member && member.role === role);
}

function patchFinanceStaffRows(snapshot, state) {
  const rows = snapshot && snapshot.econ && snapshot.econ.billRows;
  if (!Array.isArray(rows) || !Array.isArray(state.staff)) return;
  const staffList = state.staff.filter((member) => member && member.role && member.id != null);
  const byId = new Map(staffList.map((member) => [String(member.id), member]));
  const byName = new Map(staffList.filter((member) => member.name)
    .map((member) => [String(member.name).trim().toLowerCase(), member]));
  snapshot.econ.billRows = rows.map((row) => {
    if (!row || row.kind !== "staff") return row;
    const member = (row.id != null && byId.get(String(row.id))) ||
      (row.name && byName.get(String(row.name).trim().toLowerCase()));
    const role = member && ROLES[member.role];
    if (!role) return row;
    const tier = TIER_LABELS[member.tier];
    return Object.assign({}, row, { sub: tier ? role.name + " · " + tier : role.name });
  });
}

function bestMember(state, role) {
  return memberList(state, role).sort((a, b) => tierRank(b.tier) - tierRank(a.tier))[0] || null;
}

function roleEffect(state, role) {
  const member = bestMember(state, role);
  if (!member) return null;
  const tier = ROLES[role].tiers[TIER_ORDER[tierRank(member.tier)]];
  return tier ? { member, tier } : null;
}

function isRealMoney(engine, state) {
  return typeof engine.realMoney === "function" && !!engine.realMoney(state);
}

function isRealism(engine, state) {
  if (typeof engine.realism === "function") return !!engine.realism(state);
  return Number(state && state.realism) >= 1;
}

function wageFor(engine, state, role, tier) {
  const def = ROLES[role].tiers[tier];
  return isRealMoney(engine, state) ? def.realWage : def.wage;
}

function feeFor(engine, state, role, tier) {
  const def = ROLES[role].tiers[tier];
  return isRealMoney(engine, state) ? def.realFee : def.fee;
}

function reduceNegotiatedWage(engine, state, requested) {
  const discount = financialDirectorDiscount(state);
  const amount = Number(requested);
  if (!discount || !Number.isFinite(amount) || amount <= 0) return requested;
  const increment = isRealMoney(engine, state) ? 50 : 500;
  return Math.max(0, Math.round(amount * (1 - discount) / increment) * increment);
}

function recordLedger(engine, state, kind, amount, note) {
  if (typeof engine.pushLedger === "function") {
    engine.pushLedger(state, kind, amount, note);
    return;
  }
  if (!Array.isArray(state.ledger)) state.ledger = [];
  state.ledger.push({ date: state.currentDate || null, kind, amount, note: note || "" });
}

function validMonth(value) {
  return /^\d{4}-\d{2}$/.test(String(value || ""));
}

function monthOfDate(value) {
  return validDate(value) ? String(value).slice(0, 7) : null;
}

function isNextMonth(previous, current) {
  if (!validMonth(previous) || !validMonth(current)) return false;
  const date = new Date(previous + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 7) === current;
}

function finiteOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function financialSnapshot(engine, state) {
  const team = teamFor(engine, state);
  if (!team) return null;
  const bill = typeof engine.wageBill === "function" ? engine.wageBill(state) : null;
  return {
    date: validDate(state.currentDate) ? state.currentDate : null,
    teamId: String(team.id),
    transferBudget: finiteOrNull(team.budget),
    wageBudget: finiteOrNull(team.wageBudget),
    payroll: bill && typeof bill === "object" ? {
      players: finiteOrNull(bill.players),
      staff: finiteOrNull(bill.staff),
      creators: finiteOrNull(bill.creators),
      total: finiteOrNull(bill.total)
    } : null
  };
}

function startFinancialReport(hub, engine, state, openingSnapshot) {
  const data = addonData(hub, state);
  const month = monthOfDate(state.currentDate);
  if (!month) return null;
  const snapshot = openingSnapshot || financialSnapshot(engine, state);
  data.financialReport = {
    month,
    opening: snapshot,
    closing: snapshot,
    entries: [],
    pendingEntries: [],
    droppedEntries: 0
  };
  if (!Array.isArray(data.financialReportSent)) data.financialReportSent = [];
  return data.financialReport;
}

function financeCategory(kind, note) {
  const category = String(kind || "").toLowerCase();
  const detail = String(note || "").toLowerCase();
  if (category === "wages") {
    if (detail.indexOf("staff rework wages") >= 0) return "Staff wages";
    if (detail.indexOf("youth academy") >= 0) return "Youth Academy wages";
    return "Recorded payroll charges (not full payroll)";
  }
  if (category === "transfer" || detail.indexOf("transfer fee") >= 0) return "Player transfer fees";
  if (category === "contract" || detail.indexOf("contract signing") >= 0) return "Contract costs";
  if (category === "medical" || detail.indexOf("medical") >= 0) return "Medical costs";
  if (category === "travel" || detail.indexOf("travel") >= 0) return "Travel costs";
  if (category === "marketing" || category === "commercial" ||
      detail.indexOf("marketing") >= 0 || detail.indexOf("commercial") >= 0) {
    return "Marketing and commercial costs";
  }
  if (category === "scout" || detail.indexOf("scout search") >= 0 ||
      detail.indexOf("recruitment") >= 0) return "Recruitment and scouting costs";
  if (category === "loan" || detail.indexOf("loan") >= 0) return "Loan and salary-share costs";
  if (category === "facility") {
    if (detail.indexOf("youth academy") >= 0 && detail.indexOf("rent") >= 0) return "Academy rent";
    if (detail.indexOf("youth academy") >= 0 && detail.indexOf("search") >= 0) return "Academy scouting";
    if (detail.indexOf("youth academy") >= 0) return "Academy facility costs";
    if (detail.indexOf("rent") >= 0 || detail.indexOf("upkeep") >= 0) return "Facility rent";
    if (detail.indexOf("upgrade") >= 0) return "Facility upgrades";
    return "Facility costs";
  }
  if (category === "staff") return "Staff signing costs";
  if (category === "bet" || category === "betting") return "Betting";
  return "Other recorded club transactions";
}

function recordFinancialTransaction(hub, engine, state, kind, amount, note, date) {
  if (!isManager(engine, state)) return;
  const director = financialDirectorFor(state);
  if (!director) return;
  const data = addonData(hub, state);
  if (!data.sendMonthlyExpenseReport) return;
  const value = Number(amount);
  const month = monthOfDate(date || state.currentDate);
  if (!Number.isFinite(value) || value === 0 || !month) return;
  let tracking = data.financialReport;
  if (!tracking || typeof tracking !== "object" || !validMonth(tracking.month)) {
    tracking = startFinancialReport(hub, engine, state);
  }
  if (!tracking) return;
  const entry = {
    month,
    date: validDate(date || state.currentDate) ? (date || state.currentDate) : null,
    kind: String(kind || "other"),
    category: financeCategory(kind, note),
    amount: Math.round(value),
    note: typeof note === "string" ? note.slice(0, 200) : ""
  };
  if (!Number.isInteger(data.financialReportSequence)) data.financialReportSequence = 1;
  entry.id = data.financialReportSequence++;
  const target = month === tracking.month ? tracking.entries : tracking.pendingEntries;
  if (!Array.isArray(target)) return;
  if (target.length >= FINANCIAL_LEDGER_LIMIT) {
    tracking.droppedEntries = (Number(tracking.droppedEntries) || 0) + 1;
    return;
  }
  target.push(entry);
}

function formatFinancialMoney(engine, amount) {
  if (typeof engine.fmtMoney === "function") return engine.fmtMoney(amount);
  return "$" + Math.round(Number(amount) || 0).toLocaleString("en-US");
}

function formatFinancialPayroll(engine, amount) {
  return amount == null ? "Unavailable" : formatFinancialMoney(engine, amount) + " / week";
}

function financialReportBody(engine, tracking, closing) {
  const opening = tracking.opening || {};
  const lines = Array.isArray(tracking.entries) ? tracking.entries : [];
  const totals = new Map();
  let recordedNet = 0;
  let recordedExpenses = 0;
  for (const entry of lines) {
    if (!entry || !Number.isFinite(Number(entry.amount))) continue;
    const amount = Number(entry.amount);
    recordedNet += amount;
    if (amount < 0) {
      recordedExpenses += -amount;
      totals.set(entry.category || "Other recorded club transactions",
        (totals.get(entry.category || "Other recorded club transactions") || 0) - amount);
    }
  }
  const sorted = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 3);
  const categoryLines = sorted.length
    ? sorted.map(([name, amount]) => "- " + name + ": " + formatFinancialMoney(engine, amount))
    : ["- No expense transactions were recorded in the available ledger for this month."];
  const topLines = top.length
    ? top.map(([name, amount]) => "- " + name + ": " + formatFinancialMoney(engine, amount))
    : ["- No recorded expenses."];
  const transferChange = Number.isFinite(Number(opening.transferBudget)) &&
    Number.isFinite(Number(closing && closing.transferBudget))
    ? Number(closing.transferBudget) - Number(opening.transferBudget)
    : null;
  const ledgerNet = recordedNet;
  const unexplained = transferChange == null ? null : transferChange - ledgerNet;
  const payroll = closing && closing.payroll;
  const transferText = (value) => value == null ? "Unavailable" : formatFinancialMoney(engine, value);
  return [
    "This month's overview",
    "Recorded expenses: " + formatFinancialMoney(engine, recordedExpenses) + ".",
    "Wages paid this month: The game does not provide a complete total.",
    "Current weekly payroll at month end — players: " + formatFinancialPayroll(engine, payroll && payroll.players) +
      "; staff: " + formatFinancialPayroll(engine, payroll && payroll.staff) +
      "; creators: " + formatFinancialPayroll(engine, payroll && payroll.creators) + ".",
    "",
    "Top expenses",
    topLines.join("\n"),
    "",
    "Category totals",
    categoryLines.join("\n"),
    "",
    "Budget movement",
    "Transfer allocation: " + transferText(opening.transferBudget) + " → " +
      transferText(closing && closing.transferBudget) + ".",
    "Weekly wage budget: " + transferText(opening.wageBudget) + " → " +
      transferText(closing && closing.wageBudget) + ".",
    "",
    "Bank movement",
    "A separate bank balance is not exposed by the game API. Transfer allocation change: " +
      (transferChange == null ? "Unavailable" : formatFinancialMoney(engine, transferChange)) + ".",
    "",
    "Untracked balance changes",
    unexplained == null
      ? "Could not compare the observed transfer allocation with ledger activity."
      : "Observed transfer allocation change minus recorded ledger net: " +
        formatFinancialMoney(engine, unexplained) + ".",
    "",
    "About this report",
    "Only expenses recorded by the game while this report was enabled are included. " +
      "Some wage payments are not recorded, so the payroll above is the weekly amount at month end, " +
      "not wages paid during the month. Unrecognized expenses are grouped as Other. " +
      "Loan salary shares paid by another club are excluded unless recorded as a club expense." +
      (Number(tracking.droppedEntries) > 0
        ? " Some recorded expenses were omitted because the report's transaction limit was reached."
        : "")
  ].join("\n");
}

function sendFinancialReport(hub, engine, state, tracking, closing) {
  if (!Array.isArray(state.inbox)) {
    if (typeof hub.log === "function") hub.log("Staff Rework could not send the Financial Director report: inbox is unavailable.");
    return false;
  }
  const pushInbox = typeof engine.pushInbox === "function"
    ? engine.pushInbox
    : typeof hub.get === "function" ? hub.get("league", "pushInbox") : null;
  if (typeof pushInbox !== "function") {
    if (typeof hub.log === "function") hub.log("Staff Rework could not send the Financial Director report: inbox API is unavailable.");
    return false;
  }
  const clubId = String(state.userTeamId);
  const reportKey = clubId + ":" + tracking.month;
  const data = addonData(hub, state);
  if (!Array.isArray(data.financialReportSent)) data.financialReportSent = [];
  if (data.financialReportSent.includes(reportKey)) return true;
  const maxId = state.inbox.reduce((max, message) =>
    Math.max(max, Number(message && message.id) || 0), 0);
  if (!Number.isInteger(state.nextId) || state.nextId <= maxId) state.nextId = maxId + 1;
  try {
    pushInbox.call(engine, state, {
      type: "board",
      title: "Financial Director - Monthly Expense Report",
      body: financialReportBody(engine, tracking, closing),
      data: { rlcFinancialDirectorReport: reportKey }
    });
  } catch (error) {
    if (typeof hub.log === "function") {
      hub.log("Staff Rework could not send the Financial Director report: " + error.message);
    }
    return false;
  }
  if (!state.inbox.some((message) =>
    message && message.data && message.data.rlcFinancialDirectorReport === reportKey)) {
    if (typeof hub.log === "function") hub.log("Staff Rework inbox API did not retain the Financial Director report.");
    return false;
  }
  data.financialReportSent.push(reportKey);
  if (data.financialReportSent.length > 120) {
    data.financialReportSent.splice(0, data.financialReportSent.length - 120);
  }
  return true;
}

function processFinancialReportMonth(hub, engine, state) {
  const data = addonData(hub, state);
  if (!data.sendMonthlyExpenseReport || !financialDirectorFor(state)) return;
  const currentMonth = monthOfDate(state.currentDate);
  if (!currentMonth) return;
  let tracking = data.financialReport;
  if (!tracking || typeof tracking !== "object" || !validMonth(tracking.month)) {
    startFinancialReport(hub, engine, state);
    return;
  }
  if (tracking.month !== currentMonth) {
    const normalRollover = isNextMonth(tracking.month, currentMonth);
    if (normalRollover) {
      const closing = tracking.closing || financialSnapshot(engine, state);
      if (!sendFinancialReport(hub, engine, state, tracking, closing)) return;
      const opening = closing || financialSnapshot(engine, state);
      const next = startFinancialReport(hub, engine, state, opening);
      if (next && Array.isArray(tracking.pendingEntries)) {
        next.entries = tracking.pendingEntries.filter((entry) => entry && entry.month === currentMonth);
      }
    } else {
      if (typeof hub.log === "function") {
        hub.log("Staff Rework skipped a missed Financial Director report period to avoid stale inbox mail.");
      }
      const pending = Array.isArray(tracking.pendingEntries)
        ? tracking.pendingEntries.filter((entry) => entry && entry.month === currentMonth)
        : [];
      const next = startFinancialReport(hub, engine, state);
      if (next) next.entries = pending;
    }
    return;
  }
  tracking.closing = financialSnapshot(engine, state);
}

function disableFinancialPreferences(hub, state) {
  const data = addonData(hub, state);
  data.autoManageFinances = false;
  data.sendMonthlyExpenseReport = false;
  delete data.financialReport;
}

function syncFinancialPreferences(hub, engine, state) {
  const data = addonData(hub, state);
  if (!financialDirectorFor(state)) {
    if (data.autoManageFinances || data.sendMonthlyExpenseReport) {
      data.autoManageFinances = false;
      data.sendMonthlyExpenseReport = false;
      delete data.financialReport;
    }
    return false;
  }
  if (data.sendMonthlyExpenseReport) {
    const tracking = data.financialReport;
    if (!tracking || !validMonth(tracking.month)) {
      startFinancialReport(hub, engine, state);
    }
  }
  return true;
}

function financeSignature(engine, state, team) {
  const bill = typeof engine.wageBill === "function" ? engine.wageBill(state) : null;
  return [
    team && team.id,
    Number(team && team.budget),
    Number(team && team.wageBudget),
    Number(bill && bill.players),
    Number(bill && bill.staff),
    Number(bill && bill.creators),
    Number(bill && bill.total)
  ].join("|");
}

function simulateTransferBudget(engine, state, team, split, requestedTransfer) {
  const real = isRealMoney(engine, state);
  const weeks = Number(engine.BUDGET_WEEKS) || 52;
  const transferStep = real ? 1000 : 10000;
  const quantizedTransfer = real
    ? Math.floor(requestedTransfer / transferStep) * transferStep
    : Math.round(requestedTransfer / transferStep) * transferStep;
  const target = clamp(quantizedTransfer,
    0, Number(split.maxTransfer));
  const delta = target - Number(team.budget);
  let weeklyChange = real
    ? Math.round(delta / weeks / 50) * 50
    : Math.floor(delta / weeks / 1000) * 1000;
  const maximumChange = Math.round((Number(team.wageBudget) - Number(split.committed)) / 1000) * 1000;
  if (weeklyChange > maximumChange) weeklyChange = maximumChange;
  return {
    transfer: target,
    wage: Number(team.wageBudget) - weeklyChange
  };
}

function autoManageBudget(engine, state, policy) {
  if (!isManager(engine, state)) return { ok: false, error: "Auto-manage Finances is only available in Manager Career." };
  const team = teamFor(engine, state);
  if (!team) return { ok: false, error: "No club found for Auto-manage Finances." };
  if (team.orgless) {
    return { ok: false, error: "Auto-manage Finances is unavailable for Orgless clubs." };
  }
  if (typeof engine.budgetSplit !== "function" ||
      typeof engine.setTransferBudget !== "function" ||
      typeof engine.wageBill !== "function") {
    return { ok: false, error: "The game's budget or payroll API is unavailable." };
  }
  const split = engine.budgetSplit(state);
  const bill = engine.wageBill(state);
  const fullPayroll = Number(bill && bill.total);
  const currentTransfer = Number(team.budget);
  const currentWage = Number(team.wageBudget);
  if (!split || !Number.isFinite(fullPayroll) || fullPayroll < 0 ||
      !Number.isFinite(currentTransfer) || !Number.isFinite(currentWage) ||
      !Number.isFinite(Number(split.committed)) || !Number.isFinite(Number(split.maxTransfer))) {
    return { ok: false, error: "The club's full payroll and budget split could not be verified." };
  }
  const real = isRealMoney(engine, state);
  const transferStep = real ? 1000 : 10000;
  const wageStep = real ? 50 : 1000;
  const minimumWage = Math.max(wageStep, Math.ceil(fullPayroll / wageStep) * wageStep);
  const minimumTransfer = transferStep;
  let targetWage = currentWage;
  if (policy === "transfer-surplus") {
    targetWage = minimumWage;
  } else if (currentWage < fullPayroll) {
    targetWage = minimumWage;
  } else {
    return { ok: true, unchanged: true };
  }
  const weeks = Number(engine.BUDGET_WEEKS) || 52;
  let targetTransfer = currentTransfer + (currentWage - targetWage) * weeks;
  if (currentTransfer <= 0 && targetTransfer < minimumTransfer) {
    targetTransfer = minimumTransfer;
  }
  const predicted = simulateTransferBudget(engine, state, team, split, targetTransfer);
  if (predicted.transfer < minimumTransfer || predicted.wage <= 0 ||
      predicted.wage < fullPayroll) {
    return { ok: false, error: "The current allocation cannot keep full payroll covered while both budgets stay positive." };
  }
  if (predicted.transfer === currentTransfer && predicted.wage === currentWage) {
    return { ok: true, unchanged: true };
  }
  let result;
  autoApplyingFinancialBudget = true;
  try {
    result = engine.setTransferBudget(state, predicted.transfer);
  } catch (error) {
    return { ok: false, error: "The game's budget split could not be applied: " + error.message };
  } finally {
    autoApplyingFinancialBudget = false;
  }
  const appliedSplit = result && result.ok && result.split;
  const appliedBudget = appliedSplit && Number(appliedSplit.transfer);
  const appliedWage = appliedSplit && Number(appliedSplit.wage);
  if (!result || !result.ok || !Number.isFinite(appliedBudget) ||
      !Number.isFinite(appliedWage) || appliedBudget < minimumTransfer ||
      appliedWage <= 0 || appliedWage < fullPayroll) {
    return {
      ok: false,
      error: result && result.error || "The game did not confirm a safe budget split."
    };
  }
  return { ok: true, split: appliedSplit };
}

function recalculateFinances(hub, engine, state, force) {
  if (!isManager(engine, state) || !financialDirectorFor(state)) return;
  const data = addonData(hub, state);
  if (!data.autoManageFinances) return;
  const team = teamFor(engine, state);
  if (!team) return;
  const signature = financeSignature(engine, state, team) + "|" + data.autoManagePolicy;
  if (!force && signature === data.lastFinancialAutoManageSignature) return;
  const result = autoManageBudget(engine, state, data.autoManagePolicy);
  if (!result.ok && typeof hub.log === "function") {
    hub.log("Staff Rework Auto-manage Finances failed: " + result.error);
  }
  data.lastFinancialAutoManageSignature = financeSignature(engine, state, team) +
    "|" + data.autoManagePolicy;
}

function chooseName(state, role) {
  const pool = ROLES[role].names;
  const usedNames = new Set(staffFor(state).map((member) => String(member && member.name || "").toLowerCase()));
  const available = pool.filter((name) => !usedNames.has(name.toLowerCase()));
  const candidates = available.length ? available : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function hire(hub, engine, state, command) {
  if (!isManager(engine, state)) return { ok: false, error: "Staff management is only available in Manager Career." };
  restoreOrglessStaff(hub, engine, state);
  financialDirectorFor(state);
  command = command || {};
  const role = String(command.role || "");
  const tier = String(command.tier || "");
  const def = ROLES[role];
  if (!def) return { ok: false, error: "Unknown staff role." };
  if (!def.tiers[tier]) return { ok: false, error: "Invalid staff tier." };
  const requiredTier = requiredFacilityTier(role, tier);
  if (requiredTier > facilityTierFor(state)) {
    return {
      ok: false,
      error: def.name + " " + TIER_LABELS[tier] + " requires " +
        requiredFacilityName(requiredTier) + " (HQ Tier " + requiredTier + ")."
    };
  }

  const list = memberList(state, role);
  let target = null;
  if (command.replaceId != null) {
    target = list.find((member) => member.id === Number(command.replaceId)) || null;
    if (!target) return { ok: false, error: "Staff member not found." };
  } else if (def.max === 1 && list.length) {
    target = list[0];
  }
  if (target && tierRank(tier) <= tierRank(target.tier)) {
    return { ok: false, error: "Staff can only be upgraded to a higher tier." };
  }
  if (!target && list.length >= def.max) {
    return { ok: false, error: "Maximum " + def.max + " " + def.name + " role(s) reached." };
  }

  const team = teamFor(engine, state);
  if (!team) return { ok: false, error: "No club found." };
  const room = weeklyWageRoom(engine, state, team);
  if (room == null) {
    return { ok: false, error: "Unable to verify the club's weekly wage budget." };
  }
  const wage = wageFor(engine, state, role, tier);
  const replacedWage = target ? Number(target.wage) || 0 : 0;
  if (room < 0 || wage - replacedWage > room) {
    return { ok: false, error: "Not enough weekly wage budget room for this staff change." };
  }
  const fee = feeFor(engine, state, role, tier);
  if (fee > 0 && (team.budget || 0) < fee) {
    return { ok: false, error: "Not enough club budget for the signing fee." };
  }

  const customName = String(command.name || "").trim();
  const name = customName.slice(0, 50) || (target && target.name) || chooseName(state, role);
  if (fee > 0) {
    team.budget = Math.round((team.budget || 0) - fee);
    recordLedger(engine, state, "staff", -fee,
      "Staff Rework signing fee: " + def.name + " - " + TIER_LABELS[tier] + ": " + name);
  }

  if (target) {
    target.name = name;
    target.tier = tier;
    target.wage = wage;
    target.hiredOn = state.currentDate || null;
  } else {
    const listAll = staffFor(state);
    const id = listAll.reduce((max, member) => Math.max(max, Number(member.id) || 0), 0) + 1;
    listAll.push({
      id,
      role,
      tier,
      name,
      wage,
      hiredOn: state.currentDate || null
    });
  }

  const data = addonData(hub, state);
  if (role === "assistant_coach") data.autoTrainEnabled = true;
  persistOrglessStaff(hub, engine, state);
  return { ok: true, fee, wage: wageFor(engine, state, role, tier), name };
}

function fire(engine, state, staffId, hub) {
  if (!isManager(engine, state)) return { ok: false, error: "Staff management is only available in Manager Career." };
  if (hub) restoreOrglessStaff(hub, engine, state);
  financialDirectorFor(state);
  const list = staffFor(state);
  const index = list.findIndex((member) => member && member.id === Number(staffId) && ROLES[member.role]);
  if (index < 0) return { ok: false, error: "Staff member not found." };
  const member = list[index];
  if (member.role === "scout" &&
      typeof engine.isYouthAcademyScoutAssigned === "function" &&
      engine.isYouthAcademyScoutAssigned(state, member.id)) {
    return { ok: false, error: member.name + " is assigned to the Youth Academy. Remove them from the Academy first." };
  }
  if (member.role === "scout" && state.scouts && Array.isArray(state.scouts.jobs) &&
      state.scouts.jobs.some((job) => job && job.scoutId === member.id)) {
    return { ok: false, error: member.name + " is currently scouting. Recall them first." };
  }
  list.splice(index, 1);
  if (member.role === FINANCIAL_DIRECTOR_ROLE && hub) {
    disableFinancialPreferences(hub, state);
  }
  if (hub) persistOrglessStaff(hub, engine, state);
  return { ok: true };
}

function effectiveCooldown(engine, state) {
  const coach = roleEffect(state, "assistant_coach");
  const base = Number(engine.TRAIN_COOLDOWN_DAYS) || 7;
  return Math.max(1, base - (coach ? coach.tier.cooldown || 0 : 0));
}

function reportFor(hub, state, engine) {
  restoreOrglessStaff(hub, engine, state);
  const financialPreferencesUnlocked = syncFinancialPreferences(hub, engine, state);
  const data = addonData(hub, state);
  const real = isRealMoney(engine, state);
  const facility = state.facility || null;
  const currentFacilityTier = facilityTierFor(state);
  const assistantCoach = roleEffect(state, "assistant_coach");
  const assistantCoachTier = assistantCoach ? tierRank(assistantCoach.member.tier) : -1;
  const members = staffFor(state).filter((member) => member && ROLES[member.role]).map((member) => {
    const def = ROLES[member.role];
    const tier = def.tiers[TIER_ORDER[tierRank(member.tier)]];
    const requiredTier = requiredFacilityTier(member.role, member.tier);
    return {
      id: member.id,
      role: member.role,
      roleName: def.name,
      name: member.name,
      tier: TIER_ORDER[tierRank(member.tier)],
      tierLabel: TIER_LABELS[TIER_ORDER[tierRank(member.tier)]],
      requiredFacilityTier: requiredTier,
      requiredFacilityName: requiredFacilityName(requiredTier),
      grandfathered: requiredTier > currentFacilityTier,
      wage: Number(member.wage) || (real ? tier.realWage : tier.wage)
    };
  });
  const roles = Object.keys(ROLES).map((key) => {
    const def = ROLES[key];
    return {
      key,
      name: def.name,
      summary: def.summary,
      max: def.max,
      hired: members.filter((member) => member.role === key),
      tiers: TIER_ORDER.map((tier) => ({
        key: tier,
        label: TIER_LABELS[tier],
        requiredFacilityTier: requiredFacilityTier(key, tier),
        requiredFacilityName: requiredFacilityName(requiredFacilityTier(key, tier)),
        unlocked: requiredFacilityTier(key, tier) <= currentFacilityTier,
        wage: real ? def.tiers[tier].realWage : def.tiers[tier].wage,
        fee: real ? def.tiers[tier].realFee : def.tiers[tier].fee,
        desc: def.tiers[tier].desc
      }))
    };
  });
  const baseRent = facility && facility.tier > 0 ? Math.round((Number(facility.paid) || 0) * RENT_RATE) : 0;
  const engineer = roleEffect(state, "engineer");
  const rent = Math.round(baseRent * (1 - (engineer ? engineer.tier.discount : 0)));
  const team = teamFor(engine, state);
  const room = weeklyWageRoom(engine, state, team);
  return {
    roles,
    roster: members,
    budget: team ? Number(team.budget) || 0 : 0,
    totalWage: members.reduce((sum, member) => sum + member.wage, 0),
    weeklyWageRoom: room,
    realMoney: real,
    trainingCooldown: effectiveCooldown(engine, state),
    autoTrainUnlocked: !!assistantCoach,
    autoFillUnlocked: assistantCoachTier >= 1,
    trainingStrategyUnlocked: assistantCoachTier >= 2,
    autoTrainEnabled: !!data.autoTrainEnabled,
    autoFill: assistantCoachTier >= 1 && !!data.autoFill,
    skipCapped: !!data.skipCapped,
    trainingStrategy: data.trainingStrategy,
    mediaAutoAcceptSafeOffers: !!data.mediaAutoAcceptSafeOffers && !data.mediaRecommendSafeOffers,
    mediaRecommendSafeOffers: !!data.mediaRecommendSafeOffers,
    mediaScheduleBlockedReports: !!data.mediaScheduleBlockedReports,
    mediaAutoAcceptReports: !!data.mediaAutoAcceptReports,
    mediaPreferencesUnlocked: !!roleEffect(state, "media_trainer"),
    mediaRecommendedOfferIds: data.mediaRecommendedOfferIds.slice(),
    financialPreferencesUnlocked,
    autoManageFinances: !!data.autoManageFinances,
    sendMonthlyExpenseReport: !!data.sendMonthlyExpenseReport,
    autoManagePolicy: data.autoManagePolicy,
    playstyleFocus: data.playstyleFocus,
    playstyleOptions: PLAYSTYLE_OPTIONS,
    monthlyRent: rent,
    rentArrears: Number(data.rentArrears) || 0,
    rentMissedMonths: Number(data.rentMissedMonths) || 0,
    facilityBanUntil: data.facilityBanUntil && dateDistance(engine, state.currentDate, data.facilityBanUntil) > 0
      ? data.facilityBanUntil
      : null,
    facilityTier: currentFacilityTier,
    nonYouthLoans: loanSystem.view(hub, engine, state)
  };
}

function userSquad(engine, state) {
  const team = teamFor(engine, state);
  if (!team || !Array.isArray(team.playerIds) || typeof engine.playerById !== "function") return [];
  return team.playerIds.map((id) => engine.playerById(state, id)).filter(Boolean);
}

function playstyleMatch(state, player, focus) {
  const profiles = state && state.playstyles;
  const snapshotProfiles = state && PLAYSTYLE_CACHE.get(state);
  const profile = player && player.youthAcademyStyleProfile ||
    (snapshotProfiles && snapshotProfiles[player && player.id]) ||
    (profiles && profiles[player && player.id]) || null;
  if (!profile) return null;
  if (profile.main === focus) return "main";
  if (!Array.isArray(profile.extra)) return null;
  const index = profile.extra.indexOf(focus);
  return index === 0 ? "secondary" : index === 1 ? "tertiary" : null;
}

function fixtureIdentity(fixture) {
  return fixture && fixture.id != null ? "id:" + String(fixture.id) : fixture;
}

function snapshotPlayedFixtures(state, extraFixture) {
  const played = new Set();
  const fixtures = (state && Array.isArray(state.fixtures) ? state.fixtures : []).slice();
  if (extraFixture) fixtures.push(extraFixture);
  for (const fixture of fixtures) {
    if (fixture && fixture.played) played.add(fixtureIdentity(fixture));
  }
  return played;
}

function participatingUserPlayers(engine, state, fixture) {
  const squad = userSquad(engine, state);
  const byId = new Map(squad.map((player) => [String(player.id), player]));
  const participants = new Set();
  for (const game of Array.isArray(fixture.games) ? fixture.games : []) {
    for (const side of ["homeLines", "awayLines"]) {
      for (const line of Array.isArray(game && game[side]) ? game[side] : []) {
        if (line && line.id != null && byId.has(String(line.id))) participants.add(String(line.id));
      }
    }
  }
  return Array.from(participants, (id) => byId.get(id));
}

function ratingOf(player) {
  const value = Number(player.ratingExact == null ? player.rating : player.ratingExact);
  return Number.isFinite(value) ? value : null;
}

function formatRating(value) {
  return Number(value).toFixed(2).replace(/\.?0+$/, "");
}

function appendPlaystyleMail(state, mail) {
  if (!Array.isArray(state.inbox)) state.inbox = [];
  const maxInboxId = state.inbox.reduce((max, message) => Math.max(max, Number(message && message.id) || 0), 0);
  const id = Math.max(Number(state.nextId) || 1, maxInboxId + 1);
  state.nextId = id + 1;
  state.inbox.push(Object.assign({
    id,
    date: state.currentDate || null,
    unread: true,
    resolved: false,
    type: "board"
  }, mail));
}

function mediaOfferKey(offer) {
  return offer && offer.id != null ? String(offer.id) : null;
}

function mediaOfferPending(state, offer) {
  return !!offer && !offer.accepted &&
    (offer.expires == null || !validDate(offer.expires) || offer.expires >= state.currentDate);
}

function mediaOfferName(offer) {
  const brand = offer && (offer.brandName || offer.brand);
  const job = offer && offer.job;
  return [brand, job].filter(Boolean).join(" - ") || "Media offer";
}

function staffText(text, variables) {
  if (typeof tl === "function") return tl(text, variables);
  return String(text).replace(/\{(\w+)\}/g, (match, key) =>
    variables && variables[key] != null ? String(variables[key]) : match);
}

function moneyText(amount) {
  return "$" + Math.round(Number(amount) || 0).toLocaleString("en-US");
}

function appendMediaOfferReport(state, sent, blocked, recommendations, recommendationMode) {
  recommendations = recommendations || [];
  if (!Array.isArray(state.inbox)) state.inbox = [];
  const maxInboxId = state.inbox.reduce((max, message) =>
    Math.max(max, Number(message && message.id) || 0), 0);
  const id = Math.max(Number(state.nextId) || 1, maxInboxId + 1);
  state.nextId = id + 1;
  const lines = [];
  for (const entry of sent) {
    const next = entry.nextItem
      ? staffText("They should be available before their next known schedule: {name} on {date}.", {
        name: entry.nextItem.name,
        date: entry.nextItem.date
      })
      : staffText("No later fixture or event was found in the current schedule.");
    lines.push(staffText("{player} was sent to {offer} for {money}. Away through {until}; expected available from {available}.", {
      player: entry.playerName,
      offer: entry.offerName,
      money: moneyText(entry.fee),
      until: entry.awayUntil,
      available: entry.availableDate
    }) + " " + next);
  }
  for (const entry of blocked) {
    const conflicts = entry.conflicts.map((item) => staffText("{name}{date}{possible}{uncertain}", {
      name: item.name,
      date: item.date ? staffText(" on {date}", { date: item.date }) : "",
      possible: item.possible ? " (" + staffText("possible qualification") + ")" : "",
      uncertain: item.uncertain ? " (" + staffText("date or participation uncertain") + ")" : ""
    })).join("; ");
    lines.push(staffText("No safe offer was found for {player}. Offers: {offers}. Schedule concerns: {conflicts}. You can still accept an offer manually, but the player may miss games.", {
      player: entry.playerName,
      offers: entry.offers.map((offer) => mediaOfferName(offer)).join(", "),
      conflicts
    }));
  }
  for (const entry of recommendations) {
    const next = entry.nextItem
      ? staffText("They should be available before their next known schedule: {name} on {date}.", {
        name: entry.nextItem.name,
        date: entry.nextItem.from
      })
      : staffText("No later fixture or event was found in the current schedule.");
    lines.push(staffText("Media Trainer recommends {offer} for {player} ({money}) as the highest-paying offer that passes the current schedule check. Expected available from {available}.", {
      player: entry.playerName,
      offer: entry.offerName,
      money: moneyText(entry.fee),
      available: entry.availableDate
    }) + " " + next);
  }
  const data = {};
  if (sent.length || blocked.length) data.staffReworkMediaReport = { sent, blocked };
  if (recommendations.length) {
    data.staffReworkMediaRecommendationReport = { recommendations };
  }
  state.inbox.push({
    id,
    date: state.currentDate || null,
    unread: true,
    resolved: false,
    type: "board",
    link: "inbox",
    title: recommendations.length
      ? sent.length ? "Media Trainer automation and recommendations report" : "Media Trainer recommendations"
      : recommendationMode ? "Media Trainer schedule report" : "Media Trainer automation report",
    body: lines.join("\n\n"),
    data
  });
}

function playerHasActiveMediaAbsence(state, player) {
  return !!(player && player.absence && player.absence.media &&
    validDate(player.absence.until) && player.absence.until >= state.currentDate);
}

function processMediaOfferPreferences(hub, engine, state) {
  if (!isManager(engine, state)) return;
  const data = addonData(hub, state);
  const trainer = roleEffect(state, "media_trainer");
  if (!trainer) {
    data.mediaRecommendedOfferIds = [];
    data.mediaRecommendationSignature = "";
    return;
  }
  const recommendationMode = data.mediaRecommendSafeOffers;
  const autoAccept = data.mediaAutoAcceptSafeOffers && !recommendationMode;
  if (recommendationMode) data.mediaAutoAcceptSafeOffers = false;
  if (!autoAccept && !recommendationMode) {
    data.mediaRecommendedOfferIds = [];
    data.mediaRecommendationSignature = "";
    return;
  }
  if (autoAccept && typeof engine.acceptMediaOffer !== "function") {
    hub.log("Staff Rework cannot auto-accept media offers: engine hook unavailable.");
    return;
  }
  const pending = (Array.isArray(state.mediaOffers) ? state.mediaOffers : [])
    .filter((offer) => mediaOfferPending(state, offer) && mediaOfferKey(offer) != null);
  if (!pending.length) {
    data.mediaRecommendedOfferIds = [];
    data.mediaRecommendationSignature = "";
    data.mediaScheduleNotifiedOffers = [];
    return;
  }

  const players = userSquad(engine, state);
  const eligiblePlayerIds = new Set(players
    .filter((player) => player && !player.retired)
    .map((player) => String(player.id)));
  const groupedOffers = new Map();
  for (const offer of pending) {
    const playerId = String(offer.pid);
    if (!eligiblePlayerIds.has(playerId)) continue;
    if (!groupedOffers.has(playerId)) groupedOffers.set(playerId, []);
    groupedOffers.get(playerId).push(offer);
  }

  const sent = [];
  const blocked = [];
  const recommendations = [];
  const pendingKeys = new Set(pending.map(mediaOfferKey).filter(Boolean));
  const previouslyNotified = new Set(data.mediaScheduleNotifiedOffers);
  data.mediaScheduleNotifiedOffers = data.mediaScheduleNotifiedOffers
    .filter((key) => pendingKeys.has(key));

  for (const [playerId, offers] of groupedOffers) {
    const player = players.find((item) => String(item.id) === playerId);
    if (!player || playerHasActiveMediaAbsence(state, player) ||
        (validDate(player.mediaFreeOn) && player.mediaFreeOn > state.currentDate)) continue;
    const ranked = offers.map((offer) => ({
      offer,
      schedule: mediaScheduleStatus(engine, state, player, offer)
    })).sort((left, right) =>
      (Number(right.offer.fee) || 0) - (Number(left.offer.fee) || 0) ||
      String(left.offer.expires || "9999-12-31").localeCompare(String(right.offer.expires || "9999-12-31")) ||
      String(left.offer.id).localeCompare(String(right.offer.id)));
    const safeOffer = ranked.find((entry) => entry.schedule.safe);
    if (!safeOffer) {
      if (data.mediaScheduleBlockedReports) {
        const unreported = offers.some((offer) => !previouslyNotified.has(mediaOfferKey(offer)));
        if (unreported) {
          const uniqueConflicts = new Map();
          for (const entry of ranked) {
            for (const conflict of entry.schedule.conflicts) {
              const key = [conflict.name, conflict.date, conflict.uncertain].join("|");
              if (!uniqueConflicts.has(key)) uniqueConflicts.set(key, conflict);
            }
          }
          blocked.push({
            playerId: player.id,
            playerName: player.name || "Player",
            offers,
            conflicts: Array.from(uniqueConflicts.values())
          });
          for (const offer of offers) {
            const key = mediaOfferKey(offer);
            if (key != null && !data.mediaScheduleNotifiedOffers.includes(key)) {
              data.mediaScheduleNotifiedOffers.push(key);
            }
          }
        }
      }
      continue;
    }

    if (recommendationMode) {
      recommendations.push({
        playerId: player.id,
        playerName: player.name || "Player",
        offerId: safeOffer.offer.id,
        offerName: mediaOfferName(safeOffer.offer),
        fee: Number(safeOffer.offer.fee) || 0,
        awayUntil: safeOffer.schedule.awayUntil,
        availableDate: safeOffer.schedule.availableDate,
        nextItem: safeOffer.schedule.nextItem
          ? { name: safeOffer.schedule.nextItem.name, from: safeOffer.schedule.nextItem.from }
          : null
      });
    }
    if (!autoAccept) continue;

    const result = engine.acceptMediaOffer(state, safeOffer.offer.id);
    if (!result || !result.ok) {
      hub.log("Staff Rework could not auto-accept media offer " +
        safeOffer.offer.id + ": " + (result && result.error || "Offer acceptance failed."));
      continue;
    }
    if (data.mediaAutoAcceptReports) {
      const awayUntil = validDate(result.until) ? result.until
        : validDate(player.absence && player.absence.until) ? player.absence.until
          : safeOffer.schedule.awayUntil;
      const availableDate = dateAdd(engine, awayUntil, 1);
      const nextItem = mediaScheduleItems(engine, state, player)
        .filter((item) => !item.uncertain && item.from > awayUntil)
        .sort((left, right) => left.from.localeCompare(right.from))[0];
      sent.push({
        playerId: player.id,
        playerName: player.name || "Player",
        offerId: safeOffer.offer.id,
        offerName: mediaOfferName(safeOffer.offer),
        fee: Number(result.fee == null ? safeOffer.offer.fee : result.fee) || 0,
        awayUntil,
        availableDate,
        nextItem: nextItem ? { name: nextItem.name, date: nextItem.from } : null
      });
    }
  }
  let reportRecommendations = [];
  if (recommendationMode) {
    data.mediaRecommendedOfferIds = recommendations.map((entry) => entry.offerId);
    const signature = recommendations
      .map((entry) => String(entry.playerId) + ":" + String(entry.offerId) + ":" + String(entry.fee))
      .sort()
      .join("|");
    if (signature !== data.mediaRecommendationSignature) {
      data.mediaRecommendationSignature = signature;
      if (signature) reportRecommendations = recommendations;
    }
  } else {
    data.mediaRecommendedOfferIds = [];
    data.mediaRecommendationSignature = "";
  }
  if (sent.length || blocked.length || reportRecommendations.length) {
    appendMediaOfferReport(state, sent, blocked, reportRecommendations, recommendationMode);
  }
}

function processPlaystyleFixture(hub, engine, state, fixture, random) {
  if (!fixture || !fixture.played || fixture.staffReworkPlaystyleProcessed) return;
  const userTeamId = state.userTeamId;
  if (userTeamId == null) return;
  const userTeamKey = String(userTeamId);
  const userIsHome = String(fixture.homeId) === userTeamKey;
  if (!userIsHome && String(fixture.awayId) !== userTeamKey) return;
  const coach = isManager(engine, state) ? roleEffect(state, "playstyle_coach") : null;
  if (!coach || !PLAYSTYLE_IDS.includes(addonData(hub, state).playstyleFocus)) return;

  const focus = addonData(hub, state).playstyleFocus;
  const userWins = Number(userIsHome ? fixture.homeWins : fixture.awayWins) || 0;
  const opponentWins = Number(userIsHome ? fixture.awayWins : fixture.homeWins) || 0;
  const outcome = userWins > opponentWins ? "win" : userWins < opponentWins ? "loss" : "draw";
  const chance = outcome === "win" ? coach.tier.winChance
    : outcome === "loss" ? coach.tier.lossChance : 0;
  const opponentId = userIsHome ? fixture.awayId : fixture.homeId;
  const opponent = typeof engine.teamById === "function" ? engine.teamById(state, opponentId) : null;
  const opponentName = opponent && (opponent.name || opponent.tag) || "opponent";
  const participants = participatingUserPlayers(engine, state, fixture);
  const updates = [];
  const rows = participants.map((player) => {
    const match = playstyleMatch(state, player, focus);
    const current = ratingOf(player);
    const row = {
      playerId: player.id,
      playerName: player.name || "Player",
      match,
      chance,
      ratingGain: coach.tier.ratingGain,
      ratingBefore: current,
      ratingAfter: current,
      developed: false,
      capped: false,
      reason: null
    };
    if (!match) {
      row.reason = "no-match";
      return row;
    }
    if (current == null) {
      row.reason = "rating-unavailable";
      return row;
    }
    if (outcome === "draw") {
      row.reason = "draw-no-roll";
      return row;
    }
    if (Number(random()) >= chance) {
      row.reason = "chance-missed";
      return row;
    }
    const reachable = typeof engine.reachableCeiling === "function"
      ? Number(engine.reachableCeiling(player))
      : Number(player.potential);
    const ceiling = Math.min(99, Number.isFinite(reachable) ? reachable : 99);
    const next = Math.min(ceiling, Number((current + row.ratingGain).toFixed(10)));
    if (next <= current) {
      row.capped = true;
      row.reason = "at-ceiling";
      return row;
    }
    row.ratingAfter = next;
    row.developed = true;
    row.reason = "developed";
    updates.push({ player, rating: next });
    return row;
  });
  const focusName = PLAYSTYLE_OPTIONS.find((style) => style.id === focus).name;
  const userScore = userIsHome
    ? String(fixture.homeWins) + "-" + String(fixture.awayWins)
    : String(fixture.awayWins) + "-" + String(fixture.homeWins);
  const outcomeText = outcome === "win" ? "won" : outcome === "loss" ? "lost" : "drew";
  const lines = rows.map((row) => {
    if (!row.match) return row.playerName + ": no matching playstyle.";
    const matchLabel = row.match === "main" ? "main" : row.match + " playstyle";
    if (row.developed) {
      return row.playerName + " (" + matchLabel + ", " + (row.chance * 100) +
        "% chance): gained +" + formatRating(row.ratingGain) + " rating (" + formatRating(row.ratingBefore) + " to " +
        formatRating(row.ratingAfter) + ").";
    }
    if (row.reason === "draw-no-roll") {
      return row.playerName + " (" + matchLabel + "): no development roll because the series was a draw.";
    }
    if (row.reason === "rating-unavailable") {
      return row.playerName + " (" + matchLabel + "): rating unavailable; no development roll.";
    }
    if (row.capped) return row.playerName + " (" + matchLabel + "): already at the rating ceiling.";
    return row.playerName + " (" + matchLabel + "): development roll did not trigger an increase (" +
      (row.chance * 100) + "% chance).";
  });
  if (!lines.length) lines.push("No participating first-team players were recorded for this series.");
  const body = "Your " + focusName + " Playstyle Coach reviewed the " + outcomeText +
    " series against " + opponentName + " (" + userScore + ").\n\n" + lines.join("\n");
  appendPlaystyleMail(state, {
    type: isOrglessManagerCareer(engine, state) ? "info" : "board",
    link: "inbox",
    title: "Playstyle Coach development report",
    body,
    data: {
      staffReworkPlaystyleReport: {
        fixtureId: fixture.id == null ? null : fixture.id,
        focus,
        outcome,
        coachTier: coach.member.tier,
        players: rows
      }
    }
  });
  for (const update of updates) {
    update.player.ratingExact = update.rating;
    update.player.rating = Math.floor(update.rating + 1e-9);
  }
  fixture.staffReworkPlaystyleProcessed = true;
}

function processNewPlaystyleFixtures(hub, engine, state, previouslyPlayed, random, extraFixture) {
  const fixtures = (state && Array.isArray(state.fixtures) ? state.fixtures : []).slice();
  if (extraFixture) fixtures.push(extraFixture);
  const seen = new Set();
  for (const fixture of fixtures) {
    if (!fixture || !fixture.played) continue;
    const identity = fixtureIdentity(fixture);
    if (seen.has(identity)) continue;
    seen.add(identity);
    if (!previouslyPlayed.has(identity)) processPlaystyleFixture(hub, engine, state, fixture, random);
  }
}

function charge(engine, state, amount, kind, note) {
  const team = teamFor(engine, state);
  amount = Math.max(0, Math.round(Number(amount) || 0));
  if (!team || !amount) return false;
  team.budget = Math.round((team.budget || 0) - amount);
  recordLedger(engine, state, kind, -amount, note);
  return true;
}

function monthAfter(month) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 7);
}

function processRent(hub, engine, state) {
  const data = addonData(hub, state);
  const currentMonth = String(state.currentDate || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(currentMonth)) return;
  if (!data.rentMonth) {
    data.rentMonth = currentMonth;
    return;
  }
  let dueMonth = monthAfter(data.rentMonth);
  let count = 0;
  while (dueMonth <= currentMonth && count++ < MAX_RENT_MONTHS) {
    const facility = state.facility;
    if (facility && Number(facility.tier) > 0) {
      const base = Math.round((Number(facility.paid) || 0) * RENT_RATE);
      const engineer = roleEffect(state, "engineer");
      const cost = Math.round(base * (1 - (engineer ? engineer.tier.discount : 0)));
      const team = teamFor(engine, state);
      if (team && cost > 0) {
        if ((team.budget || 0) >= cost + (Number(data.rentArrears) || 0)) {
          const total = cost + (Number(data.rentArrears) || 0);
          charge(engine, state, total, "facility", "Facility rent and upkeep");
          data.rentArrears = 0;
          data.rentMissedMonths = 0;
        } else {
          data.rentArrears = (Number(data.rentArrears) || 0) + cost;
          data.rentMissedMonths = (Number(data.rentMissedMonths) || 0) + 1;
          if (data.rentMissedMonths >= 3) {
            state.facility = null;
            data.rentArrears = 0;
            data.rentMissedMonths = 0;
            data.facilityBanUntil = dateAdd(engine, state.currentDate, 180);
          }
        }
      }
    }
    data.rentMonth = dueMonth;
    dueMonth = monthAfter(dueMonth);
  }
}

function processWages(hub, engine, state) {
  const data = addonData(hub, state);
  if (!data.wagePaidTo) {
    data.wagePaidTo = state.currentDate;
    return;
  }
  let paidTo = data.wagePaidTo;
  let count = 0;
  while (dateDistance(engine, paidTo, state.currentDate) >= 7 && count++ < MAX_WAGE_WEEKS) {
    paidTo = dateAdd(engine, paidTo, 7);
    if (isRealism(engine, state)) continue;
    for (const member of staffFor(state)) {
      if (!member || !ROLES[member.role]) continue;
      charge(engine, state, member.wage, "wages", "Staff Rework wages: " + ROLES[member.role].name);
    }
  }
  data.wagePaidTo = paidTo;
}

function fillTrainingSlots(hub, engine, state, rand) {
  if (typeof engine.trainingPlan !== "function" || typeof engine.trainableIds !== "function" ||
      typeof engine.setTrainingSlot !== "function" || typeof engine.playerById !== "function") return;
  const data = addonData(hub, state);
  const plan = engine.trainingPlan(state);
  const trainable = engine.trainableIds(state);
  const held = typeof engine.trainingHeld === "function" ? engine.trainingHeld(state) || {} : {};
  const candidates = trainable.filter((id) => !data.skipCapped || !held[id])
    .map((id) => engine.playerById(state, id)).filter(Boolean)
    .sort((a, b) => {
      const roomA = Number(a.potential || a.rating || 0) - Number(a.ratingExact == null ? a.rating : a.ratingExact);
      const roomB = Number(b.potential || b.rating || 0) - Number(b.ratingExact == null ? b.rating : b.ratingExact);
      return roomB - roomA || (Number(a.age) || 99) - (Number(b.age) || 99);
    });
  if (!candidates.length) return;
  const random = typeof rand === "function" ? rand : Math.random;
  for (let i = 0; i < plan.length; i++) {
    let playerId;
    if (data.trainingStrategy === "focus-repeat") {
      playerId = candidates[0].id;
    } else if (data.trainingStrategy === "focus-varied") {
      playerId = candidates[i % candidates.length].id;
    } else {
      const sample = Number(random());
      const index = Number.isFinite(sample)
        ? Math.max(0, Math.min(candidates.length - 1, Math.floor(sample * candidates.length)))
        : 0;
      playerId = candidates[index].id;
    }
    engine.setTrainingSlot(state, i, playerId, rand);
  }
}

function runAutoTraining(hub, engine, state, rand) {
  restoreOrglessStaff(hub, engine, state);
  const coach = roleEffect(state, "assistant_coach");
  const data = addonData(hub, state);
  if (!coach || !coach.tier.auto || !data.autoTrainEnabled ||
      typeof engine.trainingReady !== "function" || !engine.trainingReady(state)) return;
  if (tierRank(coach.member.tier) >= 1 && data.autoFill) {
    fillTrainingSlots(hub, engine, state, rand);
  }
  const plan = typeof engine.trainingPlan === "function" ? engine.trainingPlan(state) : [];
  if (!plan.some((slot) => slot && slot.pid != null)) return;
  engine.runTraining(state, rand);
}

function adjustReportAccuracy(engine, state, jobsBefore) {
  if (!state.scouts || !Array.isArray(state.scouts.jobs) || !state.scouts.reports) return;
  const active = new Set(state.scouts.jobs.map((job) => job && job.playerId));
  for (const job of jobsBefore) {
    if (active.has(job.playerId)) continue;
    const report = state.scouts.reports[job.playerId];
    const member = staffFor(state).find((staff) => staff && staff.id === job.scoutId);
    const role = roleEffect(state, "scout");
    const tier = member ? TIER_ORDER[tierRank(member.tier)] : role && role.member.tier || "bad";
    const spread = ROLES.scout.tiers[tier].spread;
    const player = typeof engine.playerById === "function" ? engine.playerById(state, job.playerId) : null;
    if (!report || !player || spread >= 3 || typeof engine.reachableCeiling !== "function") continue;
    const ceiling = engine.reachableCeiling(player);
    report.potLo = clamp(Math.round(ceiling - spread), 40, 99);
    report.potHi = clamp(Math.round(ceiling + spread), report.potLo, 99);
  }
}

function captureMorale(engine, state) {
  return new Map(userSquad(engine, state).map((player) => [player.id, Number(player.morale == null ? 70 : player.morale)]));
}

function applyMoraleCoach(engine, state, before) {
  const coach = roleEffect(state, "mental_coach");
  if (!coach) return;
  for (const player of userSquad(engine, state)) {
    const old = before.get(player.id);
    if (old == null) continue;
    const current = Number(player.morale == null ? 70 : player.morale);
    if (current < old) player.morale = clamp(current + (old - current) * coach.tier.ego, 0, 100);
    else if (current > old) player.morale = clamp(current + (current - old) * coach.tier.morale, 0, 100);
  }
}

function mitigateAbsence(engine, state, before) {
  const physio = roleEffect(state, "physio");
  if (!physio) return;
  for (const player of userSquad(engine, state)) {
    const absence = player.absence;
    if (!absence || !absence.until) continue;
    const oldUntil = before.get(player.id);
    if (oldUntil === absence.until) continue;
    const days = Math.max(1, dateDistance(engine, state.currentDate, absence.until));
    const shortened = Math.min(days - 1, Math.floor(days * physio.tier.recovery));
    if (shortened < 1) continue;
    absence.until = dateAdd(engine, absence.until, -shortened);
    if (Number.isFinite(absence.days)) absence.days = Math.max(1, absence.days - shortened);
  }
}

function beforeAbsences(engine, state) {
  return new Map(userSquad(engine, state).map((player) => [player.id, player.absence && player.absence.until || null]));
}

function install(hub) {
  const engine = hub.engine;
  const required = ["generateLeague", "advance", "startScouting", "trainingReady", "trainingDaysLeft",
    "trainingGain", "runTraining", "trainingPlan", "trainableIds", "setTrainingSlot",
    "teamById", "playerById", "facilityUpgradeCost", "facilityBoard", "buyFacility"];
  const missing = required.filter((name) => typeof engine[name] !== "function");
  if (missing.length) throw new Error("Staff Rework requires beta.35 engine hooks: " + missing.join(", "));
  const loanController = loanSystem.install(hub, engine);

  function wrap(name, handler, requiredHook) {
    const original = engine[name];
    if (typeof original !== "function") {
      if (requiredHook) throw new Error("Staff Rework requires beta.35 engine hook: " + name);
      hub.log("Staff Rework: optional beta.35 hook unavailable: " + name);
      return null;
    }
    engine[name] = function () {
      return handler.call(this, original, arguments);
    };
    return original;
  }

  function replaceLeague(name, handler) {
    if (typeof hub.get !== "function" || typeof hub.replace !== "function") {
      throw new Error("Staff Rework requires the Hub internal-function API to patch " + name + ".");
    }
    if (typeof hub.get("league", name) !== "function") {
      throw new Error("Staff Rework requires beta.35 league function: " + name);
    }
    const result = hub.replace("league", name, (original) => {
      if (typeof original !== "function") {
        throw new Error("Staff Rework could not wrap beta.35 league function: " + name);
      }
      return function () {
        return handler.call(this, original, arguments);
      };
    });
    if (result === false) throw new Error("Staff Rework failed to install beta.35 league hook: " + name);
  }

  function replaceOptionalLeague(name, handler) {
    if (typeof hub.get !== "function" || typeof hub.replace !== "function" ||
        typeof hub.get("league", name) !== "function") {
      hub.log("Staff Rework: optional beta.35 league hook unavailable: " + name);
      return false;
    }
    const result = hub.replace("league", name, (original) => {
      if (typeof original !== "function") {
        throw new Error("Staff Rework could not wrap beta.35 league function: " + name);
      }
      return function () {
        return handler.call(this, original, arguments);
      };
    });
    if (result === false) hub.log("Staff Rework: failed to install optional league hook: " + name);
    return result !== false;
  }

  replaceOptionalLeague("contractInfo", function (original, args) {
    const result = original.apply(this, args);
    const state = args[0];
    if (!result || result.error || !isManager(engine, state) ||
        !financialDirectorFor(state)) return result;
    const requested = Number(result.demand);
    if (!Number.isFinite(requested)) return result;
    const demand = reduceNegotiatedWage(engine, state, requested);
    return demand === requested ? result : Object.assign({}, result, { demand });
  });

  replaceOptionalLeague("creatorDemand", function (original, args) {
    const requested = original.apply(this, args);
    const state = args[0];
    if (!isManager(engine, state)) return requested;
    const discount = financialDirectorDiscount(state);
    const amount = Number(requested);
    if (!discount || !Number.isFinite(amount) || amount <= 0) return requested;
    return Math.max(1, Math.round(amount * (1 - discount)));
  });

  replaceOptionalLeague("attemptContract", function (original, args) {
    const result = original.apply(this, args);
    if (result && result.ok) recalculateFinances(hub, engine, args[0], false);
    return result;
  });

  replaceOptionalLeague("pushLedger", function (original, args) {
    const result = original.apply(this, args);
    try {
      recordFinancialTransaction(hub, engine, args[0], args[1], args[2], args[3],
        args[0] && args[0].currentDate);
    } catch (error) {
      hub.log("Staff Rework financial ledger tracking failed: " + error.message);
    }
    return result;
  });

  replaceOptionalLeague("setTransferBudget", function (original, args) {
    const state = args[0];
    const before = teamFor(engine, state);
    const oldTransfer = Number(before && before.budget);
    const oldWage = Number(before && before.wageBudget);
    const result = original.apply(this, args);
    const after = teamFor(engine, state);
    const changed = after && (Number(after.budget) !== oldTransfer ||
      Number(after.wageBudget) !== oldWage);
    if (result !== false && !(result && result.ok === false) && changed &&
        !autoApplyingFinancialBudget && isManager(engine, state) && financialDirectorFor(state)) {
      const data = addonData(hub, state);
      if (data.autoManageFinances) {
        data.lastFinancialAutoManageSignature = financeSignature(engine, state, after) +
          "|" + data.autoManagePolicy;
      }
    }
    return result;
  });

  replaceOptionalLeague("completeTransfer", function (original, args) {
    const result = original.apply(this, args);
    if (result !== false && !(result && result.ok === false)) {
      recalculateFinances(hub, engine, args[0], false);
    }
    return result;
  });

  if (typeof engine.staffReworkFinanceChanged !== "function") {
    engine.staffReworkFinanceChanged = function (state) {
      recalculateFinances(hub, engine, state, false);
    };
  }
  if (typeof engine.staffReworkRecordFinancialTransaction !== "function") {
    engine.staffReworkRecordFinancialTransaction = function (state, kind, amount, note, date) {
      recordFinancialTransaction(hub, engine, state, kind, amount, note, date);
    };
  }

  const baseFacilityCost = engine.facilityUpgradeCost;
  clubBusinessCompat.install(hub, engine, {
    isManager: (state) => isManager(engine, state),
    teamFor: (state) => teamFor(engine, state),
    engineerDiscount: (state) => {
      const engineer = roleEffect(state, "engineer");
      return engineer ? engineer.tier.discount : 0;
    },
    mediaBonus: (state) => {
      const trainer = roleEffect(state, "media_trainer");
      return trainer ? trainer.tier.followers : 0;
    },
    dateAdd: (date, days) => dateAdd(engine, date, days),
    dateDistance: (from, to) => dateDistance(engine, from, to)
  });

  wrap("seedStaff", function (original, args) {
    const state = args[0];
    if (state && isManager(engine, state) &&
        typeof hub.has === "function" && hub.has(state, "staff-rework")) {
      staffFor(state);
      return;
    }
    return original.apply(this, args);
  });

  wrap("generateLeague", function (original, args) {
    const state = original.apply(this, args);
    if (state && isManager(engine, state) && state.currentDate === state.startDate) {
      state.staff = [];
      addonData(hub, state);
    }
    return state;
  }, true);

  wrap("runTraining", function (original, args) {
    const state = args[0];
    restoreOrglessStaff(hub, engine, state);
    const coach = isManager(engine, state) ? roleEffect(state, "assistant_coach") : null;
    const oldLastDate = state && state.training ? state.training.lastDate : null;
    const baseCooldown = Number(engine.TRAIN_COOLDOWN_DAYS) || 7;
    const effective = coach ? effectiveCooldown(engine, state) : baseCooldown;
    if (coach && state.training && oldLastDate && dateDistance(engine, oldLastDate, state.currentDate) >= effective &&
        dateDistance(engine, oldLastDate, state.currentDate) < baseCooldown) {
      state.training.lastDate = dateAdd(engine, state.currentDate, -baseCooldown);
    }
    const plan = isManager(engine, state) && typeof engine.trainingPlan === "function"
      ? engine.trainingPlan(state).filter((slot) => slot && slot.pid != null)
      : [];
    const before = new Map(plan.map((slot) => {
      const player = typeof engine.playerById === "function" ? engine.playerById(state, slot.pid) : null;
      return player ? [player.id, Number(player.ratingExact == null ? player.rating : player.ratingExact)] : [slot.pid, null];
    }));
    let result;
    try {
      result = original.apply(this, args);
    } catch (error) {
      if (state && state.training) state.training.lastDate = oldLastDate;
      throw error;
    }
    if ((!result || !result.ok) && state && state.training) state.training.lastDate = oldLastDate;
    if (!result || !result.ok || !coach) return result;
    for (const slot of plan) {
      const player = typeof engine.playerById === "function" ? engine.playerById(state, slot.pid) : null;
      const oldRating = before.get(slot.pid);
      if (!player || oldRating == null) continue;
      const current = Number(player.ratingExact == null ? player.rating : player.ratingExact);
      const gained = Math.max(0, current - oldRating);
      if (!gained) continue;
      const reachable = typeof engine.reachableCeiling === "function" ? Number(engine.reachableCeiling(player)) : NaN;
      const ceiling = Number.isFinite(reachable)
        ? reachable
        : Number(player.potential || player.rating || current);
      const boosted = Math.min(ceiling, current + gained * coach.tier.gain);
      if (player.ratingExact != null) player.ratingExact = boosted;
      player.rating = Math.floor(boosted + 1e-9);
    }
    return result;
  }, true);

  wrap("startScouting", function (original, args) {
    const state = args[0];
    const scouts = state ? memberList(state, "scout") : [];
    const assignedToAcademy = isManager(engine, state) && typeof engine.isYouthAcademyScoutAssigned === "function"
      ? new Set(scouts.filter((scout) => engine.isYouthAcademyScoutAssigned(state, scout.id))
        .map((scout) => scout.id))
      : new Set();
    const availableScouts = scouts.filter((scout) => !assignedToAcademy.has(scout.id));
    if (isManager(engine, state) && !availableScouts.length) {
      if (scouts.length) return { ok: false, error: "All hired Scouts are assigned to the Youth Academy." };
      return { ok: false, error: "Hire a scout before starting a scouting job." };
    }
    const before = new Set((state && state.scouts && state.scouts.jobs || []).filter(Boolean));
    const originalStaff = state && state.staff;
    let result;
    if (assignedToAcademy.size && Array.isArray(originalStaff)) {
      state.staff = originalStaff.filter((member) => !member || !assignedToAcademy.has(member.id));
    }
    try {
      result = original.apply(this, args);
    } finally {
      if (state && Array.isArray(originalStaff)) state.staff = originalStaff;
    }
    if (!result || !result.ok || !state.scouts || !Array.isArray(state.scouts.jobs)) return result;
    const job = state.scouts.jobs.find((item) => item && !before.has(item));
    if (!job || !job.startDate || !job.endDate) return result;
    const scout = staffFor(state).find((member) => member && member.id === job.scoutId);
    const tier = scout && ROLES.scout.tiers[TIER_ORDER[tierRank(scout.tier)]];
    if (tier && tier.speed > 1) {
      const duration = Math.max(1, dateDistance(engine, job.startDate, job.endDate));
      const days = Math.max(2, Math.ceil(duration / tier.speed));
      job.endDate = dateAdd(engine, job.startDate, days);
      result.days = days;
    }
    return result;
  }, false);

  wrap("trainingReady", function (original, args) {
    const state = args[0];
    if (!isManager(engine, state) || !roleEffect(state, "assistant_coach") || !state.training || !state.training.lastDate) {
      return original.apply(this, args);
    }
    return dateDistance(engine, state.training.lastDate, state.currentDate) >= effectiveCooldown(engine, state);
  }, true);

  wrap("trainingDaysLeft", function (original, args) {
    const state = args[0];
    if (!isManager(engine, state) || !roleEffect(state, "assistant_coach") || !state.training || !state.training.lastDate) {
      return original.apply(this, args);
    }
    return Math.max(0, effectiveCooldown(engine, state) - dateDistance(engine, state.training.lastDate, state.currentDate));
  }, true);

  wrap("trainingGain", function (original, args) {
    const result = original.apply(this, args);
    const state = args[0];
    const coach = isManager(engine, state) ? roleEffect(state, "assistant_coach") : null;
    if (!coach || !result || typeof result !== "object") return result;
    const boosted = Object.assign({}, result);
    for (const id of Object.keys(boosted)) boosted[id] *= 1 + coach.tier.gain;
    return boosted;
  }, true);

  wrap("startNextSeason", function (original, args) {
    const state = args[0];
    const before = new Map(userSquad(engine, state).map((player) => [
      player.id,
      { age: Number(player.age) || 0, rating: Number(player.ratingExact == null ? player.rating : player.ratingExact) }
    ]));
    const result = original.apply(this, args);
    const coach = isManager(engine, state) ? roleEffect(state, "youth_coach") : null;
    if (coach) {
      for (const player of userSquad(engine, state)) {
        const old = before.get(player.id);
        const current = Number(player.ratingExact == null ? player.rating : player.ratingExact);
        if (old && old.age >= 24 && current < old.rating) {
          const restored = (old.rating - current) * coach.tier.decay;
          if (player.ratingExact != null) player.ratingExact += restored;
          player.rating = Math.floor((player.ratingExact == null ? current : player.ratingExact) + 1e-9);
        }
      }
    }
    return result;
  }, false);

  replaceLeague("reachableCeiling", function (original, args) {
    const player = args[0];
    const state = hub.state();
    const ceiling = original.apply(this, args);
    const coach = state && isManager(engine, state) && roleEffect(state, "youth_coach");
    if (!coach || !player || Number(player.youthAcademyCoachBonusApplied) > 0 ||
        player.teamId !== state.userTeamId || (Number(player.age) || 99) > 22) return ceiling;
    return Math.min(99, Number(ceiling) + coach.tier.potential);
  });

  replaceLeague("applyFormLoss", function (original, args) {
    const state = args[0];
    const player = args[1];
    const coach = isManager(engine, state) &&
      player && String(player.teamId) === String(state.userTeamId)
      ? roleEffect(state, "mental_coach")
      : null;
    if (!coach || !Number.isFinite(Number(player.form))) {
      return original.apply(this, args);
    }

    const facilityTier = Number(state.facility && state.facility.tier) || 0;
    const facility = facilityTier > 0 && Array.isArray(engine.FACILITIES)
      ? engine.FACILITIES[facilityTier - 1]
      : null;
    if (facilityTier > 0 && (!facility || !Number.isFinite(Number(facility.loss)))) {
      return original.apply(this, args);
    }

    const baseLoss = facility ? Number(facility.loss) : 1;
    const floor = facility && Number.isFinite(Number(facility.floor))
      ? Number(facility.floor)
      : -5;
    const carry = Number(player.formLossCarry);
    player.formLossCarry = (Number.isFinite(carry) ? carry : 0) +
      baseLoss * (1 - coach.tier.formLoss);
    while (player.formLossCarry >= 1 - 1e-9) {
      player.formLossCarry -= 1;
      player.form = clamp(player.form - 1, -5, 5);
    }
    if (player.form < floor) player.form = floor;
  });

  function protectChat(original, args) {
    const state = args[0];
    const player = typeof engine.playerById === "function" && state ? engine.playerById(state, args[1]) : null;
    const before = player ? Number(player.morale == null ? 70 : player.morale) : null;
    const result = original.apply(this, args);
    const coach = isManager(engine, state) ? roleEffect(state, "mental_coach") : null;
    if (player && before != null && coach) {
      const after = Number(player.morale == null ? 70 : player.morale);
      if (after < before) player.morale = clamp(after + (before - after) * coach.tier.chat, 0, 100);
    }
    return result;
  }
  wrap("chatReply", protectChat, false);
  wrap("refusePlayer", protectChat, false);

  replaceLeague("sponsorIncome", function (original, args) {
    const result = original.apply(this, args);
    const state = args[0];
    const team = args[1];
    const trainer = isManager(engine, state) ? roleEffect(state, "media_trainer") : null;
    return trainer && team && team.id === state.userTeamId && Number.isFinite(result)
      ? Math.round(result * (1 + trainer.tier.sponsor))
      : result;
  });

  replaceLeague("bumpFollowers", function (original, args) {
    const state = args[0];
    const target = args[1];
    const before = target && Number(target.followers) || 0;
    const result = original.apply(this, args);
    const trainer = isManager(engine, state) ? roleEffect(state, "media_trainer") : null;
    if (!trainer || !target || (target.id !== state.userTeamId && target.teamId !== state.userTeamId)) return result;
    const gained = Math.max(0, Number(target.followers) - before);
    const extra = Math.round(gained * trainer.tier.followers);
    target.followers = before + gained + extra;
    return (Number(result) || gained) + extra;
  });

  wrap("acceptMediaOffer", function (original, args) {
    const state = args[0];
    const offer = (state && state.mediaOffers || []).find((item) => item && item.id === args[1]);
    const player = offer && typeof engine.playerById === "function" ? engine.playerById(state, offer.pid) : null;
    const moraleBefore = player ? Number(player.morale == null ? 70 : player.morale) : null;
    const result = original.apply(this, args);
    const manager = isManager(engine, state);
    const trainer = manager ? roleEffect(state, "media_trainer") : null;
    if (result && result.ok && trainer && player && player.mediaFreeOn && result.until) {
      const restDays = Math.max(1, dateDistance(engine, result.until, player.mediaFreeOn));
      const shortened = Math.min(restDays - 1, trainer.tier.cooldownDays);
      if (shortened > 0) player.mediaFreeOn = dateAdd(engine, player.mediaFreeOn, -shortened);
    }
    const mentalCoach = manager ? roleEffect(state, "mental_coach") : null;
    if (result && result.ok && mentalCoach && player && moraleBefore != null) {
      const currentMorale = Number(player.morale == null ? 70 : player.morale);
      if (currentMorale < moraleBefore) {
        player.morale = clamp(
          currentMorale + (moraleBefore - currentMorale) * mentalCoach.tier.chat,
          0,
          100
        );
      }
    }
    return result;
  }, false);

  wrap("facilityUpgradeCost", function (original, args) {
    const result = original.apply(this, args);
    const state = args[0];
    const engineer = isManager(engine, state) ? roleEffect(state, "engineer") : null;
    return engineer && Number.isFinite(result) ? Math.round(result * (1 - engineer.tier.discount)) : result;
  }, true);

  wrap("facilityBoard", function (original, args) {
    const board = original.apply(this, args);
    const state = args[0];
    if (!isManager(engine, state) || !board) return board;
    const engineer = roleEffect(state, "engineer");
    const discount = engineer ? engineer.tier.discount : 0;
    if (Array.isArray(board.list)) {
      for (const item of board.list) {
        if (engineer && Number.isFinite(item.cost)) item.cost = Math.round(item.cost * (1 - discount));
        if (Number.isFinite(item.price)) item.upkeep = Math.round(item.price * RENT_RATE * (1 - discount));
      }
    }
    const facility = state.facility;
    board.upkeep = facility && facility.tier > 0
      ? Math.round((Number(facility.paid) || 0) * RENT_RATE * (1 - discount))
      : 0;
    board.upkeepRate = RENT_RATE * (1 - discount);
    return board;
  }, true);

  wrap("buyFacility", function (original, args) {
    const state = args[0];
    const tier = args[1];
    const data = addonData(hub, state);
    if (data.facilityBanUntil && dateDistance(engine, state.currentDate, data.facilityBanUntil) > 0) {
      return { ok: false, error: "Facility access is suspended until " + data.facilityBanUntil + "." };
    }
    const engineer = isManager(engine, state) ? roleEffect(state, "engineer") : null;
    if (!engineer || typeof baseFacilityCost !== "function") return original.apply(this, args);
    const team = teamFor(engine, state);
    if (!team) return original.apply(this, args);
    const baseCost = baseFacilityCost.call(this, state, tier);
    if (!Number.isFinite(baseCost)) return original.apply(this, args);
    const discount = Math.max(0, baseCost - Math.round(baseCost * (1 - engineer.tier.discount)));
    const oldBudget = Number(team.budget) || 0;
    const ledgerLength = Array.isArray(state.ledger) ? state.ledger.length : 0;
    team.budget = oldBudget + discount;
    let result;
    try {
      result = original.apply(this, args);
    } catch (error) {
      team.budget = oldBudget;
      throw error;
    }
    if (!result || !result.ok) {
      team.budget = oldBudget;
      return result;
    }
    const entries = state.ledger || [];
    if (entries.length > ledgerLength) {
      const entry = entries[entries.length - 1];
      if (entry && entry.kind === "facility" && entry.amount < 0) entry.amount += discount;
    }
    result.cost = baseCost - discount;
    return result;
  }, true);

  function wrapAbsenceHook(name) {
    const handler = function (original, args) {
      const state = args[0];
      restoreOrglessStaff(hub, engine, state);
      const before = state ? beforeAbsences(engine, state) : new Map();
      const moraleBefore = state ? captureMorale(engine, state) : new Map();
      const fixture = args[1];
      const previouslyPlayed = snapshotPlayedFixtures(state, fixture);
      const randomIndex = name === "applyUserResult" ? 3 : 2;
      const random = typeof args[randomIndex] === "function" ? args[randomIndex] : Math.random;
      const result = original.apply(this, args);
      if (isManager(engine, state)) {
        restoreOrglessStaff(hub, engine, state);
        processNewPlaystyleFixtures(hub, engine, state, previouslyPlayed, random, fixture);
        mitigateAbsence(engine, state, before);
        applyMoraleCoach(engine, state, moraleBefore);
      }
      return result;
    };
    if (typeof hub.get === "function" && typeof hub.replace === "function" &&
        typeof hub.get("league", name) === "function") {
      replaceLeague(name, function (original, args) {
        const state = args[0];
        const fixture = args[1];
        const previouslyPlayed = snapshotPlayedFixtures(state, fixture);
        const randomIndex = name === "applyUserResult" ? 3 : 2;
        const random = typeof args[randomIndex] === "function" ? args[randomIndex] : Math.random;
        const result = original.apply(this, args);
        if (isManager(engine, state)) {
          restoreOrglessStaff(hub, engine, state);
          processNewPlaystyleFixtures(hub, engine, state, previouslyPlayed, random, fixture);
        }
        return result;
      });
    }
    wrap(name, handler, false);
  }
  wrapAbsenceHook("applyUserResult");
  wrapAbsenceHook("simulateFixture");
  wrapAbsenceHook("simulateNextGame");

  for (const name of ["nextUserSeries", "progressEvents"]) {
    wrap(name, function (original, args) {
      const state = args[0];
      if (!isManager(engine, state)) return original.apply(this, args);
      restoreOrglessStaff(hub, engine, state);
      const previouslyPlayed = snapshotPlayedFixtures(state);
      const random = typeof args[1] === "function" ? args[1] : Math.random;
      const fixtureId = name === "nextUserSeries" ? args[2] : null;
      const fixtureBefore = fixtureId == null
        ? null
        : (Array.isArray(state.fixtures) ? state.fixtures : [])
          .find((item) => item && String(item.id) === String(fixtureId));
      const result = original.apply(this, args);
      restoreOrglessStaff(hub, engine, state);
      processNewPlaystyleFixtures(hub, engine, state, previouslyPlayed, random);
      if (name === "nextUserSeries" && fixtureId != null) {
        const fixture = (Array.isArray(state.fixtures) ? state.fixtures : [])
          .find((item) => item && String(item.id) === String(fixtureId)) || fixtureBefore;
        if (fixture && fixture.played) processPlaystyleFixture(hub, engine, state, fixture, random);
      }
      return result;
    }, false);
  }

  wrap("advance", function (original, args) {
    const state = args[0];
    if (!isManager(engine, state)) return original.apply(this, args);
    restoreOrglessStaff(hub, engine, state);
    const previouslyPlayed = snapshotPlayedFixtures(state);
    const random = typeof args[1] === "function" ? args[1] : Math.random;
    const moraleBefore = captureMorale(engine, state);
    const absencesBefore = beforeAbsences(engine, state);
    const jobsBefore = (state.scouts && state.scouts.jobs || []).map((job) => ({
      id: job && job.id,
      playerId: job && job.playerId,
      scoutId: job && job.scoutId
    }));
    runAutoTraining(hub, engine, state, random);
    const result = original.apply(this, args);
    restoreOrglessStaff(hub, engine, state);
    processNewPlaystyleFixtures(hub, engine, state, previouslyPlayed, random);
    applyMoraleCoach(engine, state, moraleBefore);
    processMediaOfferPreferences(hub, engine, state);
    mitigateAbsence(engine, state, absencesBefore);
    adjustReportAccuracy(engine, state, jobsBefore);
    processRent(hub, engine, state);
    processWages(hub, engine, state);
    runAutoTraining(hub, engine, state, random);
    persistOrglessStaff(hub, engine, state);
    syncFinancialPreferences(hub, engine, state);
    processFinancialReportMonth(hub, engine, state);
    recalculateFinances(hub, engine, state, false);
    return result;
  }, true);

  hub.onSnapshot((snapshot, state) => {
    if (state && isManager(engine, state)) {
      if (snapshot && snapshot.playstyles && typeof snapshot.playstyles === "object") {
        PLAYSTYLE_CACHE.set(state, snapshot.playstyles);
      }
      patchFinanceStaffRows(snapshot, state);
      snapshot.staffRework = reportFor(hub, state, engine);
    }
  });

  hub.action("staff", (command, state) => {
    restoreOrglessStaff(hub, engine, state);
    command = command || {};
    let result;
    result = loanController.handle(state, command);
    if (result === null && command.op === "hire") result = hire(hub, engine, state, command);
    else if (result === null && command.op === "fire") result = fire(engine, state, command.id, hub);
    else if (result === null && command.op === "playstyle-focus") {
      if (!isManager(engine, state)) result = { ok: false, error: "Staff management is only available in Manager Career." };
      else if (!roleEffect(state, "playstyle_coach")) result = { ok: false, error: "Hire a Playstyle Coach before choosing a focus." };
      else if (!PLAYSTYLE_IDS.includes(command.focus)) result = { ok: false, error: "Invalid playstyle focus." };
      else {
        addonData(hub, state).playstyleFocus = command.focus;
        result = { ok: true };
      }
    } else if (result === null && command.op === "settings") {
      const invalidStrategy = Object.prototype.hasOwnProperty.call(command, "trainingStrategy") &&
        !TRAINING_STRATEGIES.includes(command.trainingStrategy);
      const invalidMediaSetting = MEDIA_OFFER_SETTING_KEYS.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key) && typeof command[key] !== "boolean");
      const financialSettingKeys = ["autoManageFinances", "sendMonthlyExpenseReport"];
      const invalidFinancialSetting = financialSettingKeys.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key) && typeof command[key] !== "boolean") ||
        (Object.prototype.hasOwnProperty.call(command, "autoManagePolicy") &&
          !FINANCIAL_POLICY_KEYS.includes(command.autoManagePolicy));
      const editsFinancialSettings = financialSettingKeys.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key)) ||
        Object.prototype.hasOwnProperty.call(command, "autoManagePolicy");
      const editsMediaSettings = MEDIA_OFFER_SETTING_KEYS.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key));
      const requestsFinancialFeature = command.autoManageFinances === true ||
        command.sendMonthlyExpenseReport === true ||
        Object.prototype.hasOwnProperty.call(command, "autoManagePolicy");
      const coach = roleEffect(state, "assistant_coach");
      const coachTier = coach ? tierRank(coach.member.tier) : -1;
      if (invalidStrategy) {
        result = { ok: false, error: "Invalid training slot strategy." };
      } else if (invalidMediaSetting) {
        result = { ok: false, error: "Media offer preferences must be enabled or disabled." };
      } else if (invalidFinancialSetting) {
        result = { ok: false, error: "Financial preferences contain an invalid value." };
      } else if (editsMediaSettings && !roleEffect(state, "media_trainer")) {
        result = { ok: false, error: "Hire a Media Trainer to edit media offer preferences." };
      } else if (editsFinancialSettings && requestsFinancialFeature &&
          !financialDirectorFor(state)) {
        result = { ok: false, error: "Hire a Financial Director to edit financial preferences." };
      } else if (typeof command.autoTrainEnabled === "boolean" && coachTier < 0) {
        result = { ok: false, error: "Hire an Assistant Coach to unlock Auto-Train." };
      } else if ((typeof command.autoFill === "boolean" || typeof command.skipCapped === "boolean") &&
          coachTier < 1) {
        result = { ok: false, error: "A Tier II Assistant Coach is required to edit Auto-Fill and skip-ceiling preferences." };
      } else if (Object.prototype.hasOwnProperty.call(command, "trainingStrategy") && coachTier < 2) {
        result = { ok: false, error: "A Tier III Assistant Coach is required to edit the training slot strategy." };
      } else {
        const data = addonData(hub, state);
        if (typeof command.autoTrainEnabled === "boolean") data.autoTrainEnabled = command.autoTrainEnabled;
        if (typeof command.autoFill === "boolean") data.autoFill = command.autoFill;
        if (typeof command.skipCapped === "boolean") data.skipCapped = command.skipCapped;
        if (typeof command.trainingStrategy === "string") data.trainingStrategy = command.trainingStrategy;
        for (const key of MEDIA_OFFER_SETTING_KEYS) {
          if (typeof command[key] === "boolean") data[key] = command[key];
        }
        const wasAutoManaging = data.autoManageFinances;
        const wasReporting = data.sendMonthlyExpenseReport;
        const oldPolicy = data.autoManagePolicy;
        if (typeof command.autoManageFinances === "boolean") {
          data.autoManageFinances = command.autoManageFinances;
        }
        if (typeof command.sendMonthlyExpenseReport === "boolean") {
          data.sendMonthlyExpenseReport = command.sendMonthlyExpenseReport;
        }
        if (Object.prototype.hasOwnProperty.call(command, "autoManagePolicy")) {
          data.autoManagePolicy = command.autoManagePolicy;
        }
        if (data.sendMonthlyExpenseReport && !wasReporting) {
          startFinancialReport(hub, engine, state);
        } else if (!data.sendMonthlyExpenseReport) {
          delete data.financialReport;
        }
        if (!data.autoManageFinances) delete data.lastFinancialAutoManageSignature;
        if (data.autoManageFinances &&
            (!wasAutoManaging || oldPolicy !== data.autoManagePolicy)) {
          recalculateFinances(hub, engine, state, true);
        }
        if (command.mediaRecommendSafeOffers === true) {
          data.mediaAutoAcceptSafeOffers = false;
        } else if (command.mediaAutoAcceptSafeOffers === true) {
          data.mediaRecommendSafeOffers = false;
        }
        if (!data.mediaRecommendSafeOffers) {
          data.mediaRecommendedOfferIds = [];
          data.mediaRecommendationSignature = "";
        }
        result = { ok: true };
      }
    } else if (result === null && command.op === "pay-rent") {
      const data = addonData(hub, state);
      const team = teamFor(engine, state);
      const due = Number(data.rentArrears) || 0;
      if (!team || !due || (team.budget || 0) < due) result = { ok: false, error: "The club cannot cover the outstanding rent." };
      else {
        charge(engine, state, due, "facility", "Outstanding facility rent");
        data.rentArrears = 0;
        data.rentMissedMonths = 0;
        result = { ok: true };
      }
    } else if (result === null) result = { ok: false, error: "Unknown staff command." };
    persistOrglessStaff(hub, engine, state);
    if (result && result.ok) recalculateFinances(hub, engine, state, false);
    return result.ok ? { staff: result } : { staff: result, save: false };
  });
}

module.exports = {
  ROLES,
  TIER_ORDER,
  addonData,
  hire,
  fire,
  effectiveCooldown,
  reportFor,
  install
};
