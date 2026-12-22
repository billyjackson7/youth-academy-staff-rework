"use strict";

const crypto = require("node:crypto");

const TIER_ORDER = ["bad", "mid", "best"];
const TIER_LABELS = { bad: "Tier I", mid: "Tier II", best: "Tier III" };

const ROLE_ATTRIBUTES = {
  scout: ["efficiency", "eye_for_talent"],
  mental_coach: ["composure"],
  media_trainer: ["marketing"],
  assistant_coach: ["training"],
  physio: ["treatment"],
  youth_coach: ["teaching"],
  playstyle_coach: ["tactics"],
  loan_manager: ["mentoring"],
  financial_director: ["negotiation"],
  engineer: ["cost_control"],
  data_analyst: []
};

// Attribute bands are strictly ordered by tier (no overlap) so a higher tier
// always rolls a higher attribute range. The HQ unlocks higher tiers but does
// not shift the rolled bands.
const ATTRIBUTE_BANDS = {
  bad: { min: 3, max: 8 },
  mid: { min: 9, max: 14 },
  best: { min: 15, max: 20 }
};

const LISTINGS_PER_ROLE_TIER = 3;
const SCOUT_LISTINGS_PER_TIER = 4;

// Roles gated behind HQ requirements (all except engineer, financial_director, data_analyst)
const GATED_ROLES = [
  "scout",
  "mental_coach",
  "media_trainer",
  "assistant_coach",
  "physio",
  "youth_coach",
  "playstyle_coach",
  "loan_manager"
];

// Roles available at all HQ tiers with all tiers unlocked
const UNGATED_ROLES = ["engineer", "financial_director", "data_analyst"];

const FIRST_NAMES = [
  "Ava", "Liam", "Noah", "Olivia", "Emma", "Lucas", "Mia", "Ethan", "Sophia", "Alexander",
  "Isabella", "William", "Charlotte", "James", "Amelia", "Benjamin", "Harper", "Henry", "Evelyn", "Daniel",
  "Sofia", "Jack", "Ella", "Owen", "Avery", "Leo", "Lily", "Sebastian", "Zoe", "Julian",
  "Grace", "Luke", "Stella", "Caleb", "Ruby", "Gabriel", "Hannah", "Isaac", "Nora", "Jonathan",
  "Victoria", "Ryan", "Claire", "Dylan", "Luna", "Aaron", "Scarlett", "Nathan", "Alice", "Christian",
  "Piper", "Eli", "Violet", "Colin", "Ivy", "Isaiah", "Aurora", "Ezekiel", "Elena", "Micah",
  "Jade", "Xavier", "Willow", "Josiah", "Serena", "Asher", "Freya", "Ezra", "Cora", "Ezra",
  "Juniper", "Felix", "Ophelia", "Silas", "Maya", "August", "Naomi", "Theo", "Poppy", "Silas",
  "Aurora", "Cyrus", "Iris", "Jonah", "Vera", "Felix", "Clementine", "Emmett", "Fern", "Gideon",
  "Hazel", "Jude", "Lila", "Milo", "Opal", "Quinn", "Rosalie", "Silas", "Tess", "Uriah",
  "Violet", "Wren", "Xenia", "Yara", "Zara", "Arlo", "Beatrix", "Cassian", "Delilah", "Elian",
  "Faye", "Gideon", "Hattie", "Idris", "Juniper", "Keegan", "Liora", "Maren", "Niamh", "Orion",
  "Persephone", "Quill", "Rowan", "Saffron", "Thorne", "Uma", "Vesper", "Wilder", "Xanthe", "Yarrow",
  "Zane"
];

