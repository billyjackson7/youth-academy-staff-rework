"use strict";

const crypto = require("node:crypto");
const INITIAL_COST = 200000;
const UPGRADE_COSTS = [0, 500000, 1000000];
const LEGACY_INITIAL_COST = 1000000;
const LEGACY_UPGRADE_COSTS = [0, 500000, 350000];
const CAPACITY_BY_TIER = [0, 2, 3, 4];
const ROSTER_MAX = 7;
const REPORTS_PER_SCOUT = 28;
const RENT_RATE = 0.015;
const MAX_RENT_MONTHS = 60;
const STAFF_TIERS = ["bad", "mid", "best"];
const SCOUT_RANGE_WIDTHS = { bad: 30, mid: 20, best: 15 };
const SCOUT_RATING_RANGE_WIDTHS = { bad: 15, mid: 10, best: 5 };
const SCOUT_PROSPECT_COUNTS = { bad: [1, 2], mid: [2, 3], best: [4, 5] };
const YOUTH_COACH_BONUSES = { bad: 1, mid: 2, best: 3 };
const YOUTH_COACH_WEEKLY_GROWTH = {
  bad: { chance: 0.10, amount: 0.5 },
  mid: { chance: 0.20, amount: 0.5 },
  best: { chance: 0.30, amount: 0.5 }
};
const ENGINEER_DISCOUNTS = { bad: 0.05, mid: 0.10, best: 0.20 };
const countryRegions = require("./country-regions");
const STYLE_IDS = ["bruiser", "relentless", "tiki_taka", "anticipate", "technical", "trickster"];
const STYLE_NAMES = {
  bruiser: "Bruiser",
  relentless: "Relentless",
  tiki_taka: "Tiki Taka",
  anticipate: "Anticipate",
  technical: "Technical",
  trickster: "Trickster"
};
const PLAYSTYLE_PROFILES = [
  { botId: "ripple-1.1", botName: "Ripple 1.1", main: "bruiser", plus: true, extra: ["relentless"] },
  { botId: "ripple-1.0", botName: "Ripple 1.0", main: "bruiser", plus: false, extra: [] },
  { botId: "galactus", botName: "GalactusV2", main: "trickster", plus: true, extra: ["technical"] },
  { botId: "fury", botName: "Fury", main: "anticipate", plus: true, extra: ["technical"] },
  { botId: "megabyte", botName: "Megabyte", main: "tiki_taka", plus: false, extra: ["technical"] },
  { botId: "rain", botName: "Rain", main: "tiki_taka", plus: true, extra: [] },
  { botId: "chronos", botName: "ChronosV2", main: "technical", plus: true, extra: ["trickster", "bruiser"] },
  { botId: "dice", botName: "Dice", main: "bruiser", plus: false, extra: [] },
  { botId: "ducky", botName: "Ducky", main: "relentless", plus: true, extra: ["anticipate"] },
  { botId: "seerv6", botName: "SeerV6", main: "tiki_taka", plus: false, extra: [] }
];
const HANDLE_SINGLE = [
  "Poggy", "Zippy", "Waffle", "Noodle", "Pixel", "Boosty", "Bouncy", "Crimsy",
  "Frosty", "Jimbo", "Lunar", "Minty", "Neon", "Oxy", "Snappy", "Turbo", "Yikes",
  "AirFryer", "Bingus", "ChadGod100", "MangoRage", "BeanMachine", "CosmicToast",
  "Doodlebug", "GoblinMode", "LagWizard", "MochiMVP", "NachoBoost", "PanicPanda",
  "QuietQuokka", "SofaStriker", "WompWomp", "YeetFleet"
];
const HANDLE_PREFIX = [
  "Chad", "Jim", "Pog", "Boost", "Crim", "Frost", "Lunar", "Neon", "Pixel",
  "Rocket", "Spicy", "Turbo", "Waffle", "Zoom", "Aqua", "Banana", "Bingus",
  "Blitz", "Bloop", "Cosmic", "Crispy", "Dizzy", "Doom", "Echo", "Feral",
  "Fizzy", "Giga", "Goblin", "Hyper", "Jelly", "Mango", "Mega", "Mochi",
  "Nacho", "Ninja", "Noodle", "Panic", "Pickle", "Quokka", "Sofa", "Womp",
  "Yeet", "Zesty"
];
const HANDLE_SUFFIX = [
  "God", "Boy", "Boi", "Beast", "Champ", "Cat", "Demon", "Fox", "Gamer", "King",
  "Main", "Monkey", "Noodle", "Rocket", "Wizard", "Ace", "Bandit", "Bard",
  "Bot", "Buddy", "Burrito", "Captain", "Chief", "Comet", "Crumb", "Duck",
  "Enjoyer", "Gremlin", "Havoc", "Jester", "Knight", "Legend", "Muffin",
  "Overlord", "Potato", "Raccoon", "Ranger", "Slayer", "Sponge", "Sprout",
  "Toaster", "Tornado", "Trouble", "Vibes"
];

