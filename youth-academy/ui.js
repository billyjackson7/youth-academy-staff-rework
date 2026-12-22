"use strict";

(function () {
  var reportScoutFilter = "all";
  var academyPanelOpen = false;
  var countrySearchText = "";
  var selectedCountry = "";
  var selectedScoutId = "";
  var selectedDurationMonths = 2;
  var academyBuildingSelected = false;
  var purchasePromptMode = null;
  var pendingAssignConfirm = null;
  var renamingProspectId = null;

  function addMonthsUi(dateStr, months) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ""))) return null;
    var parsed = new Date(String(dateStr) + "T00:00:00Z");
    if (!Number.isFinite(parsed.getTime())) return null;
    var day = parsed.getUTCDate();
    parsed.setUTCDate(1);
    parsed.setUTCMonth(parsed.getUTCMonth() + Number(months || 0));
    var daysInMonth = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth() + 1, 0)).getUTCDate();
    parsed.setUTCDate(Math.min(day, daysInMonth));
    return parsed.toISOString().slice(0, 10);
  }

  function scoutContractConflict(data, scoutId, durationMonths) {
    if (!data || !data.currentDate || !scoutId) return null;
    var scout = (data.scouts || []).find(function (item) {
      return item && String(item.id) === String(scoutId);
    });
    if (!scout || !scout.contractEnd) return null;
    var dueDate = addMonthsUi(data.currentDate, Number(durationMonths) || 2);
    if (!dueDate || dueDate <= scout.contractEnd) return null;
    return { scout: scout, contractEnd: scout.contractEnd, dueDate: dueDate };
  }

  function scoutContractWarningText(data, scoutId, durationMonths) {
    var conflict = scoutContractConflict(data, scoutId, durationMonths);
    if (!conflict) return "";
    return tl("Warning: {name}'s contract ends on {endDate}, before this report is due ({dueDate}). If it expires first, the search will be cancelled with no refund and no report.", {
      name: conflict.scout.name,
      endDate: conflict.contractEnd,
      dueDate: conflict.dueDate
    });
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  // Role attributes anchor at the bottom of their tier's band (Tier I 3,
  // Tier II 9, Tier III 15), matching the engine's attributeAnchorFor.
  var EFFECT_ANCHORS = { bad: 3, mid: 9, best: 15 };
  function attributeAnchorOf(tier) {
    return EFFECT_ANCHORS[tier] || 3;
  }

  function academy() {
    return typeof S !== "undefined" && S ? S.youthAcademy : null;
  }

  function styleLabel(id) {
    if (id === "any") return tl("Any playstyle");
    try {
      if (typeof playstyleName === "function") {
        var name = playstyleName(id);
        if (name && name !== id) return name;
      }
    } catch (error) {
      console.error("[hub+] youth academy playstyle label", error);
    }
    return ({
      bruiser: "Bruiser",
      relentless: "Relentless",
      tiki_taka: "Tiki Taka",
      anticipate: "Anticipate",
      technical: "Technical",
      trickster: "Trickster"
    })[id] || id;
  }

  function styleProfileLabel(profile, fallback) {
    if (!profile || !profile.main) return styleLabel(fallback);
    var labels = [styleLabel(profile.main) + (profile.plus ? "+" : "")];
    (profile.extra || []).forEach(function (style) {
      labels.push(styleLabel(style));
    });
    if (profile.botName) labels.push(profile.botName);
    return labels.join(" · ");
  }

  function money(amount) {
    try { return fmtMoney(amount || 0); }
    catch (error) {
      console.error("[hub+] youth academy money format", error);
      return "$" + Math.round(Number(amount) || 0).toLocaleString();
    }
  }

  function potentialRange(prospect) {
    var low = Number(prospect.potentialMin);
    var high = Number(prospect.potentialMax);
    if (Number.isFinite(low) && Number.isFinite(high)) {
      return low === high ? String(low) : low + "-" + high;
    }
    return prospect.potential == null ? "?" : String(prospect.potential);
  }

  function ratingRange(prospect) {
    var low = Number(prospect.ratingMin);
    var high = Number(prospect.ratingMax);
    if (Number.isFinite(low) && Number.isFinite(high)) {
      return low === high ? String(low) : low + "-" + high;
    }
    return prospect.rating == null ? "?" : String(prospect.rating);
  }

  function businessRow(label, value) {
    return '<div class="fac-row"><div class="fac-row-top"><span class="fac-row-k">' +
      esc(label) + '</span><span class="fac-row-v"><b>' + esc(value) + "</b></span></div></div>";
  }

  function benefitsSpecBonus(data) {
    if (!data.spec) return null;
    var definition = (data.specs || []).find(function (item) { return item.id === data.spec.id; });
    var value = definition && definition.values ? Number(definition.values[data.spec.rank - 1]) : NaN;
    if (!definition || !isFinite(value)) return null;
    if (["training_ground", "performance_lab", "second_chance", "residence"].indexOf(data.spec.id) < 0) return null;
    return { id: data.spec.id, rank: data.spec.rank, name: definition.name, value: value };
  }

  function academyLevelBenefitsHtml(data) {
    var benefits = Array.isArray(data.levelBenefits) ? data.levelBenefits : [];
    if (!benefits.length) return "";
    var bonus = benefitsSpecBonus(data);
    var plus = function (text) { return ' <span class="ya-bonus">(' + esc(text) + ")</span>"; };
    var coach = data.youthCoachGrowth && Number(data.youthCoachGrowth.chancePercent) > 0 ? data.youthCoachGrowth : null;
    var coachPlus = function (text) {
      return ' <span class="ya-coach-bonus">(' + esc(text + " " + tl("coach")) + ")</span>";
    };
    var rows = benefits.map(function (benefit) {
      var slots = esc(benefit.capacity);
      var chance = esc(Number(benefit.weeklyChancePercent).toFixed(1)) + "%";
      var gain = "+" + esc(Number(benefit.ratingGain).toFixed(2));
      var retry = "";
      if (coach) {
        chance += coachPlus("+" + coach.chancePercent + "%");
        gain += coachPlus("+" + Number(coach.amount).toFixed(2));
      }
      if (bonus && bonus.id === "residence") slots += plus("+" + bonus.value);
      if (bonus && bonus.id === "training_ground") chance += plus("+" + bonus.value + "%");
      if (bonus && bonus.id === "performance_lab") gain += plus("+" + (bonus.value / 100).toFixed(2));
      if (bonus && bonus.id === "second_chance") {
        retry = '<td><span class="ya-bonus">' + esc(Math.round(bonus.value * 100) + "%") + "</span></td>";
      }
      return '<tr' + (Number(benefit.level) === Number(data.tier) ? ' class="ya-benefit-current"' : "") +
        "><td>" + esc(benefit.level) + "</td><td>" + esc(money(benefit.cost)) +
        "</td><td>" + slots + "</td><td>" + chance + "</td><td>" + gain + "</td>" + retry + "</tr>";
    }).join("");
    var note = bonus
      ? '<p class="ya-bonus-note">' + esc(tl("Bonuses from your {name} specialisation (Rank {n}) are shown in colour.", {
        name: tl(bonus.name), n: bonus.rank === 2 ? "II" : "I"
      })) + "</p>"
      : "";
    var coachNote = "";
    if (coach) {
      var coachTeachingNote = "";
      var coachMult = Number(coach.teachingMultiplier);
      if (Number.isFinite(coachMult) && coachMult !== 1) {
        coachTeachingNote = " " + tl("The coach's Teaching attribute {word} its Academy growth chance by {pct}%.", {
          word: coachMult > 1 ? "boosts" : "reduces",
          pct: Math.round(Math.abs(coachMult - 1) * 1000) / 10
        });
      }
      coachNote = '<p class="ya-bonus-note">' + esc(tl("Bonuses from your Tier {n} Youth Development Coach are shown in orange, at ages 15-17. The coach's chance falls by 5 points and its gain by 0.05 every three years, to {chance}% and +{gain}.", {
        n: { bad: "I", mid: "II", best: "III" }[coach.tier] || "",
        chance: coach.minChancePercent,
        gain: Number(coach.minAmount).toFixed(2)
      }) + coachTeachingNote) + "</p>";
    }
    return '<section class="ya-level-benefits"><h3>' + esc(tl("Academy level benefits")) +
      '</h3><p>' + esc(tl("Academy growth works without a Youth Development Coach. A coach adds its age-banded chance and rating gain. After each successful roll, rolling continues until a failed roll; the Second Chance Programme specialisation can retry failed rolls. Specialisations unlock at Level 5, and Rank II at Level 10.")) +
      '</p>' + note + coachNote + '<div class="ya-benefits-scroll"><table class="ya-benefits"><thead><tr><th>' +
      esc(tl("Level")) + "</th><th>" + esc(tl("Cost to reach")) + "</th><th>" +
      esc(tl("Youth slots")) + "</th><th>" + esc(tl("Academy chance / week")) +
      "</th><th>" + esc(tl("Academy gain / success")) + "</th>" +
      (bonus && bonus.id === "second_chance" ? "<th>" + esc(tl("Retry chance")) + "</th>" : "") +
      "</tr></thead><tbody>" + rows + "</tbody></table></div></section>";
  }

  function academyBuildingCard() {
    var data = academy();
    if (!data) return "";
    var owned = data.tier > 0;
    var cost = owned ? data.nextUpgradeCost : data.initialCost;
    var affordable = Number(data.budget) >= Number(cost);
    var details = owned
      ? tl("Academy Level {n}", { n: data.tier }) + " · " +
        tl("Accommodates {n} youth players", { n: data.capacity })
      : tl("Build a Youth Academy to scout and sign future players.");
    return '<div class="fac-card ya-biz-card' + (academyBuildingSelected ? " on" : "") +
      (owned ? " owned" : "") + (!owned && !affordable ? " dear" : "") +
      '" data-ya-business-pick role="button" tabindex="0"><div class="fac-card-name">' +
      esc(tl("Youth Academy")) + '</div><div class="fac-card-desc">' + esc(details) +
      '</div><div class="fac-card-foot"><span class="fac-badge">&#127891;</span><span class="fac-card-price">' +
      esc(owned ? tl("Yours") : money(cost)) + "</span></div></div>";
  }

  function academyBuildingDetail() {
    var data = academy();
    if (!data) return "";
    var owned = data.tier > 0;
    var cost = owned ? data.nextUpgradeCost : data.initialCost;
    var affordable = Number(data.budget) >= Number(cost);
    var capacity = owned ? data.capacity : 2;
    var heading = owned
      ? tl("Academy Level {n}", { n: data.tier }) + " · " +
        tl("Accommodates {n} youth players", { n: capacity })
      : tl("Build a Youth Academy to scout and sign future players.");
    var html = '<div class="fac-d-head"><div class="fac-d-name">' + esc(tl("Youth Academy")) +
      '</div><div class="fac-d-tag' + (owned ? " yours" : "") + '">' +
      esc(owned ? tl("Yours") : money(cost)) + "</div></div>" +
      '<div class="fac-d-sub">' + esc(owned ? tl("The club develops its future players here.") : tl("Facility not built")) + "</div>" +
      '<div class="rlc-biz-pic ya-biz-pic"><span>' + esc(tl("Youth Academy")) + '</span></div>' +
      '<div class="fac-d-sub" style="margin:10px 0 4px">' + esc(heading) + '</div><div class="fac-rows">';
    if (owned) {
      html += businessRow(tl("Youth places"), (data.placesUsed || 0) + " / " + capacity);
      html += businessRow(tl("Monthly rent"), money(data.monthlyRent));
      if (data.engineerDiscount > 0) {
        html += businessRow(tl("Engineer discount"), Math.round(data.engineerDiscount * 100) + "%");
      }
      if (data.rentArrears > 0) html += businessRow(tl("Unpaid rent"), money(data.rentArrears));
      if (data.rentSuspended) html += businessRow(tl("Academy status"), tl("Suspended until rent is paid"));
      else if (data.rentMissedMonths > 0) html += businessRow(tl("Missed rent payments"), data.rentMissedMonths + " / " + data.rentSuspendAfter);
    } else {
      html += businessRow(tl("Starting capacity"), tl("{n} youth players", { n: capacity }));
    }
    html += "</div>" + academyLevelBenefitsHtml(data) + "<div class=\"fac-act\">";
    if (data.tier >= 10) {
      html += '<div class="fac-done">' + esc(tl("Level 10 reached")) + "</div>";
    } else {
      var action = owned ? "upgrade" : "buy";
      var buttonLabel = affordable
        ? tl(owned ? "Upgrade for {money}" : "Build for {money}", { money: money(cost) })
        : tl("Not enough money ({money})", { money: money(cost) });
      html += '<button class="fac-buy" data-ya-action="' + action + '"' +
        (affordable ? "" : " disabled") + ">" + esc(buttonLabel) + "</button>";
    }
    return html + "</div>";
  }

  function findDivContent(html, openingTag) {
    var start = html.indexOf(openingTag);
    if (start < 0) return null;
    var contentStart = start + openingTag.length;
    var depth = 1;
    var tag = /<\/?div\b[^>]*>/gi;
    tag.lastIndex = contentStart;
    var match;
    while ((match = tag.exec(html))) {
      if (match[0].slice(0, 2) === "</") depth--;
      else if (!/\/>$/.test(match[0])) depth++;
      if (depth === 0) return { start: contentStart, end: match.index };
    }
    return null;
  }

  function renderBusinessWithAcademy(html) {
    var cardRange = findDivContent(html, '<div class="fac-cards">');
    if (!cardRange) {
      console.error("[hub+] youth academy could not locate Club Business cards");
      return html;
    }
    html = html.slice(0, cardRange.end) + academyBuildingCard() + html.slice(cardRange.end);
    if (!academyBuildingSelected) return html;
    html = html.replace(/class="fac-card on(?=[ "])/g, 'class="fac-card');
    var detailRange = findDivContent(html, '<div class="tb-scroll">');
    if (!detailRange) {
      console.error("[hub+] youth academy could not locate Club Business details");
      return html;
    }
    return html.slice(0, detailRange.start) + academyBuildingDetail() + html.slice(detailRange.end);
  }

  // Regional specialism values, mirroring the Youth Academy engine.
  var SCOUT_SPECIALISM_POINTS = { bad: 3, mid: 4, best: 5 };

  function scoutSpecialismLabel(key) {
    if (!key) return "";
    var caps = { eu: "EU", na: "NA", sam: "SAM", oce: "OCE", mena: "MENA", apac: "APAC", ssa: "SSA" };
    return caps[key] || String(key).toUpperCase();
  }

  // "Specialty MENA: Academy searches in MENA move 4 points from Standard to
  // Promising (Tier II)." Only shown when the search region matches.
  function scoutSpecialismText(specialism, tier, regionName) {
    var points = SCOUT_SPECIALISM_POINTS[tier];
    if (!specialism || !points) return "";
    var roman = ({ bad: "I", mid: "II", best: "III" })[tier] || "";
    return tl("Specialty {region}: Academy searches in {region} move {points} points from Standard to Promising (Tier {tier}).", {
      region: scoutSpecialismLabel(specialism), points: points, tier: roman
    });
  }

  // Region ids compare the way the engine compares them (case-insensitive,
  // ignoring a trailing "_b" suffix).
  function regionKeyMatches(left, right) {
    function key(value) {
      return String(value || "").toLowerCase().replace(/_b$/, "");
    }
    return !!(left && right) && key(left) === key(right);
  }

  // Live specialty note for the selected scout and country.
  function scoutSpecialismLiveText(data, scoutId) {
    var scout = (data.scouts || []).find(function (item) {
      return String(item.id) === String(scoutId);
    });
    if (!scout || !scout.specialism) return "";
    var country = (data.countries || []).find(function (item) {
      return item.name === selectedCountry;
    });
    if (!country) {
      return scoutSpecialismText(scout.specialism, scout.tier, "") + " " +
        tl("Pick a country to see whether the bonus applies.");
    }
    if (regionKeyMatches(scout.specialism, country.region)) {
      return scoutSpecialismText(scout.specialism, scout.tier, country.regionName) + " " +
        tl("This search is in that region, so the bonus applies.");
    }
    return scoutSpecialismText(scout.specialism, scout.tier, country.regionName) + " " +
      tl("This search is outside that region, so the bonus does not apply.");
  }

  // Context for the live odds preview: which odds variant the engine would
  // use for the selected scout + country, and which modifiers apply.
  function scoutOddsContext(data, scoutId) {
    var scout = (data.scouts || []).find(function (item) {
      return String(item.id) === String(scoutId);
    });
    if (!scout || !scout.odds) return null;
    var country = (data.countries || []).find(function (item) {
      return item.name === selectedCountry;
    });
    var differentRegion = !!country &&
      (!data.clubRegion || !regionKeyMatches(country.region, data.clubRegion));
    var specMatch = !!(country && scout.specialism &&
      regionKeyMatches(scout.specialism, country.region));
    var variant = !country ? null : (differentRegion
      ? (specMatch ? scout.odds.diffSpec : scout.odds.diff)
      : (specMatch ? scout.odds.sameSpec : scout.odds.same));
    return {
      scout: scout,
      roman: ({ bad: "I", mid: "II", best: "III" })[scout.tier] || "",
      country: country || null,
      differentRegion: differentRegion,
      specMatch: specMatch,
      variant: variant
    };
  }

  function scoutOddsSplit(variant) {
    return variant.standard + "/" + variant.promising + "/" + variant.prodigy + "%";
  }

  // Headline for the "Prospect quality" preview beside the assign form.
  function scoutOddsHeadlineText(data, scoutId) {
    var context = scoutOddsContext(data, scoutId);
    if (!context) return "";
    if (!context.country) {
      return tl("{same} in your club region · {diff} in other regions", {
        same: scoutOddsSplit(context.scout.odds.same),
        diff: scoutOddsSplit(context.scout.odds.diff)
      });
    }
    return tl("Odds for this search: {split}", { split: scoutOddsSplit(context.variant) });
  }

  // Modifier breakdown under the headline: tier base, region, Eye for Talent.
  function scoutOddsModifiersText(data, scoutId) {
    var context = scoutOddsContext(data, scoutId);
    if (!context || !context.country) return "";
    var scout = context.scout;
    var modifiers = [tl("Tier {tier} base {split}", {
      tier: context.roman, split: scoutOddsSplit(scout.odds.base)
    })];
    if (context.differentRegion) modifiers.push(tl("different-region search +5% Prodigy"));
    var eye = Number(scout.eyeForTalent);
    var eyeAnchor = attributeAnchorOf(scout.tier);
    if (Number.isFinite(eye) && eye !== eyeAnchor) {
      var points = Math.round(Math.abs(eye - eyeAnchor) * 0.5 * 10) / 10;
      modifiers.push(eye > eyeAnchor
        ? tl("Eye for Talent {value}: +{points} points (70% Promising / 30% Prodigy)", { value: eye, points: points })
        : tl("Eye for Talent {value}: -{points} points back to Standard", { value: eye, points: points }));
    }
    return modifiers.join(" · ");
  }

  // Keep the live assign-form notes in sync with the selected scout/country.
  function updateScoutAssignNotes(data) {
    var currentData = data || academy();
    var scoutEl = document.querySelector("[data-ya-scout]");
    var scoutId = scoutEl ? scoutEl.value : selectedScoutId;
    var headline = scoutOddsHeadlineText(currentData, scoutId);
    var oddsLabel = document.querySelector("[data-ya-scout-odds]");
    if (oddsLabel) {
      oddsLabel.textContent = headline;
      oddsLabel.hidden = !headline;
    }
    var modifiersLabel = document.querySelector("[data-ya-scout-odds-modifiers]");
    if (modifiersLabel) {
      var modifiersText = scoutOddsModifiersText(currentData, scoutId);
      modifiersLabel.textContent = modifiersText;
      modifiersLabel.hidden = !modifiersText;
    }
    var fallbackLabel = document.querySelector("[data-ya-scout-odds-fallback]");
    if (fallbackLabel) fallbackLabel.hidden = !!headline;
    var specLabel = document.querySelector("[data-ya-scout-specialism]");
    if (specLabel) {
      var specText = scoutSpecialismLiveText(currentData, scoutId);
      specLabel.textContent = specText;
      specLabel.hidden = !specText;
    }
  }

  function assignmentHtml(data) {
    if (!data.assignments.length) return '<div class="ya-empty">' + esc(tl("No academy scouts are assigned yet.")) + "</div>";
    return data.assignments.map(function (item) {
      var tier = ({ bad: "I", mid: "II", best: "III" })[item.scoutTier];
      var staffStatus = tier
        ? tl("Scout tier: {tier}", { tier: tier })
        : tl("This hired Scout is no longer available. Remove this assignment.");
      var duration = Number(item.durationMonths) || 1;
      var schedule = item.legacyScouting
        ? tl("Legacy search; report due {date}.", {
          date: item.completionDate || item.nextReportMonth
        })
        : tl("Assigned for {n} months; report due {date}.", {
          n: duration, date: item.completionDate || item.nextReportMonth
        });
      var specialismNote = item.scoutSpecialism
        ? (item.scoutSpecialismApplies
          ? scoutSpecialismText(item.scoutSpecialism, item.scoutTier, item.regionName)
          : tl("Specialty {region}: this search is outside the Scout's specialty region, so no Academy quality bonus applies.", {
            region: scoutSpecialismLabel(item.scoutSpecialism)
          }))
        : "";
      return '<div class="ya-assignment"><div><b>' + esc(item.scoutName) + '</b><span>' +
        esc(item.country ? item.country + " · " : "") + esc(item.regionName) + " · " + esc(styleLabel(item.playstyle)) + '</span><small>' +
        esc(staffStatus) + " · " + esc(schedule) + '</small>' +
        (specialismNote ? '<small class="ya-assignment-specialism">' + esc(specialismNote) + "</small>" : "") +
        '</div><button type="button" class="btn sm" data-ya-action="unassign" data-assignment="' +
        esc(item.id) + '">' + esc(tl("Cancel search")) + "</button></div>";
    }).join("");
  }

  function prospectHtml(report, prospect, data) {
    var status = prospect.status || "available";
    var canSign = status === "available" && data.placesUsed < data.capacity;
    var controls = "";
    if (status === "available") {
      controls = '<div class="ya-prospect-actions"><button type="button" class="btn primary sm" data-ya-action="sign" data-report="' + report.id +
        '" data-prospect="' + prospect.id + '"' + (canSign ? "" : " disabled") + ">" +
        esc(tl("Sign to academy")) + '</button><button type="button" class="btn sm" data-ya-action="pass" data-report="' +
        report.id + '" data-prospect="' + prospect.id + '">' + esc(tl("Pass")) + "</button></div>";
    } else {
      controls = '<span class="ya-status">' + esc(tl(status === "signed" ? "Signed" : "Passed")) + "</span>";
    }
    return '<div class="ya-prospect"><div class="ya-prospect-main"><b>' + esc(prospect.name) +
      '</b><span>' + esc(tl("Age")) + " 15 · " + esc(tl("Rating")) + " " + esc(ratingRange(prospect)) + " · " +
      esc(tl("Potential")) + " " + esc(potentialRange(prospect)) + '</span><small>' + esc(prospect.nation || "") +
      (prospect.nation ? " · " : "") + esc(styleProfileLabel(prospect.styleProfile, prospect.style)) + "</small></div>" + controls + "</div>";
  }

  function reportHtml(report, data) {
    var prospects = (report.prospects || []).map(function (prospect) {
      return prospectHtml(report, prospect, data);
    }).join("");
    var scoutTier = ({ bad: "I", mid: "II", best: "III" })[report.scoutTier];
    var staffDetails = report.openTrials
      ? tl("Open Trials · Rank {n}", { n: report.openTrials.rank === 2 ? "II" : "I" }) +
        (report.openTrials.kind === "abroad" ? " · " + tl("Overseas trial") : "")
      : scoutTier
        ? tl("Scout tier: {tier}", { tier: scoutTier })
        : tl("No hired scout - standard estimate");
    if (Number(report.durationMonths) > 0) {
      staffDetails += " · " + tl("{n}-month search", { n: report.durationMonths });
    }
    if (report.coachBonus > 0) {
      staffDetails += " · " + tl("Youth Coach potential boost: +{n}", { n: report.coachBonus });
    }
    return '<article class="ya-report"><header><div><b>' + esc(report.month) + " · " +
      esc((data.regions.find(function (region) { return region.id === report.region; }) || {}).name || report.region) +
      (report.country ? " · " + esc(report.country) : "") + '</b><span>' + esc(report.scoutName) + " · " + esc(styleLabel(report.playstyle)) +
      '</span><small class="ya-report-staff">' + esc(staffDetails) +
      '</small></div><small>' + esc(tl("Report")) + "</small></header>" + prospects + "</article>";
  }

  function reportFilterOptions(data) {
    var scouts = {};
    data.reports.forEach(function (report) {
      var id = String(report.assignmentId == null ? "" : report.assignmentId);
      if (!Object.prototype.hasOwnProperty.call(scouts, id)) {
        var region = (data.regions.find(function (item) { return item.id === report.region; }) || {}).name || report.region;
        scouts[id] = (report.scoutName || tl("Unknown scout")) + " · " +
          (report.country ? report.country + " · " : "") + region;
      }
    });
    if (reportScoutFilter !== "all" && !Object.prototype.hasOwnProperty.call(scouts, reportScoutFilter)) {
      reportScoutFilter = "all";
    }
    return '<option value="all"' + (reportScoutFilter === "all" ? " selected" : "") + ">" +
      esc(tl("All scouts")) + "</option>" + Object.keys(scouts).map(function (id) {
        return '<option value="' + esc(id) + '"' + (reportScoutFilter === id ? " selected" : "") + ">" +
          esc(scouts[id]) + "</option>";
      }).join("");
  }

  function updateCountryRegion(input) {
    var data = academy();
    countrySearchText = String(input.value || "");
    var search = countrySearchText.trim().toLocaleLowerCase();
    var country = data && data.countries.find(function (item) {
      return item.name.toLocaleLowerCase() === search;
    });
    selectedCountry = country ? country.name : "";
    var regionLabel = document.querySelector("[data-ya-country-region]");
    var assignButton = document.querySelector('[data-ya-action="assign"]');
    var scoutSelect = document.querySelector("[data-ya-scout]");
    var durationSelect = document.querySelector("[data-ya-duration]");
    var countryList = document.querySelector("[data-ya-country-list]");
    if (regionLabel) {
      regionLabel.textContent = country
        ? tl("Scout region: {region}", { region: country.regionName })
        : tl("Choose a country to see its scouting region.");
    }
    if (assignButton) assignButton.disabled =
      !country || !scoutSelect || !scoutSelect.value || !durationSelect || !durationSelect.value;
    if (countryList && data) countryList.innerHTML = countryOptions(data, countrySearchText);
    updateScoutSearchCost(data);
  }

  function scoutSearchCostText(data) {
    var selectedCountryData = (data && data.countries || []).find(function (country) {
      return country.name === selectedCountry;
    });
    var durationSelect = document.querySelector("[data-ya-duration]");
    var durationMonths = durationSelect ? Number(durationSelect.value) : selectedDurationMonths;
    var costData = (data && data.scoutSearchCosts || []).find(function (cost) {
      return Number(cost.durationMonths) === durationMonths;
    });
    if (!selectedCountryData || !costData) {
      return tl("Choose a country and duration to see the exact search cost.");
    }
    var sameRegion = String(selectedCountryData.region).toLowerCase().replace(/_b$/, "") ===
      String(data.clubRegion || "").toLowerCase().replace(/_b$/, "");
    var searchCost = sameRegion ? costData.sameRegionCost : costData.differentRegionCost;
    return tl("Search cost for {n} months: {cost}", {
      n: durationMonths, cost: money(searchCost)
    }) + " · " +
      tl(sameRegion ? "Same-region search" : "Different-region search");
  }

  function updateScoutSearchCost(data) {
    var currentData = data || academy();
    var costLabel = document.querySelector("[data-ya-scout-cost]");
    if (costLabel) costLabel.textContent = scoutSearchCostText(currentData);
    var warningLabel = document.querySelector("[data-ya-scout-contract-warning]");
    if (warningLabel) {
      var scoutEl = document.querySelector("[data-ya-scout]");
      var durationEl = document.querySelector("[data-ya-duration]");
      var scoutId = scoutEl ? scoutEl.value : selectedScoutId;
      var duration = durationEl ? Number(durationEl.value) : selectedDurationMonths;
      var warning = scoutContractWarningText(currentData, scoutId, duration);
      warningLabel.textContent = warning;
      warningLabel.hidden = !warning;
    }
    updateScoutAssignNotes(currentData);
  }

  function countryOptions(data, searchText) {
    var search = String(searchText || "").trim().toLocaleLowerCase();
    var countries = data.countries.filter(function (country) {
      return !search || country.name.toLocaleLowerCase().indexOf(search) >= 0;
    });
    if (!countries.length) {
      return '<div class="ya-empty">' + esc(tl("No matching countries.")) + "</div>";
    }
    return countries.map(function (country) {
      return '<button type="button" class="ya-country-choice" role="option" aria-selected="' +
        (country.name === selectedCountry ? "true" : "false") + '" data-ya-country-option="' +
        esc(country.name) + '"><span>' + esc(country.name) + '</span><small>' +
        esc(country.regionName) + "</small></button>";
    }).join("");
  }

  function successfulRollsLabel(entry) {
    if (!Number.isInteger(entry.successfulRolls)) return "—";
    if (entry.successfulRollsComplete === false) {
      return entry.successfulRolls > 0 ? String(entry.successfulRolls) + "+" : "—";
    }
    return String(entry.successfulRolls);
  }

  function rosterHtml(data) {
    var academyRows = (data.academyProspects || []).map(function (prospect) {
      var potential = Number.isFinite(Number(prospect.potentialMin)) && Number.isFinite(Number(prospect.potentialMax))
        ? (prospect.potentialMin === prospect.potentialMax
          ? String(prospect.potentialMin)
          : prospect.potentialMin + "-" + prospect.potentialMax)
        : "?";
      var history = [];
      (data.developmentReports || []).forEach(function (report) {
        (report.prospects || []).forEach(function (entry) {
          if (String(entry.prospectId) === String(prospect.id)) {
            history.push({ month: report.month, entry: entry });
          }
        });
      });
      history = history.slice(0, 6);
      var historyRows = history.map(function (item) {
        var entry = item.entry;
        var gain = Number(entry.ratingGain);
        return "<tr><td>" + esc(item.month) + "</td><td>" +
          esc(entry.age == null ? "—" : entry.age) + "</td><td>" +
          esc((Number(entry.startingRating) || 0).toFixed(2)) + "</td><td>" +
          esc((Number(entry.currentRating) || 0).toFixed(2)) + "</td><td>+" +
          esc((Number.isFinite(gain) ? gain : 0).toFixed(2)) + "</td><td>" +
          esc(successfulRollsLabel(entry)) + "</td></tr>";
      }).join("");
      var historyHtml = historyRows
        ? '<details class="ya-history"><summary>' + esc(tl("Rating history")) +
          '</summary><table><thead><tr><th>' + esc(tl("Month")) + '</th><th>' +
          esc(tl("Age")) + '</th><th>' + esc(tl("Starting rating")) + '</th><th>' +
          esc(tl("Current rating")) + '</th><th>' +
          esc(tl("Rating gained this month")) + "</th><th>" + esc(tl("Successful rolls")) +
          "</th></tr></thead><tbody>" + historyRows +
          "</tbody></table></details>"
        : "";
      var starterWage = Number(data.academyStarterWage);
      if (!Number.isFinite(starterWage)) starterWage = 200;
      var subWage = Number(data.academySubWage);
      if (!Number.isFinite(subWage)) subWage = 100;
      var wageRoom = Number(data.weeklyWageRoom);
      var canContract = data.rosterSpace > 0 && data.weeklyWageRoom != null &&
        Number.isFinite(wageRoom) && wageRoom >= 0;
      var canSignStarter = canContract && wageRoom >= starterWage;
      var canSignSub = canContract && wageRoom >= subWage;
      var actionsHtml;
      if (renamingProspectId === Number(prospect.id)) {
        actionsHtml = '<div class="ya-prospect-actions ya-rename-form">' +
          '<input type="text" class="ya-rename-input" data-ya-rename-input maxlength="24" value="' +
          esc(prospect.name) + '" aria-label="' + esc(tl("Player name")) + '" />' +
          '<div class="ya-rename-buttons">' +
          '<button type="button" class="btn primary sm" data-ya-action="rename-save" data-academy-prospect="' +
          esc(prospect.id) + '">' + esc(tl("Save name")) + "</button>" +
          '<button type="button" class="btn sm" data-ya-action="rename-cancel">' +
          esc(tl("Cancel")) + "</button></div></div>";
      } else {
        actionsHtml = '<div class="ya-prospect-actions">' +
          '<button type="button" class="btn primary sm" data-ya-action="contract" data-academy-prospect="' +
          esc(prospect.id) + '" data-ya-role="starter"' + (canSignStarter ? "" : " disabled") + ">" +
          esc(tl("Sign as starter (2 years, {wage}/week)", { wage: money(starterWage) })) +
          '</button><button type="button" class="btn sm" data-ya-action="contract" data-academy-prospect="' +
          esc(prospect.id) + '" data-ya-role="sub"' + (canSignSub ? "" : " disabled") + ">" +
          esc(tl("Sign as sub (2 years, {wage}/week)", { wage: money(subWage) })) +
          '</button><button type="button" class="btn sm" data-ya-action="remove" data-academy-prospect="' +
          esc(prospect.id) + '">' + esc(tl("Remove")) + "</button></div>";
      }
      var renameLink = renamingProspectId === Number(prospect.id) ? "" :
        '<button type="button" class="ya-rename-link" data-ya-action="rename" data-academy-prospect="' +
        esc(prospect.id) + '">' + esc(tl("Rename")) + "</button>";
      return '<div class="ya-roster-row"><div><b>' + esc(prospect.name) + renameLink + '</b><span>' +
        esc(tl("Age")) + " " + esc(prospect.age) + " · " + esc(tl("Rating")) + " " + esc(prospect.rating) +
        " · " + esc(tl("Potential")) + " " + esc(potential) + '</span><small>' +
        esc(tl("Region: {region} · Country: {country}", {
          region: prospect.regionName || prospect.region || "?",
          country: prospect.nation || "?"
        })) + "</small><small>" +
        esc(tl("Found by: {scout}", { scout: prospect.scoutName || tl("Unknown scout") })) + "</small><small>" +
        esc(tl("Playstyle: {style}", {
          style: styleProfileLabel(prospect.styleProfile, prospect.style)
        })) + "</small><small>" + esc(tl("Academy roster - no contract")) + "</small>" + historyHtml +
        '</div>' + actionsHtml + '</div>';
    }).join("");
    return academyRows || '<div class="ya-empty">' + esc(tl("No youth players signed yet.")) + "</div>";
  }

  function loanManagementHtml(data) {
    var manager = data.loanManager || { hired: false, capacity: 0, activeCount: 0 };
    var players = (data.players || []).map(function (player) {
      var actions = "";
      var status = tl("Hire a Loan Manager to list this player.");
      if (player.loan) {
        status = player.loan.returnPending
          ? tl("Loan return pending: free a roster or import slot.")
          : tl("On loan at {club}: {n} fixtures remaining.", {
            club: player.loan.hostClubName,
            n: player.loan.fixturesRemaining
          });
        status += " " + tl("Wage split (you/host): {parent}% / {host}%.", {
          parent: player.loan.wageSplit && player.loan.wageSplit.parentPercent,
          host: player.loan.wageSplit && player.loan.wageSplit.hostPercent
        });
        var last = player.loan.lastDevelopment;
        if (last) {
          status += " " + (last.ratingGain > 0
            ? tl("Last series: +{rating} rating.", { rating: Number(last.ratingGain).toFixed(2) })
            : tl("Last series: no rating gain."));
        }
        actions = '<button type="button" class="btn sm" data-ya-action="loan-recall" data-loan="' +
          esc(player.loan.id) + '">' + esc(tl("Recall player")) + "</button>";
      } else if (player.loanListed) {
        status = tl("Listed for loan; offers arrive during transfer windows.");
        actions = '<button type="button" class="btn sm" data-ya-action="loan-unlist" data-player="' +
          esc(player.id) + '">' + esc(tl("Remove from loan list")) + "</button>";
      } else if (manager.hired && player.eligible !== false) {
        status = tl("Signed Youth Academy prospect.");
        actions = '<button type="button" class="btn primary sm" data-ya-action="loan-list" data-player="' +
          esc(player.id) + '">' + esc(tl("List for loan")) + "</button>";
      } else if (manager.hired) {
        status = tl("Cannot be loaned with one or fewer contract seasons.");
      }
      var loanDetails = player.loan
        ? '<small>' + esc(tl("Region: {region}", { region: player.loan.hostRegion || "?" })) +
          " · " + esc(tl("Playstyle: {style}", {
            style: styleProfileLabel(player.styleProfile, player.style)
          })) + "</small>"
        : "";
      return '<div class="ya-loan-row"><div><b>' + esc(player.name) + '</b><span>' +
        esc(tl("Age")) + " " + esc(player.age) + " · " + esc(tl("Rating")) + " " +
        esc(player.rating) + " · " + esc(tl("Potential")) + " " + esc(player.potential) +
        '</span><small>' + esc(status) + "</small>" + loanDetails +
        '</div><div class="ya-prospect-actions">' +
        actions + "</div></div>";
    }).join("");
    var offers = (data.loanOffers || []).map(function (offer) {
      var canAccept = manager.hired && manager.activeCount < manager.capacity;
      return '<div class="ya-loan-row"><div><b>' + esc(offer.playerName) + " · " +
        esc(offer.clubName) + '</b><span>' + esc(tl("Region: {region}", { region: offer.region })) +
        " · " + esc(tl("Loan length: {n} fixtures", { n: offer.fixtures })) +
        " · " + esc(tl("Wage split (you/host): {parent}% / {host}%.", {
          parent: offer.wageSplit && offer.wageSplit.parentPercent,
          host: offer.wageSplit && offer.wageSplit.hostPercent
        })) +
        '</span></div><div class="ya-prospect-actions"><button type="button" class="btn primary sm" data-ya-action="loan-accept" data-loan-offer="' +
        esc(offer.id) + '"' + (canAccept ? "" : " disabled") + ">" +
        esc(tl("Accept")) + '</button><button type="button" class="btn sm" data-ya-action="loan-decline" data-loan-offer="' +
        esc(offer.id) + '">' + esc(tl("Decline")) + "</button></div></div>";
    }).join("");
    var managerStatus = manager.hired
      ? tl("Shared Loan Manager capacity: {active}/{capacity} youth and non-youth loans.", {
        active: manager.activeCount, capacity: manager.capacity
      })
      : tl("Hire a Loan Manager in Staff Rework to unlock youth loans.");
    return '<section class="ya-loan-management"><h3>' + esc(tl("Youth loans")) +
      '</h3><p class="ya-roster-note">' + esc(managerStatus) + " " +
      esc(tl("New offers are 10-50 fixtures in steps of 5, capped to the host club's best-case fixtures remaining this season. Active loans are recalled seven days before the next season. Each completed host-club fixture counts, whether or not the player appears.")) +
      " " + esc(tl("Youth-loan development odds after a host-club win/loss: Tier I 30%/15%, Tier II 40%/20%, Tier III 50%/25%. Each successful roll adds +0.05 rating; appearances do not affect development.")) +
      '</p><div class="ya-loan-roster">' + (players.length ? players : '<div class="ya-empty">' +
        esc(tl("No signed Youth Academy players are available for loan.")) + "</div>") +
      '</div><h4>' + esc(tl("Incoming loan offers")) + '</h4><div class="ya-loan-offers">' +
      (offers.length ? offers : '<div class="ya-empty">' + esc(tl("No loan offers are available.")) + "</div>") +
      "</div></section>";
  }

  function squadAcademyTile(data) {
    var unlocked = data.tier > 0;
    var description = unlocked
      ? tl("Open scouting, reports, and your youth roster.")
      : tl("Not built yet. Click to build it for {money}.", { money: money(data.initialCost) });
    var action = unlocked ? "ya-youth-academy-open" : "ya-youth-academy-build";
    var dataAttributes = unlocked
      ? ' data-ya-squad-open aria-expanded="' + (academyPanelOpen ? "true" : "false") + '"'
      : " data-ya-squad-build";
    if (typeof tileHtml === "function") {
      return tileHtml({
        title: tl("Youth Academy"),
        desc: description,
        icon: "&#127891;",
        action: action,
        data: dataAttributes,
        cls: "tall ya-squad-academy-entry"
      });
    }
    return '<button type="button" class="ya-squad-academy-entry" ' +
      (unlocked ? 'data-ya-squad-open aria-expanded="' + (academyPanelOpen ? "true" : "false") + '"'
        : "data-ya-squad-build") + ">" + esc(tl("Youth Academy")) +
      "<small>" + esc(description) + "</small></button>";
  }

  function specName(spec) {
    return tl(spec.name);
  }

  function specEffectText(id, values, rank) {
    var value = values && values[rank - 1];
    if (id === "training_ground") {
      return tl("+{n} percentage points weekly growth chance for every enrolled prospect.", { n: value });
    }
    if (id === "performance_lab") {
      return tl("+{n} rating on every successful growth roll.", { n: (Number(value) / 100).toFixed(2) });
    }
    if (id === "second_chance") {
      return tl("A failed growth roll has a {n}% chance of one retry.", { n: Math.round(Number(value) * 100) });
    }
    if (id === "residence") {
      return tl("+{n} Academy places in total.", { n: value });
    }
    if (id === "open_trials") {
      var range = Array.isArray(value) ? value : [1, 2];
      return rank === 1
        ? tl("Once a season, run a free home trial: {a}-{b} prospects with Tier I scouting odds.", { a: range[0], b: range[1] })
        : tl("Once a season, run a free home trial ({a}-{b} prospects, Tier II odds), plus one paid overseas trial.", { a: range[0], b: range[1] });
    }
    return "";
  }

  function specCardHtml(spec, data, mode) {
    var current = data.spec && data.spec.id === spec.id ? data.spec : null;
    var rank = current ? current.rank : 1;
    var html = '<article class="ya-spec-card' + (current ? " ya-spec-current" : "") + '"><h4>' + esc(specName(spec)) +
      (current ? ' <span class="ya-spec-rank">' + esc(tl("Rank {n}", { n: rank === 2 ? "II" : "I" })) + "</span>" : "") + "</h4>";
    if (current) {
      html += "<p>" + esc(specEffectText(spec.id, spec.values, rank)) + "</p>";
      if (rank === 1) {
        html += '<p class="ya-spec-next">' + esc(tl("Rank II: {effect}", { effect: specEffectText(spec.id, spec.values, 2) })) + "</p>";
        var canUpgrade = data.tier >= data.specUpgradeTier && !data.rentSuspended;
        html += '<button type="button" class="btn sm" data-ya-spec-upgrade' + (canUpgrade ? "" : " disabled") + ">" +
          esc(data.tier >= data.specUpgradeTier
            ? tl("Upgrade to Rank II for {money}", { money: money(spec.costs[1]) })
            : tl("Rank II unlocks at Level {n} ({money})", { n: data.specUpgradeTier, money: money(spec.costs[1]) })) + "</button>";
      } else {
        html += '<small class="ya-spec-maxed">' + esc(tl("Maximum rank reached.")) + "</small>";
      }
      return html + "</article>";
    }
    html += "<p>" + esc(tl("Rank I: {effect}", { effect: specEffectText(spec.id, spec.values, 1) })) + "</p>" +
      '<p class="ya-spec-next">' + esc(tl("Rank II: {effect}", { effect: specEffectText(spec.id, spec.values, 2) })) + "</p>" +
      "<small>" + esc(tl("Rank I {a} · Rank II upgrade {b}", { a: money(spec.costs[0]), b: money(spec.costs[1]) })) + "</small>";
    if (mode === "pick") {
      html += '<button type="button" class="btn sm" data-ya-spec-pick="' + esc(spec.id) + '"' +
        (data.rentSuspended ? " disabled" : "") + ">" + esc(tl("Choose")) + "</button>";
    }
    return html + "</article>";
  }

  function openTrialsHtml(data) {
    if (!data.spec || data.spec.id !== "open_trials") return "";
    var trials = data.openTrials || { used: [], regions: [], abroadCost: 0 };
    var homeUsed = trials.used.indexOf("home") >= 0;
    var abroadUsed = trials.used.indexOf("abroad") >= 0;
    var styles = (data.styles || []).map(function (style) {
      return '<option value="' + esc(style.id) + '">' + esc(styleLabel(style.id)) + "</option>";
    }).join("");
    var html = '<div class="ya-trials"><h4>' + esc(tl("Open Trials")) + '</h4>' +
      '<label class="ya-trial-style">' + esc(tl("Playstyle")) + '<select data-ya-trial-style>' + styles + "</select></label>" +
      '<div class="ya-trial-row"><div class="ya-trial-text"><b>' + esc(tl("Home trial")) + "</b><small>" +
      esc(tl("Free · once per season · prospects from your own region")) + '</small></div><span aria-hidden="true"></span>' +
      '<button type="button" class="btn primary" data-ya-trials-run="home"' +
      (homeUsed || data.rentSuspended ? " disabled" : "") + ">" +
      esc(homeUsed ? tl("Already run this season") : tl("Run home trial")) + "</button></div>";
    if (data.spec.rank >= 2) {
      var regionList = trials.regions || [];
      var regions = regionList.map(function (region) {
        return '<option value="' + esc(region.id) + '">' + esc(region.name) + "</option>";
      }).join("");
      var cantAfford = Number(data.budget) < Number(trials.abroadCost);
      html += '<div class="ya-trial-row"><div class="ya-trial-text"><b>' + esc(tl("Overseas trial")) + "</b><small>" +
        esc(tl("Once per season · scouts a region other than your own")) + "</small></div>" +
        "<label>" + esc(tl("Destination region")) + '<select data-ya-trial-region>' + regions + "</select></label>" +
        '<button type="button" class="btn primary" data-ya-trials-run="abroad"' +
        (abroadUsed || cantAfford || !regionList.length || data.rentSuspended ? " disabled" : "") + ">" +
        esc(abroadUsed ? tl("Already run this season") : tl("Run overseas trial for {money}", { money: money(trials.abroadCost) })) +
        "</button></div>";
    }
    return html + "</div>";
  }

  function specSectionHtml(data) {
    var specs = Array.isArray(data.specs) ? data.specs : [];
    if (!specs.length) return "";
    var html = '<section class="ya-specs"><h3>' + esc(tl("Specialisation")) + "</h3>";
    if (data.spec) {
      var current = specs.find(function (spec) { return spec.id === data.spec.id; });
      html += "<p>" + esc(tl("Your Academy's specialisation.")) + '</p><div class="ya-spec-grid">' +
        (current ? specCardHtml(current, data, "current") : "") + "</div>" + openTrialsHtml(data) + specSwitchHtml(data);
    } else {
      var unlocked = data.tier >= data.specUnlockTier;
      html += "<p>" + esc(unlocked
        ? tl("Choose one specialisation. You can switch later for a fee, once per season; Rank II becomes available at Level {n}.", { n: data.specUpgradeTier })
        : tl("Specialisations unlock at Academy Level {n}. You will be able to choose one specialisation.", { n: data.specUnlockTier })) +
        '</p><div class="ya-spec-grid">' + specs.map(function (spec) {
          return specCardHtml(spec, data, unlocked ? "pick" : "preview");
        }).join("") + "</div>";
    }
    return html + "</section>";
  }

  function specSwitchBlockReason(data) {
    if (data.specSwitchedThisSeason) {
      return tl("You have already changed your specialisation this season. You can change it again when the next season starts.");
    }
    if (data.rentSuspended) return tl("Switching is blocked while the Academy is suspended for unpaid rent.");
    if (Number(data.specSwitchBlockedPlaces) > 0) {
      return tl("Free up {n} Academy places before switching away from Residence.", { n: data.specSwitchBlockedPlaces });
    }
    return "";
  }

  function specSwitchHtml(data) {
    var specs = Array.isArray(data.specs) ? data.specs : [];
    if (!data.spec || data.tier < data.specUnlockTier) return "";
    var cost = Number(data.specSwitchCost) || 0;
    var reason = specSwitchBlockReason(data);
    var cards = specs.filter(function (spec) { return spec.id !== data.spec.id; }).map(function (spec) {
      return '<article class="ya-spec-card"><h4>' + esc(specName(spec)) + "</h4><p>" +
        esc(tl("Rank I: {effect}", { effect: specEffectText(spec.id, spec.values, 1) })) +
        '</p><button type="button" class="btn sm" data-ya-spec-switch="' + esc(spec.id) + '"' +
        (reason ? " disabled" : "") + ">" + esc(tl("Switch for {money}", { money: money(cost) })) + "</button></article>";
    }).join("");
    return '<details class="ya-spec-switch"><summary>' + esc(tl("Change specialisation")) + "</summary><p>" +
      esc(tl("Switching costs {money} and can be done once per season. The new specialisation starts at Rank I; ranks bought for the old one are not refunded.", { money: money(cost) })) +
      "</p>" + (reason ? '<p class="ya-spec-blocked">' + esc(reason) + "</p>" : "") +
      '<div class="ya-spec-grid">' + cards + "</div></details>";
  }

  function specPromptHtml(data, mode) {
    var switching = String(mode).indexOf("spec-switch:") === 0;
    var upgrade = mode === "spec-upgrade";
    var id = upgrade ? (data.spec && data.spec.id) : switching ? String(mode).slice(12) : String(mode).slice(5);
    var spec = (data.specs || []).find(function (item) { return item.id === id; });
    if (!spec) return "";
    if (switching ? (!data.spec || data.spec.id === id || data.tier < data.specUnlockTier)
      : upgrade ? (!data.spec || data.spec.rank >= 2 || data.tier < data.specUpgradeTier)
      : (data.spec || data.tier < data.specUnlockTier)) return "";
    var rank = upgrade ? 2 : 1;
    var cost = Number(switching ? data.specSwitchCost : spec.costs[rank - 1]) || 0;
    var budget = Number(data.budget) || 0;
    var reason = switching ? specSwitchBlockReason(data) : "";
    var affordable = budget >= cost && !data.rentSuspended && !reason;
    var currentSpec = switching ? (data.specs || []).find(function (item) { return item.id === data.spec.id; }) : null;
    var row = function (label, value) {
      return '<div class="ya-modal-row"><span>' + esc(label) + "</span><b>" + esc(value) + "</b></div>";
    };
    var rows = row(tl("Cost"), money(cost));
    if (switching) {
      rows += row(tl("Current"), currentSpec ? specName(currentSpec) + " · " + tl("Rank {n}", { n: data.spec.rank === 2 ? "II" : "I" }) : "") +
        row(tl("New"), specName(spec) + " · " + tl("Rank {n}", { n: "I" }));
    }
    rows += row(tl("Effect"), specEffectText(spec.id, spec.values, rank)) + row(tl("Club budget"), money(budget));
    if (affordable) rows += row(tl("Budget after purchase"), money(budget - cost));
    var notes = '<p class="ya-modal-note">' + esc(switching
      ? tl("The new specialisation starts at Rank I. Ranks you bought for {name} are lost and not refunded. You can switch once per season. Specialisation fees do not change your monthly rent.", { name: currentSpec ? specName(currentSpec) : "" })
      : upgrade
        ? tl("Specialisation fees do not change your monthly rent.")
        : tl("Fees are not refunded. You can switch specialisation later for {money} (once per season). Specialisation fees do not change your monthly rent.", { money: money(data.specSwitchCost) })) + "</p>";
    if (reason) notes += '<p class="ya-modal-note ya-spec-blocked">' + esc(reason) + "</p>";
    if (Number(data.engineerDiscount) > 0) {
      notes += '<p class="ya-modal-note">' + esc(tl("The Engineer discount is already included in these prices.")) + "</p>";
    }
    var label = affordable
      ? tl(switching ? "Switch for {money}" : upgrade ? "Upgrade for {money}" : "Choose for {money}", { money: money(cost) })
      : (reason ? tl("Switching unavailable") : tl("Not enough money ({money})", { money: money(cost) }));
    return '<div class="ya-modal-back" data-ya-modal-back><div class="ya-modal" role="dialog" aria-modal="true"><h3>' +
      esc(switching ? tl("Switch to {name}?", { name: specName(spec) })
        : upgrade ? tl("Upgrade {name} to Rank II?", { name: specName(spec) }) : tl("Choose {name}?", { name: specName(spec) })) +
      '</h3><div class="ya-modal-rows">' + rows + "</div>" + notes +
      '<div class="ya-modal-actions"><button type="button" class="btn" data-ya-modal-cancel>' + esc(tl("Cancel")) +
      '</button><button type="button" class="fac-buy" data-ya-modal-confirm' + (affordable ? "" : " disabled") + ">" +
      esc(label) + "</button></div></div></div>";
  }

  function academyManagementPanel() {
    var data = academy();
    if (!data || !data.tier || !academyPanelOpen) return "";
    var availableScouts = (data.scouts || []).filter(function (scout) {
      return !scout.assigned && !scout.busy;
    });
    if (!availableScouts.some(function (scout) { return String(scout.id) === selectedScoutId; })) {
      selectedScoutId = "";
    }
    var styles = data.styles.map(function (style) {
      return '<option value="' + esc(style.id) + '">' + esc(styleLabel(style.id)) + "</option>";
    }).join("");
    var scoutOptions = '<option value="">' + esc(tl("Select a hired Scout")) + "</option>" +
      availableScouts.map(function (scout) {
        var tier = ({ bad: "I", mid: "II", best: "III" })[scout.tier] || "?";
        var specialism = scout.specialism
          ? " - " + tl("Specialty: {region}", { region: scoutSpecialismLabel(scout.specialism) })
          : "";
        return '<option value="' + esc(scout.id) + '"' +
          (String(scout.id) === selectedScoutId ? " selected" : "") + ">" + esc(scout.name) + " · " +
          esc(tl("Scout tier: {tier}", { tier: tier })) + specialism + "</option>";
      }).join("");
    var scoutMessage = !data.staffReworkEnabled
      ? tl("Enable Staff Rework and hire a Scout to start a search.")
      : !data.scouts.length
        ? tl("Hire a Scout in Staff Rework to start a search.")
        : !availableScouts.length
          ? tl("All hired Scouts are assigned or busy.")
          : "";
    var reviewableReports = data.reports.map(function (report) {
      var prospects = (report.prospects || []).filter(function (prospect) {
        return prospect.status === "available";
      });
      return Object.assign({}, report, { prospects: prospects });
    }).filter(function (report) { return report.prospects.length > 0; });
    var visibleReports = reportScoutFilter === "all" ? reviewableReports : reviewableReports.filter(function (report) {
      return String(report.assignmentId == null ? "" : report.assignmentId) === reportScoutFilter;
    });
    var reports = visibleReports.length
      ? visibleReports.map(function (report) { return reportHtml(report, data); }).join("")
      : '<div class="ya-empty">' + esc(data.reports.length
        ? tl("No prospects to review.")
        : tl("No reports yet. Reports are sent only when a scouting search is completed.")) + "</div>";
    var countryIsValid = data.countries.some(function (country) {
      return country.name === selectedCountry;
    });
    var costPreview = scoutSearchCostText(data);
    var starterWage = Number(data.academyStarterWage);
    if (!Number.isFinite(starterWage)) starterWage = 200;
    var subWage = Number(data.academySubWage);
    if (!Number.isFinite(subWage)) subWage = 100;
    var wageRoom = data.weeklyWageRoom != null && Number.isFinite(Number(data.weeklyWageRoom))
      ? money(data.weeklyWageRoom)
      : tl("Unavailable");
    var panel = '<section class="ya-transfer"><header class="ya-header"><div><h2>' + esc(tl("Youth Academy")) +
      '</h2><p>' + esc(tl("Scout searches last 2, 4, or 6 months. Duration determines prospect quantity; Scout tier affects prospect quality and estimate accuracy. Reports arrive only when a search is complete.")) +
      '</p></div><div class="ya-academy-meta"><span class="ya-capacity">' + esc(tl("{n} of {max} academy places used", {
        n: data.placesUsed, max: data.capacity
      })) + '</span><small class="ya-monthly-rent">' + esc(tl("Monthly academy rent: {money}", {
        money: money(data.monthlyRent)
      })) + "</small>" +
      (data.tier < 10
        ? '<button type="button" class="btn sm ya-upgrade-btn" data-ya-squad-upgrade' +
          (data.rentSuspended ? " disabled" : "") + ">" +
          esc(tl("Upgrade to Level {n}", { n: data.tier + 1 })) + "</button>"
        : "") + "</div></header>" +
      (data.rentSuspended
        ? '<div class="ya-notice">' + esc(tl("The Youth Academy is suspended: Academy rent has been unpaid for {n} months ({money} owed). Prospect development, new searches and upgrades resume once it is paid (Staff > Pay now).", {
          n: data.rentMissedMonths, money: money(data.rentArrears)
        })) + "</div>"
        : "") + specSectionHtml(data) + academyLevelBenefitsHtml(data) +
      '<div class="ya-assign-form"><div class="ya-assign-fields"><label class="ya-country-picker">' + esc(tl("Search countries")) +
      '<input type="search" data-ya-country autocomplete="off" value="' + esc(countrySearchText) +
      '" placeholder="' + esc(tl("Type a country name")) + '"><div class="ya-country-list" data-ya-country-list role="listbox">' +
      countryOptions(data, countrySearchText) + '</div><small data-ya-country-region>' +
      esc(selectedCountry
        ? tl("Scout region: {region}", {
          region: (data.countries.find(function (item) { return item.name === selectedCountry; }) || {}).regionName || ""
        })
        : tl("Choose a country to see its scouting region.")) +
      '</small></label><label>' + esc(tl("Scouting duration")) +
      '<select data-ya-duration><option value="2"' + (selectedDurationMonths === 2 ? " selected" : "") +
      '>' + esc(tl("2 months (0-1 prospects)")) +
      '</option><option value="4"' + (selectedDurationMonths === 4 ? " selected" : "") +
      '>' + esc(tl("4 months (1-2 prospects)")) +
      '</option><option value="6"' + (selectedDurationMonths === 6 ? " selected" : "") +
      '>' + esc(tl("6 months (1-3 prospects)")) +
      '</option></select><small class="ya-scout-cost" data-ya-scout-cost>' + esc(costPreview) +
      '</small></label><label>' + esc(tl("Playstyle")) + '<select data-ya-style>' + styles +
      '</select></label><label>' + esc(tl("Hired Scout")) + '<select data-ya-scout>' + scoutOptions +
      '</select></label><button type="button" class="btn primary" data-ya-action="assign"' +
      (countryIsValid && selectedScoutId ? "" : " disabled") + ">" +
      esc(tl("Assign scout")) + "</button>" +
      (function () {
        var contractWarning = scoutContractWarningText(data, selectedScoutId, selectedDurationMonths);
        return '<small class="ya-scout-message ya-scout-contract-warning" data-ya-scout-contract-warning' +
          (contractWarning ? "" : " hidden") + ">" + esc(contractWarning) + "</small>";
      })() + (scoutMessage
        ? '<small class="ya-scout-message">' + esc(scoutMessage) + "</small>"
        : "") + '<small class="ya-scout-message">' +
      esc(tl("The search fee is paid upfront and is not refunded if canceled. Canceling early produces no report.")) +
      '</small></div><aside class="ya-assign-preview"><b>' + esc(tl("Prospect quality")) + "</b>" +
      '<span class="ya-odds-sublabel">' + esc(tl("Standard / Promising / Prodigy")) + "</span>" +
      (function () {
        var oddsText = scoutOddsHeadlineText(data, selectedScoutId);
        var modifiersText = scoutOddsModifiersText(data, selectedScoutId);
        var specText = scoutSpecialismLiveText(data, selectedScoutId);
        return '<small class="ya-odds-fallback" data-ya-scout-odds-fallback' +
          (oddsText ? " hidden" : "") + ">" + esc(tl("Select a scout to see the quality odds for this search.")) + "</small>" +
          '<small class="ya-odds-line" data-ya-scout-odds' + (oddsText ? "" : " hidden") + ">" + esc(oddsText) + "</small>" +
          '<small class="ya-odds-modifiers" data-ya-scout-odds-modifiers' +
          (modifiersText ? "" : " hidden") + ">" + esc(modifiersText) + "</small>" +
          '<small class="ya-scout-specialism" data-ya-scout-specialism' +
          (specText ? "" : " hidden") + ">" + esc(specText) + "</small>";
      })() + "</aside></div>" +
'<div class="ya-columns"><div><h3>' + esc(tl("Assigned scouts")) + '</h3><div class="ya-assignments">' +
      assignmentHtml(data) + '</div><h3>' + esc(tl("Academy roster ({n}/{max})", {
        n: data.placesUsed, max: data.capacity
      })) + '</h3><p class="ya-roster-note">' +
      esc(tl("Academy prospects develop weekly without a Coach. A Youth Development Coach adds age-banded chance and rating gain.")) +
        '</p><p class="ya-roster-note">' +
        esc(tl("Signing an Academy prospect adds {starter}/week as a starter or {sub}/week as a sub; remaining wage budget room: {room}.", {
          starter: money(starterWage), sub: money(subWage), room: wageRoom
        })) + '</p><div class="ya-roster">' +
      rosterHtml(data) + '</div></div><div><header class="ya-reports-header"><h3>' + esc(tl("Scouting reports")) +
      '</h3><label>' + esc(tl("Filter reports by scout")) + '<select data-ya-report-filter>' +
      reportFilterOptions(data) + '</select></label></header><div class="ya-reports">' + reports + "</div></div></div>";
    if (data.placesUsed >= data.capacity) panel += '<div class="ya-notice">' + esc(tl("Academy capacity reached. Upgrade the facility to sign more players.")) + "</div>";
    if (!data.rosterSpace) panel += '<div class="ya-notice">' + esc(tl("The club's normal roster is full.")) + "</div>";
    if (data.weeklyWageRoom == null || !Number.isFinite(Number(data.weeklyWageRoom))) {
      panel += '<div class="ya-notice">' + esc(tl("Club wage budget could not be verified; signing is disabled.")) + "</div>";
    } else if (Number(data.weeklyWageRoom) < 0 || Number(data.weeklyWageRoom) < subWage) {
      panel += '<div class="ya-notice">' + esc(tl("Not enough weekly wage budget room for either contract option.")) + "</div>";
    }
    return panel + "</section>";
  }

  function addSquadAcademyTile(html, data) {
    var tileRange = findDivContent(html, '<div class="fifa-tiles">');
    var tile = squadAcademyTile(data);
    if (!tileRange) {
      console.error("[hub+] youth academy could not find the Squad tile row");
      return html + tile;
    }
    return html.slice(0, tileRange.end) + tile + html.slice(tileRange.end);
  }

  function addSquadLoanButtons(html) {
    var data = academy();
    if (!data) return html;
    var players = data.players || [];
    var canListPlayers = !!(data.loanManager && data.loanManager.hired);
    var openings = /<(div|tr|li)\b[^>]*>/gi;
    var edits = [];
    var visibleLoanedPlayers = {};
    var opening;
    while ((opening = openings.exec(html))) {
      var tag = opening[1].toLowerCase();
      var attributes = opening[0];
      var action = attributes.match(/\bdata-action\s*=\s*(["'])player-detail\1/i);
      var playerId = attributes.match(/\bdata-pid\s*=\s*(["'])(\d+)\1/i);
      if (!playerId) continue;
      var player = players.find(function (item) {
        return item && String(item.id) === playerId[2];
      });
      if (!player) continue;

      if (player.loan) {
        visibleLoanedPlayers[String(player.id)] = true;
        var disabledOpening = attributes
          .replace(/\sdata-action\s*=\s*(["'])player-detail\1/i, "")
          .replace(/\saria-disabled\s*=\s*(["'])[^"']*\1/i, "")
          .replace(/\stabindex\s*=\s*(["'])[^"']*\1/i, "");
        if (/\bclass\s*=\s*(["'])[^"']*\1/i.test(disabledOpening)) {
          disabledOpening = disabledOpening.replace(/\bclass\s*=\s*(["'])(.*?)\1/i, function (_match, quote, classNames) {
            return 'class=' + quote + classNames + " ya-squad-loaned-player" + quote;
          });
        } else {
          disabledOpening = disabledOpening.replace(/>$/, ' class="ya-squad-loaned-player">');
        }
        disabledOpening = disabledOpening.replace(/>$/, ' aria-disabled="true" tabindex="-1">');
        edits.push({ index: opening.index, length: attributes.length, html: disabledOpening });

        var remaining = Math.max(0, Number(player.loan.fixturesRemaining) || 0);
        var status = esc(tl("On Loan")) + " · " +
          esc(tl("{n} fixtures remaining", { n: remaining }));
        var statusHtml = tag === "tr"
          ? '<td class="ya-squad-loan-status">' + status + "</td>"
          : '<span class="ya-squad-loan-status">' + status + "</span>";
        var tags = new RegExp("</?" + tag + "\\b[^>]*>", "gi");
        tags.lastIndex = opening.index + attributes.length;
        var depth = 1;
        var closing;
        while ((closing = tags.exec(html))) {
          if (closing[0].slice(0, 2) === "</") depth--;
          else if (!/\/>$/.test(closing[0])) depth++;
          if (depth === 0) {
            edits.push({ index: closing.index, length: 0, html: statusHtml });
            break;
          }
        }
        continue;
      }
      if (!canListPlayers || !action || player.eligible === false) continue;

      var buttonAction = player.loanListed ? "loan-unlist" : "loan-list";
      var buttonLabel = player.loanListed ? "Remove from loan list" : "Add to Loan List";
      var button = '<button type="button" class="btn ghost sm" data-ya-action="' +
        buttonAction + '" data-player="' + esc(player.id) + '">' +
        esc(tl(buttonLabel)) + "</button>";
      var tags = new RegExp("</?" + tag + "\\b[^>]*>", "gi");
      tags.lastIndex = opening.index + opening[0].length;
      var depth = 1;
      var closing;
      while ((closing = tags.exec(html))) {
        if (closing[0].slice(0, 2) === "</") depth--;
        else if (!/\/>$/.test(closing[0])) depth++;
        if (depth === 0) {
          edits.push({
            index: closing.index,
            length: 0,
            html: tag === "tr" ? '<td class="ya-loan-cell">' + button + "</td>"
              : '<div class="ya-squad-loan-action">' + button + "</div>"
          });
          break;
        }
      }
    }
    for (var index = edits.length - 1; index >= 0; index--) {
      var edit = edits[index];
      html = html.slice(0, edit.index) + edit.html + html.slice(edit.index + edit.length);
    }

    var missingLoanedPlayers = players.filter(function (player) {
      return player && player.loan && !visibleLoanedPlayers[String(player.id)];
    });
    if (missingLoanedPlayers.length) {
      var loanRows = missingLoanedPlayers.map(function (player) {
        var remaining = Math.max(0, Number(player.loan.fixturesRemaining) || 0);
        return '<div class="ya-squad-loaned-player" data-ya-loaned-player="' + esc(player.id) +
          '" aria-disabled="true" tabindex="-1"><span class="ya-squad-loaned-name">' +
          esc(player.name) + '</span><span class="ya-squad-loan-status">' + esc(tl("On Loan")) +
          " · " + esc(tl("{n} fixtures remaining", { n: remaining })) + "</span></div>";
      }).join("");
      html += '<section class="ya-squad-loaned-list"><h3>' + esc(tl("Players On Loan")) +
        "</h3>" + loanRows + "</section>";
    }
    return html;
  }

  function renderPreservingScroll() {
    var scrollingElement = document.scrollingElement;
    var canScrollWindow = typeof window !== "undefined" &&
      typeof window.scrollTo === "function";
    var windowLeft = canScrollWindow ? window.scrollX || window.pageXOffset || 0 : 0;
    var windowTop = canScrollWindow ? window.scrollY || window.pageYOffset || 0 : 0;
    var scrollPositions = [];
    [".ya-transfer-page", ".ya-squad-page", ".ya-reports"].forEach(function (selector) {
      var element = document.querySelector(selector);
      if (element && (element.scrollTop || element.scrollLeft)) {
        scrollPositions.push({
          selector: selector,
          left: element.scrollLeft,
          top: element.scrollTop
        });
      }
    });
    if (scrollingElement && (scrollingElement.scrollTop || scrollingElement.scrollLeft)) {
      scrollPositions.push({
        element: scrollingElement,
        left: scrollingElement.scrollLeft,
        top: scrollingElement.scrollTop
      });
    }
    render();
    scrollPositions.forEach(function (position) {
      var element = position.selector
        ? document.querySelector(position.selector) : position.element;
      if (!element) return;
      element.scrollLeft = position.left;
      element.scrollTop = position.top;
    });
    if (canScrollWindow) window.scrollTo(windowLeft, windowTop);
    if (typeof window !== "undefined" &&
        typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(function () {
        scrollPositions.forEach(function (position) {
          var element = position.selector
            ? document.querySelector(position.selector) : position.element;
          if (!element) return;
          element.scrollLeft = position.left;
          element.scrollTop = position.top;
        });
        if (canScrollWindow) window.scrollTo(windowLeft, windowTop);
      });
    }
  }

  function renderSquadAcademyView() {
    render();
    var page = document.querySelector(".ya-squad-page");
    if (page) page.scrollTop = 0;
  }

  function purchasePromptHtml() {
    var data = academy();
    var mode = purchasePromptMode;
    if (!data || !mode) return "";
    if (mode === "spec-upgrade" || String(mode).indexOf("spec:") === 0 || String(mode).indexOf("spec-switch:") === 0) return specPromptHtml(data, mode);
    var upgrade = mode === "upgrade";
    if (upgrade ? (!data.tier || data.tier >= 10) : data.tier > 0) return "";
    var cost = Number(upgrade ? data.nextUpgradeCost : data.initialCost) || 0;
    var budget = Number(data.budget) || 0;
    var affordable = budget >= cost;
    var benefits = Array.isArray(data.levelBenefits) ? data.levelBenefits : [];
    var next = benefits[upgrade ? data.tier : 0] || null;
    var rent = Number(upgrade ? data.nextMonthlyRent : data.initialMonthlyRent) || 0;
    var places = next ? next.capacity : 2;
    var row = function (label, value) {
      return '<div class="ya-modal-row"><span>' + esc(label) + "</span><b>" + esc(value) + "</b></div>";
    };
    var rows = row(tl("Cost"), money(cost)) +
      row(tl("Youth places"), upgrade ? data.capacity + " → " + places : String(places));
    if (next) {
      rows += row(tl("Academy chance / week"), Number(next.weeklyChancePercent).toFixed(1) + "%");
    }
    rows += row(tl("Monthly rent"), upgrade ? money(data.monthlyRent) + " → " + money(rent) : money(rent));
    rows += row(tl("Club budget"), money(budget));
    if (affordable) rows += row(tl("Budget after purchase"), money(budget - cost));
    var notes = "";
    if (Number(data.engineerDiscount) > 0) {
      notes += '<p class="ya-modal-note">' + esc(tl("The Engineer discount is already included in these prices.")) + "</p>";
    }
    if (!upgrade && data.staffReworkEnabled && !(data.scouts || []).length) {
      notes += '<p class="ya-modal-note">' + esc(tl("Hire a Scout in Staff Rework to start scouting once it is built.")) + "</p>";
    }
    if (upgrade && data.tier + 1 === data.specUnlockTier) {
      notes += '<p class="ya-modal-note">' + esc(tl("Level {n} unlocks one specialisation.", { n: data.specUnlockTier })) + "</p>";
    }
    if (upgrade && data.tier + 1 === data.specUpgradeTier) {
      notes += '<p class="ya-modal-note">' + esc(tl("Level {n} unlocks the Rank II upgrade of your specialisation.", { n: data.specUpgradeTier })) + "</p>";
    }
    var label = affordable
      ? tl(upgrade ? "Upgrade for {money}" : "Build for {money}", { money: money(cost) })
      : tl("Not enough money ({money})", { money: money(cost) });
    return '<div class="ya-modal-back" data-ya-modal-back><div class="ya-modal" role="dialog" aria-modal="true">' +
      "<h3>" + esc(upgrade ? tl("Upgrade the Youth Academy?") : tl("Build the Youth Academy?")) + "</h3><p>" +
      esc(upgrade
        ? tl("Upgrade the Youth Academy to Level {n} for {money}?", { n: data.tier + 1, money: money(cost) })
        : tl("Build a Youth Academy for {money}? You can upgrade it up to Level 10 later.", { money: money(cost) })) +
      '</p><div class="ya-modal-rows">' + rows + "</div>" + notes +
      '<div class="ya-modal-actions"><button type="button" class="btn" data-ya-modal-cancel>' + esc(tl("Cancel")) +
      '</button><button type="button" class="fac-buy" data-ya-modal-confirm' + (affordable ? "" : " disabled") + ">" +
      esc(label) + "</button></div></div></div>";
  }

  function closePurchasePrompt() {
    purchasePromptMode = null;
    pendingAssignConfirm = null;
    var existing = document.querySelector("[data-ya-modal-back]");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function openScoutContractConfirmPrompt(payload, conflict) {
    closePurchasePrompt();
    pendingAssignConfirm = payload;
    var html = '<div class="ya-modal-back" data-ya-modal-back><div class="ya-modal" role="dialog" aria-modal="true">' +
      "<h3>" + esc(tl("Scout contract ends before report")) + "</h3><p>" +
      esc(tl("{name}'s contract ends on {endDate}, before this {months}-month search finishes ({dueDate}).", {
        name: conflict.scout.name,
        endDate: conflict.contractEnd,
        months: payload.durationMonths,
        dueDate: conflict.dueDate
      })) + '</p><div class="ya-modal-rows">' +
      '<div class="ya-modal-row"><span>' + esc(tl("Contract ends")) + "</span><b>" + esc(conflict.contractEnd) + "</b></div>" +
      '<div class="ya-modal-row"><span>' + esc(tl("Report due")) + "</span><b>" + esc(conflict.dueDate) + "</b></div>" +
      '</div><p class="ya-modal-note">' +
      esc(tl("If you do not renew their contract in time, the search will be cancelled with no refund and no report.")) +
      '</p><div class="ya-modal-actions"><button type="button" class="btn" data-ya-modal-cancel>' +
      esc(tl("Cancel")) + '</button><button type="button" class="fac-buy" data-ya-modal-confirm>' +
      esc(tl("Confirm assignment")) + "</button></div></div></div>";
    document.body.insertAdjacentHTML("beforeend", html);
    var confirmButton = document.querySelector("[data-ya-modal-confirm]");
    if (confirmButton && typeof confirmButton.focus === "function") confirmButton.focus();
  }

  function openPurchasePrompt(mode) {
    closePurchasePrompt();
    purchasePromptMode = mode;
    var html = purchasePromptHtml();
    if (!html) {
      purchasePromptMode = null;
      return;
    }
    document.body.insertAdjacentHTML("beforeend", html);
    var confirmButton = document.querySelector("[data-ya-modal-confirm]");
    if (confirmButton && !confirmButton.disabled && typeof confirmButton.focus === "function") confirmButton.focus();
  }

  function confirmPurchasePrompt() {
    if (pendingAssignConfirm) {
      var assignPayload = pendingAssignConfirm;
      closePurchasePrompt();
      runAction(assignPayload);
      return;
    }
    var mode = purchasePromptMode;
    if (!mode) return;
    closePurchasePrompt();
    if (mode === "spec-upgrade") {
      runAction({ op: "spec-upgrade" });
    } else if (String(mode).indexOf("spec-switch:") === 0) {
      runAction({ op: "spec-switch", spec: String(mode).slice(12) });
    } else if (String(mode).indexOf("spec:") === 0) {
      runAction({ op: "spec-choose", spec: String(mode).slice(5) });
    } else {
      runAction({ op: mode }, function () {
        if (mode === "buy") academyPanelOpen = true;
      });
    }
  }

  function runAction(payload, done) {
    hubPlus.call("youth-academy", "academy", payload).then(function (response) {
      if (!response || !response.ok) {
        showToast(tl("Error: {message}", { message: (response && response.error) || tl("Could not complete the Youth Academy action.") }), "error");
        return;
      }
      var result = response.result && response.result.rlc;
      if (!result || !result.ok) {
        showToast(tl("Error: {message}", { message: (result && result.error) || tl("Could not complete the Youth Academy action.") }), "error");
        return;
      }
      if (response.snapshot) S = response.snapshot;
      if (typeof done === "function") done(result);
      if (payload.op === "buy") {
        showToast(tl("Youth Academy built."));
      } else if (payload.op === "upgrade") {
        showToast(tl("Youth Academy upgraded to Level {n}.", { n: result.tier }));
      } else if (payload.op === "spec-choose") {
        showToast(tl("Specialisation chosen: {name}.", { name: tl(((S.youthAcademy && S.youthAcademy.spec) || {}).name || "") }));
      } else if (payload.op === "spec-switch") {
        showToast(tl("Specialisation switched to {name}.", { name: tl(((S.youthAcademy && S.youthAcademy.spec) || {}).name || "") }));
      } else if (payload.op === "spec-upgrade") {
        showToast(tl("Specialisation upgraded to Rank II."));
      } else if (payload.op === "trials") {
        showToast(result.prospects === 1
          ? tl("Open Trials found 1 prospect. Review it in the Academy reports.")
          : tl("Open Trials found {n} prospects. Review them in the Academy reports.", { n: result.prospects }));
      } else if (payload.op === "sign" && result.player) {
        showToast(tl("Youth player signed: {name}.", { name: result.player.name }));
      } else if (payload.op === "rename" && result.name) {
        showToast(tl("Player renamed to {name}.", { name: result.name }));
      } else if (payload.op === "loan-accept" && result.loan) {
        showToast(tl("Loan accepted for {name}.", { name: result.loan.playerName }));
      } else if (payload.op === "loan-recall" && result.playerName) {
        showToast(tl("Loan ended; {name} has returned.", { name: result.playerName }));
      } else if (payload.op === "unassign") {
        showToast(tl("Search canceled; {cost} was not refunded.", {
          cost: money(result.forfeitedCost || 0)
        }));
      }
      renderPreservingScroll();
    }).catch(function (error) {
      showToast(tl("Error: {message}", { message: error.message }), "error");
    });
  }

  // Club Business is optional: when it is installed the Academy also gets a card in its
  // window. It may load after this file, so the hook is retried until the window exists.
  var businessHooked = false;
  function hookClubBusiness() {
    if (businessHooked) return true;
    try {
      if (typeof BIG_LISTS !== "undefined" && BIG_LISTS["rlc-biz"] &&
          typeof BIG_LISTS["rlc-biz"].render === "function") {
        var businessView = BIG_LISTS["rlc-biz"].render;
        BIG_LISTS["rlc-biz"].render = function () {
          return renderBusinessWithAcademy(businessView.apply(this, arguments));
        };
        businessHooked = true;
      }
    } catch (error) {
      console.error("[hub+] youth academy business UI", error);
    }
    return businessHooked;
  }
  hookClubBusiness();
  if (!businessHooked) {
    window.addEventListener("load", hookClubBusiness);
    [250, 1000, 3000, 8000].forEach(function (delay) { setTimeout(hookClubBusiness, delay); });
  }

  try {
    if (typeof transfersHtml === "function") {
      var originalTransfers = transfersHtml;
      transfersHtml = function () {
        var html = originalTransfers.apply(this, arguments);
        var data = academy();
        return '<div class="ya-transfer-page">' + html +
          (data && data.tier ? loanManagementHtml(data) : "") + "</div>";
      };
    } else {
      console.error("[hub+] youth academy could not find the Transfers screen");
    }
  } catch (error) {
    console.error("[hub+] youth academy Transfers UI", error);
  }

  try {
    if (typeof squadHtml === "function") {
      var originalSquad = squadHtml;
      squadHtml = function () {
        hookClubBusiness();
        var data = academy();
        if (data && data.tier && academyPanelOpen) {
          return '<div class="ya-squad-page ya-squad-academy-view"><button type="button" class="btn sm ya-squad-academy-back" data-ya-squad-back>' +
            esc(tl("Back to Squad")) + "</button>" + academyManagementPanel() + "</div>";
        }
        var html = originalSquad.apply(this, arguments);
        if (data) html = addSquadAcademyTile(html, data);
        return '<div class="ya-squad-page">' + addSquadLoanButtons(html) + "</div>";
      };
    } else {
      console.error("[hub+] youth academy could not find the Squad screen");
    }
  } catch (error) {
    console.error("[hub+] youth academy Squad UI", error);
  }

  try {
    var previousMailBody = mailBodyHtml;
    mailBodyHtml = function (message) {
      var developmentReportId = message && message.data && message.data.rlcYouthDevelopmentReport;
      if (developmentReportId != null) {
        var developmentData = academy();
        var developmentReport = developmentData && (developmentData.developmentReports || []).find(function (item) {
          return Number(item.id) === Number(developmentReportId);
        });
        if (developmentReport) {
          var developmentRows = (developmentReport.prospects || []).map(function (prospect) {
            return "<tr><td>" + esc(prospect.name) + "</td><td>" +
              esc(prospect.age == null ? "—" : prospect.age) + "</td><td>" +
              esc((Number(prospect.startingRating) || 0).toFixed(2)) + "</td><td>" +
              esc((Number(prospect.currentRating) || 0).toFixed(2)) + "</td><td>+" +
              esc((Number(prospect.ratingGain) || 0).toFixed(2)) + "</td><td>" +
              esc(successfulRollsLabel(prospect)) + "</td></tr>";
          }).join("");
          return '<div class="ya-mail"><p>' + esc(tl("Monthly Academy roster development for {month}.", {
            month: developmentReport.month
          })) + '</p><table><thead><tr><th>' + esc(tl("Prospect")) + '</th><th>' +
            esc(tl("Age")) + '</th><th>' + esc(tl("Starting rating")) + '</th><th>' +
            esc(tl("Current rating")) + '</th><th>' +
            esc(tl("Rating gained this month")) + "</th><th>" + esc(tl("Successful rolls")) +
            "</th></tr></thead><tbody>" + developmentRows +
            '</tbody></table><p>' + esc(tl("Development is limited to prospects still in the Academy roster.")) +
            "</p></div>";
        }
      }
      var reportId = message && message.data && message.data.rlcYouthReport;
      if (reportId == null) return previousMailBody.apply(this, arguments);
      var data = academy();
      var report = data && data.reports.find(function (item) { return item.id === reportId; });
      if (!report) return previousMailBody.apply(this, arguments);
      var region = (data.regions.find(function (item) { return item.id === report.region; }) || {}).name || report.region;
      var location = report.country ? report.country + " · " + region : region;
      if (!report.prospects.length) {
        var months = Number(report.durationMonths) || 1;
        return '<div class="ya-mail"><p>' + esc(tl("{scout} searched {region} for {duration} but was unable to find any youth prospects (completed {month}).", {
          scout: report.scoutName || tl("Your scout"),
          region: location,
          duration: months + (months === 1 ? " " + tl("month") : " " + tl("months")),
          month: report.month
        })) + "</p><p>" + esc(tl("The search fee is not refunded. Searches of 4 or 6 months always find at least one prospect.")) + "</p></div>";
      }
      var rows = report.prospects.map(function (prospect) {
        return "<tr><td>" + esc(prospect.name) + "</td><td>15</td><td>" + esc(ratingRange(prospect)) +
          "</td><td>" + esc(potentialRange(prospect)) + "</td><td>" +
          esc(styleProfileLabel(prospect.styleProfile, prospect.style)) + "</td></tr>";
      }).join("");
      return '<div class="ya-mail"><p>' + esc(tl("Scout found {n} prospects in {region} after a {duration}-month search (completed {month}).", {
        n: report.prospects.length,
        region: location,
        duration: report.durationMonths || 1,
        month: report.month
      })) + '</p><table><thead><tr><th>' + esc(tl("Prospect")) + '</th><th>' + esc(tl("Age")) +
        '</th><th>' + esc(tl("Rating")) + '</th><th>' + esc(tl("Potential")) +
        '</th><th>' + esc(tl("Playstyle")) + "</th></tr></thead><tbody>" + rows +
        '</tbody></table><p>' + esc(tl("Visit Squad > Youth Academy to review and sign prospects.")) + "</p></div>";
    };
  } catch (error) {
    console.error("[hub+] youth academy scouting mail", error);
  }

  document.addEventListener("click", function (event) {
    var countryChoice = event.target && event.target.closest
      ? event.target.closest("[data-ya-country-option]") : null;
    if (countryChoice) {
      event.preventDefault();
      event.stopPropagation();
      countrySearchText = countryChoice.getAttribute("data-ya-country-option") || "";
      var countryInput = document.querySelector("[data-ya-country]");
      if (countryInput) countryInput.value = countrySearchText;
      updateCountryRegion({ value: countrySearchText });
      return;
    }
    var modalTarget = event.target;
    var modalConfirm = modalTarget && modalTarget.closest ? modalTarget.closest("[data-ya-modal-confirm]") : null;
    if (modalConfirm) {
      event.preventDefault();
      event.stopPropagation();
      if (!modalConfirm.disabled) confirmPurchasePrompt();
      return;
    }
    if (modalTarget && modalTarget.closest && (modalTarget.closest("[data-ya-modal-cancel]") ||
        (modalTarget.hasAttribute && modalTarget.hasAttribute("data-ya-modal-back")))) {
      event.preventDefault();
      event.stopPropagation();
      closePurchasePrompt();
      return;
    }
    if (modalTarget && modalTarget.closest && modalTarget.closest(".ya-modal")) {
      event.stopPropagation();
      return;
    }
    var buildTile = event.target && event.target.closest ? event.target.closest("[data-ya-squad-build]") : null;
    if (buildTile && academy() && !academy().tier) {
      event.preventDefault();
      event.stopPropagation();
      openPurchasePrompt("buy");
      return;
    }
    var specPick = event.target && event.target.closest ? event.target.closest("[data-ya-spec-pick]") : null;
    if (specPick && !specPick.disabled && academy() && academy().tier) {
      event.preventDefault();
      event.stopPropagation();
      openPurchasePrompt("spec:" + specPick.getAttribute("data-ya-spec-pick"));
      return;
    }
    var specSwitch = event.target && event.target.closest ? event.target.closest("[data-ya-spec-switch]") : null;
    if (specSwitch && !specSwitch.disabled && academy() && academy().tier) {
      event.preventDefault();
      event.stopPropagation();
      openPurchasePrompt("spec-switch:" + specSwitch.getAttribute("data-ya-spec-switch"));
      return;
    }
    var specUpgrade = event.target && event.target.closest ? event.target.closest("[data-ya-spec-upgrade]") : null;
    if (specUpgrade && !specUpgrade.disabled && academy() && academy().tier) {
      event.preventDefault();
      event.stopPropagation();
      openPurchasePrompt("spec-upgrade");
      return;
    }
    var trialsRun = event.target && event.target.closest ? event.target.closest("[data-ya-trials-run]") : null;
    if (trialsRun && !trialsRun.disabled) {
      event.preventDefault();
      event.stopPropagation();
      var trialKind = trialsRun.getAttribute("data-ya-trials-run");
      var trialStyle = document.querySelector("[data-ya-trial-style]");
      var trialRegion = document.querySelector("[data-ya-trial-region]");
      runAction({
        op: "trials",
        kind: trialKind,
        playstyle: trialStyle ? trialStyle.value : "any",
        region: trialKind === "abroad" && trialRegion ? trialRegion.value : undefined
      });
      return;
    }
    var upgradeButton = event.target && event.target.closest ? event.target.closest("[data-ya-squad-upgrade]") : null;
    if (upgradeButton && !upgradeButton.disabled && academy() && academy().tier) {
      event.preventDefault();
      event.stopPropagation();
      openPurchasePrompt("upgrade");
      return;
    }
    var academyCard = event.target && event.target.closest
      ? event.target.closest("[data-ya-business-pick]") : null;
    if (academyCard) {
      event.preventDefault();
      event.stopPropagation();
      academyBuildingSelected = true;
      renderPreservingScroll();
      return;
    }
    var businessCard = event.target && event.target.closest
      ? event.target.closest('[data-action="rlc-biz-pick"]') : null;
    if (businessCard && academyBuildingSelected) {
      academyBuildingSelected = false;
    renderPreservingScroll();
      return;
    }
    var backButton = event.target && event.target.closest ? event.target.closest("[data-ya-squad-back]") : null;
    if (backButton) {
      event.preventDefault();
      event.stopPropagation();
      academyPanelOpen = false;
      renderSquadAcademyView();
      return;
    }
    var openButton = event.target && event.target.closest ? event.target.closest("[data-ya-squad-open]") : null;
    if (openButton && !openButton.disabled && academy() && academy().tier) {
      event.preventDefault();
      event.stopPropagation();
      academyPanelOpen = true;
      renderSquadAcademyView();
      return;
    }
    var button = event.target && event.target.closest ? event.target.closest("[data-ya-action]") : null;
    if (!button || button.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    var action = button.getAttribute("data-ya-action");
    if (action === "buy" || action === "upgrade") {
      runAction({ op: action });
    } else if (action === "assign") {
      var country = document.querySelector("[data-ya-country]");
      var style = document.querySelector("[data-ya-style]");
      var scout = document.querySelector("[data-ya-scout]");
      var duration = document.querySelector("[data-ya-duration]");
      var assignPayload = {
        op: "assign",
        country: country && country.value,
        playstyle: style && style.value,
        durationMonths: duration && Number(duration.value),
        scoutId: scout && Number(scout.value)
      };
      var conflict = scoutContractConflict(academy(), assignPayload.scoutId, assignPayload.durationMonths);
      if (conflict) {
        openScoutContractConfirmPrompt(assignPayload, conflict);
      } else {
        runAction(assignPayload);
      }
    } else if (action === "unassign") {
      runAction({ op: "unassign", assignmentId: button.getAttribute("data-assignment") });
    } else if (action === "sign" || action === "pass") {
      var prospect = button.getAttribute("data-prospect");
      var report = button.getAttribute("data-report");
      if (action === "sign") {
        runAction({ op: action, reportId: Number(report), prospectId: Number(prospect) });
      } else {
        runAction({ op: action, reportId: Number(report), prospectId: Number(prospect) });
      }
    } else if (action === "contract" || action === "remove") {
      var academyProspect = button.getAttribute("data-academy-prospect");
      var contractPayload = { op: action, academyProspectId: Number(academyProspect) };
      if (action === "contract") contractPayload.role = button.getAttribute("data-ya-role");
      runAction(contractPayload);
    } else if (action === "rename") {
      renamingProspectId = Number(button.getAttribute("data-academy-prospect"));
      renderPreservingScroll();
      var renameInput = document.querySelector("[data-ya-rename-input]");
      if (renameInput) { renameInput.focus(); renameInput.select(); }
    } else if (action === "rename-save") {
      var renameSaveId = Number(button.getAttribute("data-academy-prospect"));
      var renameSaveInput = document.querySelector("[data-ya-rename-input]");
      runAction({
        op: "rename",
        academyProspectId: renameSaveId,
        name: renameSaveInput ? renameSaveInput.value : ""
      }, function () {
        renamingProspectId = null;
      });
    } else if (action === "rename-cancel") {
      renamingProspectId = null;
      renderPreservingScroll();
    } else if (action === "loan-list" || action === "loan-unlist") {
      runAction({
        op: action,
        playerId: Number(button.getAttribute("data-player"))
      });
    } else if (action === "loan-accept" || action === "loan-decline") {
      runAction({
        op: action,
        loanOfferId: Number(button.getAttribute("data-loan-offer"))
      });
    } else if (action === "loan-recall") {
      runAction({ op: action, loanId: Number(button.getAttribute("data-loan")) });
    }
  }, true);

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && (purchasePromptMode || pendingAssignConfirm || renamingProspectId != null)) {
      event.preventDefault();
      event.stopPropagation();
      if (renamingProspectId != null) {
        renamingProspectId = null;
        renderPreservingScroll();
        return;
      }
      closePurchasePrompt();
    }
  }, true);

  document.addEventListener("input", function (event) {
    var input = event.target && event.target.closest ? event.target.closest("[data-ya-country]") : null;
    if (input) updateCountryRegion(input);
  }, true);

  document.addEventListener("change", function (event) {
    var filter = event.target && event.target.closest ? event.target.closest("[data-ya-report-filter]") : null;
    if (filter) {
      reportScoutFilter = filter.value;
      renderPreservingScroll();
      return;
    }
    var country = event.target && event.target.closest ? event.target.closest("[data-ya-country]") : null;
    if (country) {
      updateCountryRegion(country);
      return;
    }
    var scout = event.target && event.target.closest ? event.target.closest("[data-ya-scout]") : null;
    if (scout) {
      selectedScoutId = scout.value || "";
      updateCountryRegion(document.querySelector("[data-ya-country]") || { value: "" });
      return;
    }
    var duration = event.target && event.target.closest ? event.target.closest("[data-ya-duration]") : null;
    if (duration) {
      selectedDurationMonths = Number(duration.value);
      updateCountryRegion(document.querySelector("[data-ya-country]") || { value: selectedCountry });
    }
  }, true);

  var style = document.createElement("style");
  style.textContent =
    ".ya-transfer-page{height:100%;min-height:0;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding-bottom:18px}.ya-business{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:13px 15px;margin-top:12px;border:1px solid var(--rule);border-radius:10px;background:var(--panel-2)}.ya-business h3,.ya-header h2{margin:0;font-size:16px}.ya-business p,.ya-header p{margin:4px 0;color:var(--text-dim);font-size:var(--f-small);line-height:1.45}.ya-business small,.ya-max{display:block;margin-top:4px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-business-action{display:flex;align-items:center;gap:8px;flex-shrink:0}" +
    ".ya-squad-academy-view{height:100%;min-height:0;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding-bottom:18px}.ya-squad-academy-back{margin:12px 0 0}" +
    ".ya-entry{margin:12px 0 0;border:1px solid var(--rule);border-radius:10px;background:var(--panel-2);color:var(--text)}.ya-entry-button{display:flex;width:100%;align-items:center;justify-content:space-between;gap:14px;padding:12px 15px;border:0;border-radius:inherit;background:transparent;color:inherit;text-align:left;font:inherit}.ya-entry-button:not(:disabled){cursor:pointer}.ya-entry-button:disabled{opacity:.55;cursor:not-allowed}.ya-entry-button span:first-child{min-width:0}.ya-entry-button b,.ya-entry-button small{display:block}.ya-entry-button small{margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-entry-state{flex-shrink:0;color:var(--text-dim);font-size:var(--f-tiny)}.ya-transfer{margin:12px 0 0;padding:18px;border:1px solid var(--rule);border-radius:12px;background:var(--panel-2);color:var(--text)}.ya-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:14px}.ya-academy-meta{display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex-shrink:0}.ya-monthly-rent{color:var(--text-dim);font-size:var(--f-tiny)}.ya-capacity{padding:5px 9px;border-radius:20px;background:var(--panel);font-size:var(--f-tiny);white-space:nowrap}.ya-assign-form{display:grid;grid-template-columns:minmax(150px,1fr) minmax(150px,1fr) auto;gap:10px;align-items:end;padding:12px;margin-bottom:16px;border:1px solid var(--rule);border-radius:9px}.ya-assign-form label,.ya-prospect-actions label{display:flex;flex-direction:column;gap:5px;font-size:var(--f-tiny);color:var(--text-dim)}.ya-assign-form select,.ya-prospect-actions input{min-width:0;padding:8px 9px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}.ya-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:20px}.ya-columns h3{margin:12px 0 8px;font-size:14px}.ya-assignments,.ya-reports,.ya-roster{display:flex;flex-direction:column;gap:7px}.ya-assignment,.ya-prospect,.ya-roster-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 10px;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}.ya-assignment>div,.ya-prospect-main,.ya-roster-row{min-width:0}.ya-assignment span,.ya-assignment small,.ya-prospect-main span,.ya-prospect-main small,.ya-roster-row span,.ya-roster-row small{display:block;margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-report{margin-bottom:10px;padding:10px;border:1px solid var(--rule);border-radius:9px;background:var(--panel)}.ya-report header{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:7px}.ya-report header span,.ya-report header small{display:block;margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-prospect-actions{display:flex;align-items:end;gap:6px;flex-shrink:0}.ya-prospect-actions input{width:88px}.ya-status{font-size:var(--f-tiny);font-weight:700;color:var(--text-dim)}.ya-empty,.ya-notice{padding:10px 12px;color:var(--text-dim);font-size:var(--f-small)}.ya-notice{margin-top:8px;color:#b45309}.ya-mail table{width:100%;margin:10px 0;border-collapse:collapse}.ya-mail th,.ya-mail td{padding:6px 8px;text-align:left;border-bottom:1px solid var(--rule)}.ya-mail th{font-size:var(--f-tiny);color:var(--text-dim)}" +
    "@media(max-width:850px){.ya-columns{grid-template-columns:1fr}.ya-assign-form{grid-template-columns:1fr 1fr}.ya-assign-form button{grid-column:1/-1}}@media(max-width:560px){.ya-business,.ya-header{align-items:flex-start;flex-direction:column}.ya-assign-form{grid-template-columns:1fr}.ya-assign-form button{grid-column:auto}.ya-prospect{align-items:flex-start;flex-direction:column}.ya-prospect-actions{flex-wrap:wrap}.ya-transfer{padding:12px}}";
  style.textContent +=
  ".ya-transfer{max-width:100%;box-sizing:border-box}.ya-assign-form{grid-template-columns:minmax(0,1.5fr) minmax(150px,1fr) auto}.ya-assign-form input,.ya-assign-form select{box-sizing:border-box;width:100%;min-width:0;padding:8px 9px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}.ya-country-picker small{min-height:1.2em;font-size:var(--f-tiny)}.ya-country-list{max-height:180px;overflow-y:auto;overscroll-behavior:contain;margin-top:5px;border:1px solid var(--rule);border-radius:7px;background:var(--panel)}.ya-country-choice{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border:0;border-bottom:1px solid var(--rule);background:transparent;color:var(--text);font:inherit;text-align:left;cursor:pointer}.ya-country-choice:hover,.ya-country-choice[aria-selected=true]{background:var(--panel-2)}.ya-country-choice small{color:var(--text-dim);font-size:var(--f-tiny)}.ya-columns>div{min-width:0}.ya-reports-header{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin:12px 0 8px}.ya-reports-header h3{margin:0}.ya-reports-header label{display:flex;flex-direction:column;gap:4px;font-size:var(--f-tiny);color:var(--text-dim)}.ya-reports-header select{max-width:180px;padding:6px 8px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}.ya-reports{max-height:min(46vh,460px);overflow-y:auto;overscroll-behavior:contain;padding-right:4px}.ya-report{margin-bottom:3px}.ya-report-staff{color:var(--text-dim)}@media(max-width:850px){.ya-assign-form{grid-template-columns:minmax(0,1fr) minmax(150px,1fr)}.ya-assign-form button{grid-column:1/-1}.ya-reports{max-height:42vh}}@media(max-width:560px){.ya-business,.ya-header{align-items:flex-start;flex-direction:column}.ya-entry-button{align-items:flex-start;flex-direction:column}.ya-assign-form{grid-template-columns:1fr}.ya-assign-form button{grid-column:auto}.ya-reports-header{align-items:stretch;flex-direction:column}.ya-reports-header select{max-width:none}.ya-transfer{padding:12px}}";
  style.textContent +=
    ".ya-assign-form{grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(120px,1fr)) auto}.ya-scout-message{grid-column:1/-1;color:var(--text-dim);font-size:var(--f-tiny)}@media(max-width:850px){.ya-assign-form{grid-template-columns:minmax(0,1fr) minmax(150px,1fr)}.ya-assign-form button{grid-column:1/-1}.ya-scout-message{grid-column:1/-1}}@media(max-width:560px){.ya-assign-form{grid-template-columns:1fr}.ya-assign-form button,.ya-scout-message{grid-column:auto}}";
  style.textContent +=
    ".ya-biz-pic{background:linear-gradient(135deg,#35c2ca 0%,#1d6fa5 52%,#1d1d1d 53%,#1d1d1d 100%)}";
  style.textContent += ".ya-roster-note{margin:-4px 0 8px;color:var(--text-dim);font-size:var(--f-tiny)}";
  style.textContent += ".ya-scout-cost{color:var(--text);font-weight:600}";
  style.textContent += ".ya-level-benefits{margin:12px 0;padding:10px;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}.ya-level-benefits h3{margin:0 0 5px}.ya-level-benefits p{margin:4px 0 8px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-benefits-scroll{max-width:100%;overflow-x:auto}.ya-benefits{width:100%;min-width:680px;border-collapse:collapse}.ya-benefits th,.ya-benefits td{padding:5px 7px;border-bottom:1px solid var(--rule);text-align:left;white-space:nowrap;font-size:var(--f-tiny)}.ya-benefits th{color:var(--text-dim)}.ya-benefit-current{font-weight:700;background:var(--panel-2)}.ya-level-benefits .ya-benefits th,.ya-level-benefits .ya-benefits td{font-size:max(var(--f-tiny),12px)}";
  style.textContent += ".ya-roster-row>div:first-child{min-width:0;flex:1}.ya-history{margin-top:5px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-history summary{cursor:pointer}.ya-history table{min-width:300px}.ya-history{overflow-x:auto}";
  style.textContent +=
    ".ya-squad-loaned-list{margin-top:12px;padding-top:10px;border-top:1px solid var(--rule)}.ya-squad-loaned-list h3{margin:0 0 8px;color:var(--text-dim);font-size:var(--f-small)}.ya-squad-loaned-player{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--rule);border-radius:8px;background:var(--panel-2);opacity:.5;color:var(--text-dim);pointer-events:none;user-select:none;cursor:not-allowed}.ya-squad-loaned-name{font-weight:600}.ya-squad-loan-status{display:block;font-size:var(--f-tiny)}";
  style.textContent += ".ya-squad-page{height:100%;min-height:0;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding-bottom:18px}";
  style.textContent += ".ya-loan-management{margin-top:18px;padding-top:12px;border-top:1px solid var(--rule)}.ya-loan-management h3,.ya-loan-management h4{margin:8px 0}.ya-loan-roster,.ya-loan-offers{display:flex;flex-direction:column;gap:7px}.ya-loan-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 10px;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}.ya-loan-row>div:first-child{min-width:0}.ya-loan-row span,.ya-loan-row small{display:block;margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}@media(max-width:560px){.ya-loan-row{align-items:flex-start;flex-direction:column}.ya-loan-row .ya-prospect-actions{align-items:flex-start}}";
  style.textContent += ".ya-transfer small,.ya-entry-button small,.ya-entry-state,.ya-capacity,.ya-assign-form label,.ya-reports-header label,.ya-assignment span,.ya-assignment small,.ya-prospect-main span,.ya-prospect-main small,.ya-roster-row span,.ya-roster-row small,.ya-report header span,.ya-report header small,.ya-status,.ya-empty,.ya-notice,.ya-roster-note,.ya-scout-message,.ya-loan-row span,.ya-loan-row small,.ya-country-choice small,.ya-history,.ya-history th,.ya-history td,.ya-mail th,.ya-mail td,.ya-squad-loan-status,.ya-squad-loaned-name{font-size:max(var(--f-tiny),13px)}.ya-biz-card .fac-card-desc,.ya-biz-card .fac-card-foot,.ya-biz-card .fac-card-price{font-size:max(var(--f-small),13px)}";
 
  style.textContent += '.ya-columns{grid-template-columns:minmax(0,1.5fr) minmax(300px,1fr);gap:24px}.ya-roster{gap:10px}.ya-roster-row{flex-direction:row;align-items:center;justify-content:space-between;gap:18px;padding:12px 16px}.ya-roster-row>div:first-child{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:28px;row-gap:6px;line-height:1.45;flex:1;min-width:0}.ya-roster-row>div:first-child>b{grid-column:1/-1;font-size:15px}.ya-roster-row>div:first-child>span{grid-column:1/-1;margin:0 0 4px;color:var(--text)}.ya-roster-row>div:first-child>small{margin:0;overflow-wrap:anywhere}.ya-roster-row>div:first-child>.ya-history{grid-column:1/-1;margin-top:8px;padding:6px 12px 10px;border:1px solid var(--rule);border-radius:8px;background:var(--panel-2)}.ya-roster-row .ya-history summary{padding:4px 0;font-weight:600;color:var(--text)}.ya-roster-row .ya-history table{width:100%;min-width:0;margin-top:6px;border-collapse:separate;border-spacing:0;font-variant-numeric:tabular-nums}.ya-roster-row .ya-history th,.ya-roster-row .ya-history td{padding:7px 14px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--rule)}.ya-roster-row .ya-history th:first-child,.ya-roster-row .ya-history td:first-child{text-align:left;padding-left:4px}.ya-roster-row .ya-history th{color:var(--text-dim);font-weight:600;text-transform:uppercase;letter-spacing:.04em;font-size:11px;white-space:normal;vertical-align:bottom}.ya-roster-row .ya-history tbody tr:last-child td{border-bottom:0}.ya-roster-row .ya-history tbody tr:hover td{background:var(--panel)}.ya-roster-row .ya-prospect-actions{flex:0 0 210px;width:210px;flex-direction:column;align-items:stretch;gap:6px;padding:0 0 0 18px;border-left:1px solid var(--rule)}.ya-roster-row .ya-prospect-actions .btn{width:100%;flex:none;white-space:normal;line-height:1.25;padding:7px 10px}.ya-reports{gap:6px}.ya-report{padding:8px 10px;margin-bottom:0}.ya-report .ya-prospect{padding:7px 9px;gap:8px}.ya-report .ya-prospect-main{flex:1;min-width:0;line-height:1.4}.ya-report .ya-prospect-actions{gap:6px}@media(max-width:850px){.ya-columns{grid-template-columns:1fr}}@media(max-width:620px){.ya-roster-row{flex-direction:column;align-items:stretch}.ya-roster-row .ya-prospect-actions{flex:none;width:100%;flex-direction:row;flex-wrap:wrap;padding:10px 0 0;border-left:0;border-top:1px solid var(--rule)}.ya-roster-row .ya-prospect-actions .btn{width:auto;flex:1 1 140px}}';

  style.textContent += ".ya-roster-row .ya-rename-form{gap:6px}.ya-rename-form .ya-rename-input{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}.ya-rename-buttons{display:flex;gap:6px}.ya-roster-row .ya-rename-buttons .btn{flex:1 1 0;width:auto;min-width:0}.ya-rename-link{margin-left:8px;padding:0;border:0;background:none;color:var(--text-dim);font:inherit;font-size:var(--f-tiny);text-decoration:underline;cursor:pointer;vertical-align:baseline}.ya-rename-link:hover{color:var(--text)}";
  style.textContent += ".ya-modal-back{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;background:rgba(0,0,0,.55)}" +
    ".ya-modal{width:min(460px,100%);max-height:100%;overflow-y:auto;box-sizing:border-box;padding:20px;border:1px solid var(--rule);border-radius:12px;background:var(--panel-2);color:var(--text);box-shadow:0 20px 50px rgba(0,0,0,.5)}" +
    ".ya-modal h3{margin:0 0 6px;font-size:18px}.ya-modal p{margin:0 0 12px;color:var(--text-dim);font-size:var(--f-small)}" +
    ".ya-modal-rows{display:flex;flex-direction:column;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}" +
    ".ya-modal-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px;border-bottom:1px solid var(--rule);font-size:var(--f-small)}.ya-modal-row:last-child{border-bottom:0}.ya-modal-row span{color:var(--text-dim)}" +
    ".ya-modal .ya-modal-note{margin:12px 0 0;font-size:var(--f-tiny)}" +
    ".ya-modal-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}.ya-modal-actions .fac-buy{width:auto;flex:1 1 auto}.ya-upgrade-btn{margin-top:2px}";
  style.textContent += ".ya-specs{margin:12px 0;padding:14px 16px;border:1px solid var(--rule);border-radius:10px;background:var(--panel-2)}" +
    ".ya-specs h3{margin:0 0 4px}.ya-specs>p{margin:0 0 10px;color:var(--text-dim);font-size:var(--f-small)}" +
    ".ya-spec-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}" +
    ".ya-spec-card{display:flex;flex-direction:column;gap:6px;padding:12px;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}" +
    ".ya-spec-card h4{margin:0;font-size:14px}.ya-spec-card p{margin:0;font-size:var(--f-small)}.ya-spec-card small{color:var(--text-dim)}" +
    ".ya-spec-card .btn{align-self:flex-start;margin-top:auto}.ya-spec-next{color:var(--text-dim)}" +
    ".ya-spec-current{border-color:var(--accent,#35c2ca)}.ya-spec-rank{font-weight:600;font-size:var(--f-tiny);color:var(--accent,#35c2ca);margin-left:6px}" +
    ".ya-trials{margin-top:12px;padding:14px;border:1px solid var(--rule);border-radius:9px;background:var(--panel);display:flex;flex-direction:column;gap:12px}" +
    ".ya-trials h4{margin:0}" +
    ".ya-trials label{display:flex;flex-direction:column;gap:5px;font-size:max(var(--f-tiny),13px);color:var(--text-dim)}" +
    ".ya-trials select{box-sizing:border-box;width:100%;min-width:0;padding:8px 9px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}" +
    ".ya-trial-style{max-width:280px}" +
    ".ya-trial-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(160px,240px) auto;gap:10px;align-items:end;padding:12px;border:1px solid var(--rule);border-radius:8px;background:var(--panel-2)}" +
    ".ya-trial-text{display:flex;flex-direction:column;gap:3px;min-width:0}.ya-trial-text b{font-size:var(--f-small)}.ya-trial-text small{color:var(--text-dim);font-size:max(var(--f-tiny),13px)}" +
    ".ya-trial-row .btn{white-space:nowrap}" +
    ".ya-bonus{color:var(--accent,#35c2ca);font-weight:600;white-space:nowrap}.ya-coach-bonus{color:var(--warn,#e0a030);font-weight:600;white-space:nowrap}.ya-bonus-note{margin:0 0 8px;color:var(--text-dim);font-size:max(var(--f-tiny),13px)}" +
    "@media(max-width:700px){.ya-trial-row{grid-template-columns:1fr}.ya-trial-style{max-width:none}}";
  style.textContent += ".ya-spec-switch{margin-top:12px;padding-top:10px;border-top:1px solid var(--rule)}.ya-spec-switch summary{cursor:pointer;font-weight:600;font-size:var(--f-small)}.ya-spec-switch>p{margin:8px 0;color:var(--text-dim);font-size:var(--f-small)}.ya-spec-switch .ya-spec-grid{margin-top:10px}.ya-spec-blocked{color:var(--danger,#d0503f)!important}";
  style.textContent += ".ya-scout-contract-warning{color:#b45309;font-weight:600}.ya-scout-contract-warning[hidden]{display:none!important}";
  style.textContent += ".ya-assign-form{grid-template-columns:minmax(0,1fr) minmax(250px,330px);gap:12px;align-items:start}.ya-assign-fields{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(110px,1fr));gap:10px;align-items:end;min-width:0}.ya-assign-fields .ya-scout-message{grid-column:1/-1}.ya-assign-preview{display:flex;flex-direction:column;gap:7px;min-width:0;padding:12px 14px;border:1px solid var(--rule);border-radius:9px;background:var(--panel)}.ya-assign-preview>b{margin:0;color:var(--text-dim);font-size:max(var(--f-tiny),13px);font-weight:800;text-transform:uppercase;letter-spacing:.04em}.ya-odds-sublabel{display:block;color:var(--text-dim);font-size:max(var(--f-tiny),13px)}.ya-odds-line{color:var(--text);font-size:max(var(--f-tiny),13px);font-weight:700;line-height:1.5}.ya-odds-modifiers,.ya-odds-fallback,.ya-assign-preview .ya-scout-specialism{margin:0;color:var(--text-dim);font-size:max(var(--f-tiny),13px);line-height:1.5}.ya-odds-fallback[hidden],.ya-odds-line[hidden],.ya-odds-modifiers[hidden],.ya-assign-preview .ya-scout-specialism[hidden]{display:none!important}@media(max-width:1100px){.ya-assign-form{grid-template-columns:1fr}}@media(max-width:850px){.ya-assign-fields{grid-template-columns:minmax(0,1fr) minmax(140px,1fr)}}@media(max-width:560px){.ya-assign-fields{grid-template-columns:1fr}}";
  document.head.appendChild(style);
})();