const LAST_NAMES = [
  "Cross", "Vale", "Laurent", "Mercer", "Wells", "Park", "Bennett", "Quinn", "Reed", "Chen",
  "Sato", "Vega", "Mwangi", "Petrov", "Haddad", "Kim", "Mensah", "Costa", "Bose", "Novak",
  "Tan", "Ward", "Nasser", "Voss", "Monroe", "Miles", "Bennett", "Cruz", "Rivera",
  "Salem", "Santos", "Morgan", "Stone", "Patel", "Kim", "Brooks", "Chen", "Vale",
  "Reed", "Quinn", "Hale", "Blake", "Lane", "Stone", "Morgan", "Vale", "Mwangi", "Petrov",
  "Haddad", "Kim", "Mensah", "Costa", "Bose", "Novak", "Tan", "Ward", "Nasser", "Voss",
  "Park", "Quinn", "Cole", "Solis", "Mori", "Fox", "Reed", "Monroe", "Miles", "Bennett",
  "Cruz", "Rivera", "Salem", "Santos", "Morgan", "Chen", "Stone", "Patel", "Kim", "Brooks",
  "Chen", "Vale", "Morgan", "Reed", "Quinn", "Rios", "Stone", "Hale", "Blake", "Lane",
  "Patel", "Quinn", "Tan", "Mercer", "Park", "Laurent", "Vale", "Mwangi", "Petrov", "Haddad",
  "Kim", "Mensah", "Costa", "Bose", "Novak", "Tan", "Ward", "Nasser", "Voss", "Park",
  "Quinn", "Cole", "Solis", "Mori", "Fox", "Reed", "Monroe", "Miles", "Bennett", "Cruz",
  "Rivera", "Salem", "Santos", "Morgan", "Chen", "Stone", "Patel", "Kim", "Brooks", "Chen",
  "Vale", "Morgan", "Reed", "Quinn", "Rios", "Stone", "Hale", "Blake", "Lane", "Patel",
  "Quinn", "Tan", "Mercer", "Park", "Laurent", "Vale"
];

const SCOUT_REGIONS = ["eu", "na", "sam", "oce", "mena", "apac", "ssa"];
const PLAYSTYLE_STYLES = ["bruiser", "relentless", "tiki_taka", "anticipate", "technical", "trickster"];

// Tier base wages and signing fees per role (standard + real-money)
// Tier base wages and signing fees per role (standard + real-money)
const TIER_WAGE_TABLE = {
  scout: { bad: { wage: 4500, realWage: 150, fee: 0, realFee: 0 }, mid: { wage: 9500, realWage: 300, fee: 0, realFee: 0 }, best: { wage: 16500, realWage: 550, fee: 3200000, realFee: 144000 } },
  mental_coach: { bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0 }, mid: { wage: 11500, realWage: 360, fee: 0, realFee: 0 }, best: { wage: 20000, realWage: 650, fee: 3680000, realFee: 168000 } },
  media_trainer: { bad: { wage: 5000, realWage: 175, fee: 0, realFee: 0 }, mid: { wage: 11000, realWage: 350, fee: 0, realFee: 0 }, best: { wage: 21000, realWage: 680, fee: 4000000, realFee: 184000 } },
  assistant_coach: { bad: { wage: 6000, realWage: 200, fee: 0, realFee: 0 }, mid: { wage: 12500, realWage: 400, fee: 0, realFee: 0 }, best: { wage: 24000, realWage: 750, fee: 4800000, realFee: 224000 } },
  engineer: { bad: { wage: 4500, realWage: 160, fee: 0, realFee: 0 }, mid: { wage: 10000, realWage: 320, fee: 0, realFee: 0 }, best: { wage: 18500, realWage: 600, fee: 0, realFee: 0 } },
  physio: { bad: { wage: 5000, realWage: 165, fee: 0, realFee: 0 }, mid: { wage: 10500, realWage: 340, fee: 0, realFee: 0 }, best: { wage: 19000, realWage: 620, fee: 3520000, realFee: 160000 } },
  youth_coach: { bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0 }, mid: { wage: 11500, realWage: 370, fee: 0, realFee: 0 }, best: { wage: 21500, realWage: 700, fee: 4400000, realFee: 200000 } },
  playstyle_coach: { bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0 }, mid: { wage: 11500, realWage: 370, fee: 0, realFee: 0 }, best: { wage: 21500, realWage: 700, fee: 4400000, realFee: 200000 } },
  loan_manager: { bad: { wage: 5500, realWage: 180, fee: 0, realFee: 0 }, mid: { wage: 11500, realWage: 370, fee: 0, realFee: 0 }, best: { wage: 21500, realWage: 700, fee: 4400000, realFee: 200000 } },
  financial_director: { bad: { wage: 5000, realWage: 175, fee: 0, realFee: 0 }, mid: { wage: 11000, realWage: 350, fee: 0, realFee: 0 }, best: { wage: 21000, realWage: 680, fee: 4000000, realFee: 184000 } },
  data_analyst: { bad: { wage: 5000, realWage: 175, fee: 0, realFee: 0 }, mid: { wage: 11000, realWage: 350, fee: 0, realFee: 0 }, best: { wage: 21000, realWage: 680, fee: 4000000, realFee: 184000 } },
};