function academyData(hub, state) {
  const data = hub.data(state);
  if (!data.youthAcademy || typeof data.youthAcademy !== "object") {
    data.youthAcademy = {
      schemaVersion: 4,
      randomSeed: crypto.randomBytes(16).toString("hex"),
      tier: 0,
      paid: 0,
      rentMonth: null,
      rentArrears: 0,
      assignments: [],
      reports: [],
      academyProspects: [],
      developmentMonth: null,
      developmentLastDate: null,
      developmentProgress: [],
      developmentReports: [],
      youthIds: [],
      nextScoutId: 1,
      nextReportId: 1,
      nextProspectId: 1
    };
  }
  const academy = data.youthAcademy;
  if (!/^[0-9a-f]{32}$/i.test(String(academy.randomSeed || ""))) {
    academy.randomSeed = crypto.randomBytes(16).toString("hex");
  }
  if (!Array.isArray(academy.assignments)) academy.assignments = [];
  if (!Array.isArray(academy.reports)) academy.reports = [];
  if (!Array.isArray(academy.academyProspects)) academy.academyProspects = [];
  if (!Array.isArray(academy.developmentProgress)) academy.developmentProgress = [];
  if (!Array.isArray(academy.developmentReports)) academy.developmentReports = [];
  if (!Array.isArray(academy.youthIds)) academy.youthIds = [];
  if (!Number.isInteger(academy.tier) || academy.tier < 0 || academy.tier > 3) academy.tier = 0;
  if (!Number.isInteger(academy.nextScoutId) || academy.nextScoutId < 1) academy.nextScoutId = 1;
  const maxScoutId = academy.assignments.reduce((max, assignment) =>
    Math.max(max, Number(assignment && assignment.id) || 0), 0);
  if (academy.nextScoutId <= maxScoutId) academy.nextScoutId = maxScoutId + 1;
  if (!Number.isInteger(academy.nextReportId) || academy.nextReportId < 1) academy.nextReportId = 1;
  if (!Number.isInteger(academy.nextProspectId) || academy.nextProspectId < 1) academy.nextProspectId = 1;
  if (!Number.isFinite(academy.paid) || (academy.tier > 0 && academy.paid <= 0)) {
    academy.paid = paidThroughTier(state, academy.tier);
  }
  if (!Number.isFinite(academy.rentArrears) || academy.rentArrears < 0) academy.rentArrears = 0;
  if (academy.tier > 0 && !/^\d{4}-\d{2}$/.test(String(academy.rentMonth || ""))) {
    academy.rentMonth = monthOf(state.currentDate);
  }
  linkAssignmentsToStaffScouts(hub, state, academy);
  academy.schemaVersion = 4;
  return academy;
}

function currentTeam(engine, state) {
  if (typeof engine.teamById === "function") return engine.teamById(state, state.userTeamId);
  return (state.teams || []).find((team) => team && team.id === state.userTeamId) || null;
}

function isManager(engine, state) {
  return !!state && (typeof engine.isPlayerCareer !== "function" || !engine.isPlayerCareer(state));
}

function bestStaffTier(hub, state, role) {
  if (!staffReworkEnabled(hub, state)) return null;
  let best = null;
  let bestRank = -1;
  for (const member of Array.isArray(state.staff) ? state.staff : []) {
    if (!member || member.role !== role) continue;
    const rank = STAFF_TIERS.indexOf(member.tier);
    if (rank > bestRank) {
      best = STAFF_TIERS[rank];
      bestRank = rank;
    }
  }
  return best;
}

function engineerDiscount(hub, state) {
  const tier = bestStaffTier(hub, state, "engineer");
  return tier ? ENGINEER_DISCOUNTS[tier] : 0;
}

function paidThroughTier(state, tier) {
  let total = tier > 0 ? LEGACY_INITIAL_COST : 0;
  for (let currentTier = 1; currentTier < tier; currentTier++) {
    total += LEGACY_UPGRADE_COSTS[currentTier];
  }
  return price(state, total);
}

function priceScale(state) {
  return state.real === true ? 1 : 35;
}

function price(state, value) {
  return Math.round(value * priceScale(state));
}

function academyPrice(hub, state, value) {
  return Math.round(price(state, value) * (1 - engineerDiscount(hub, state)));
}

function reachablePotential(prospect, rating) {
  const potential = Number(prospect && prospect.potential);
  return Number.isFinite(potential)
    ? Math.min(99, Math.max(rating, potential))
    : Math.min(99, Math.max(0, rating));
}

function monthOf(date) {
  const month = String(date || "").slice(0, 7);
  return /^\d{4}-\d{2}$/.test(month) ? month : null;
}

function nextMonth(month) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 7);
}

function addDays(date, days) {
  const parsed = new Date(String(date) + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime())) return null;
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function daysBetween(from, to) {
  const start = new Date(String(from) + "T00:00:00Z");
  const end = new Date(String(to) + "T00:00:00Z");
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 0;
  return Math.floor((end.getTime() - start.getTime()) / 86400000);
}

function staffReworkEnabled(hub, state) {
  return typeof hub.has !== "function" || hub.has(state, "staff-rework");
}

function staffScoutsFor(hub, state) {
  if (!staffReworkEnabled(hub, state)) return [];
  return Array.isArray(state.staff) ? state.staff.filter((member) => member && member.role === "scout") : [];
}

function hasActiveScoutingJob(state, scoutId) {
  return !!(state.scouts && Array.isArray(state.scouts.jobs) &&
    state.scouts.jobs.some((job) => job && Number(job.scoutId) === Number(scoutId)));
}

function staffScoutById(hub, state, scoutId) {
  return staffScoutsFor(hub, state).find((member) => Number(member.id) === Number(scoutId)) || null;
}

function linkAssignmentsToStaffScouts(hub, state, academy) {
  if (!staffReworkEnabled(hub, state)) return;
  const scouts = staffScoutsFor(hub, state);
  const byId = new Map(scouts.map((member) => [Number(member.id), member]));
  const linkedIds = new Set();
  for (const assignment of academy.assignments) {
    if (!assignment) continue;
    const scout = byId.get(Number(assignment.scoutId));
    if (scout && !linkedIds.has(Number(scout.id)) && !hasActiveScoutingJob(state, scout.id)) {
      assignment.scoutName = scout.name;
      linkedIds.add(Number(scout.id));
    } else if (assignment.scoutId != null) {
      delete assignment.scoutId;
    }
  }
  for (const assignment of academy.assignments) {
    if (!assignment || assignment.scoutId != null) continue;
    const scout = scouts.find((member) =>
      !linkedIds.has(Number(member.id)) && !hasActiveScoutingJob(state, member.id));
    if (!scout) continue;
    assignment.scoutId = scout.id;
    assignment.scoutName = scout.name;
    linkedIds.add(Number(scout.id));
  }
}

