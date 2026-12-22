"use strict";

const crypto = require("node:crypto");
const INITIAL_COST = 200000;
const UPGRADE_COSTS = [0, 500000, 1000000, 1200000, 1400000, 1600000, 1800000, 2000000, 3000000, 5000000];
const LEGACY_INITIAL_COST = 1000000;
const LEGACY_UPGRADE_COSTS = [0, 500000, 350000];
const CAPACITY_BY_TIER = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MAX_ACADEMY_TIER = 10;
const ACADEMY_LEVEL_ONE_WEEKLY_CHANCE_PERCENT = 10;
const ACADEMY_WEEKLY_CHANCE_PER_TIER_PERCENT = 0.5;
const ACADEMY_AMOUNT_HUNDREDTHS_PER_TIER = 1;
const SPEC_UNLOCK_TIER = 5;
const SPEC_UPGRADE_TIER = 10;
// Base (real-economy) price of switching to a different specialisation. It gets the same
// economy scaling and Engineer discount as other Academy prices. Allowed once per season.
const SPEC_SWITCH_COST = 2000000;
// Prices are base (real-economy) values; they get the same legacy scaling and Engineer
// discount as every other Academy price. Index 0 is Rank I, index 1 is Rank II.
const ACADEMY_SPECS = {
  training_ground: {
    name: "Training Ground",
    prices: [1500000, 2500000],
    chancePercentPoints: [4, 8]
  },
  performance_lab: {
    name: "Performance Lab",
    prices: [1500000, 2500000],
    amountHundredths: [5, 10]
  },
  second_chance: {
    name: "Second Chance Programme",
    prices: [1500000, 2500000],
    retryChance: [0.25, 0.5]
  },
  residence: {
    name: "Residence",
    prices: [3000000, 5000000],
    places: [2, 5]
  },
  open_trials: {
    name: "Open Trials",
    prices: [500000, 1000000],
    prospects: [[1, 2], [2, 3]],
    scoutTier: ["bad", "mid"]
  }
};
const SPEC_IDS = Object.keys(ACADEMY_SPECS);
const ROSTER_MAX = 7;
const YOUTH_CONTRACT_WAGES = { starter: 200, sub: 100 };
const REPORTS_PER_SCOUT = 28;
const RENT_RATE = 0.015;
const RENT_SUSPEND_AFTER_MISSED_MONTHS = 3;
const MAX_RENT_MONTHS = 60;
const LOAN_FIXTURE_OPTIONS = [10, 15, 20, 25, 30, 35, 40, 45, 50];
const LEGACY_LOAN_FIXTURE_OPTIONS = [3, 5, 7];
const HAPPY_MORALE_THRESHOLD = 70;
const LOAN_IMPORT_LIMIT = 1;
const STAFF_TIERS = ["bad", "mid", "best"];
const SCOUT_DURATIONS = [2, 4, 6];
const SCOUT_SEARCH_COSTS = {
  2: { same: 20000, different: 40000 },
  4: { same: 35000, different: 70000 },
  6: { same: 50000, different: 100000 }
};
const SCOUT_PROSPECT_COUNTS_BY_DURATION = {
  2: [0, 1],
  4: [1, 2],
  6: [1, 3]
};
const LEGACY_SCOUT_PROSPECT_COUNTS = {
  bad: [1, 2],
  mid: [2, 2],
  best: [2, 4]
};
const SCOUT_POTENTIAL_QUALITY_ODDS = {
  bad: { standard: 0.70, promising: 0.25, prodigy: 0.05 },
  mid: { standard: 0.55, promising: 0.35, prodigy: 0.10 },
  best: { standard: 0.45, promising: 0.40, prodigy: 0.15 }
};
// Phase D: Scout regional specialism. Academy searches in the scout's
// specialism region add points from Standard to Promising by scout tier.
const SCOUT_SPECIALISM_POINTS = { bad: 0.03, mid: 0.04, best: 0.05 };
const SCOUT_SPECIALISM_REGION_LABELS = {
  eu: "EU", na: "NA", sam: "SAM", oce: "OCE", mena: "MENA", apac: "APAC", ssa: "SSA"
};
const loanSchedule = require("../staff-rework/loan-schedule");
const loanSystem = require("../staff-rework/loan-system");
const staffMarket = require("../staff-rework/staff-market");
const LOAN_DEVELOPMENT_ODDS = {
  bad: { win: 0.30, loss: 0.15 },
  mid: { win: 0.40, loss: 0.20 },
  best: { win: 0.50, loss: 0.25 }
};
const SCOUT_RANGE_WIDTHS = { bad: 30, mid: 20, best: 15 };
const SCOUT_RATING_RANGE_WIDTHS = { bad: 15, mid: 10, best: 5 };
const YOUTH_COACH_BONUSES = { bad: 1, mid: 2, best: 3 };
const YOUTH_COACH_WEEKLY_GROWTH = {
  bad: { chancePercent: 10, minimumChancePercent: 5, amountHundredths: 25 },
  mid: { chancePercent: 20, minimumChancePercent: 10, amountHundredths: 25 },
  best: { chancePercent: 30, minimumChancePercent: 15, amountHundredths: 25 }
};
const YOUTH_COACH_AGE_BASE = 15;
const YOUTH_COACH_AGE_REDUCTION = 5;
const YOUTH_COACH_AGE_BAND_YEARS = 3;
const YOUTH_COACH_MINIMUM_AMOUNT_HUNDREDTHS = 5;
const SCOUT_TIER_LABELS = { bad: "Tier I", mid: "Tier II", best: "Tier III" };
const ENGINEER_DISCOUNTS = { bad: 0.15, mid: 0.25, best: 0.40 };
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
      spec: null,
      specPaid: 0,
      specSwitchSeason: null,
      openTrials: { season: null, used: [] },
      assignments: [],
      reports: [],
      academyProspects: [],
      developmentMonth: null,
      developmentLastDate: null,
      developmentProgress: [],
      developmentReports: [],
      youthIds: [],
      youthContractSeasons: {},
      loanOffers: [],
      loans: [],
      loanHistory: [],
      loanOfferWindow: null,
      loanOffersSeen: [],
      nextLoanOfferId: 1,
      nextLoanId: 1,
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
  for (const assignment of academy.assignments) {
    if (!assignment || assignment.durationMonths != null) continue;
    assignment.durationMonths = 1;
    assignment.legacyScouting = true;
  }
  if (!Array.isArray(academy.reports)) academy.reports = [];
  if (!Array.isArray(academy.academyProspects)) academy.academyProspects = [];
  if (!Array.isArray(academy.developmentProgress)) academy.developmentProgress = [];
  if (!Array.isArray(academy.developmentReports)) academy.developmentReports = [];
  if (!Array.isArray(academy.youthIds)) academy.youthIds = [];
  if (!academy.youthContractSeasons || typeof academy.youthContractSeasons !== "object" ||
      Array.isArray(academy.youthContractSeasons)) {
    academy.youthContractSeasons = {};
  }
  if (!Array.isArray(academy.loanOffers)) academy.loanOffers = [];
  if (!Array.isArray(academy.loans)) academy.loans = [];
  if (!Array.isArray(academy.loanHistory)) academy.loanHistory = [];
  if (!Array.isArray(academy.loanOffersSeen)) academy.loanOffersSeen = [];
  if (academy.loanOfferWindow !== null && typeof academy.loanOfferWindow !== "string") {
    academy.loanOfferWindow = null;
  }
  if (!Number.isInteger(academy.nextLoanOfferId) || academy.nextLoanOfferId < 1) academy.nextLoanOfferId = 1;
  if (!Number.isInteger(academy.nextLoanId) || academy.nextLoanId < 1) academy.nextLoanId = 1;
  if (!Number.isInteger(academy.tier) || academy.tier < 0) academy.tier = 0;
  academy.tier = Math.min(academy.tier, MAX_ACADEMY_TIER);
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
  if (!Number.isInteger(academy.rentMissedMonths) || academy.rentMissedMonths < 0) academy.rentMissedMonths = 0;
  if (academy.rentArrears <= 0) academy.rentMissedMonths = 0;
  if (academy.tier > 0 && !/^\d{4}-\d{2}$/.test(String(academy.rentMonth || ""))) {
    academy.rentMonth = monthOf(state.currentDate);
  }
  academy.spec = academySpec(academy);
  if (!Number.isFinite(academy.specPaid) || academy.specPaid < 0) academy.specPaid = 0;
  if (!Number.isInteger(academy.specSwitchSeason)) academy.specSwitchSeason = null;
  if (!academy.openTrials || typeof academy.openTrials !== "object" || Array.isArray(academy.openTrials)) {
    academy.openTrials = { season: null, used: [] };
  }
  if (!Array.isArray(academy.openTrials.used)) academy.openTrials.used = [];
  linkAssignmentsToStaffScouts(hub, state, academy);
  academy.schemaVersion = 7;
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
  if (!staffReworkEnabled(hub, state)) return 0;
  // Phase C: both addons compute the same Engineer discount through the shared
  // function in staff-market.js; a half-updated install falls back to the plain
  // tier table, which stays neutral.
  if (staffMarket && typeof staffMarket.engineerDiscountFor === "function") {
    return staffMarket.engineerDiscountFor(state);
  }
  const tier = bestStaffTier(hub, state, "engineer");
  return tier ? ENGINEER_DISCOUNTS[tier] : 0;
}