function roundToIncrement(value, increment) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.max(0, Math.round(value / increment) * increment);
}

function makePrng(seed) {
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

function rollAttribute(prng) {
  const a = Math.floor(prng() * 20) + 1;
  const b = Math.floor(prng() * 20) + 1;
  return Math.round((a + b) / 2);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function attributeBandFor(tier) {
  const band = ATTRIBUTE_BANDS[tier];
  if (!band) return { min: 1, max: 20 };
  return { min: band.min, max: band.max };
}

// The neutral anchor for a tier: its band floor. A member at the anchor
// delivers exactly the documented tier values; each point above adds +3%.
function attributeAnchorFor(tier) {
  const band = ATTRIBUTE_BANDS[tier];
  return band ? band.min : 10;
}

function rollAttributeInBand(prng, min, max) {
  const a = Math.floor(prng() * (max - min + 1)) + min;
  const b = Math.floor(prng() * (max - min + 1)) + min;
  return clamp(Math.round((a + b) / 2), min, max);
}

function generateName(prng, usedNames) {
  const attempts = 1000;
  for (let i = 0; i < attempts; i++) {
    const first = FIRST_NAMES[Math.floor(prng() * FIRST_NAMES.length)];
    const last = LAST_NAMES[Math.floor(prng() * LAST_NAMES.length)];
    const name = first + " " + last;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
  }
  const first = FIRST_NAMES[Math.floor(prng() * FIRST_NAMES.length)];
  const last = LAST_NAMES[Math.floor(prng() * LAST_NAMES.length)];
  const name = first + " " + last + " Jr.";
  usedNames.add(name);
  return name;
}

function rollPersonalFactor(prng) {
  return 0.95 + prng() * 0.10;
}

function rollSpecialism(role, prng) {
  if (role === "scout") {
    return SCOUT_REGIONS[Math.floor(prng() * SCOUT_REGIONS.length)];
  }
  if (role === "playstyle_coach") {
    return PLAYSTYLE_STYLES[Math.floor(prng() * PLAYSTYLE_STYLES.length)];
  }
  return undefined;
}

function requiredFacilityTier(role, tier) {
  const requirements = {
    scout: { bad: 0, mid: 3, best: 5 },
    mental_coach: { bad: 0, mid: 4, best: 6 },
    media_trainer: { bad: 0, mid: 1, best: 4 },
    assistant_coach: { bad: 0, mid: 2, best: 4 },
    engineer: { bad: 0, mid: 0, best: 0 },
    physio: { bad: 0, mid: 4, best: 5 },
    youth_coach: { bad: 0, mid: 3, best: 5 },
    playstyle_coach: { bad: 0, mid: 4, best: 6 },
    loan_manager: { bad: 0, mid: 3, best: 5 },
    financial_director: { bad: 0, mid: 0, best: 0 },
    data_analyst: { bad: 0, mid: 0, best: 0 }
  };
  const req = requirements[role];
  return req ? (req[tier] || 0) : 0;
}

function facilityTierFor(state) {
  return Math.max(0, Math.min(6, Math.floor(Number(state && state.facility && state.facility.tier) || 0)));
}

function monthOfDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value).slice(0, 7) : null;
}

function validMonth(value) {
  return /^\d{4}-\d{2}$/.test(String(value || ""));
}

function attributeFactor(attributes, tier) {
  const keys = Object.keys(attributes || {});
  if (keys.length === 0) return 1.0;
  const anchor = attributeAnchorFor(tier);
  const sum = keys.reduce((total, key) => total + (Number(attributes[key]) || 10), 0);
  const avg = sum / keys.length;
  return 1 + (avg - anchor) * 0.03;
}