function randomFor(seed) {
  const state = crypto.createHash("sha256").update(String(seed)).digest();
  let x = state.readUInt32LE(0);
  let y = state.readUInt32LE(4);
  let z = state.readUInt32LE(8);
  let w = state.readUInt32LE(12);
  if ((x | y | z | w) === 0) w = 1;
  return function () {
    const t = x ^ (x << 11);
    x = y;
    y = z;
    z = w;
    w = (w ^ (w >>> 19)) ^ (t ^ (t >>> 8));
    return (w >>> 0) / 4294967296;
  };
}

function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

function makeHandle(random, usedNames) {
  let handle;
  let attempts = 0;
  const leet = { a: "4", e: "3", i: "1", o: "0", s: "5", t: "7" };
  do {
    const format = randomInt(random, 0, 7);
    if (format === 0) {
      handle = HANDLE_SINGLE[randomInt(random, 0, HANDLE_SINGLE.length - 1)];
    } else {
      const prefix = HANDLE_PREFIX[randomInt(random, 0, HANDLE_PREFIX.length - 1)];
      const suffix = HANDLE_SUFFIX[randomInt(random, 0, HANDLE_SUFFIX.length - 1)];
      if (format === 1) {
        const number = randomInt(random, 0, 999);
        handle = prefix + suffix + (number < 10 ? "0" : "") + number;
      } else if (format === 2) {
        handle = prefix + suffix;
      } else if (format === 3) {
        handle = prefix + randomInt(random, 0, 9999);
      } else if (format === 4) {
        handle = (prefix + suffix).toLowerCase();
      } else if (format === 5) {
        handle = prefix.toLowerCase() + suffix;
      } else if (format === 6) {
        handle = (prefix + suffix).toLowerCase().split("").map((char) =>
          leet[char] && randomInt(random, 0, 1) ? leet[char] : char).join("");
      } else {
        handle = (prefix + suffix).split("").map((char, index) =>
          index > 0 && randomInt(random, 0, 3) === 0 ? char.toUpperCase() : char.toLowerCase()).join("");
      }
    }
    attempts++;
  } while (usedNames.has(handle.toLowerCase()) && attempts < 100);
  if (usedNames.has(handle.toLowerCase())) {
    const base = handle;
    let suffix = 1;
    while (usedNames.has(handle.toLowerCase())) handle = base + suffix++;
  }
  usedNames.add(handle.toLowerCase());
  return handle;
}

function regionName(state, id) {
  const region = (state.regions || []).find((item) => item && item.id === id);
  return region ? region.name || region.short || id : String(id || "").toUpperCase();
}

function styleName(style) {
  return STYLE_NAMES[style] || "Any playstyle";
}

function copyStyleProfile(profile) {
  return {
    botId: profile.botId,
    botName: profile.botName,
    main: profile.main,
    plus: profile.plus,
    extra: profile.extra.slice()
  };
}

function profileSupportsStyle(profile, style) {
  return profile.main === style || profile.extra.includes(style);
}

function chooseStyleProfile(random, style) {
  const candidates = PLAYSTYLE_PROFILES.filter((profile) => profileSupportsStyle(profile, style));
  if (!candidates.length) return null;
  return copyStyleProfile(candidates[randomInt(random, 0, candidates.length - 1)]);
}

function styleProfileForProspect(prospect) {
  const saved = prospect.styleProfile;
  if (saved && saved.botId) {
    const profile = PLAYSTYLE_PROFILES.find((item) =>
      item.botId === saved.botId && profileSupportsStyle(item, prospect.style));
    if (profile) return copyStyleProfile(profile);
  }
  if (!STYLE_IDS.includes(prospect.style)) return null;
  return chooseStyleProfile(
    randomFor("youth-prospect-style:" + prospect.id + ":" + prospect.style),
    prospect.style
  );
}

function styleProfileForPlayer(state, player) {
  const saved = player.youthAcademyStyleProfile ||
    (state.playstyles && state.playstyles[player.id]);
  if (!saved) return null;
  if (saved.botId) {
    const profile = PLAYSTYLE_PROFILES.find((item) => item.botId === saved.botId);
    if (profile) return copyStyleProfile(profile);
  }
  const extras = Array.isArray(saved.extra) ? saved.extra : [];
  const exact = PLAYSTYLE_PROFILES.filter((profile) =>
    profile.main === saved.main &&
    profile.plus === (saved.plus === true) &&
    profile.extra.length === extras.length &&
    profile.extra.every((style, index) => style === extras[index]));
  const random = randomFor("youth-signed-style:" + player.id);
  if (exact.length) return copyStyleProfile(exact[randomInt(random, 0, exact.length - 1)]);
  const targetStyle = STYLE_IDS.includes(saved.main)
    ? saved.main
    : extras.find((style) => STYLE_IDS.includes(style));
  return targetStyle ? chooseStyleProfile(random, targetStyle) : null;
}

function recordExpense(state, amount, note) {
  if (!Array.isArray(state.ledger)) state.ledger = [];
  state.ledger.push({ date: state.currentDate || null, kind: "facility", amount: -amount, note });
}

function reportMail(state, report) {
  if (!Array.isArray(state.inbox)) state.inbox = [];
  const id = Number.isInteger(state.nextId) && state.nextId > 0 ? state.nextId : 1;
  state.nextId = id + 1;
  const region = regionName(state, report.region);
  const location = report.country ? report.country + " · " + region : region;
  state.inbox.push({
    id,
    date: state.currentDate,
    unread: true,
    resolved: false,
    type: "board",
    title: "Youth scouting report: " + location,
    body: "Your scout found " + report.prospects.length + " prospects in " + location + " for " +
      report.month + ". Visit Transfers > Youth Academy to review and sign prospects.",
    data: { rlcYouthReport: report.id }
  });
  report.mailId = id;
}

