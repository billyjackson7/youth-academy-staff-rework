"use strict";

const clubBusinessCompat = require("./club-business-compat");
const loanSystem = require("./loan-system");
const staffMarket = require("./staff-market");

const TIER_ORDER = ["bad", "mid", "best"];
const TIER_LABELS = { bad: "Tier I", mid: "Tier II", best: "Tier III" };
const FINANCIAL_DIRECTOR_ROLE = "financial_director";
const FINANCIAL_POLICY_KEYS = ["shortfall", "transfer-surplus", "wage-priority"];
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
const MIN_CONTRACT_SEASONS = 1;
const MAX_CONTRACT_SEASONS = 5;
const DEFAULT_CONTRACT_SEASONS = 2;
// Renewals open in the final ~11 months of a contract (11 x 30.5 days).
const CONTRACT_RENEWAL_WINDOW_DAYS = 335;
const CONTRACT_WARN_1W_DAYS = 7;
// Staff XP: experience earned from work events. Each tier has its own bar
// size; a full bar means one training point is ready to spend on +1 attribute
// within the tier cap (Tier I 8, Tier II 14, Tier III 20). The bar holds at
// full and further XP is discarded until the point is spent. Accrual pauses
// while every role attribute sits at the tier cap.
const XP_BAR_SIZES = { bad: 100, mid: 150, best: 200 };
const XP_TIER_CAPS = { bad: 8, mid: 14, best: 20 };
const XP_FIXTURE = 5;
const XP_SCOUT_REPORT = 15;
const XP_ACADEMY_GROWTH_WEEK = 5;
const XP_LOAN_DEVELOPMENT = 5;
// Roles outside the XP system (no role attributes to train).
const XP_EXEMPT_ROLES = ["data_analyst"];
// Flat training costs charged from the club budget when training a member up
// to a higher tier (not a signing fee; wages and contracts stay untouched).
const UPGRADE_TRAINING_COSTS = { mid: 25000, best: 100000 };
const SEVERANCE_CAP_WEEKS = 52;
const TRAINING_STRATEGIES = ["random", "focus-repeat", "focus-varied"];
const KICKOFF_TRAINING_STRATEGIES = [
  { id: "delay", name: "Delay", sessions: 1 },
  { id: "fake", name: "Fake", sessions: 2 },
  { id: "directional", name: "Directional", sessions: 2 },
  { id: "spanish", name: "Spanish", sessions: 3 },
  { id: "wall", name: "Wall", sessions: 3 }
];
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
    summary: "Hire up to three Scouts. Higher tiers shorten player-scouting jobs and narrow potential estimates; Scouts assigned to Youth Academy improve prospect estimates but cannot take regular scouting jobs. A Scout's Efficiency attribute speeds up scouting jobs, while Eye for Talent improves Youth Academy prospect quality.",
    names: ["Rin Sato", "Milo Vega", "Asha Mwangi", "Luca Petrov", "Noor Haddad", "Tariq Vale", "Sora Kim", "Dara Mensah", "Inez Costa", "Arjun Bose", "Theo Novak", "Mika Tan"],
    tiers: {
      bad: { wage: 4500, realWage: 150, fee: 0, realFee: 0, speed: 1, spread: 3, desc: "Standard player-scouting job duration and potential estimates (±3 points). In Youth Academy searches (2, 4 or 6 months; the fee is the same for every Scout tier), prospects are Standard, Promising or Prodigy at 70%/25%/5% in your region, with potential ranges up to 30 points wide and rating ranges up to 15. Searches outside your region trade 5 points of Standard for Prodigy; in the Scout's specialism region, 3 points move from Standard to Promising." },
      mid: { wage: 9500, realWage: 300, fee: 0, realFee: 0, speed: 1.3, spread: 2, desc: "Player-scouting jobs run at 1.3x speed (about 23% shorter); regular reports narrow potential estimates to ±2 points. In Youth Academy searches (2, 4 or 6 months; the fee is the same for every Scout tier), prospects are Standard, Promising or Prodigy at 55%/35%/10% in your region, with potential ranges up to 20 points wide and rating ranges up to 10. Searches outside your region trade 5 points of Standard for Prodigy; in the Scout's specialism region, 4 points move from Standard to Promising." },
      best: { wage: 16500, realWage: 550, fee: 3200000, realFee: 144000, speed: 1.8, spread: 1, desc: "Player-scouting jobs run at 1.8x speed (about 44% shorter); regular reports narrow potential estimates to ±1 point. In Youth Academy searches (2, 4 or 6 months; the fee is the same for every Scout tier), prospects are Standard, Promising or Prodigy at 45%/40%/15% in your region, with potential ranges up to 15 points wide and rating ranges up to 5. Searches outside your region trade 5 points of Standard for Prodigy; in the Scout's specialism region, 5 points move from Standard to Promising." }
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
    summary: "Improves training cadence and gains. Every tier unlocks Auto-Train; higher tiers unlock more training preferences, including kickoff-strategy training at Tier III.",
    names: ["Ari Novak", "Tessa Wren", "Ren Calder", "Kai Moreau", "Mina Brooks", "Ezra Kim", "Sami Ortega", "Ivy Chen", "Leo Finch", "Nora Vale"],
    tiers: {
      bad: { wage: 6000, realWage: 200, fee: 0, realFee: 0, cooldown: 1, gain: 0.05, auto: true, desc: "Shortens the training cooldown by 1 day and increases gains by 5%. Auto-Train runs only sessions you manually fill; it will not fill empty slots. Auto-Fill, skip-ceiling, and slot-strategy preferences stay locked." },
      mid: { wage: 12500, realWage: 400, fee: 0, realFee: 0, cooldown: 2, gain: 0.07, auto: true, desc: "Shortens the training cooldown by 2 days and increases gains by 7%. Unlocks Auto-Train, Auto-Fill, and skip-ceiling; slot-selection strategies stay locked." },
      best: { wage: 24000, realWage: 750, fee: 4800000, realFee: 224000, cooldown: 2, gain: 0.10, auto: true, desc: "Shortens the training cooldown by 2 days and increases gains by 10%. Unlocks Auto-Train, Auto-Fill, skip-ceiling, all slot-selection strategies, and a preference to prioritize learning a selected kickoff strategy instead of training players until it is learned." }
    }
  },
  engineer: {
    name: "Engineer",
    max: 1,
    summary: "Discounts your club's facility purchase and upgrade costs, monthly facility rent/upkeep, Youth Academy costs, and Club Business building purchases. Engineer tiers can be hired without an HQ unlock.",
    names: ["Pavel Rios", "Mira Stone", "Kenji Hale", "Amara Blake", "Dimitri Lane", "Nori Patel", "Sasha Quinn", "Felix Tan", "Ravi Mercer", "Yuna Park"],
    tiers: {
      bad: { wage: 4500, realWage: 160, fee: 0, realFee: 0, discount: 0.15, desc: "15% off facility purchase and upgrade costs, monthly facility rent/upkeep, all Youth Academy costs (purchase, upgrades, rent, and scout searches), and Club Business building purchases." },
      mid: { wage: 10000, realWage: 320, fee: 0, realFee: 0, discount: 0.25, desc: "25% off facility purchase and upgrade costs, monthly facility rent/upkeep, all Youth Academy costs (purchase, upgrades, rent, and scout searches), and Club Business building purchases." },
      best: { wage: 18500, realWage: 600, fee: 0, realFee: 0, discount: 0.40, desc: "40% off facility purchase and upgrade costs, monthly facility rent/upkeep, all Youth Academy costs (purchase, upgrades, rent, and scout searches), and Club Business building purchases." }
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
      bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0, potential: 1, decay: 0.15, desc: "Adds +1 to reachable potential for club players aged 22 or younger (up to 99); restores 15% of rating lost by players aged 24+ at season start. In the Youth Academy, adds a 10% weekly growth chance and +0.25 rating per success at ages 15-17. Its chance falls by 5 percentage points and gain by 0.05 every three years, to floors of 5% and +0.05. These bonuses stack with the Academy's level benefits; successful rolls repeat until a failed roll ends the week (the Youth Academy's Second Chance Programme specialisation can retry a failed roll)." },
      mid: { wage: 11500, realWage: 370, fee: 0, realFee: 0, potential: 2, decay: 0.30, desc: "Adds +2 to reachable potential for club players aged 22 or younger (up to 99); restores 30% of rating lost by players aged 24+ at season start. In the Youth Academy, adds a 20% weekly growth chance and +0.25 rating per success at ages 15-17. Its chance falls by 5 percentage points and gain by 0.05 every three years, to floors of 10% and +0.05. These bonuses stack with the Academy's level benefits; successful rolls repeat until a failed roll ends the week (the Youth Academy's Second Chance Programme specialisation can retry a failed roll)." },
      best: { wage: 21500, realWage: 700, fee: 4400000, realFee: 200000, potential: 3, decay: 0.50, desc: "Adds +3 to reachable potential for club players aged 22 or younger (up to 99); restores 50% of rating lost by players aged 24+ at season start. In the Youth Academy, adds a 30% weekly growth chance and +0.25 rating per success at ages 15-17. Its chance falls by 5 percentage points and gain by 0.05 every three years, to floors of 15% and +0.05. These bonuses stack with the Academy's level benefits; successful rolls repeat until a failed roll ends the week (the Youth Academy's Second Chance Programme specialisation can retry a failed roll)." }
    }
  },
  playstyle_coach: {
    name: "Playstyle Coach",
    max: 1,
    summary: "Choose one of six playstyle focuses. Matching players who appear in a completed series get one development roll; draws and unused substitutes do not. A coach whose style specialism matches your focus makes those rolls more likely.",
    names: ["Rae Sullivan", "Mikael Torres", "Sana Kim", "Drew Okafor", "Inez Park", "Luca Bennett", "Noor Castillo", "Ari Laurent", "Tariq Brooks", "Mina Vale"],
    tiers: {
      bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0, winChance: 0.25, lossChance: 0.125, ratingGain: 0.05, desc: "A player whose main, secondary, or tertiary style matches the focus and who appears gets a 25% chance of +0.05 after a win, or 12.5% after a loss. No roll on a draw; growth stops at reachable potential and 99. If the coach's style specialism matches the focus, the win chance gains 4 points and the loss chance 2, capped at 50%." },
      mid: { wage: 11500, realWage: 370, fee: 0, realFee: 0, winChance: 0.40, lossChance: 0.20, ratingGain: 0.05, desc: "Each player whose main, secondary, or tertiary style matches the focus and who appears gets a 40% chance of +0.05 after a win, or 20% after a loss. No roll on a draw; growth stops at reachable potential and 99. If the coach's style specialism matches the focus, the win chance gains 4 points and the loss chance 2, capped at 50%." },
      best: { wage: 21500, realWage: 700, fee: 4400000, realFee: 200000, winChance: 0.40, lossChance: 0.20, ratingGain: 0.1, desc: "Each player whose main, secondary, or tertiary style matches the focus and who appears gets a 40% chance of +0.1 after a win, or 20% after a loss. No roll on a draw; growth stops at reachable potential and 99. If the coach's style specialism matches the focus, the win chance gains 4 points and the loss chance 2, capped at 50%." }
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
    summary: "Reduces player, content-creator, and staff wage demands during new negotiations. Financial Preferences can automatically manage the budget split, pay outstanding facility rent, and send monthly expense reports.",
    names: ["Elena Cross", "Marcus Vale", "Nadia Laurent", "Theo Mercer", "Amara Wells", "Julian Park", "Mira Bennett", "Rafael Quinn", "Sana Reed", "Dorian Chen"],
    tiers: {
      bad: { wage: 5000, realWage: 175, fee: 0, realFee: 0, negotiationDiscount: 0.05, desc: "Reduces player demands on new contracts and renewals by 5%, content-creator demands by 5% when a new DM is opened, and staff hiring wages, signing fees, and renewal asks by 5% (never for Financial Director hires themselves). Existing DMs and your entered offers are unchanged." },
      mid: { wage: 11000, realWage: 350, fee: 0, realFee: 0, negotiationDiscount: 0.10, desc: "Reduces player demands on new contracts and renewals by 10%, content-creator demands by 10% when a new DM is opened, and staff hiring wages, signing fees, and renewal asks by 10% (never for Financial Director hires themselves). Existing DMs and your entered offers are unchanged." },
      best: { wage: 21000, realWage: 680, fee: 4000000, realFee: 184000, negotiationDiscount: 0.15, desc: "Reduces player demands on new contracts and renewals by 15%, content-creator demands by 15% when a new DM is opened, and staff hiring wages, signing fees, and renewal asks by 15% (never for Financial Director hires themselves). Existing DMs and your entered offers are unchanged." }
    }
  },
  data_analyst: {
    name: "Data Analyst",
    max: 1,
    summary: "Unlocks the full Analysis tab. Higher tiers add optional monthly club and pre-match opponent reports.",
    names: ["Avery Stone", "Mina Patel", "Elias Kim", "Nadia Brooks", "Ravi Chen", "Sofia Vale", "Theo Morgan", "Imani Park", "Luca Reed", "Zara Quinn"],
    tiers: {
      bad: { wage: 5000, realWage: 175, fee: 0, realFee: 0, desc: "Unlocks all features in the Analysis tab, using available recorded career data." },
      mid: { wage: 11000, realWage: 350, fee: 0, realFee: 0, desc: "Adds an optional monthly report on your club's results, standout players, and areas to watch." },
      best: { wage: 21000, realWage: 680, fee: 4000000, realFee: 184000, desc: "Adds an optional detailed preview of the next opponent before each user-club fixture." }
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

function addYearsToDate(dateStr, years) {
  if (!validDate(dateStr) || !Number.isInteger(years) || years < 0) return null;
  const date = new Date(String(dateStr) + "T00:00:00Z");
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  date.setUTCMonth(month);
  const daysInMonth = new Date(Date.UTC(date.getUTCFullYear(), month + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, daysInMonth));
  return date.toISOString().slice(0, 10);
}

function parseContractSeasons(value, fallback) {
  if ((value === undefined || value === null || value === "") && fallback !== undefined) {
    return fallback;
  }
  const seasons = Number(value);
  return Number.isInteger(seasons) && seasons >= MIN_CONTRACT_SEASONS && seasons <= MAX_CONTRACT_SEASONS
    ? seasons
    : null;
}

function cloneStaffMember(member) {
  const copy = Object.assign({}, member);
  if (member && member.contractWarnings && typeof member.contractWarnings === "object") {
    copy.contractWarnings = Object.assign({}, member.contractWarnings);
  }
  return copy;
}

function ensureMemberContracts(state) {
  if (!state || !Array.isArray(state.staff)) return;
  const currentDate = validDate(state.currentDate) ? state.currentDate : null;
  for (const member of state.staff) {
    if (!member || !ROLES[member.role]) continue;
    const seasons = parseContractSeasons(member.contractSeasons, null);
    if (!seasons) member.contractSeasons = DEFAULT_CONTRACT_SEASONS;
    const anchor = currentDate || (validDate(member.hiredOn) ? member.hiredOn : null);
    if (!validDate(member.hiredOn) && anchor) member.hiredOn = anchor;
    if (!validDate(member.contractEnd) && anchor) {
      member.contractEnd = addYearsToDate(anchor, Number(member.contractSeasons) || DEFAULT_CONTRACT_SEASONS);
    }
    if (member.contractEnd && (!member.contractWarnings || typeof member.contractWarnings !== "object" ||
        member.contractWarnings.endDate !== member.contractEnd)) {
      member.contractWarnings = { endDate: member.contractEnd, w11m: false, w1: false };
    }
  }
}

// Old saves and legacy members: attributes default to the tier's anchor (the
// band floor), so they deliver exactly the documented tier effects, and
// personal factor defaults to 1.
function ensureMemberAttributes(state) {
  if (!state || !Array.isArray(state.staff)) return;
  for (const member of state.staff) {
    if (!member || !ROLES[member.role]) continue;
    if (!member.attributes || typeof member.attributes !== "object") {
      const attributes = {};
      for (const attribute of staffMarket.ROLE_ATTRIBUTES[member.role] || []) {
        attributes[attribute] = staffMarket.attributeAnchorFor(member.tier);
      }
      member.attributes = attributes;
    }
    if (!Number.isFinite(Number(member.personalFactor))) member.personalFactor = 1;
  }
}

// Old saves: XP progress starts at zero.
function ensureMemberXp(state) {
  if (!state || !Array.isArray(state.staff)) return;
  for (const member of state.staff) {
    if (!member || !ROLES[member.role]) continue;
    if (!Number.isFinite(Number(member.xp)) || Number(member.xp) < 0) member.xp = 0;
    const bar = XP_BAR_SIZES[TIER_ORDER[tierRank(member.tier)]] || 100;
    member.xp = Math.min(Number(member.xp), bar);
    // The bank is gone: a full bar means exactly one training point is ready.
    member.xpPoints = Number(member.xp) >= bar ? 1 : 0;
  }
}

function staffXpTier(member) {
  return TIER_ORDER[tierRank(member.tier)] || "bad";
}

// True when every role attribute already sits at the tier cap: XP accrual
// pauses until the member is trained up to a higher tier.
function staffAttributesMaxed(member, tierKey) {
  const roleAttrs = staffMarket.ROLE_ATTRIBUTES[member.role] || [];
  if (!roleAttrs.length) return false;
  const cap = XP_TIER_CAPS[tierKey];
  const attrs = member.attributes && typeof member.attributes === "object" ? member.attributes : {};
  return roleAttrs.every((key) => Number(attrs[key]) >= cap);
}

function grantStaffXp(state, member, amount) {
  if (!member || !ROLES[member.role] || !(Number(amount) > 0)) return;
  if (XP_EXEMPT_ROLES.includes(member.role)) return;
  const tierKey = staffXpTier(member);
  const bar = XP_BAR_SIZES[tierKey] || 100;
  if (staffAttributesMaxed(member, tierKey)) {
    member.xp = bar;
    member.xpPoints = 1;
    return;
  }
  if (!Number.isFinite(Number(member.xp))) member.xp = 0;
  if (!Number.isFinite(Number(member.xpPoints))) member.xpPoints = 0;
  const xp = Number(member.xp) + Number(amount);
  // A full bar means one training point is ready (xpPoints 1). The bar holds
  // at full and any further XP is discarded until the point is spent.
  member.xp = Math.min(xp, bar);
  member.xpPoints = xp >= bar ? 1 : 0;
}

function grantStaffXpForRole(state, roleKey, amount) {
  for (const member of staffFor(state)) {
    if (member && member.role === roleKey) grantStaffXp(state, member, amount);
  }
}

// Display label for a role attribute key ("eye_for_talent" -> "Eye for Talent").
function attributeTitle(key) {
  return String(key == null ? "" : key).split("_").map((word, index) => {
    if (!word) return word;
    if (index > 0) return word;
    return word.charAt(0).toUpperCase() + word.slice(1);
  }).join(" ");
}

// Which of a member's attributes can still be trained at their tier cap.
function trainableAttributeKeys(member) {
  const tierKey = staffXpTier(member);
  const cap = XP_TIER_CAPS[tierKey];
  const attrs = member.attributes && typeof member.attributes === "object"
    ? member.attributes : {};
  return (staffMarket.ROLE_ATTRIBUTES[member.role] || [])
    .filter((key) => Number(attrs[key]) < cap);
}

// One inbox mail per staff member whose XP bar just filled: it names the
// attribute Train +1 would raise (the weakest trainable one, mirroring train())
// and reminds the player the bar holds at full while the point waits.
function sendTrainingReadyMail(hub, engine, state, member) {
  if (!member || !Array.isArray(state.inbox)) return;
  const pushInbox = typeof engine.pushInbox === "function"
    ? engine.pushInbox
    : typeof hub.get === "function" ? hub.get("league", "pushInbox") : null;
  if (typeof pushInbox !== "function") return;
  const role = ROLES[member.role];
  if (!role) return;
  const trainable = trainableAttributeKeys(member);
  if (!trainable.length) return;
  const attrs = member.attributes && typeof member.attributes === "object"
    ? member.attributes : {};
  const target = trainable.reduce((best, key) =>
    Number(attrs[key]) < Number(attrs[best]) ? key : best, trainable[0]);
  const tierKey = staffXpTier(member);
  const bar = XP_BAR_SIZES[tierKey] || 100;
  const body = [
    member.name + " (" + role.name + ", " + TIER_LABELS[tierKey] + ") has completed a full training cycle.",
    "",
    "Experience: " + bar + "/" + bar + " - one training point is ready.",
    "Train +1 will raise " + attributeTitle(target) + " by +1.",
    "",
    "The bar holds at full until the point is spent; any further experience is discarded. Open the Staff tab to train " + member.name + "."
  ].join("\n");
  const key = "staff-rework-training-ready:" + member.id;
  try {
    pushInbox.call(engine, state, {
      type: "board",
      title: "Staff Training Ready - " + member.name,
      body,
      data: { rlcStaffTrainingReady: key }
    });
  } catch (error) {
    if (typeof hub.log === "function") {
      hub.log("Staff Rework could not send a training-ready report: " + error.message);
    }
  }
}

// Runs after each XP-granting pass: mails every non-exempt member whose bar is
// full and who has not been mailed for this full bar yet. Spending a point
// (Train +1) or a tier upgrade resets the marker, so the next full bar mails again.
function processTrainingReadyMails(hub, engine, state) {
  if (!state || !isManager(engine, state) || !Array.isArray(state.inbox)) return;
  const data = addonData(hub, state);
  if (!Array.isArray(data.trainingReadyMailed)) data.trainingReadyMailed = [];
  const mailed = data.trainingReadyMailed;
  for (const member of staffFor(state)) {
    if (!member || !ROLES[member.role]) continue;
    if (XP_EXEMPT_ROLES.includes(member.role)) continue;
    const tierKey = staffXpTier(member);
    const bar = XP_BAR_SIZES[tierKey] || 100;
    if (!(Number(member.xp) >= bar)) continue;
    if (mailed.includes(member.id)) continue;
    sendTrainingReadyMail(hub, engine, state, member);
    mailed.push(member.id);
    if (mailed.length > 60) mailed.splice(0, mailed.length - 60);
  }
}

function contractDaysRemaining(engine, state, member) {
  if (!state || !member || !validDate(state.currentDate) || !validDate(member.contractEnd)) return null;
  return dateDistance(engine, state.currentDate, member.contractEnd);
}

function severanceFor(engine, state, member) {
  const wage = Number(member && member.wage) || 0;
  if (wage <= 0) return 0;
  const daysLeft = contractDaysRemaining(engine, state, member);
  if (daysLeft == null || daysLeft <= 0) return 0;
  const remainingWeeks = daysLeft / 7;
  return Math.max(0, Math.round(Math.min(SEVERANCE_CAP_WEEKS, remainingWeeks * 0.5) * wage));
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
  if (!tier) return 0;
  const base = Number(tier.negotiationDiscount) || 0;
  const multiplier = staffMarket.memberAttributeMultiplier(director, "negotiation");
  return Math.max(0, Math.min(0.20, base * multiplier));
}

function addonData(hub, state) {
  const data = hub.data(state);
  const legacy = state.cpStaff && typeof state.cpStaff === "object" ? state.cpStaff : {};
  if (!data.schemaVersion) {
    data.schemaVersion = 2;
    data.autoTrainEnabled = typeof legacy.autoTrainEnabled === "boolean" ? legacy.autoTrainEnabled : true;
    data.autoFill = typeof legacy.autoFill === "boolean" ? legacy.autoFill : true;
    data.skipCapped = typeof legacy.skipCapped === "boolean" ? legacy.skipCapped : false;
    data.trainingStrategy = "random";
    data.kickoffTrainingEnabled = false;
    data.kickoffTrainingStrategy = "delay";
    data.wagePaidTo = state.currentDate || null;
    data.rentMonth = String(state.currentDate || "").slice(0, 7) || null;
    data.rentArrears = 0;
    data.rentMissedMonths = 0;
    data.autoPayArrears = false;
    data.facilityBanUntil = null;
  }
  if (state.careerPlus && state.careerPlus.autoTrain === true) state.careerPlus.autoTrain = false;
  if (typeof data.autoTrainEnabled !== "boolean") data.autoTrainEnabled = true;
  if (typeof data.autoFill !== "boolean") data.autoFill = true;
  if (typeof data.skipCapped !== "boolean") data.skipCapped = false;
  if (typeof data.kickoffTrainingEnabled !== "boolean") data.kickoffTrainingEnabled = false;
  for (const key of MEDIA_OFFER_SETTING_KEYS) {
    if (typeof data[key] !== "boolean") data[key] = false;
  }
  if (typeof data.autoManageFinances !== "boolean") data.autoManageFinances = false;
  if (typeof data.sendMonthlyExpenseReport !== "boolean") data.sendMonthlyExpenseReport = false;
  if (typeof data.autoPayArrears !== "boolean") data.autoPayArrears = false;
  if (!FINANCIAL_POLICY_KEYS.includes(data.autoManagePolicy)) data.autoManagePolicy = "shortfall";
  if (!Number.isInteger(data.financialReportSequence) || data.financialReportSequence < 1) {
    data.financialReportSequence = 1;
  }
  if (!Array.isArray(data.mediaScheduleNotifiedOffers)) data.mediaScheduleNotifiedOffers = [];
  if (!Array.isArray(data.mediaRecommendedOfferIds)) data.mediaRecommendedOfferIds = [];
  if (typeof data.mediaRecommendationSignature !== "string") data.mediaRecommendationSignature = "";
  if (!TRAINING_STRATEGIES.includes(data.trainingStrategy)) data.trainingStrategy = "random";
  if (!KICKOFF_TRAINING_STRATEGIES.some((strategy) => strategy.id === data.kickoffTrainingStrategy)) {
    data.kickoffTrainingStrategy = "delay";
  }
  if (!PLAYSTYLE_IDS.includes(data.playstyleFocus)) data.playstyleFocus = PLAYSTYLE_IDS[0];
  if (!Number.isFinite(data.rentArrears)) data.rentArrears = 0;
  if (!Number.isFinite(data.rentMissedMonths)) data.rentMissedMonths = 0;
  if (data.facilityBanUntil === undefined) data.facilityBanUntil = null;
  if (typeof data.attributeEffectsEnabled !== "boolean") data.attributeEffectsEnabled = true;
  if (Number(data.schemaVersion) < 2) data.schemaVersion = 2;
  ensureMemberContracts(state);
  ensureMemberAttributes(state);
  ensureMarketState(hub, state, data);
  return data;
}

// Create the save seed and generate the persistent market on first load;
// later calls only fill role/tier combos that a new HQ unlock made available.
function ensureMarketState(hub, state, data) {
  const market = staffMarket.ensureMarketData(hub, state);
  if (!market) return;
  staffMarket.generateUnlockedListings(hub, state);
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
    .map((member) => cloneStaffMember(member));
}

function restoreOrglessStaff(hub, engine, state) {
  const team = teamFor(engine, state);
  if (!isManager(engine, state) || !state || !state.u64 || !team) return;
  const data = addonData(hub, state);
  if (!team.orgless) {
    if (Array.isArray(data.orglessStaffRoster)) {
      if (data.orglessStaffRoster.length) {
        state.staff = data.orglessStaffRoster.map((member) => cloneStaffMember(member));
        ensureMemberContracts(state);
      }
      delete data.orglessStaffRoster;
    }
    return;
  }
  const currentRoster = staffFor(state).filter((member) => member && ROLES[member.role]);
  if (currentRoster.length) {
    data.orglessStaffRoster = currentRoster.map((member) => cloneStaffMember(member));
    return;
  }
  if (!Array.isArray(data.orglessStaffRoster)) data.orglessStaffRoster = [];
  if (data.orglessStaffRoster.length) {
    state.staff = data.orglessStaffRoster.map((member) => cloneStaffMember(member));
    ensureMemberContracts(state);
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

// Phase B attribute effects: one attribute per role scales its tier values by
// 1 + (attribute - anchor) * 0.03, anchored at the tier's band floor (Tier I 3,
// Tier II 9, Tier III 15). At the anchor the values equal the tier values exactly.
const EFFECT_ATTRIBUTE_KEYS = {
  scout: "efficiency",
  mental_coach: "composure",
  media_trainer: "marketing",
  assistant_coach: "training",
  physio: "treatment",
  financial_director: "negotiation",
  playstyle_coach: "tactics",
  loan_manager: "mentoring",
  engineer: "cost_control",
  // The Youth Development Coach's Teaching scales its Academy weekly growth
  // chance at the point of use (see youth-academy academy-system.js), the same
  // way the Loan Manager's Mentoring scales loan development chances.
  youth_coach: "teaching"
};

const SCALED_TIER_FIELDS = {
  scout: ["speed"],
  mental_coach: ["ego", "morale", "chat", "formLoss"],
  media_trainer: ["sponsor", "followers"],
  assistant_coach: ["gain"],
  physio: ["recovery"],
  financial_director: ["negotiationDiscount"],
  playstyle_coach: ["winChance", "lossChance"],
  engineer: ["discount"]
};

function scaleTierEffects(state, role, member, tier) {
  const fields = SCALED_TIER_FIELDS[role];
  if (!fields || !member) return tier;
  // The shared on/off flag can turn every attribute effect neutral.
  if (typeof staffMarket.attributeEffectsEnabled === "function" &&
      !staffMarket.attributeEffectsEnabled(state)) return tier;
  const attribute = EFFECT_ATTRIBUTE_KEYS[role];
  const multiplier = staffMarket.memberAttributeMultiplier(member, attribute);
  if (multiplier === 1) return tier;
  const scaled = Object.assign({}, tier);
  for (const field of fields) {
    const value = Number(scaled[field]);
    if (!Number.isFinite(value)) continue;
    let scaledValue = value * multiplier;
    if (role === "scout" && field === "speed") scaledValue = Math.max(1, scaledValue);
    if (role === "financial_director") scaledValue = Math.min(0.20, scaledValue);
    if (role === "playstyle_coach") scaledValue = Math.min(1, scaledValue);
    if (role === "engineer") scaledValue = Math.min(0.45, scaledValue);
    scaled[field] = Math.round(scaledValue * 10000) / 10000;
  }
  return scaled;
}

function roleEffect(state, role) {
  const member = bestMember(state, role);
  if (!member) return null;
  const tier = ROLES[role].tiers[TIER_ORDER[tierRank(member.tier)]];
  if (!tier) return null;
  return { member, tier: scaleTierEffects(state, role, member, tier) };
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

function previousMonth(current) {
  const date = new Date(current + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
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

function dataAnalystFor(state) {
  return roleEffect(state, "data_analyst");
}

function syncDataAnalystPreferences(hub, state) {
  const data = addonData(hub, state);
  const analyst = dataAnalystFor(state);
  if (!analyst) return data;
  const rank = tierRank(analyst.member.tier);
  if (rank >= 1 && typeof data.analysisMonthlyReportEnabled !== "boolean") {
    data.analysisMonthlyReportEnabled = true;
    data.analysisMonthlyReportAnchor = monthOfDate(state.currentDate);
  }
  if (rank >= 2 && typeof data.analysisOpponentPreviewEnabled !== "boolean") {
    data.analysisOpponentPreviewEnabled = true;
  }
  if (!Array.isArray(data.analysisOpponentReportsSent)) {
    data.analysisOpponentReportsSent = [];
  }
  return data;
}

function analystTeamName(engine, state, id) {
  const team = typeof engine.teamById === "function"
    ? engine.teamById(state, id)
    : (Array.isArray(state.teams) ? state.teams : [])
      .find((entry) => entry && String(entry.id) === String(id));
  return team && team.name ? String(team.name) : "Unknown club";
}

function reportFixtureKey(fixture) {
  if (fixture && fixture.id != null) return "fixture:" + String(fixture.id);
  return "fixture:" + [fixture && fixture.date, fixture && fixture.homeId, fixture && fixture.awayId]
    .map((value) => String(value == null ? "" : value)).join(":");
}

function analystPlayerLines(fixtures, teamId, engine, state, currentRosterOnly) {
  const players = new Map();
  const rosterIds = currentRosterOnly
    ? new Set((Array.isArray(state.players) ? state.players : []).filter((player) => player && !player.retired &&
      String(player.teamId) === String(teamId)).map((player) => String(player.id)))
    : null;
  for (const fixture of fixtures) {
    for (const game of Array.isArray(fixture.games) ? fixture.games : []) {
      if (!game) continue;
      const sides = [
        { teamId: fixture.homeId, lines: game.homeLines },
        { teamId: fixture.awayId, lines: game.awayLines }
      ];
      for (const side of sides) {
        if (String(side.teamId) !== String(teamId)) continue;
        for (const line of Array.isArray(side.lines) ? side.lines : []) {
          if (!line || line.id == null ||
              rosterIds && !rosterIds.has(String(line.id))) continue;
          const playerModel = typeof engine.playerById === "function"
            ? engine.playerById(state, line.id)
            : null;
          let player = players.get(String(line.id));
          if (!player) {
            player = {
              id: line.id,
              name: String(line.name || playerModel && playerModel.name || "Unknown player"),
              games: 0,
              points: 0, pointsGames: 0,
              goals: 0, goalsGames: 0,
              assists: 0, assistsGames: 0,
              shots: 0, shotsGames: 0,
              saves: 0, savesGames: 0,
              contributions: 0, contributionGames: 0,
              conversionGoals: 0, conversionShots: 0, conversionGames: 0
            };
            players.set(String(line.id), player);
          }
          player.games++;
          for (const key of ["points", "goals", "assists", "shots", "saves"]) {
            if (line[key] == null || !Number.isFinite(Number(line[key]))) continue;
            player[key] += Number(line[key]);
            player[key + "Games"]++;
          }
          const goalsRecorded = line.goals != null && Number.isFinite(Number(line.goals));
          const assistsRecorded = line.assists != null && Number.isFinite(Number(line.assists));
          if (goalsRecorded && assistsRecorded) {
            player.contributions += Number(line.goals) + Number(line.assists);
            player.contributionGames++;
          }
          const shotsRecorded = line.shots != null && Number.isFinite(Number(line.shots));
          if (goalsRecorded && shotsRecorded) {
            player.conversionGoals += Number(line.goals);
            player.conversionShots += Number(line.shots);
            player.conversionGames++;
          }
          if (player.name === "Unknown player" && (line.name || playerModel && playerModel.name)) {
            player.name = String(line.name || playerModel.name);
          }
        }
      }
    }
  }
  return Array.from(players.values()).map((player) => Object.assign(player, {
    pointsPerGame: player.pointsGames ? player.points / player.pointsGames : null,
    goalsPerGame: player.goalsGames ? player.goals / player.goalsGames : null,
    assistsPerGame: player.assistsGames ? player.assists / player.assistsGames : null,
    contributionsPerGame: player.contributionGames
      ? player.contributions / player.contributionGames : null,
    shotsPerGame: player.shotsGames ? player.shots / player.shotsGames : null,
    savesPerGame: player.savesGames ? player.saves / player.savesGames : null,
    shotConversion: player.conversionGames && player.conversionShots > 0
      ? player.conversionGoals / player.conversionShots * 100 : null
  }));
}

function rankAnalystPlayers(players, limit) {
  const metric = players.some((player) => player.pointsPerGame != null)
    ? "pointsPerGame" : "contributionsPerGame";
  return {
    metric,
    players: rankAnalystPlayersByMetric(players, metric, limit)
  };
}

function rankAnalystPlayersByMetric(players, metric, limit) {
  const ranked = players.filter((player) => player[metric] != null)
    .sort((a, b) => b[metric] - a[metric] || a.name.localeCompare(b.name));
  return Number.isInteger(limit) ? ranked.slice(0, limit) : ranked;
}

function analystRateChange(current, previous) {
  if (current == null || previous == null) return null;
  const currentRate = Number(Number(current).toFixed(1));
  const previousRate = Number(Number(previous).toFixed(1));
  return Number((currentRate - previousRate).toFixed(1));
}

function analystContributionConcentration(players) {
  const comparablePlayers = players.filter((player) => player.contributionGames > 0);
  const totalContributions = comparablePlayers.reduce((total, player) =>
    total + player.contributions, 0);
  const candidates = comparablePlayers.filter((player) => player.contributions > 0);
  const leaders = rankAnalystPlayersByMetric(candidates, "contributions", 3);
  const leadingContributions = leaders.reduce((total, player) =>
    total + player.contributions, 0);
  return {
    available: totalContributions > 0,
    playersWithData: comparablePlayers.length,
    lineSamples: comparablePlayers.reduce((total, player) =>
      total + player.contributionGames, 0),
    totalContributions,
    leaderCount: leaders.length,
    leadingContributions,
    leadingShare: totalContributions
      ? leadingContributions / totalContributions * 100 : null,
    leaders: leaders.map((player) => ({
      name: player.name,
      contributions: player.contributions,
      contributionGames: player.contributionGames,
      share: totalContributions
        ? player.contributions / totalContributions * 100 : null
    }))
  };
}

function analystClubPeriod(fixtures, teamId) {
  let wins = 0;
  let losses = 0;
  let seriesSamples = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let goalSamples = 0;
  const form = [];
  const recentFirst = fixtures.slice().sort((a, b) =>
    String(b.date).localeCompare(String(a.date)));
  for (const fixture of recentFirst) {
    const isHome = String(fixture.homeId) === String(teamId);
    const teamWins = Number(isHome ? fixture.homeWins : fixture.awayWins);
    const opponentWins = Number(isHome ? fixture.awayWins : fixture.homeWins);
    if (fixture.homeWins != null && fixture.awayWins != null &&
        Number.isFinite(teamWins) && Number.isFinite(opponentWins) && teamWins !== opponentWins) {
      seriesSamples++;
      if (teamWins > opponentWins) {
        wins++;
        form.push("W");
      } else {
        losses++;
        form.push("L");
      }
    }
    const rawScored = isHome ? fixture.homeGoals : fixture.awayGoals;
    const rawConceded = isHome ? fixture.awayGoals : fixture.homeGoals;
    const scored = Number(rawScored);
    const conceded = Number(rawConceded);
    if (rawScored != null && rawConceded != null &&
        Number.isFinite(scored) && Number.isFinite(conceded)) {
      goalsFor += scored;
      goalsAgainst += conceded;
      goalSamples++;
    }
  }
  return {
    fixtures: fixtures.length,
    wins,
    losses,
    seriesSamples,
    winRate: seriesSamples ? wins / seriesSamples * 100 : null,
    goalsFor,
    goalsAgainst,
    goalSamples,
    goalsForPerFixture: goalSamples ? goalsFor / goalSamples : null,
    goalsAgainstPerFixture: goalSamples ? goalsAgainst / goalSamples : null,
    goalDifferencePerFixture: goalSamples ? (goalsFor - goalsAgainst) / goalSamples : null,
    form
  };
}

// Best series = the largest margin among series the club won; worst series = the largest
// margin among series it lost. Ties go to the better/worse goal difference, then the earlier date.
// A side is null when the month contains no decided series of that kind.
function analystSeriesHighlights(fixtures, teamId, engine, state) {
  const entries = [];
  for (const fixture of fixtures) {
    const isHome = String(fixture.homeId) === String(teamId);
    const winsFor = Number(isHome ? fixture.homeWins : fixture.awayWins);
    const winsAgainst = Number(isHome ? fixture.awayWins : fixture.homeWins);
    if (fixture.homeWins == null || fixture.awayWins == null ||
        !Number.isFinite(winsFor) || !Number.isFinite(winsAgainst) || winsFor === winsAgainst) continue;
    const rawFor = isHome ? fixture.homeGoals : fixture.awayGoals;
    const rawAgainst = isHome ? fixture.awayGoals : fixture.homeGoals;
    const goalsFor = rawFor != null && Number.isFinite(Number(rawFor)) ? Number(rawFor) : null;
    const goalsAgainst = rawAgainst != null && Number.isFinite(Number(rawAgainst)) ? Number(rawAgainst) : null;
    const opponentId = isHome ? fixture.awayId : fixture.homeId;
    entries.push({
      date: String(fixture.date),
      opponentId,
      opponentName: analystTeamName(engine, state, opponentId),
      winsFor,
      winsAgainst,
      margin: winsFor - winsAgainst,
      goalsFor,
      goalsAgainst,
      goalDifference: goalsFor != null && goalsAgainst != null ? goalsFor - goalsAgainst : null
    });
  }
  const goalDifference = (entry) => entry.goalDifference == null ? -Infinity : entry.goalDifference;
  const compare = (a, b) => {
    if (a.margin !== b.margin) return b.margin - a.margin;
    const ga = goalDifference(a);
    const gb = goalDifference(b);
    if (ga !== gb) return ga < gb ? 1 : -1;
    return a.date.localeCompare(b.date);
  };
  const won = entries.filter((entry) => entry.margin > 0).sort(compare);
  const lost = entries.filter((entry) => entry.margin < 0).sort((a, b) => -compare(a, b) ||
    a.date.localeCompare(b.date));
  return {
    samples: entries.length,
    best: won.length ? won[0] : null,
    worst: lost.length ? lost[0] : null
  };
}

// The player whose per-game output changed the most (in percent) against the previous month.
// Uses Score per game when available, otherwise goals + assists per game. A player needs at
// least MIN_LINES recorded lines in both months and a positive previous value.
function analystBiggestMover(currentPlayers, previousPlayersById) {
  const MIN_LINES = 2;
  const specs = [
    { metric: "pointsPerGame", samples: "pointsGames" },
    { metric: "contributionsPerGame", samples: "contributionGames" }
  ];
  for (const spec of specs) {
    const candidates = [];
    for (const player of currentPlayers) {
      const previous = previousPlayersById.get(String(player.id));
      if (!previous) continue;
      const current = player[spec.metric];
      const before = previous[spec.metric];
      if (current == null || before == null || !(before > 0)) continue;
      if (player[spec.samples] < MIN_LINES || previous[spec.samples] < MIN_LINES) continue;
      const change = current - before;
      if (change === 0) continue;
      candidates.push({
        id: player.id,
        name: player.name,
        metric: spec.metric,
        previous: before,
        previousSamples: previous[spec.samples],
        current,
        currentSamples: player[spec.samples],
        change,
        changePercent: change / before * 100
      });
    }
    if (candidates.length) {
      candidates.sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent) ||
        Math.abs(b.change) - Math.abs(a.change) || a.name.localeCompare(b.name));
      return Object.assign({ minLines: MIN_LINES, candidates: candidates.length }, candidates[0]);
    }
  }
  return null;
}

function monthlyAnalystReport(state, month, engine) {
  const teamId = state.userTeamId;
  const fixtures = (Array.isArray(state.fixtures) ? state.fixtures : []).filter((fixture) =>
    fixture && fixture.played && validDate(fixture.date) &&
    String(fixture.date).slice(0, 7) === month &&
    (String(fixture.homeId) === String(teamId) || String(fixture.awayId) === String(teamId)))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const comparisonMonth = previousMonth(month);
  const previousFixtures = (Array.isArray(state.fixtures) ? state.fixtures : []).filter((fixture) =>
    fixture && fixture.played && validDate(fixture.date) &&
    String(fixture.date).slice(0, 7) === comparisonMonth &&
    (String(fixture.homeId) === String(teamId) || String(fixture.awayId) === String(teamId)))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const current = analystClubPeriod(fixtures, teamId);
  const previous = analystClubPeriod(previousFixtures, teamId);
  const currentPlayers = analystPlayerLines(fixtures, teamId, engine, state);
  const previousPlayers = analystPlayerLines(previousFixtures, teamId, engine, state);
  const previousPlayersById = new Map(previousPlayers.map((player) => [String(player.id), player]));
  const rankedPlayers = rankAnalystPlayers(currentPlayers, 5);
  let playerComparisonCount = 0;
  const playerChanges = currentPlayers.map((player) => {
    const previousPlayer = previousPlayersById.get(String(player.id));
    if (!previousPlayer) return null;
    const goalContributions = analystRateChange(
      player.contributionsPerGame, previousPlayer.contributionsPerGame
    );
    const shotConversion = analystRateChange(
      player.shotConversion, previousPlayer.shotConversion
    );
    if (goalContributions == null && shotConversion == null) return null;
    playerComparisonCount++;
    const hasChange = (goalContributions != null && goalContributions !== 0) ||
      (shotConversion != null && shotConversion !== 0);
    if (!hasChange) return null;
    return {
      id: player.id,
      name: player.name,
      goalContributions: goalContributions == null ? null : {
        previous: previousPlayer.contributionsPerGame,
        previousSamples: previousPlayer.contributionGames,
        current: player.contributionsPerGame,
        currentSamples: player.contributionGames,
        change: goalContributions
      },
      shotConversion: shotConversion == null ? null : {
        previous: previousPlayer.shotConversion,
        previousGoals: previousPlayer.conversionGoals,
        previousShots: previousPlayer.conversionShots,
        previousSamples: previousPlayer.conversionGames,
        current: player.shotConversion,
        currentGoals: player.conversionGoals,
        currentShots: player.conversionShots,
        currentSamples: player.conversionGames,
        change: shotConversion
      }
    };
  }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  const contributionConcentration = analystContributionConcentration(currentPlayers);
  const players = rankedPlayers.players.map((player) => {
    const previousPlayer = previousPlayersById.get(String(player.id));
    const previousValue = previousPlayer && previousPlayer[rankedPlayers.metric] != null
      ? previousPlayer[rankedPlayers.metric] : null;
    return Object.assign({}, player, {
      metric: rankedPlayers.metric,
      previousMonth: previousPlayer ? {
        games: previousPlayer.games,
        pointsPerGame: previousPlayer.pointsPerGame,
        contributionsPerGame: previousPlayer.contributionsPerGame,
        comparableValue: previousValue,
        change: previousValue == null ? null : player[rankedPlayers.metric] - previousValue
      } : null
    });
  });
  const areasToWatch = [];
  if (current.seriesSamples >= 3 && current.wins * 2 < current.seriesSamples) {
    areasToWatch.push("below_half_series_wins");
  }
  if (current.goalSamples > 0 && current.goalsAgainst > current.goalsFor) {
    areasToWatch.push("negative_goal_difference");
  }
  if (current.goalSamples >= 3 && previous.goalSamples >= 3 &&
      current.goalsForPerFixture < previous.goalsForPerFixture) {
    areasToWatch.push("declining_goal_output");
  }
  if (current.goalSamples >= 3 && previous.goalSamples >= 3 &&
      current.goalsAgainstPerFixture > previous.goalsAgainstPerFixture) {
    areasToWatch.push("increasing_goals_conceded");
  }
  if (current.seriesSamples >= 3 && previous.seriesSamples >= 3 &&
      current.winRate < previous.winRate) {
    areasToWatch.push("declining_win_rate");
  }
  if (!areasToWatch.length) {
    areasToWatch.push(current.seriesSamples || current.goalSamples
      ? "no_clear_warning"
      : "insufficient_match_data");
  }
  return Object.assign({
    month,
    comparisonMonth,
    clubName: analystTeamName(engine, state, teamId),
    current,
    previous,
    playerMetric: rankedPlayers.metric,
    players,
    playerChanges,
    playerComparisonCount,
    contributionConcentration,
    seriesHighlights: analystSeriesHighlights(fixtures, teamId, engine, state),
    biggestMover: analystBiggestMover(currentPlayers, previousPlayersById),
    areasToWatch
  }, current);
}

function sendDataAnalystReport(hub, engine, state, key, title, payload, dataKey) {
  if (!Array.isArray(state.inbox)) {
    if (typeof hub.log === "function") hub.log("Staff Rework could not send a Data Analyst report: inbox is unavailable.");
    return false;
  }
  const pushInbox = typeof engine.pushInbox === "function"
    ? engine.pushInbox
    : typeof hub.get === "function" ? hub.get("league", "pushInbox") : null;
  if (typeof pushInbox !== "function") {
    if (typeof hub.log === "function") hub.log("Staff Rework could not send a Data Analyst report: inbox API is unavailable.");
    return false;
  }
  if (state.inbox.some((message) => message && message.data && message.data[dataKey] &&
      message.data[dataKey].key === key)) return true;
  const maxId = state.inbox.reduce((max, message) =>
    Math.max(max, Number(message && message.id) || 0), 0);
  if (!Number.isInteger(state.nextId) || state.nextId <= maxId) state.nextId = maxId + 1;
  try {
    pushInbox.call(engine, state, {
      type: "board",
      title,
      body: "A Data Analyst report is ready to review.",
      data: { [dataKey]: Object.assign({ key }, payload) }
    });
  } catch (error) {
    if (typeof hub.log === "function") {
      hub.log("Staff Rework could not send a Data Analyst report: " + error.message);
    }
    return false;
  }
  if (!state.inbox.some((message) => message && message.data && message.data[dataKey] &&
      message.data[dataKey].key === key)) {
    if (typeof hub.log === "function") hub.log("Staff Rework inbox API did not retain the Data Analyst report.");
    return false;
  }
  return true;
}

function processDataAnalystMonthlyReport(hub, engine, state) {
  const analyst = dataAnalystFor(state);
  if (!analyst || tierRank(analyst.member.tier) < 1) return;
  const data = syncDataAnalystPreferences(hub, state);
  if (!data.analysisMonthlyReportEnabled) return;
  const currentMonth = monthOfDate(state.currentDate);
  if (!currentMonth) return;
  if (!validMonth(data.analysisMonthlyReportAnchor)) {
    data.analysisMonthlyReportAnchor = currentMonth;
    return;
  }
  if (data.analysisMonthlyReportAnchor === currentMonth) return;
  const reportMonth = isNextMonth(data.analysisMonthlyReportAnchor, currentMonth)
    ? data.analysisMonthlyReportAnchor
    : previousMonth(currentMonth);
  const key = String(state.userTeamId) + ":" + reportMonth;
  if (!sendDataAnalystReport(hub, engine, state, key,
    "Data Analyst - Monthly Club Report",
    monthlyAnalystReport(state, reportMonth, engine),
    "rlcDataAnalystMonthlyReport")) return;
  data.analysisMonthlyReportAnchor = currentMonth;
}

function analystPlaystyleProfile(state, player) {
  if (!player) return null;
  const snapshotProfiles = state && PLAYSTYLE_CACHE.get(state);
  const profiles = state && state.playstyles;
  const profile = player.youthAcademyStyleProfile ||
    (snapshotProfiles && snapshotProfiles[player.id]) ||
    (profiles && profiles[player.id]) || null;
  return profile && typeof profile === "object" ? profile : null;
}

function analystStyleName(id) {
  const option = PLAYSTYLE_OPTIONS.find((style) => style.id === id);
  return option ? option.name : null;
}

// Counts how many current roster players have each playstyle as their main or extra style.
function analystStyleProfile(state, teamId) {
  const counts = new Map();
  let total = 0;
  let known = 0;
  for (const player of Array.isArray(state.players) ? state.players : []) {
    if (!player || player.retired || String(player.teamId) !== String(teamId)) continue;
    total++;
    const profile = analystPlaystyleProfile(state, player);
    if (!profile || !PLAYSTYLE_IDS.includes(profile.main)) continue;
    known++;
    const entry = (id) => {
      if (!counts.has(id)) counts.set(id, { id, name: analystStyleName(id), main: 0, secondary: 0 });
      return counts.get(id);
    };
    entry(profile.main).main++;
    const extras = Array.isArray(profile.extra) ? profile.extra : [];
    for (const id of new Set(extras)) {
      if (PLAYSTYLE_IDS.includes(id) && id !== profile.main) entry(id).secondary++;
    }
  }
  return {
    players: total,
    known,
    styles: Array.from(counts.values()).sort((a, b) =>
      b.main - a.main || b.secondary - a.secondary || a.name.localeCompare(b.name))
  };
}

// The two players most likely to hurt you, ranked by recorded goal contributions per game
// (or Score per game when contribution data is missing). Needs at least two recorded lines.
function analystOpponentThreats(state, players) {
  let metric = "contributionsPerGame";
  let pool = players.filter((player) =>
    player.contributionGames >= 2 && player.contributionsPerGame != null);
  if (!pool.length) {
    metric = "pointsPerGame";
    pool = players.filter((player) => player.pointsGames >= 2 && player.pointsPerGame != null);
  }
  const ranked = rankAnalystPlayersByMetric(pool, metric, 2);
  return {
    metric,
    players: ranked.map((player) => {
      const profile = analystPlaystyleProfile(state, engineSafePlayer(state, player.id));
      let role = null;
      if (metric === "contributionsPerGame") {
        const goals = player.goalsPerGame || 0;
        const assists = player.assistsPerGame || 0;
        role = goals > 0 && goals >= assists * 1.5 ? "scorer"
          : assists > 0 && assists >= goals * 1.5 ? "playmaker" : "all_round";
      }
      return {
        id: player.id,
        name: player.name,
        style: profile && PLAYSTYLE_IDS.includes(profile.main) ? profile.main : null,
        styleName: profile && PLAYSTYLE_IDS.includes(profile.main) ? analystStyleName(profile.main) : null,
        role,
        samples: metric === "contributionsPerGame" ? player.contributionGames : player.pointsGames,
        contributionsPerGame: player.contributionsPerGame,
        goalsPerGame: player.goalsPerGame,
        assistsPerGame: player.assistsPerGame,
        shotsPerGame: player.shotsPerGame,
        shotConversion: player.shotConversion,
        pointsPerGame: player.pointsPerGame
      };
    })
  };
}

function engineSafePlayer(state, id) {
  return (Array.isArray(state.players) ? state.players : [])
    .find((player) => player && String(player.id) === String(id)) || null;
}

function analystAddDefenseSample(totals, fixture, isHome) {
  const rawAgainst = isHome ? fixture.awayGoals : fixture.homeGoals;
  const against = Number(rawAgainst);
  const hasAgainst = rawAgainst != null && Number.isFinite(against);
  if (hasAgainst) {
    totals.against += against;
    totals.againstSamples++;
  }
  let saves = 0;
  let savesRecorded = false;
  for (const game of Array.isArray(fixture.games) ? fixture.games : []) {
    if (!game) continue;
    for (const line of Array.isArray(isHome ? game.homeLines : game.awayLines)
      ? (isHome ? game.homeLines : game.awayLines) : []) {
      if (line && line.saves != null && Number.isFinite(Number(line.saves))) {
        saves += Number(line.saves);
        savesRecorded = true;
      }
    }
  }
  if (hasAgainst && savesRecorded) {
    totals.pairedSaves += saves;
    totals.pairedAgainst += against;
    totals.pairedSamples++;
  }
}

function analystDefenseTotals() {
  return { against: 0, againstSamples: 0, pairedSaves: 0, pairedAgainst: 0, pairedSamples: 0 };
}

// Compares the opponent's recent defence with the retained league-wide baseline.
// Goals conceded per fixture: higher is worse. Saves per goal allowed (SVPGA): lower is worse.
// Saves are never judged on their own, because they are not adjusted for shots faced.
function analystDefenseWeakness(state, opponentId, opponentFixtures, beforeDate) {
  const opponent = analystDefenseTotals();
  for (const fixture of opponentFixtures) {
    analystAddDefenseSample(opponent, fixture, String(fixture.homeId) === String(opponentId));
  }
  const league = analystDefenseTotals();
  for (const fixture of Array.isArray(state.fixtures) ? state.fixtures : []) {
    if (!fixture || !fixture.played || !validDate(fixture.date) ||
        String(fixture.date) >= beforeDate) continue;
    analystAddDefenseSample(league, fixture, true);
    analystAddDefenseSample(league, fixture, false);
  }
  const MIN_SAMPLES = 3;
  const indicators = [];
  const leagueAgainst = league.againstSamples ? league.against / league.againstSamples : null;
  const opponentAgainst = opponent.againstSamples ? opponent.against / opponent.againstSamples : null;
  if (opponentAgainst != null && leagueAgainst != null && leagueAgainst > 0) {
    indicators.push({
      key: "goals_against",
      value: opponentAgainst,
      league: leagueAgainst,
      samples: opponent.againstSamples,
      gapPercent: (opponentAgainst - leagueAgainst) / leagueAgainst * 100
    });
  }
  const opponentSvpga = opponent.pairedAgainst > 0 ? opponent.pairedSaves / opponent.pairedAgainst : null;
  const leagueSvpga = league.pairedAgainst > 0 ? league.pairedSaves / league.pairedAgainst : null;
  if (opponentSvpga != null && leagueSvpga != null && leagueSvpga > 0) {
    indicators.push({
      key: "svpga",
      value: opponentSvpga,
      league: leagueSvpga,
      samples: opponent.pairedSamples,
      gapPercent: (leagueSvpga - opponentSvpga) / leagueSvpga * 100
    });
  }
  const eligible = indicators.filter((item) => item.samples >= MIN_SAMPLES && item.gapPercent > 0)
    .sort((a, b) => b.gapPercent - a.gapPercent);
  return {
    indicators,
    weakest: eligible.length ? eligible[0].key : null,
    minSamples: MIN_SAMPLES
  };
}

function opponentAnalystReport(engine, state, fixture, teamId) {
  const isHome = String(fixture.homeId) === String(teamId);
  const opponentId = isHome ? fixture.awayId : fixture.homeId;
  const beforeDate = String(fixture.date || "");
  const prior = (Array.isArray(state.fixtures) ? state.fixtures : []).filter((entry) =>
    entry && entry.played && validDate(entry.date) && String(entry.date) < beforeDate &&
    (String(entry.homeId) === String(opponentId) || String(entry.awayId) === String(opponentId)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
  const clubRecent = (Array.isArray(state.fixtures) ? state.fixtures : []).filter((entry) =>
    entry && entry.played && validDate(entry.date) && String(entry.date) < beforeDate &&
    (String(entry.homeId) === String(teamId) || String(entry.awayId) === String(teamId)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
  const opponentPeriod = analystClubPeriod(prior, opponentId);
  const clubPeriod = analystClubPeriod(clubRecent, teamId);
  const opponentPlayers = analystPlayerLines(prior, opponentId, engine, state, true);
  const opponentRanking = rankAnalystPlayers(opponentPlayers, 3);
  const headToHead = (Array.isArray(state.fixtures) ? state.fixtures : []).filter((entry) =>
    entry && entry.played && validDate(entry.date) && String(entry.date) < beforeDate &&
    ((String(entry.homeId) === String(teamId) && String(entry.awayId) === String(opponentId)) ||
     (String(entry.awayId) === String(teamId) && String(entry.homeId) === String(opponentId))))
    .sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
  let headToHeadWins = 0;
  let headToHeadLosses = 0;
  for (const entry of headToHead) {
    const userHome = String(entry.homeId) === String(teamId);
    const userWins = Number(userHome ? entry.homeWins : entry.awayWins);
    const opponentWins = Number(userHome ? entry.awayWins : entry.homeWins);
    if (entry.homeWins == null || entry.awayWins == null ||
        !Number.isFinite(userWins) || !Number.isFinite(opponentWins) ||
        userWins === opponentWins) continue;
    if (userWins > opponentWins) headToHeadWins++;
    else headToHeadLosses++;
  }
  const keyFindings = [];
  const latestForm = opponentPeriod.form.slice(0, 3);
  if (latestForm.length === 3 && latestForm.every((result) => result === latestForm[0])) {
    keyFindings.push({
      type: "form_streak",
      result: latestForm[0],
      count: latestForm.length
    });
  } else if (opponentPeriod.seriesSamples >= 3) {
    keyFindings.push({
      type: "recent_record",
      wins: opponentPeriod.wins,
      losses: opponentPeriod.losses,
      samples: opponentPeriod.seriesSamples
    });
  }
  if (opponentPeriod.goalSamples >= 3) {
    keyFindings.push({
      type: "goal_difference",
      goalsFor: opponentPeriod.goalsFor,
      goalsAgainst: opponentPeriod.goalsAgainst,
      samples: opponentPeriod.goalSamples
    });
  }
  const leadingPlayer = opponentRanking.players[0];
  if (leadingPlayer) {
    keyFindings.push({
      type: "leading_player",
      name: leadingPlayer.name,
      metric: opponentRanking.metric,
      value: leadingPlayer[opponentRanking.metric],
      samples: opponentRanking.metric === "pointsPerGame"
        ? leadingPlayer.pointsGames : leadingPlayer.contributionGames
    });
  }
  if (headToHeadWins + headToHeadLosses >= 3) {
    keyFindings.push({
      type: "head_to_head",
      wins: headToHeadWins,
      losses: headToHeadLosses,
      samples: headToHeadWins + headToHeadLosses
    });
  }
  if (!keyFindings.length) keyFindings.push({ type: "insufficient_data" });
  return {
    fixtureKey: reportFixtureKey(fixture),
    fixtureDate: fixture.date || null,
    opponentId,
    opponentName: analystTeamName(engine, state, opponentId),
    priorFixtures: prior.length,
    form: opponentPeriod.form,
    wins: opponentPeriod.wins,
    losses: opponentPeriod.losses,
    goalSamples: opponentPeriod.goalSamples,
    goalsFor: opponentPeriod.goalsFor,
    goalsAgainst: opponentPeriod.goalsAgainst,
    goalsForPerFixture: opponentPeriod.goalsForPerFixture,
    goalsAgainstPerFixture: opponentPeriod.goalsAgainstPerFixture,
    opponentRecentPeriod: opponentPeriod,
    clubRecentFixtureCount: clubRecent.length,
    clubRecentPeriod: clubPeriod,
    playerMetric: opponentRanking.metric,
    styleProfile: {
      opponent: analystStyleProfile(state, opponentId),
      club: analystStyleProfile(state, teamId)
    },
    threats: analystOpponentThreats(state, opponentPlayers),
    defense: analystDefenseWeakness(state, opponentId, prior, beforeDate),
    keyFindings,
    headToHeadSamples: headToHeadWins + headToHeadLosses,
    headToHeadWins,
    headToHeadLosses,
    players: opponentRanking.players
  };
}

function sendOpponentAnalystReport(hub, engine, state, fixture) {
  if (!fixture || fixture.played || !validDate(fixture.date)) return false;
  const analyst = dataAnalystFor(state);
  if (!analyst || tierRank(analyst.member.tier) < 2) return false;
  const data = syncDataAnalystPreferences(hub, state);
  if (!data.analysisOpponentPreviewEnabled) return false;
  const teamId = state.userTeamId;
  if (String(fixture.homeId) !== String(teamId) && String(fixture.awayId) !== String(teamId)) return false;
  const fixtureKey = reportFixtureKey(fixture);
  if (data.analysisOpponentReportsSent.includes(fixtureKey)) return true;
  const payload = opponentAnalystReport(engine, state, fixture, teamId);
  const key = String(state.userTeamId) + ":" + fixtureKey;
  if (!sendDataAnalystReport(hub, engine, state, key,
    "Data Analyst - Opponent Match Preview",
    payload,
    "rlcDataAnalystOpponentReport")) return false;
  data.analysisOpponentReportsSent.push(fixtureKey);
  if (data.analysisOpponentReportsSent.length > 200) {
    data.analysisOpponentReportsSent.splice(0, data.analysisOpponentReportsSent.length - 200);
  }
  return true;
}

function processUpcomingOpponentAnalystReport(hub, engine, state) {
  const data = syncDataAnalystPreferences(hub, state);
  if (!data.analysisOpponentPreviewEnabled || !dataAnalystFor(state)) return;
  const today = validDate(state.currentDate) ? String(state.currentDate) : null;
  if (!today) return;
  const teamId = state.userTeamId;
  const upcoming = (Array.isArray(state.fixtures) ? state.fixtures : [])
    .filter((fixture) => fixture && !fixture.played && validDate(fixture.date) &&
      String(fixture.date) >= today && dateDistance(engine, today, fixture.date) <= 7 &&
      (String(fixture.homeId) === String(teamId) || String(fixture.awayId) === String(teamId)))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (upcoming.length) sendOpponentAnalystReport(hub, engine, state, upcoming[0]);
}

function disableFinancialPreferences(hub, state) {
  const data = addonData(hub, state);
  data.autoManageFinances = false;
  data.sendMonthlyExpenseReport = false;
  data.autoPayArrears = false;
  delete data.financialReport;
}

function syncFinancialPreferences(hub, engine, state) {
  const data = addonData(hub, state);
  if (!financialDirectorFor(state)) {
    if (data.autoManageFinances || data.sendMonthlyExpenseReport || data.autoPayArrears) {
      data.autoManageFinances = false;
      data.sendMonthlyExpenseReport = false;
      data.autoPayArrears = false;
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
  const weeks = Number(engine.BUDGET_WEEKS) || 52;
  let targetTransfer;
  if (policy === "wage-priority") {
    targetTransfer = minimumTransfer;
  } else {
    let targetWage = currentWage;
    if (policy === "transfer-surplus") {
      targetWage = minimumWage;
    } else if (currentWage < fullPayroll) {
      targetWage = minimumWage;
    } else {
      return { ok: true, unchanged: true };
    }
    targetTransfer = currentTransfer + (currentWage - targetWage) * weeks;
    if (currentTransfer <= 0 && targetTransfer < minimumTransfer) {
      targetTransfer = minimumTransfer;
    }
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
  const team = teamFor(engine, state);
  if (!team) return;
  if (data.autoManageFinances) {
    const signature = financeSignature(engine, state, team) + "|" + data.autoManagePolicy;
    if (force || signature !== data.lastFinancialAutoManageSignature) {
      const result = autoManageBudget(engine, state, data.autoManagePolicy);
      if (!result.ok && typeof hub.log === "function") {
        hub.log("Staff Rework Auto-manage Finances failed: " + result.error);
      }
    }
  }
  autoPayRentArrears(hub, engine, state);
  if (data.autoManageFinances) {
    data.lastFinancialAutoManageSignature = financeSignature(engine, state, team) +
      "|" + data.autoManagePolicy;
  }
}

function chooseName(state, role) {
  const pool = ROLES[role].names;
  const usedNames = new Set(staffFor(state).map((member) => String(member && member.name || "").toLowerCase()));
  const available = pool.filter((name) => !usedNames.has(name.toLowerCase()));
  const candidates = available.length ? available : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function cleanupDepartedMember(hub, engine, state, member) {
  if (!member || !hub) return;
  if (member.role === FINANCIAL_DIRECTOR_ROLE) {
    disableFinancialPreferences(hub, state);
  } else if (member.role === "media_trainer") {
    const data = addonData(hub, state);
    data.mediaRecommendedOfferIds = [];
    data.mediaRecommendationSignature = "";
  }
}

function scoutSearchContext(engine, state, member) {
  if (!member || member.role !== "scout") return { academy: false, player: false };
  const academy = typeof engine.isYouthAcademyScoutAssigned === "function" &&
    !!engine.isYouthAcademyScoutAssigned(state, member.id);
  const player = !!(state && state.scouts && Array.isArray(state.scouts.jobs) &&
    state.scouts.jobs.some((job) => job && Number(job.scoutId) === Number(member.id)));
  return { academy, player };
}

function appendContractMail(state, title, body, payload) {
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
    link: "inbox",
    title,
    body,
    data: { staffReworkContract: payload }
  });
}

function processStaffContracts(hub, engine, state) {
  if (!isManager(engine, state)) return;
  ensureMemberContracts(state);
  if (!validDate(state && state.currentDate)) return;
  const list = staffFor(state);
  const snapshot = list.slice();
  const data = addonData(hub, state);
  for (const member of snapshot) {
    if (!member || !ROLES[member.role]) continue;
    const daysLeft = contractDaysRemaining(engine, state, member);
    if (daysLeft == null) continue;
    if (!member.contractWarnings || typeof member.contractWarnings !== "object" ||
        member.contractWarnings.endDate !== member.contractEnd) {
      member.contractWarnings = { endDate: member.contractEnd, w11m: false, w1: false };
    }
    const def = ROLES[member.role];
    const tierLabel = TIER_LABELS[TIER_ORDER[tierRank(member.tier)]] || "Tier I";
    const search = scoutSearchContext(engine, state, member);
    const onSearch = search.academy || search.player;
    if (daysLeft <= 0) {
      let cancelledAcademy = false;
      let cancelledPlayer = false;
      if (search.academy && typeof engine.cancelYouthAcademyScoutSearch === "function") {
        const cancelResult = engine.cancelYouthAcademyScoutSearch(state, member.id);
        cancelledAcademy = !!(cancelResult && cancelResult.cancelled > 0);
      } else if (search.academy) {
        cancelledAcademy = true;
      }
      if (search.player && state.scouts && Array.isArray(state.scouts.jobs)) {
        const beforeCount = state.scouts.jobs.length;
        state.scouts.jobs = state.scouts.jobs.filter((job) => !job || Number(job.scoutId) !== Number(member.id));
        cancelledPlayer = state.scouts.jobs.length < beforeCount;
      }
      const idx = list.indexOf(member);
      if (idx >= 0) list.splice(idx, 1);
      cleanupDepartedMember(hub, engine, state, member);
      // Former staff (not fired staff) return to the market as a 30-day listing
      // with their current attributes and asking terms.
      const expiryMonth = monthOfDate(state.currentDate);
      if (expiryMonth) {
        staffMarket.addFormerStaffToMarket(hub, state, {
          role: member.role,
          tier: member.tier,
          name: member.name,
          attributes: member.attributes && typeof member.attributes === "object"
            ? member.attributes : {},
          personalFactor: member.personalFactor,
          specialism: member.specialism,
          hq: member.hq,
          bonus: member.bonus
        }, expiryMonth);
      }
      let body = member.name + " (" + def.name + " - " + tierLabel + ") has left the club as their contract ended on " +
        member.contractEnd + ".";
      if (cancelledAcademy || cancelledPlayer) {
        body += " Their active scouting search was cancelled; the search fee was not refunded and no report was produced.";
      }
      appendContractMail(state, "Staff contract expired: " + member.name, body, {
        kind: "expired",
        staffId: member.id,
        role: member.role,
        name: member.name,
        contractEnd: member.contractEnd,
        cancelledAcademySearch: cancelledAcademy,
        cancelledPlayerSearch: cancelledPlayer
      });
    } else if (daysLeft <= CONTRACT_WARN_1W_DAYS && !member.contractWarnings.w1) {
      member.contractWarnings.w11m = true;
      member.contractWarnings.w1 = true;
      let body = member.name + " (" + def.name + " - " + tierLabel + ") has " + daysLeft +
        (daysLeft === 1 ? " day" : " days") + " left on their contract (ends " + member.contractEnd +
        "). Renew their contract on the Staff tab if you want to keep them.";
      if (onSearch) {
        body += " Note: this Scout is currently on a scouting search; if the contract expires before completion, the search will be cancelled with no refund and no report.";
      }
      appendContractMail(state, "Staff contract expiring in 1 week: " + member.name, body, {
        kind: "1w",
        staffId: member.id,
        role: member.role,
        name: member.name,
        contractEnd: member.contractEnd,
        daysRemaining: daysLeft,
        onSearch
      });
    } else if (daysLeft <= CONTRACT_RENEWAL_WINDOW_DAYS && !member.contractWarnings.w11m) {
      member.contractWarnings.w11m = true;
      let body = member.name + " (" + def.name + " - " + tierLabel + ") has about 11 months left on " +
        "their contract (ends " + member.contractEnd +
        "). Renewal is now open in the Staff tab.";
      if (onSearch) {
        body += " Note: this Scout is currently on a scouting search; if the contract expires before completion, the search will be cancelled with no refund and no report.";
      }
      appendContractMail(state, "Staff contract renewal window open: " + member.name, body, {
        kind: "11m",
        staffId: member.id,
        role: member.role,
        name: member.name,
        contractEnd: member.contractEnd,
        daysRemaining: daysLeft,
        onSearch
      });
    }
  }
  if (!list.length && data) {
    // Keep data intact; individual cleanups already handled above.
  }
}

// Fallback attributes (all 10) for hires with no market candidate available.
function legacyAttributesFor(role, tier) {
  const attributes = {};
  const anchor = staffMarket.attributeAnchorFor(tier);
  for (const attribute of staffMarket.ROLE_ATTRIBUTES[role] || []) attributes[attribute] = anchor;
  return attributes;
}

// Clears a member's training-ready mail marker (used when XP resets).
function clearTrainingReadyMarker(hub, state, memberId) {
  const data = addonData(hub, state);
  if (!Array.isArray(data.trainingReadyMailed)) return;
  const index = data.trainingReadyMailed.indexOf(memberId);
  if (index >= 0) data.trainingReadyMailed.splice(index, 1);
}

function hire(hub, engine, state, command) {
  if (!isManager(engine, state)) return { ok: false, error: "Staff management is only available in Manager Career." };
  restoreOrglessStaff(hub, engine, state);
  ensureMemberContracts(state);
  financialDirectorFor(state);
  command = command || {};
  const role = String(command.role || "");
  const tier = String(command.tier || "");
  const def = ROLES[role];
  if (!def) return { ok: false, error: "Unknown staff role." };
  if (!def.tiers[tier]) return { ok: false, error: "Invalid staff tier." };
  const seasons = parseContractSeasons(command.seasons, DEFAULT_CONTRACT_SEASONS);
  if (seasons == null) {
    return { ok: false, error: "Contract length must be between 1 and 5 seasons." };
  }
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

  // Resolve the market candidate: an explicit listingId must still be available;
  // without one, the first active candidate for the role and tier is hired.
  // A training upgrade (an existing member being raised a tier, with no explicit
  // listing) does not pull a market candidate: the member keeps their own
  // profile and is simply trained to the higher tier.
  const trainingUpgrade = !!target && command.listingId == null;
  const marketMonth = monthOfDate(state.currentDate);
  const tierCandidates = staffMarket.activeListingsForRole(hub, state, role, marketMonth)
    .filter((listing) => listing && listing.tier === tier && !listing.expiresOn);
  let listing = null;
  if (command.listingId != null) {
    listing = tierCandidates.find((entry) => entry.id === Number(command.listingId)) || null;
    if (!listing) {
      return { ok: false, error: "That candidate is no longer available in the staff market." };
    }
  } else if (!trainingUpgrade) {
    listing = tierCandidates[0] || null;
  }

  const team = teamFor(engine, state);
  if (!team) return { ok: false, error: "No club found." };
  const real = isRealMoney(engine, state);
  const tierDef = def.tiers[tier];
  // An upgrade trains the current member: without a market listing, the
  // member keeps their personal factor, and their attributes are set to the
  // new tier's band floor (below).
  const attributes = listing && listing.attributes && typeof listing.attributes === "object"
    ? Object.assign({}, listing.attributes)
    : (target && target.attributes && typeof target.attributes === "object"
      ? Object.assign({}, target.attributes)
      : legacyAttributesFor(role, tier));
  if (trainingUpgrade) {
    // Training to a higher tier sets each role attribute to the bottom of
    // the new tier's band (Tier I 3-8, Tier II 9-14, Tier III 15-20): growth
    // within the tier then comes from training points. A member whose
    // attribute already sits above the new floor keeps it, so training never
    // makes anyone worse.
    const band = staffMarket.attributeBandFor(tier);
    for (const attr of staffMarket.ROLE_ATTRIBUTES[role] || []) {
      const current = Number(attributes[attr]);
      attributes[attr] = Number.isFinite(current) && current > band.min ? current : band.min;
    }
  }
  const personalFactor = listing && Number.isFinite(Number(listing.personalFactor))
    ? Number(listing.personalFactor)
    : (target && Number.isFinite(Number(target.personalFactor))
      ? Number(target.personalFactor) : 1);
  let wage = staffMarket.calculateAskingWage(real ? tierDef.realWage : tierDef.wage,
    attributes, personalFactor, real, tier);
  // A training upgrade has no signing fee; only fresh hires and candidate
  // replacements pay one.
  let fee = trainingUpgrade ? 0 : staffMarket.calculateSigningFee(real ? tierDef.realFee : tierDef.fee,
    attributes, personalFactor, real, tier);
  // The Financial Director's discount applies to staff demands at snapshot time;
  // it never applies to Financial Director listings themselves.
  const staffDemandDiscount = role === FINANCIAL_DIRECTOR_ROLE ? 0 : financialDirectorDiscount(state);
  if (staffDemandDiscount > 0) {
    wage = Math.max(0, Math.round(wage * (1 - staffDemandDiscount)));
    fee = Math.max(0, Math.round(fee * (1 - staffDemandDiscount)));
  }
  const replacedWage = target ? Number(target.wage) || 0 : 0;
  if (trainingUpgrade) {
    // A training upgrade keeps the member's current wage: the wage only
    // changes when the contract is renewed.
    wage = replacedWage;
  } else {
    const room = weeklyWageRoom(engine, state, team);
    if (room == null) {
      return { ok: false, error: "Unable to verify the club's weekly wage budget." };
    }
    if (room < 0 || wage - replacedWage > room) {
      return { ok: false, error: "Not enough weekly wage budget room for this staff change." };
    }
  }
  // Replacing a contracted member with a market candidate ends their contract
  // early: the outgoing member's severance is charged on top of the signing
  // fee, exactly as if they had been fired first. A training upgrade keeps
  // the same person, so no severance applies there.
  const replacementSeverance = !trainingUpgrade && target
    ? severanceFor(engine, state, target) : 0;
  if (fee + replacementSeverance > 0 &&
    (team.budget || 0) < fee + replacementSeverance) {
    return {
      ok: false,
      error: "Not enough club budget for the signing fee" +
        (replacementSeverance > 0 ? " and the outgoing member's severance." : ".")
    };
  }
  // Training a member up to a higher tier costs a flat training fee from the
  // club budget. It is not a signing fee and does not touch wages.
  const trainingCost = trainingUpgrade ? (UPGRADE_TRAINING_COSTS[tier] || 0) : 0;
  if (trainingCost > 0 && (team.budget || 0) < fee + trainingCost) {
    return {
      ok: false,
      error: "Not enough club budget for the $" + trainingCost.toLocaleString("en-US") +
        " training cost."
    };
  }

  const customName = String(command.name || "").trim();
  // A training upgrade keeps the member's own name unless a custom name is
  // typed; a fresh hire or candidate replacement takes the candidate's name.
  const name = customName.slice(0, 50) || (trainingUpgrade ? target.name :
    (listing && listing.name) || chooseName(state, role));
  if (fee > 0) {
    team.budget = Math.round((team.budget || 0) - fee);
    recordLedger(engine, state, "staff", -fee,
      "Staff Rework signing fee: " + def.name + " - " + TIER_LABELS[tier] + ": " + name);
  }
  if (replacementSeverance > 0) {
    team.budget = Math.round((team.budget || 0) - replacementSeverance);
    recordLedger(engine, state, "staff", -replacementSeverance,
      "Staff Rework severance (replacement): " + def.name + ": " + target.name);
  }
  if (trainingCost > 0) {
    team.budget = Math.round((team.budget || 0) - trainingCost);
    recordLedger(engine, state, "staff", -trainingCost,
      "Staff Rework training cost: " + def.name + " - " + TIER_LABELS[tier] + ": " + name);
  }

  const hiredOn = validDate(state.currentDate) ? state.currentDate : null;
  const contractEnd = hiredOn ? addYearsToDate(hiredOn, seasons) : null;
  const contractWarnings = { endDate: contractEnd, w11m: false, w1: false };
  if (target) {
    // A training upgrade only changes the tier and profile. The wage, hire
    // date and contract length/end date stay untouched until the next
    // renewal. Replacing the member with a market candidate instead applies
    // the candidate's full contract terms.
    target.name = name;
    target.tier = tier;
    target.attributes = attributes;
    target.personalFactor = personalFactor;
    target.specialism = listing ? (listing.specialism || null) : (target.specialism || null);
    if (!trainingUpgrade) {
      target.wage = wage;
      target.hiredOn = hiredOn;
      target.contractSeasons = seasons;
      target.contractEnd = contractEnd;
      target.contractWarnings = contractWarnings;
      // A replacement is a different person: XP starts over.
      target.xp = 0;
      target.xpPoints = 0;
      clearTrainingReadyMarker(hub, state, target.id);
    } else {
      // Training resets the XP bar for the new tier.
      target.xp = 0;
      target.xpPoints = 0;
      clearTrainingReadyMarker(hub, state, target.id);
    }
  } else {
    const listAll = staffFor(state);
    const id = listAll.reduce((max, member) => Math.max(max, Number(member.id) || 0), 0) + 1;
    listAll.push({
      id,
      role,
      tier,
      name,
      wage,
      hiredOn,
      contractSeasons: seasons,
      contractEnd,
      contractWarnings,
      attributes,
      personalFactor,
      specialism: listing ? (listing.specialism || null) : null,
      xp: 0,
      xpPoints: 0
    });
  }

  // A listing you hire leaves the market at once; its slot refills at the next refresh.
  if (listing) staffMarket.removeListing(hub, state, listing.id);

  const data = addonData(hub, state);
  if (role === "assistant_coach") data.autoTrainEnabled = true;
  if (role === "data_analyst") syncDataAnalystPreferences(hub, state);
  persistOrglessStaff(hub, engine, state);
  return {
    ok: true,
    fee,
    trainingCost,
    severance: replacementSeverance,
    wage,
    name,
    contractSeasons: trainingUpgrade
      ? (Number(target.contractSeasons) || DEFAULT_CONTRACT_SEASONS)
      : seasons,
    contractEnd: trainingUpgrade ? (target.contractEnd || null) : contractEnd,
    attributes
  };
}

function renew(hub, engine, state, command) {
  if (!isManager(engine, state)) return { ok: false, error: "Staff management is only available in Manager Career." };
  restoreOrglessStaff(hub, engine, state);
  ensureMemberContracts(state);
  financialDirectorFor(state);
  command = command || {};
  const list = staffFor(state);
  const member = list.find((item) => item && item.id === Number(command.id) && ROLES[item.role]);
  if (!member) return { ok: false, error: "Staff member not found." };
  const seasons = parseContractSeasons(command.seasons, null);
  if (seasons == null) {
    return { ok: false, error: "Renewal length must be between 1 and 5 seasons." };
  }
  const daysLeft = contractDaysRemaining(engine, state, member);
  if (daysLeft == null || !validDate(member.contractEnd)) {
    return { ok: false, error: "Contract end date is unavailable." };
  }
  if (daysLeft > CONTRACT_RENEWAL_WINDOW_DAYS) {
    return { ok: false, error: "Contracts can only be renewed in the final 11 months." };
  }
  const team = teamFor(engine, state);
  if (!team) return { ok: false, error: "No club found." };
  const tier = TIER_ORDER[tierRank(member.tier)];
  // Renewal asking wage is recalculated from the member's current attributes and
  // personal factor, then reduced by the Financial Director's discount (never for
  // Financial Director renewals themselves).
  const real = isRealMoney(engine, state);
  const tierDef = ROLES[member.role].tiers[tier];
  const attributes = member.attributes && typeof member.attributes === "object"
    ? member.attributes : legacyAttributesFor(member.role, member.tier);
  const personalFactor = Number.isFinite(Number(member.personalFactor))
    ? Number(member.personalFactor) : 1;
  let askingWage = staffMarket.calculateAskingWage(real ? tierDef.realWage : tierDef.wage,
    attributes, personalFactor, real, tier);
  if (member.role !== FINANCIAL_DIRECTOR_ROLE) {
    const staffDemandDiscount = financialDirectorDiscount(state);
    if (staffDemandDiscount > 0) {
      askingWage = Math.max(0, Math.round(askingWage * (1 - staffDemandDiscount)));
    }
  }
  const previousWage = Number(member.wage) || 0;
  const increase = Math.max(0, askingWage - previousWage);
  if (increase > 0) {
    const room = weeklyWageRoom(engine, state, team);
    if (room == null) {
      return { ok: false, error: "Unable to verify the club's weekly wage budget." };
    }
    if (room < 0 || increase > room) {
      return { ok: false, error: "Not enough weekly wage budget room for this renewal." };
    }
  }
  const nextEnd = addYearsToDate(member.contractEnd, seasons);
  if (!nextEnd) return { ok: false, error: "Could not extend contract date." };
  member.wage = askingWage;
  member.contractEnd = nextEnd;
  member.contractSeasons = (Number(member.contractSeasons) || DEFAULT_CONTRACT_SEASONS) + seasons;
  member.contractWarnings = { endDate: nextEnd, w11m: false, w1: false };
  persistOrglessStaff(hub, engine, state);
  return {
    ok: true,
    id: member.id,
    name: member.name,
    wage: member.wage,
    previousWage,
    contractEnd: member.contractEnd,
    addedSeasons: seasons
  };
}

// Spend a ready training point: +1 to one role attribute, capped at the
// member's current tier maximum. Free of wage and contract changes.
function train(hub, engine, state, command) {
  if (!isManager(engine, state)) return { ok: false, error: "Staff management is only available in Manager Career." };
  restoreOrglessStaff(hub, engine, state);
  ensureMemberXp(state);
  command = command || {};
  const member = staffFor(state).find((item) => item && item.id === Number(command.id));
  if (!member) return { ok: false, error: "Staff member not found." };
  if (XP_EXEMPT_ROLES.includes(member.role)) {
    return { ok: false, error: ROLES[member.role].name + " staff do not use the training point system." };
  }
  const points = Math.floor(Number(member.xpPoints) || 0);
  if (points < 1) return { ok: false, error: "This staff member's XP bar is not full yet." };
  const tierKey = staffXpTier(member);
  const cap = XP_TIER_CAPS[tierKey];
  const attrs = member.attributes && typeof member.attributes === "object"
    ? member.attributes : legacyAttributesFor(member.role, member.tier);
  const trainable = (staffMarket.ROLE_ATTRIBUTES[member.role] || [])
    .filter((key) => Number(attrs[key]) < cap);
  if (!trainable.length) {
    return {
      ok: false,
      error: "Every attribute is already at the " + TIER_LABELS[tierKey] +
        " maximum. Upgrade to keep developing."
    };
  }
  let target = null;
  if (command.attribute != null) {
    const chosen = String(command.attribute);
    if (!trainable.includes(chosen)) {
      return { ok: false, error: "That attribute cannot be trained further at this tier." };
    }
    target = chosen;
  } else {
    // Without a choice, train the weakest attribute (deterministic, no RNG).
    target = trainable.reduce((best, key) =>
      Number(attrs[key]) < Number(attrs[best]) ? key : best, trainable[0]);
  }
  attrs[target] = Number(attrs[target]) + 1;
  member.attributes = attrs;
  // Spending the point resets the XP bar to zero and clears the training-ready
  // mail marker so the next full bar mails again.
  member.xpPoints = 0;
  member.xp = 0;
  const trainData = addonData(hub, state);
  if (Array.isArray(trainData.trainingReadyMailed)) {
    const markerIndex = trainData.trainingReadyMailed.indexOf(member.id);
    if (markerIndex >= 0) trainData.trainingReadyMailed.splice(markerIndex, 1);
  }
  persistOrglessStaff(hub, engine, state);
  return {
    ok: true,
    id: member.id,
    attribute: target,
    value: attrs[target],
    pointsLeft: member.xpPoints
  };
}

function fire(engine, state, staffId, hub) {
  if (!isManager(engine, state)) return { ok: false, error: "Staff management is only available in Manager Career." };
  if (hub) restoreOrglessStaff(hub, engine, state);
  ensureMemberContracts(state);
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
  const severance = severanceFor(engine, state, member);
  if (severance > 0) {
    const team = teamFor(engine, state);
    if (!team || (Number(team.budget) || 0) < severance) {
      return {
        ok: false,
        error: "Not enough club budget for the severance payout (" + moneyText(severance) + ")."
      };
    }
    charge(engine, state, severance, "staff",
      "Staff Rework severance: " + ROLES[member.role].name + ": " + member.name);
  }
  list.splice(index, 1);
  cleanupDepartedMember(hub, engine, state, member);
  if (hub) persistOrglessStaff(hub, engine, state);
  return { ok: true, severance };
}

function effectiveCooldown(engine, state) {
  const coach = roleEffect(state, "assistant_coach");
  const base = Number(engine.TRAIN_COOLDOWN_DAYS) || 7;
  return Math.max(1, base - (coach ? coach.tier.cooldown || 0 : 0));
}

function kickoffTrainingBook(engine, state) {
  if (typeof engine.kickoffBookView !== "function" ||
      typeof engine.trainKickoffStrat !== "function") return null;
  const book = engine.kickoffBookView(state);
  return book && Array.isArray(book.strats) ? book : null;
}

function kickoffTrainingOptions(book) {
  if (!book) return [];
  return KICKOFF_TRAINING_STRATEGIES.filter((strategy) =>
    book.strats.some((entry) => entry && entry.id === strategy.id));
}

function reportFor(hub, state, engine) {
  restoreOrglessStaff(hub, engine, state);
  const financialPreferencesUnlocked = syncFinancialPreferences(hub, engine, state);
  const analystPreferences = syncDataAnalystPreferences(hub, state);
  const data = addonData(hub, state);
  const analyst = dataAnalystFor(state);
  const analystTier = analyst ? tierRank(analyst.member.tier) : -1;
  const real = isRealMoney(engine, state);
  const facility = state.facility || null;
  const currentFacilityTier = facilityTierFor(state);
  const assistantCoach = roleEffect(state, "assistant_coach");
  const assistantCoachTier = assistantCoach ? tierRank(assistantCoach.member.tier) : -1;
  const kickoffBook = kickoffTrainingBook(engine, state);
  const kickoffOptions = kickoffTrainingOptions(kickoffBook);
  const selectedKickoffStrategy = kickoffBook && kickoffBook.strats.find((entry) =>
    entry && entry.id === data.kickoffTrainingStrategy);
  const kickoffTrainingActive = assistantCoachTier >= 2 && !!data.kickoffTrainingEnabled &&
    !!selectedKickoffStrategy && !selectedKickoffStrategy.learned;
  ensureMemberContracts(state);
  ensureMemberXp(state);
  const members = staffFor(state).filter((member) => member && ROLES[member.role]).map((member) => {
    const def = ROLES[member.role];
    const tierKey = TIER_ORDER[tierRank(member.tier)];
    const tier = def.tiers[tierKey];
    const requiredTier = requiredFacilityTier(member.role, member.tier);
    const daysRemaining = contractDaysRemaining(engine, state, member);
    const currentWage = Number(member.wage) || (real ? tier.realWage : tier.wage);
    const renewalAskingWage = wageFor(engine, state, member.role, tierKey);
    return {
      id: member.id,
      role: member.role,
      roleName: def.name,
      name: member.name,
      tier: tierKey,
      tierLabel: TIER_LABELS[tierKey],
      requiredFacilityTier: requiredTier,
      requiredFacilityName: requiredFacilityName(requiredTier),
      grandfathered: requiredTier > currentFacilityTier,
      wage: currentWage,
      hiredOn: member.hiredOn || null,
      contractSeasons: Number(member.contractSeasons) || DEFAULT_CONTRACT_SEASONS,
      contractEnd: member.contractEnd || null,
      daysRemaining,
      renewalOpen: daysRemaining != null && daysRemaining <= CONTRACT_RENEWAL_WINDOW_DAYS,
      renewalAskingWage,
      attributes: member.attributes && typeof member.attributes === "object"
        ? Object.assign({}, member.attributes) : {},
      personalFactor: Number.isFinite(Number(member.personalFactor)) ? Number(member.personalFactor) : 1,
      specialism: member.specialism || null,
      severance: severanceFor(engine, state, member),
      xp: Math.min(Number(member.xp) || 0, XP_BAR_SIZES[tierKey] || 100),
      xpBar: XP_BAR_SIZES[tierKey] || 100,
      xpCap: XP_TIER_CAPS[tierKey],
      xpMaxed: staffAttributesMaxed(member, tierKey),
      xpExempt: XP_EXEMPT_ROLES.includes(member.role),
      trainable: !XP_EXEMPT_ROLES.includes(member.role) &&
        (Number(member.xp) || 0) >= (XP_BAR_SIZES[tierKey] || 100) && !staffAttributesMaxed(member, tierKey)
    };
  });
  const marketMonth = monthOfDate(state.currentDate);
  const staffDemandDiscount = financialDirectorDiscount(state);
  const roles = Object.keys(ROLES).map((key) => {
    const def = ROLES[key];
    const candidates = staffMarket.activeListingsForRole(hub, state, key, marketMonth)
      .map((listing) => {
        const listingAttributes = listing.attributes && typeof listing.attributes === "object"
          ? listing.attributes : {};
        const listingPersonalFactor = Number.isFinite(Number(listing.personalFactor))
          ? Number(listing.personalFactor) : 1;
        const listingTier = def.tiers[listing.tier];
        if (!listingTier) return null;
        let askWage = staffMarket.calculateAskingWage(real ? listingTier.realWage : listingTier.wage,
          listingAttributes, listingPersonalFactor, real, listing.tier);
        let askFee = staffMarket.calculateSigningFee(real ? listingTier.realFee : listingTier.fee,
          listingAttributes, listingPersonalFactor, real, listing.tier);
        if (key !== "financial_director" && staffDemandDiscount > 0) {
          askWage = Math.max(0, Math.round(askWage * (1 - staffDemandDiscount)));
          askFee = Math.max(0, Math.round(askFee * (1 - staffDemandDiscount)));
        }
        const requiredTier = requiredFacilityTier(key, listing.tier);
        return {
          id: listing.id,
          name: listing.name,
          tier: listing.tier,
          tierLabel: TIER_LABELS[listing.tier],
          attributes: Object.assign({}, listingAttributes),
          personalFactor: listingPersonalFactor,
          specialism: listing.specialism || null,
          wage: askWage,
          fee: askFee,
          listedOn: listing.listedOn || null,
          formerStaff: !!listing.expiresOn,
          requiredFacilityTier: requiredTier,
          requiredFacilityName: requiredFacilityName(requiredTier),
          unlocked: requiredTier <= currentFacilityTier
        };
      })
      .filter(Boolean);
    return {
      key,
      name: def.name,
      summary: def.summary,
      max: def.max,
      effectAttribute: EFFECT_ATTRIBUTE_KEYS[key] || null,
      hired: members.filter((member) => member.role === key),
      candidates,
      tiers: TIER_ORDER.map((tier) => ({
        key: tier,
        label: TIER_LABELS[tier],
        requiredFacilityTier: requiredFacilityTier(key, tier),
        requiredFacilityName: requiredFacilityName(requiredFacilityTier(key, tier)),
        unlocked: requiredFacilityTier(key, tier) <= currentFacilityTier,
        wage: real ? def.tiers[tier].realWage : def.tiers[tier].wage,
        fee: real ? def.tiers[tier].realFee : def.tiers[tier].fee,
        speed: def.tiers[tier].speed,
        winChance: def.tiers[tier].winChance,
        lossChance: def.tiers[tier].lossChance,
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
    upgradeCosts: UPGRADE_TRAINING_COSTS,
    budget: team ? Number(team.budget) || 0 : 0,
    totalWage: members.reduce((sum, member) => sum + member.wage, 0),
    weeklyWageRoom: room,
    realMoney: real,
    attributeEffectsEnabled: data.attributeEffectsEnabled !== false,
    trainingCooldown: effectiveCooldown(engine, state),
    autoTrainUnlocked: !!assistantCoach,
    autoFillUnlocked: assistantCoachTier >= 1,
    trainingStrategyUnlocked: assistantCoachTier >= 2,
    kickoffTrainingUnlocked: assistantCoachTier >= 2,
    kickoffTrainingAvailable: kickoffOptions.length > 0,
    kickoffTrainingActive,
    autoTrainEnabled: !!data.autoTrainEnabled,
    autoFill: assistantCoachTier >= 1 && !!data.autoFill,
    skipCapped: !!data.skipCapped,
    trainingStrategy: data.trainingStrategy,
    kickoffTrainingEnabled: !!data.kickoffTrainingEnabled,
    kickoffTrainingStrategy: data.kickoffTrainingStrategy,
    kickoffTrainingOptions: kickoffOptions,
    mediaAutoAcceptSafeOffers: !!data.mediaAutoAcceptSafeOffers && !data.mediaRecommendSafeOffers,
    mediaRecommendSafeOffers: !!data.mediaRecommendSafeOffers,
    mediaScheduleBlockedReports: !!data.mediaScheduleBlockedReports,
    mediaAutoAcceptReports: !!data.mediaAutoAcceptReports,
    mediaPreferencesUnlocked: !!roleEffect(state, "media_trainer"),
    mediaRecommendedOfferIds: data.mediaRecommendedOfferIds.slice(),
    financialPreferencesUnlocked,
    autoManageFinances: !!data.autoManageFinances,
    sendMonthlyExpenseReport: !!data.sendMonthlyExpenseReport,
    autoPayArrears: !!data.autoPayArrears,
    autoManagePolicy: data.autoManagePolicy,
    analysisPreferences: {
      monthlyAvailable: analystTier >= 1,
      monthlyEnabled: analystTier >= 1 && !!analystPreferences.analysisMonthlyReportEnabled,
      opponentAvailable: analystTier >= 2,
      opponentEnabled: analystTier >= 2 && !!analystPreferences.analysisOpponentPreviewEnabled
    },
    playstyleFocus: data.playstyleFocus,
    playstyleOptions: PLAYSTYLE_OPTIONS,
    monthlyRent: rent,
    rentArrears: (Number(data.rentArrears) || 0) + academyRentDue(engine, state),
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
  // Phase D: when the player's focus matches the coach's style specialism,
  // win chance gets +4 points and loss chance +2, capped at 50%. Rating gain
  // and the main/secondary/tertiary matching rule are unchanged.
  const specialismMatch = !!(coach.member && coach.member.specialism === focus);
  const chance = outcome === "win"
    ? Math.min(0.50, coach.tier.winChance + (specialismMatch ? 0.04 : 0))
    : outcome === "loss"
      ? Math.min(0.50, coach.tier.lossChance + (specialismMatch ? 0.02 : 0))
      : 0;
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

function academyRentDue(engine, state) {
  if (!engine || typeof engine.youthAcademyRentStatus !== "function") return 0;
  try {
    const status = engine.youthAcademyRentStatus(state);
    return Math.max(0, Math.round(Number(status && status.arrears) || 0));
  } catch (error) {
    return 0;
  }
}

function payAcademyRent(engine, state) {
  if (typeof engine.payYouthAcademyRentArrears !== "function") return { ok: true, paid: 0 };
  return engine.payYouthAcademyRentArrears(state);
}

function autoPayRentArrears(hub, engine, state) {
  const data = addonData(hub, state);
  if (!data.autoPayArrears || !financialDirectorFor(state)) return false;
  const facilityDue = Math.round(Number(data.rentArrears) || 0);
  const academyDue = academyRentDue(engine, state);
  const due = facilityDue + academyDue;
  if (due <= 0) return false;
  const team = teamFor(engine, state);
  if (!team || (Number(team.budget) || 0) < due) return false;
  if (facilityDue > 0) {
    charge(engine, state, facilityDue, "facility", "Outstanding facility rent");
    data.rentArrears = 0;
    data.rentMissedMonths = 0;
  }
  if (academyDue > 0) payAcademyRent(engine, state);
  return true;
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

function runPrioritizedKickoffTraining(hub, engine, state, data) {
  const book = kickoffTrainingBook(engine, state);
  if (!book) {
    if (typeof hub.log === "function") {
      hub.log("Staff Rework cannot prioritize kickoff training: kickoff-training APIs are unavailable.");
    }
    return true;
  }
  const strategy = book.strats.find((entry) =>
    entry && entry.id === data.kickoffTrainingStrategy);
  if (!strategy) {
    if (typeof hub.log === "function") {
      hub.log("Staff Rework cannot prioritize kickoff training: selected strategy is unavailable.");
    }
    return true;
  }
  if (strategy.learned) return false;
  const result = engine.trainKickoffStrat(state, data.kickoffTrainingStrategy);
  if (!result || result.ok !== true) {
    if (typeof hub.log === "function") {
      hub.log("Staff Rework could not train kickoff strategy " + data.kickoffTrainingStrategy +
        (result && result.error ? ": " + result.error : "."));
    }
  }
  return true;
}

function runAutoTraining(hub, engine, state, rand) {
  restoreOrglessStaff(hub, engine, state);
  const coach = roleEffect(state, "assistant_coach");
  const data = addonData(hub, state);
  if (!coach || !coach.tier.auto || !data.autoTrainEnabled ||
      typeof engine.trainingReady !== "function" || !engine.trainingReady(state)) return;
  if (tierRank(coach.member.tier) >= 2 && data.kickoffTrainingEnabled &&
      runPrioritizedKickoffTraining(hub, engine, state, data)) return;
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

// Snapshot the scout reports before an advance so delivered reports can be
// told apart from older ones for the same player.
function captureScoutReports(state) {
  const map = new Map();
  const reports = state && state.scouts && state.scouts.reports;
  if (reports && typeof reports === "object") {
    for (const key of Object.keys(reports)) map.set(String(key), reports[key]);
  }
  return map;
}

// Every newly played fixture of the user's own club grants XP to all club
// operations staff. AI-vs-AI fixtures resolved in the same round do not
// count: simulating a match day pays +5 XP, not +5 per league fixture.
function processStaffFixtureXp(state, previouslyPlayed) {
  const userTeamKey = state && state.userTeamId != null ? String(state.userTeamId) : null;
  if (!userTeamKey) return;
  const fixtures = (state && Array.isArray(state.fixtures) ? state.fixtures : []).slice();
  const seen = new Set();
  let count = 0;
  for (const fixture of fixtures) {
    if (!fixture || !fixture.played) continue;
    if (String(fixture.homeId) !== userTeamKey &&
      String(fixture.awayId) !== userTeamKey) continue;
    const identity = fixtureIdentity(fixture);
    if (seen.has(identity)) continue;
    seen.add(identity);
    if (!previouslyPlayed.has(identity)) count += 1;
  }
  if (!count) return;
  for (const member of staffFor(state)) {
    if (member && ROLES[member.role]) grantStaffXp(state, member, XP_FIXTURE * count);
  }
}

// A completed scouting job with a fresh report grants the scout XP.
function processScoutReportXp(state, jobsBefore, reportsBefore) {
  if (!state || !state.scouts || !Array.isArray(state.scouts.jobs) || !state.scouts.reports) return;
  const active = new Set(state.scouts.jobs.map((job) => job && job.playerId));
  for (const job of jobsBefore) {
    if (!job || active.has(job.playerId)) continue;
    const report = state.scouts.reports[job.playerId];
    if (!report || reportsBefore.get(String(job.playerId)) === report) continue;
    const member = staffFor(state).find((staff) => staff && staff.id === Number(job.scoutId));
    if (member && member.role === "scout") grantStaffXp(state, member, XP_SCOUT_REPORT);
  }
}

// Staff XP for a single match-resolution path. The game resolves fixtures in
// several places (the user's own match via applyUserResult / simulateNextGame,
// AI fixtures inside advance, and the series/progress drivers), so every path
// must run this. Each caller snapshots the pre-state (played fixtures, scout
// jobs and reports, loan-development counter) before the original hook runs,
// so diffing here can neither miss nor double-count an event.
function processStaffMatchXp(state, hub, snapshot) {
  processStaffFixtureXp(state, snapshot.previouslyPlayed);
  processScoutReportXp(state, snapshot.jobsBefore, snapshot.reportsBefore);
  const loanGained = (Number(addonData(hub, state).loanDevelopmentSuccesses) || 0) - snapshot.loanXpBefore;
  if (loanGained > 0) grantStaffXpForRole(state, "loan_manager", loanGained * XP_LOAN_DEVELOPMENT);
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

function analystPlayerAttributes(engine, state, report) {
  const result = { marketValues: {}, ratings: {} };
  const analystRole = report.roles.find((role) => role.key === "data_analyst");
  const analyst = analystRole && analystRole.hired[0];
  if (!analyst) return result;

  const teams = Array.isArray(state.teams) ? state.teams : [];
  const careerTeamIds = new Set(teams.filter((team) =>
    team && team.id != null).map((team) => String(team.id)));
  (Array.isArray(state.players) ? state.players : []).forEach((player) => {
    if (!player || player.id == null || player.retired ||
        !careerTeamIds.has(String(player.teamId))) return;
    const view = engine.playerView(state, player);
    // Only expose what the game itself shows: ratings and values of players whose rating is known.
    if (!view || view.ratingKnown !== true) return;
    const rating = ratingOf(player);
    if (rating != null) result.ratings[String(player.id)] = Math.floor(rating + 1e-9);
    if (view.value == null) return;
    const value = Number(view.value);
    if (Number.isFinite(value)) result.marketValues[String(player.id)] = value;
  });
  return result;
}

function install(hub) {
  const engine = hub.engine;
  const required = ["generateLeague", "advance", "startScouting", "trainingReady", "trainingDaysLeft",
    "trainingGain", "runTraining", "trainingPlan", "trainableIds", "setTrainingSlot",
    "teamById", "playerById", "playerView", "facilityUpgradeCost", "facilityBoard", "buyFacility"];
  const missing = required.filter((name) => typeof engine[name] !== "function");
  if (missing.length) throw new Error("Staff Rework requires beta.35 engine hooks: " + missing.join(", "));
  const loanController = loanSystem.install(hub, engine);

  // Youth Academy pushes staff XP events (academy growth weeks, delivered
  // scout reports, successful loan development rolls) through this hook after
  // its own advance processing. Guarded: Staff Rework works without it.
  engine.staffReworkGrantAcademyXp = function (state, payload) {
    if (!isManager(engine, state) || !payload) return;
    const weeks = Math.max(0, Math.floor(Number(payload.growthWeeks) || 0));
    if (weeks > 0) grantStaffXpForRole(state, "youth_coach", weeks * XP_ACADEMY_GROWTH_WEEK);
    const reports = Array.isArray(payload.scoutReports) ? payload.scoutReports : [];
    for (const scoutId of reports) {
      const member = staffFor(state).find((item) =>
        item && item.id === Number(scoutId) && item.role === "scout");
      if (member) grantStaffXp(state, member, XP_SCOUT_REPORT);
    }
    const loanDevelopments = Math.max(0, Math.floor(Number(payload.loanDevelopments) || 0));
    if (loanDevelopments > 0) {
      grantStaffXpForRole(state, "loan_manager", loanDevelopments * XP_LOAN_DEVELOPMENT);
    }
    processTrainingReadyMails(hub, engine, state);
  };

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
      autoPayRentArrears(hub, engine, state);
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
    // Efficiency scales the job speed of this scout's own tier, floored at 1.0x.
    const speed = tier ? Math.max(1, tier.speed * staffMarket.memberAttributeMultiplier(scout, "efficiency")) : 1;
    if (speed > 1) {
      const duration = Math.max(1, dateDistance(engine, job.startDate, job.endDate));
      const days = Math.max(2, Math.ceil(duration / speed));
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

  wrap("kickoffBookView", function (original, args) {
    const result = original.apply(this, args);
    const state = args[0];
    if (!result || !isManager(engine, state) || !roleEffect(state, "assistant_coach")) return result;
    const lastDate = state.training && state.training.lastDate;
    const daysLeft = lastDate
      ? Math.max(0, effectiveCooldown(engine, state) - dateDistance(engine, lastDate, state.currentDate))
      : 0;
    return Object.assign({}, result, {
      ready: daysLeft === 0,
      daysLeft
    });
  }, false);

  wrap("trainKickoffStrat", function (original, args) {
    const state = args[0];
    const training = state && state.training;
    const coach = isManager(engine, state) ? roleEffect(state, "assistant_coach") : null;
    if (!coach || !training || !training.lastDate) return original.apply(this, args);

    const elapsed = dateDistance(engine, training.lastDate, state.currentDate);
    const assistantCooldown = effectiveCooldown(engine, state);
    const baseCooldown = Number(engine.TRAIN_COOLDOWN_DAYS) || 7;
    if (elapsed < assistantCooldown || elapsed >= baseCooldown) {
      return original.apply(this, args);
    }

    const lastDate = training.lastDate;
    training.lastDate = dateAdd(engine, state.currentDate, -baseCooldown);
    let result;
    try {
      result = original.apply(this, args);
    } catch (error) {
      training.lastDate = lastDate;
      throw error;
    }
    if (!result || result.ok !== true) training.lastDate = lastDate;
    return result;
  }, false);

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
      if (isManager(engine, state) && args[1]) {
        sendOpponentAnalystReport(hub, engine, state, args[1]);
      }
      const before = state ? beforeAbsences(engine, state) : new Map();
      const moraleBefore = state ? captureMorale(engine, state) : new Map();
      const fixture = args[1];
      const previouslyPlayed = snapshotPlayedFixtures(state, fixture);
      const jobsBefore = state ? (state.scouts && state.scouts.jobs || []).map((job) => ({
        id: job && job.id, playerId: job && job.playerId, scoutId: job && job.scoutId
      })) : [];
      const reportsBefore = state ? captureScoutReports(state) : new Map();
      const loanXpBefore = state ? Number(addonData(hub, state).loanDevelopmentSuccesses) || 0 : 0;
      const randomIndex = name === "applyUserResult" ? 3 : 2;
      const random = typeof args[randomIndex] === "function" ? args[randomIndex] : Math.random;
      const result = original.apply(this, args);
      if (isManager(engine, state)) {
        restoreOrglessStaff(hub, engine, state);
        processNewPlaystyleFixtures(hub, engine, state, previouslyPlayed, random, fixture);
        processStaffMatchXp(state, hub, {
          previouslyPlayed, jobsBefore, reportsBefore, loanXpBefore
        });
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
        if (isManager(engine, state) && fixture) {
          sendOpponentAnalystReport(hub, engine, state, fixture);
        }
        const previouslyPlayed = snapshotPlayedFixtures(state, fixture);
        const jobsBefore = (state.scouts && state.scouts.jobs || []).map((job) => ({
          id: job && job.id, playerId: job && job.playerId, scoutId: job && job.scoutId
        }));
        const reportsBefore = captureScoutReports(state);
        const loanXpBefore = Number(addonData(hub, state).loanDevelopmentSuccesses) || 0;
        const randomIndex = name === "applyUserResult" ? 3 : 2;
        const random = typeof args[randomIndex] === "function" ? args[randomIndex] : Math.random;
        const result = original.apply(this, args);
        if (isManager(engine, state)) {
          restoreOrglessStaff(hub, engine, state);
          processNewPlaystyleFixtures(hub, engine, state, previouslyPlayed, random, fixture);
          processStaffMatchXp(state, hub, {
            previouslyPlayed, jobsBefore, reportsBefore, loanXpBefore
          });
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
      if (name === "nextUserSeries" && fixtureBefore && !fixtureBefore.played) {
        sendOpponentAnalystReport(hub, engine, state, fixtureBefore);
      }
      const jobsBefore = (state.scouts && state.scouts.jobs || []).map((job) => ({
        id: job && job.id, playerId: job && job.playerId, scoutId: job && job.scoutId
      }));
      const reportsBefore = captureScoutReports(state);
      const loanXpBefore = Number(addonData(hub, state).loanDevelopmentSuccesses) || 0;
      const result = original.apply(this, args);
      restoreOrglessStaff(hub, engine, state);
      processNewPlaystyleFixtures(hub, engine, state, previouslyPlayed, random);
      processStaffMatchXp(state, hub, {
        previouslyPlayed, jobsBefore, reportsBefore, loanXpBefore
      });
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
    const reportsBefore = captureScoutReports(state);
    const loanXpBefore = Number(addonData(hub, state).loanDevelopmentSuccesses) || 0;
    processUpcomingOpponentAnalystReport(hub, engine, state);
    runAutoTraining(hub, engine, state, random);
    const result = original.apply(this, args);
    restoreOrglessStaff(hub, engine, state);
    processNewPlaystyleFixtures(hub, engine, state, previouslyPlayed, random);
    applyMoraleCoach(engine, state, moraleBefore);
    processMediaOfferPreferences(hub, engine, state);
    mitigateAbsence(engine, state, absencesBefore);
    adjustReportAccuracy(engine, state, jobsBefore);
    processStaffMatchXp(state, hub, {
      previouslyPlayed, jobsBefore, reportsBefore, loanXpBefore
    });
    processTrainingReadyMails(hub, engine, state);
    processStaffContracts(hub, engine, state);
    staffMarket.processMonthlyTurnover(hub, engine, state);
    processRent(hub, engine, state);
    processWages(hub, engine, state);
    runAutoTraining(hub, engine, state, random);
    persistOrglessStaff(hub, engine, state);
    syncFinancialPreferences(hub, engine, state);
    processFinancialReportMonth(hub, engine, state);
    processDataAnalystMonthlyReport(hub, engine, state);
    processUpcomingOpponentAnalystReport(hub, engine, state);
    recalculateFinances(hub, engine, state, false);
    return result;
  }, true);

  hub.onSnapshot((snapshot, state) => {
    if (state && isManager(engine, state)) {
      if (snapshot && snapshot.playstyles && typeof snapshot.playstyles === "object") {
        PLAYSTYLE_CACHE.set(state, snapshot.playstyles);
      }
      patchFinanceStaffRows(snapshot, state);
      const report = reportFor(hub, state, engine);
      const attributes = analystPlayerAttributes(engine, state, report);
      report.marketValues = attributes.marketValues;
      report.playerRatings = attributes.ratings;
      snapshot.staffRework = report;
    }
  });

  hub.action("staff", (command, state) => {
    restoreOrglessStaff(hub, engine, state);
    command = command || {};
    let result;
    result = loanController.handle(state, command);
    if (result === null && command.op === "hire") result = hire(hub, engine, state, command);
    else if (result === null && command.op === "renew") result = renew(hub, engine, state, command);
    else if (result === null && command.op === "fire") result = fire(engine, state, command.id, hub);
    else if (result === null && command.op === "train") result = train(hub, engine, state, command);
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
      const invalidKickoffTrainingSetting =
        (Object.prototype.hasOwnProperty.call(command, "kickoffTrainingEnabled") &&
          typeof command.kickoffTrainingEnabled !== "boolean") ||
        (Object.prototype.hasOwnProperty.call(command, "kickoffTrainingStrategy") &&
          !KICKOFF_TRAINING_STRATEGIES.some((strategy) =>
            strategy.id === command.kickoffTrainingStrategy));
      const invalidMediaSetting = MEDIA_OFFER_SETTING_KEYS.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key) && typeof command[key] !== "boolean");
      const financialSettingKeys = ["autoManageFinances", "sendMonthlyExpenseReport", "autoPayArrears"];
      const invalidFinancialSetting = financialSettingKeys.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key) && typeof command[key] !== "boolean") ||
        (Object.prototype.hasOwnProperty.call(command, "autoManagePolicy") &&
          !FINANCIAL_POLICY_KEYS.includes(command.autoManagePolicy));
      const analystSettingKeys = ["analysisMonthlyReportEnabled", "analysisOpponentPreviewEnabled"];
      const invalidAnalystSetting = analystSettingKeys.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key) && typeof command[key] !== "boolean");
      const editsFinancialSettings = financialSettingKeys.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key)) ||
        Object.prototype.hasOwnProperty.call(command, "autoManagePolicy");
      const editsAnalystSettings = analystSettingKeys.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key));
      const editsMediaSettings = MEDIA_OFFER_SETTING_KEYS.some((key) =>
        Object.prototype.hasOwnProperty.call(command, key));
      const editsKickoffTrainingSettings =
        Object.prototype.hasOwnProperty.call(command, "kickoffTrainingEnabled") ||
        Object.prototype.hasOwnProperty.call(command, "kickoffTrainingStrategy");
      const disablesKickoffTrainingOnly = command.kickoffTrainingEnabled === false &&
        !Object.prototype.hasOwnProperty.call(command, "kickoffTrainingStrategy");
      const enablesKickoffTraining = command.kickoffTrainingEnabled === true ||
        Object.prototype.hasOwnProperty.call(command, "kickoffTrainingStrategy");
      const requestsFinancialFeature = command.autoManageFinances === true ||
        command.sendMonthlyExpenseReport === true ||
        command.autoPayArrears === true ||
        Object.prototype.hasOwnProperty.call(command, "autoManagePolicy");
      const coach = roleEffect(state, "assistant_coach");
      const coachTier = coach ? tierRank(coach.member.tier) : -1;
      const analyst = dataAnalystFor(state);
      const analystTier = analyst ? tierRank(analyst.member.tier) : -1;
      if (invalidStrategy) {
        result = { ok: false, error: "Invalid training slot strategy." };
      } else if (invalidKickoffTrainingSetting) {
        result = { ok: false, error: "Kickoff training preferences contain an invalid value." };
      } else if (invalidMediaSetting) {
        result = { ok: false, error: "Media offer preferences must be enabled or disabled." };
      } else if (invalidFinancialSetting) {
        result = { ok: false, error: "Financial preferences contain an invalid value." };
      } else if (invalidAnalystSetting) {
        result = { ok: false, error: "Analysis report preferences must be enabled or disabled." };
      } else if (editsMediaSettings && !roleEffect(state, "media_trainer")) {
        result = { ok: false, error: "Hire a Media Trainer to edit media offer preferences." };
      } else if (editsFinancialSettings && requestsFinancialFeature &&
          !financialDirectorFor(state)) {
        result = { ok: false, error: "Hire a Financial Director to edit financial preferences." };
      } else if (editsAnalystSettings &&
          ((Object.prototype.hasOwnProperty.call(command, "analysisMonthlyReportEnabled") && analystTier < 1) ||
           (Object.prototype.hasOwnProperty.call(command, "analysisOpponentPreviewEnabled") && analystTier < 2))) {
        result = { ok: false, error: "The hired Data Analyst tier does not include that report preference." };
      } else if (typeof command.autoTrainEnabled === "boolean" && coachTier < 0) {
        result = { ok: false, error: "Hire an Assistant Coach to unlock Auto-Train." };
      } else if ((typeof command.autoFill === "boolean" || typeof command.skipCapped === "boolean") &&
          coachTier < 1) {
        result = { ok: false, error: "A Tier II Assistant Coach is required to edit Auto-Fill and skip-ceiling preferences." };
      } else if (Object.prototype.hasOwnProperty.call(command, "trainingStrategy") && coachTier < 2) {
        result = { ok: false, error: "A Tier III Assistant Coach is required to edit the training slot strategy." };
      } else if (editsKickoffTrainingSettings && coachTier < 2 && !disablesKickoffTrainingOnly) {
        result = { ok: false, error: "A Tier III Assistant Coach is required to edit kickoff training preferences." };
      } else if (enablesKickoffTraining &&
          kickoffTrainingOptions(kickoffTrainingBook(engine, state)).length === 0) {
        result = { ok: false, error: "Kickoff training is unavailable in this game version." };
      } else {
        const data = addonData(hub, state);
        if (typeof command.autoTrainEnabled === "boolean") data.autoTrainEnabled = command.autoTrainEnabled;
        if (typeof command.autoFill === "boolean") data.autoFill = command.autoFill;
        if (typeof command.skipCapped === "boolean") data.skipCapped = command.skipCapped;
        if (typeof command.trainingStrategy === "string") data.trainingStrategy = command.trainingStrategy;
        if (typeof command.kickoffTrainingEnabled === "boolean") {
          data.kickoffTrainingEnabled = command.kickoffTrainingEnabled;
        }
        if (typeof command.kickoffTrainingStrategy === "string") {
          data.kickoffTrainingStrategy = command.kickoffTrainingStrategy;
        }
        if (typeof command.analysisMonthlyReportEnabled === "boolean") {
          data.analysisMonthlyReportEnabled = command.analysisMonthlyReportEnabled;
          data.analysisMonthlyReportAnchor = monthOfDate(state.currentDate);
        }
        if (typeof command.analysisOpponentPreviewEnabled === "boolean") {
          data.analysisOpponentPreviewEnabled = command.analysisOpponentPreviewEnabled;
        }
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
        if (typeof command.autoPayArrears === "boolean") {
          data.autoPayArrears = command.autoPayArrears;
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
      const facilityDue = Number(data.rentArrears) || 0;
      const academyDue = academyRentDue(engine, state);
      const due = facilityDue + academyDue;
      if (!team || !due || (team.budget || 0) < due) result = { ok: false, error: "The club cannot cover the outstanding rent." };
      else {
        if (facilityDue > 0) {
          charge(engine, state, facilityDue, "facility", "Outstanding facility rent");
          data.rentArrears = 0;
          data.rentMissedMonths = 0;
        }
        result = academyDue > 0 ? payAcademyRent(engine, state) : { ok: true };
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
  renew,
  fire,
  severanceFor,
  processStaffContracts,
  roleEffect,
  train,
  ensureMemberContracts,
  ensureMemberXp,
  effectiveCooldown,
  reportFor,
  install
};