// Multiplier for one member's attribute: 1 + (attr - anchor) * 0.03, anchored at
// the member's tier band floor (x1.00 at the floor, x1.15 five points above it).
function memberAttributeMultiplier(member, attribute) {
  const attrs = member && member.attributes && typeof member.attributes === "object" ? member.attributes : null;
  const value = attrs && Number.isFinite(Number(attrs[attribute])) ? Number(attrs[attribute]) : null;
  if (value == null) return 1;
  const anchor = attributeAnchorFor(member && member.tier);
  return 1 + (value - anchor) * 0.03;
}

// Best (highest-tier) member of a role currently on the club roster
function bestMemberOfRole(state, role) {
  const roster = Array.isArray(state && state.staff) ? state.staff : [];
  let best = null;
  let bestRank = -1;
  for (const member of roster) {
    if (!member || member.role !== role) continue;
    const rank = TIER_ORDER.indexOf(member.tier);
    if (rank > bestRank) {
      bestRank = rank;
      best = member;
    }
  }
  return best;
}

// Shared cross-addon multiplier (Staff + Academy must compute the same value).
// Reads the best member of the role; a missing attribute counts as 10 (neutral).
// Returns 1 when staff-rework has not initialised its market (half-updated install stays neutral).
function attributeMultiplierFor(state, role, attribute) {
  const data = state && state.hubPlusData && state.hubPlusData["staff-rework"];
  if (!data || !data.market) return 1;
  return memberAttributeMultiplier(bestMemberOfRole(state, role), attribute);
}

// Phase C: shared Engineer Cost Control discount (Staff + Academy must compute the
// same value through this one function). The tier base discount scales by the
// engineer's Cost Control attribute and is capped at 45%. A missing attribute
// counts as the tier anchor (neutral), and the shared on/off flag on the save can disable
// attribute effects entirely, falling back to the plain tier values.
const ENGINEER_TIER_DISCOUNTS = { bad: 0.15, mid: 0.25, best: 0.40 };
const ENGINEER_DISCOUNT_CAP = 0.45;

function attributeEffectsEnabled(state) {
  const data = state && state.hubPlusData && state.hubPlusData["staff-rework"];
  return !data || data.attributeEffectsEnabled !== false;
}

function engineerDiscountFor(state) {
  const member = bestMemberOfRole(state, "engineer");
  if (!member) return 0;
  const base = ENGINEER_TIER_DISCOUNTS[member.tier];
  if (!Number.isFinite(base)) return 0;
  if (!attributeEffectsEnabled(state)) return base;
  const scaled = base * memberAttributeMultiplier(member, "cost_control");
  return Math.min(ENGINEER_DISCOUNT_CAP, Math.round(scaled * 10000) / 10000);
}

function calculateAskingWage(baseWage, attributes, personalFactor, isRealMoney, tier) {
  if (!Number.isFinite(baseWage) || baseWage <= 0) return 0;
  const factor = attributeFactor(attributes, tier) * (Number.isFinite(personalFactor) ? personalFactor : 1.0);
  const raw = baseWage * factor;
  return roundToIncrement(raw, isRealMoney ? 5 : 100);
}

function calculateSigningFee(baseFee, attributes, personalFactor, isRealMoney, tier) {
  if (!baseFee || baseFee <= 0) return 0;
  const factor = attributeFactor(attributes, tier) * (Number.isFinite(personalFactor) ? personalFactor : 1.0);
  const raw = baseFee * factor;
  return roundToIncrement(raw, isRealMoney ? 5 : 100);
}

function financialDirectorDiscountPercent(fdTier, fdNegotiationAttr) {
  const tierDiscounts = { bad: 0.05, mid: 0.10, best: 0.15 };
  const baseDiscount = tierDiscounts[fdTier] || 0;
  const attrMultiplier = 1 + (Number(fdNegotiationAttr) - attributeAnchorFor(fdTier)) * 0.03;
  let discount = baseDiscount * attrMultiplier;
  discount = Math.max(0, Math.min(0.20, discount));
  return discount;
}