function generateReport(hub, academy, state, assignment, month) {
  const staffScout = staffScoutById(hub, state, assignment.scoutId);
  if (!staffScout) return null;
  const random = randomFor("youth-academy:" + academy.randomSeed + ":" + assignment.id + ":" + month);
  const scoutTier = SCOUT_RANGE_WIDTHS[staffScout.tier] ? staffScout.tier : "bad";
  const countRange = SCOUT_PROSPECT_COUNTS[scoutTier];
  const count = randomInt(random, countRange[0], countRange[1]);
  const scoutRangeWidth = SCOUT_RANGE_WIDTHS[scoutTier];
  const lowerSpread = Math.floor(scoutRangeWidth / 2);
  const upperSpread = Math.ceil(scoutRangeWidth / 2);
  const ratingRangeWidth = SCOUT_RATING_RANGE_WIDTHS[scoutTier];
  const ratingLowerSpread = Math.floor(ratingRangeWidth / 2);
  const ratingUpperSpread = Math.ceil(ratingRangeWidth / 2);
  const youthCoachTier = bestStaffTier(hub, state, "youth_coach");
  const coachBonus = youthCoachTier ? YOUTH_COACH_BONUSES[youthCoachTier] : 0;
  const usedNames = new Set((state.players || []).map((player) => player && player.name)
    .filter(Boolean).map((name) => String(name).toLowerCase()));
  for (const previousReport of academy.reports) {
    for (const prospect of previousReport.prospects || []) {
      if (prospect && prospect.name) usedNames.add(String(prospect.name).toLowerCase());
    }
  }
  const regionalCountries = countryRegions.COUNTRIES_BY_REGION[assignment.region] || [];
  const prospects = [];
  for (let i = 0; i < count; i++) {
    const rating = randomInt(random, 40, 69);
    const potentialBase = randomInt(random, rating, 99);
    const potential = Math.min(99, potentialBase + coachBonus);
    const style = assignment.playstyle === "any"
      ? STYLE_IDS[randomInt(random, 0, STYLE_IDS.length - 1)]
      : assignment.playstyle;
    const styleProfile = chooseStyleProfile(random, style);
    const potentialMin = Math.max(rating, potential - lowerSpread);
    const potentialMax = Math.min(99, potential + upperSpread);
    prospects.push({
      id: academy.nextProspectId++,
      name: makeHandle(random, usedNames),
      age: 15,
      rating,
      ratingMin: Math.max(40, rating - ratingLowerSpread),
      ratingMax: Math.min(69, rating + ratingUpperSpread),
      ratingRangeWidth,
      potentialBase,
      potential,
      potentialMin,
      potentialMax,
      scoutSpread: scoutRangeWidth / 2,
      scoutRangeWidth,
      scoutTier,
      coachBonus,
      style,
      styleProfile,
      nation: assignment.country || (regionalCountries.length
        ? regionalCountries[randomInt(random, 0, regionalCountries.length - 1)]
        : null),
      status: "available"
    });
  }
  return {
    id: academy.nextReportId++,
    month,
    date: state.currentDate,
    assignmentId: assignment.id,
    scoutId: staffScout.id,
    scoutName: staffScout.name,
    region: assignment.region,
    country: assignment.country || null,
    playstyle: assignment.playstyle,
    scoutTier,
    scoutSpread: scoutRangeWidth / 2,
    scoutRangeWidth,
    youthCoachTier,
    coachBonus,
    prospects
  };
}

function tickReports(hub, state) {
  const academy = academyData(hub, state);
  const currentMonth = monthOf(state.currentDate);
  if (!currentMonth || academy.tier === 0) return;
  for (const assignment of academy.assignments) {
    if (!assignment || !assignment.nextReportMonth) continue;
    let guard = 0;
    while (assignment.nextReportMonth <= currentMonth && guard++ < 36) {
      const report = generateReport(hub, academy, state, assignment, assignment.nextReportMonth);
      if (report) {
        academy.reports.push(report);
        reportMail(state, report);
      }
      assignment.nextReportMonth = nextMonth(assignment.nextReportMonth);
    }
  }
  const counts = new Map();
  const retained = [];
  for (let index = academy.reports.length - 1; index >= 0; index--) {
    const report = academy.reports[index];
    const key = String(report && report.assignmentId != null ? report.assignmentId : "legacy");
    const count = counts.get(key) || 0;
    if (count < REPORTS_PER_SCOUT) {
      retained.push(report);
      counts.set(key, count + 1);
    }
  }
  academy.reports = retained.reverse();
}

function developmentEntry(academy, prospect) {
  let entry = academy.developmentProgress.find((item) =>
    item && Number(item.prospectId) === Number(prospect.id));
  if (!entry) {
    const rating = Number.isFinite(Number(prospect.ratingExact))
      ? Number(prospect.ratingExact)
      : Number(prospect.rating) || 0;
    entry = {
      prospectId: prospect.id,
      name: prospect.name,
      startingRating: rating,
      currentRating: rating,
      ratingGain: 0
    };
    academy.developmentProgress.push(entry);
  }
  return entry;
}

function recordDevelopmentMail(state, academy, report) {
  if (!Array.isArray(state.inbox)) state.inbox = [];
  const id = Number.isInteger(state.nextId) && state.nextId > 0 ? state.nextId : 1;
  state.nextId = id + 1;
  state.inbox.push({
    id,
    date: state.currentDate,
    unread: true,
    resolved: false,
    type: "board",
    title: "Youth Academy development report: " + report.month,
    body: "Monthly Academy roster development for " + report.month +
      ". Visit Transfers > Youth Academy to review rating gains.",
    data: { rlcYouthDevelopmentReport: report.id }
  });
  report.mailId = id;
}

