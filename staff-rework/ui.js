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

  try {
    var previousMailBody = mailBodyHtml;
    mailBodyHtml = function (message) {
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

  function tierBadge(member) {
    var key = tierKey(member);
    return '<span class="srw-tier srw-tier-' + key + '">' + escHtml(tl(member.tierLabel)) + "</span>";
  }

  function roleCard(role, model) {
    var hired = role.hired || [];
    var members = hired.map(function (member) {
      var memberMax = member.tier === "best";
      var currentTier = role.tiers.find(function (tier) { return tier.key === member.tier; });
      var currentEffect = currentTier ? tl(currentTier.desc) : "";
      return '<div class="srw-member">' +
        '<div class="srw-member-main">' +
        '<div class="srw-member-title"><b>' + escHtml(member.name) + "</b>" + tierBadge(member) + "</div>" +
        '<span class="srw-member-wage">' +
        escHtml(tl("{money} per week", { money: money(member.wage) })) + "</span>" +
        (currentEffect ? '<span class="srw-member-effect">' +
          escHtml(tl("Current effect: {effect}", { effect: currentEffect })) + "</span>" : "") +
        "</div>" +
        '<div class="srw-member-actions">' +
        '<button class="btn sm srw-upgrade" data-srw-upgrade="' + escHtml(member.id) +
        '" data-srw-role="' + escHtml(role.key) + '"' +
        (memberMax ? ' disabled title="' + escHtml(tl("Tier III already reached")) + '"' : "") +
        ">" + escHtml(tl("Upgrade")) + "</button>" +
        '<button class="btn sm srw-fire" data-srw-fire="' + escHtml(member.id) + '">' +
        escHtml(tl("Fire")) + "</button></div></div>";
    }).join("");
    var options = role.tiers.map(function (tier) {
      return '<option value="' + escHtml(tier.key) + '">' + escHtml(tl(tier.label)) + " - " +
        escHtml(tl("{fee} signing fee / {wage} weekly", { fee: money(tier.fee), wage: money(tier.wage) })) +
        "</option>";
    }).join("");
    var full = hired.length >= role.max && role.max > 1;
    var maxTier = role.max === 1 && hired.some(function (member) { return member.tier === "best"; });
    var selectedTier = suggestedTier(hired, full);
    options = options.replace('value="' + selectedTier + '"', 'value="' + selectedTier + '" selected');
    var selectedTierDef = role.tiers.find(function (tier) { return tier.key === selectedTier; });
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
      field = '<div class="srw-limit"><b>' +
        escHtml(tl("Role capacity reached ({n}/{max}).", { n: hired.length, max: role.max })) +
        "</b><span>" + escHtml(allMax
          ? tl("Fire a {role} to free a slot.", { role: tl(role.name) })
          : tl("Fire a {role} to free a slot, or pick a higher tier and press Upgrade.", { role: tl(role.name) })) +
        "</span></div>" +
        (allMax ? "" : '<div class="srw-controls srw-controls-compact">' +
          '<label class="srw-field"><span>' + escHtml(tl("Upgrade tier")) + "</span>" +
          '<select data-srw-tier="' + escHtml(role.key) + '">' + options + "</select></label></div>" +
          '<div class="srw-effect" data-srw-effect="' + escHtml(role.key) + '"><b>' +
          escHtml(tl("Selected tier effect")) + "</b>" +
          escHtml(effectText) + "</div>");
    } else if (maxTier) {
      field = '<div class="srw-limit"><b>' + escHtml(tl("Tier III already reached.")) +
        "</b><span>" + escHtml(tl("This role cannot be upgraded further.")) + "</span></div>";
    } else {
      var heading = role.max === 1 && hired.length
        ? tl("Change {role}", { role: tl(role.name) })
        : hired.length ? tl("Hire another {role}", { role: tl(role.name) }) : tl("Hire {role}", { role: tl(role.name) });
      field = '<div class="srw-hire"><div class="srw-hire-head">' + escHtml(heading) + "</div>" +
        '<div class="srw-controls">' +
        '<label class="srw-field"><span>' + escHtml(tl("Tier")) + "</span>" +
        '<select data-srw-tier="' + escHtml(role.key) + '">' + options + "</select></label>" +
        '<label class="srw-field"><span>' + escHtml(tl("Staff name")) + "</span>" +
        '<input data-srw-name="' + escHtml(role.key) + '" maxlength="50" placeholder="' +
        escHtml(tl("Optional")) + '"></label>' +
        '<button class="btn primary srw-hire-btn" data-srw-hire="' + escHtml(role.key) + '">' +
        escHtml(role.max === 1 && hired.length ? tl("Upgrade / replace") : tl("Hire")) + "</button></div>" +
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
    var settingsLock = model.autoTrainUnlocked ? "" : " disabled";
    var auto = model.autoTrainUnlocked
      ? '<label><input type="checkbox" data-srw-setting="autoTrainEnabled"' + (model.autoTrainEnabled ? " checked" : "") + "> " +
        escHtml(tl("Enable Assistant Coach Auto-Train")) + "</label>"
      : '<span class="srw-locked">' + escHtml(tl("Tier III Assistant Coach required to edit training preferences.")) + "</span>";
    var strategy = model.trainingStrategy || "random";
    var rent = model.monthlyRent
      ? '<div class="srw-stat"><b>' + escHtml(money(model.monthlyRent)) + '</b><span>' + escHtml(tl("monthly facility rent")) + "</span></div>"
      : "";
    var arrears = model.rentArrears > 0
      ? '<div class="srw-arrears">' + escHtml(tl("Outstanding rent: {money}", { money: money(model.rentArrears) })) +
        ' <button class="btn sm" data-srw-pay-rent>' + escHtml(tl("Pay now")) + "</button></div>"
      : "";
    var ban = model.facilityBanUntil
      ? '<div class="srw-ban">' + escHtml(tl("Facility access suspended until {date}.", { date: model.facilityBanUntil })) + "</div>"
      : "";
    return '<main class="srw-page"><div class="srw-layout"><header class="srw-head"><div class="srw-title"><h1>' +
      escHtml(tl("Club Staff")) +
      '</h1><p>' + escHtml(tl("Build your support team, choose their tiers and keep track of club costs.")) + "</p></div>" +
      '<div class="srw-stats"><div class="srw-stat"><b>' + escHtml(money(model.budget)) + '</b><span>' + escHtml(tl("club budget")) +
      '</span></div><div class="srw-stat"><b>' + escHtml(money(model.totalWage)) + '</b><span>' + escHtml(tl("weekly staff wages")) +
      "</span></div>" + rent + "</div></header>" + ban + arrears +
      '<section class="srw-settings"><div class="srw-settings-head"><h2>' + escHtml(tl("Training preferences")) + '</h2><p>' +
      escHtml(tl("Choose how your Assistant Coach fills all five slots when Auto-Fill and Auto-Train are enabled.")) +
      '</p></div><fieldset class="srw-options"' + settingsLock + '><label><input type="checkbox" data-srw-setting="autoFill"' +
      (model.autoFill ? " checked" : "") + "> " + escHtml(tl("Auto-fill training slots")) + "</label>" +
      '<label><input type="checkbox" data-srw-setting="skipCapped"' + (model.skipCapped ? " checked" : "") +
      "> " + escHtml(tl("Skip players at their training ceiling")) + "</label>" +
      '<label class="srw-strategy"><span>' + escHtml(tl("Slot selection strategy")) + '</span><select data-srw-training-strategy>' +
      '<option value="random"' + (strategy === "random" ? " selected" : "") + '>' + escHtml(tl("Random eligible players (duplicates allowed)")) + "</option>" +
      '<option value="focus-repeat"' + (strategy === "focus-repeat" ? " selected" : "") + '>' + escHtml(tl("Repeat the fastest-growing player in all five slots")) + "</option>" +
      '<option value="focus-varied"' + (strategy === "focus-varied" ? " selected" : "") + '>' + escHtml(tl("Prioritize growth, vary players before duplicates")) + "</option>" +
      "</select></label>" + auto + "</fieldset></section>" +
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
      ? event.target.closest("[data-srw-hire], [data-srw-upgrade], [data-srw-fire], [data-srw-pay-rent]")
      : null;
    if (!target || target.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    if (target.hasAttribute("data-srw-hire")) {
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
    "@media(max-width:900px){.srw-settings{align-items:flex-start;flex-direction:column}.srw-options{justify-content:flex-start}.srw-grid{grid-template-columns:1fr}.srw-grid>.srw-card-multiple{grid-column:auto}}" +
    "@media(max-width:560px){.srw-page{padding:18px}.srw-card{padding:17px}.srw-card .srw-member{grid-template-columns:minmax(0,1fr)}.srw-card .srw-member-actions{width:100%}.srw-member-actions .btn{flex:1}.srw-controls{grid-template-columns:1fr}.srw-hire-btn{grid-column:auto}.srw-arrears,.srw-ban{align-items:flex-start;flex-direction:column}}";
  document.head.appendChild(style);
})();