function applyDiscountToValue(value, discountPercent) {
  if (!discountPercent || discountPercent <= 0) return value;
  const raw = value * (1 - discountPercent);
  return Math.round(raw);
}

function isListingActive(listing, currentMonth) {
  if (!listing || !currentMonth) return false;
  if (listing.expiresOn) {
    return currentMonth <= listing.expiresOn;
  }
  return true;
}

function createListing(id, role, tier, name, attributes, specialism, wage, fee, hq, bonus, listedOn, generation, expiresOn) {
  return {
    id,
    role,
    tier,
    name,
    attributes,
    specialism,
    wage,
    fee,
    hq,
    bonus,
    listedOn,
    generation,
    expiresOn
  };
}

function getSaveSeed(data) {
  if (data && data.saveSeed) return data.saveSeed;
  const bytes = crypto.randomBytes(8);
  const timestamp = Date.now().toString();
  const seed = timestamp + ":" + bytes.toString("hex");
  if (data) data.saveSeed = seed;
  return seed;
}

function ensureMarketData(hub, state) {
  if (!state) return;
  const data = hub ? hub.data(state) : (state.hubPlusData && state.hubPlusData["staff-rework"]) || {};
  if (!data.market) {
    data.market = {
      listings: [],
      lastProcessedMonth: null,
      seed: getSaveSeed(data)
    };
  }
  return data.market;
}

function getCandidateListings(state, role, tier, currentMonth) {
  const data = state && state.hubPlusData && state.hubPlusData["staff-rework"];
  if (!data || !data.market || !Array.isArray(data.market.listings)) return [];
  return data.market.listings.filter((listing) =>
    listing.role === role && listing.tier === tier && isListingActive(listing, currentMonth)
  );
}

// Hub-aware: all active listings for a role (any tier), newest generation first
function activeListingsForRole(hub, state, role, currentMonth) {
  const data = hub ? hub.data(state) : (state.hubPlusData && state.hubPlusData["staff-rework"]) || {};
  if (!data || !data.market || !Array.isArray(data.market.listings)) return [];
  return data.market.listings.filter((listing) =>
    listing && listing.role === role && isListingActive(listing, currentMonth));
}

// Hub-aware: find one listing by id
function findListing(hub, state, listingId) {
  const data = hub ? hub.data(state) : (state.hubPlusData && state.hubPlusData["staff-rework"]) || {};
  if (!data || !data.market || !Array.isArray(data.market.listings)) return null;
  return data.market.listings.find((listing) => listing && listing.id === listingId) || null;
}