function closeDevelopmentMonth(hub, state, academy) {
  const month = academy.developmentMonth;
  if (!month) return;
  if (academy.developmentProgress.length) {
    const report = {
      id: Number.isInteger(academy.nextDevelopmentReportId) ? academy.nextDevelopmentReportId : 1,
      month,
      date: state.currentDate,
      coachTier: bestStaffTier(hub, state, "youth_coach"),
      prospects: academy.developmentProgress.map((entry) => Object.assign({}, entry))
    };
    academy.nextDevelopmentReportId = report.id + 1;
    academy.developmentReports.push(report);
    recordDevelopmentMail(state, academy, report);
    if (academy.developmentReports.length > 24) {
      academy.developmentReports.splice(0, academy.developmentReports.length - 24);
    }
  }
  academy.developmentProgress = [];
  academy.developmentMonth = nextMonth(month);
}

function tickYouthDevelopment(hub, state) {
  const academy = academyData(hub, state);
  const currentDate = String(state.currentDate || "").slice(0, 10);
  const currentMonth = monthOf(currentDate);
  if (academy.tier === 0 || !currentMonth || !/^\d{4}-\d{2}-\d{2}$/.test(currentDate)) return;
  if (!academy.developmentMonth) academy.developmentMonth = currentMonth;
  if (!academy.developmentLastDate) {
    academy.developmentLastDate = currentDate;
    return;
  }
  if (daysBetween(academy.developmentLastDate, currentDate) < 0) {
    academy.developmentLastDate = currentDate;
    return;
  }

  const coachTier = bestStaffTier(hub, state, "youth_coach");
  const growth = coachTier ? YOUTH_COACH_WEEKLY_GROWTH[coachTier] : null;
  if (growth) {
    let weekDate = addDays(academy.developmentLastDate, 7);
    let weeksProcessed = 0;
    while (weekDate && weekDate <= currentDate && weeksProcessed++ < 520) {
      const weekMonth = monthOf(weekDate);
      while (academy.developmentMonth && academy.developmentMonth < weekMonth) {
        closeDevelopmentMonth(hub, state, academy);
      }
      for (const prospect of academy.academyProspects) {
        if (!prospect || prospect.status !== "academy") continue;
        const entry = developmentEntry(academy, prospect);
        const random = randomFor(
          "youth-academy-development:" + academy.randomSeed + ":" + prospect.id + ":" + weekDate
        );
        if (random() >= growth.chance) continue;
        const rating = Number.isFinite(Number(prospect.ratingExact))
          ? Number(prospect.ratingExact)
          : Number(prospect.rating) || 0;
        const ceiling = reachablePotential(prospect, rating);
        const increase = Math.min(growth.amount, Math.max(0, ceiling - rating));
        prospect.ratingExact = rating + increase;
        prospect.rating = Math.round(prospect.ratingExact);
        entry.currentRating = prospect.ratingExact;
        entry.ratingGain += increase;
      }
      academy.developmentLastDate = weekDate;
      weekDate = addDays(weekDate, 7);
    }
  }
  if (!growth) academy.developmentLastDate = currentDate;
  while (academy.developmentMonth && academy.developmentMonth < currentMonth) {
    closeDevelopmentMonth(hub, state, academy);
  }
}

function ageAcademyProspects(hub, state) {
  const academy = academyData(hub, state);
  for (const prospect of academy.academyProspects) {
    if (!prospect || prospect.status !== "academy") continue;
    const age = Number(prospect.age);
    if (Number.isFinite(age)) prospect.age = age + 1;
  }
}

function monthlyRent(hub, state, academy) {
  const base = Math.round((Number(academy.paid) || 0) * RENT_RATE);
  return Math.round(base * (1 - engineerDiscount(hub, state)));
}

function processMonthlyRent(hub, state) {
  const academy = academyData(hub, state);
  const currentMonth = monthOf(state.currentDate);
  if (!currentMonth || academy.tier === 0) return;
  const team = currentTeam(hub.engine, state);
  if (!team) return;
  if (!academy.rentMonth) {
    academy.rentMonth = currentMonth;
    return;
  }

  let dueMonth = nextMonth(academy.rentMonth);
  let guard = 0;
  while (dueMonth <= currentMonth && guard++ < MAX_RENT_MONTHS) {
    const rent = monthlyRent(hub, state, academy);
    const arrears = Math.round(Number(academy.rentArrears) || 0);
    const totalDue = rent + arrears;
    const budget = Number(team.budget) || 0;
    if (totalDue > 0 && budget >= totalDue) {
      team.budget = Math.round(budget - totalDue);
      recordExpense(state, totalDue, "Youth Academy rent and upkeep");
      academy.rentArrears = 0;
    } else if (rent > 0) {
      academy.rentArrears = arrears + rent;
    }
    academy.rentMonth = dueMonth;
    dueMonth = nextMonth(dueMonth);
  }
}

function buyOrUpgrade(hub, engine, state, operation) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const team = currentTeam(engine, state);
  if (!team) return { ok: false, error: "No club found." };
  let cost;
  let nextTier;
  if (operation === "buy") {
    if (academy.tier > 0) return { ok: false, error: "The Youth Academy has already been built." };
    cost = academyPrice(hub, state, INITIAL_COST);
    nextTier = 1;
  } else {
    if (academy.tier === 0) return { ok: false, error: "The Youth Academy must be built first." };
    if (academy.tier >= 3) return { ok: false, error: "The Youth Academy is already at its maximum tier." };
    cost = academyPrice(hub, state, UPGRADE_COSTS[academy.tier]);
    nextTier = academy.tier + 1;
  }
  if ((Number(team.budget) || 0) < cost) return { ok: false, error: "Not enough club budget." };
  team.budget = Math.round((Number(team.budget) || 0) - cost);
  academy.tier = nextTier;
  academy.paid = (Number(academy.paid) || 0) + cost;
  if (!academy.rentMonth) academy.rentMonth = monthOf(state.currentDate);
  recordExpense(state, cost, "Youth Academy Tier " + ["I", "II", "III"][nextTier - 1]);
  return { ok: true, tier: nextTier, capacity: CAPACITY_BY_TIER[nextTier], cost };
}

