"use strict";

(function () {
  function escHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function money(value) {
    try { return fmtMoney(value || 0); }
    catch (_) { return "$" + Math.round(Number(value) || 0).toLocaleString(); }
  }

  function exactMoney(value) {
    return "$" + Math.round(Number(value) || 0).toLocaleString();
  }

  try {
    var previousMailBody = mailBodyHtml;
    mailBodyHtml = function (message) {
      var recommendations = message && message.data &&
        message.data.staffReworkMediaRecommendationReport;
      if (recommendations && Array.isArray(recommendations.recommendations) &&
          recommendations.recommendations.length) {
        var recommendationBody = previousMailBody.apply(this, arguments);
        var offerIds = recommendations.recommendations
          .map(function (entry) { return entry && entry.offerId; })
          .filter(function (id) { return id != null; })
          .map(String)
          .join(",");
        return recommendationBody +
          '<div class="srw-media-rec-mail"><button type="button" class="btn primary" data-srw-media-recommendations-open data-srw-media-offer-ids="' +
          escHtml(offerIds) + '">' + escHtml(tl("View recommended media offers")) + "</button></div>";
      }
      var expenses = message && message.data && message.data.rlcExpenses;
      if (!expenses) return previousMailBody.apply(this, arguments);
      try {
        var rows = (expenses.lines || []).map(function (line) {
          var label = line.k === "wages" ? tl("Player and staff wages")
            : line.k === "coach" ? tl("Training coach")
            : line.k === "scouts" ? tl("Scouts")
            : line.k === "staff" ? tl("Staff signing fees")
            : line.k === "business" ? tl("Club business purchases")
            : line.k === "rent" ? (line.name
              ? tl("Rent: {name}", { name: line.name })
              : tl("Rent and upkeep"))
            : (line.name || "");
          return "<tr><td>" + escHtml(label) + '</td><td class="srw-exp-v">' +
            escHtml(money(line.amount)) + "</td></tr>";
        }).join("");
        return '<span class="mail-hi">' + escHtml(tl("Hello coach,")) + "</span>" +
          escHtml(tl("Here is what the club paid between {from} and {to}.", {
            from: fmtDateShort(expenses.from),
            to: fmtDateShort(expenses.to)
          })) +
          '<table class="srw-exp">' + rows + '<tr class="srw-exp-t"><td>' +
          escHtml(tl("Total")) + '</td><td class="srw-exp-v">' +
          escHtml(money(expenses.total)) + "</td></tr></table>" +
          escHtml(tl("Money left in the bank: {money}.", { money: money(expenses.budget) })) +
          '<span class="mail-sign">' + escHtml(tl("The club accountant")) + "</span>";
      } catch (error) {
        return previousMailBody.apply(this, arguments);
      }
    };
  } catch (error) {
    console.error("[hub+] Staff Rework expense mail", error);
  }

  var staffInboxTab = "all";
  var staffReportFilter = "all";
  var staffReportFilters = [
    { key: "all", label: "All Staff Reports" },
    { key: "media-trainer", label: "Media Trainer" },
    { key: "playstyle-coach", label: "Playstyle Coach" },
    { key: "youth-development-coach", label: "Youth Development Coach" },
    { key: "scout", label: "Scout" },
    { key: "loan-manager", label: "Loan Manager" },
    { key: "financial-director", label: "Financial Director" }
  ];
  function isStaffReport(message) {
    var data = message && message.data;
    return !!data && (
      data.staffReworkPlaystyleReport != null ||
      data.staffReworkMediaReport != null ||
      data.staffReworkMediaRecommendationReport != null ||
      data.rlcYouthReport != null ||
      data.rlcYouthDevelopmentReport != null ||
      data.rlcYouthLoanId != null ||
      data.rlcStaffLoanId != null ||
      data.rlcFinancialDirectorReport != null
    );
  }

  function staffReportCategory(message) {
    var data = message && message.data;
    if (!data) return null;
    if (data.staffReworkMediaReport != null ||
        data.staffReworkMediaRecommendationReport != null) return "media-trainer";
    if (data.staffReworkPlaystyleReport != null) return "playstyle-coach";
    if (data.rlcYouthDevelopmentReport != null) return "youth-development-coach";
    if (data.rlcYouthReport != null) return "scout";
    if (data.rlcFinancialDirectorReport != null) return "financial-director";
    if (data.rlcYouthLoanId != null || data.rlcStaffLoanId != null) return "loan-manager";
    return null;
  }

  if (typeof inboxPaneHtml === "function") {
    var previousInboxPane = inboxPaneHtml;
    inboxPaneHtml = function () {
      var career = typeof C === "function" ? C() : null;
      var inbox = career && Array.isArray(career.inbox) ? career.inbox : null;
      if (!inbox) return previousInboxPane.apply(this, arguments);

      var reports = inbox.filter(isStaffReport);
      var selectedReports = staffReportFilter === "all" ? reports
        : reports.filter(function (message) {
          return staffReportCategory(message) === staffReportFilter;
        });
      var reportFilterOptions = staffReportFilters.map(function (filter) {
        return '<option value="' + filter.key + '"' +
          (filter.key === staffReportFilter ? " selected" : "") + ">" +
          escHtml(tl(filter.label)) + "</option>";
      }).join("");
      var reportFilter = '<div class="srw-inbox-filter"><label><span>' +
        escHtml(tl("Filter Staff Reports")) +
        '</span><select data-srw-report-filter>' + reportFilterOptions + "</select></label></div>";
      var tabs = '<div class="ptabs srw-inbox-tabs">' +
        '<button type="button" class="ptab' + (staffInboxTab === "all" ? " active" : "") +
        '" data-srw-inbox-tab="all">' + escHtml(tl("All")) +
        '<span class="n">' + inbox.length + "</span></button>" +
        '<button type="button" class="ptab' + (staffInboxTab === "staff-reports" ? " active" : "") +
        '" data-srw-inbox-tab="staff-reports">' + escHtml(tl("Staff Reports")) +
        '<span class="n">' + reports.length + "</span></button></div>";

      if (staffInboxTab === "staff-reports" && !reports.length) {
        return tabs + '<div class="ib-split"><div class="ib-empty">' +
          escHtml(tl("No staff reports yet.")) + "</div></div>";
      }

      if (staffInboxTab !== "staff-reports") return tabs + previousInboxPane.apply(this, arguments);
      if (!selectedReports.length) {
        return tabs + reportFilter + '<div class="ib-split"><div class="ib-empty">' +
          escHtml(tl("No reports match this filter.")) + "</div></div>";
      }
      career.inbox = selectedReports;
      try {
        return tabs + reportFilter + previousInboxPane.apply(this, arguments);
      } finally {
        career.inbox = inbox;
      }
    };

    document.addEventListener("click", function (event) {
      var button = event.target && event.target.closest
        ? event.target.closest("[data-srw-inbox-tab]")
        : null;
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      staffInboxTab = button.getAttribute("data-srw-inbox-tab");
      render();
    }, true);

    document.addEventListener("change", function (event) {
      var select = event.target;
      if (!select || !select.matches || !select.matches("[data-srw-report-filter]")) return;
      if (!staffReportFilters.some(function (filter) { return filter.key === select.value; })) return;
      staffReportFilter = select.value;
      render();
    }, true);

    var staffInboxStyle = document.createElement("style");
    staffInboxStyle.textContent =
      ".srw-inbox-tabs{display:flex;gap:6px;padding:8px 22px;flex-wrap:wrap;border-bottom:1px solid var(--rule)}" +
      ".srw-inbox-tabs .ptab{color:var(--text);background:transparent;opacity:.7;border:0;border-bottom:2px solid transparent;cursor:pointer}" +
      ".srw-inbox-tabs .ptab.active{opacity:1;border-bottom-color:var(--text)}" +
      ".srw-inbox-tabs .n{opacity:.7;margin-left:4px}" +
      ".srw-inbox-filter{display:flex;justify-content:flex-end;padding:10px 22px;border-bottom:1px solid var(--rule)}" +
      ".srw-inbox-filter label{display:flex;align-items:center;gap:8px;color:var(--text-dim);font-size:var(--f-small)}" +
      ".srw-inbox-filter select{max-width:100%;padding:7px 10px;border:1px solid var(--rule);border-radius:7px;background:var(--panel-2);color:var(--text);font:inherit}";
    document.head.appendChild(staffInboxStyle);
  } else {
    console.error("[hub+] Staff Rework could not find the Notifications inbox");
  }

  try {
    var previousFacilitiesWindowHtml = facilitiesWindowHtml;
    facilitiesWindowHtml = function () {
      var html = previousFacilitiesWindowHtml.apply(this, arguments);
      try {
        var facilities = S && S.facilities;
        if (!facilities || !Array.isArray(facilities.list)) return html;
        var index = 0;
        return html.replace(/<div class="fac-card-foot">/g, function (match) {
          var facility = facilities.list[index++];
          if (!facility || facility.upkeep == null) return match;
          return '<div class="rlc-rent">' +
            escHtml(tl("Rent: {money}", { money: money(facility.upkeep) })) +
            "</div>" + match;
        });
      } catch (error) {
        return html;
      }
    };
  } catch (error) {
    console.error("[hub+] Staff Rework facility rent", error);
  }

  var TIER_KEYS = ["bad", "mid", "best"];
  var TIER_RANK = { bad: 0, mid: 1, best: 2 };

  function tierKey(member) {
    return TIER_KEYS[TIER_RANK[member && member.tier] != null ? TIER_RANK[member.tier] : 0];
  }

  function suggestedTier(hired, full) {
    if (full) return "best";
    if (!hired.length) return "bad";
    var lowest = Math.min.apply(null, hired.map(function (member) { return TIER_RANK[tierKey(member)]; }));
    return TIER_KEYS[Math.min(TIER_KEYS.length - 1, lowest + 1)];
  }

  function canUpgradeRole(role, member) {
    var currentRank = TIER_RANK[tierKey(member)];
    return role.tiers.some(function (tier) {
      return TIER_RANK[tier.key] > currentRank && tier.unlocked !== false;
    });
  }

  function nextRoleTier(role, member) {
    var currentRank = TIER_RANK[tierKey(member)];
    return role.tiers.find(function (tier) { return TIER_RANK[tier.key] > currentRank; }) || null;
  }

  function canAffordWeeklyWage(model, increase) {
    var room = Number(model && model.weeklyWageRoom);
    increase = Number(increase);
    return Number.isFinite(room) && room >= 0 &&
      Number.isFinite(increase) && increase >= 0 && increase <= room;
  }

  function weeklyWageWarning(model, increase) {
    var room = model && model.weeklyWageRoom;
    if (room == null || !Number.isFinite(Number(room))) {
      return tl("Weekly wage budget room is unavailable; hiring and upgrades are disabled.");
    }
    if (Number(room) < 0) {
      return tl("Your club is over its weekly wage budget. Reduce wages before hiring or upgrading.");
    }
    return tl("Not enough weekly wage budget room: {available} available; this action adds {increase} per week.", {
      available: money(room),
      increase: money(increase)
    });
  }

  function wageWarningHtml(message) {
    return '<small class="srw-wage-warning" data-srw-wage-warning' +
      (message ? "" : " hidden") + ">" + escHtml(message || "") + "</small>";
  }

  function tierBadge(member) {
    var key = tierKey(member);
    return '<span class="srw-tier srw-tier-' + key + '">' + escHtml(tl(member.tierLabel)) + "</span>";
  }

  function roleCard(role, model) {
    var hired = role.hired || [];
    var full = hired.length >= role.max && role.max > 1;
    var selectedTier = suggestedTier(hired, full);
    var selectedTierInfo = role.tiers.find(function (tier) { return tier.key === selectedTier; });
    if (selectedTierInfo && selectedTierInfo.unlocked === false) {
      var unlockedTiers = role.tiers.filter(function (tier) { return tier.unlocked !== false; });
      selectedTier = unlockedTiers.length ? unlockedTiers[unlockedTiers.length - 1].key : "bad";
    }
    var selectedTierDef = role.tiers.find(function (tier) { return tier.key === selectedTier; });
    var wageWarningText = "";
    var members = hired.map(function (member) {
      var memberMax = member.tier === "best";
      var currentTier = role.tiers.find(function (tier) { return tier.key === member.tier; });
      var currentEffect = currentTier ? tl(currentTier.desc) : "";
      var nextTier = nextRoleTier(role, member);
      var canUpgrade = !memberMax && canUpgradeRole(role, member);
      var currentRank = TIER_RANK[tierKey(member)];
      var selectedRank = TIER_RANK[selectedTier];
      var affordableUpgrade = selectedTierDef && selectedRank > currentRank &&
        canAffordWeeklyWage(model, selectedTierDef.wage - (Number(member.wage) || 0));
      if (canUpgrade && selectedTierDef && selectedRank > currentRank && !affordableUpgrade) {
        wageWarningText = weeklyWageWarning(model, selectedTierDef.wage - (Number(member.wage) || 0));
      }
      var upgradeEnabled = canUpgrade && !!affordableUpgrade;
      var upgradeTitle = memberMax ? tl("Tier III already reached")
        : !canUpgrade && nextTier
          ? tl("Requires {facility} (HQ Tier {tier})", {
            facility: tl(nextTier.requiredFacilityName),
            tier: nextTier.requiredFacilityTier
          })
          : selectedRank <= currentRank
            ? tl("Choose a higher tier to upgrade.")
            : !affordableUpgrade
              ? weeklyWageWarning(model, selectedTierDef.wage - (Number(member.wage) || 0))
              : "";
      return '<div class="srw-member">' +
        '<div class="srw-member-main">' +
        '<div class="srw-member-title"><b>' + escHtml(member.name) + "</b>" + tierBadge(member) + "</div>" +
        '<span class="srw-member-wage">' +
        escHtml(tl("{money} per week", { money: money(member.wage) })) + "</span>" +
        (currentEffect ? '<span class="srw-member-effect">' +
          escHtml(tl("Current effect: {effect}", { effect: currentEffect })) + "</span>" : "") +
        (member.grandfathered ? '<span class="srw-member-effect">' +
          escHtml(tl("Existing staff retained; {facility} (HQ Tier {tier}) is required for new hires and upgrades.", {
            facility: tl(member.requiredFacilityName),
            tier: member.requiredFacilityTier
          })) + "</span>" : "") +
        "</div>" +
        '<div class="srw-member-actions">' +
        '<button class="btn sm srw-upgrade" data-srw-upgrade="' + escHtml(member.id) +
        '" data-srw-role="' + escHtml(role.key) + '"' +
        ' data-srw-can-upgrade="' + (canUpgrade ? "true" : "false") +
        '" data-srw-current-wage="' + escHtml(Number(member.wage) || 0) +
        '" data-srw-current-tier="' + escHtml(tierKey(member)) + '"' +
        (!upgradeEnabled ? ' disabled title="' + escHtml(upgradeTitle) + '"' : "") +
        ">" + escHtml(tl("Upgrade")) + "</button>" +
        '<button class="btn sm srw-fire" data-srw-fire="' + escHtml(member.id) + '">' +
        escHtml(tl("Fire")) + "</button></div></div>";
    }).join("");
    var options = role.tiers.map(function (tier) {
      var hiringTerms = Number(tier.fee) === 0
        ? tl("No signing fee / {wage} weekly", { wage: money(tier.wage) })
        : tl("{fee} signing fee / {wage} weekly", { fee: money(tier.fee), wage: money(tier.wage) });
      var requiredFacility = Number(tier.requiredFacilityTier) || 0;
      var availability = requiredFacility
        ? " - " + tl(tier.unlocked === false
          ? "Locked - requires {facility} (HQ Tier {tier})"
          : "Requires {facility} (HQ Tier {tier})", {
            facility: tl(tier.requiredFacilityName),
            tier: requiredFacility
          })
        : "";
      return '<option value="' + escHtml(tier.key) + '"' +
        ' data-wage="' + escHtml(tier.wage) + '"' +
        (tier.unlocked === false ? " disabled" : "") + ">" + escHtml(tl(tier.label)) +
        escHtml(availability) + " - " +
        escHtml(hiringTerms) +
        "</option>";
    }).join("");
    var maxTier = role.max === 1 && hired.some(function (member) { return member.tier === "best"; });
    options = options.replace('value="' + selectedTier + '"', 'value="' + selectedTier + '" selected');
    var effectText = tl(selectedTierDef ? selectedTierDef.desc : (role.tiers[0] && role.tiers[0].desc || ""));
    var focusControl = "";
    if (role.key === "playstyle_coach" && hired.length) {
      var focusOptions = (model.playstyleOptions || []).map(function (style) {
        return '<option value="' + escHtml(style.id) + '"' +
          (style.id === model.playstyleFocus ? " selected" : "") + ">" +
          escHtml(tl(style.name)) + "</option>";
      }).join("");
      focusControl = '<div class="srw-controls srw-controls-compact srw-playstyle-focus">' +
        '<label class="srw-field"><span>' + escHtml(tl("Coach focus")) + "</span>" +
        '<select data-srw-playstyle-focus>' + focusOptions + "</select></label></div>";
    }
    var field;
    if (full) {
      var allMax = hired.every(function (member) { return member.tier === "best"; });
      var anyUpgrade = hired.some(function (member) { return canUpgradeRole(role, member); });
      field = '<div class="srw-limit"><b>' +
        escHtml(tl("Role capacity reached ({n}/{max}).", { n: hired.length, max: role.max })) +
        "</b><span>" + escHtml(allMax
          ? tl("Fire a {role} to free a slot.", { role: tl(role.name) })
          : anyUpgrade
            ? tl("Fire a {role} to free a slot, or pick a higher tier and press Upgrade.", { role: tl(role.name) })
            : tl("Fire a {role} to free a slot.", { role: tl(role.name) })) +
        "</span></div>" +
        (allMax || !anyUpgrade ? "" : '<div class="srw-controls srw-controls-compact">' +
          '<label class="srw-field"><span>' + escHtml(tl("Upgrade tier")) + "</span>" +
          '<select data-srw-tier="' + escHtml(role.key) + '">' + options + "</select></label></div>" +
          '<div class="srw-effect" data-srw-effect="' + escHtml(role.key) + '"><b>' +
          escHtml(tl("Selected tier effect")) + "</b>" +
          escHtml(effectText) + "</div>" + wageWarningHtml(wageWarningText));
    } else if (maxTier) {
      field = '<div class="srw-limit"><b>' + escHtml(tl("Tier III already reached.")) +
        "</b><span>" + escHtml(tl("This role cannot be upgraded further.")) + "</span></div>";
    } else if (role.max === 1 && hired.length && !canUpgradeRole(role, hired[0])) {
      var lockedTier = nextRoleTier(role, hired[0]);
      field = '<div class="srw-limit"><b>' +
        escHtml(tl("Higher staff tier locked")) + "</b><span>" +
        escHtml(tl("Requires {facility} (HQ Tier {tier})", {
          facility: lockedTier ? tl(lockedTier.requiredFacilityName) : "",
          tier: lockedTier ? lockedTier.requiredFacilityTier : ""
        })) + "</span></div>";
    } else {
      var heading = role.max === 1 && hired.length
        ? tl("Change {role}", { role: tl(role.name) })
        : hired.length ? tl("Hire another {role}", { role: tl(role.name) }) : tl("Hire {role}", { role: tl(role.name) });
      var currentWage = role.max === 1 && hired.length ? Number(hired[0].wage) || 0 : 0;
      var currentTierRank = role.max === 1 && hired.length ? TIER_RANK[tierKey(hired[0])] : -1;
      var higherTierSelected = currentTierRank < 0 || TIER_RANK[selectedTier] > currentTierRank;
      var wageAffordable = selectedTierDef &&
        canAffordWeeklyWage(model, selectedTierDef.wage - currentWage);
      var hireEnabled = higherTierSelected && wageAffordable;
      if (higherTierSelected && selectedTierDef && !wageAffordable) {
        wageWarningText = weeklyWageWarning(model, selectedTierDef.wage - currentWage);
      }
      field = '<div class="srw-hire"><div class="srw-hire-head">' + escHtml(heading) + "</div>" +
        '<div class="srw-controls">' +
        '<label class="srw-field"><span>' + escHtml(tl("Tier")) + "</span>" +
        '<select data-srw-tier="' + escHtml(role.key) + '">' + options + "</select></label>" +
        '<label class="srw-field"><span>' + escHtml(tl("Staff name")) + "</span>" +
        '<input data-srw-name="' + escHtml(role.key) + '" maxlength="50" placeholder="' +
        escHtml(tl("Optional")) + '"></label>' +
        '<button class="btn primary srw-hire-btn" data-srw-hire="' + escHtml(role.key) +
        '" data-srw-current-wage="' + escHtml(currentWage) +
        '" data-srw-current-tier="' + (currentTierRank < 0 ? "" : escHtml(tierKey(hired[0]))) + '"' +
        (hireEnabled ? "" : ' disabled title="' + escHtml(!higherTierSelected
          ? tl("Choose a higher tier to upgrade.")
          : weeklyWageWarning(model, selectedTierDef && selectedTierDef.wage - currentWage)) + '"') + ">" +
        escHtml(role.max === 1 && hired.length ? tl("Upgrade / replace") : tl("Hire")) + "</button></div>" +
        wageWarningHtml(wageWarningText) +
        '<div class="srw-effect" data-srw-effect="' + escHtml(role.key) + '"><b>' +
        escHtml(tl("Selected tier effect")) + "</b>" +
        escHtml(effectText) + "</div></div>";
    }
    return '<section class="srw-card' + (role.max > 1 ? ' srw-card-multiple' : '') + '"><header class="srw-card-head"><div class="srw-card-title"><h3>' +
      escHtml(tl(role.name)) + "</h3><p>" + escHtml(tl(role.summary)) +
      '</p></div><span class="srw-count">' +
      escHtml(tl("{n} / {max} hired", { n: hired.length, max: role.max })) + "</span></header>" +
      (members ? '<div class="srw-roster">' + members + "</div>"
        : '<div class="srw-empty">' + escHtml(tl("No staff hired.")) + "</div>") +
      focusControl + field + "</section>";
  }

  function pageHtml() {
    var model = S && S.staffRework;
    if (!model) return '<div class="srw-page"><div class="srw-layout"><h2>' + escHtml(tl("Staff Rework")) + '</h2><p>' +
      escHtml(tl("Staff data is not available for this career.")) + "</p></div>";
    var cards = (model.roles || []).map(function (role) { return roleCard(role, model); }).join("");
    var auto = model.autoTrainUnlocked
      ? '<label><input type="checkbox" data-srw-setting="autoTrainEnabled"' + (model.autoTrainEnabled ? " checked" : "") + "> " +
        escHtml(tl("Enable Assistant Coach Auto-Train")) + "</label>"
      : '<span class="srw-locked">' + escHtml(tl("Hire an Assistant Coach to unlock Auto-Train.")) + "</span>";
    var fillSettingsLock = model.autoFillUnlocked ? "" : " disabled";
    var strategyLock = model.trainingStrategyUnlocked ? "" : " disabled";
    var preferenceNote = model.autoTrainUnlocked && !model.autoFillUnlocked
      ? '<span class="srw-locked">' + escHtml(tl("At Tier I, Auto-Train only processes manually filled sessions; it will not fill empty slots. Auto-Fill and skip-ceiling unlock at Tier II.")) + "</span>"
      : model.autoFillUnlocked && !model.trainingStrategyUnlocked
        ? '<span class="srw-locked">' + escHtml(tl("Tier III Assistant Coach unlocks slot-selection strategies.")) + "</span>"
        : "";
    var strategy = model.trainingStrategy || "random";
    var mediaAutomationEnabled = !!(model.mediaAutoAcceptSafeOffers || model.mediaRecommendSafeOffers);
    var mediaOfferMode = model.mediaAutoAcceptSafeOffers ? "auto"
      : model.mediaRecommendSafeOffers ? "recommend" : "manual";
    var mediaPreferences = model.mediaPreferencesUnlocked
      ? '<fieldset class="srw-options srw-media-options"><label class="srw-strategy"><span>' +
        escHtml(tl("Media offer handling")) + '</span><select data-srw-media-mode>' +
        '<option value="manual"' + (mediaOfferMode === "manual" ? " selected" : "") + ">" +
        escHtml(tl("Manual — I choose whether to accept offers")) + "</option>" +
        '<option value="auto"' + (mediaOfferMode === "auto" ? " selected" : "") + ">" +
        escHtml(tl("Automatically accept the highest-paying safe offer")) + "</option>" +
        '<option value="recommend"' + (mediaOfferMode === "recommend" ? " selected" : "") + ">" +
        escHtml(tl("Email me the highest-paying safe offer for each player")) + "</option>" +
        "</select></label>" +
        '<label><input type="checkbox" data-srw-setting="mediaScheduleBlockedReports"' +
        (mediaAutomationEnabled ? "" : " disabled") +
        (model.mediaScheduleBlockedReports ? " checked" : "") + "> " +
        escHtml(tl("Notify me when offers are blocked by the schedule or when players might miss games")) + "</label>" +
        '<label><input type="checkbox" data-srw-setting="mediaAutoAcceptReports"' +
        (!model.mediaAutoAcceptSafeOffers ? " disabled" : "") +
        (model.mediaAutoAcceptReports ? " checked" : "") + "> " +
        escHtml(tl("Report when players are automatically sent on media offers")) + "</label></fieldset>" +
        (!mediaAutomationEnabled
          ? '<span class="srw-locked">' + escHtml(tl("Enable automatic acceptance or recommendations to receive blocked-offer notifications.")) + "</span>"
          : "")
      : '<p class="srw-locked">' + escHtml(tl("Hire a Media Trainer to set media offer preferences.")) + "</p>";
    var financialPreferences = model.financialPreferencesUnlocked
      ? '<fieldset class="srw-options srw-financial-options"><label><input type="checkbox" data-srw-setting="autoManageFinances"' +
        (model.autoManageFinances ? " checked" : "") + "> " +
        escHtml(tl("Automatically manage the transfer and wage budget split")) + "</label>" +
        '<label class="srw-strategy"><span>' + escHtml(tl("Budget management policy")) +
        '</span><select data-srw-financial-policy>' +
        '<option value="shortfall"' + (model.autoManagePolicy === "shortfall" ? " selected" : "") + ">" +
        escHtml(tl("Correct payroll shortfalls only")) + "</option>" +
        '<option value="transfer-surplus"' + (model.autoManagePolicy === "transfer-surplus" ? " selected" : "") + ">" +
        escHtml(tl("Keep payroll covered; move excess wage allowance to transfers")) + "</option>" +
        "</select></label>" +
        '<label><input type="checkbox" data-srw-setting="sendMonthlyExpenseReport"' +
        (model.sendMonthlyExpenseReport ? " checked" : "") + "> " +
        escHtml(tl("Send a monthly expense report to my inbox")) + "</label></fieldset>" +
        '<span class="srw-locked">' +
        escHtml(tl("Budget automation runs only when the full payroll and the game's budget split can be verified. Expense reports summarize recorded transactions and show weekly payroll separately; they do not represent a complete bank statement.")) +
        "</span>"
      : '<p class="srw-locked">' + escHtml(tl("Hire a Financial Director to unlock Financial Preferences.")) + "</p>";
    var rent = model.monthlyRent
      ? '<div class="srw-stat"><b>' + escHtml(money(model.monthlyRent)) + '</b><span>' + escHtml(tl("monthly facility rent")) + "</span></div>"
      : "";
    var arrears = model.rentArrears > 0
      ? '<div class="srw-arrears">' + escHtml(tl("Outstanding rent: {money}", { money: money(model.rentArrears) })) +
        ' <button class="btn sm" data-srw-pay-rent>' + escHtml(tl("Pay now")) + "</button></div>"
      : "";
    var wageRoom = model.weeklyWageRoom != null && Number.isFinite(Number(model.weeklyWageRoom))
      ? money(model.weeklyWageRoom)
      : tl("Unavailable");
    var ban = model.facilityBanUntil
      ? '<div class="srw-ban">' + escHtml(tl("Facility access suspended until {date}.", { date: model.facilityBanUntil })) + "</div>"
      : "";
    return '<main class="srw-page"><div class="srw-layout"><header class="srw-head"><div class="srw-title"><h1>' +
      escHtml(tl("Club Staff")) +
      '</h1><p>' + escHtml(tl("Build your support team, choose their tiers and keep track of club costs.")) + "</p></div>" +
      '<div class="srw-stats"><div class="srw-stat"><b>' + escHtml(money(model.budget)) + '</b><span>' + escHtml(tl("club budget")) +
      '</span></div><div class="srw-stat"><b>' + escHtml(money(model.totalWage)) + '</b><span>' + escHtml(tl("weekly staff wages")) +
      '</span></div><div class="srw-stat"><b>' + escHtml(wageRoom) + '</b><span>' +
      escHtml(tl("weekly wage budget room")) + "</span></div>" + rent + "</div></header>" + ban + arrears +
      '<section class="srw-settings"><div class="srw-settings-head"><h2>' + escHtml(tl("Training preferences")) + '</h2><p>' +
      escHtml(tl("Choose how your Assistant Coach fills all five slots when Auto-Fill and Auto-Train are enabled.")) +
      '</p></div><fieldset class="srw-options"><label><input type="checkbox" data-srw-setting="autoFill"' +
      fillSettingsLock +
      (model.autoFill ? " checked" : "") + "> " + escHtml(tl("Auto-fill training slots")) + "</label>" +
      '<label><input type="checkbox" data-srw-setting="skipCapped"' + fillSettingsLock +
      (model.skipCapped ? " checked" : "") +
      "> " + escHtml(tl("Skip players at their training ceiling")) + "</label>" +
      '<label class="srw-strategy"><span>' + escHtml(tl("Slot selection strategy")) + '</span><select data-srw-training-strategy' +
      strategyLock + ">" +
      '<option value="random"' + (strategy === "random" ? " selected" : "") + '>' + escHtml(tl("Random eligible players (duplicates allowed)")) + "</option>" +
      '<option value="focus-repeat"' + (strategy === "focus-repeat" ? " selected" : "") + '>' + escHtml(tl("Repeat the fastest-growing player in all five slots")) + "</option>" +
      '<option value="focus-varied"' + (strategy === "focus-varied" ? " selected" : "") + '>' + escHtml(tl("Prioritize growth, vary players before duplicates")) + "</option>" +
      "</select></label>" + preferenceNote + auto + "</fieldset></section>" +
      '<section class="srw-settings"><div class="srw-settings-head"><h2>' +
      escHtml(tl("Media offer preferences")) + "</h2><p>" +
      escHtml(tl("Choose how to handle existing offers. Offers with known or uncertain schedule conflicts are skipped; new offers are never created automatically.")) +
      "</p></div>" + mediaPreferences + "</section>" +
      '<section class="srw-settings"><div class="srw-settings-head"><h2>' +
      escHtml(tl("Financial Preferences")) + "</h2><p>" +
      escHtml(tl("The Financial Director can help protect payroll, adjust the budget split under your chosen policy, and report on recorded monthly expenses.")) +
      "</p></div>" + financialPreferences + "</section>" +
      '<section class="srw-staff-section"><div class="srw-section-head"><div><h2>' + escHtml(tl("Your staff")) +
      '</h2><p>' + escHtml(tl("Manage your specialists and their contracts.")) + "</p></div></div>" +
      '<div class="srw-grid">' + cards + "</div></section></div></main>";
  }

  var previousTab = tabInnerHtml;
  tabInnerHtml = function () {
    if (tab === "staff-rework") return pageHtml();
    return previousTab.apply(this, arguments);
  };

  var previousTopbar = topbarHtml;
  topbarHtml = function () {
    var html = previousTopbar.apply(this, arguments);
    var button = '<button class="' + (tab === "staff-rework" ? "active" : "") +
      '" data-action="tab" data-tab="staff-rework">' + escHtml(tl("Staff")) + "</button>";
    var index = html.indexOf('data-tab="inbox"');
    if (index < 0) index = html.indexOf('data-tab="agency"');
    if (index < 0) index = html.indexOf('data-tab="setup"');
    if (index < 0) return html;
    var buttonStart = html.lastIndexOf("<button", index);
    return buttonStart < 0 ? html : html.slice(0, buttonStart) + button + html.slice(buttonStart);
  };

  function loanActionButton(action, attribute, id, label, disabled) {
    var offerStyle = action === "loan-accept" ? " srw-loan-accept"
      : action === "loan-decline" ? " srw-loan-decline" : "";
    return '<button type="button" class="btn sm' + offerStyle + '" data-srw-loan-action="' +
      escHtml(action) + '" data-srw-loan-' + attribute + '="' + escHtml(id) + '"' +
      (disabled ? " disabled" : "") + ">" + escHtml(tl(label)) + "</button>";
  }

  function nonYouthLoanPanelHtml() {
    var data = S && S.staffRework && S.staffRework.nonYouthLoans;
    if (!data) return "";
    var manager = data.manager || { hired: false, capacity: 0, activeCount: 0 };
    var players = (data.players || []).map(function (player) {
      var label = player.isUserPlayer ? tl("Your player-manager character cannot be loaned.")
        : player.loanListed ? tl("Listed for loan; offers arrive during transfer windows.")
        : player.eligible ? tl("Available to list for loan.")
          : tl("Cannot be loaned with one or fewer contract seasons.");
      var action = "";
      if (player.isUserPlayer) {
        action = "";
      } else if (player.loanListed) {
        action = loanActionButton("loan-unlist", "player", player.id, "Remove from loan list", false);
      } else if (manager.hired && player.eligible && data.available) {
        action = loanActionButton("loan-list", "player", player.id, "List for loan", false);
      }
      return '<div class="srw-loan-row srw-loan-player-row">' +
        '<div class="srw-loan-player-cell"><span class="srw-loan-mobile-label">' +
        escHtml(tl("Player")) + '</span><b>' + escHtml(player.name) + "</b></div>" +
        '<div class="srw-loan-player-cell"><span class="srw-loan-mobile-label">' +
        escHtml(tl("Contract")) + '</span><span>' + escHtml(tl("{n} seasons", {
          n: player.contractSeasons == null ? "?" : player.contractSeasons
        })) + "</span></div>" +
        '<div class="srw-loan-player-cell"><span class="srw-loan-mobile-label">' +
        escHtml(tl("Status")) + '</span><span>' + escHtml(label) + "</span></div>" +
        '<div class="srw-loan-player-action">' + (action || '<span class="srw-loan-no-action">-</span>') +
        "</div></div>";
    }).join("");
    var playersHtml = players.length
      ? '<div class="srw-loan-player-header"><span>' + escHtml(tl("Player")) +
        '</span><span>' + escHtml(tl("Contract")) + '</span><span>' +
        escHtml(tl("Status")) + '</span><span>' + escHtml(tl("Action")) +
        "</span></div>" + players
      : '<div class="srw-loan-empty">' + escHtml(tl("No eligible non-youth players.")) + "</div>";
    var offers = (data.offers || []).map(function (offer) {
      var canAccept = manager.hired && manager.activeCount < manager.capacity && data.available;
      return '<div class="srw-loan-row"><div><b>' + escHtml(offer.playerName) + " · " +
        escHtml(offer.clubName) + '</b><span>' +
        escHtml(tl("Loan length: {n} fixtures", { n: offer.fixtures })) + " · " +
        escHtml(tl("Wage split (you/host): {parent}% / {host}%", {
          parent: offer.wageSplit && offer.wageSplit.parentPercent,
          host: offer.wageSplit && offer.wageSplit.hostPercent
        })) + "</span></div><div>" +
        loanActionButton("loan-accept", "offer", offer.id, "Accept", !canAccept) +
        loanActionButton("loan-decline", "offer", offer.id, "Decline", false) +
        "</div></div>";
    }).join("");
    var active = (data.loans || []).map(function (loan) {
      return '<div class="srw-loan-row"><div><b>' + escHtml(loan.playerName) +
        " · " + escHtml(loan.hostClubName) + '</b><span>' +
        escHtml(loan.returnPending
          ? tl("Loan return pending: free a roster or import slot.")
          : tl("{n} fixtures remaining", { n: loan.fixturesRemaining })) +
        " · " + escHtml(tl("Wage split (you/host): {parent}% / {host}%", {
          parent: loan.wageSplit && loan.wageSplit.parentPercent,
          host: loan.wageSplit && loan.wageSplit.hostPercent
        })) +
        "</span></div>" + loanActionButton("loan-recall", "loan", loan.id, "Recall player", false) +
        "</div>";
    }).join("");
    var history = (data.history || []).map(function (loan) {
      return '<div class="srw-loan-history-row"><b>' + escHtml(loan.playerName) +
        "</b><span>" + escHtml(loan.hostClubName) + " · " +
        escHtml(loan.returnReason || "returned") + " · " +
        escHtml(loan.fixturesTotal) + " " + escHtml(tl("fixtures")) + "</span></div>";
    }).join("");
    var capacityText = manager.hired
      ? tl("Shared Loan Manager capacity: {active}/{capacity} youth and non-youth loans.", {
        active: manager.activeCount, capacity: manager.capacity
      })
      : tl("Hire a Loan Manager in Staff Rework to unlock loans.");
    return '<section class="srw-loan-management"><h2>' + escHtml(tl("Non-youth loans")) +
      '</h2><p>' + escHtml(capacityText) + " " +
      escHtml(tl("Offers are 10-50 fixtures in steps of five, limited by the host club's estimated fixtures before the seven-day season recall. Every completed host fixture counts.")) +
      '</p><h3>' + escHtml(tl("Players")) + '</h3><div class="srw-loan-list">' +
      playersHtml +
      '</div><h3>' + escHtml(tl("Incoming loan offers")) + '</h3><div class="srw-loan-list">' +
      (offers.length ? offers : '<div class="srw-loan-empty">' + escHtml(tl("No loan offers are available.")) + "</div>") +
      '</div><h3>' + escHtml(tl("Active non-youth loans")) + '</h3><div class="srw-loan-list">' +
      (active.length ? active : '<div class="srw-loan-empty">' + escHtml(tl("No active non-youth loans.")) + "</div>") +
      '</div><details><summary>' + escHtml(tl("Recent loan history")) + "</summary>" +
      (history.length ? history : '<div class="srw-loan-empty">' + escHtml(tl("No completed non-youth loans.")) + "</div>") +
      "</details></section>";
  }

  function financeLoanRowsHtml() {
    var staffLoans = S && S.staffRework && S.staffRework.nonYouthLoans &&
      S.staffRework.nonYouthLoans.loans;
    var youthLoans = S && S.youthAcademy && S.youthAcademy.loans;
    var loans = (Array.isArray(staffLoans) ? staffLoans : [])
      .concat(Array.isArray(youthLoans) ? youthLoans : []);
    var seen = {};
    var rows = loans.filter(function (loan) {
      if (!loan || loan.playerId == null || seen[String(loan.playerId)]) return false;
      seen[String(loan.playerId)] = true;
      return true;
    }).map(function (loan) {
      var split = loan.wageSplit || {};
      var parentPercent = Number(split.parentPercent);
      if (!Number.isInteger(parentPercent) || parentPercent < 0 || parentPercent > 100) {
        parentPercent = 0;
      }
      var amount = loan.parentWeeklyWage != null
        ? Math.max(0, Math.round(Number(loan.parentWeeklyWage) || 0))
        : Math.round(Math.max(0, Number(loan.playerWage) || 0) * parentPercent / 100);
      return '<div class="srw-fin-loan-row"><div><b>' + escHtml(loan.playerName) +
        '</b><small>' + escHtml(tl("On Loan at {club}; your club pays {percent}% of wages.", {
          club: loan.hostClubName || tl("Unknown club"),
          percent: parentPercent
        })) + '</small></div><b>' + escHtml(tl("{money} / wk", {
          money: exactMoney(amount)
        })) + "</b></div>";
    }).join("");
    if (!rows) return "";
    return '<div class="srw-fin-loans"><div class="srw-fin-loans-head">' +
      escHtml(tl("Players out on loan")) + "</div>" + rows + "</div>";
  }

  if (typeof financesViewHtml === "function") {
    var previousFinancesViewHtml = financesViewHtml;
    financesViewHtml = function () {
      var html = previousFinancesViewHtml.apply(this, arguments);
      var loanRows = financeLoanRowsHtml();
      if (!loanRows) return html;
      var slider = /<[^>]*class=["'][^"']*\bfin-slider\b[^"']*["'][^>]*>/i.exec(html);
      return slider
        ? html.slice(0, slider.index) + loanRows + html.slice(slider.index)
        : html + loanRows;
    };
  }

  var openedMediaRecommendationIds = [];
  if (typeof mediaDetailHtml === "function") {
    var previousMediaDetailHtml = mediaDetailHtml;
    mediaDetailHtml = function (offer) {
      var html = previousMediaDetailHtml.apply(this, arguments);
      var currentIds = S && S.staffRework && S.staffRework.mediaRecommendedOfferIds || [];
      if (!Array.isArray(currentIds)) currentIds = [];
      var recommendedIds = new Set(currentIds.concat(openedMediaRecommendationIds).map(String));
      if (!offer || !recommendedIds.has(String(offer.id))) return html;
      var badge = '<div class="srw-media-recommendation">' +
        escHtml(tl("Recommended by Media Trainer")) + "</div>";
      var index = html.indexOf('<div class="mo-mail">');
      if (index < 0) index = html.indexOf('<div class="mo-foot-row">');
      return index < 0 ? badge + html : html.slice(0, index) + badge + html.slice(index);
    };
  }

  document.addEventListener("click", function (event) {
    var target = event.target && event.target.closest
      ? event.target.closest("[data-srw-media-recommendations-open]")
      : null;
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    var ids = String(target.getAttribute("data-srw-media-offer-ids") || "")
      .split(",").filter(Boolean);
    var career = typeof C === "function" ? C() : null;
    var offers = career && Array.isArray(career.mediaOffers) ? career.mediaOffers : [];
    var available = ids.map(function (id) {
      return offers.find(function (offer) {
        var expiry = offer && String(offer.expires || "");
        var expired = /^\d{4}-\d{2}-\d{2}$/.test(expiry) &&
          career.currentDate && expiry < career.currentDate;
        return offer && String(offer.id) === id && !offer.accepted && !expired;
      });
    }).filter(Boolean);
    if (!available.length) {
      showToast(tl("These recommended media offers are no longer available."), "error");
      return;
    }
    if (typeof mediaPick === "undefined" || typeof bigList === "undefined" ||
        typeof render !== "function") {
      showToast(tl("The media offers screen is not available."), "error");
      return;
    }
    openedMediaRecommendationIds = available.map(function (offer) { return String(offer.id); });
    var offerId = available[0].id;
    mediaPick = Number.isFinite(Number(offerId)) ? Number(offerId) : offerId;
    bigList = "media";
    if (typeof officeOpen !== "undefined") officeOpen = false;
    if (typeof windowJustOpened !== "undefined") windowJustOpened = true;
    render();
  }, true);

  try {
    if (typeof transfersHtml === "function") {
      var previousTransfersHtml = transfersHtml;
      transfersHtml = function () {
        return previousTransfersHtml.apply(this, arguments) + nonYouthLoanPanelHtml();
      };
    } else {
      console.error("[hub+] Staff Rework could not find the Transfers screen for non-youth loans");
    }
  } catch (error) {
    console.error("[hub+] Staff Rework Transfers loan UI", error);
  }

  function addSquadLoanButtons(html) {
    var data = S && S.staffRework && S.staffRework.nonYouthLoans;
    if (!data) return html;
    var players = data.players || [];
    var canListPlayers = !!(data.available && data.manager && data.manager.hired);
    var openings = /<(div|tr|li)\b[^>]*>/gi;
    var edits = [];
    var visibleLoanedPlayers = {};
    var opening;
    while ((opening = openings.exec(html))) {
      var tag = opening[1].toLowerCase();
      var attributes = opening[0];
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
            return 'class=' + quote + classNames + " srw-squad-loaned-player" + quote;
          });
        } else {
          disabledOpening = disabledOpening.replace(/>$/, ' class="srw-squad-loaned-player">');
        }
        disabledOpening = disabledOpening.replace(/>$/, ' aria-disabled="true" tabindex="-1">');
        edits.push({ index: opening.index, length: attributes.length, html: disabledOpening });
        var statusHtml = tag === "tr"
          ? '<td class="srw-squad-loan-status">' + escHtml(tl("On Loan")) + "</td>"
          : '<span class="srw-squad-loan-status">' + escHtml(tl("On Loan")) + "</span>";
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
      if (!canListPlayers || !player.eligible) continue;
      var action = player.loanListed ? "loan-unlist" : "loan-list";
      var label = player.loanListed ? "Remove from loan list" : "Add to Loan List";
      var button = '<button type="button" class="btn ghost sm" data-srw-loan-action="' +
        action + '" data-srw-loan-player="' + escHtml(player.id) + '">' +
        escHtml(tl(label)) + "</button>";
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
            html: tag === "tr" ? '<td class="srw-loan-cell">' + button + "</td>"
              : '<div class="srw-squad-loan-action">' + button + "</div>"
          });
          break;
        }
      }
    }
    for (var index = edits.length - 1; index >= 0; index--) {
      var edit = edits[index];
      html = html.slice(0, edit.index) + edit.html +
        html.slice(edit.index + (edit.length || 0));
    }
    var missingLoanedPlayers = players.filter(function (player) {
      return player && player.loan && !visibleLoanedPlayers[String(player.id)];
    });
    if (missingLoanedPlayers.length) {
      var loanRows = missingLoanedPlayers.map(function (player) {
        return '<div class="srw-squad-loaned-player" data-srw-loaned-player="' +
          escHtml(player.id) + '" aria-disabled="true" tabindex="-1"><span>' +
          escHtml(player.name) + '</span><span class="srw-squad-loan-status">' +
          escHtml(tl("On Loan")) + "</span></div>";
      }).join("");
      html += '<section class="srw-squad-loaned-list"><h3>' +
        escHtml(tl("Players On Loan")) + "</h3>" + loanRows + "</section>";
    }
    return html;
  }

  try {
    if (typeof squadHtml === "function") {
      var previousSquadHtml = squadHtml;
      squadHtml = function () {
        return addSquadLoanButtons(previousSquadHtml.apply(this, arguments));
      };
    } else {
      console.error("[hub+] Staff Rework could not find the Squad screen for non-youth loans");
    }
  } catch (error) {
    console.error("[hub+] Staff Rework Squad loan UI", error);
  }

  function callStaff(command) {
    hubPlus.call("staff-rework", "staff", command).then(function (response) {
      if (!response || !response.ok) {
        showToast(tl("Error: {message}", { message: (response && response.error) || "Staff action failed." }), "error");
        return;
      }
      var result = response.result && response.result.staff;
      if (result && !result.ok) {
        showToast(tl("Error: {message}", { message: result.error }), "error");
        return;
      }
      if (response.snapshot) S = response.snapshot;
      render();
    }).catch(function (error) {
      showToast(tl("Error: {message}", { message: error.message }), "error");
    });
  }

  document.addEventListener("click", function (event) {
    var target = event.target && event.target.closest
      ? event.target.closest("[data-srw-hire], [data-srw-upgrade], [data-srw-fire], [data-srw-pay-rent], [data-srw-loan-action]")
      : null;
    if (!target || target.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    if (target.hasAttribute("data-srw-loan-action")) {
      var loanCommand = { op: target.getAttribute("data-srw-loan-action") };
      var playerId = target.getAttribute("data-srw-loan-player");
      var offerId = target.getAttribute("data-srw-loan-offer");
      var loanId = target.getAttribute("data-srw-loan-loan");
      if (playerId != null) loanCommand.playerId = Number(playerId);
      if (offerId != null) loanCommand.loanOfferId = Number(offerId);
      if (loanId != null) loanCommand.loanId = Number(loanId);
      callStaff(loanCommand);
    } else if (target.hasAttribute("data-srw-hire")) {
      var role = target.getAttribute("data-srw-hire");
      var tierInput = document.querySelector('[data-srw-tier="' + role + '"]');
      var nameInput = document.querySelector('[data-srw-name="' + role + '"]');
      callStaff({ op: "hire", role: role, tier: tierInput ? tierInput.value : "bad", name: nameInput ? nameInput.value : "" });
    } else if (target.hasAttribute("data-srw-upgrade")) {
      var upgradeRole = target.getAttribute("data-srw-role");
      var card = target.closest(".srw-card");
      var upgradeTier = card && card.querySelector('[data-srw-tier="' + upgradeRole + '"]');
      var upgradeName = card && card.querySelector('[data-srw-name="' + upgradeRole + '"]');
      callStaff({
        op: "hire",
        role: upgradeRole,
        tier: upgradeTier ? upgradeTier.value : "bad",
        name: upgradeName ? upgradeName.value : "",
        replaceId: Number(target.getAttribute("data-srw-upgrade"))
      });
    } else if (target.hasAttribute("data-srw-fire")) {
      callStaff({ op: "fire", id: Number(target.getAttribute("data-srw-fire")) });
    } else {
      callStaff({ op: "pay-rent" });
    }
  }, true);

  document.addEventListener("change", function (event) {
    var target = event.target;
    if (!target || !target.matches) return;
    if (target.matches("[data-srw-tier]")) {
      var card = target.closest(".srw-card");
      var effect = card && card.querySelector('[data-srw-effect="' + target.getAttribute("data-srw-tier") + '"]');
      var role = S && S.staffRework && S.staffRework.roles.find(function (item) {
        return item.key === target.getAttribute("data-srw-tier");
      });
      var tier = role && role.tiers.find(function (item) { return item.key === target.value; });
      if (effect && tier) effect.textContent = tl(tier.desc);
      if (card && role && tier) {
        var selectedRank = TIER_RANK[tier.key];
        var warningText = "";
        var hireButton = card.querySelector("[data-srw-hire]");
        if (hireButton) {
          var currentTier = hireButton.getAttribute("data-srw-current-tier");
          var currentRank = currentTier ? TIER_RANK[currentTier] : -1;
          var currentWage = Number(hireButton.getAttribute("data-srw-current-wage")) || 0;
          var higherTierSelected = currentRank < 0 || selectedRank > currentRank;
          var wageAffordable = canAffordWeeklyWage(S.staffRework, tier.wage - currentWage);
          hireButton.disabled = !higherTierSelected || !wageAffordable;
          hireButton.title = !higherTierSelected
            ? tl("Choose a higher tier to upgrade.")
            : !wageAffordable ? weeklyWageWarning(S.staffRework, tier.wage - currentWage) : "";
          if (higherTierSelected && !wageAffordable) {
            warningText = weeklyWageWarning(S.staffRework, tier.wage - currentWage);
          }
        }
        Array.prototype.forEach.call(card.querySelectorAll("[data-srw-upgrade]"), function (button) {
          if (button.getAttribute("data-srw-can-upgrade") !== "true") return;
          var memberTier = button.getAttribute("data-srw-current-tier");
          var memberRank = TIER_RANK[memberTier];
          var memberWage = Number(button.getAttribute("data-srw-current-wage")) || 0;
          var higherTierSelected = selectedRank > memberRank;
          var wageAffordable = canAffordWeeklyWage(S.staffRework, tier.wage - memberWage);
          button.disabled = !higherTierSelected || !wageAffordable;
          button.title = !higherTierSelected
            ? tl("Choose a higher tier to upgrade.")
            : !wageAffordable ? weeklyWageWarning(S.staffRework, tier.wage - memberWage) : "";
          if (higherTierSelected && !wageAffordable && !warningText) {
            warningText = weeklyWageWarning(S.staffRework, tier.wage - memberWage);
          }
        });
        var warning = card.querySelector("[data-srw-wage-warning]");
        if (warning) {
          warning.textContent = warningText;
          warning.hidden = !warningText;
        }
      }
      return;
    }
    if (target.matches("[data-srw-training-strategy]")) {
      callStaff({ op: "settings", trainingStrategy: target.value });
      return;
    }
    if (target.matches("[data-srw-playstyle-focus]")) {
      callStaff({ op: "playstyle-focus", focus: target.value });
      return;
    }
    if (target.matches("[data-srw-financial-policy]")) {
      callStaff({ op: "settings", autoManagePolicy: target.value });
      return;
    }
    if (target.matches("[data-srw-media-mode]")) {
      callStaff({
        op: "settings",
        mediaAutoAcceptSafeOffers: target.value === "auto",
        mediaRecommendSafeOffers: target.value === "recommend"
      });
      return;
    }
    if (!target.matches("[data-srw-setting]")) return;
    var key = target.getAttribute("data-srw-setting");
    var command = { op: "settings" };
    command[key] = !!target.checked;
    callStaff(command);
  }, true);

  var style = document.createElement("style");
  style.textContent = ".srw-page{height:100%;overflow:auto;box-sizing:border-box;padding:clamp(22px,3vw,44px);color:var(--text)}.srw-layout{width:100%;max-width:1600px;margin:0 auto}" +
    ".srw-head{display:flex;flex-direction:column;gap:22px;margin-bottom:30px}.srw-title h1{margin:0;font-size:clamp(28px,3vw,38px);letter-spacing:-.03em}.srw-title p,.srw-card p,.srw-settings-head p,.srw-section-head p{margin:7px 0 0;color:var(--text-dim);font-size:var(--f-small);line-height:1.55}" +
    ".srw-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.srw-stat{display:flex;flex-direction:column;justify-content:center;min-height:76px;padding:14px 17px;background:var(--panel-2);border:1px solid var(--rule);border-radius:11px}.srw-stat b{font-size:21px;line-height:1.25}.srw-stat span{margin-top:4px;font-size:var(--f-tiny);color:var(--text-dim)}" +
    ".srw-settings{display:flex;justify-content:space-between;align-items:flex-start;gap:22px;padding:18px 20px;margin-bottom:30px;background:var(--panel-2);border:1px solid var(--rule);border-radius:12px}.srw-settings-head h2,.srw-section-head h2{margin:0;font-size:18px}.srw-options{display:flex;gap:12px 22px;flex-wrap:wrap;justify-content:flex-end;font-size:var(--f-small);border:0;min-width:0;margin:0;padding:0}.srw-options:disabled{opacity:.62}.srw-options label{display:flex;align-items:center;gap:8px;min-height:30px}.srw-options input{width:16px;height:16px;accent-color:var(--accent,#5b8def)}.srw-options .srw-strategy{align-items:flex-start;flex-direction:column;gap:5px;min-width:230px}.srw-strategy select{max-width:100%;padding:8px 10px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}.srw-locked{color:var(--text-dim)}" +
    ".srw-section-head{margin-bottom:15px}.srw-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;align-items:start}.srw-grid>.srw-card-multiple{grid-column:1/-1}.srw-card{display:block;position:relative;min-width:0;padding:22px;background:var(--card,var(--panel-2));border:1px solid var(--rule);border-radius:13px;overflow:visible}.srw-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:16px;border-bottom:1px solid var(--rule)}.srw-card-title{flex:1 1 auto;min-width:0}.srw-card h3{margin:0;font-size:19px;letter-spacing:-.01em}.srw-count{flex-shrink:0;padding:5px 9px;border-radius:20px;background:var(--panel);font-size:var(--f-tiny);color:var(--text-dim);white-space:nowrap}.srw-empty{padding:15px 0;color:var(--text-dim);font-size:var(--f-small)}" +
    ".srw-card .srw-roster{display:grid;grid-template-columns:minmax(0,1fr);margin-top:6px}.srw-card .srw-member{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:14px;padding:12px 0;border-bottom:1px solid var(--rule)}.srw-card .srw-roster .srw-member:last-child{border-bottom:0}.srw-card .srw-member-main{display:flex;flex-direction:column;min-width:0;gap:4px}.srw-member-title{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}.srw-member-title b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--f-body,15px)}.srw-tier{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;border:1px solid var(--rule);background:var(--panel);color:var(--text-dim);font-size:var(--f-tiny);font-weight:700;white-space:nowrap}.srw-tier-best{color:var(--accent,#5b8def);border-color:currentColor}.srw-member-wage,.srw-member-effect{font-size:var(--f-tiny);color:var(--text-dim);line-height:1.45}.srw-card .srw-member-actions{display:flex;gap:7px;flex-shrink:0}.srw-member-actions .srw-upgrade{background:#2563eb!important;border-color:#2563eb!important;color:#fff!important}.srw-member-actions .srw-upgrade:hover:not(:disabled){background:#1d4ed8!important;border-color:#1d4ed8!important}.srw-member-actions .srw-fire{background:#b91c1c!important;border-color:#b91c1c!important;color:#fff!important}.srw-member-actions .srw-fire:hover{background:#991b1b!important;border-color:#991b1b!important}.srw-member-actions button:disabled{opacity:.5;cursor:not-allowed}" +
    ".srw-hire,.srw-limit{margin-top:18px;padding-top:18px;border-top:1px solid var(--rule)}.srw-hire-head{margin-bottom:10px;font-size:var(--f-small);font-weight:700;color:var(--text-dim)}.srw-limit b{display:block;font-size:var(--f-small);color:var(--text)}.srw-limit span{display:block;margin-top:4px;font-size:var(--f-tiny);color:var(--text-dim);line-height:1.5}.srw-controls{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:10px}.srw-controls-compact{grid-template-columns:minmax(0,1fr);margin-top:12px}.srw-field{display:flex;flex-direction:column;gap:5px;min-width:0}.srw-field>span{font-size:var(--f-tiny);color:var(--text-dim)}.srw-controls select,.srw-controls input{width:100%;min-width:0;box-sizing:border-box;padding:11px 12px;border:1px solid var(--rule);border-radius:8px;background:var(--panel);color:var(--text);font:inherit}.srw-hire-btn{grid-column:1/-1;min-height:42px;white-space:nowrap}.srw-effect{padding:10px 12px;margin-top:10px;border-radius:8px;background:var(--panel);font-size:var(--f-tiny);color:var(--text-dim);line-height:1.5}.srw-effect b{display:block;margin-bottom:3px;color:var(--text)}" +
    ".srw-exp{width:100%;max-width:420px;margin:10px 0;border-collapse:collapse}.srw-exp td{padding:5px 8px;border-bottom:1px solid rgba(0,0,0,.12)}.srw-exp-v{text-align:right;white-space:nowrap}.srw-exp-t td{font-weight:800;border-bottom:none}" +
    ".rlc-rent{margin:6px 0 2px;font-size:12px;font-weight:700;opacity:.85}" +
    ".srw-arrears,.srw-ban{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 12px;padding:12px 15px;background:rgba(220,38,38,.12);border:1px solid rgba(220,38,38,.35);border-radius:9px}" +
    ".srw-loan-management{padding:18px 22px;margin-top:18px;border:1px solid var(--rule);border-radius:11px;background:var(--panel-2)}.srw-loan-management h2{margin:0 0 6px}.srw-loan-management h3{margin:18px 0 8px;font-size:var(--f-small)}.srw-loan-management p,.srw-loan-empty,.srw-loan-history-row span{color:var(--text-dim);font-size:var(--f-tiny);line-height:1.5}.srw-loan-list{display:flex;flex-direction:column;gap:7px}.srw-loan-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}.srw-loan-row>div:first-child{min-width:0}.srw-loan-row span,.srw-loan-history-row span{display:block;margin-top:3px}.srw-loan-row>div:last-child{display:flex;gap:6px;flex-shrink:0}.srw-loan-management details{margin-top:12px}.srw-loan-history-row{padding:8px 0;border-bottom:1px solid var(--rule)}.srw-squad-loan-action{margin-top:6px}.srw-loan-cell{vertical-align:middle}.srw-loan-accept{background:#2563eb!important;border-color:#2563eb!important;color:#fff!important}.srw-loan-accept:hover:not(:disabled){background:#1d4ed8!important;border-color:#1d4ed8!important}.srw-loan-accept:disabled{opacity:.5;cursor:not-allowed}.srw-loan-decline{background:#b91c1c!important;border-color:#b91c1c!important;color:#fff!important}.srw-loan-decline:hover{background:#991b1b!important;border-color:#991b1b!important}.srw-squad-loaned-player{opacity:.5;color:var(--text-dim);pointer-events:none;user-select:none;cursor:not-allowed}.srw-squad-loaned-list{margin-top:12px;padding-top:10px;border-top:1px solid var(--rule)}.srw-squad-loaned-list h3{margin:0 0 8px;color:var(--text-dim);font-size:var(--f-small)}.srw-squad-loan-status{display:block;color:var(--text-dim);font-size:var(--f-tiny)}" +
    ".srw-loan-player-header,.srw-loan-player-row{display:grid;grid-template-columns:minmax(150px,1.1fr) minmax(110px,.65fr) minmax(220px,2fr) minmax(120px,auto);align-items:center;gap:12px}.srw-loan-player-header{padding:0 12px;color:var(--text-dim);font-size:var(--f-tiny);font-weight:700;text-transform:uppercase;letter-spacing:.04em}.srw-loan-player-row>div{min-width:0}.srw-loan-player-cell>span:not(.srw-loan-mobile-label){color:var(--text-dim);font-size:var(--f-tiny);line-height:1.45}.srw-loan-mobile-label{display:none}.srw-loan-player-action{justify-content:flex-end}.srw-loan-no-action{color:var(--text-dim)}" +
    "@media(max-width:900px){.srw-settings{align-items:flex-start;flex-direction:column}.srw-options{justify-content:flex-start}.srw-grid{grid-template-columns:1fr}.srw-grid>.srw-card-multiple{grid-column:auto}.srw-loan-player-header,.srw-loan-player-row{grid-template-columns:minmax(130px,1fr) minmax(95px,.7fr) minmax(160px,1.5fr) auto;gap:8px}}" +
    "@media(max-width:560px){.srw-page{padding:18px}.srw-card{padding:17px}.srw-card .srw-member{grid-template-columns:minmax(0,1fr)}.srw-card .srw-member-actions{width:100%}.srw-member-actions .btn{flex:1}.srw-controls{grid-template-columns:1fr}.srw-hire-btn{grid-column:auto}.srw-arrears,.srw-ban{align-items:flex-start;flex-direction:column}.srw-loan-player-header{display:none}.srw-loan-player-row{grid-template-columns:minmax(0,1fr) minmax(90px,auto);gap:10px}.srw-loan-player-cell{display:flex;flex-direction:column;gap:3px}.srw-loan-mobile-label{display:block;color:var(--text-dim);font-size:10px;font-weight:700;text-transform:uppercase}.srw-loan-player-row>.srw-loan-player-cell:nth-child(3){grid-column:1/-1}.srw-loan-player-action{grid-column:1/-1;justify-content:flex-start!important}}";
  style.textContent += ".srw-fin-loans{padding:11px 0;border-top:1px solid var(--rule)}.srw-fin-loans-head{margin-bottom:5px;color:var(--text-dim);font-size:var(--f-tiny);font-weight:800;text-transform:uppercase;letter-spacing:.04em}.srw-fin-loan-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:8px 0;border-bottom:1px solid var(--rule)}.srw-fin-loan-row>div{min-width:0}.srw-fin-loan-row small{display:block;margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}.srw-fin-loan-row>b{flex-shrink:0;white-space:nowrap}";
  style.textContent += ".srw-media-rec-mail{margin-top:14px}.srw-media-recommendation{margin:10px 0;padding:9px 12px;border:1px solid var(--accent,#5b8def);border-radius:8px;background:color-mix(in srgb,var(--accent,#5b8def) 12%,transparent);color:var(--text);font-size:var(--f-small);font-weight:800}";
  style.textContent += ".srw-wage-warning{display:block;margin-top:9px;color:var(--danger,#b91c1c);font-size:var(--f-tiny);line-height:1.5}.srw-wage-warning[hidden]{display:none!important}";
  document.head.appendChild(style);
})();