function generateUnlockedListings(hub, state, facilityTiers) {
  const data = hub ? hub.data(state) : (state.hubPlusData && state.hubPlusData["staff-rework"]) || {};
  if (!data.market) ensureMarketData(hub, state);
  const market = data.market;
  const seed = market.seed;
  const hqTier = facilityTierFor(state);
  const currentMonth = monthOfDate(state.currentDate);
  const usedNames = new Set();

  if (Array.isArray(market.listings)) {
    market.listings.forEach((listing) => { if (listing && listing.name) usedNames.add(listing.name); });
  }
  if (Array.isArray(state.staff)) {
    state.staff.forEach((member) => { if (member && member.name) usedNames.add(member.name); });
  }

  const prng = makePrng(seed + ":market:init");
  const newListings = [];
  let listingCounter = 1;

  if (Array.isArray(market.listings)) {
    market.listings.forEach((listing) => {
      if (listing && Number.isInteger(listing.id) && listing.id >= listingCounter) {
        listingCounter = listing.id + 1;
      }
    });
  }

  const rolesToGenerate = [...GATED_ROLES, ...UNGATED_ROLES];

  for (const role of rolesToGenerate) {
    const isDataAnalyst = role === "data_analyst";

    const unlockedTiers = [];
    for (const tier of TIER_ORDER) {
      const required = requiredFacilityTier(role, tier);
      if (hqTier >= required) {
        unlockedTiers.push(tier);
      }
    }

    for (const tier of unlockedTiers) {
      const count = role === "scout" ? SCOUT_LISTINGS_PER_TIER : LISTINGS_PER_ROLE_TIER;

      // Idempotent: only generate a role/tier combo that has no listings yet.
      // Combos with 1..count-1 listings are awaiting their monthly slot refill.
      const existingForCombo = (Array.isArray(market.listings) ? market.listings : [])
        .filter((listing) => listing && listing.role === role && listing.tier === tier &&
          !listing.expiresOn).length;
      if (existingForCombo > 0) continue;

      for (let i = 0; i < count; i++) {
        const listingPrng = makePrng(seed + ":listing:" + role + ":" + tier + ":" + i + ":" + hqTier);
        const band = attributeBandFor(tier);

        const attributes = {};
        const roleAttrs = ROLE_ATTRIBUTES[role] || [];
        for (const attr of roleAttrs) {
          attributes[attr] = rollAttributeInBand(listingPrng, band.min, band.max);
        }

        const personalFactor = isDataAnalyst ? 1.0 : rollPersonalFactor(listingPrng);
        const specialism = rollSpecialism(role, listingPrng);
        const name = generateName(listingPrng, usedNames);

        const def = TIER_WAGE_TABLE[role] && TIER_WAGE_TABLE[role][tier];
        if (!def) continue;

        const wage = calculateAskingWage(def.wage, attributes, personalFactor, false, tier);
        const fee = calculateSigningFee(def.fee, attributes, personalFactor, false, tier);

        const listing = createListing(
          listingCounter++,
          role,
          tier,
          name,
          attributes,
          specialism,
          wage,
          fee,
          hqTier,
          0,
          currentMonth || null,
          1,
          null
        );
        newListings.push(listing);
      }
    }
  }

  // Track the generation month so monthly turnover can catch up later.
  if (!market.lastProcessedMonth) market.lastProcessedMonth = currentMonth;

  const existing = market.listings || [];
  const existingKeys = new Set(existing.map((l) => l && `${l.role}:${l.tier}:${l.generation}`));
  const filteredNew = newListings.filter((l) => !existingKeys.has(`${l.role}:${l.tier}:${l.generation}`));

  market.listings = [...existing, ...filteredNew];
  return market.listings;
}

function monthsBetween(fromMonth, toMonth) {
  if (!validMonth(fromMonth) || !validMonth(toMonth)) return null;
  const from = new Date(fromMonth + "-01T00:00:00Z");
  const to = new Date(toMonth + "-01T00:00:00Z");
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) return null;
  return (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth());
}

function addMonthsToMonth(month, count) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}