function assignScout(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  if (academy.tier === 0) return { ok: false, error: "The Youth Academy must be built first." };
  const region = String(payload.region || "");
  const playstyle = String(payload.playstyle || "any");
  const country = payload.country ? countryRegions.canonicalCountry(payload.country) : null;
  const resolvedRegion = country ? countryRegions.regionForCountry(country) : region;
  if ((payload.country && !country) ||
      !(state.regions || []).some((item) => item && item.id === resolvedRegion) ||
      (playstyle !== "any" && !STYLE_IDS.includes(playstyle))) {
    return { ok: false, error: "Invalid country, region, or playstyle." };
  }
  const month = monthOf(state.currentDate);
  if (!month) return { ok: false, error: "The career date is invalid." };
  if (!staffReworkEnabled(hub, state)) {
    return { ok: false, error: "Staff Rework must be enabled to assign hired Scouts." };
  }
  const scoutId = Number(payload.scoutId);
  const scout = Number.isInteger(scoutId) ? staffScoutById(hub, state, scoutId) : null;
  if (!scout) return { ok: false, error: "Hire a Scout in Staff Rework before assigning an Academy search." };
  if (academy.assignments.some((item) => item && Number(item.scoutId) === scoutId)) {
    return { ok: false, error: "This Scout is already assigned to the Youth Academy." };
  }
  if (hasActiveScoutingJob(state, scoutId)) {
    return { ok: false, error: "This Scout is busy with another scouting job." };
  }
  const assignment = {
    id: academy.nextScoutId++,
    scoutId: scout.id,
    scoutName: scout.name,
    region: resolvedRegion,
    country: country || null,
    playstyle,
    assignedDate: state.currentDate,
    nextReportMonth: nextMonth(month)
  };
  academy.assignments.push(assignment);
  return { ok: true, assignment };
}

function unassignScout(hub, engine, state, scout) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const before = academy.assignments.length;
  const scoutId = Number(scout);
  if (Number.isInteger(scoutId) && scoutId > 0) {
    academy.assignments = academy.assignments.filter((item) => !item || Number(item.id) !== scoutId);
  } else {
    academy.assignments = academy.assignments.filter((item) => !item || item.region !== String(scout || ""));
  }
  return before === academy.assignments.length
    ? { ok: false, error: "No matching academy scout was found." }
    : { ok: true };
}

function findPlayer(state, engine, id) {
  if (typeof engine.playerById === "function") return engine.playerById(state, id);
  return (state.players || []).find((player) => player && player.id === id) || null;
}

function emptyStats() {
  return { games: 0, goals: 0, assists: 0, saves: 0, shots: 0, mvps: 0, wins: 0, losses: 0 };
}

function nextPlayerId(state) {
  const maxPlayerId = (state.players || []).reduce((max, player) => Math.max(max, Number(player && player.id) || 0), 0);
  const maxTeamId = (state.teams || []).reduce((max, team) => {
    return Math.max(max, ...((team && Array.isArray(team.playerIds) ? team.playerIds : []).map((id) => Number(id) || 0)));
  }, 0);
  return Math.max(maxPlayerId, maxTeamId) + 1;
}

function signProspect(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  if (academy.tier === 0) return { ok: false, error: "The Youth Academy must be built first." };
  const capacity = CAPACITY_BY_TIER[academy.tier];
  const placesUsed = academy.academyProspects.length;
  if (placesUsed >= capacity) return { ok: false, error: "Academy capacity reached. Upgrade the facility to sign more players." };

  const report = academy.reports.find((item) => item && item.id === Number(payload.reportId));
  const prospect = report && report.prospects.find((item) => item && item.id === Number(payload.prospectId));
  if (!prospect || prospect.status !== "available") return { ok: false, error: "This prospect is no longer available." };
  const academyProspect = {
    id: prospect.id,
    reportId: report.id,
    name: prospect.name,
    age: 15,
    rating: prospect.rating,
    ratingExact: prospect.rating,
    potentialBase: prospect.potentialBase,
    potential: prospect.potential,
    potentialMin: prospect.potentialMin,
    potentialMax: prospect.potentialMax,
    nation: prospect.nation,
    style: prospect.style,
    styleProfile: prospect.styleProfile ? copyStyleProfile(prospect.styleProfile) : null,
    coachBonus: Number(prospect.coachBonus) || 0,
    signedDate: state.currentDate,
    status: "academy"
  };
  academy.academyProspects.push(academyProspect);
  if (!academy.developmentMonth) academy.developmentMonth = monthOf(state.currentDate);
  if (academy.developmentMonth === monthOf(state.currentDate)) {
    developmentEntry(academy, academyProspect);
  }
  prospect.status = "academy";
  return { ok: true, academyProspect };
}