function paidThroughTier(state, tier) {
  let total = tier > 0 ? LEGACY_INITIAL_COST : 0;
  for (let currentTier = 1; currentTier < Math.min(tier, 3); currentTier++) {
    total += LEGACY_UPGRADE_COSTS[currentTier] || 0;
  }
  for (let currentTier = 3; currentTier < tier; currentTier++) {
    total += UPGRADE_COSTS[currentTier] || 0;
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

function regionIsDifferentFromClub(engine, state, destinationRegion) {
  const team = currentTeam(engine, state);
  return !team || !team.region || !destinationRegion ||
    regionKey(team.region) !== regionKey(destinationRegion);
}

function scoutSearchCost(hub, engine, state, durationMonths, destinationRegion) {
  const durationCosts = SCOUT_SEARCH_COSTS[Number(durationMonths)];
  if (!durationCosts) throw new RangeError("Invalid Youth Academy scouting duration.");
  const differentRegion = regionIsDifferentFromClub(engine, state, destinationRegion);
  return academyPrice(hub, state, differentRegion ? durationCosts.different : durationCosts.same);
}

// Phase C: the assigned scout's Eye for Talent attribute. A missing attribute
// counts as the scout tier's anchor (neutral) and the shared on/off flag can
// disable attribute effects entirely. Values are clamped to the 1-20 range.
function scoutEyeForTalent(state, scout) {
  const anchor = staffMarket.attributeAnchorFor(scout && scout.tier);
  if (typeof staffMarket.attributeEffectsEnabled === "function" &&
      !staffMarket.attributeEffectsEnabled(state)) return anchor;
  const value = scout && scout.attributes &&
    Number.isFinite(Number(scout.attributes.eye_for_talent))
    ? Number(scout.attributes.eye_for_talent) : anchor;
  return Math.max(1, Math.min(20, value));
}

function scoutProspectQualityOdds(scoutTier, differentRegion, eyeForTalent, specialismPoints) {
  const base = SCOUT_POTENTIAL_QUALITY_ODDS[scoutTier] || SCOUT_POTENTIAL_QUALITY_ODDS.bad;
  const odds = differentRegion
    ? { standard: base.standard - 0.05, promising: base.promising, prodigy: base.prodigy + 0.05 }
    : Object.assign({}, base);
  // Phase C: Eye for Talent. Each attribute point above or below the tier's
  // anchor moves 0.5 points of probability; the moved amount splits 70%
  // Standard to Promising and 30% Standard to Prodigy (reversed below the
  // anchor), with a floor of 0 on every category. It applies on top of the
  // regional shift.
  const anchor = staffMarket.attributeAnchorFor(scoutTier);
  const attribute = Number.isFinite(Number(eyeForTalent)) ? Number(eyeForTalent) : anchor;
  const shift = (attribute - anchor) * 0.005;
  if (shift > 0) {
    odds.standard = Math.max(0, odds.standard - shift);
    odds.promising += shift * 0.7;
    odds.prodigy += shift * 0.3;
  } else if (shift < 0) {
    const moved = -shift;
    const fromPromising = Math.min(moved * 0.7, odds.promising);
    const fromProdigy = Math.min(moved * 0.3, odds.prodigy);
    odds.promising -= fromPromising;
    odds.prodigy -= fromProdigy;
    odds.standard += fromPromising + fromProdigy;
  }
  // Phase D: the Scout's regional specialism. Academy searches in the
  // specialism region add +3/+4/+5 points from Standard to Promising by tier;
  // there is no penalty elsewhere. Standard may never fall below 20% when
  // combined with Eye for Talent.
  const specialism = Number.isFinite(Number(specialismPoints))
    ? Math.max(0, Number(specialismPoints)) : 0;
  if (specialism > 0) {
    const moved = Math.min(specialism, odds.standard);
    odds.standard -= moved;
    odds.promising += moved;
  }
  if (odds.standard < 0.20) {
    const deficit = 0.20 - odds.standard;
    odds.standard = 0.20;
    odds.promising = Math.max(0, odds.promising - deficit);
  }
  return odds;
}

// Live preview of the Standard/Promising/Prodigy split a search would use.
// Mirrors generateReport exactly: same tier base, same regional shift, same
// Eye for Talent and specialism handling, so the numbers shown while assigning
// are the numbers the report rolls with.
function scoutQualityPreview(hub, engine, state, scoutId, destinationRegion) {
  const scout = staffScoutById(hub, state, scoutId);
  if (!scout) return null;
  const scoutTier = SCOUT_RANGE_WIDTHS[scout.tier] ? scout.tier : "bad";
  const differentRegion = regionIsDifferentFromClub(engine, state, destinationRegion);
  const eyeForTalent = scoutEyeForTalent(state, scout);
  const specialismMatches = !!(scout.specialism && destinationRegion &&
    regionKey(scout.specialism) === regionKey(destinationRegion));
  const specialismPoints = specialismMatches
    ? SCOUT_SPECIALISM_POINTS[scoutTier] || 0 : 0;
  const odds = scoutProspectQualityOdds(
    scoutTier, differentRegion, eyeForTalent, specialismPoints
  );
  const percent = (value) => Math.round(Math.max(0, value) * 1000) / 10;
  return {
    scoutId: scout.id,
    scoutTier,
    differentRegion,
    eyeForTalent,
    specialism: scout.specialism || null,
    specialismMatches,
    specialismPoints: Math.round(specialismPoints * 100),
    standard: percent(odds.standard),
    promising: percent(odds.promising),
    prodigy: percent(odds.prodigy)
  };
}

// The four Standard/Promising/Prodigy splits a scout can produce, keyed by
// whether the search leaves the club region and whether it hits the scout's
// specialism region. Lets the assign form preview exact odds live.
function scoutOddsVariants(state, scout) {
  const scoutTier = SCOUT_RANGE_WIDTHS[scout.tier] ? scout.tier : "bad";
  const eyeForTalent = scoutEyeForTalent(state, scout);
  const specialismPoints = SCOUT_SPECIALISM_POINTS[scoutTier] || 0;
  const percent = (value) => Math.round(Math.max(0, value) * 1000) / 10;
  function variant(differentRegion, specialismMatch) {
    const odds = scoutProspectQualityOdds(
      scoutTier, differentRegion, eyeForTalent,
      specialismMatch ? specialismPoints : 0
    );
    return {
      standard: percent(odds.standard),
      promising: percent(odds.promising),
      prodigy: percent(odds.prodigy)
    };
  }
  const base = SCOUT_POTENTIAL_QUALITY_ODDS[scoutTier] ||
    SCOUT_POTENTIAL_QUALITY_ODDS.bad;
  return {
    eyeForTalent,
    base: {
      standard: percent(base.standard),
      promising: percent(base.promising),
      prodigy: percent(base.prodigy)
    },
    same: variant(false, false),
    diff: variant(true, false),
    sameSpec: variant(false, true),
    diffSpec: variant(true, true)
  };
}

function generateProspectPotentialBase(random, rating, scoutTier, differentRegion, eyeForTalent, specialismPoints) {
  const odds = scoutProspectQualityOdds(scoutTier, differentRegion, eyeForTalent, specialismPoints);
  const qualityRoll = random();
  if (qualityRoll >= odds.standard + odds.promising) {
    return randomInt(random, Math.max(90, rating), 99);
  }
  if (qualityRoll >= odds.standard) {
    return randomInt(random, Math.max(80, rating), 89);
  }
  return randomInt(random, rating, Math.min(79, 99));
}

// The game shows and stores a player's whole rating as the floor of the exact decimal
// rating (see the loan development code), so the Academy uses the same rule everywhere.
function displayRating(exactRating, fallback) {
  const value = Number(exactRating);
  return Number.isFinite(value) && value > 0 ? Math.floor(value + 1e-9) : fallback;
}

function reachablePotential(prospect, rating) {
  const potential = Number(prospect && prospect.potential);
  return Number.isFinite(potential)
    ? Math.min(99, Math.max(rating, potential))
    : Math.min(99, Math.max(0, rating));
}

function youthCoachGrowthForAge(tier, age) {
  const tierGrowth = YOUTH_COACH_WEEKLY_GROWTH[tier];
  if (!tierGrowth) return null;
  const numericAge = Number(age);
  const ageSteps = Number.isFinite(numericAge)
    ? Math.max(0, Math.floor((numericAge - YOUTH_COACH_AGE_BASE) / YOUTH_COACH_AGE_BAND_YEARS))
    : 0;
  return {
    chance: Math.max(
      tierGrowth.minimumChancePercent,
      tierGrowth.chancePercent - ageSteps * YOUTH_COACH_AGE_REDUCTION
    ) / 100,
    amount: Math.max(
      YOUTH_COACH_MINIMUM_AMOUNT_HUNDREDTHS,
      tierGrowth.amountHundredths - ageSteps * YOUTH_COACH_AGE_REDUCTION
    ) / 100
  };
}

// Phase C: the best Youth Development Coach's Teaching attribute scales the
// coach's weekly growth chance; a missing attribute counts as 10 (neutral)
// and the shared on/off flag can disable attribute effects entirely.
function youthCoachTeachingMultiplier(hub, state) {
  const coachMember = staffMarket.bestMemberOfRole(state, "youth_coach");
  if (!coachMember) return 1;
  if (typeof staffMarket.attributeEffectsEnabled === "function" &&
      !staffMarket.attributeEffectsEnabled(state)) return 1;
  return staffMarket.memberAttributeMultiplier(coachMember, "teaching");
}

// Peak (ages 15-17) and floor values of the Youth Development Coach's Academy bonus, for the
// level benefits table, scaled by the coach's Teaching attribute so the table
// shows the exact chances in effect. Returns null when no coach is hired.
function youthCoachBenefitSummary(tier, teachingMultiplier) {
  const growth = YOUTH_COACH_WEEKLY_GROWTH[tier];
  if (!growth) return null;
  const multiplier = Number.isFinite(Number(teachingMultiplier)) ? Number(teachingMultiplier) : 1;
  const scale = (value) => Math.round(value * multiplier * 100) / 100;
  return {
    tier,
    chancePercent: scale(growth.chancePercent),
    amount: growth.amountHundredths / 100,
    minChancePercent: scale(growth.minimumChancePercent),
    minAmount: YOUTH_COACH_MINIMUM_AMOUNT_HUNDREDTHS / 100,
    teachingMultiplier: multiplier
  };
}

// Level 1 gives 10%, then +0.5 percentage points per level (14.5% at Level 10).
function academyLevelChancePercent(level) {
  const numericLevel = Math.max(0, Math.min(MAX_ACADEMY_TIER, Math.floor(Number(level) || 0)));
  return ACADEMY_LEVEL_ONE_WEEKLY_CHANCE_PERCENT +
    Math.max(0, numericLevel - 1) * ACADEMY_WEEKLY_CHANCE_PER_TIER_PERCENT;
}

function academySpec(academy) {
  const spec = academy && academy.spec;
  if (!spec || !Object.prototype.hasOwnProperty.call(ACADEMY_SPECS, spec.id)) return null;
  return { id: spec.id, rank: Number(spec.rank) === 2 ? 2 : 1 };
}

function specBonus(spec, key) {
  const normalized = spec && Object.prototype.hasOwnProperty.call(ACADEMY_SPECS, spec.id)
    ? { id: spec.id, rank: Number(spec.rank) === 2 ? 2 : 1 }
    : null;
  const values = normalized && ACADEMY_SPECS[normalized.id][key];
  return Array.isArray(values) ? Number(values[normalized.rank - 1]) || 0 : 0;
}

function academyCapacity(academy) {
  const base = CAPACITY_BY_TIER[academy.tier] || 0;
  const spec = academySpec(academy);
  return base + (spec && spec.id === "residence" ? specBonus(spec, "places") : 0);
}

function specCost(hub, state, id, rank) {
  return academyPrice(hub, state, ACADEMY_SPECS[id].prices[rank - 1]);
}

function academyGrowthForLevel(level, age, coachTier, spec, teachingMultiplier) {
  const numericLevel = Math.max(0, Math.min(MAX_ACADEMY_TIER, Math.floor(Number(level) || 0)));
  const coachGrowth = youthCoachGrowthForAge(coachTier, age);
  const academyChancePercent = academyLevelChancePercent(numericLevel) +
    specBonus(spec, "chancePercentPoints");
  // Phase C: the Youth Development Coach's Teaching attribute multiplies the
  // coach's age-adjusted weekly growth chance; the 95% total cap stays.
  const coachChancePercent = coachGrowth
    ? coachGrowth.chance * 100 * (Number.isFinite(teachingMultiplier) ? teachingMultiplier : 1)
    : 0;
  return {
    chance: Math.min(0.95, (academyChancePercent + coachChancePercent) / 100),
    amount: (numericLevel * ACADEMY_AMOUNT_HUNDREDTHS_PER_TIER +
      (coachGrowth ? Math.round(coachGrowth.amount * 100) : 0) +
      specBonus(spec, "amountHundredths")) / 100,
    // Only the Second Chance Programme specialisation retries failed rolls.
    retryChance: specBonus(spec, "retryChance")
  };
}

function developmentRollSucceeds(random, chance, retryChance) {
  if (random() < chance) return true;
  if (retryChance <= 0) return false;
  if (retryChance < 1 && random() >= retryChance) return false;
  return random() < chance;
}

function academyLevelBenefits(hub, state) {
  return Array.from({ length: MAX_ACADEMY_TIER }, (_unused, index) => {
    const level = index + 1;
    const upgradeCost = level === 1 ? INITIAL_COST : UPGRADE_COSTS[level - 1];
    return {
      level,
      capacity: CAPACITY_BY_TIER[level],
      weeklyChancePercent: academyLevelChancePercent(level),
      ratingGain: level * ACADEMY_AMOUNT_HUNDREDTHS_PER_TIER / 100,
      cost: academyPrice(hub, state, upgradeCost)
    };
  });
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

function addMonthsToDate(date, months) {
  const value = new Date(String(date) + "T00:00:00Z");
  if (!Number.isFinite(value.getTime())) return null;
  const day = value.getUTCDate();
  value.setUTCDate(1);
  value.setUTCMonth(value.getUTCMonth() + months);
  const daysInMonth = new Date(Date.UTC(
    value.getUTCFullYear(), value.getUTCMonth() + 1, 0
  )).getUTCDate();
  value.setUTCDate(Math.min(day, daysInMonth));
  return value.toISOString().slice(0, 10);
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

function isValidLoanOfferLength(fixtures) {
  const count = Number(fixtures);
  return LOAN_FIXTURE_OPTIONS.includes(count) || LEGACY_LOAN_FIXTURE_OPTIONS.includes(count);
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

function notifyStaffReworkFinanceChanged(hub, state) {
  const engine = hub && hub.engine;
  if (!engine || typeof engine.staffReworkFinanceChanged !== "function") return;
  try {
    engine.staffReworkFinanceChanged(state);
  } catch (error) {
    if (typeof hub.log === "function") {
      hub.log("Youth Academy could not refresh Staff Rework finances: " + error.message);
    }
  }
}

function recordExpense(hub, state, amount, note) {
  if (!Array.isArray(state.ledger)) state.ledger = [];
  const entry = { date: state.currentDate || null, kind: "facility", amount: -amount, note };
  state.ledger.push(entry);
  const engine = hub && hub.engine;
  if (engine && typeof engine.staffReworkRecordFinancialTransaction === "function") {
    try {
      engine.staffReworkRecordFinancialTransaction(
        state, entry.kind, entry.amount, entry.note, entry.date
      );
    } catch (error) {
      if (typeof hub.log === "function") {
        hub.log("Youth Academy could not record a Staff Rework finance transaction: " + error.message);
      }
    }
  }
}

function reportMail(state, report) {
  if (!Array.isArray(state.inbox)) state.inbox = [];
  const id = Number.isInteger(state.nextId) && state.nextId > 0 ? state.nextId : 1;
  state.nextId = id + 1;
  const region = regionName(state, report.region);
  const location = report.country ? report.country + " · " + region : region;
  const months = Number(report.durationMonths) || 1;
  const duration = months + (months === 1 ? " month" : " months");
  const found = report.prospects.length;
  const trials = !!report.openTrials;
  const scout = report.scoutName || "Your scout";
  state.inbox.push({
    id,
    date: state.currentDate,
    unread: true,
    resolved: false,
    type: "board",
    title: found
      ? (trials ? "Open Trials report: " : "Youth scouting report: ") + location
      : "Youth scouting report: " + location + " - no prospects found",
    body: found
      ? (trials ? "Your Open Trials found " : "Your scout found ") + found +
        (found === 1 ? " prospect" : " prospects") + " in " + location +
        (trials ? "" : " after a " + months + "-month search") +
        ". Visit Squad > Youth Academy to review and sign prospects."
      : scout + " searched " + location + " for " + duration + " but was unable to find any " +
        "youth prospects. The search fee is not refunded. Searches of 4 or 6 months always " +
        "find at least one prospect.",
    data: { rlcYouthReport: report.id }
  });
  report.mailId = id;
}

// Returns a `width`-wide estimate window that contains `value` at a random (seeded)
// position, so the midpoint of the window does not reveal the true value. The window is
// shifted, never truncated, at the bounds so the clamp does not leak the value either.
function scoutEstimateRange(random, value, width, floor, ceiling) {
  const span = Math.max(0, Math.floor(width));
  let min = value - randomInt(random, 0, span);
  let max = min + span;
  if (min < floor) {
    min = floor;
    max = min + span;
  }
  if (max > ceiling) {
    max = ceiling;
    min = max - span;
  }
  return { min: Math.max(floor, min), max: Math.min(ceiling, max) };
}

function generateReport(hub, academy, state, assignment, month, options) {
  const staffScout = options && options.scout || staffScoutById(hub, state, assignment.scoutId);
  if (!staffScout) return null;
  const random = randomFor("youth-academy:" + academy.randomSeed + ":" + assignment.id + ":" + month);
  const scoutTier = SCOUT_RANGE_WIDTHS[staffScout.tier] ? staffScout.tier : "bad";
  const countRange = options && options.countRange
    ? options.countRange
    : assignment.legacyScouting
      ? LEGACY_SCOUT_PROSPECT_COUNTS[scoutTier]
      : SCOUT_PROSPECT_COUNTS_BY_DURATION[assignment.durationMonths];
  if (!countRange) throw new RangeError("Invalid Youth Academy scouting duration.");
  const count = randomInt(random, countRange[0], countRange[1]);
  const scoutRangeWidth = SCOUT_RANGE_WIDTHS[scoutTier];
  const ratingRangeWidth = SCOUT_RATING_RANGE_WIDTHS[scoutTier];
  const differentRegion = assignment.differentRegionSearch == null
    ? regionIsDifferentFromClub(hub.engine, state, assignment.region)
    : assignment.differentRegionSearch;
  const eyeForTalent = scoutEyeForTalent(state, staffScout);
  // Phase D: the assigned scout's regional specialism applies when the search
  // targets that region.
  const specialismPoints = staffScout.specialism === assignment.region
    ? SCOUT_SPECIALISM_POINTS[scoutTier] || 0 : 0;
  const potentialQualityOdds = scoutProspectQualityOdds(
    scoutTier, differentRegion, eyeForTalent, specialismPoints
  );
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
    const potentialBase = generateProspectPotentialBase(
      random, rating, scoutTier, differentRegion, eyeForTalent, specialismPoints
    );
    const potential = Math.min(99, potentialBase + coachBonus);
    const style = assignment.playstyle === "any"
      ? STYLE_IDS[randomInt(random, 0, STYLE_IDS.length - 1)]
      : assignment.playstyle;
    const styleProfile = chooseStyleProfile(random, style);
    const rangeRandom = randomFor("youth-academy-range:" + academy.randomSeed + ":" +
      assignment.id + ":" + month + ":" + i);
    const ratingRange = scoutEstimateRange(rangeRandom, rating, ratingRangeWidth, 40, 69);
    const potentialRange = scoutEstimateRange(
      rangeRandom, potential, scoutRangeWidth, ratingRange.min, 99
    );
    const potentialMin = potentialRange.min;
    const potentialMax = potentialRange.max;
    prospects.push({
      id: academy.nextProspectId++,
      name: makeHandle(random, usedNames),
      age: 15,
      rating,
      ratingMin: ratingRange.min,
      ratingMax: ratingRange.max,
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
  const report = {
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
    durationMonths: assignment.durationMonths || 1,
    differentRegionSearch: differentRegion,
    potentialQualityOdds,
    youthCoachTier,
    coachBonus,
    prospects
  };
  if (options && options.openTrials) report.openTrials = Object.assign({}, options.openTrials);
  return report;
}

function tickReports(hub, state) {
  const academy = academyData(hub, state);
  const currentDate = String(state.currentDate || "").slice(0, 10);
  const currentMonth = monthOf(state.currentDate);
  if (!currentMonth || !/^\d{4}-\d{2}-\d{2}$/.test(currentDate) || academy.tier === 0) return [];
  const completedAssignments = new Set();
  const deliveredScouts = [];
  for (const assignment of academy.assignments.slice()) {
    if (!assignment || !assignment.nextReportMonth) continue;
    const completionDate = /^\d{4}-\d{2}-\d{2}$/.test(String(assignment.completionDate || ""))
      ? assignment.completionDate
      : null;
    const isComplete = completionDate
      ? completionDate <= currentDate
      : assignment.nextReportMonth <= currentMonth;
    if (isComplete) {
      const reportMonth = completionDate ? monthOf(completionDate) : assignment.nextReportMonth;
      const report = generateReport(hub, academy, state, assignment, reportMonth);
      if (report) {
        academy.reports.push(report);
        reportMail(state, report);
        // Staff Rework XP: report the delivering scout so the scout earns XP.
        if (report.scoutId != null) deliveredScouts.push(report.scoutId);
      }
      completedAssignments.add(assignment);
    }
  }
  if (completedAssignments.size) {
    academy.assignments = academy.assignments.filter((assignment) =>
      !assignment || !completedAssignments.has(assignment));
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
  return deliveredScouts;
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
      age: Number.isFinite(Number(prospect.age)) ? Number(prospect.age) : null,
      startingRating: rating,
      currentRating: rating,
      ratingGain: 0,
      successfulRolls: 0,
      successfulRollsComplete: true
    };
    academy.developmentProgress.push(entry);
  } else if (!Number.isInteger(entry.successfulRolls)) {
    entry.successfulRolls = 0;
    entry.successfulRollsComplete = false;
  } else if (typeof entry.successfulRollsComplete !== "boolean") {
    entry.successfulRollsComplete = true;
  }
  if (entry.age == null && Number.isFinite(Number(prospect.age))) {
    entry.age = Number(prospect.age);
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
      ". Visit Squad > Youth Academy to review rating gains.",
    data: { rlcYouthDevelopmentReport: report.id }
  });
  report.mailId = id;
}

function closeDevelopmentMonth(hub, state, academy) {
  const month = academy.developmentMonth;
  if (!month) return;
  const activeAcademyIds = new Set(academy.academyProspects
    .filter((prospect) => prospect && prospect.status === "academy")
    .map((prospect) => Number(prospect.id)));
  const monthlyProspects = academy.developmentProgress.filter((entry) =>
    entry && activeAcademyIds.has(Number(entry.prospectId)));
  if (monthlyProspects.length) {
    const report = {
      id: Number.isInteger(academy.nextDevelopmentReportId) ? academy.nextDevelopmentReportId : 1,
      month,
      date: state.currentDate,
      coachTier: bestStaffTier(hub, state, "youth_coach"),
      prospects: monthlyProspects.map((entry) => Object.assign({}, entry))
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
  if (academy.tier === 0 || !currentMonth || !/^\d{4}-\d{2}-\d{2}$/.test(currentDate)) return 0;
  if (!academy.developmentMonth) academy.developmentMonth = currentMonth;
  if (!academy.developmentLastDate) {
    academy.developmentLastDate = currentDate;
    return 0;
  }
  if (daysBetween(academy.developmentLastDate, currentDate) < 0) {
    academy.developmentLastDate = currentDate;
    return 0;
  }

  const coachTier = bestStaffTier(hub, state, "youth_coach");
  // Phase C: the best Youth Development Coach's Teaching attribute scales the
  // weekly growth chance; a missing attribute counts as 10 (neutral).
  const teachingMultiplier = youthCoachTeachingMultiplier(hub, state);
  // While rent is unpaid past the limit, weeks still pass (so a resumed Academy does not
  // replay them) but no prospect rolls for development.
  const suspended = rentSuspended(academy);
  let weekDate = addDays(academy.developmentLastDate, 7);
  let weeksProcessed = 0;
  // Staff Rework XP: growth weeks (weeks where development could roll) are
  // reported after the advance so the Youth Development Coach earns XP. A
  // week only counts while the academy roster has at least one enrolled
  // prospect: no prospects means no development work, so no coach XP.
  const hasDevelopmentProspects = academy.academyProspects.some((prospect) =>
    prospect && prospect.status === "academy");
  let growthWeeks = 0;
  while (weekDate && weekDate <= currentDate && weeksProcessed++ < 520) {
    if (!suspended && hasDevelopmentProspects) growthWeeks += 1;
    const weekMonth = monthOf(weekDate);
    while (academy.developmentMonth && academy.developmentMonth < weekMonth) {
      closeDevelopmentMonth(hub, state, academy);
    }
    for (const prospect of suspended ? [] : academy.academyProspects) {
      if (!prospect || prospect.status !== "academy") continue;
      const entry = developmentEntry(academy, prospect);
      const growth = academyGrowthForLevel(
        academy.tier, prospect.age, coachTier, academySpec(academy), teachingMultiplier
      );
      entry.age = Number.isFinite(Number(prospect.age)) ? Number(prospect.age) : entry.age;
      const random = randomFor(
        "youth-academy-development:" + academy.randomSeed + ":" + prospect.id + ":" + weekDate
      );
      const rating = Number.isFinite(Number(prospect.ratingExact))
        ? Number(prospect.ratingExact)
        : Number(prospect.rating) || 0;
      const ceiling = reachablePotential(prospect, rating);
      let currentRating = rating;
      let increase = 0;
      let successfulRolls = 0;
      while (currentRating < ceiling && developmentRollSucceeds(
        random, growth.chance, growth.retryChance
      )) {
        const gain = Math.min(growth.amount, ceiling - currentRating);
        currentRating += gain;
        increase += gain;
        successfulRolls++;
      }
      if (increase <= 0) continue;
      prospect.ratingExact = currentRating;
      prospect.rating = displayRating(prospect.ratingExact, prospect.rating);
      entry.currentRating = prospect.ratingExact;
      entry.ratingGain += increase;
      entry.successfulRolls += successfulRolls;
    }
    academy.developmentLastDate = weekDate;
    weekDate = addDays(weekDate, 7);
  }
  while (academy.developmentMonth && academy.developmentMonth < currentMonth) {
    closeDevelopmentMonth(hub, state, academy);
  }
  return growthWeeks;
}

function ageAcademyProspects(hub, state) {
  const academy = academyData(hub, state);
  for (const prospect of academy.academyProspects) {
    if (!prospect || prospect.status !== "academy") continue;
    const age = Number(prospect.age);
    if (Number.isFinite(age)) {
      prospect.age = age + 1;
      const progress = academy.developmentProgress.find((entry) =>
        entry && Number(entry.prospectId) === Number(prospect.id));
      if (progress) progress.age = prospect.age;
    }
  }
}

function expireUnenrolledReportProspects(hub, state) {
  const academy = academyData(hub, state);
  academy.reports = academy.reports.filter((report) => {
    if (!report || !Array.isArray(report.prospects)) return false;
    report.prospects = report.prospects.filter((prospect) =>
      prospect && (prospect.status === "academy" || prospect.status === "signed"));
    return report.prospects.length > 0;
  });
}

function rentForPaid(hub, state, paid) {
  const base = Math.round((Number(paid) || 0) * RENT_RATE);
  return Math.round(base * (1 - engineerDiscount(hub, state)));
}

function monthlyRent(hub, state, academy) {
  return rentForPaid(hub, state, academy.paid);
}

function rentSuspended(academy) {
  return academy.tier > 0 && (Number(academy.rentArrears) || 0) > 0 &&
    (Number(academy.rentMissedMonths) || 0) >= RENT_SUSPEND_AFTER_MISSED_MONTHS;
}

function formatClubMoney(hub, amount) {
  try {
    const league = hub.scope("league");
    if (league && typeof league.fmtMoney === "function") return league.fmtMoney(amount);
  } catch (error) {
    // Fall through to a plain number when the game formatter is unavailable.
  }
  return String(Math.round(Number(amount) || 0));
}

function sendRentMail(hub, state, title, body) {
  appendLoanInboxMessage(state, title, body, { rlcYouthAcademyRent: true });
}

function sendRentMissedMail(hub, state, academy) {
  const missed = academy.rentMissedMonths;
  const owed = formatClubMoney(hub, academy.rentArrears);
  if (missed >= RENT_SUSPEND_AFTER_MISSED_MONTHS) {
    sendRentMail(hub, state, "Youth Academy suspended: rent unpaid",
      "The Youth Academy rent has gone unpaid for " + missed + " months (outstanding: " + owed +
      "). Prospect development, new Academy searches and upgrades are suspended until the " +
      "outstanding rent is paid. Pay it from Staff > Pay now, or let a Financial Director's " +
      "auto-pay settle it.");
  } else {
    sendRentMail(hub, state, "Youth Academy rent unpaid (" + missed + " of " +
      RENT_SUSPEND_AFTER_MISSED_MONTHS + ")",
      "The club could not cover this month's Youth Academy rent (outstanding: " + owed +
      "). After " + RENT_SUSPEND_AFTER_MISSED_MONTHS + " consecutive missed payments, Academy " +
      "development, new searches and upgrades are suspended until the rent is paid.");
  }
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
      const wasSuspended = rentSuspended(academy);
      team.budget = Math.round(budget - totalDue);
      recordExpense(hub, state, totalDue, "Youth Academy rent and upkeep");
      academy.rentArrears = 0;
      academy.rentMissedMonths = 0;
      if (wasSuspended) {
        sendRentMail(hub, state, "Youth Academy reopened",
          "The outstanding Youth Academy rent has been paid. Prospect development, searches " +
          "and upgrades have resumed.");
      }
    } else if (rent > 0) {
      academy.rentArrears = arrears + rent;
      academy.rentMissedMonths = (Number(academy.rentMissedMonths) || 0) + 1;
      // Mail for each miss up to and including the suspension, not for every later month.
      if (academy.rentMissedMonths <= RENT_SUSPEND_AFTER_MISSED_MONTHS) {
        sendRentMissedMail(hub, state, academy);
      }
    }
    academy.rentMonth = dueMonth;
    dueMonth = nextMonth(dueMonth);
  }
}

// Settles all outstanding Academy rent at once. Used by Staff Rework's Pay now and
// the Financial Director's auto-pay so Academy arrears are not left behind.
function payRentArrears(hub, engine, state) {
  if (!isManager(engine, state)) {
    return { ok: false, error: "Youth Academy is only available in Manager Career." };
  }
  const academy = academyData(hub, state);
  const due = Math.round(Number(academy.rentArrears) || 0);
  if (academy.tier === 0 || due <= 0) return { ok: true, paid: 0 };
  const team = currentTeam(engine, state);
  if (!team || (Number(team.budget) || 0) < due) {
    return { ok: false, error: "The club cannot cover the outstanding Youth Academy rent." };
  }
  const wasSuspended = rentSuspended(academy);
  team.budget = Math.round((Number(team.budget) || 0) - due);
  recordExpense(hub, state, due, "Youth Academy rent and upkeep (arrears)");
  academy.rentArrears = 0;
  academy.rentMissedMonths = 0;
  if (wasSuspended) {
    sendRentMail(hub, state, "Youth Academy reopened",
      "The outstanding Youth Academy rent has been paid. Prospect development, searches " +
      "and upgrades have resumed.");
  }
  return { ok: true, paid: due };
}

function chargeAcademy(hub, state, team, cost, note) {
  team.budget = Math.round((Number(team.budget) || 0) - cost);
  recordExpense(hub, state, cost, note);
}

function chooseAcademySpec(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const id = String(payload && payload.spec || "");
  if (academy.tier === 0) return { ok: false, error: "The Youth Academy must be built first." };
  if (academy.tier < SPEC_UNLOCK_TIER) {
    return { ok: false, error: "Specialisations unlock at Academy Level " + SPEC_UNLOCK_TIER + "." };
  }
  if (!Object.prototype.hasOwnProperty.call(ACADEMY_SPECS, id)) {
    return { ok: false, error: "Unknown Academy specialisation." };
  }
  if (academySpec(academy)) return { ok: false, error: "The Academy already has a specialisation." };
  if (rentSuspended(academy)) return { ok: false, error: "The Youth Academy is suspended until its outstanding rent is paid." };
  const team = currentTeam(engine, state);
  if (!team) return { ok: false, error: "No club found." };
  const cost = specCost(hub, state, id, 1);
  if ((Number(team.budget) || 0) < cost) return { ok: false, error: "Not enough club budget." };
  chargeAcademy(hub, state, team, cost, "Youth Academy specialisation: " + ACADEMY_SPECS[id].name + " (Rank I)");
  academy.spec = { id, rank: 1 };
  academy.specPaid = (Number(academy.specPaid) || 0) + cost;
  return { ok: true, spec: { id, rank: 1 }, cost, capacity: academyCapacity(academy) };
}

function upgradeAcademySpec(hub, engine, state) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const spec = academySpec(academy);
  if (academy.tier === 0) return { ok: false, error: "The Youth Academy must be built first." };
  if (!spec) return { ok: false, error: "Choose a specialisation first." };
  if (spec.rank >= 2) return { ok: false, error: "The specialisation is already at Rank II." };
  if (academy.tier < SPEC_UPGRADE_TIER) {
    return { ok: false, error: "Rank II unlocks at Academy Level " + SPEC_UPGRADE_TIER + "." };
  }
  if (rentSuspended(academy)) return { ok: false, error: "The Youth Academy is suspended until its outstanding rent is paid." };
  const team = currentTeam(engine, state);
  if (!team) return { ok: false, error: "No club found." };
  const cost = specCost(hub, state, spec.id, 2);
  if ((Number(team.budget) || 0) < cost) return { ok: false, error: "Not enough club budget." };
  chargeAcademy(hub, state, team, cost, "Youth Academy specialisation: " + ACADEMY_SPECS[spec.id].name + " (Rank II)");
  academy.spec = { id: spec.id, rank: 2 };
  academy.specPaid = (Number(academy.specPaid) || 0) + cost;
  return { ok: true, spec: { id: spec.id, rank: 2 }, cost, capacity: academyCapacity(academy) };
}

function switchAcademySpec(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const id = String(payload && payload.spec || "");
  const current = academySpec(academy);
  if (academy.tier === 0) return { ok: false, error: "The Youth Academy must be built first." };
  if (!current) return { ok: false, error: "Choose a specialisation first." };
  if (!Object.prototype.hasOwnProperty.call(ACADEMY_SPECS, id)) {
    return { ok: false, error: "Unknown Academy specialisation." };
  }
  if (id === current.id) return { ok: false, error: "The Academy already has this specialisation." };
  if (rentSuspended(academy)) return { ok: false, error: "The Youth Academy is suspended until its outstanding rent is paid." };
  const season = Number(state.season) || 0;
  if (academy.specSwitchSeason === season) {
    return { ok: false, error: "The specialisation can be changed again when the next season starts." };
  }
  const blockedPlaces = specSwitchBlockedPlaces(academy);
  if (blockedPlaces > 0) {
    return { ok: false, error: "Free up " + blockedPlaces + " Academy place" + (blockedPlaces === 1 ? "" : "s") +
      " before switching away from Residence." };
  }
  const team = currentTeam(engine, state);
  if (!team) return { ok: false, error: "No club found." };
  const cost = academyPrice(hub, state, SPEC_SWITCH_COST);
  if ((Number(team.budget) || 0) < cost) return { ok: false, error: "Not enough club budget." };
  chargeAcademy(hub, state, team, cost, "Youth Academy specialisation switch: " +
    ACADEMY_SPECS[current.id].name + " to " + ACADEMY_SPECS[id].name);
  // The new specialisation always starts at Rank I; ranks bought for the old one are not refunded.
  academy.spec = { id, rank: 1 };
  academy.specPaid = (Number(academy.specPaid) || 0) + cost;
  academy.specSwitchSeason = season;
  return { ok: true, spec: { id, rank: 1 }, cost, capacity: academyCapacity(academy) };
}

// Residence adds places. Switching away is blocked while more prospects are enrolled than the
// Academy's level alone can hold.
function specSwitchBlockedPlaces(academy) {
  const current = academySpec(academy);
  if (!current || current.id !== "residence") return 0;
  return Math.max(0, academy.academyProspects.length - (CAPACITY_BY_TIER[academy.tier] || 0));
}

function openTrialsState(academy, state) {
  const season = Number(state.season) || 0;
  if (academy.openTrials.season !== season) academy.openTrials = { season, used: [] };
  return academy.openTrials;
}

function runOpenTrials(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const spec = academySpec(academy);
  if (academy.tier === 0) return { ok: false, error: "The Youth Academy must be built first." };
  if (!spec || spec.id !== "open_trials") {
    return { ok: false, error: "Open Trials is not this Academy's specialisation." };
  }
  if (rentSuspended(academy)) return { ok: false, error: "The Youth Academy is suspended until its outstanding rent is paid." };
  const kind = payload && payload.kind === "abroad" ? "abroad" : "home";
  if (kind === "abroad" && spec.rank < 2) {
    return { ok: false, error: "Overseas trials unlock with Open Trials Rank II." };
  }
  const trials = openTrialsState(academy, state);
  if (trials.used.includes(kind)) {
    return { ok: false, error: "This trial has already been run this season." };
  }
  const team = currentTeam(engine, state);
  if (!team) return { ok: false, error: "No club found." };
  const playstyle = String(payload && payload.playstyle || "any");
  if (playstyle !== "any" && !STYLE_IDS.includes(playstyle)) {
    return { ok: false, error: "Invalid playstyle." };
  }
  const month = monthOf(state.currentDate);
  if (!month) return { ok: false, error: "The career date is invalid." };
  let region;
  let cost = 0;
  if (kind === "home") {
    region = team.region;
    if (!region) return { ok: false, error: "The club has no region." };
  } else {
    region = String(payload && payload.region || "");
    if (!(state.regions || []).some((item) => item && item.id === region) ||
        !regionIsDifferentFromClub(engine, state, region)) {
      return { ok: false, error: "Choose a region other than your own for an overseas trial." };
    }
    cost = scoutSearchCost(hub, engine, state, 2, region);
    if ((Number(team.budget) || 0) < cost) {
      return { ok: false, error: "Not enough club budget for an overseas trial." };
    }
  }
  const definition = ACADEMY_SPECS.open_trials;
  const index = spec.rank - 1;
  const assignment = {
    id: "trials:" + (Number(state.season) || 0) + ":" + kind,
    scoutId: null,
    scoutName: "Open Trials",
    region,
    country: null,
    playstyle,
    durationMonths: 0,
    differentRegionSearch: kind === "abroad"
  };
  const report = generateReport(hub, academy, state, assignment, month, {
    scout: { id: null, name: "Open Trials", tier: definition.scoutTier[index] },
    countRange: definition.prospects[index],
    openTrials: { rank: spec.rank, kind }
  });
  if (!report) return { ok: false, error: "The trial could not be run." };
  if (cost > 0) {
    chargeAcademy(hub, state, team, cost, "Youth Academy Open Trials: " + regionName(state, region));
  }
  trials.used.push(kind);
  academy.reports.push(report);
  reportMail(state, report);
  return { ok: true, kind, prospects: report.prospects.length, cost, reportId: report.id };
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
    if (academy.tier >= MAX_ACADEMY_TIER) return { ok: false, error: "The Youth Academy is already at its maximum level." };
    if (rentSuspended(academy)) return { ok: false, error: "The Youth Academy is suspended until its outstanding rent is paid." };
    cost = academyPrice(hub, state, UPGRADE_COSTS[academy.tier]);
    nextTier = academy.tier + 1;
  }
  if ((Number(team.budget) || 0) < cost) return { ok: false, error: "Not enough club budget." };
  team.budget = Math.round((Number(team.budget) || 0) - cost);
  academy.tier = nextTier;
  academy.paid = (Number(academy.paid) || 0) + cost;
  if (!academy.rentMonth) academy.rentMonth = monthOf(state.currentDate);
  recordExpense(hub, state, cost, "Youth Academy Tier " + [
    "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"
  ][nextTier - 1]);
  return { ok: true, tier: nextTier, capacity: academyCapacity(academy), cost };
}

function assignScout(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  if (academy.tier === 0) return { ok: false, error: "The Youth Academy must be built first." };
  if (rentSuspended(academy)) return { ok: false, error: "The Youth Academy is suspended until its outstanding rent is paid." };
  const region = String(payload.region || "");
  const playstyle = String(payload.playstyle || "any");
  const country = payload.country ? countryRegions.canonicalCountry(payload.country) : null;
  const resolvedRegion = country ? countryRegions.regionForCountry(country) : region;
  const durationMonths = payload.durationMonths == null ? 2 : Number(payload.durationMonths);
  if ((payload.country && !country) ||
      !(state.regions || []).some((item) => item && item.id === resolvedRegion) ||
      (playstyle !== "any" && !STYLE_IDS.includes(playstyle)) ||
      !SCOUT_DURATIONS.includes(durationMonths)) {
    return { ok: false, error: "Invalid country, region, playstyle, or scouting duration." };
  }
  const assignedDate = String(state.currentDate || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(assignedDate) || !monthOf(assignedDate)) {
    return { ok: false, error: "The career date is invalid." };
  }
  const completionDate = addMonthsToDate(assignedDate, durationMonths);
  if (!completionDate) return { ok: false, error: "The career date is invalid." };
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
  const cost = scoutSearchCost(hub, engine, state, durationMonths, resolvedRegion);
  const team = currentTeam(engine, state);
  if (!team || (Number(team.budget) || 0) < cost) {
    return { ok: false, error: "Not enough club budget for this Academy scout search." };
  }
  team.budget = Math.round((Number(team.budget) || 0) - cost);
  recordExpense(hub, state, cost, "Youth Academy scout search: " +
    (country || resolvedRegion.toUpperCase()) + " (" + durationMonths + " months)");
  const assignment = {
    id: academy.nextScoutId++,
    scoutId: scout.id,
    scoutName: scout.name,
    region: resolvedRegion,
    country: country || null,
    playstyle,
    durationMonths,
    assignedDate,
    completionDate,
    differentRegionSearch: regionIsDifferentFromClub(engine, state, resolvedRegion),
    cost,
    nextReportMonth: monthOf(completionDate)
  };
  academy.assignments.push(assignment);
  return { ok: true, assignment };
}

function unassignScout(hub, engine, state, scout) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const before = academy.assignments.length;
  const scoutId = Number(scout);
  let removed = null;
  if (Number.isInteger(scoutId) && scoutId > 0) {
    removed = academy.assignments.find((item) => item && Number(item.id) === scoutId) || null;
    academy.assignments = academy.assignments.filter((item) => !item || Number(item.id) !== scoutId);
  } else {
    removed = academy.assignments.find((item) => item && item.region === String(scout || "")) || null;
    academy.assignments = academy.assignments.filter((item) => !item || item.region !== String(scout || ""));
  }
  return before === academy.assignments.length
    ? { ok: false, error: "No matching academy scout was found." }
    : { ok: true, forfeitedCost: Math.max(0, Number(removed && removed.cost) || 0) };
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

function findTeam(engine, state, id) {
  if (typeof engine.teamById === "function") return engine.teamById(state, id);
  return (state.teams || []).find((team) => team && String(team.id) === String(id)) || null;
}

function hasId(ids, id) {
  return Array.isArray(ids) && ids.some((item) => String(item) === String(id));
}

function activeLoanForPlayer(academy, playerId) {
  return academy.loans.find((loan) => loan && String(loan.playerId) === String(playerId)) || null;
}

function reservedLoanSlots(state, teamId) {
  return loanSystem.parentLoanReservations(state, teamId).length;
}

function reservedLoanImports(engine, state, team) {
  return loanSystem.parentLoanImportReservations(engine, state, team.id);
}

function loanManagerCapacity(state) {
  return loanSystem.loanManagerCapacity(state);
}

function loanManagerTier(state) {
  return loanSystem.loanManagerTier(state) || STAFF_TIERS[0];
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
    .map((id) => findPlayer(state, engine, id))
    .filter((player) => player && !player.retired && isImportForTeam(player, team))
    .length;
}

function warnInvalidSeasonDates(hub, academy, state) {
  const season = String(state && state.season || "unknown");
  if (academy.loanSeasonDateWarning === season) return;
  academy.loanSeasonDateWarning = season;
  if (typeof hub.log === "function") {
    hub.log("Youth Academy could not determine the season dates for loan scheduling; a valid startDate and season are required.");
  }
}

function seasonOfferOptions(remainingFixtures) {
  return loanSchedule.seasonOfferOptions(remainingFixtures);
}

function appendLoanInboxMessage(state, title, body, data) {
  if (!Array.isArray(state.inbox)) state.inbox = [];
  const maxInboxId = state.inbox.reduce((max, message) =>
    Math.max(max, Number(message && message.id) || 0), 0);
  const id = Math.max(Number(state.nextId) || 1, maxInboxId + 1);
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

function appendLoanOfferMail(state, offer) {
  const split = offer.wageSplit || loanSystem.loanWageSplit(null);
  appendLoanInboxMessage(state, "Loan offer for " + offer.playerName,
    offer.clubName + " have offered to loan " + offer.playerName + " for " +
      offer.fixtures + " fixtures with a weekly wage split of " + split.parentPercent +
      "% for your club and " + split.hostPercent + "% for the host. Review the offer in Transfers > Youth Loans.",
    { rlcYouthLoanOffer: offer.id });
}

function monthlyLoanStats(loan, month) {
  if (!loan.monthlyReportData || typeof loan.monthlyReportData !== "object") {
    loan.monthlyReportData = {};
  }
  if (!loan.monthlyReportData[month]) {
    loan.monthlyReportData[month] = {
      fixtures: 0,
      wins: 0,
      losses: 0,
      aggregateSwiss: 0,
      ratingBefore: null,
      ratingAfter: null,
      ratingGain: 0,
      returnMessage: null,
      rollsByTier: {}
    };
  }
  return loan.monthlyReportData[month];
}

function recordLoanMonthlyProgress(hub, state, loan, development, fixture, returnMessage, aggregateSwiss) {
  const month = monthOf((aggregateSwiss ? null : fixture.date) || state.currentDate);
  if (!month) return;
  if (!loan.reportMonth) loan.reportMonth = month;
  const stats = monthlyLoanStats(loan, month);
  stats.fixtures++;
  if (development.outcome === "win") stats.wins++;
  else stats.losses++;
  if (aggregateSwiss) stats.aggregateSwiss++;
  const tierRolls = stats.rollsByTier[development.managerTier] ||
    (stats.rollsByTier[development.managerTier] = { wins: 0, losses: 0 });
  if (development.outcome === "win") tierRolls.wins++;
  else tierRolls.losses++;
  if (stats.ratingBefore == null) stats.ratingBefore = development.ratingBefore;
  stats.ratingAfter = development.ratingAfter;
  stats.ratingGain += Number(development.ratingGain) || 0;
  stats.returnMessage = returnMessage || stats.returnMessage;
  if (loan.fixturesRemaining <= 0 && loan.returnReason === "completed" && !loan.finalReportSent) {
    let reportMonth = loan.reportMonth || month;
    let monthsSent = 0;
    while (reportMonth < month && monthsSent < 36) {
      const previousStats = monthlyLoanStats(loan, reportMonth);
      appendLoanMonthlyMail(state, loan, reportMonth, previousStats);
      delete loan.monthlyReportData[reportMonth];
      reportMonth = nextMonth(reportMonth);
      monthsSent++;
    }
    appendLoanMonthlyMail(state, loan, month, stats, true);
    delete loan.monthlyReportData[month];
    loan.reportMonth = nextMonth(month);
    loan.finalReportSent = true;
  }
  if (loan.status === "returned") {
    const academy = academyData(hub, state);
    const archivedLoan = academy && academy.loanHistory.find((item) =>
      item && Number(item.id) === Number(loan.id));
    if (archivedLoan) Object.assign(archivedLoan, loan);
  }
}

function appendLoanMonthlyMail(state, loan, month, stats, finalReport) {
  stats = stats || monthlyLoanStats(loan, month);
  const summary = stats.fixtures
    ? loan.hostClubName + " completed " + stats.fixtures +
      (stats.fixtures === 1 ? " host-club fixture in " : " host-club fixtures in ") + month +
      ": " + stats.wins + (stats.wins === 1 ? " win, " : " wins, ") +
      stats.losses + (stats.losses === 1 ? " loss." : " losses.")
    : "No host-club fixtures were recorded for " + month + ".";
  const rollSummary = Object.entries(stats.rollsByTier).map(([tier, counts]) => {
    const tierIndex = STAFF_TIERS.indexOf(tier);
    const tierName = tierIndex >= 0 ? ["I", "II", "III"][tierIndex] : "I";
    const odds = LOAN_DEVELOPMENT_ODDS[tier] || LOAN_DEVELOPMENT_ODDS.bad;
    const rolls = [];
    if (counts.wins) rolls.push(counts.wins + (counts.wins === 1 ? " win roll" : " win rolls") +
      " at " + Math.round(odds.win * 100) + "%");
    if (counts.losses) rolls.push(counts.losses + (counts.losses === 1 ? " loss roll" : " loss rolls") +
      " at " + Math.round(odds.loss * 100) + "%");
    return rolls.length ? "Tier " + tierName + ": " + rolls.join(", ") + "." : null;
  }).filter(Boolean);
  const ratingBefore = stats.ratingBefore == null ? NaN : Number(stats.ratingBefore);
  const ratingAfter = stats.ratingAfter == null ? NaN : Number(stats.ratingAfter);
  const ratingSummary = Number.isFinite(ratingBefore) && Number.isFinite(ratingAfter)
    ? "Rating: " + ratingBefore.toFixed(2) + " to " + ratingAfter.toFixed(2) + "."
    : null;
  const developmentSummary = stats.ratingGain > 0
    ? "Development this month: +" + Number(stats.ratingGain).toFixed(2) + " rating."
    : "No rating gain this month.";
  const wageSplit = loanSystem.loanWageSplit(loan);
  let endStatus = stats.returnMessage;
  if (!endStatus && loan.returnPending) {
    endStatus = "The loan term is complete; return is pending.";
  } else if (!endStatus && loan.status === "returned") {
    endStatus = loan.returnReason === "recalled"
      ? "The player was recalled and has returned to your club."
      : "The loan has ended and the player has returned to your club.";
  } else if (!endStatus) {
    endStatus = loan.fixturesRemaining + " host-club fixtures remain.";
  }
  const body = [
    summary,
    ...rollSummary,
    developmentSummary,
    "Weekly wage split (parent club / host club): " + wageSplit.parentPercent +
      "% / " + wageSplit.hostPercent + "%.",
    ratingSummary,
    endStatus
  ].filter(Boolean).join(" ");
  const title = finalReport ? "Loan Manager final report: " : "Loan Manager monthly report: ";
  appendLoanInboxMessage(state, title + loan.playerName + " (" + month + ")", body, {
    rlcYouthLoanId: loan.id,
    rlcYouthLoanMonth: month,
    rlcYouthLoanFinal: finalReport === true
  });
}

function tickLoanMonthlyReports(hub, state) {
  const currentMonth = monthOf(state.currentDate);
  if (!currentMonth) return;
  const academy = academyData(hub, state);
  for (const loan of academy.loans.concat(academy.loanHistory)) {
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
      const stats = monthlyLoanStats(loan, reportMonth);
      appendLoanMonthlyMail(state, loan, reportMonth, stats);
      delete loan.monthlyReportData[reportMonth];
      reportMonth = nextMonth(reportMonth);
      monthsSent++;
    }
    loan.reportMonth = reportMonth;
  }
}

function loanHostCandidates(engine, state, player) {
  return (state.teams || []).filter((team) => {
    if (!team || String(team.id) === String(state.userTeamId) || team.national || !team.region) return false;
    if (!Array.isArray(team.playerIds) || team.playerIds.length >= ROSTER_MAX) return false;
    return importCount(engine, state, team) + (isImportForTeam(player, team) ? 1 : 0) <= LOAN_IMPORT_LIMIT;
  });
}

function refreshLoanOffers(hub, engine, state) {
  if (!isManager(engine, state)) return;
  const academy = academyData(hub, state);
  if (!loanManagerCapacity(state)) return;
  const window = loanSchedule.transferWindowFor(hub, engine, state);
  if (!window || typeof window.open !== "boolean") return;
  if (!window.open) {
    if (academy.loanOfferWindow) {
      academy.loanOffers = academy.loanOffers.filter((offer) =>
        offer && offer.windowKey !== academy.loanOfferWindow);
      academy.loanOfferWindow = null;
      academy.loanOffersSeen = [];
    }
    return;
  }

  const windowKey = String(state.season || 0) + ":" + String(window.kind || "transfer");
  if (academy.loanOfferWindow !== windowKey) {
    academy.loanOffers = [];
    academy.loanOfferWindow = windowKey;
    academy.loanOffersSeen = [];
  }
  const team = currentTeam(engine, state);
  if (!team) return;
  academy.loanOffers = academy.loanOffers.filter((offer) => {
    if (!offer) return false;
    const offeredPlayer = findPlayer(state, engine, offer.playerId);
    return offeredPlayer && Number(offeredPlayer.contractSeasons) > 1;
  });
  const players = (Array.isArray(team.playerIds) ? team.playerIds : [])
    .map((id) => findPlayer(state, engine, id))
    .filter((player) => player && player.youthAcademy === true &&
      Number(player.contractSeasons) > 1 &&
      player.youthAcademyLoanListed === true && !activeLoanForPlayer(academy, player.id));
  if (!players.length) return;
  const dates = loanSchedule.seasonDates(state);
  if (!dates) {
    warnInvalidSeasonDates(hub, academy, state);
    academy.loanOffers = [];
    return;
  }
  academy.loanSeasonDateWarning = null;
  if (String(state.currentDate || "").slice(0, 10) >= dates.recallDate) {
    academy.loanOffers = [];
    return;
  }
  for (const player of players) {
    const seenKey = windowKey + ":" + String(player.id);
    if (academy.loanOffersSeen.includes(seenKey)) continue;
    const candidates = loanHostCandidates(engine, state, player).filter((host) =>
      seasonOfferOptions(loanSchedule.bestCaseRemainingFixtures(hub, state, host, dates)).length > 0);
    if (!candidates.length) continue;
    const random = randomFor("youth-academy-loan-offer:" + academy.randomSeed + ":" +
      windowKey + ":" + player.id);
    const host = candidates[randomInt(random, 0, candidates.length - 1)];
    const availableLengths = seasonOfferOptions(
      loanSchedule.bestCaseRemainingFixtures(hub, state, host, dates)
    );
    const offer = {
      id: academy.nextLoanOfferId++,
      playerId: player.id,
      playerName: player.name,
      clubId: host.id,
      clubName: host.name || host.tag || "Club",
      region: host.region,
      fixtures: availableLengths[randomInt(random, 0, availableLengths.length - 1)],
      wageSplit: loanSystem.wageSplitForSeed("youth-academy-loan-wages:" +
        academy.randomSeed + ":" + windowKey + ":" + player.id),
      windowKey,
      date: state.currentDate || null
    };
    academy.loanOffers.push(offer);
    academy.loanOffersSeen.push(seenKey);
    appendLoanOfferMail(state, offer);
  }
}

function listYouthPlayerForLoan(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth loans are only available in Manager Career." };
  if (!loanManagerCapacity(state)) return { ok: false, error: "Hire a Loan Manager before listing youth players." };
  const academy = academyData(hub, state);
  const team = currentTeam(engine, state);
  const player = findPlayer(state, engine, Number(payload.playerId));
  if (!team || !player || player.youthAcademy !== true ||
      String(player.teamId) !== String(team.id) || !hasId(team.playerIds, player.id)) {
    return { ok: false, error: "Only a signed Youth Academy prospect in your club can be listed for loan." };
  }
  if (!Number.isFinite(Number(player.contractSeasons)) || Number(player.contractSeasons) <= 1) {
    return { ok: false, error: "Signed Youth Academy players with one or fewer contract seasons cannot be listed for loan." };
  }
  if (activeLoanForPlayer(academy, player.id)) {
    return { ok: false, error: "This player is already out on loan." };
  }
  player.youthAcademyLoanListed = true;
  refreshLoanOffers(hub, engine, state);
  return { ok: true, playerId: player.id };
}

function unlistYouthPlayerForLoan(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth loans are only available in Manager Career." };
  const academy = academyData(hub, state);
  const player = findPlayer(state, engine, Number(payload.playerId));
  if (!player || player.youthAcademy !== true) {
    return { ok: false, error: "This signed Youth Academy player could not be found." };
  }
  if (activeLoanForPlayer(academy, player.id)) {
    return { ok: false, error: "Recall the player before removing them from the loan list." };
  }
  player.youthAcademyLoanListed = false;
  academy.loanOffers = academy.loanOffers.filter((offer) =>
    offer && String(offer.playerId) !== String(player.id));
  // Forget that this window already offered the player so listing them again can
  // produce an offer (the seed is unchanged, so relisting cannot reroll the offer).
  if (Array.isArray(academy.loanOffersSeen)) {
    const suffix = ":" + String(player.id);
    academy.loanOffersSeen = academy.loanOffersSeen.filter((key) =>
      !String(key).endsWith(suffix));
  }
  return { ok: true, playerId: player.id };
}

function acceptYouthLoanOffer(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth loans are only available in Manager Career." };
  if (state.pendingMatch != null) return { ok: false, error: "Finish the current match first." };
  const academy = academyData(hub, state);
  const managerCapacity = loanManagerCapacity(state);
  if (!managerCapacity) return { ok: false, error: "Hire a Loan Manager before accepting a loan offer." };
  const activeLoans = loanSystem.sharedActiveLoanCount(state);
  if (activeLoans >= managerCapacity) {
    return { ok: false, error: "Your Loan Manager has reached the active-loan capacity for this tier." };
  }
  const dates = loanSchedule.seasonDates(state);
  if (!dates) {
    warnInvalidSeasonDates(hub, academy, state);
    return { ok: false, error: "The season dates are unavailable, so this loan cannot be accepted safely." };
  }
  if (String(state.currentDate || "").slice(0, 10) >= dates.recallDate) {
    return { ok: false, error: "New loans cannot be accepted within seven days of the next season." };
  }
  refreshLoanOffers(hub, engine, state);
  const offer = academy.loanOffers.find((item) => item && Number(item.id) === Number(payload.loanOfferId));
  if (!offer || !isValidLoanOfferLength(offer.fixtures)) {
    return { ok: false, error: "This loan offer is no longer available." };
  }
  const parent = currentTeam(engine, state);
  const host = findTeam(engine, state, offer.clubId);
  const player = findPlayer(state, engine, offer.playerId);
  if (!parent || !host || !player || player.youthAcademy !== true ||
      player.youthAcademyLoanListed !== true || String(player.teamId) !== String(parent.id) ||
      !hasId(parent.playerIds, player.id) || !hasId((state.players || []).map((item) => item && item.id), player.id)) {
    return { ok: false, error: "The player or club for this loan offer is no longer available." };
  }
  if (Number(offer.fixtures) > loanSchedule.bestCaseRemainingFixtures(hub, state, host, dates)) {
    return { ok: false, error: "The host club no longer has enough best-case fixtures remaining this season." };
  }
  if (!Number.isFinite(Number(player.contractSeasons)) || Number(player.contractSeasons) <= 1) {
    return { ok: false, error: "This player has one or fewer contract seasons remaining." };
  }
  if (!Array.isArray(host.playerIds) || host.playerIds.length >= ROSTER_MAX) {
    return { ok: false, error: "The offering club no longer has roster space." };
  }
  if (importCount(engine, state, host) + (isImportForTeam(player, host) ? 1 : 0) > LOAN_IMPORT_LIMIT) {
    return { ok: false, error: "The offering club has reached its import limit." };
  }
  const parentOccupancy = parent.playerIds.length + reservedLoanSlots(state, parent.id);
  if (parentOccupancy > ROSTER_MAX) {
    return { ok: false, error: "The club's roster and reserved loan-return places exceed the roster limit." };
  }
  if (importCount(engine, state, parent) +
      reservedLoanImports(engine, state, parent) > LOAN_IMPORT_LIMIT) {
    return { ok: false, error: "The club's import limit is already exceeded." };
  }

  const offerSplit = loanSystem.ensureOfferWageSplit(
    offer, "youth-academy-loan-offer:" + academy.randomSeed + ":" + offer.id
  );
  parent.playerIds = parent.playerIds.filter((id) => String(id) !== String(player.id));
  if (!hasId(host.playerIds, player.id)) host.playerIds.push(player.id);
  player.teamId = host.id;
  player.youthAcademyLoanListed = false;
  const loan = {
    id: academy.nextLoanId++,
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
    swissProgress: swissRecordsForTeam(snapshotSwissRecords(state), host.id),
    lastDevelopment: null
  };
  academy.loans.push(loan);
  academy.loanOffers = academy.loanOffers.filter((item) =>
    item && String(item.playerId) !== String(player.id));
  return { ok: true, loan };
}

function returnYouthLoan(engine, state, academy, loan, reason) {
  const parent = findTeam(engine, state, loan.parentTeamId);
  const host = findTeam(engine, state, loan.hostTeamId);
  const player = findPlayer(state, engine, loan.playerId);
  if (!parent || !host || !player || !Array.isArray(parent.playerIds) || !Array.isArray(host.playerIds)) {
    return { ok: false, error: "The loaned player or one of its clubs could not be found." };
  }
  const contractExpired = reason === "contract-season-ending" &&
    Number(player.contractSeasons) <= 0;
  const occupancy = parent.playerIds.length + reservedLoanSlots(state, parent.id);
  if (occupancy > ROSTER_MAX) {
    return { ok: false, error: "Free a roster place before recalling this player." };
  }
  if (importCount(engine, state, parent) +
      reservedLoanImports(engine, state, parent) > LOAN_IMPORT_LIMIT) {
    return { ok: false, error: "Free an import place before recalling this player." };
  }
  if (String(player.teamId) !== String(host.id) && !hasId(host.playerIds, player.id) &&
      !contractExpired) {
    return { ok: false, error: "The player is no longer registered with the loan club." };
  }
  host.playerIds = host.playerIds.filter((id) => String(id) !== String(player.id));
  if (!hasId(parent.playerIds, player.id)) parent.playerIds.push(player.id);
  player.teamId = parent.id;
  const morale = Number(player.morale);
  if (player.moraleStage !== "happy" || !Number.isFinite(morale) || morale < HAPPY_MORALE_THRESHOLD) {
    player.morale = Math.min(100, Math.max(HAPPY_MORALE_THRESHOLD,
      Number.isFinite(morale) ? morale : HAPPY_MORALE_THRESHOLD));
    player.moraleStage = "happy";
    player.wantsOut = false;
    player.refusing = false;
  }
  if (reason === "contract-season-ending") {
    player.contractSeasons = 1;
  }
  player.youthAcademyLoanListed = false;
  academy.loans = academy.loans.filter((item) => item !== loan);
  loan.status = "returned";
  loan.returnedDate = state.currentDate || null;
  loan.returnReason = reason;
  academy.loanHistory.unshift(Object.assign({}, loan));
  if (academy.loanHistory.length > 20) academy.loanHistory.length = 20;
  return { ok: true, playerId: player.id, playerName: player.name };
}

function recallYouthLoan(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth loans are only available in Manager Career." };
  if (state.pendingMatch != null) return { ok: false, error: "Finish the current match first." };
  const academy = academyData(hub, state);
  const loan = academy.loans.find((item) => item && Number(item.id) === Number(payload.loanId) &&
    String(item.parentTeamId) === String(state.userTeamId));
  if (!loan) return { ok: false, error: "This youth loan is no longer active for your club." };
  return returnYouthLoan(engine, state, academy, loan, "recalled");
}

function swissGroupIdentity(event, group) {
  return String(event && event.id) + ":" + String(group && group.key);
}

function snapshotSwissRecords(state) {
  const snapshot = {};
  const events = state && state.uxMajors && Array.isArray(state.uxMajors.events)
    ? state.uxMajors.events : [];
  for (const event of events) {
    if (!event || !event.swiss || !Array.isArray(event.sw)) continue;
    for (const group of event.sw) {
      const records = group && group.sw && group.sw.rec;
      if (!records || typeof records !== "object") continue;
      const teamRecords = {};
      for (const [teamId, record] of Object.entries(records)) {
        if (!record) continue;
        teamRecords[String(teamId)] = {
          wins: Math.max(0, Number(record.w) || 0),
          losses: Math.max(0, Number(record.l) || 0)
        };
      }
      snapshot[swissGroupIdentity(event, group)] = teamRecords;
    }
  }
  return snapshot;
}

function swissRecordsForTeam(snapshot, teamId) {
  const records = {};
  for (const [groupId, teams] of Object.entries(snapshot || {})) {
    const record = teams && teams[String(teamId)];
    if (record) records[groupId] = { wins: record.wins, losses: record.losses };
  }
  return records;
}

function sampleSwissOutcomes(wins, losses, limit, seed) {
  const outcomes = [];
  for (let index = 1; index <= wins; index++) outcomes.push({ result: "win", index });
  for (let index = 1; index <= losses; index++) outcomes.push({ result: "loss", index });
  if (limit < outcomes.length) {
    const random = randomFor(seed);
    for (let index = outcomes.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      const value = outcomes[index];
      outcomes[index] = outcomes[other];
      outcomes[other] = value;
    }
  }
  return outcomes.slice(0, limit);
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

function fixtureSeriesKey(state, fixture, index) {
  if (fixture.id != null) return String(fixture.id);
  return [
    state.currentDate || "",
    fixture.homeId,
    fixture.awayId,
    fixture.homeWins,
    fixture.awayWins,
    index
  ].join(":");
}

function processLoanFixture(hub, engine, state, fixture, index, options) {
  if (!fixture || !fixture.played) return;
  options = options || {};
  const academy = academyData(hub, state);
  const fixtureKey = fixtureSeriesKey(state, fixture, index);
  const loans = academy.loans.slice();
  const processed = [];
  for (const loan of loans) {
    if (!loan || loan.fixturesRemaining <= 0 ||
        (String(fixture.homeId) !== String(loan.hostTeamId) &&
          String(fixture.awayId) !== String(loan.hostTeamId))) continue;
    if (options.loanId != null && String(options.loanId) !== String(loan.id)) continue;
    if (!Array.isArray(loan.processedSeries)) loan.processedSeries = [];
    if (loan.processedSeries.includes(fixtureKey)) continue;
    loan.processedSeries.push(fixtureKey);
    const player = findPlayer(state, engine, loan.playerId);
    const aggregateSwiss = options.aggregateSwiss === true;
    const hostWon = String(fixture.homeId) === String(loan.hostTeamId)
      ? Number(fixture.homeWins) > Number(fixture.awayWins)
      : Number(fixture.awayWins) > Number(fixture.homeWins);
    const managerTier = loanManagerTier(state);
    const baseOdds = LOAN_DEVELOPMENT_ODDS[managerTier] || LOAN_DEVELOPMENT_ODDS.bad;
    // Mentoring scales the youth loan development chance (neutral at 10; a missing
    // attribute or a half-updated install stays neutral via the shared helper).
    const mentoringMultiplier = staffMarket.attributeMultiplierFor(state, "loan_manager", "mentoring");
    const chance = Math.min(1, (hostWon ? baseOdds.win : baseOdds.loss) * mentoringMultiplier);
    const amount = 0.05;
    const current = player
      ? Number(player.ratingExact == null ? player.rating : player.ratingExact)
      : NaN;
    const outcome = hostWon ? "win" : "loss";
    let ratingAfter = current;
    let developed = false;
    let reason = "chance-missed";
    if (player && Number.isFinite(current) && chance > 0) {
      const random = randomFor("youth-academy-loan-development:" + academy.randomSeed +
        ":" + loan.id + ":" + fixtureKey);
      if (random() < chance) {
        const reachable = typeof engine.reachableCeiling === "function"
          ? Number(engine.reachableCeiling(player))
          : Number(player.potential);
        const ceiling = Math.min(99, Number.isFinite(reachable) ? reachable : 99);
        ratingAfter = Math.min(ceiling, Number((current + amount).toFixed(10)));
        developed = ratingAfter > current;
        reason = developed ? "developed" : "at-ceiling";
        if (developed) {
          player.ratingExact = ratingAfter;
          player.rating = Math.floor(ratingAfter + 1e-9);
          // Loan Manager XP: Staff Rework diffs this counter around the loan
          // processing block to grant XP for successful development rolls.
          academy.loanDevelopmentSuccesses = (Number(academy.loanDevelopmentSuccesses) || 0) + 1;
        }
      }
    }
    loan.lastDevelopment = {
      seriesId: fixtureKey,
      managerTier,
      outcome,
      chance,
      ratingGain: developed ? ratingAfter - current : 0,
      ratingBefore: current,
      ratingAfter: developed ? ratingAfter : current,
      reason
    };
    loan.fixturesRemaining = Math.max(0, Number(loan.fixturesRemaining) - 1);
    let returnMessage = null;
    if (loan.fixturesRemaining === 0) {
      const returned = returnYouthLoan(engine, state, academy, loan, "completed");
      if (!returned.ok) {
        loan.returnPending = true;
        loan.returnReason = "completed";
        returnMessage = "The loan term is complete; return pending: " + returned.error;
        if (typeof hub.log === "function") hub.log("Youth Academy loan return failed: " + returned.error);
      } else {
        returnMessage = "The loan term is complete and the player has returned to your club.";
      }
    }
    recordLoanMonthlyProgress(hub, state, loan, loan.lastDevelopment, fixture, returnMessage, aggregateSwiss);
    processed.push({ loan, development: loan.lastDevelopment, returnMessage });
  }
  return processed;
}

function processNewLoanFixtures(hub, engine, state, previouslyPlayed, extraFixture) {
  const fixtures = (state && Array.isArray(state.fixtures) ? state.fixtures : []).slice();
  if (extraFixture) fixtures.push(extraFixture);
  const seen = new Set();
  for (let index = 0; index < fixtures.length; index++) {
    const fixture = fixtures[index];
    if (!fixture || !fixture.played) continue;
    const identity = fixtureIdentity(fixture);
    if (seen.has(identity)) continue;
    seen.add(identity);
    if (!previouslyPlayed.has(identity)) processLoanFixture(hub, engine, state, fixture, index);
  }
}

function processNewSwissLoanResults(hub, engine, state, previousRecords) {
  const academy = academyData(hub, state);
  if (!academy.loans.length) return;
  const currentRecords = snapshotSwissRecords(state);
  for (const loan of academy.loans.slice()) {
    if (!loan || loan.fixturesRemaining <= 0) continue;
    if (!loan.swissProgress || typeof loan.swissProgress !== "object") {
      loan.swissProgress = swissRecordsForTeam(previousRecords, loan.hostTeamId);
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
      const total = wins + losses;
      if (!total) {
        progress[groupId] = { wins: current.wins, losses: current.losses };
        continue;
      }
      const countedFixtures = Math.min(total, Number(loan.fixturesRemaining));
      const batchId = "swiss:" + groupId + ":" + String(loan.hostTeamId) + ":" +
        current.wins + ":" + current.losses;
      const outcomes = sampleSwissOutcomes(wins, losses, countedFixtures,
        "youth-academy-loan-swiss-selection:" + academy.randomSeed + ":" + loan.id + ":" + batchId);
      for (const outcome of outcomes) {
        const fixtureKey = "ux-swiss:" + groupId + ":" + String(loan.hostTeamId) +
          ":" + outcome.result + ":" + outcome.index;
        const fixture = {
          id: fixtureKey,
          homeId: loan.hostTeamId,
          awayId: "__aggregate_swiss__",
          homeWins: outcome.result === "win" ? 1 : 0,
          awayWins: outcome.result === "loss" ? 1 : 0,
          played: true,
          games: []
        };
        processLoanFixture(hub, engine, state, fixture, 0, {
          aggregateSwiss: true,
          loanId: loan.id
        });
      }
      progress[groupId] = { wins: current.wins, losses: current.losses };
    }
    loan.swissProgress = Object.assign(
      progress,
      swissRecordsForTeam(currentRecords, loan.hostTeamId)
    );
  }
}

function returnPendingLoans(hub, engine, state) {
  const academy = academyData(hub, state);
  for (const loan of academy.loans.slice()) {
    if (!loan || !loan.returnPending) continue;
    const result = returnYouthLoan(engine, state, academy, loan, loan.returnReason || "completed");
    if (!result.ok && typeof hub.log === "function") {
      hub.log("Youth Academy loan return failed: " + result.error);
    }
  }
}

function expiringYouthLoans(hub, engine, state) {
  const academy = academyData(hub, state);
  return academy.loans.filter((loan) => {
    const player = findPlayer(state, engine, loan.playerId);
    return player && Number(player.contractSeasons) <= 1;
  }).map((loan) => loan.id);
}

function trackYouthContractRenewals(hub, engine, state, beforeAdvance) {
  if (!isManager(engine, state)) return;
  const academy = academyData(hub, state);
  const roster = currentTeam(engine, state);
  const snapshots = academy.youthContractSeasons;

  for (const player of Array.isArray(state.players) ? state.players : []) {
    if (!player || player.id == null || player.youthAcademy !== true) continue;
    const id = String(player.id);
    const seasons = Number(player.contractSeasons);
    if (!Number.isFinite(seasons)) {
      delete snapshots[id];
      continue;
    }

    const previousSeasons = Number(snapshots[id]);
    if (beforeAdvance) {
      if (!Number.isFinite(previousSeasons) || seasons < previousSeasons) {
        snapshots[id] = seasons;
      }
      continue;
    }

    const mainSquadPlayer = roster &&
      String(player.teamId) === String(roster.id) &&
      hasId(roster.playerIds, player.id);
    const alreadyOnLoan = !!activeLoanForPlayer(academy, player.id);
    if (Number.isFinite(previousSeasons) && previousSeasons <= 1 &&
        seasons > previousSeasons && mainSquadPlayer && !alreadyOnLoan) {
      player.youthAcademy = false;
      player.youthAcademyLoanListed = false;
      academy.loanOffers = academy.loanOffers.filter((offer) =>
        offer && String(offer.playerId) !== String(player.id));
      delete snapshots[id];
      continue;
    }
    snapshots[id] = seasons;
  }
}

function returnYouthLoans(hub, engine, state, reason, expiringLoanIds) {
  const academy = academyData(hub, state);
  const expiring = new Set((expiringLoanIds || []).map(String));
  for (const loan of academy.loans.slice()) {
    if (!loan) continue;
    const loanReason = expiring.has(String(loan.id)) ? "contract-season-ending" : reason;
    const result = returnYouthLoan(engine, state, academy, loan, loanReason);
    if (!result.ok) {
      loan.returnPending = true;
      loan.returnReason = loanReason;
      if (typeof hub.log === "function") {
        hub.log("Youth Academy loan return failed: " + result.error);
      }
    }
  }
}

function recallSeasonEndingLoans(hub, engine, state) {
  const academy = academyData(hub, state);
  if (!academy.loans.length) return;
  const dates = loanSchedule.seasonDates(state);
  if (!dates) {
    warnInvalidSeasonDates(hub, academy, state);
    return;
  }
  academy.loanSeasonDateWarning = null;
  const currentDate = String(state.currentDate || "").slice(0, 10);
  const crossedSeason = academy.loans.some((loan) =>
    loan && loan.startedDate && String(loan.startedDate).slice(0, 10) < dates.currentStart);
  if (currentDate >= dates.recallDate || crossedSeason) {
    returnYouthLoans(hub, engine, state, "season-ending");
  }
}

function installTransferGuards(hub, engine) {
    if (typeof hub.get !== "function" || typeof hub.replace !== "function") {
      if (typeof hub.log === "function") {
        hub.log("Youth Academy could not install roster/import transfer guards: Hub league replacement API is unavailable.");
      }
      return;
    }
    if (typeof hub.get("league", "completeTransfer") !== "function") {
      throw new Error("Youth Academy requires the beta.35 league completeTransfer hook.");
    }
    const replaced = hub.replace("league", "completeTransfer", (original) => {
      if (typeof original !== "function") {
        throw new Error("Youth Academy could not wrap the beta.35 completeTransfer hook.");
      }
      return function () {
        const state = arguments[0];
        const player = arguments[1];
        const toTeam = arguments[3];
        if (!isManager(engine, state) ||
            (typeof hub.has === "function" && !hub.has(state, "youth-academy"))) {
          return original.apply(this, arguments);
        }

        const academy = academyData(hub, state);
        const loan = player && activeLoanForPlayer(academy, player.id);
        if (loan) {
          if (toTeam && String(toTeam.id) === String(loan.parentTeamId)) {
            const result = returnYouthLoan(engine, state, academy, loan, "recalled");
            if (!result.ok && typeof hub.log === "function") {
              hub.log("Youth Academy loan return failed: " + result.error);
            }
            return result.ok;
          }
          if (toTeam && String(toTeam.id) === String(loan.hostTeamId)) {
            return original.apply(this, arguments);
          }
          if (!toTeam && Number(player.contractSeasons) <= 0) {
            const result = returnYouthLoan(engine, state, academy, loan, "contract-season-ending");
            if (!result.ok) {
              loan.returnPending = true;
              loan.returnReason = "contract-season-ending";
              if (typeof hub.log === "function") {
                hub.log("Youth Academy loan return failed: " + result.error);
              }
            }
            return result.ok;
          }
          appendLoanInboxMessage(state, "Youth loan transfer blocked",
            "A player on an active Youth Academy loan cannot be transferred until the loan ends or is recalled.",
            { rlcYouthLoanPlayer: player.id });
          return false;
        }

        const parent = toTeam && String(toTeam.id) === String(state.userTeamId) ? toTeam : null;
        if (parent && !hasId(parent.playerIds, player && player.id)) {
          const occupancy = parent.playerIds.length + reservedLoanSlots(state, parent.id);
          const importOverflow = importCount(engine, state, parent) +
            reservedLoanImports(engine, state, parent) +
            (isImportForTeam(player, parent) ? 1 : 0) > LOAN_IMPORT_LIMIT;
          if (occupancy >= ROSTER_MAX || importOverflow) {
            appendLoanInboxMessage(state, "Youth Academy transfer blocked",
              occupancy >= ROSTER_MAX
                ? "The transfer was blocked because a youth loan has reserved the club's final roster place."
                : "The transfer was blocked because a youth loan has reserved the club's import place.",
              { rlcYouthLoanTransferBlocked: player && player.id });
            if (typeof hub.log === "function") {
              hub.log("Youth Academy blocked a transfer that would exceed reserved roster or import capacity.");
            }
            return false;
          }
        }
        return original.apply(this, arguments);
      };
    });
    if (replaced === false) throw new Error("Youth Academy failed to install its transfer guards.");
}

function signProspect(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  if (academy.tier === 0) return { ok: false, error: "The Youth Academy must be built first." };
  const capacity = academyCapacity(academy);
  const placesUsed = academy.academyProspects.length;
  if (placesUsed >= capacity) return { ok: false, error: "Academy capacity reached. Upgrade the facility to sign more players." };

  const report = academy.reports.find((item) => item && item.id === Number(payload.reportId));
  const prospect = report && report.prospects.find((item) => item && item.id === Number(payload.prospectId));
  if (!prospect || prospect.status !== "available") return { ok: false, error: "This prospect is no longer available." };
  const academyProspect = {
    id: prospect.id,
    reportId: report.id,
    scoutName: report.scoutName || "",
    region: report.region || countryRegions.regionForCountry(prospect.nation),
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
  if (team.playerIds.length + reservedLoanSlots(state, team.id) >= ROSTER_MAX) {
    return { ok: false, error: "The club's normal roster is full, including reserved loan-return places." };
  }
  const academyProspect = academy.academyProspects.find((item) =>
    item && item.id === Number(payload.academyProspectId));
  if (!academyProspect) return { ok: false, error: "This academy player is no longer available." };
  const role = payload.role == null ? "sub" : payload.role;
  if (role !== "starter" && role !== "sub") {
    return { ok: false, error: "Choose whether to sign this prospect as a starter or sub." };
  }
  if (typeof engine.setSquadRole !== "function") {
    return { ok: false, error: "Squad-role contract support is unavailable in this game version." };
  }
  const wage = YOUTH_CONTRACT_WAGES[role];
  if (typeof engine.wageBill !== "function") {
    return { ok: false, error: "Unable to verify the club's weekly wage budget." };
  }
  const wageBudget = Number(team.wageBudget);
  const wageBill = engine.wageBill(state);
  const currentWages = Number(wageBill && wageBill.total);
  if (!Number.isFinite(wageBudget) || !Number.isFinite(currentWages)) {
    return { ok: false, error: "Unable to verify the club's weekly wage budget." };
  }
  const wageRoom = wageBudget - currentWages;
  if (wageRoom < 0 || wage > wageRoom) {
    return { ok: false, error: "Not enough weekly wage budget room to sign this prospect." };
  }
  const home = countryRegions.regionForCountry(academyProspect.nation);
  const isNewImport = home && team.region && regionKey(home) !== regionKey(team.region);
  if (importCount(engine, state, team) + reservedLoanImports(engine, state, team) +
      (isNewImport ? 1 : 0) > LOAN_IMPORT_LIMIT) {
    return { ok: false, error: "The club's import limit is full." };
  }

  const id = nextPlayerId(state);
  const real = state.real === true;
  const styleProfile = academyProspect.styleProfile ||
    chooseStyleProfile(randomFor("youth-academy-player:" + id), academyProspect.style);
  if (!styleProfile) return { ok: false, error: "The prospect's playstyle could not be matched to a valid profile." };
  // Keep the exact decimal rating earned in the Academy instead of rounding it away.
  const exactValue = Number(academyProspect.ratingExact);
  const ratingExact = Number.isFinite(exactValue) && exactValue > 0
    ? Number(exactValue.toFixed(10))
    : Number(academyProspect.rating);
  const rating = displayRating(ratingExact, academyProspect.rating);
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
    ratingExact,
    potential,
    potentialBase: Number.isFinite(potentialBase)
      ? potentialBase
      : Math.max(0, potential - (Number(academyProspect.coachBonus) || 0)),
    form: 0,
    formLossCarry: 0,
    isUser: false,
    nation: academyProspect.nation,
    home,
    retired: false,
    absence: null,
    morale: 70,
    moraleStage: "happy",
    wantsOut: false,
    refusing: false,
    benchedRun: 0,
    peakAge: 25,
    contractSeasons: 2,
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
    youthAcademyLoanListed: false,
    youthAcademyStyleProfile: styleProfile
  };
  if (Number(academyProspect.coachBonus) > 0) {
    player.youthAcademyCoachBonusApplied = Number(academyProspect.coachBonus);
  }
  engine.setSquadRole(player, role);
  if (!Array.isArray(state.players)) state.players = [];
  state.players.push(player);
  team.playerIds.push(id);
  academy.youthIds.push(id);
  academy.academyProspects = academy.academyProspects.filter((item) =>
    item && item.id !== academyProspect.id);
  academy.developmentProgress = academy.developmentProgress.filter((entry) =>
    entry && Number(entry.prospectId) !== Number(academyProspect.id));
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
  return { ok: true, player: { id, name: player.name, role, wage, contractSeasons: 2 } };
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

function cleanProspectName(value) {
  const name = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  if (name.length < 2) return { error: "Enter a name with at least 2 characters." };
  if (name.length > 24) return { error: "Names can be at most 24 characters long." };
  if (/[\u0000-\u001f\u007f]/.test(name)) return { error: "Names cannot contain control characters." };
  return { name };
}

// Rename an Academy roster player before they are signed into the first team.
// The source scout report is updated too so report history stays consistent.
function renameAcademyProspect(hub, engine, state, payload) {
  if (!isManager(engine, state)) return { ok: false, error: "Youth Academy is only available in Manager Career." };
  const academy = academyData(hub, state);
  const academyProspect = academy.academyProspects.find((item) =>
    item && item.id === Number(payload.academyProspectId));
  if (!academyProspect) return { ok: false, error: "This academy player is no longer available." };
  const cleaned = cleanProspectName(payload.name);
  if (cleaned.error) return { ok: false, error: cleaned.error };
  academyProspect.name = cleaned.name;
  const report = academy.reports.find((item) => item && item.id === academyProspect.reportId);
  const reportProspect = report && (report.prospects || []).find((item) =>
    item && item.id === academyProspect.id);
  if (reportProspect) reportProspect.name = cleaned.name;
  return { ok: true, name: cleaned.name };
}

function view(hub, engine, state) {
  const academy = academyData(hub, state);
  const team = currentTeam(engine, state);
  let weeklyWageRoom = null;
  if (team && typeof engine.wageBill === "function") {
    const wageBudget = Number(team.wageBudget);
    const wageBill = engine.wageBill(state);
    const currentWages = Number(wageBill && wageBill.total);
    if (Number.isFinite(wageBudget) && Number.isFinite(currentWages)) {
      weeklyWageRoom = wageBudget - currentWages;
    }
  }
  const staffScouts = staffScoutsFor(hub, state);
  const capacity = academyCapacity(academy);
  const players = academy.youthIds.map((id) => findPlayer(state, engine, id)).filter((player) => {
    if (!player || player.retired || player.youthAcademy !== true) return false;
    const loan = activeLoanForPlayer(academy, player.id);
    return String(player.teamId) === String(state.userTeamId) ||
      loan && String(loan.parentTeamId) === String(state.userTeamId);
  });
  const placesUsed = academy.academyProspects.length;
  const managerCapacity = loanManagerCapacity(state);
  const clubLoans = academy.loans.filter((loan) =>
    loan && team && String(loan.parentTeamId) === String(team.id));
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
  const differentRegion = team && team.region
    ? (regionKey(team.region) === "eu" ? "na" : "eu")
    : "eu";
  return {
    currentDate: state.currentDate || null,
    tier: academy.tier,
    capacity,
    placesUsed,
    paid: academy.paid,
    monthlyRent: Math.round(baseMonthlyRent * (1 - discount)),
    engineerDiscount: discount,
    clubRegion: team ? team.region || null : null,
    clubRegionName: team && team.region ? regionName(state, team.region) : "",
    scoutSearchCosts: SCOUT_DURATIONS.map((durationMonths) => ({
      durationMonths,
      sameRegionCost: scoutSearchCost(hub, engine, state, durationMonths, team && team.region),
      differentRegionCost: scoutSearchCost(hub, engine, state, durationMonths, differentRegion)
    })),
    scoutDurations: SCOUT_DURATIONS.slice(),
    rentArrears: academy.rentArrears,
    rentMissedMonths: academy.rentMissedMonths,
    rentSuspendAfter: RENT_SUSPEND_AFTER_MISSED_MONTHS,
    rentSuspended: rentSuspended(academy),
    staffReworkEnabled: staffReworkEnabled(hub, state),
    scouts: staffScouts.map((scout) => ({
      id: scout.id,
      name: scout.name,
      tier: scout.tier,
      specialism: scout.specialism || null,
      eyeForTalent: scoutEyeForTalent(state, scout),
      odds: scoutOddsVariants(state, scout),
      contractEnd: scout.contractEnd || null,
      assigned: academy.assignments.some((item) => item && Number(item.scoutId) === Number(scout.id)),
      busy: hasActiveScoutingJob(state, scout.id)
    })),
    scoutTier: bestStaffTier(hub, state, "scout"),
    youthCoachTier: bestStaffTier(hub, state, "youth_coach"),
    youthCoachGrowth: youthCoachBenefitSummary(
      bestStaffTier(hub, state, "youth_coach"), youthCoachTeachingMultiplier(hub, state)
    ),
    initialCost: academyPrice(hub, state, INITIAL_COST),
    initialMonthlyRent: rentForPaid(hub, state, academyPrice(hub, state, INITIAL_COST)),
    nextMonthlyRent: academy.tier > 0 && academy.tier < MAX_ACADEMY_TIER
      ? rentForPaid(hub, state,
        (Number(academy.paid) || 0) + academyPrice(hub, state, UPGRADE_COSTS[academy.tier]))
      : null,
    nextUpgradeCost: academy.tier > 0 && academy.tier < MAX_ACADEMY_TIER
      ? academyPrice(hub, state, UPGRADE_COSTS[academy.tier])
      : null,
    levelBenefits: academyLevelBenefits(hub, state),
    baseCapacity: CAPACITY_BY_TIER[academy.tier] || 0,
    spec: academySpec(academy)
      ? Object.assign({ name: ACADEMY_SPECS[academySpec(academy).id].name }, academySpec(academy))
      : null,
    specPaid: academy.specPaid,
    specSwitchCost: academyPrice(hub, state, SPEC_SWITCH_COST),
    specSwitchedThisSeason: academy.specSwitchSeason === (Number(state.season) || 0),
    specSwitchBlockedPlaces: specSwitchBlockedPlaces(academy),
    specUnlockTier: SPEC_UNLOCK_TIER,
    specUpgradeTier: SPEC_UPGRADE_TIER,
    specs: SPEC_IDS.map((id) => {
      const definition = ACADEMY_SPECS[id];
      return {
        id,
        name: definition.name,
        costs: [specCost(hub, state, id, 1), specCost(hub, state, id, 2)],
        values: definition.chancePercentPoints || definition.amountHundredths ||
          definition.retryChance || definition.places || definition.prospects
      };
    }),
    openTrials: (() => {
      const used = academy.openTrials.season === (Number(state.season) || 0)
        ? academy.openTrials.used.slice()
        : [];
      return {
        used,
        abroadCost: scoutSearchCost(hub, engine, state, 2, differentRegion),
        regions: (state.regions || [])
          .filter((region) => region && regionIsDifferentFromClub(engine, state, region.id))
          .map((region) => ({ id: region.id, name: region.name || region.short || region.id }))
      };
    })(),
    budget: team ? Number(team.budget) || 0 : 0,
    weeklyWageRoom,
    academyStarterWage: YOUTH_CONTRACT_WAGES.starter,
    academySubWage: YOUTH_CONTRACT_WAGES.sub,
    rosterSpace: Math.max(0, ROSTER_MAX -
      (team && Array.isArray(team.playerIds) ? team.playerIds.length : 0) -
      (team ? reservedLoanSlots(state, team.id) : 0)),
    loanManager: {
      hired: managerCapacity > 0,
      capacity: managerCapacity,
      activeCount: loanSystem.sharedActiveLoanCount(state)
    },
    loanOffers: academy.loanOffers.filter((offer) =>
      offer && clubLoans.every((loan) => String(loan.playerId) !== String(offer.playerId)))
      .map((offer) => {
        loanSystem.ensureOfferWageSplit(
          offer, "youth-academy-loan-offer:" + academy.randomSeed + ":" + offer.id
        );
        return Object.assign({}, offer);
      }),
    loans: clubLoans.map((loan) => {
      const host = findTeam(engine, state, loan.hostTeamId);
      const player = findPlayer(state, engine, loan.playerId);
      return Object.assign({}, loan, {
        wageSplit: loanSystem.loanWageSplit(loan),
        hostClubName: host && (host.name || host.tag) || loan.hostClubName,
        playerWage: loanSystem.weeklyWage(player),
        parentWeeklyWage: loanSystem.parentWeeklyWage(loan, player)
      });
    }),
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
        scoutSpecialism: scout ? scout.specialism || null : null,
        scoutSpecialismApplies: !!(scout && scout.specialism && scout.specialism === item.region),
        scoutUnavailable: !scout,
        regionName: regionName(state, item.region),
        playstyleName: styleName(item.playstyle)
      });
    }),
    reports,
    developmentReports: academy.developmentReports.slice().reverse(),
    players: players.map((player) => {
      const loan = activeLoanForPlayer(academy, player.id);
      const host = loan ? findTeam(engine, state, loan.hostTeamId) : null;
      const hostRegion = host && host.region || loan && loan.region;
      return {
        id: player.id,
        name: player.name,
        age: player.age,
        rating: player.rating,
        potential: player.potential,
        styleProfile: styleProfileForPlayer(state, player),
        nation: player.nation,
        wage: player.wage,
        contractSeasons: player.contractSeasons,
        eligible: Number(player.contractSeasons) > 1,
        loanListed: player.youthAcademyLoanListed === true,
        loan: loan
          ? Object.assign({}, loan, {
            wageSplit: loanSystem.loanWageSplit(loan),
            hostClubName: host && (host.name || host.tag) || loan.hostClubName,
            hostRegion: hostRegion ? regionName(state, hostRegion) : ""
          })
          : null
      };
    }),
    academyProspects: academy.academyProspects.map((prospect) => {
      const sourceReport = academy.reports.find((report) =>
        report && Number(report.id) === Number(prospect.reportId));
      const region = prospect.region || sourceReport && sourceReport.region ||
        countryRegions.regionForCountry(prospect.nation);
      return {
        id: prospect.id,
        reportId: prospect.reportId,
        name: prospect.name,
        age: prospect.age,
        rating: displayRating(prospect.ratingExact, prospect.rating),
        potentialMin: prospect.potentialMin,
        potentialMax: prospect.potentialMax,
        nation: prospect.nation,
        region,
        regionName: region ? regionName(state, region) : "",
        scoutName: prospect.scoutName || sourceReport && sourceReport.scoutName || "",
        styleProfile: styleProfileForProspect(prospect),
        style: prospect.style
      };
    })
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
      notifyStaffReworkFinanceChanged(hub, state);
    } catch (error) {
      hub.log("Youth Academy rent processing failed: " + error.stack);
    }
  };
  engine.youthAcademyRentStatus = function (state) {
    const none = { arrears: 0, missedMonths: 0, suspended: false };
    if (!isManager(engine, state) ||
        (typeof hub.has === "function" && !hub.has(state, "youth-academy"))) return none;
    const academy = academyData(hub, state);
    if (academy.tier === 0) return none;
    return {
      arrears: Math.round(Number(academy.rentArrears) || 0),
      missedMonths: academy.rentMissedMonths,
      suspended: rentSuspended(academy)
    };
  };
  engine.payYouthAcademyRentArrears = function (state) {
    if (!isManager(engine, state) ||
        (typeof hub.has === "function" && !hub.has(state, "youth-academy"))) {
      return { ok: true, paid: 0 };
    }
    return payRentArrears(hub, engine, state);
  };
  engine.isYouthAcademyScoutAssigned = function (state, scoutId) {
    if (typeof hub.has === "function" && !hub.has(state, "youth-academy")) return false;
    return academyData(hub, state).assignments.some((assignment) =>
      assignment && Number(assignment.scoutId) === Number(scoutId));
  };
  engine.cancelYouthAcademyScoutSearch = function (state, scoutId) {
    if (!isManager(engine, state) ||
        (typeof hub.has === "function" && !hub.has(state, "youth-academy"))) {
      return { ok: false, cancelled: 0, forfeitedCost: 0 };
    }
    const academy = academyData(hub, state);
    const numericScoutId = Number(scoutId);
    const matchingIds = academy.assignments
      .filter((assignment) => assignment && Number(assignment.scoutId) === numericScoutId)
      .map((assignment) => assignment.id);
    let cancelled = 0;
    let forfeitedCost = 0;
    for (const assignmentId of matchingIds) {
      const result = unassignScout(hub, engine, state, assignmentId);
      if (result && result.ok) {
        cancelled++;
        forfeitedCost += Math.max(0, Number(result.forfeitedCost) || 0);
      }
    }
    return { ok: true, cancelled, forfeitedCost };
  };
  const originalAdvance = engine.advance;
  engine.advance = function () {
    const state = arguments[0];
    if (isManager(engine, state)) {
      try {
        trackYouthContractRenewals(hub, engine, state, true);
      } catch (error) {
        hub.log("Youth Academy contract renewal tracking failed: " + error.stack);
      }
    }
    const previouslyPlayed = snapshotPlayedFixtures(state);
    const previousSwissRecords = snapshotSwissRecords(state);
    const result = originalAdvance.apply(this, arguments);
    if (isManager(engine, state)) {
      try {
        trackYouthContractRenewals(hub, engine, state, false);
      } catch (error) {
        hub.log("Youth Academy contract renewal tracking failed: " + error.stack);
      }
      const academyXp = { growthWeeks: 0, scoutReports: [], loanDevelopments: 0 };
      const loanXpBefore = Number((academyData(hub, state) || {}).loanDevelopmentSuccesses) || 0;
      try {
        processNewLoanFixtures(hub, engine, state, previouslyPlayed);
        processNewSwissLoanResults(hub, engine, state, previousSwissRecords);
        returnPendingLoans(hub, engine, state);
        recallSeasonEndingLoans(hub, engine, state);
        refreshLoanOffers(hub, engine, state);
      } catch (error) {
        hub.log("Youth Academy loan processing failed: " + error.stack);
      }
      academyXp.loanDevelopments = Math.max(0,
        (Number((academyData(hub, state) || {}).loanDevelopmentSuccesses) || 0) - loanXpBefore);
      try {
        tickLoanMonthlyReports(hub, state);
      } catch (error) {
        hub.log("Youth Academy monthly loan reporting failed: " + error.stack);
      }
      try {
        const deliveredScouts = tickReports(hub, state);
        if (Array.isArray(deliveredScouts)) academyXp.scoutReports = deliveredScouts;
      } catch (error) {
        hub.log("Youth Academy monthly report failed: " + error.stack);
      }
      try {
        const growthWeeks = tickYouthDevelopment(hub, state);
        academyXp.growthWeeks = Math.max(0, Math.floor(Number(growthWeeks) || 0));
      } catch (error) {
        hub.log("Youth Academy development failed: " + error.stack);
      }
      try {
        processMonthlyRent(hub, state);
        notifyStaffReworkFinanceChanged(hub, state);
      } catch (error) {
        hub.log("Youth Academy rent processing failed: " + error.stack);
      }
      if (academyXp.growthWeeks > 0 || academyXp.scoutReports.length || academyXp.loanDevelopments > 0) {
        if (typeof engine.staffReworkGrantAcademyXp === "function") {
          try {
            engine.staffReworkGrantAcademyXp(state, academyXp);
          } catch (error) {
            hub.log("Youth Academy staff XP grant failed: " + error.stack);
          }
        }
      }
    }
    return result;
  };
  for (const hookName of ["applyUserResult", "simulateFixture", "simulateNextGame"]) {
    const originalHook = engine[hookName];
    if (typeof originalHook !== "function") continue;
    engine[hookName] = function () {
      const state = arguments[0];
      const fixture = arguments[1];
      const previouslyPlayed = snapshotPlayedFixtures(state, fixture);
      const previousSwissRecords = snapshotSwissRecords(state);
      const result = originalHook.apply(this, arguments);
      if (isManager(engine, state)) {
        try {
          processNewLoanFixtures(hub, engine, state, previouslyPlayed, fixture);
          processNewSwissLoanResults(hub, engine, state, previousSwissRecords);
          returnPendingLoans(hub, engine, state);
          recallSeasonEndingLoans(hub, engine, state);
          refreshLoanOffers(hub, engine, state);
        } catch (error) {
          hub.log("Youth Academy loan processing failed: " + error.stack);
        }
      }
      return result;
    };
  }
  for (const hookName of ["nextUserSeries", "progressEvents"]) {
    const originalHook = engine[hookName];
    if (typeof originalHook !== "function") continue;
    engine[hookName] = function () {
      const state = arguments[0];
      const previousSwissRecords = snapshotSwissRecords(state);
      const result = originalHook.apply(this, arguments);
      if (isManager(engine, state)) {
        try {
          processNewSwissLoanResults(hub, engine, state, previousSwissRecords);
          returnPendingLoans(hub, engine, state);
          recallSeasonEndingLoans(hub, engine, state);
          refreshLoanOffers(hub, engine, state);
        } catch (error) {
          hub.log("Youth Academy loan processing failed: " + error.stack);
        }
      }
      return result;
    };
  }
  installTransferGuards(hub, engine);
  const originalStartNextSeason = engine.startNextSeason;
  if (typeof originalStartNextSeason === "function") {
    engine.startNextSeason = function () {
      const state = arguments[0];
      if (isManager(engine, state)) {
        try {
          trackYouthContractRenewals(hub, engine, state, true);
        } catch (error) {
          hub.log("Youth Academy contract renewal tracking failed: " + error.stack);
        }
      }
      const previousSeason = state && state.season;
      const expiringLoans = isManager(engine, state)
        ? expiringYouthLoans(hub, engine, state)
        : [];
      const result = originalStartNextSeason.apply(this, arguments);
      const rolloverCompleted = isManager(engine, state) &&
        state.season !== previousSeason && !(result && result.ok === false);
      if (isManager(engine, state) && !(result && result.ok === false)) {
        try {
          trackYouthContractRenewals(hub, engine, state, false);
        } catch (error) {
          hub.log("Youth Academy contract renewal tracking failed: " + error.stack);
        }
      }
      if (rolloverCompleted) {
        try {
          returnYouthLoans(hub, engine, state, "season-ending", expiringLoans);
        } catch (error) {
          hub.log("Youth Academy loan return failed: " + error.stack);
        }
      }
      if (rolloverCompleted) {
        try {
          ageAcademyProspects(hub, state);
        } catch (error) {
          hub.log("Youth Academy prospect aging failed: " + error.stack);
        }
      }
      if (rolloverCompleted) {
        try {
          expireUnenrolledReportProspects(hub, state);
        } catch (error) {
          hub.log("Youth Academy season report cleanup failed: " + error.stack);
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
      const result = buyOrUpgrade(hub, engine, state, payload.op);
      if (result.ok) notifyStaffReworkFinanceChanged(hub, state);
      return { rlc: result };
    }
    if (payload.op === "spec-choose") {
      const result = chooseAcademySpec(hub, engine, state, payload);
      if (result.ok) notifyStaffReworkFinanceChanged(hub, state);
      return { rlc: result };
    }
    if (payload.op === "spec-upgrade") {
      const result = upgradeAcademySpec(hub, engine, state);
      if (result.ok) notifyStaffReworkFinanceChanged(hub, state);
      return { rlc: result };
    }
    if (payload.op === "spec-switch") {
      const result = switchAcademySpec(hub, engine, state, payload);
      if (result.ok) notifyStaffReworkFinanceChanged(hub, state);
      return { rlc: result };
    }
    if (payload.op === "trials") {
      const result = runOpenTrials(hub, engine, state, payload);
      if (result.ok && result.cost > 0) notifyStaffReworkFinanceChanged(hub, state);
      return { rlc: result };
    }
    if (payload.op === "assign") {
      const result = assignScout(hub, engine, state, payload);
      if (result.ok) notifyStaffReworkFinanceChanged(hub, state);
      return { rlc: result };
    }
    if (payload.op === "unassign") {
      return { rlc: unassignScout(hub, engine, state,
        payload.assignmentId == null ? payload.region : payload.assignmentId) };
    }
    if (payload.op === "sign") {
      const result = signProspect(hub, engine, state, payload);
      if (result.ok) notifyStaffReworkFinanceChanged(hub, state);
      return { rlc: result };
    }
    if (payload.op === "contract") {
      const result = signYouthContract(hub, engine, state, payload);
      if (result.ok) notifyStaffReworkFinanceChanged(hub, state);
      return { rlc: result };
    }
    if (payload.op === "loan-list") return { rlc: listYouthPlayerForLoan(hub, engine, state, payload) };
    if (payload.op === "loan-unlist") return { rlc: unlistYouthPlayerForLoan(hub, engine, state, payload) };
    if (payload.op === "loan-accept") return { rlc: acceptYouthLoanOffer(hub, engine, state, payload) };
    if (payload.op === "loan-decline") {
      const academy = academyData(hub, state);
      academy.loanOffers = academy.loanOffers.filter((offer) =>
        offer && Number(offer.id) !== Number(payload.loanOfferId));
      return { rlc: { ok: true } };
    }
    if (payload.op === "loan-recall") return { rlc: recallYouthLoan(hub, engine, state, payload) };
    if (payload.op === "remove") return { rlc: removeAcademyProspect(hub, engine, state, payload) };
    if (payload.op === "rename") return { rlc: renameAcademyProspect(hub, engine, state, payload) };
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
  youthCoachGrowthForAge,
  academyGrowthForLevel,
  developmentRollSucceeds,
  academyLevelBenefits,
  academyCapacity,
  chooseAcademySpec,
  switchAcademySpec,
  upgradeAcademySpec,
  runOpenTrials,
  ACADEMY_SPECS,
  scoutSearchCost,
  scoutProspectQualityOdds,
  scoutQualityPreview,
  scoutOddsVariants,
  SCOUT_SPECIALISM_POINTS,
  SCOUT_POTENTIAL_QUALITY_ODDS,
  engineerDiscount,
  unassignScout,
  signProspect,
  signYouthContract,
  removeAcademyProspect,
  renameAcademyProspect,
  passProspect,
  view,
  STYLE_IDS,
  CAPACITY_BY_TIER,
  INITIAL_COST,
  UPGRADE_COSTS
};