// Process monthly turnover: about 1/3 of listings leave ('taken by another club')
// each month and are replaced by a newly generated listing in the same role and tier.
// Each month is processed in order (up to 12 when several months pass in one advance).
// Deterministic: every roll is seeded by (save seed, listing id, month).
function processMonthlyTurnover(hub, engine, state) {
  const data = hub ? hub.data(state) : (state.hubPlusData && state.hubPlusData["staff-rework"]) || {};
  if (!data || !data.market) return { processed: 0, replaced: 0 };
  const market = data.market;
  const currentMonth = monthOfDate(state.currentDate);
  if (!currentMonth) return { processed: 0, replaced: 0 };

  // Determine which months still need processing
  const pendingMonths = [];
  if (market.lastProcessedMonth && validMonth(market.lastProcessedMonth)) {
    const steps = monthsBetween(market.lastProcessedMonth, currentMonth);
    if (steps == null || steps <= 0) {
      return { processed: 0, replaced: 0 };
    }
    for (let i = 1; i <= Math.min(steps, 12); i++) {
      pendingMonths.push(addMonthsToMonth(market.lastProcessedMonth, i));
    }
  } else {
    pendingMonths.push(currentMonth);
  }

  const seed = market.seed;
  const hqTier = facilityTierFor(state);
  const usedNames = new Set();
  if (Array.isArray(market.listings)) {
    market.listings.forEach((listing) => { if (listing && listing.name) usedNames.add(listing.name); });
  }
  if (Array.isArray(state.staff)) {
    state.staff.forEach((member) => { if (member && member.name) usedNames.add(member.name); });
  }

  let replaced = 0;
  for (const processMonth of pendingMonths) {
    const listings = market.listings || [];
    const survivors = [];
    const departing = [];

    for (const listing of listings) {
      if (!listing) continue;
      // Data Analyst listings are permanent: one per tier, never leaving the market
      if (listing.role === "data_analyst") {
        survivors.push(listing);
        continue;
      }
      // Former-staff listings expire on their own schedule
      if (listing.expiresOn) {
        if (processMonth <= listing.expiresOn) {
          survivors.push(listing);
        }
        continue;
      }
      // Seeded roll: about one in three listings leave each month
      const roll = makePrng(seed + ":turnover:" + listing.id + ":" + processMonth)();
      if (roll < 1 / 3) {
        departing.push(listing);
      } else {
        survivors.push(listing);
      }
    }

    // Replace departed listings with newly generated ones in the same role and tier
    for (const departed of departing) {
      const listingPrng = makePrng(seed + ":replacement:" + departed.role + ":" +
        departed.tier + ":" + processMonth + ":" + departed.id);
      const band = attributeBandFor(departed.tier);

      const attributes = {};
      const roleAttrs = ROLE_ATTRIBUTES[departed.role] || [];
      for (const attr of roleAttrs) {
        attributes[attr] = rollAttributeInBand(listingPrng, band.min, band.max);
      }

      const personalFactor = departed.role === "data_analyst" ? 1.0 : rollPersonalFactor(listingPrng);
      const specialism = rollSpecialism(departed.role, listingPrng);
      const name = generateName(listingPrng, usedNames);

      const def = TIER_WAGE_TABLE[departed.role] && TIER_WAGE_TABLE[departed.role][departed.tier];
      if (!def) continue;

      const wage = calculateAskingWage(def.wage, attributes, personalFactor, false, departed.tier);
      const fee = calculateSigningFee(def.fee, attributes, personalFactor, false, departed.tier);

      const replacement = createListing(
        departed.id, // reuse the id so slot counts stay constant
        departed.role,
        departed.tier,
        name,
        attributes,
        specialism,
        wage,
        fee,
        hqTier,
        0,
        processMonth,
        (departed.generation || 1) + 1,
        null
      );
      survivors.push(replacement);
      replaced++;
    }

    // Refill slots that are empty (a listing you hired leaves the market at once;
    // its slot refills at the next refresh) so slot counts stay constant.
    const expectedCount = (role2, tier2) => role2 === "scout" ? SCOUT_LISTINGS_PER_TIER : LISTINGS_PER_ROLE_TIER;
    const combos = new Map();
    for (const listing of survivors) {
      if (!listing || listing.expiresOn) continue;
      const comboKey = listing.role + ":" + listing.tier;
      combos.set(comboKey, (combos.get(comboKey) || 0) + 1);
    }
    for (const [comboKey, present] of combos) {
      const [comboRole, comboTier] = comboKey.split(":");
      const missing = expectedCount(comboRole, comboTier) - present;
      for (let refillIndex = 0; refillIndex < missing; refillIndex++) {
        const listingPrng = makePrng(seed + ":refill:" + comboRole + ":" + comboTier + ":" +
          processMonth + ":" + refillIndex);
        const band = attributeBandFor(comboTier);
        const attributes = {};
        const roleAttrs = ROLE_ATTRIBUTES[comboRole] || [];
        for (const attr of roleAttrs) {
          attributes[attr] = rollAttributeInBand(listingPrng, band.min, band.max);
        }
        const personalFactor = comboRole === "data_analyst" ? 1.0 : rollPersonalFactor(listingPrng);
        const specialism = rollSpecialism(comboRole, listingPrng);
        const name = generateName(listingPrng, usedNames);
        const def = TIER_WAGE_TABLE[comboRole] && TIER_WAGE_TABLE[comboRole][comboTier];
        if (!def) continue;
        const wage = calculateAskingWage(def.wage, attributes, personalFactor, false, comboTier);
        const fee = calculateSigningFee(def.fee, attributes, personalFactor, false, comboTier);
        const maxId = survivors.reduce((max, l) => Math.max(max, Number(l && l.id) || 0), 0);
        survivors.push(createListing(
          maxId + 1,
          comboRole,
          comboTier,
          name,
          attributes,
          specialism,
          wage,
          fee,
          hqTier,
          0,
          processMonth,
          1,
          null
        ));
        replaced++;
      }
    }

    market.listings = survivors;
  }

  market.lastProcessedMonth = currentMonth;
  return { processed: pendingMonths.length, replaced };
}
function addFormerStaffToMarket(hub, state, member, currentMonth) {
  const data = hub ? hub.data(state) : (state.hubPlusData && state.hubPlusData["staff-rework"]) || {};
  if (!data.market) ensureMarketData(hub, state);
  const market = data.market;

  const role = member.role;
  const tier = member.tier;
  const attributes = member.attributes || {};
  const personalFactor = member.personalFactor || 1.0;

  const def = TIER_WAGE_TABLE[role] && TIER_WAGE_TABLE[role][tier];
  if (!def) return null;

  const wage = calculateAskingWage(def.wage, attributes, personalFactor, false, tier);
  const fee = calculateSigningFee(def.fee, attributes, personalFactor, false, tier);

  const expiresOn = currentMonth;

  const id = (market.listings || []).reduce((max, l) => Math.max(max, Number(l.id) || 0), 0) + 1;

  const listing = createListing(
    id,
    role,
    tier,
    member.name,
    attributes,
    member.specialism,
    wage,
    fee,
    member.hq || 0,
    member.bonus || 0,
    currentMonth || null,
    1,
    expiresOn
  );

  if (!Array.isArray(market.listings)) market.listings = [];
  market.listings.push(listing);
  return listing;
}