function signYouthContract(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const team = currentTeam(engine, state);
  if (!team) return { ok: false, error: "No club found." };
  if (!Array.isArray(team.playerIds)) team.playerIds = [];
  if (team.playerIds.length >= ROSTER_MAX) return { ok: false, error: "The club's normal roster is full." };
  const academyProspect = academy.academyProspects.find((item) =>
    item && item.id === Number(payload.academyProspectId));
  if (!academyProspect) return { ok: false, error: "This academy player is no longer available." };

  const wage = 100;
  const id = nextPlayerId(state);
  const real = state.real === true;
  const styleProfile = academyProspect.styleProfile ||
    chooseStyleProfile(randomFor("youth-academy-player:" + id), academyProspect.style);
  if (!styleProfile) return { ok: false, error: "The prospect's playstyle could not be matched to a valid profile." };
  const rating = Math.round(Number(academyProspect.ratingExact) || academyProspect.rating);
  const potential = reachablePotential(academyProspect, rating);
  const potentialBase = Number(academyProspect.potentialBase);
  const player = {
    id,
    name: academyProspect.name,
    teamId: state.userTeamId,
    age: academyProspect.age != null && Number.isFinite(Number(academyProspect.age))
      ? Number(academyProspect.age)
      : 15,
    rating,
    ratingExact: rating,
    potential,
    potentialBase: Number.isFinite(potentialBase)
      ? potentialBase
      : Math.max(0, potential - (Number(academyProspect.coachBonus) || 0)),
    form: 0,
    formLossCarry: 0,
    isUser: false,
    nation: academyProspect.nation,
    home: countryRegions.regionForCountry(academyProspect.nation),
    retired: false,
    absence: null,
    morale: 70,
    moraleStage: "happy",
    wantsOut: false,
    refusing: false,
    benchedRun: 0,
    peakAge: 25,
    contractSeasons: 1,
    signedDate: state.currentDate,
    wage,
    followers: 0,
    trainSeeded: false,
    duels: [],
    real,
    econ: real ? "real" : "legacy",
    intl: { caps: 0, stats: emptyStats(), cups: [] },
    season: emptyStats(),
    career: emptyStats(),
    titles: [],
    youthAcademy: true,
    youthAcademyStyleProfile: styleProfile
  };
  if (Number(academyProspect.coachBonus) > 0) {
    player.youthAcademyCoachBonusApplied = Number(academyProspect.coachBonus);
  }
  if (!Array.isArray(state.players)) state.players = [];
  state.players.push(player);
  team.playerIds.push(id);
  academy.youthIds.push(id);
  academy.academyProspects = academy.academyProspects.filter((item) =>
    item && item.id !== academyProspect.id);
  const report = academy.reports.find((item) => item && item.id === academyProspect.reportId);
  const reportProspect = report && report.prospects.find((item) => item && item.id === academyProspect.id);
  if (reportProspect) {
    reportProspect.status = "signed";
    reportProspect.playerId = id;
  }
  if (!state.playstyles || typeof state.playstyles !== "object") state.playstyles = {};
  state.playstyles[id] = {
    main: styleProfile.main,
    plus: styleProfile.plus,
    extra: styleProfile.extra.slice()
  };
  return { ok: true, player: { id, name: player.name, wage, contractSeasons: 1 } };
}

function removeAcademyProspect(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const academyProspect = academy.academyProspects.find((item) =>
    item && item.id === Number(payload.academyProspectId));
  if (!academyProspect) return { ok: false, error: "This academy player is no longer available." };
  academy.academyProspects = academy.academyProspects.filter((item) =>
    item && item.id !== academyProspect.id);
  const report = academy.reports.find((item) => item && item.id === academyProspect.reportId);
  const reportProspect = report && report.prospects.find((item) => item && item.id === academyProspect.id);
  if (reportProspect) reportProspect.status = "removed";
  return { ok: true, academyProspect };
}

function passProspect(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const report = academy.reports.find((item) => item && item.id === Number(payload.reportId));
  const prospect = report && report.prospects.find((item) => item && item.id === Number(payload.prospectId));
  if (!prospect || prospect.status !== "available") return { ok: false, error: "This prospect is no longer available." };
  prospect.status = "passed";
  return { ok: true };
}

function view(hub, engine, state) {
  const academy = academyData(hub, state);
  const team = currentTeam(engine, state);
  const staffScouts = staffScoutsFor(hub, state);
  const capacity = CAPACITY_BY_TIER[academy.tier];
  const players = academy.youthIds.map((id) => findPlayer(state, engine, id)).filter(Boolean);
  const placesUsed = academy.academyProspects.length;
  const reports = academy.reports.slice().reverse().map((report) => Object.assign({}, report, {
    prospects: (report.prospects || []).map((prospect) => {
      const visibleProspect = Object.assign({}, prospect);
      if (visibleProspect.status !== "signed") {
        delete visibleProspect.potential;
        delete visibleProspect.potentialBase;
        delete visibleProspect.rating;
      }
      return visibleProspect;
    })
  }));
  const discount = engineerDiscount(hub, state);
  const baseMonthlyRent = Math.round((Number(academy.paid) || 0) * RENT_RATE);
  return {
    tier: academy.tier,
    capacity,
    placesUsed,
    paid: academy.paid,
    monthlyRent: Math.round(baseMonthlyRent * (1 - discount)),
    engineerDiscount: discount,
    rentArrears: academy.rentArrears,
    staffReworkEnabled: staffReworkEnabled(hub, state),
    scouts: staffScouts.map((scout) => ({
      id: scout.id,
      name: scout.name,
      tier: scout.tier,
      assigned: academy.assignments.some((item) => item && Number(item.scoutId) === Number(scout.id)),
      busy: hasActiveScoutingJob(state, scout.id)
    })),
    scoutTier: bestStaffTier(hub, state, "scout"),
    youthCoachTier: bestStaffTier(hub, state, "youth_coach"),
    initialCost: academyPrice(hub, state, INITIAL_COST),
    nextUpgradeCost: academy.tier > 0 && academy.tier < 3
      ? academyPrice(hub, state, UPGRADE_COSTS[academy.tier])
      : null,
    budget: team ? Number(team.budget) || 0 : 0,
    rosterSpace: Math.max(0, ROSTER_MAX - (team && Array.isArray(team.playerIds) ? team.playerIds.length : 0)),
    regions: (state.regions || []).map((region) => ({ id: region.id, name: region.name || region.short || region.id })),
    countries: countryRegions.COUNTRIES.map((name) => ({
      name,
      region: countryRegions.COUNTRY_REGION[name],
      regionName: regionName(state, countryRegions.COUNTRY_REGION[name])
    })),
    styles: [{ id: "any", name: "Any playstyle" }].concat(STYLE_IDS.map((id) => ({ id, name: STYLE_NAMES[id] }))),
    assignments: academy.assignments.map((item) => {
      const scout = staffScoutById(hub, state, item.scoutId);
      return Object.assign({}, item, {
        scoutName: scout ? scout.name : item.scoutName,
        scoutTier: scout ? scout.tier : null,
        scoutUnavailable: !scout,
        regionName: regionName(state, item.region),
        playstyleName: styleName(item.playstyle)
      });
    }),
    reports,
    developmentReports: academy.developmentReports.slice().reverse(),
    players: players.map((player) => ({
      id: player.id,
      name: player.name,
      age: player.age,
      rating: player.rating,
      potential: player.potential,
      styleProfile: styleProfileForPlayer(state, player),
      nation: player.nation,
      wage: player.wage,
      contractSeasons: player.contractSeasons
    })),
    academyProspects: academy.academyProspects.map((prospect) => ({
      id: prospect.id,
      reportId: prospect.reportId,
      name: prospect.name,
      age: prospect.age,
      rating: Math.round(Number(prospect.ratingExact) || prospect.rating),
      potentialMin: prospect.potentialMin,
      potentialMax: prospect.potentialMax,
      nation: prospect.nation,
      styleProfile: styleProfileForProspect(prospect),
      style: prospect.style
    }))
  };
}

