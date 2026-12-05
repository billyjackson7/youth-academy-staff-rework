"use strict";

(function () {
  var reportScoutFilter = "all";
  var academyPanelOpen = false;
  var countrySearchText = "";
  var selectedCountry = "";
  var selectedScoutId = "";
  var academyBuildingSelected = false;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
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

  function academyBuildingCard() {
    var data = academy();
    if (!data) return "";
    var owned = data.tier > 0;
    var cost = owned ? data.nextUpgradeCost : data.initialCost;
    var affordable = Number(data.budget) >= Number(cost);
    var details = owned
      ? tl("Academy Tier {n}", { n: data.tier }) + " · " +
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
      ? tl("Academy Tier {n}", { n: data.tier }) + " · " +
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
    } else {
      html += businessRow(tl("Starting capacity"), tl("{n} youth players", { n: capacity }));
    }
    html += "</div><div class=\"fac-act\">";
    if (data.tier >= 3) {
      html += '<div class="fac-done">' + esc(tl("Tier III reached")) + "</div>";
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

  function assignmentHtml(data) {
    if (!data.assignments.length) return '<div class="ya-empty">' + esc(tl("No academy scouts are assigned yet.")) + "</div>";
    return data.assignments.map(function (item) {
      var tier = ({ bad: "I", mid: "II", best: "III" })[item.scoutTier];
      var staffStatus = tier
        ? tl("Scout tier: {tier}", { tier: tier })
        : tl("This hired Scout is no longer available. Remove this assignment.");
      return '<div class="ya-assignment"><div><b>' + esc(item.scoutName) + '</b><span>' +
        esc(item.country ? item.country + " · " : "") + esc(item.regionName) + " · " + esc(styleLabel(item.playstyle)) + '</span><small>' +
        esc(staffStatus) + " · " + esc(tl("One report: {month}", { month: item.nextReportMonth })) + '</small></div><button type="button" class="btn sm" data-ya-action="unassign" data-assignment="' +
        esc(item.id) + '">' + esc(tl("Remove")) + "</button></div>";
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
    var staffDetails = scoutTier
      ? tl("Scout tier: {tier}", { tier: scoutTier })
      : tl("No hired scout - standard estimate");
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
    var countryList = document.querySelector("[data-ya-country-list]");
    if (regionLabel) {
      regionLabel.textContent = country
        ? tl("Scout region: {region}", { region: country.regionName })
        : tl("Choose a country to see its scouting region.");
    }
    if (assignButton) assignButton.disabled = !country || !scoutSelect || !scoutSelect.value;
    if (countryList && data) countryList.innerHTML = countryOptions(data, countrySearchText);
    updateScoutSearchCost(data);
  }

  function scoutSearchCostText(data) {
    var selectedScout = (data && data.scouts || []).find(function (scout) {
      return String(scout.id) === selectedScoutId;
    });
    var selectedCountryData = (data && data.countries || []).find(function (country) {
      return country.name === selectedCountry;
    });
    var costData = selectedScout && (data.scoutSearchCosts || []).find(function (cost) {
      return String(cost.id) === String(selectedScout.id);
    });
    if (!selectedScout || !selectedCountryData || !costData) {
      return tl("Choose a country and Scout to see the exact search cost.");
    }
    var sameRegion = String(selectedCountryData.region).toLowerCase().replace(/_b$/, "") ===
      String(data.clubRegion || "").toLowerCase().replace(/_b$/, "");
    var searchCost = sameRegion ? costData.sameRegionCost : costData.differentRegionCost;
    return tl("Scout search cost: {cost}", { cost: money(searchCost) }) + " · " +
      tl(sameRegion ? "Same-region search" : "Different-region search");
  }

  function updateScoutSearchCost(data) {
    var costLabel = document.querySelector("[data-ya-scout-cost]");
    if (costLabel) costLabel.textContent = scoutSearchCostText(data || academy());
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
      var contractWage = Number(data.academyContractWage);
      if (!Number.isFinite(contractWage)) contractWage = 100;
      var wageRoom = Number(data.weeklyWageRoom);
      var canContract = data.rosterSpace > 0 && data.weeklyWageRoom != null &&
        Number.isFinite(wageRoom) && wageRoom >= 0 && wageRoom >= contractWage;
      return '<div class="ya-roster-row"><div><b>' + esc(prospect.name) + '</b><span>' +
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
        '</div><div class="ya-prospect-actions">' +
        '<button type="button" class="btn primary sm" data-ya-action="contract" data-academy-prospect="' +
        esc(prospect.id) + '"' + (canContract ? "" : " disabled") + ">" +
        esc(tl("Sign 2-year contract")) + '</button><button type="button" class="btn sm" data-ya-action="remove" data-academy-prospect="' +
        esc(prospect.id) + '">' + esc(tl("Remove")) + "</button></div></div>";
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

  function transfersOption(data) {
    var unlocked = data.tier > 0;
    var summary = unlocked
      ? tl("Open scouting, reports, and your youth roster.")
      : tl("Build the facility in Club Business to unlock scouting.");
    var rent = unlocked
      ? '<small>' + esc(tl("Monthly academy rent: {money}", { money: money(data.monthlyRent) })) + "</small>"
      : "";
    return '<section class="ya-entry"><button type="button" class="ya-entry-button" data-ya-open' +
      (unlocked ? "" : " disabled aria-disabled=\"true\"") + ' aria-expanded="' +
      (academyPanelOpen ? "true" : "false") + '"><span><b>' + esc(tl("Youth Academy")) +
      '</b><small>' + esc(summary) + "</small>" + rent + '</span><span class="ya-entry-state">' +
      esc(unlocked ? tl(academyPanelOpen ? "Hide academy" : "Manage academy") : tl("Facility not built")) +
      "</span></button></section>";
  }

  function transfersPanel() {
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
        return '<option value="' + esc(scout.id) + '"' +
          (String(scout.id) === selectedScoutId ? " selected" : "") + ">" + esc(scout.name) + " · " +
          esc(tl("Scout tier: {tier}", { tier: tier })) + "</option>";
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
        : tl("No reports yet. Pay for a Scout search to receive one report next month.")) + "</div>";
    var countryIsValid = data.countries.some(function (country) {
      return country.name === selectedCountry;
    });
    var costPreview = scoutSearchCostText(data);
    var contractWage = Number(data.academyContractWage);
    if (!Number.isFinite(contractWage)) contractWage = 100;
    var wageRoom = data.weeklyWageRoom != null && Number.isFinite(Number(data.weeklyWageRoom))
      ? money(data.weeklyWageRoom)
      : tl("Unavailable");
    var panel = '<section class="ya-transfer"><header class="ya-header"><div><h2>' + esc(tl("Youth Academy")) +
      '</h2><p>' + esc(tl("Choose a country and playstyle. Paying for a Scout search sends one report; the Scout must be paid for again before the next search.")) +
      '</p></div><span class="ya-capacity">' + esc(tl("{n} of {max} academy places used", {
        n: data.placesUsed, max: data.capacity
      })) + "</span></header>" +
      '<div class="ya-assign-form"><label class="ya-country-picker">' + esc(tl("Search countries")) +
      '<input type="search" data-ya-country autocomplete="off" value="' + esc(countrySearchText) +
      '" placeholder="' + esc(tl("Type a country name")) + '"><div class="ya-country-list" data-ya-country-list role="listbox">' +
      countryOptions(data, countrySearchText) + '</div><small data-ya-country-region>' +
      esc(selectedCountry
        ? tl("Scout region: {region}", {
          region: (data.countries.find(function (item) { return item.name === selectedCountry; }) || {}).regionName || ""
        })
        : tl("Choose a country to see its scouting region.")) +
      '</small></label><label>' + esc(tl("Playstyle")) + '<select data-ya-style>' + styles +
      '</select></label><label>' + esc(tl("Hired Scout")) + '<select data-ya-scout>' + scoutOptions +
      '</select><small class="ya-scout-cost" data-ya-scout-cost>' + esc(costPreview) +
      '</small></label><button type="button" class="btn primary" data-ya-action="assign"' +
      (countryIsValid && selectedScoutId ? "" : " disabled") + ">" +
      esc(tl("Assign scout")) + "</button>" + (scoutMessage
        ? '<small class="ya-scout-message">' + esc(scoutMessage) + "</small>"
        : "") + "</div>" +
      '<div class="ya-columns"><div><h3>' + esc(tl("Assigned scouts")) + '</h3><div class="ya-assignments">' +
      assignmentHtml(data) + '</div><h3>' + esc(tl("Academy roster ({n}/{max})", {
        n: data.placesUsed, max: data.capacity
      })) + '</h3><p class="ya-roster-note">' +
      esc(tl("If hired, the Youth Development Coach gives Academy prospects a weekly chance to improve.")) +
        '</p><p class="ya-roster-note">' +
        esc(tl("Signing an Academy prospect adds {wage} to weekly wages; remaining wage budget room: {room}.", {
          wage: money(contractWage), room: wageRoom
        })) + '</p><div class="ya-roster">' +
      rosterHtml(data) + '</div></div><div><header class="ya-reports-header"><h3>' + esc(tl("Scouting reports")) +
      '</h3><label>' + esc(tl("Filter reports by scout")) + '<select data-ya-report-filter>' +
      reportFilterOptions(data) + '</select></label></header><div class="ya-reports">' + reports + "</div></div></div>" +
      loanManagementHtml(data);
    if (data.placesUsed >= data.capacity) panel += '<div class="ya-notice">' + esc(tl("Academy capacity reached. Upgrade the facility to sign more players.")) + "</div>";
    if (!data.rosterSpace) panel += '<div class="ya-notice">' + esc(tl("The club's normal roster is full.")) + "</div>";
    if (data.weeklyWageRoom == null || !Number.isFinite(Number(data.weeklyWageRoom))) {
      panel += '<div class="ya-notice">' + esc(tl("Club wage budget could not be verified; signing is disabled.")) + "</div>";
    } else if (Number(data.weeklyWageRoom) < 0 || Number(data.weeklyWageRoom) < contractWage) {
      panel += '<div class="ya-notice">' + esc(tl("Not enough weekly wage budget room to sign Academy prospects.")) + "</div>";
    }
    return panel + "</section>";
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

  function runAction(payload) {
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
      if (payload.op === "sign" && result.player) {
        showToast(tl("Youth player signed: {name}.", { name: result.player.name }));
      } else if (payload.op === "loan-accept" && result.loan) {
        showToast(tl("Loan accepted for {name}.", { name: result.loan.playerName }));
      } else if (payload.op === "loan-recall" && result.playerName) {
        showToast(tl("Loan ended; {name} has returned.", { name: result.playerName }));
      }
      render();
    }).catch(function (error) {
      showToast(tl("Error: {message}", { message: error.message }), "error");
    });
  }

  try {
    if (typeof BIG_LISTS !== "undefined" && BIG_LISTS["rlc-biz"] && typeof BIG_LISTS["rlc-biz"].render === "function") {
      var businessView = BIG_LISTS["rlc-biz"].render;
      BIG_LISTS["rlc-biz"].render = function () {
        return renderBusinessWithAcademy(businessView.apply(this, arguments));
      };
    } else {
      console.error("[hub+] youth academy could not find the Club Business window");
    }
  } catch (error) {
    console.error("[hub+] youth academy business UI", error);
  }

  try {
    if (typeof transfersHtml === "function") {
      var originalTransfers = transfersHtml;
      transfersHtml = function () {
        var html = originalTransfers.apply(this, arguments);
        var data = academy();
        return '<div class="ya-transfer-page">' + html +
          (data ? transfersOption(data) : "") + transfersPanel() + "</div>";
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
        return '<div class="ya-squad-page">' +
          addSquadLoanButtons(originalSquad.apply(this, arguments)) + "</div>";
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
      var rows = report.prospects.map(function (prospect) {
        return "<tr><td>" + esc(prospect.name) + "</td><td>15</td><td>" + esc(ratingRange(prospect)) +
          "</td><td>" + esc(potentialRange(prospect)) + "</td><td>" +
          esc(styleProfileLabel(prospect.styleProfile, prospect.style)) + "</td></tr>";
      }).join("");
      return '<div class="ya-mail"><p>' + esc(tl("Scout found {n} prospects in {region} for {month}.", {
        n: report.prospects.length, region: location, month: report.month
      })) + '</p><table><thead><tr><th>' + esc(tl("Prospect")) + '</th><th>' + esc(tl("Age")) +
        '</th><th>' + esc(tl("Rating")) + '</th><th>' + esc(tl("Potential")) +
        '</th><th>' + esc(tl("Playstyle")) + "</th></tr></thead><tbody>" + rows +
        '</tbody></table><p>' + esc(tl("Visit Transfers > Youth Academy to review and sign prospects.")) + "</p></div>";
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
    var academyCard = event.target && event.target.closest
      ? event.target.closest("[data-ya-business-pick]") : null;
    if (academyCard) {
      event.preventDefault();
      event.stopPropagation();
      academyBuildingSelected = true;
      render();
      return;
    }
    var businessCard = event.target && event.target.closest
      ? event.target.closest('[data-action="rlc-biz-pick"]') : null;
    if (businessCard && academyBuildingSelected) {
      academyBuildingSelected = false;
      render();
      return;
    }
    var openButton = event.target && event.target.closest ? event.target.closest("[data-ya-open]") : null;
    if (openButton && !openButton.disabled) {
      event.preventDefault();
      event.stopPropagation();
      academyPanelOpen = !academyPanelOpen;
      render();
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
      runAction({
        op: "assign",
        country: country && country.value,
        playstyle: style && style.value,
        scoutId: scout && Number(scout.value)
      });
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
      runAction({ op: action, academyProspectId: Number(academyProspect) });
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

  document.addEventListener("input", function (event) {
    var input = event.target && event.target.closest ? event.target.closest("[data-ya-country]") : null;
    if (input) updateCountryRegion(input);
  }, true);

  document.addEventListener("change", function (event) {
    var filter = event.target && event.target.closest ? event.target.closest("[data-ya-report-filter]") : null;
    if (filter) {
      reportScoutFilter = filter.value;
      render();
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
    }
  }, true);

  var style = document.createElement("style");
  style.textContent =
    ".ya-transfer-page{height:100%;min-height:0;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding-bottom:18px}.ya-business{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:13px 15px;margin-top:12px;border:1px solid var(--rule);border-radius:10px;background:var(--panel-2)}.ya-business h3,.ya-header h2{margin:0;font-size:16px}.ya-business p,.ya-header p{margin:4px 0;color:var(--text-dim);font-size:var(--f-small);line-height:1.45}.ya-business small,.ya-max{display:block;margin-top:4px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-business-action{display:flex;align-items:center;gap:8px;flex-shrink:0}" +
    ".ya-entry{margin:12px 0 0;border:1px solid var(--rule);border-radius:10px;background:var(--panel-2);color:var(--text)}.ya-entry-button{display:flex;width:100%;align-items:center;justify-content:space-between;gap:14px;padding:12px 15px;border:0;border-radius:inherit;background:transparent;color:inherit;text-align:left;font:inherit}.ya-entry-button:not(:disabled){cursor:pointer}.ya-entry-button:disabled{opacity:.55;cursor:not-allowed}.ya-entry-button span:first-child{min-width:0}.ya-entry-button b,.ya-entry-button small{display:block}.ya-entry-button small{margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-entry-state{flex-shrink:0;color:var(--text-dim);font-size:var(--f-tiny)}.ya-transfer{margin:12px 0 0;padding:18px;border:1px solid var(--rule);border-radius:12px;background:var(--panel-2);color:var(--text)}.ya-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:14px}.ya-capacity{padding:5px 9px;border-radius:20px;background:var(--panel);font-size:var(--f-tiny);white-space:nowrap}.ya-assign-form{display:grid;grid-template-columns:minmax(150px,1fr) minmax(150px,1fr) auto;gap:10px;align-items:end;padding:12px;margin-bottom:16px;border:1px solid var(--rule);border-radius:9px}.ya-assign-form label,.ya-prospect-actions label{display:flex;flex-direction:column;gap:5px;font-size:var(--f-tiny);color:var(--text-dim)}.ya-assign-form select,.ya-prospect-actions input{min-width:0;padding:8px 9px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}.ya-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:20px}.ya-columns h3{margin:12px 0 8px;font-size:14px}.ya-assignments,.ya-reports,.ya-roster{display:flex;flex-direction:column;gap:7px}.ya-assignment,.ya-prospect,.ya-roster-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 10px;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}.ya-assignment>div,.ya-prospect-main,.ya-roster-row{min-width:0}.ya-assignment span,.ya-assignment small,.ya-prospect-main span,.ya-prospect-main small,.ya-roster-row span,.ya-roster-row small{display:block;margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-report{margin-bottom:10px;padding:10px;border:1px solid var(--rule);border-radius:9px;background:var(--panel)}.ya-report header{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:7px}.ya-report header span,.ya-report header small{display:block;margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-prospect-actions{display:flex;align-items:end;gap:6px;flex-shrink:0}.ya-prospect-actions input{width:88px}.ya-status{font-size:var(--f-tiny);font-weight:700;color:var(--text-dim)}.ya-empty,.ya-notice{padding:10px 12px;color:var(--text-dim);font-size:var(--f-small)}.ya-notice{margin-top:8px;color:#b45309}.ya-mail table{width:100%;margin:10px 0;border-collapse:collapse}.ya-mail th,.ya-mail td{padding:6px 8px;text-align:left;border-bottom:1px solid var(--rule)}.ya-mail th{font-size:var(--f-tiny);color:var(--text-dim)}" +
    "@media(max-width:850px){.ya-columns{grid-template-columns:1fr}.ya-assign-form{grid-template-columns:1fr 1fr}.ya-assign-form button{grid-column:1/-1}}@media(max-width:560px){.ya-business,.ya-header{align-items:flex-start;flex-direction:column}.ya-assign-form{grid-template-columns:1fr}.ya-assign-form button{grid-column:auto}.ya-prospect{align-items:flex-start;flex-direction:column}.ya-prospect-actions{flex-wrap:wrap}.ya-transfer{padding:12px}}";
  style.textContent +=
  ".ya-transfer{max-width:100%;box-sizing:border-box}.ya-assign-form{grid-template-columns:minmax(0,1.5fr) minmax(150px,1fr) auto}.ya-assign-form input,.ya-assign-form select{box-sizing:border-box;width:100%;min-width:0;padding:8px 9px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}.ya-country-picker small{min-height:1.2em;font-size:var(--f-tiny)}.ya-country-list{max-height:180px;overflow-y:auto;overscroll-behavior:contain;margin-top:5px;border:1px solid var(--rule);border-radius:7px;background:var(--panel)}.ya-country-choice{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border:0;border-bottom:1px solid var(--rule);background:transparent;color:var(--text);font:inherit;text-align:left;cursor:pointer}.ya-country-choice:hover,.ya-country-choice[aria-selected=true]{background:var(--panel-2)}.ya-country-choice small{color:var(--text-dim);font-size:var(--f-tiny)}.ya-columns>div{min-width:0}.ya-reports-header{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin:12px 0 8px}.ya-reports-header h3{margin:0}.ya-reports-header label{display:flex;flex-direction:column;gap:4px;font-size:var(--f-tiny);color:var(--text-dim)}.ya-reports-header select{max-width:180px;padding:6px 8px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}.ya-reports{max-height:min(46vh,460px);overflow-y:auto;overscroll-behavior:contain;padding-right:4px}.ya-report{margin-bottom:3px}.ya-report-staff{color:var(--text-dim)}@media(max-width:850px){.ya-assign-form{grid-template-columns:minmax(0,1fr) minmax(150px,1fr)}.ya-assign-form button{grid-column:1/-1}.ya-reports{max-height:42vh}}@media(max-width:560px){.ya-business,.ya-header{align-items:flex-start;flex-direction:column}.ya-entry-button{align-items:flex-start;flex-direction:column}.ya-assign-form{grid-template-columns:1fr}.ya-assign-form button{grid-column:auto}.ya-reports-header{align-items:stretch;flex-direction:column}.ya-reports-header select{max-width:none}.ya-transfer{padding:12px}}";
  style.textContent +=
    ".ya-assign-form{grid-template-columns:minmax(0,1.5fr) minmax(120px,1fr) minmax(150px,1fr) auto}.ya-scout-message{grid-column:1/-1;color:var(--text-dim);font-size:var(--f-tiny)}@media(max-width:850px){.ya-assign-form{grid-template-columns:minmax(0,1fr) minmax(150px,1fr)}.ya-assign-form button{grid-column:1/-1}.ya-scout-message{grid-column:1/-1}}@media(max-width:560px){.ya-assign-form{grid-template-columns:1fr}.ya-assign-form button,.ya-scout-message{grid-column:auto}}";
  style.textContent +=
    ".ya-biz-pic{background:linear-gradient(135deg,#35c2ca 0%,#1d6fa5 52%,#1d1d1d 53%,#1d1d1d 100%)}";
  style.textContent += ".ya-roster-note{margin:-4px 0 8px;color:var(--text-dim);font-size:var(--f-tiny)}";
  style.textContent += ".ya-scout-cost{color:var(--text);font-weight:600}";
  style.textContent += ".ya-roster-row>div:first-child{min-width:0;flex:1}.ya-history{margin-top:5px;color:var(--text-dim);font-size:var(--f-tiny)}.ya-history summary{cursor:pointer}.ya-history table{min-width:300px}.ya-history{overflow-x:auto}";
  style.textContent +=
    ".ya-squad-loaned-list{margin-top:12px;padding-top:10px;border-top:1px solid var(--rule)}.ya-squad-loaned-list h3{margin:0 0 8px;color:var(--text-dim);font-size:var(--f-small)}.ya-squad-loaned-player{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--rule);border-radius:8px;background:var(--panel-2);opacity:.5;color:var(--text-dim);pointer-events:none;user-select:none;cursor:not-allowed}.ya-squad-loaned-name{font-weight:600}.ya-squad-loan-status{display:block;font-size:var(--f-tiny)}";
  style.textContent += ".ya-squad-page{height:100%;min-height:0;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding-bottom:18px}";
  style.textContent += ".ya-loan-management{margin-top:18px;padding-top:12px;border-top:1px solid var(--rule)}.ya-loan-management h3,.ya-loan-management h4{margin:8px 0}.ya-loan-roster,.ya-loan-offers{display:flex;flex-direction:column;gap:7px}.ya-loan-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 10px;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}.ya-loan-row>div:first-child{min-width:0}.ya-loan-row span,.ya-loan-row small{display:block;margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}@media(max-width:560px){.ya-loan-row{align-items:flex-start;flex-direction:column}.ya-loan-row .ya-prospect-actions{align-items:flex-start}}";
  document.head.appendChild(style);
})();