function removeListing(hub, state, listingId) {
  const data = hub ? hub.data(state) : (state.hubPlusData && state.hubPlusData["staff-rework"]) || {};
  if (!data || !data.market || !Array.isArray(data.market.listings)) return false;
  const idx = data.market.listings.findIndex((l) => l && l.id === listingId);
  if (idx < 0) return false;
  data.market.listings.splice(idx, 1);
  return true;
}

function getMarketSummary(state) {
  const data = state && state.hubPlusData && state.hubPlusData["staff-rework"];
  if (!data || !data.market || !Array.isArray(data.market.listings)) {
    return { count: 0, byRole: {}, byTier: {} };
  }
  const byRole = {};
  const byTier = {};
  for (const listing of data.market.listings) {
    if (!listing) continue;
    byRole[listing.role] = (byRole[listing.role] || 0) + 1;
    byTier[listing.tier] = (byTier[listing.tier] || 0) + 1;
  }
  return { count: data.market.listings.length, byRole, byTier };
}

// Module exports
module.exports = {
  TIER_ORDER,
  TIER_LABELS,
  ROLE_ATTRIBUTES,
  ATTRIBUTE_BANDS,
  attributeAnchorFor,
  LISTINGS_PER_ROLE_TIER,
  SCOUT_LISTINGS_PER_TIER,
  GATED_ROLES: ["scout", "mental_coach", "media_trainer", "assistant_coach", "physio", "youth_coach", "playstyle_coach", "loan_manager"],
  UNGATED_ROLES: ["engineer", "financial_director", "data_analyst"],
  makePrng,
  rollAttribute,
  rollAttributeInBand,
  attributeBandFor,
  attributeFactor,
  calculateAskingWage,
  calculateSigningFee,
  financialDirectorDiscountPercent,
  applyDiscountToValue,
  roundToIncrement,
  generateName,
  rollPersonalFactor,
  rollSpecialism,
  requiredFacilityTier,
  facilityTierFor,
  monthOfDate,
  validMonth,
  isListingActive,
  createListing,
  getSaveSeed,
  ensureMarketData,
  getCandidateListings,
  generateUnlockedListings,
  processMonthlyTurnover,
  addFormerStaffToMarket,
  removeListing,
  getMarketSummary,
  memberAttributeMultiplier,
  bestMemberOfRole,
  attributeMultiplierFor,
  ENGINEER_TIER_DISCOUNTS,
  ENGINEER_DISCOUNT_CAP,
  attributeEffectsEnabled,
  engineerDiscountFor,
  activeListingsForRole,
  findListing,
  TIER_WAGE_TABLE,
  GATED_ROLES,
  UNGATED_ROLES
};