function applyYouthPlaystyles(snapshot, state, academy) {
  const youthIds = new Set(academy.youthIds.map((id) => String(id)));
  const overrides = {};
  for (const player of Array.isArray(state.players) ? state.players : []) {
    if (!player || !youthIds.has(String(player.id))) continue;
    const profile = styleProfileForPlayer(state, player);
    if (!profile) continue;
    overrides[player.id] = {
      main: profile.main,
      plus: profile.plus,
      extra: profile.extra.slice()
    };
  }
  if (Object.keys(overrides).length) {
    snapshot.playstyles = Object.assign({}, snapshot.playstyles || {}, overrides);
  }
}

function install(hub) {
  const engine = hub.engine;
  if (!engine || typeof engine.advance !== "function") throw new Error("Youth Academy requires the beta.35 advance hook.");
  engine.processYouthAcademyRent = function (state) {
    if (!isManager(engine, state) ||
        (typeof hub.has === "function" && !hub.has(state, "youth-academy"))) return;
    try {
      processMonthlyRent(hub, state);
    } catch (error) {
      hub.log("Youth Academy rent processing failed: " + error.stack);
    }
  };
  engine.isYouthAcademyScoutAssigned = function (state, scoutId) {
    if (typeof hub.has === "function" && !hub.has(state, "youth-academy")) return false;
    return academyData(hub, state).assignments.some((assignment) =>
      assignment && Number(assignment.scoutId) === Number(scoutId));
  };
  const originalAdvance = engine.advance;
  engine.advance = function () {
    const result = originalAdvance.apply(this, arguments);
    const state = arguments[0];
    if (isManager(engine, state)) {
      try {
        tickReports(hub, state);
      } catch (error) {
        hub.log("Youth Academy monthly report failed: " + error.stack);
      }
      try {
        tickYouthDevelopment(hub, state);
      } catch (error) {
        hub.log("Youth Academy development failed: " + error.stack);
      }
      try {
        processMonthlyRent(hub, state);
      } catch (error) {
        hub.log("Youth Academy rent processing failed: " + error.stack);
      }
    }
    return result;
  };
  const originalStartNextSeason = engine.startNextSeason;
  if (typeof originalStartNextSeason === "function") {
    engine.startNextSeason = function () {
      const state = arguments[0];
      const previousSeason = state && state.season;
      const result = originalStartNextSeason.apply(this, arguments);
      if (isManager(engine, state) && state.season !== previousSeason) {
        try {
          ageAcademyProspects(hub, state);
        } catch (error) {
          hub.log("Youth Academy prospect aging failed: " + error.stack);
        }
      }
      return result;
    };
  }

  hub.onSnapshot((snapshot, state) => {
    if (isManager(engine, state)) {
      const academy = academyData(hub, state);
      if (snapshot.scouting && Array.isArray(snapshot.scouting.staff)) {
        const assignedScoutIds = new Set(academy.assignments
          .map((item) => Number(item && item.scoutId)).filter(Number.isFinite));
        snapshot.scouting.staff = snapshot.scouting.staff.filter((scout) =>
          !assignedScoutIds.has(Number(scout && scout.id)));
        snapshot.scouting.slots = snapshot.scouting.staff.length;
      }
      applyYouthPlaystyles(snapshot, state, academy);
      snapshot.youthAcademy = view(hub, engine, state);
    }
  });

  hub.action("academy", (payload, state) => {
    payload = payload && typeof payload === "object" ? payload : {};
    if (!isManager(engine, state)) return { rlc: { ok: false, error: "Youth Academy is only available in Manager Career." } };
    if (payload.op === "buy" || payload.op === "upgrade") {
      return { rlc: buyOrUpgrade(hub, engine, state, payload.op) };
    }
    if (payload.op === "assign") return { rlc: assignScout(hub, engine, state, payload) };
    if (payload.op === "unassign") {
      return { rlc: unassignScout(hub, engine, state,
        payload.assignmentId == null ? payload.region : payload.assignmentId) };
    }
    if (payload.op === "sign") return { rlc: signProspect(hub, engine, state, payload) };
    if (payload.op === "contract") return { rlc: signYouthContract(hub, engine, state, payload) };
    if (payload.op === "remove") return { rlc: removeAcademyProspect(hub, engine, state, payload) };
    if (payload.op === "pass") return { rlc: passProspect(hub, engine, state, payload) };
    return { rlc: { ok: false, error: "Unknown Youth Academy action." } };
  });
}

module.exports = {
  install,
  academyData,
  tickReports,
  tickYouthDevelopment,
  buyOrUpgrade,
  assignScout,
  processMonthlyRent,
  monthlyRent,
  signProspect,
  signYouthContract,
  removeAcademyProspect,
  passProspect,
  view,
  STYLE_IDS,
  CAPACITY_BY_TIER,
  INITIAL_COST,
  UPGRADE_COSTS
};
