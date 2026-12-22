"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "ui.js"), "utf8");

function render(model, facilities, inbox) {
  let html = "";
  const styles = [];
  const listeners = {};
  const hubCalls = [];
  const scrollContainers = [];
  const animationFrames = [];
  const career = Object.assign({
    inbox: Array.isArray(inbox) ? inbox : [],
    userTeamId: 1,
    startDate: "2026-09-01",
    currentDate: "2026-09-01",
    mediaOffers: model && Array.isArray(model.mediaOffers) ? model.mediaOffers : []
  }, model && model.career ? model.career : {});
  const uiState = { mediaPick: null, bigList: null, officeOpen: true, windowJustOpened: false, renders: 0 };
  uiState.scrollContainers = scrollContainers;
  uiState.animationFrames = animationFrames;
  const scrollingElement = { scrollLeft: 0, scrollTop: 0 };
  const sandbox = {
    console,
    tl: (text, vars) => String(text).replace(/\{(\w+)\}/g, (match, key) => (
      vars && vars[key] != null ? vars[key] : match
    )),
    fmtMoney: (value) => "$" + Math.round(Number(value) || 0).toLocaleString(),
    fmtDateShort: (value) => String(value),
    showToast: () => {},
    render: () => {
      uiState.renders += 1;
      scrollingElement.scrollLeft = 0;
      scrollingElement.scrollTop = 0;
      scrollContainers.forEach((element) => {
        element.scrollLeft = 0;
        element.scrollTop = 0;
      });
      if (typeof uiState.afterRender === "function") {
        const afterRender = uiState.afterRender;
        uiState.afterRender = null;
        afterRender();
      }
    },
    window: {
      scrollX: 0,
      scrollY: 0,
      scrollTo: function (left, top) {
        this.scrollX = left;
        this.scrollY = top;
      },
      requestAnimationFrame: (callback) => animationFrames.push(callback)
    },
    mediaPick: uiState.mediaPick,
    bigList: uiState.bigList,
    officeOpen: uiState.officeOpen,
    windowJustOpened: uiState.windowJustOpened,
    playstylesOf: model && typeof model.playstylesOf === "function"
      ? model.playstylesOf : undefined,
    mediaDetailHtml: (offer) => '<div class="mo-mail">Offer ' + offer.id + "</div>",
    tab: model && model.openTab ? model.openTab : "staff-rework",
    tabInnerHtml: () => "",
    topbarHtml: () => '<button data-action="tab" data-tab="inbox">Inbox</button>',
    transfersHtml: () => "<main>Transfers</main>",
    squadHtml: () => '<div class="player-row" data-action="player-detail" data-pid="11"><span>First Player</span></div>',
    financesViewHtml: () => '<div class="ec-block">Wages</div><div class="fin-slider"></div>',
    C: () => career,
    inboxPaneHtml: () => '<div class="ib-split">' +
      career.inbox.map((message) => message.title).join("|") +
      '</div><div class="ib-read-body">Body</div>',
    inboxRowsHtml: () => "",
    mailBodyHtml: () => "default mail",
    msgNeedsYou: () => false,
    isPlayerMode: () => false,
    localStorage: { getItem: () => null, setItem: () => {} },
    hubPlus: { call: (...args) => {
      hubCalls.push(args);
      return Promise.resolve({ ok: true });
    } },
    S: {
      staffRework: Object.assign({ weeklyWageRoom: 1000000000 }, model),
      youthAcademy: model.youthAcademy,
      facilities
    },
    facilitiesWindowHtml: () => '<div class="fac-card-foot"></div>',
    document: {
      scrollingElement,
      createElement: () => ({ textContent: "" }),
      head: { appendChild: (style) => styles.push(style.textContent) },
      addEventListener: (type, handler) => {
        if (!listeners[type]) listeners[type] = [];
        listeners[type].push(handler);
      },
      querySelector: () => null,
      querySelectorAll: (selector) => selector === "*" ? scrollContainers : []
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  html = sandbox.tabInnerHtml();
  return {
    html,
    css: styles.join(""),
    transfersHtml: sandbox.transfersHtml,
    squadHtml: sandbox.squadHtml,
    financesViewHtml: sandbox.financesViewHtml,
    mailBodyHtml: sandbox.mailBodyHtml,
    mediaDetailHtml: sandbox.mediaDetailHtml,
    uiState,
    facilitiesWindowHtml: sandbox.facilitiesWindowHtml,
    inboxPaneHtml: sandbox.inboxPaneHtml,
    career,
    listeners,
    hubCalls,
    sandbox
  };
}

function selectAnalysisViewIn(rendered, view) {
  const target = {
    hasAttribute: (name) => name === "data-srw-analysis-view",
    getAttribute: (name) => name === "data-srw-analysis-view" ? view : null
  };
  const event = {
    target: { closest: () => target },
    preventDefault: () => {},
    stopPropagation: () => {}
  };
  rendered.listeners.click.forEach((listener) => listener(event));
  return rendered.sandbox.tabInnerHtml();
}

function selectAnalysisSearchChoiceIn(rendered, id, context) {
  const attributes = {
    "data-srw-analysis-search-choice": "",
    "data-srw-analysis-search-kind": "player",
    "data-srw-analysis-search-context": context,
    "data-id": String(id)
  };
  const target = {
    disabled: false,
    getAttribute: (name) => Object.prototype.hasOwnProperty.call(attributes, name)
      ? attributes[name] : null,
    hasAttribute: (name) => name === "data-srw-analysis-search-choice",
    closest: (selector) => selector.indexOf("[data-srw-analysis-search-choice]") >= 0
      ? target : null
  };
  rendered.listeners.click.forEach((listener) => listener({
    target,
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  return rendered.sandbox.tabInnerHtml();
}

function role(key, name, max, hired, tiers) {
  return { key, name, max, hired, summary: name + " summary.", tiers };
}

const TIERS = [
  { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect." },
  { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect." },
  { key: "best", label: "Tier III", fee: 180000, wage: 550, desc: "Tier III effect." }
];

test("staff rework UI avoids the game's .sr-* stylesheet classes", () => {
  for (const selector of [".sr-card", ".sr-count", ".sr-none", ".sr-row", ".sr-acts", ".sr-pending"]) {
    assert.equal(source.includes(selector), false, selector + " is already defined by the game stylesheet");
  }
  assert.ok(source.includes(".srw-card"));
  assert.ok(source.includes(".srw-member"));
  assert.ok(source.includes(".srw-roster"));
});

test("Staff descriptions are readable and Analysis labels use title case", () => {
  const staff = render({ openTab: "staff-rework", roles: [] });
  assert.match(staff.css, /\.srw-page:not\(\.srw-analysis\) \.srw-card p\{font-size:max\(var\(--f-small\),13px\)\}/);
  assert.match(staff.css, /\.srw-page:not\(\.srw-analysis\) \.srw-member-effect/);

  const analysis = render({ openTab: "analysis", roles: [] });
  assert.match(analysis.css, /\.srw-analysis \.srw-analysis-table th[^}]*text-transform:capitalize/);
  assert.match(analysis.css, /\.srw-analysis \.srw-analysis-controls input\{text-transform:none\}/);
  assert.match(analysis.css, /\.srw-analysis-insight-detail-chart \.srw-analysis-controls\{display:grid/);
  assert.match(analysis.css, /\.srw-analysis-insight-detail-chart \.srw-analysis-controls label\{width:100%;min-width:0/);
});

test("Analysis remains in navigation and explains the Data Analyst lock", () => {
  const rendered = render({ openTab: "analysis", roles: [] });
  const topbar = rendered.sandbox.topbarHtml();
  assert.match(topbar, /data-tab="analysis"/);
  assert.match(topbar, /data-tab="analysis"[^>]*>Analysis/);
  assert.match(rendered.html, /Analysis is locked/);
  assert.match(rendered.html, /data-tab="staff-rework"/);
});

test("Analysis Preferences exposes unlocked report toggles and renders analyst inbox reports", () => {
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "best", tierLabel: "Tier III", wage: 11000 }
    ], TIERS)],
    analysisPreferences: {
      monthlyAvailable: true,
      monthlyEnabled: true,
      opponentAvailable: true,
      opponentEnabled: false
    },
    career: {
      userTeamId: 1,
      currentDate: "2026-09-10",
      season: 4,
      teams: [{ id: 1, name: "Home Club", region: "APAC" }],
      players: [],
      fixtures: []
    }
  });
  const preferences = selectAnalysisViewIn(rendered, "preferences");
  assert.match(preferences, /data-srw-setting="analysisMonthlyReportEnabled" checked/);
  assert.match(preferences, /data-srw-setting="analysisOpponentPreviewEnabled"/);
  assert.doesNotMatch(preferences, /data-srw-setting="analysisOpponentPreviewEnabled" checked/);

  const monthlyMail = rendered.mailBodyHtml({
    data: {
      rlcDataAnalystMonthlyReport: {
        key: "1:2026-09",
        month: "2026-09",
        clubName: "Home Club",
        fixtures: 1,
        wins: 0,
        losses: 1,
        seriesSamples: 1,
        winRate: 0,
        goalsFor: 2,
        goalsAgainst: 4,
        goalSamples: 1,
        goalsForPerFixture: 2,
        goalsAgainstPerFixture: 4,
        goalDifferencePerFixture: -2,
        form: ["L"],
        comparisonMonth: "2026-08",
        previous: {
          fixtures: 2, seriesSamples: 2, winRate: 50,
          goalSamples: 2, goalsForPerFixture: 3,
          goalsAgainstPerFixture: 2, goalDifferencePerFixture: 1
        },
        players: [{
          id: 21, name: "Home Top", games: 2, pointsGames: 2, points: 240,
          pointsPerGame: 120, contributionGames: 2,
          contributionsPerGame: 1.5, shotsGames: 2, shotsPerGame: 3,
          savesGames: 2, savesPerGame: 2,
          conversionGames: 2, shotConversion: 50, metric: "pointsPerGame",
          previousMonth: { comparableValue: 80, change: 40 }
        }],
        playerComparisonCount: 1,
        playerChanges: [{
          id: 21,
          name: "Home Top",
          goalContributions: {
            previous: 1, previousSamples: 2,
            current: 1.5, currentSamples: 3, change: 0.5
          },
          shotConversion: {
            previous: 25, previousGoals: 1, previousShots: 4, previousSamples: 2,
            current: 50, currentGoals: 2, currentShots: 4, currentSamples: 3,
            change: 25
          }
        }],
        contributionConcentration: {
          available: true,
          playersWithData: 3,
          lineSamples: 8,
          totalContributions: 10,
          leaderCount: 2,
          leadingContributions: 8,
          leadingShare: 80,
          leaders: [
            { name: "Home Top", contributions: 5, contributionGames: 2, share: 50 },
            { name: "Home Second", contributions: 3, contributionGames: 3, share: 30 }
          ]
        },
        saveLeaders: [{
          id: 22, name: "Home Keeper", games: 2, savesGames: 2, savesPerGame: 4
        }],
        areasToWatch: ["negative_goal_difference", "declining_goal_output"]
      }
    }
  });
  assert.match(monthlyMail, /Home Club — 2026-09/);
  assert.match(monthlyMail, /Month-over-month comparison/);
  assert.match(monthlyMail, /Goals scored per fixture/);
  assert.match(monthlyMail, /Home Top/);
  assert.match(monthlyMail, /Score per recorded game: 80\.0 -&gt; 120\.0 \(\+40\.0\)/);
  assert.match(monthlyMail, /Saves per game/);
  assert.doesNotMatch(monthlyMail, /Saves leaders|Home Keeper/);
  assert.match(monthlyMail, /Player improvements and declines/);
  assert.match(monthlyMail, /Improved/);
  assert.match(monthlyMail, /Previous: 1\.0 per game \(2 lines\); current: 1\.5 per game \(3 lines\); change: \+0\.5 per game\./);
  assert.match(monthlyMail, /Previous: 25\.0% \(1\/4 shots, 2 lines\); current: 50\.0% \(2\/4 shots, 3 lines\); change: \+25\.0 percentage points\./);
  assert.match(monthlyMail, /Goal contribution concentration/);
  assert.match(monthlyMail, /2 leading contributors accounted for 80\.0% of recorded goals \+ assists \(8 of 10\), among 3 players and 8 complete player lines\./);
  assert.match(monthlyMail, /Home Second/);
  assert.match(monthlyMail, /Areas to watch/);

  const opponentMail = rendered.mailBodyHtml({
    data: {
      rlcDataAnalystOpponentReport: {
        key: "1:fixture:12",
        fixtureDate: "2026-09-12",
        opponentName: "Rival Club",
        priorFixtures: 2,
        wins: 1,
        losses: 1,
        form: ["W", "L"],
        goalSamples: 2,
        goalsFor: 5,
        goalsAgainst: 4,
        headToHeadSamples: 2,
        headToHeadWins: 1,
        headToHeadLosses: 1,
        opponentRecentPeriod: {
          form: ["W", "L"], wins: 1, losses: 1, seriesSamples: 2,
          goalsForPerFixture: 3, goalsAgainstPerFixture: 2, goalSamples: 2
        },
        clubRecentPeriod: {
          form: ["W"], wins: 1, losses: 0, seriesSamples: 1,
          goalsForPerFixture: 2, goalsAgainstPerFixture: 1, goalSamples: 1
        },
        keyFindings: [
          { type: "form_streak", result: "W", count: 3 },
          { type: "goal_difference", goalsFor: 9, goalsAgainst: 4, samples: 3 },
          { type: "leading_player", name: "Rival Striker", metric: "pointsPerGame", value: 150, samples: 3 },
          { type: "save_leader", name: "Rival Keeper", value: 4, samples: 3 },
          { type: "head_to_head", wins: 1, losses: 2, samples: 3 }
        ],
        saveLeaders: [{
          id: 31, name: "Rival Keeper", games: 3, savesGames: 3, savesPerGame: 4
        }],
        players: [{
          id: 32, name: "Rival Striker", games: 3, pointsGames: 3, points: 450,
          pointsPerGame: 150, contributionGames: 3, contributionsPerGame: 2,
          savesGames: 3, savesPerGame: 0, shotsGames: 3, shotsPerGame: 4,
          conversionGames: 3, shotConversion: 50
        }]
      }
    }
  });
  assert.match(opponentMail, /Opponent: Rival Club/);
  assert.match(opponentMail, /Recent team comparison/);
  assert.match(opponentMail, /Key findings/);
  assert.doesNotMatch(opponentMail, /Recent player comparisons|Your club comparison/);
  assert.match(opponentMail, /Rival Striker/);
  assert.match(opponentMail, /won 3 straight recorded series/);
  assert.match(opponentMail, /leads the opponent&#39;s recorded Score/);
  assert.match(opponentMail, /Saves per game/);
  assert.doesNotMatch(opponentMail, /Saves leaders|Rival Keeper/);
  assert.match(opponentMail, /Recent form: W-L/);
  assert.match(opponentMail, /Head-to-head: your club won 1 of 2 completed series and lost 1/);
  assert.match(opponentMail, /Recent standout players/);
});

test("Player group and region filters scope the roster, table, and external search", () => {
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "best", tierLabel: "Tier III", wage: 11000 }
    ], TIERS)],
    career: {
      userTeamId: 1,
      currentDate: "2026-09-10",
      season: 4,
      teams: [
        { id: 1, name: "Home Club", region: "APAC" },
        { id: 2, name: "Regional Club", region: "APAC" },
        { id: 3, name: "Euro Club", region: "EU" },
        { id: 4, name: "North Club", region: "NA" }
      ],
      players: [
        { id: 11, name: "Home Player", teamId: 1, season: { games: 3, goals: 4, assists: 2, shots: 8 } },
        { id: 21, name: "Regional Player", teamId: 2, season: { games: 2, goals: 2, assists: 1, shots: 6 } },
        { id: 31, name: "Euro Player", teamId: 3, season: { games: 4, goals: 5, assists: 2, shots: 10 } },
        { id: 32, name: "Euro Rival Player", teamId: 3, season: { games: 2, goals: 3, assists: 1, shots: 5 } },
        { id: 41, name: "North Player", teamId: 4, season: { games: 1, goals: 1, assists: 0, shots: 2 } }
      ],
      fixtures: []
    }
  });
  const selectAnalysisView = (view) => {
    const target = {
      disabled: false,
      hasAttribute: (name) => name === "data-srw-analysis-view",
      getAttribute: (name) => name === "data-srw-analysis-view" ? view : null
    };
    const event = {
      target: { closest: () => target },
      preventDefault: () => {},
      stopPropagation: () => {}
    };
    rendered.listeners.click.forEach((listener) => listener(event));
    return rendered.sandbox.tabInnerHtml();
  };
  const changeAnalysisControl = (selector, value, context) => {
    const target = {
      value,
      matches: (candidate) => candidate.split(",").some((part) => part.trim() === selector),
      getAttribute: (name) => name === "data-srw-analysis-player-context"
        ? context || "player-analytics" : null
    };
    rendered.listeners.change.forEach((listener) => listener({ target }));
    return rendered.sandbox.tabInnerHtml();
  };
  const clickAnalysisInsight = (id) => {
    const target = {
      disabled: false,
      getAttribute: (name) => name === "data-srw-analysis-insight-open" ? id : null,
      hasAttribute: (name) => name === "data-srw-analysis-insight-open",
      closest: (selector) => selector.indexOf("[data-srw-analysis-insight-open]") >= 0
        ? target : null
    };
    const event = {
      target,
      preventDefault: () => {},
      stopPropagation: () => {}
    };
    rendered.listeners.click.forEach((listener) => listener(event));
    return rendered.sandbox.tabInnerHtml();
  };
  const closeAnalysisInsight = () => {
    const target = {
      hasAttribute: (name) => name === "data-srw-analysis-insight-close",
      closest: (selector) => selector.indexOf("[data-srw-analysis-insight-close]") >= 0
        ? target : null
    };
    const event = {
      target,
      preventDefault: () => {},
      stopPropagation: () => {}
    };
    rendered.listeners.click.forEach((listener) => listener(event));
    return rendered.sandbox.tabInnerHtml();
  };

  const allPlayersHtml = selectAnalysisView("players");
  assert.match(allPlayersHtml, /data-srw-analysis-player-group/);
  assert.match(allPlayersHtml, /data-srw-analysis-player-region/);
  assert.match(allPlayersHtml, /data-srw-analysis-club-player/);
  assert.match(allPlayersHtml, /<select data-srw-analysis-club-player[^>]*disabled>/);
  assert.match(allPlayersHtml, /Search all players/);
  assert.match(allPlayersHtml, /Choose a player to view individual analysis/);
  assert.match(allPlayersHtml, /<option value="" selected>Choose a player in your club<\/option>/);
  const allSearchListStart = allPlayersHtml.indexOf("data-srw-analysis-search-list");
  const allSearchListEnd = allPlayersHtml.indexOf("</div>", allSearchListStart);
  const allAccessibleChoices = allPlayersHtml.slice(allSearchListStart, allSearchListEnd);
  assert.match(allAccessibleChoices, /Home Player/);
  assert.match(allAccessibleChoices, /Regional Player/);
  assert.match(allAccessibleChoices, /Euro Player/);
  assert.match(allAccessibleChoices, /North Player/);
  const selectedAllPlayerHtml = selectAnalysisSearchChoiceIn(
    rendered, "11", "player-analytics"
  );
  assert.doesNotMatch(selectedAllPlayerHtml, /Choose a player to view individual analysis/);

  changeAnalysisControl("[data-srw-analysis-player-group]", "other", "player-analytics");
  assert.match(rendered.sandbox.tabInnerHtml(),
    /<select data-srw-analysis-club-player[^>]*disabled>/);
  const clubGroupHtml = changeAnalysisControl(
    "[data-srw-analysis-player-group]", "club", "player-analytics"
  );
  assert.doesNotMatch(clubGroupHtml, /<select data-srw-analysis-club-player[^>]*disabled>/);
  const clubRegionHtml = changeAnalysisControl("[data-srw-analysis-player-region]", "APAC");
  assert.match(clubRegionHtml, /Search players in your club/);
  const clubSearchListStart = clubRegionHtml.indexOf("data-srw-analysis-search-list");
  const clubSearchListEnd = clubRegionHtml.indexOf("</div>", clubSearchListStart);
  const clubSearchChoices = clubRegionHtml.slice(clubSearchListStart, clubSearchListEnd);
  assert.match(clubSearchChoices, /Home Player/);
  assert.doesNotMatch(clubSearchChoices, /Regional Player|Euro Player|North Player/);
  const clubPickerStart = clubRegionHtml.indexOf('<select data-srw-analysis-club-player');
  const clubPickerEnd = clubRegionHtml.indexOf("</select>", clubPickerStart);
  const clubPickerChoices = clubRegionHtml.slice(clubPickerStart, clubPickerEnd);
  assert.match(clubPickerChoices, /Home Player/);
  assert.doesNotMatch(clubPickerChoices, /Regional Player|Euro Player|North Player/);
  const selectedClubPlayerHtml = changeAnalysisControl(
    "[data-srw-analysis-club-player]", "11", "player-analytics"
  );
  assert.doesNotMatch(selectedClubPlayerHtml, /Choose a player to view individual analysis/);
  const changedGroupHtml = changeAnalysisControl(
    "[data-srw-analysis-player-group]", "other", "player-analytics"
  );
  assert.match(changedGroupHtml, /Choose a player to view individual analysis/);
  assert.match(changedGroupHtml, /<select data-srw-analysis-club-player[^>]*disabled>/);
  changeAnalysisControl("[data-srw-analysis-player-region]", "EU", "player-analytics");
  const filteredPlayersHtml = selectAnalysisView("players");
  const filteredSearchListStart = filteredPlayersHtml.indexOf("data-srw-analysis-search-list");
  const filteredSearchListEnd = filteredPlayersHtml.indexOf("</div>", filteredSearchListStart);
  const filteredExternalChoices = filteredPlayersHtml.slice(filteredSearchListStart, filteredSearchListEnd);
  assert.match(filteredExternalChoices, /Euro Player/);
  assert.doesNotMatch(filteredExternalChoices, /Home Player|Regional Player|North Player/);
  assert.match(filteredPlayersHtml, /<option value="other" selected>/);
  assert.match(filteredPlayersHtml, /<option value="EU" selected>/);
  assert.match(filteredPlayersHtml, /<select data-srw-analysis-club-player[^>]*disabled>/);
  const playerTableStart = filteredPlayersHtml.indexOf(
    '<table class="srw-analysis-table" data-srw-sortable-table="players">'
  );
  const playerTableEnd = filteredPlayersHtml.indexOf("</table>", playerTableStart);
  const filteredPlayerTable = filteredPlayersHtml.slice(playerTableStart, playerTableEnd);
  assert.match(filteredPlayerTable, /Euro Player/);
  assert.doesNotMatch(filteredPlayerTable, /Home Player|Regional Player|North Player/);
  selectAnalysisView("overview");
  const filteredTopPlayersHtml = clickAnalysisInsight("top-players");
  assert.match(filteredTopPlayersHtml, /<option value="all" selected>All accessible players<\/option>/);
  assert.match(filteredTopPlayersHtml, /<option value="all" selected>All regions<\/option>/);
  changeAnalysisControl("[data-srw-analysis-player-group]", "other", "top-players");
  const isolatedTopPlayersHtml = changeAnalysisControl(
    "[data-srw-analysis-player-region]", "EU", "top-players"
  );
  assert.match(isolatedTopPlayersHtml, /<option value="other" selected>/);
  assert.match(isolatedTopPlayersHtml, /<option value="EU" selected>/);
  const leaderboardStart = isolatedTopPlayersHtml.indexOf('<div class="srw-leaderboard">');
  const leaderboardEnd = isolatedTopPlayersHtml.indexOf("</div></section>", leaderboardStart);
  const isolatedLeaderboard = isolatedTopPlayersHtml.slice(leaderboardStart, leaderboardEnd);
  assert.match(isolatedLeaderboard, /Euro Player/);
  assert.doesNotMatch(isolatedLeaderboard, /Home Player|Regional Player|North Player/);
  closeAnalysisInsight();
  selectAnalysisSearchChoiceIn(rendered, "21", "player-scope-average");
  const quadrantHtml = clickAnalysisInsight("quadrant");
  assert.match(quadrantHtml, /<option value="all" selected>All accessible players<\/option>/);
  assert.match(quadrantHtml, /<option value="all" selected>All regions<\/option>/);
  closeAnalysisInsight();
  const scopeAverageHtml = clickAnalysisInsight("player-scope-average");
  assert.match(scopeAverageHtml, /The selected player is excluded from the average/);
  assert.match(scopeAverageHtml, /Player vs Accessible-Player Average/);
  assert.match(scopeAverageHtml, /n=4/);
  const teamHtml = selectAnalysisView("club");
  assert.match(teamHtml, /data-srw-analysis-team-region/);
  const apacTeamHtml = changeAnalysisControl("[data-srw-analysis-team-region]", "APAC");
  const clubTableStart = apacTeamHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="clubs">');
  const clubTableEnd = apacTeamHtml.indexOf("</table>", clubTableStart);
  const apacClubTable = apacTeamHtml.slice(clubTableStart, clubTableEnd);
  assert.match(apacClubTable, /Home Club/);
  assert.match(apacClubTable, /Regional Club/);
  assert.doesNotMatch(apacClubTable, /Euro Club|North Club/);
  const apacSearchOptions = apacTeamHtml.match(
    /<div id="srw-analysis-team-search-options"[\s\S]*?<\/div>/
  )[0];
  assert.match(apacSearchOptions, /Home Club/);
  assert.match(apacSearchOptions, /Regional Club/);
  assert.doesNotMatch(apacSearchOptions, /Euro Club|North Club/);
  const playersAfterOverviewChanges = selectAnalysisView("players");
  assert.match(playersAfterOverviewChanges, /<option value="other" selected>/);
  assert.match(playersAfterOverviewChanges, /<option value="EU" selected>/);
});

test("Data Analyst tiers show full career scope and use recorded player lines", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 4,
    teams: [
      { id: 1, name: "Home Club", region: "APAC" },
      { id: 2, name: "Regional Club", region: "APAC" },
      { id: 3, name: "Far Club", region: "EU" },
      { id: 4, name: "Other EU Club", region: "EU" }
    ],
    players: [
      { id: 11, name: "Home Player", teamId: 1, wage: 900, season: { games: 3, goals: 4, assists: 2, saves: 0, shots: 8, mvps: 1, wins: 2, losses: 0 } },
      { id: 23, name: "No Score Player", teamId: 1, season: { games: 1, goals: 0, assists: 0, saves: 0, shots: 1, mvps: 0, wins: 1, losses: 0 } },
      { id: 22, name: "Regional Player", teamId: 2, wage: 600, youthAcademyStyleProfile: { main: "bruiser", extra: ["technical"] }, season: { games: 2, goals: 2, assists: 0, saves: 2, shots: 6, mvps: 0, wins: 0, losses: 2 } },
      { id: 33, name: "Far Player", teamId: 3, wage: 1200, season: { games: 3, goals: 9, assists: 2, saves: 0, shots: 12, mvps: 2, wins: 2, losses: 1 } }
    ],
    fixtures: [
      {
        id: 101, date: "2026-09-05", played: true, homeId: 1, awayId: 2,
        homeGoals: 5, awayGoals: 3, homeWins: 2, awayWins: 1,
        games: [
          { homeLines: [
            { id: 11, goals: 2, assists: 1, saves: 0, shots: 3, points: 350 },
            { id: 23, goals: 0, assists: 0, saves: 0, shots: 1 }
          ],
            awayLines: [{ id: 22, goals: 1, assists: 0, saves: 2, shots: 4, points: 125 }] },
          { homeLines: [
            { id: 11, goals: 1, assists: 0, saves: 0, shots: 2, points: 200 }
          ], awayLines: [] }
        ]
      },
      { id: 102, date: "2026-09-08", played: true, homeId: 1, awayId: 2,
        homeGoals: 0, awayGoals: 0, homeWins: 0, awayWins: 0, games: [] },
      {
        id: 103, date: "2026-09-07", played: true, homeId: 3, awayId: 4,
        homeGoals: 4, awayGoals: 2, homeWins: 2, awayWins: 0,
        games: [{ homeLines: [{ id: 33, goals: 4, assists: 1, saves: 0, shots: 6, points: 500 }],
          awayLines: [] }]
      },
      {
        id: 104, date: "2026-08-05", played: true, homeId: 2, awayId: 1,
        homeGoals: 4, awayGoals: 3, homeWins: 2, awayWins: 1,
        games: [{ homeLines: [{ id: 22, goals: 1, assists: 0, saves: 0, shots: 2, points: 80 }],
          awayLines: [{ id: 11, goals: 1, assists: 1, saves: 0, shots: 3, points: 150 }] }]
      }
    ]
  };
  const rendered = render({
    openTab: "analysis",
    playstyleOptions: [
      { id: "bruiser", name: "Bruiser" },
      { id: "relentless", name: "Relentless" },
      { id: "tiki_taka", name: "Tiki Taka" },
      { id: "anticipate", name: "Anticipate" },
      { id: "technical", name: "Technical" },
      { id: "trickster", name: "Trickster" }
    ],
    playstylesOf: (playerId) => ({
      11: { main: "technical", extra: [] },
      23: { main: "bruiser", extra: [] },
      33: { main: "trickster", extra: [] }
    }[playerId] || null),
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    marketValues: { "11": 2500000, "22": 1250000 },
    career
  });
  const overviewHtml = rendered.html;
  const selectAnalysisView = (view) => {
    const target = {
      disabled: false,
      hasAttribute: (name) => name === "data-srw-analysis-view",
      getAttribute: (name) => name === "data-srw-analysis-view" ? view : null
    };
    const event = {
      target: { closest: () => target },
      preventDefault: () => {},
      stopPropagation: () => {}
    };
    rendered.listeners.click.forEach((listener) => listener(event));
    return rendered.sandbox.tabInnerHtml();
  };
  const html = selectAnalysisView("club");

  assert.match(overviewHtml, /data-srw-analysis-view="overview"/);
  assert.match(overviewHtml, /data-srw-analysis-view="club">Team Analytics/);
  assert.match(overviewHtml, /data-srw-analysis-view="players">Player Analytics/);
  assert.match(overviewHtml, /data-srw-analysis-view="preferences">Analysis Preferences/);
  assert.equal((overviewHtml.match(/data-srw-analysis-view=/g) || []).length, 4);
  assert.match(overviewHtml, /class="srw-analysis-insight-grid"/);
  assert.match(overviewHtml, /data-srw-analysis-insight-open="club-region-average"/);
  assert.match(overviewHtml, /data-srw-analysis-insight-open="player-scope-average"/);
  assert.match(overviewHtml, /data-srw-analysis-insight-open="recent-fixtures"/);
  assert.match(overviewHtml, /data-srw-analysis-insight-open="result-performance"/);
  assert.match(overviewHtml, /data-srw-analysis-insight-open="top-players"/);
  assert.match(overviewHtml, /data-srw-analysis-insight-open="quadrant"/);
  assert.match(overviewHtml, /data-srw-analysis-insight-open="finishing-efficiency"/);
  assert.match(overviewHtml, /data-srw-analysis-insight-open="player-trend"/);
  assert.match(overviewHtml, /Choose a player to view individual analysis/);
  assert.doesNotMatch(overviewHtml, /Goal Participation \d+\/\d+/);
  assert.match(overviewHtml, /n=\d+ vs n=\d+/);
  const overviewCardCount = (overviewHtml.match(/data-srw-analysis-insight-open=/g) || []).length;
  assert.equal((overviewHtml.match(/class="srw-analysis-insight-status"/g) || []).length, overviewCardCount);
  assert.equal((overviewHtml.match(/class="srw-analysis-insight-takeaway"/g) || []).length, overviewCardCount);
  assert.doesNotMatch(overviewHtml, /median|regional mean|player mean/i);
  assert.match(overviewHtml, /Club vs Region Average/);
  assert.match(overviewHtml, /Goal Difference per Fixture/);
  assert.match(overviewHtml, /Player vs Accessible-Player Average/);
  assert.match(overviewHtml, /Player Quadrant Comparison/);
  assert.match(overviewHtml, /Finishing Efficiency/);
  assert.match(overviewHtml, /data-srw-analysis-insight-open="defensive-contribution"/);
  assert.match(overviewHtml, /Defensive Contribution/);
  assert.match(overviewHtml, /Analysis Stats Guide/);
  assert.match(overviewHtml, /Saves per Goal Allowed \(SVPGA\)/);
  assert.match(overviewHtml, /Player saves divided by goals conceded by the player&#39;s current club/);
  assert.match(overviewHtml, /\(Player goals \+ assists\) divided by team goals/);
  assert.match(overviewHtml, /Top Players/);
  assert.match(overviewHtml, /Latest vs Previous Recorded Fixtures/);
  assert.match(overviewHtml, /Player Performance by Fixture Result/);
  assert.doesNotMatch(overviewHtml, /percentile/i);
  assert.doesNotMatch(overviewHtml, /Choose Visuals|data-srw-analysis-visual-picker|data-srw-analysis-visual-category|data-srw-analysis-visual-item/);
  assert.match(overviewHtml, /more key findings/);
  assert.match(rendered.css, /\.srw-analysis-table\{font-size:max\(var\(--f-tiny\),13px\)\}/);
  assert.match(rendered.html, /data-srw-analysis-details="stats-guide"/);
  assert.match(rendered.html, /Goal Participation% \(Recorded Fixtures\)/);
  assert.match(html, /Goals For per Fixture/);
  assert.match(html, /Goal Difference per Fixture/);
  assert.doesNotMatch(html, /class="srw-analysis-stats"/);
  assert.match(html, /Home Club/);
  assert.match(html, /Regional Club/);
  assert.match(html, /Far Club/);
  assert.match(html, /APAC<\/td><td>2<\/td><td>4<\/td><td>50%/);
  assert.doesNotMatch(html, /class="srw-radar"|class="srw-pair-row"|class="srw-line-chart"/);
  assert.doesNotMatch(html, /data-srw-analysis-region(?!-column)|data-srw-analysis-opponent|data-srw-analysis-period|data-srw-analysis-fixture|data-srw-analysis-month/);
  assert.match(rendered.css, /\.srw-analysis-search-list\{max-height:180px;overflow-y:auto/);
  assert.match(rendered.css, /\.srw-analysis-insight-card\{min-height:240px;padding:20px/);
  assert.match(html, /data-srw-analysis-search-list/);
  assert.match(html, /data-srw-analysis-search-choice data-srw-analysis-search-kind="team" data-id="1"/);
  assert.doesNotMatch(html, /<datalist|list="srw-analysis-teams"/);
  assert.match(html, /data-srw-table-sort="regions" data-srw-table-column="region"/);
  assert.match(html, /data-srw-table-sort="clubs" data-srw-table-column="club"/);
  assert.match(html, /class="win"/);
  assert.match(html, /class="loss"/);
  assert.doesNotMatch(html, /class="draw"|Draws|>D<\/i>/);
  assert.match(html, /<details class="srw-analysis-details" data-srw-analysis-details="club-tables">/);
  const clickAnalysisAction = (attributes) => {
    const target = {
      disabled: false,
      closest: (selector) => selector.split(",").some((part) => {
        const attribute = part.match(/\[([^\]]+)\]/);
        return attribute && Object.prototype.hasOwnProperty.call(attributes, attribute[1]);
      }) ? target : null,
      hasAttribute: (name) => Object.prototype.hasOwnProperty.call(attributes, name),
      getAttribute: (name) => attributes[name] == null ? null : attributes[name]
    };
    const event = {
      target,
      preventDefault: () => {},
      stopPropagation: () => {}
    };
    rendered.listeners.click.forEach((listener) => listener(event));
    return rendered.sandbox.tabInnerHtml();
  };
  const clickTableHeader = (tableId, column) => clickAnalysisAction({
    "data-srw-table-sort": tableId,
    "data-srw-table-column": column
  });
  const chooseAnalysisSearchValue = (selector, label, id, context) => {
    const kind = selector === "[data-srw-analysis-team-search]" ? "team"
      : selector === "[data-srw-analysis-player-search]" ? "player" : "opponent";
    const attributes = {
      "data-srw-analysis-search-kind": kind,
      "data-id": String(id),
      "data-srw-analysis-search-choice": ""
    };
    if (kind === "player") {
      attributes["data-srw-analysis-search-context"] = context || "player-analytics";
    }
    const target = {
      disabled: false,
      getAttribute: (name) => Object.prototype.hasOwnProperty.call(attributes, name)
        ? attributes[name] : null,
      hasAttribute: (name) => name === "data-srw-analysis-search-choice",
      closest: (candidate) => candidate.indexOf("[data-srw-analysis-search-choice]") >= 0
        ? target : null
    };
    const event = {
      target,
      preventDefault: () => {},
      stopPropagation: () => {}
    };
    rendered.listeners.click.forEach((listener) => listener(event));
    return rendered.sandbox.tabInnerHtml();
  };
  const changePlayerPlaystyle = (context, value) => {
    const target = {
      value,
      matches: (selector) => selector === "[data-srw-analysis-player-playstyle]",
      getAttribute: (name) => name === "data-srw-analysis-player-context" ? context : null
    };
    rendered.listeners.change.forEach((listener) => listener({ target }));
    return rendered.sandbox.tabInnerHtml();
  };
  const choosePlayerTableMetric = (index, metric) => {
    const target = {
      value: metric,
      getAttribute: (name) => name === "data-srw-analysis-player-column" ? String(index) : null,
      matches: (selector) => selector === "[data-srw-analysis-player-column]"
    };
    rendered.listeners.change.forEach((listener) => listener({ target }));
    return rendered.sandbox.tabInnerHtml();
  };
  const chooseTableMetric = (table, index, metric) => {
    const attribute = table === "regions"
      ? "data-srw-analysis-region-column" : "data-srw-analysis-club-column";
    const target = {
      value: metric,
      getAttribute: (name) => name === attribute ? String(index) : null,
      matches: (selector) => selector.split(",").some((part) =>
        part.trim() === "[" + attribute + "]")
    };
    rendered.listeners.change.forEach((listener) => listener({ target }));
    return rendered.sandbox.tabInnerHtml();
  };
  const setAnalysisDetailsOpen = (key, open) => {
    const target = {
      open,
      matches: (selector) => selector === "[data-srw-analysis-details]",
      getAttribute: (name) => name === "data-srw-analysis-details" ? key : null
    };
    rendered.listeners.toggle.forEach((listener) => listener({ target }));
  };
  const chooseVisualization = (chartId, type, scrollContainer) => {
    const target = {
      value: type,
      parentElement: scrollContainer || null,
      matches: (selector) => selector === "[data-srw-analysis-visualization]",
      getAttribute: (name) => name === "data-srw-analysis-chart-id" ? chartId : null
    };
    rendered.listeners.change.forEach((listener) => listener({ target }));
    return rendered.sandbox.tabInnerHtml();
  };
  const chooseComparisonMetric = (chartId, label, checked) => {
    const target = {
      checked,
      matches: (selector) => selector === "[data-srw-analysis-comparison-metric]",
      getAttribute: (name) => name === "data-srw-analysis-comparison-metric" ? chartId
        : name === "data-srw-analysis-metric-label" ? label : null
    };
    rendered.listeners.change.forEach((listener) => listener({ target }));
    return rendered.sandbox.tabInnerHtml();
  };
  const chooseScatterAxis = (axis, value) => {
    const selector = axis === "x" ? "[data-srw-analysis-scatter-x]" : "[data-srw-analysis-scatter-y]";
    const target = {
      value,
      matches: (candidate) => candidate.split(",").some((part) => part.trim() === selector)
    };
    rendered.listeners.change.forEach((listener) => listener({ target }));
    return rendered.sandbox.tabInnerHtml();
  };
  const changeAnalysisControl = (selector, value, context) => {
    const target = {
      value,
      matches: (candidate) => candidate.split(",").some((part) => part.trim() === selector),
      getAttribute: (name) => name === "data-srw-analysis-player-context"
        ? context || "player-analytics" : null
    };
    rendered.listeners.change.forEach((listener) => listener({ target }));
    return rendered.sandbox.tabInnerHtml();
  };
  const overviewForModal = selectAnalysisView("overview");
  assert.match(overviewForModal, /class="srw-analysis-insight-grid"/);
  selectAnalysisView("club");
  setAnalysisDetailsOpen("club-tables", true);
  const customizedRegionMetrics = chooseTableMetric("regions", 0, "goalsAgainst");
  const regionMetricHeader = customizedRegionMetrics.match(/<select data-srw-analysis-region-column="0"[\s\S]*?<\/select>/);
  assert.ok(regionMetricHeader, "regional metric selector should be rendered");
  assert.match(regionMetricHeader[0], /<option value="goalsAgainst" selected>/);
  assert.doesNotMatch(regionMetricHeader[0], /value="player(?:Wins|Losses)"/);
  const customizedClubMetrics = chooseTableMetric("clubs", 0, "playerSaves");
  const clubMetricHeader = customizedClubMetrics.match(/<select data-srw-analysis-club-column="0"[\s\S]*?<\/select>/);
  assert.ok(clubMetricHeader, "club metric selector should be rendered");
  assert.match(clubMetricHeader[0], /<option value="playerSaves" selected>/);
  assert.doesNotMatch(clubMetricHeader[0], /value="player(?:Wins|Losses)"/);
  assert.match(customizedClubMetrics, /data-srw-analysis-table="clubs"|data-srw-sortable-table="clubs"/);
  const goalDifferenceTableHtml = chooseTableMetric("clubs", 0, "goalDifference");
  assert.match(goalDifferenceTableHtml, /<option value="goalDifference" selected>Goal Difference per Fixture<\/option>/);
  assert.match(goalDifferenceTableHtml, /Home Club<\/td><td>APAC<\/td><td>0\.5<\/td>/);
  chooseTableMetric("clubs", 0, "playerSaves");
  const sortedClubMetricHtml = clickTableHeader("clubs", "clubMetric0");
  assert.match(sortedClubMetricHtml, /data-srw-table-column="clubMetric0" title="Click to sort"><span aria-hidden="true">↑<\/span>/);
  assert.match(sortedClubMetricHtml, /<details class="srw-analysis-details" data-srw-analysis-details="club-tables" open>/);
  const sortedClubTableStart = sortedClubMetricHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="clubs">');
  const sortedClubTableEnd = sortedClubMetricHtml.indexOf("</table>", sortedClubTableStart);
  const sortedClubTable = sortedClubMetricHtml.slice(sortedClubTableStart, sortedClubTableEnd);
  const homeClubMetricRow = sortedClubTable.match(/<tr><td>Home Club[\s\S]*?<\/tr>/)[0];
  const regionalClubMetricRow = sortedClubTable.match(/<tr><td>Regional Club[\s\S]*?<\/tr>/)[0];
  assert.match(homeClubMetricRow, /<td>APAC<\/td><td>0<\/td>/);
  assert.match(regionalClubMetricRow, /<td>APAC<\/td><td>1<\/td>/);
  const descendingClubMetricHtml = clickTableHeader("clubs", "clubMetric0");
  const descendingClubTableStart = descendingClubMetricHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="clubs">');
  const descendingClubTableEnd = descendingClubMetricHtml.indexOf("</table>", descendingClubTableStart);
  const descendingClubTable = descendingClubMetricHtml.slice(descendingClubTableStart, descendingClubTableEnd);
  assert.ok(descendingClubTable.indexOf("Regional Club") < descendingClubTable.indexOf("Home Club"));
  let draggedScroll = 10;
  let dragClass = false;
  const tableWrapper = {
    scrollWidth: 900,
    clientWidth: 400,
    get scrollLeft() { return draggedScroll; },
    set scrollLeft(value) { draggedScroll = value; },
    classList: {
      add: () => { dragClass = true; },
      remove: () => { dragClass = false; }
    }
  };
  const tableSurface = {
    closest: (selector) => selector === ".srw-analysis-table-wrap" ? tableWrapper : null
  };
  rendered.listeners.pointerdown.forEach((listener) => listener({
    target: tableSurface, pointerType: "mouse", pointerId: 5, button: 0,
    clientX: 120, preventDefault: () => {}
  }));
  rendered.listeners.pointermove.forEach((listener) => listener({
    pointerId: 5, clientX: 55
  }));
  assert.equal(draggedScroll, 75);
  assert.equal(dragClass, true);
  rendered.listeners.pointerup.forEach((listener) => listener({ pointerId: 5 }));
  assert.equal(dragClass, false);
  let wheelPrevented = false;
  rendered.listeners.wheel.forEach((listener) => listener({
    target: tableSurface, shiftKey: true, deltaY: 30,
    preventDefault: () => { wheelPrevented = true; }
  }));
  assert.equal(draggedScroll, 105);
  assert.equal(wheelPrevented, true);
  selectAnalysisView("overview");
  const topPlayersInsight = clickAnalysisAction({
    "data-srw-analysis-insight-open": "top-players"
  });
  assert.match(topPlayersInsight, /Summary and key insights/);
  assert.match(topPlayersInsight, /is first in this ranking for/);
  assert.match(topPlayersInsight, /srw-leaderboard-row/);
  const technicalTopPlayers = changePlayerPlaystyle("top-players", "technical");
  const technicalLeaderboardStart = technicalTopPlayers.indexOf(
    '<div class="srw-leaderboard">'
  );
  const technicalLeaderboardEnd = technicalTopPlayers.indexOf(
    "</section>", technicalLeaderboardStart
  );
  const technicalLeaderboard = technicalTopPlayers.slice(
    technicalLeaderboardStart, technicalLeaderboardEnd
  );
  assert.match(technicalLeaderboard, /Home Player/);
  assert.match(technicalLeaderboard, /Regional Player/);
  assert.doesNotMatch(technicalLeaderboard, /No Score Player|Far Player/);
  clickAnalysisAction({ "data-srw-analysis-insight-close": "" });
  selectAnalysisView("overview");
  clickAnalysisAction({ "data-srw-analysis-insight-open": "quadrant" });
  chooseScatterAxis("x", "assists_per_game");
  const quadrantInsight = chooseScatterAxis("y", "goals_per_game");
  assert.match(quadrantInsight, /guide lines divide the group into higher and lower values/);
  assert.match(quadrantInsight, /Your club&#39;s players are blue/);
  assert.match(quadrantInsight, /Home Player leads your club in Goals per Individual Game/);
  assert.match(quadrantInsight, /No Score Player/);
  assert.match(quadrantInsight, /class="srw-scatter-chart"/);
  assert.match(quadrantInsight, /circle class="srw-scatter-dot srw-scatter-dot-user/);
  assert.match(quadrantInsight, /circle class="srw-scatter-dot srw-scatter-dot-other/);
  assert.ok(
    quadrantInsight.indexOf('circle class="srw-scatter-dot srw-scatter-dot-other') <
      quadrantInsight.indexOf('circle class="srw-scatter-dot srw-scatter-dot-user')
  );
  assert.match(rendered.css, /\.srw-scatter-dot-other\{fill:none;stroke:#e75494/);
  assert.match(rendered.css, /\.srw-scatter-legend i\.srw-scatter-dot-other\{background:transparent/);
  assert.match(rendered.css, /\.srw-scatter-chart:not\(\.srw-club-attack-defense-chart\) \.srw-scatter-dot-user\{stroke:#f6c445/);
  clickAnalysisAction({ "data-srw-analysis-insight-close": "" });
  const finishingInsight = clickAnalysisAction({
    "data-srw-analysis-insight-open": "finishing-efficiency"
  });
  assert.match(finishingInsight, /Finishing Efficiency/);
  assert.match(finishingInsight, /Shots per Individual Game/);
  assert.match(finishingInsight, /Shot Conversion%/);
  assert.match(finishingInsight, /Home Player leads your club in Shot Conversion%/);
  assert.match(finishingInsight, /goals per individual game/);
  assert.match(finishingInsight, /8 total shots/);
  assert.match(finishingInsight, /class="srw-scatter-chart"/);
  const styleFilteredFinishing = changePlayerPlaystyle("finishing-efficiency", "technical");
  assert.match(styleFilteredFinishing,
    /data-srw-analysis-player-playstyle data-srw-analysis-player-context="finishing-efficiency"><option value="all">All playstyles<\/option>[\s\S]*<option value="technical" selected>Technical<\/option>/);
  const styleChoicesStart = styleFilteredFinishing.indexOf(
    'data-srw-analysis-search-context="finishing-efficiency"'
  );
  const styleChoicesEnd = styleFilteredFinishing.indexOf(
    "data-srw-analysis-search-empty", styleChoicesStart
  );
  const styleChoices = styleFilteredFinishing.slice(styleChoicesStart, styleChoicesEnd);
  assert.match(styleChoices, /Home Player/);
  assert.match(styleChoices, /Regional Player/);
  assert.doesNotMatch(styleChoices, /No Score Player|Far Player/);
  const styleChartStart = styleFilteredFinishing.indexOf('class="srw-scatter-chart"');
  const styleChartEnd = styleFilteredFinishing.indexOf("</svg>", styleChartStart);
  const styleChart = styleFilteredFinishing.slice(styleChartStart, styleChartEnd);
  assert.equal((styleChart.match(/<circle class="srw-scatter-dot/g) || []).length, 2);
  const selectedFinishingInsight = clickAnalysisAction({
    "data-srw-scatter-player-id": "11"
  });
  assert.match(selectedFinishingInsight, /Goals per Individual Game/);
  assert.match(selectedFinishingInsight, /Player-season sample: 3 individual games and 8 shots/);
  clickAnalysisAction({ "data-srw-scatter-clear": "" });
  clickAnalysisAction({ "data-srw-analysis-insight-close": "" });
  const openedInsightHtml = clickAnalysisAction({ "data-srw-analysis-insight-open": "club-region-average" });
  assert.match(openedInsightHtml, /role="dialog" aria-modal="true"/);
  assert.match(openedInsightHtml, /Summary and key insights/);
  assert.match(openedInsightHtml, /stands out:/);
  assert.match(openedInsightHtml, /Compares Home Club with other accessible clubs in APAC/);
  assert.match(openedInsightHtml, /Win Rate/);
  assert.match(openedInsightHtml, /Goals For per Fixture/);
  assert.match(openedInsightHtml, /Goals Against per Fixture/);
  assert.match(openedInsightHtml, /Home Club record:/);
  const clubComparisonTable = chooseVisualization("club-region-average", "table");
  assert.match(clubComparisonTable, /class="srw-comparison-sample"/);
  assert.doesNotMatch(openedInsightHtml, /median|regional mean|player mean/i);
  assert.match(openedInsightHtml, /data-srw-analysis-search-choice data-srw-analysis-search-kind="team"/);
  const filteredClubInsightHtml = chooseAnalysisSearchValue(
    "[data-srw-analysis-team-search]", "Regional Club", "2"
  );
  assert.match(filteredClubInsightHtml, /Regional Club/);
  chooseAnalysisSearchValue("[data-srw-analysis-team-search]", "Home Club", "1");
  clickAnalysisAction({ "data-srw-analysis-insight-close": "" });
  chooseAnalysisSearchValue(
    "[data-srw-analysis-player-search]", "Regional Player — Regional Club", "22",
    "player-scope-average"
  );
  const playerAverageInsight = clickAnalysisAction({
    "data-srw-analysis-insight-open": "player-scope-average"
  });
  assert.match(playerAverageInsight, /player-season individual games/);
  assert.match(playerAverageInsight, /Goal Participation coverage:/);
  assert.match(playerAverageInsight, /Player-season totals may include previous clubs/);
  assert.match(playerAverageInsight, /data-srw-analysis-search-choice data-srw-analysis-search-kind="player"/);
  const searchListStart = playerAverageInsight.indexOf('data-srw-analysis-search-list');
  const searchListEnd = playerAverageInsight.indexOf("</div>", searchListStart);
  const accessiblePlayerChoices = playerAverageInsight.slice(searchListStart, searchListEnd);
  assert.match(accessiblePlayerChoices, /Home Player/);
  assert.match(accessiblePlayerChoices, /Regional Player/);
  assert.match(playerAverageInsight, /data-srw-analysis-club-player/);
  const filteredPlayerAverage = chooseAnalysisSearchValue(
    "[data-srw-analysis-player-search]", "Regional Player — Regional Club", "22",
    "player-scope-average"
  );
  assert.match(filteredPlayerAverage, /Regional Player/);
  changeAnalysisControl("[data-srw-analysis-club-player]", "11", "player-scope-average");
  const closedInsightHtml = clickAnalysisAction({
    "data-srw-analysis-insight-close": ""
  });
  assert.doesNotMatch(closedInsightHtml, /data-srw-analysis-insight-dialog/);
  selectAnalysisView("club");
  setAnalysisDetailsOpen("club-tables", true);
  const sortedRegionTableHtml = clickTableHeader("regions", "region");
  assert.match(sortedRegionTableHtml, /<details class="srw-analysis-details" data-srw-analysis-details="club-tables" open>/);
  setAnalysisDetailsOpen("club-tables", false);
  const closedClubTablesHtml = clickTableHeader("clubs", "club");
  assert.match(closedClubTablesHtml, /<details class="srw-analysis-details" data-srw-analysis-details="club-tables">/);
  const searchedClubHtml = chooseAnalysisSearchValue("[data-srw-analysis-team-search]", "Regional Club", "2");
  assert.match(searchedClubHtml, /Regional Club/);
  chooseAnalysisSearchValue("[data-srw-analysis-team-search]", "Home Club", "1");
  const playerHtml = selectAnalysisView("players");
  assert.match(playerHtml, /Far Player/);
  assert.match(playerHtml, /type="search" data-srw-analysis-player-search/);
  assert.match(playerHtml, /data-srw-analysis-search-choice data-srw-analysis-search-kind="player"/);
  assert.doesNotMatch(playerHtml, /<datalist|list="srw-analysis-players"/);
  assert.doesNotMatch(playerHtml, /data-srw-analysis-fixture|data-srw-analysis-month/);
  assert.doesNotMatch(playerHtml, /percentile/i);
  assert.match(playerHtml, /value="goals_per_game">Goals per Individual Game/);
  assert.doesNotMatch(playerHtml, /value="goal_participation"/);
  assert.match(playerHtml, /value="recorded_goal_participation">Goal Participation% \(Recorded Fixtures\)/);
  assert.match(playerHtml, /value="shot_conversion">Shot Conversion%/);
  assert.doesNotMatch(playerHtml, /class="srw-radar"|class="srw-scatter-chart"|class="srw-line-chart"|data-srw-analysis-ranking-metric/);
  assert.doesNotMatch(playerHtml, /class="srw-analysis-stats"|data-srw-analysis-summary-card/);
  assert.match(playerHtml, /data-srw-sortable-table="players"/);
  selectAnalysisSearchChoiceIn(rendered, "22", "player-scope-average");
  const allOverviewVisuals = selectAnalysisView("overview");
  assert.match(allOverviewVisuals, /Player vs Accessible-Player Average/);
  assert.match(allOverviewVisuals, /Accessible-player average/);
  assert.match(allOverviewVisuals, /class="srw-analysis-insight-status"/);
  const quadrantDetailHtml = clickAnalysisAction({
    "data-srw-analysis-insight-open": "quadrant"
  });
  assert.match(quadrantDetailHtml, /Weekly wage and game-estimated market value are available as player metrics/);
  assert.match(quadrantDetailHtml, /data-srw-analysis-scatter-x/);
  assert.match(quadrantDetailHtml, /data-srw-analysis-scatter-y/);
  assert.match(quadrantDetailHtml, /class="srw-scatter-chart"/);
  assert.match(quadrantDetailHtml, /data-srw-scatter-player-id="11"/);
  assert.match(quadrantDetailHtml, /Low Goals per Individual Game/);
  assert.match(quadrantDetailHtml, /High Assists per Individual Game/);
  rendered.sandbox.document.scrollingElement.scrollTop = 1240;
  const selectedScatterHtml = clickAnalysisAction({ "data-srw-scatter-player-id": "11" });
  assert.equal(rendered.sandbox.document.scrollingElement.scrollTop, 1240);
  assert.match(selectedScatterHtml, /srw-scatter-dot-user srw-scatter-dot-selected/);
  assert.match(selectedScatterHtml, /Selected player<\/span><strong>Home Player<\/strong><small>Home Club/);
  assert.match(selectedScatterHtml, /Goals per Individual Game<\/span><strong>1\.33<\/strong>/);
  const clearedScatterHtml = clickAnalysisAction({ "data-srw-scatter-clear": "" });
  assert.doesNotMatch(clearedScatterHtml, /srw-scatter-dot-user srw-scatter-dot-selected/);
  const wageScatterHtml = chooseScatterAxis("x", "wage");
  const wageScatterSvg = wageScatterHtml.match(/<svg class="srw-scatter-chart"[\s\S]*?<\/svg>/)[0];
  assert.match(wageScatterSvg, /Weekly wage \$900/);
  assert.doesNotMatch(wageScatterSvg, /data-srw-scatter-player-id="23"/);
  assert.match(wageScatterHtml, /guide lines divide the group into higher and lower values/);
  const savesWageScatterHtml = chooseScatterAxis("y", "saves_per_game");
  assert.match(savesWageScatterHtml, /Weekly wage \$600, Saves per Individual Game/);
  assert.match(savesWageScatterHtml, /Low Weekly wage/);
  assert.match(savesWageScatterHtml, /High Saves per Individual Game/);
  const marketValueScatterHtml = chooseScatterAxis("x", "market_value");
  const marketValueScatterSvg = marketValueScatterHtml.match(/<svg class="srw-scatter-chart"[\s\S]*?<\/svg>/)[0];
  assert.match(marketValueScatterSvg, /Market value \$2,500,000/);
  assert.doesNotMatch(marketValueScatterSvg, /data-srw-scatter-player-id="23"/);
  assert.match(marketValueScatterHtml, /guide lines divide the group into higher and lower values/);
  const fixtureRateScatterHtml = chooseScatterAxis("y", "goals_per_fixture");
  assert.match(fixtureRateScatterHtml, /Goals per Fixture \(Series\) 2/);
  clickAnalysisAction({ "data-srw-analysis-insight-close": "" });
  selectAnalysisView("players");
  assert.doesNotMatch(rendered.sandbox.tabInnerHtml(), /class="srw-analysis-stats"|data-srw-analysis-summary-card/);
  setAnalysisDetailsOpen("player-table", true);
  const sortedPlayersHtml = clickTableHeader("players", "goals");
  assert.match(sortedPlayersHtml, /<details class="srw-analysis-details" data-srw-analysis-details="player-table" open>/);
  const playerTableStart = sortedPlayersHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const playerTableEnd = sortedPlayersHtml.indexOf("</table>", playerTableStart);
  const sortedPlayerTable = sortedPlayersHtml.slice(playerTableStart, playerTableEnd);
  assert.match(sortedPlayerTable, /data-srw-table-column="record" title="Click to sort">W\/L/);
  assert.doesNotMatch(sortedPlayerTable, /data-srw-table-column="(?:wins|losses)"/);
  assert.doesNotMatch(sortedPlayersHtml, /value="(?:wins|losses)_per_game"/);
  assert.match(sortedPlayersHtml, /data-srw-analysis-player-column="1"/);
  assert.match(sortedPlayersHtml, /data-srw-analysis-player-column="2"/);
  assert.match(sortedPlayersHtml, /data-srw-analysis-player-column="3"/);
  assert.match(sortedPlayersHtml, /data-srw-analysis-player-column="4"/);
  const customizedPlayerColumnsHtml = choosePlayerTableMetric(0, "saves_per_game");
  assert.match(customizedPlayerColumnsHtml, /data-srw-analysis-player-column="0" aria-label="Column 1 statistic"><option value="goals_per_game">Goals per Individual Game<\/option><option value="assists_per_game">Assists per Individual Game<\/option><option value="saves_per_game" selected>Saves per Individual Game/);
  assert.match(customizedPlayerColumnsHtml, /data-srw-table-column="playerMetric0"/);
  const customizedTableStart = customizedPlayerColumnsHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const customizedTableEnd = customizedPlayerColumnsHtml.indexOf("</table>", customizedTableStart);
  const customizedTable = customizedPlayerColumnsHtml.slice(customizedTableStart, customizedTableEnd);
  const customizedHomeRow = customizedTable.match(/<tr><td>Home Player[\s\S]*?<\/tr>/)[0];
  assert.ok(customizedHomeRow.endsWith("<td>0</td><td>0.67</td><td>0</td><td>2.67</td><td>233.33</td></tr>"));
  const customizedAscendingHtml = clickTableHeader("players", "playerMetric0");
  const customizedAscendingTable = customizedAscendingHtml.slice(
    customizedAscendingHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">'),
    customizedAscendingHtml.indexOf("</table>", customizedAscendingHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">'))
  );
  assert.ok(customizedAscendingTable.indexOf("Home Player") < customizedAscendingTable.indexOf("Regional Player"));
  const customizedDescendingHtml = clickTableHeader("players", "playerMetric0");
  const customizedDescendingTableStart = customizedDescendingHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const customizedDescendingTable = customizedDescendingHtml.slice(
    customizedDescendingTableStart,
    customizedDescendingHtml.indexOf("</table>", customizedDescendingTableStart)
  );
  assert.ok(customizedDescendingTable.indexOf("Regional Player") < customizedDescendingTable.indexOf("Home Player"));
  const marketValueColumnHtml = choosePlayerTableMetric(0, "market_value");
  assert.match(marketValueColumnHtml, /<option value="market_value" selected>Market value<\/option>/);
  const marketValueTableStart = marketValueColumnHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const marketValueTable = marketValueColumnHtml.slice(
    marketValueTableStart, marketValueColumnHtml.indexOf("</table>", marketValueTableStart)
  );
  assert.match(marketValueTable, /<tr><td>Home Player[\s\S]*?<\/td><td>700<\/td><td>\$2,500,000<\/td>/);
  const marketValueAscendingHtml = clickTableHeader("players", "playerMetric0");
  const marketValueAscendingTableStart = marketValueAscendingHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const marketValueAscendingTable = marketValueAscendingHtml.slice(
    marketValueAscendingTableStart, marketValueAscendingHtml.indexOf("</table>", marketValueAscendingTableStart)
  );
  assert.ok(marketValueAscendingTable.indexOf("Regional Player") < marketValueAscendingTable.indexOf("Home Player"));
  const wageColumnHtml = choosePlayerTableMetric(1, "wage");
  const wageTableStart = wageColumnHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const wageTable = wageColumnHtml.slice(wageTableStart, wageColumnHtml.indexOf("</table>", wageTableStart));
  assert.match(wageColumnHtml, /<option value="wage" selected>Weekly wage<\/option>/);
  assert.match(wageTable, /<tr><td>Home Player[\s\S]*?<\/td><td>700<\/td><td>\$2,500,000<\/td><td>\$900<\/td>/);
  choosePlayerTableMetric(0, "goals_per_game");
  choosePlayerTableMetric(1, "assists_per_game");
  clickTableHeader("players", "goals");
  choosePlayerTableMetric(0, "goals_per_game");
  const homePlayerTableRow = sortedPlayerTable.match(/<tr><td>Home Player[\s\S]*?<\/tr>/)[0];
  assert.ok(homePlayerTableRow.includes(
    "</td><td>700</td><td>1.33</td><td>0.67</td><td>0</td><td>2.67</td><td>233.33</td></tr>"
  ));
  assert.ok(homePlayerTableRow.includes("</td><td>1</td><td>2–0</td><td>700</td>"));
  assert.ok(sortedPlayerTable.indexOf("No Score Player") < sortedPlayerTable.indexOf("Regional Player"));
  assert.ok(sortedPlayerTable.indexOf("Regional Player") < sortedPlayerTable.indexOf("Home Player"));
  const descendingPlayersHtml = clickTableHeader("players", "goals");
  const descendingPlayerTableStart = descendingPlayersHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const descendingPlayerTableEnd = descendingPlayersHtml.indexOf("</table>", descendingPlayerTableStart);
  const descendingPlayerTable = descendingPlayersHtml.slice(descendingPlayerTableStart, descendingPlayerTableEnd);
  assert.ok(descendingPlayerTable.indexOf("Home Player") < descendingPlayerTable.indexOf("Regional Player"));
  const ascendingRecordHtml = clickTableHeader("players", "record");
  const ascendingRecordTableStart = ascendingRecordHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const ascendingRecordTable = ascendingRecordHtml.slice(
    ascendingRecordTableStart, ascendingRecordHtml.indexOf("</table>", ascendingRecordTableStart)
  );
  assert.ok(ascendingRecordTable.indexOf("Regional Player") < ascendingRecordTable.indexOf("No Score Player"));
  assert.ok(ascendingRecordTable.indexOf("No Score Player") < ascendingRecordTable.indexOf("Home Player"));
  const descendingRecordHtml = clickTableHeader("players", "record");
  const descendingRecordTableStart = descendingRecordHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const descendingRecordTable = descendingRecordHtml.slice(
    descendingRecordTableStart, descendingRecordHtml.indexOf("</table>", descendingRecordTableStart)
  );
  assert.ok(descendingRecordTable.indexOf("Home Player") < descendingRecordTable.indexOf("No Score Player"));
  assert.ok(descendingRecordTable.indexOf("No Score Player") < descendingRecordTable.indexOf("Regional Player"));
  selectAnalysisView("overview");
  const topPlayersDetailHtml = clickAnalysisAction({
    "data-srw-analysis-insight-open": "top-players"
  });

  assert.match(topPlayersDetailHtml, /data-srw-analysis-ranking-metric/);
  assert.match(topPlayersDetailHtml, /value="saves_per_goal_allowed">Saves per Goal Allowed \(SVPGA\)<\/option>/);
  assert.match(topPlayersDetailHtml, /value="recorded_goal_participation">Goal Participation% \(Recorded Fixtures\)<\/option>/);
  assert.doesNotMatch(topPlayersDetailHtml, /value="(?:wins|losses)_per_game"/);
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "recorded_goal_participation",
      matches: (selector) => selector === "[data-srw-analysis-ranking-metric]"
    }
  }));
  const participationRankingHtml = rendered.sandbox.tabInnerHtml();
  assert.match(participationRankingHtml, /Top players · Goal Participation% \(Recorded Fixtures\)/);
  assert.match(participationRankingHtml, /Home Player — Home Club · Goal Participation% \(Recorded Fixtures\): 75% \(\d+\/\d+ recorded fixtures\)/);
  rendered.listeners.change.forEach((listener) => listener({
    target: { value: "shot_conversion", matches: (selector) => selector === "[data-srw-analysis-ranking-metric]" }
  }));
  const conversionRankingHtml = rendered.sandbox.tabInnerHtml();
  assert.match(conversionRankingHtml, /Top players · Shot Conversion%/);
  assert.match(conversionRankingHtml, /Home Player — Home Club · Shot Conversion%: 50%/);
  rendered.listeners.change.forEach((listener) => listener({
    target: { value: "saves_per_goal_allowed", matches: (selector) => selector === "[data-srw-analysis-ranking-metric]" }
  }));
  const svpgaRankingHtml = rendered.sandbox.tabInnerHtml();
  assert.match(svpgaRankingHtml, /Top players · Saves per Goal Allowed \(SVPGA\)/);
  assert.match(svpgaRankingHtml, /Regional Player — Regional Club · Saves per Goal Allowed \(SVPGA\): 0\.25/);
  rendered.listeners.change.forEach((listener) => listener({
    target: { value: "saves_per_game", matches: (selector) => selector === "[data-srw-analysis-ranking-metric]" }
  }));
  const savesRankingHtml = rendered.sandbox.tabInnerHtml();
  assert.match(savesRankingHtml, /Player rankings|Top players/);
  assert.match(savesRankingHtml, /<b class="srw-rank">#1<\/b><span class="srw-leaderboard-player"><strong>Regional Player/);
  rendered.listeners.change.forEach((listener) => listener({
    target: { value: "assists", matches: (selector) => selector === "[data-srw-analysis-ranking-metric]" }
  }));
  rendered.listeners.change.forEach((listener) => listener({
    target: { value: "asc", matches: (selector) => selector === "[data-srw-analysis-ranking-order]" }
  }));
  assert.match(rendered.sandbox.tabInnerHtml(), /Lowest ranked players · Assists \(total\)/);
  rendered.listeners.change.forEach((listener) => listener({
    target: { value: "market_value", matches: (selector) => selector === "[data-srw-analysis-ranking-metric]" }
  }));
  const marketValueRankingHtml = rendered.sandbox.tabInnerHtml();
  assert.match(marketValueRankingHtml, /Lowest ranked players · Market value/);
  assert.match(marketValueRankingHtml, /Market value: \$2,500,000/);
  clickAnalysisAction({ "data-srw-analysis-insight-close": "" });
  selectAnalysisView("players");
  changeAnalysisControl("[data-srw-analysis-player-group]", "club");
  const missingScoreHtml = changeAnalysisControl("[data-srw-analysis-club-player]", "23");
  assert.doesNotMatch(missingScoreHtml, /class="srw-analysis-stats"|data-srw-analysis-summary-card/);
  assert.doesNotMatch(missingScoreHtml, /data-srw-analysis-fixture|data-srw-analysis-month/);
  changeAnalysisControl("[data-srw-analysis-club-player]", "11");
  selectAnalysisView("overview");
  clickAnalysisAction({
    "data-srw-analysis-insight-open": "player-trend"
  });
  changeAnalysisControl("[data-srw-analysis-player-group]", "club", "player-trend");
  const trendHtml = changeAnalysisControl(
    "[data-srw-analysis-club-player]", "11", "player-trend"
  );
  assert.match(trendHtml, /data-srw-analysis-search-choice data-srw-analysis-search-kind="player"/);
  assert.match(trendHtml, /data-srw-analysis-metric/);
  assert.match(trendHtml, /Home Player recorded 4 goals over 3 individual games \(1\.33 goals per individual game\)/);
  assert.match(trendHtml, /1 fixtures had no player stats recorded and are not shown/);
  assert.match(trendHtml, /class="srw-line-chart"/);
  assert.match(trendHtml, /Fixture-by-Fixture Goals per Individual Game/);
  assert.match(trendHtml, /<title>2026-09-05: 1\.5 Goals per Individual Game \(2 individual games\)<\/title>/);
  assert.doesNotMatch(trendHtml, /class="srw-radar"/);
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "saves",
      matches: (selector) => selector === "[data-srw-analysis-metric]",
      getAttribute: (name) => name === "data-srw-analysis-metric-context" ? "player-trend" : null
    }
  }));
  assert.match(rendered.sandbox.tabInnerHtml(), /Fixture-by-Fixture Saves per Individual Game/);
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "score",
      matches: (selector) => selector === "[data-srw-analysis-metric]",
      getAttribute: (name) => name === "data-srw-analysis-metric-context" ? "player-trend" : null
    }
  }));
  const scoreTrendHtml = rendered.sandbox.tabInnerHtml();
  assert.match(scoreTrendHtml, /Fixture-by-Fixture Score per Recorded Individual Game/);
  assert.match(scoreTrendHtml, /<title>2026-09-05: 275 Score per Recorded Individual Game \(2 player lines with Score recorded\)<\/title>/);
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "wins",
      matches: (selector) => selector === "[data-srw-analysis-metric]",
      getAttribute: (name) => name === "data-srw-analysis-metric-context" ? "player-trend" : null
    }
  }));
  const winsTrendHtml = rendered.sandbox.tabInnerHtml();
  assert.match(winsTrendHtml, /Fixture-by-Fixture Wins per Fixture \(Series\)/);
  assert.match(winsTrendHtml, /1 recorded player fixture/);
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "goals",
      matches: (selector) => selector === "[data-srw-analysis-metric]",
      getAttribute: (name) => name === "data-srw-analysis-metric-context" ? "player-trend" : null
    }
  }));
  assert.match(rendered.sandbox.tabInnerHtml(), /data-srw-analysis-insight-open="recent-fixtures"/);
  let recentTrendHtml = clickAnalysisAction({
    "data-srw-analysis-insight-open": "recent-fixtures"
  });
  recentTrendHtml = changeAnalysisControl(
    "[data-srw-analysis-player-group]", "club", "recent-fixtures"
  );
  assert.match(recentTrendHtml, /data-srw-analysis-search-choice data-srw-analysis-search-kind="player"/);
  recentTrendHtml = changeAnalysisControl("[data-srw-analysis-club-player]", "11", "recent-fixtures");
  assert.match(recentTrendHtml, /data-srw-analysis-comparison-metric="recent-fixtures"/);
  const recentWithoutSaves = chooseComparisonMetric("recent-fixtures", "Saves", false);
  assert.doesNotMatch(recentWithoutSaves, /class="srw-radar-label"[^>]*>Saves<\/text>/);
  recentTrendHtml = chooseComparisonMetric("recent-fixtures", "Saves", true);
  assert.match(recentTrendHtml, /class="srw-radar"/);
  assert.match(recentTrendHtml, /Latest vs Previous Recorded Fixtures/);
  assert.match(recentTrendHtml, /Compares per-fixture average output across up to five latest recorded player fixtures/);
  assert.match(recentTrendHtml, /Previous recorded fixtures \(1\)/);
  assert.match(recentTrendHtml, /Latest recorded fixtures \(1\)/);
  assert.match(recentTrendHtml, /data-srw-analysis-chart="recent-fixtures" data-srw-analysis-chart-type="radar"/);
  clickAnalysisAction({ "data-srw-analysis-insight-close": "" });
  clickAnalysisAction({
    "data-srw-analysis-insight-open": "result-performance"
  });
  changeAnalysisControl("[data-srw-analysis-player-group]", "club", "result-performance");
  const outcomeHtml = changeAnalysisControl(
    "[data-srw-analysis-club-player]", "11", "result-performance"
  );
  assert.match(outcomeHtml, /Player Performance by Fixture Result/);
  assert.match(outcomeHtml, /data-srw-analysis-chart="result-performance" data-srw-analysis-chart-type="radar"/);
  assert.match(outcomeHtml, /class="srw-radar"/);
  assert.match(outcomeHtml, /Wins \(1\)/);
  assert.match(outcomeHtml, /Losses \(1\)/);
  assert.match(outcomeHtml, /Drawn fixtures and fixtures without a recorded player line are excluded/);
  assert.match(outcomeHtml, /fewer than five recorded player fixtures/);
  const winLossTableHtml = chooseVisualization("result-performance", "table");
  assert.match(winLossTableHtml, /data-srw-analysis-chart="result-performance" data-srw-analysis-chart-type="table"/);
  assert.match(winLossTableHtml, /class="srw-analysis-table"/);
  clickAnalysisAction({ "data-srw-analysis-insight-close": "" });
  clickAnalysisAction({ "data-srw-analysis-insight-open": "recent-fixtures" });
  const periodBarsHtml = chooseVisualization("recent-fixtures", "bars");
  assert.match(periodBarsHtml, /data-srw-analysis-chart="recent-fixtures" data-srw-analysis-chart-type="bars"/);
  assert.match(periodBarsHtml, /class="srw-pair-row"/);
  const analysisScroller = {
    id: "analysis-scroll", tagName: "MAIN", className: "srw-page",
    scrollLeft: 24, scrollTop: 820, parentElement: null, isConnected: true
  };
  const replacementScroller = {
    id: "analysis-scroll", tagName: "MAIN", className: "srw-page",
    scrollLeft: 0, scrollTop: 0, parentElement: null, isConnected: true
  };
  rendered.uiState.scrollContainers.push(analysisScroller);
  rendered.uiState.afterRender = () => {
    analysisScroller.isConnected = false;
    rendered.uiState.scrollContainers.splice(0, 1, replacementScroller);
  };
  chooseVisualization("recent-fixtures", "radar", analysisScroller);
  rendered.uiState.animationFrames.splice(0).forEach((callback) => callback());
  assert.equal(replacementScroller.scrollTop, 820);
  assert.equal(replacementScroller.scrollLeft, 24);
  const allFixturesHtml = rendered.sandbox.tabInnerHtml();
  assert.doesNotMatch(allFixturesHtml, /data-srw-analysis-opponent|data-srw-analysis-period|data-srw-analysis-fixture|data-srw-analysis-month/);
  const sparseTrendHtml = selectAnalysisViewIn(render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career: Object.assign({}, career, { fixtures: [career.fixtures[0]] })
  }), "overview");
  assert.match(sparseTrendHtml, /Analysis overview/);
  assert.match(sparseTrendHtml, /data-srw-analysis-insight-open="recent-fixtures"/);
  assert.match(sparseTrendHtml, /data-srw-analysis-insight-open="result-performance"/);
  assert.match(sparseTrendHtml, /Limited data/);
  const allPlayersHtml = selectAnalysisView("players");
  assert.doesNotMatch(allPlayersHtml, /class="srw-analysis-stats"|data-srw-analysis-summary-card/);
  assert.doesNotMatch(allPlayersHtml, /class="srw-scatter-chart"|class="srw-line-chart"|class="srw-radar"/);
  selectAnalysisView("overview");
  clickAnalysisAction({ "data-srw-analysis-insight-open": "top-players" });
  rendered.listeners.change.forEach((listener) => listener({
    target: { value: "goals_per_fixture", matches: (selector) => selector === "[data-srw-analysis-ranking-metric]" }
  }));
  const fixtureRankedHtml = rendered.sandbox.tabInnerHtml();
  assert.ok(fixtureRankedHtml.includes("Goals per Fixture (Series): 2"));
  assert.ok(fixtureRankedHtml.includes('<strong class="srw-leaderboard-value">2</strong>'));
  const allClubHtml = selectAnalysisView("club");
  assert.match(allClubHtml, /data-srw-sortable-table="clubs"/);
  assert.doesNotMatch(allClubHtml, /class="srw-analysis-stats"/);

  const worldRendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "best", tierLabel: "Tier III", wage: 21000 }
    ], TIERS)],
    career
  });
  const worldHtml = worldRendered.html;
  assert.match(worldHtml, /Analysis overview/);
  const worldTarget = {
    disabled: false,
    hasAttribute: (name) => name === "data-srw-analysis-view",
    getAttribute: (name) => name === "data-srw-analysis-view" ? "players" : null
  };
  worldRendered.listeners.click.forEach((listener) => listener({
    target: { closest: () => worldTarget },
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  const worldPlayersHtml = worldRendered.sandbox.tabInnerHtml();
  assert.match(worldPlayersHtml, /Far Player/);
  assert.doesNotMatch(worldPlayersHtml, /data-srw-analysis-region(?!-column)/);

  const clubRendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "bad", tierLabel: "Tier I", wage: 5000 }
    ], TIERS)],
    career
  });
  const clubHtml = selectAnalysisViewIn(clubRendered, "club");
  assert.match(clubHtml, /Home Club/);
  assert.doesNotMatch(clubHtml, /Regional Player/);
  assert.doesNotMatch(clubHtml, /Club vs Region Average/);
  selectAnalysisView("players");
  changeAnalysisControl("[data-srw-analysis-player-group]", "all");
  const goalParticipationColumnHtml = choosePlayerTableMetric(0, "recorded_goal_participation");
  assert.match(goalParticipationColumnHtml, /<option value="recorded_goal_participation" selected>Goal Participation% \(Recorded Fixtures\)<\/option>/);
  const participationTableStart = goalParticipationColumnHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const participationTable = goalParticipationColumnHtml.slice(
    participationTableStart, goalParticipationColumnHtml.indexOf("</table>", participationTableStart)
  );
  const participationHomeRow = participationTable.match(/<tr><td>Home Player[\s\S]*?<\/tr>/)[0];
  const participationRegionalRow = participationTable.match(/<tr><td>Regional Player[\s\S]*?<\/tr>/)[0];
  assert.match(participationHomeRow, /<td>700<\/td><td>75% \(\d+\/\d+ recorded fixtures\)<\/td><td>0\.67<\/td><td>0<\/td><td>2\.67<\/td><td>233\.33<\/td>/);
  assert.match(participationRegionalRow, /<td>205<\/td><td>28\.57% \(\d+\/\d+ recorded fixtures\)<\/td><td>0<\/td><td>1<\/td><td>3<\/td><td>102\.5<\/td>/);
  const shotConversionColumnHtml = choosePlayerTableMetric(1, "shot_conversion");
  const conversionTableStart = shotConversionColumnHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const conversionTable = shotConversionColumnHtml.slice(
    conversionTableStart, shotConversionColumnHtml.indexOf("</table>", conversionTableStart)
  );
  const conversionHomeRow = conversionTable.match(/<tr><td>Home Player[\s\S]*?<\/tr>/)[0];
  const conversionRegionalRow = conversionTable.match(/<tr><td>Regional Player[\s\S]*?<\/tr>/)[0];
  assert.match(conversionHomeRow, /<td>700<\/td><td>75% \(\d+\/\d+ recorded fixtures\)<\/td><td>50%<\/td><td>0<\/td><td>2\.67<\/td><td>233\.33<\/td>/);
  assert.match(conversionRegionalRow, /<td>205<\/td><td>28\.57% \(\d+\/\d+ recorded fixtures\)<\/td><td>33\.33%<\/td><td>1<\/td><td>3<\/td><td>102\.5<\/td>/);
  const svpgaColumnHtml = choosePlayerTableMetric(2, "saves_per_goal_allowed");
  assert.match(svpgaColumnHtml, /<option value="saves_per_goal_allowed" selected>Saves per Goal Allowed \(SVPGA\)<\/option>/);
  const svpgaTableStart = svpgaColumnHtml.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const svpgaTable = svpgaColumnHtml.slice(svpgaTableStart, svpgaColumnHtml.indexOf("</table>", svpgaTableStart));
  const svpgaHomeRow = svpgaTable.match(/<tr><td>Home Player[\s\S]*?<\/tr>/)[0];
  const svpgaRegionalRow = svpgaTable.match(/<tr><td>Regional Player[\s\S]*?<\/tr>/)[0];
  assert.match(svpgaHomeRow, /<td>700<\/td><td>75% \(\d+\/\d+ recorded fixtures\)<\/td><td>50%<\/td><td>0<\/td><td>2\.67<\/td><td>233\.33<\/td>/);
  assert.match(svpgaRegionalRow, /<td>205<\/td><td>28\.57% \(\d+\/\d+ recorded fixtures\)<\/td><td>33\.33%<\/td><td>0\.25<\/td><td>3<\/td><td>102\.5<\/td>/);
});

test("Club Attack vs Defense plots recorded clubs using retained compact-series game counts", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 2,
    teams: [
      { id: 1, name: "Home Club", region: "APAC" },
      { id: 2, name: "Regional Club", region: "APAC" },
      { id: 3, name: "Outside Club", region: "EU" }
    ],
    players: [],
    fixtures: [
      {
        id: 401, date: "2026-09-05", played: true, homeId: 1, awayId: 2,
        homeGoals: 1, awayGoals: 2, homeWins: 2, awayWins: 0,
        games: [], compact: true
      },
      {
        id: 402, date: "2026-09-08", played: true, homeId: 2, awayId: 1,
        homeGoals: 1, awayGoals: 2, homeWins: 2, awayWins: 0,
        games: [], compact: true
      },
      {
        id: 403, date: "2026-09-09", played: true, homeId: 3, awayId: 1,
        homeGoals: 3, awayGoals: 3, homeWins: 3, awayWins: 1,
        games: [], compact: true
      }
    ]
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });

  assert.match(rendered.html, /data-srw-analysis-insight-open="club-attack-defense"/);
  assert.match(rendered.html, /Club Attack vs Defense/);
  assert.match(rendered.html, /Your club: \d+ fixtures · 3 clubs shown/);
  assert.match(rendered.html, /Outside Club/);

  const target = {
    disabled: false,
    hasAttribute: (name) => name === "data-srw-analysis-insight-open",
    getAttribute: (name) => name === "data-srw-analysis-insight-open"
      ? "club-attack-defense" : null
  };
  rendered.listeners.click.forEach((listener) => listener({
    target: { closest: () => target },
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  const detail = rendered.sandbox.tabInnerHtml();
  assert.match(detail, /class="srw-scatter-chart srw-club-attack-defense-chart"/);
  assert.ok(
    detail.indexOf('circle class="srw-club-scatter-dot srw-club-scatter-dot-other') <
      detail.indexOf('circle class="srw-club-scatter-dot srw-club-scatter-dot-user')
  );
  assert.match(rendered.css, /\.srw-club-attack-defense-chart \.srw-club-scatter-dot-other\{fill:#e75494/);
  assert.match(rendered.css, /\.srw-club-attack-defense-chart \.srw-club-scatter-dot-user\{fill:#3187e8;stroke:#f6c445/);
  assert.match(rendered.css, /\.srw-club-scatter-legend i\.srw-club-scatter-dot-other,[\s\S]*?\{background:#e75494/);
  assert.match(detail, /Goals For per Individual Game/);
  assert.match(detail, /Goals Against per Individual Game/);
  assert.match(detail, /Low Goals For per Individual Game/);
  assert.match(detail, /High Goals Against per Individual Game/);
  assert.match(detail, /High Goals For per Individual Game/);
  assert.match(detail, /Low Goals Against per Individual Game/);
  assert.match(detail, /Home Club: [\s\S]*goals for and [\s\S]*goals against per individual game/);
  assert.match(detail, /Regional Club: [\s\S]*goals for and [\s\S]*goals against per individual game/);
  assert.match(detail, /Outside Club: [\s\S]*goals for and [\s\S]*goals against per individual game/);
  assert.match(detail, /Overlapping dots are separated slightly; tooltips show exact rates/);
  const otherClubDot = detail.match(
    /<circle class="srw-club-scatter-dot srw-club-scatter-dot-other" cx="([^"]+)" cy="([^"]+)"/
  );
  const userClubDot = detail.match(
    /<circle class="srw-club-scatter-dot srw-club-scatter-dot-user" cx="([^"]+)" cy="([^"]+)"/
  );
  assert.ok(otherClubDot && userClubDot, "other clubs and the user club should have visible markers");
  assert.notEqual(otherClubDot[1] + "," + otherClubDot[2], userClubDot[1] + "," + userClubDot[2]);
  const compactOtherClubDot = rendered.html.match(
    /<circle class="srw-club-scatter-dot srw-club-scatter-dot-other" cx="([^"]+)" cy="([^"]+)"/
  );
  const compactUserClubDot = rendered.html.match(
    /<circle class="srw-club-scatter-dot srw-club-scatter-dot-user" cx="([^"]+)" cy="([^"]+)"/
  );
  assert.ok(compactOtherClubDot && compactUserClubDot, "overview preview should show both clubs");
  assert.notEqual(
    compactOtherClubDot[1] + "," + compactOtherClubDot[2],
    compactUserClubDot[1] + "," + compactUserClubDot[2]
  );
  const otherClubTarget = {
    hasAttribute: (name) => name === "data-srw-club-scatter-id",
    getAttribute: (name) => name === "data-srw-club-scatter-id" ? "2" : null,
    closest: (selector) => selector.indexOf("[data-srw-club-scatter-id]") >= 0
      ? otherClubTarget : null,
    matches: (selector) => selector.indexOf("[data-srw-club-scatter-id]") >= 0
  };
  rendered.listeners.click.forEach((listener) => listener({
    target: otherClubTarget,
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  const selectedClubDetail = rendered.sandbox.tabInnerHtml();
  assert.match(selectedClubDetail, /aria-pressed="true"[^>]*data-srw-club-scatter-id="2"/);
  assert.match(selectedClubDetail, /srw-club-scatter-dot-selected/);
  assert.match(selectedClubDetail, /Selected club[\s\S]*Regional Club/);

  const clearClubTarget = {
    hasAttribute: (name) => name === "data-srw-club-scatter-clear",
    getAttribute: () => null,
    closest: (selector) => selector.indexOf("[data-srw-club-scatter-clear]") >= 0
      ? clearClubTarget : null
  };
  rendered.listeners.click.forEach((listener) => listener({
    target: clearClubTarget,
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  assert.doesNotMatch(rendered.sandbox.tabInnerHtml(), /srw-club-scatter-dot-selected/);
  rendered.listeners.keydown.forEach((listener) => listener({
    target: otherClubTarget,
    key: "Enter",
    preventDefault: () => {}
  }));
  assert.match(rendered.sandbox.tabInnerHtml(), /aria-pressed="true"[^>]*data-srw-club-scatter-id="2"/);
});

test("Player-controlled character is excluded from player visuals but remains in the table", () => {
  const career = {
    userTeamId: 1,
    userPlayerId: 100,
    currentDate: "2026-09-10",
    season: 2,
    teams: [
      { id: 1, name: "Home Club", region: "APAC" },
      { id: 2, name: "Rival Club", region: "APAC" }
    ],
    players: [
      { id: 11, name: "Home Player", teamId: 1, season: { games: 2, goals: 3, assists: 1, saves: 1, shots: 5, mvps: 1, wins: 2, losses: 0 } },
      { id: 22, name: "Rival Player", teamId: 2, season: { games: 2, goals: 2, assists: 1, saves: 2, shots: 4, mvps: 0, wins: 1, losses: 1 } },
      { id: 99, name: "Flagged User", teamId: 1, isUser: true, season: { games: 2, goals: 90, assists: 10, saves: 20, shots: 100, mvps: 2, wins: 2, losses: 0 } },
      { id: 100, name: "ID User", teamId: 2, season: { games: 2, goals: 80, assists: 10, saves: 15, shots: 90, mvps: 2, wins: 2, losses: 0 } }
    ],
    fixtures: [
      {
        id: 601, date: "2026-09-05", played: true, homeId: 1, awayId: 2,
        homeGoals: 5, awayGoals: 4, homeWins: 2, awayWins: 1,
        games: [
          {
            homeLines: [
              { id: 11, goals: 2, assists: 1, saves: 1, shots: 3, points: 200 },
              { id: 99, goals: 50, assists: 5, saves: 10, shots: 50, points: 1000 }
            ],
            awayLines: [
              { id: 22, goals: 1, assists: 1, saves: 1, shots: 2, points: 150 },
              { id: 100, goals: 40, assists: 5, saves: 8, shots: 45, points: 900 }
            ]
          },
          {
            homeLines: [
              { id: 11, goals: 1, assists: 0, saves: 0, shots: 2, points: 100 },
              { id: 99, goals: 40, assists: 5, saves: 10, shots: 50, points: 900 }
            ],
            awayLines: [
              { id: 22, goals: 1, assists: 0, saves: 1, shots: 2, points: 100 },
              { id: 100, goals: 40, assists: 5, saves: 7, shots: 45, points: 800 }
            ]
          }
        ]
      }
    ]
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });
  const clickAction = (attribute, value) => {
    const target = {
      disabled: false,
      hasAttribute: (name) => name === attribute,
      getAttribute: (name) => name === attribute ? value : null
    };
    rendered.listeners.click.forEach((listener) => listener({
      target: { closest: () => target },
      preventDefault: () => {},
      stopPropagation: () => {}
    }));
    return rendered.sandbox.tabInnerHtml();
  };
  assert.doesNotMatch(rendered.html, /Flagged User|ID User/);

  const quadrant = clickAction("data-srw-analysis-insight-open", "quadrant");
  assert.doesNotMatch(quadrant, /data-srw-scatter-player-id="99"|data-srw-scatter-player-id="100"/);
  assert.doesNotMatch(quadrant, /Flagged User|ID User/);

  const playerView = clickAction("data-srw-analysis-view", "players");
  assert.match(playerView, /<td>Flagged User<\/td>/);
  assert.match(playerView, /<td>ID User<\/td>/);
  const searchStart = playerView.indexOf(
    'data-srw-analysis-search-context="player-analytics"'
  );
  const searchEnd = playerView.indexOf("data-srw-analysis-search-empty", searchStart);
  const playerSearch = playerView.slice(searchStart, searchEnd);
  assert.doesNotMatch(playerSearch, /Flagged User|ID User/);
});

test("Defensive Contribution compares player saves with current-club goals conceded", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 2,
    teams: [
      { id: 1, name: "Home Club", region: "APAC" },
      { id: 2, name: "Rival Club", region: "APAC" }
    ],
    players: [
      { id: 11, name: "Home Player", teamId: 1, season: { games: 3, goals: 0, assists: 0, saves: 3, shots: 0, mvps: 0, wins: 1, losses: 0 } },
      { id: 22, name: "Rival Player", teamId: 2, season: { games: 3, goals: 0, assists: 0, saves: 6, shots: 0, mvps: 0, wins: 1, losses: 0 } }
    ],
    fixtures: [
      {
        id: 501, date: "2026-09-05", played: true, homeId: 1, awayId: 2,
        homeGoals: 1, awayGoals: 3, homeWins: 0, awayWins: 2,
        games: [
          { homeLines: [{ id: 11, saves: 1 }], awayLines: [{ id: 22, saves: 2 }] },
          { homeLines: [{ id: 11, saves: 1 }], awayLines: [{ id: 22, saves: 2 }] }
        ]
      },
      {
        id: 502, date: "2026-09-08", played: true, homeId: 2, awayId: 1,
        homeGoals: 3, awayGoals: 2, homeWins: 1, awayWins: 0,
        games: [
          { homeLines: [{ id: 22, saves: 2 }], awayLines: [{ id: 11, saves: 1 }] }
        ]
      }
    ]
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });

  assert.match(rendered.html, /data-srw-analysis-insight-open="defensive-contribution"/);
  assert.match(rendered.html, /Saves vs team goals conceded/);

  const cardTarget = {
    disabled: false,
    hasAttribute: (name) => name === "data-srw-analysis-insight-open",
    getAttribute: (name) => name === "data-srw-analysis-insight-open"
      ? "defensive-contribution" : null
  };
  rendered.listeners.click.forEach((listener) => listener({
    target: { closest: () => cardTarget },
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  const detail = rendered.sandbox.tabInnerHtml();
  assert.match(detail, /Defensive Contribution/);
  assert.match(detail, /Saves per Individual Game/);
  assert.match(detail, /Team Goals Against per Individual Game/);
  assert.match(detail, /does not adjust for shots faced/);
  assert.match(detail, /data-srw-scatter-player-id="11"/);

  const playerTarget = {
    hasAttribute: (name) => name === "data-srw-scatter-player-id",
    getAttribute: (name) => name === "data-srw-scatter-player-id" ? "11" : null,
    closest: (selector) => selector.indexOf("[data-srw-scatter-player-id]") >= 0
      ? playerTarget : null,
    matches: (selector) => selector.indexOf("[data-srw-scatter-player-id]") >= 0
  };
  rendered.listeners.click.forEach((listener) => listener({
    target: playerTarget,
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  const selectedDetail = rendered.sandbox.tabInnerHtml();
  assert.match(selectedDetail, /Saves per Goal Allowed \(SVPGA\)/);
  assert.match(selectedDetail, /1\.5/);
});

test("derived player metrics are unavailable when their denominators are zero", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 4,
    teams: [
      { id: 1, name: "Scoreless Club", region: "APAC" },
      { id: 2, name: "Rival Club", region: "APAC" }
    ],
    players: [
      { id: 11, name: "Scoreless Player", teamId: 1, season: { games: 1, goals: 0, assists: 1, saves: 2, shots: 0 } },
      { id: 21, name: "Rival Player", teamId: 2, season: { games: 1, goals: 1, assists: 0, saves: 1, shots: 1 } }
    ],
    fixtures: [{
      id: 101, date: "2026-09-05", played: true, homeId: 1, awayId: 2,
      homeGoals: 0, awayGoals: 1, homeWins: 0, awayWins: 1,
      games: [{ homeLines: [{ id: 11, goals: 0, assists: 1, saves: 2, shots: 0 }],
        awayLines: [{ id: 21, goals: 1, assists: 0, saves: 1, shots: 1 }] }]
    }]
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });
  assert.match(rendered.html, /Club vs Region Average/);
  const insightTarget = {
    disabled: false,
    hasAttribute: (name) => name === "data-srw-analysis-insight-open",
    getAttribute: (name) => name === "data-srw-analysis-insight-open" ? "club-region-average" : null,
    closest: (selector) => selector.indexOf("[data-srw-analysis-insight-open]") >= 0
      ? insightTarget : null
  };
  rendered.listeners.click.forEach((listener) => listener({
    target: insightTarget,
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  const signedClubRadarHtml = rendered.sandbox.tabInnerHtml();
  assert.match(signedClubRadarHtml, /Signed metrics use the midpoint as zero/);
  assert.match(signedClubRadarHtml, /Zero goal difference/);
  assert.match(signedClubRadarHtml, /Goal Difference per Fixture: -1/);
  assert.doesNotMatch(signedClubRadarHtml, /NaN|Infinity/);
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "bars",
      matches: (selector) => selector === "[data-srw-analysis-visualization]",
      getAttribute: (name) => name === "data-srw-analysis-chart-id" ? "club-region-average" : null
    }
  }));
  assert.match(rendered.sandbox.tabInnerHtml(), /srw-chart-first srw-chart-negative/);
  const choosePlayerTableMetric = (index, metric) => {
    const target = {
      value: metric,
      getAttribute: (name) => name === "data-srw-analysis-player-column" ? String(index) : null,
      matches: (selector) => selector === "[data-srw-analysis-player-column]"
    };
    rendered.listeners.change.forEach((listener) => listener({ target }));
    return rendered.sandbox.tabInnerHtml();
  };
  selectAnalysisViewIn(rendered, "players");
  choosePlayerTableMetric(0, "recorded_goal_participation");
  choosePlayerTableMetric(1, "shot_conversion");
  const html = choosePlayerTableMetric(2, "saves_per_goal_allowed");
  const tableStart = html.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const table = html.slice(tableStart, html.indexOf("</table>", tableStart));
  const row = table.match(/<tr><td>Scoreless Player[\s\S]*?<\/tr>/)[0];
  assert.ok(row.endsWith("<td>Unavailable</td><td>Unavailable</td><td>2</td><td>0</td><td>Unavailable</td></tr>"));
  const rivalRow = table.match(/<tr><td>Rival Player[\s\S]*?<\/tr>/)[0];
  assert.ok(rivalRow.endsWith("<td>100% (1/1 recorded fixtures)</td><td>100%</td><td>Unavailable</td><td>1</td><td>Unavailable</td></tr>"));
});

test("Recorded Goal Participation shows compacted current-club fixture coverage", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 4,
    teams: [
      { id: 1, name: "Home Club", region: "APAC" },
      { id: 2, name: "Rival Club", region: "APAC" }
    ],
    players: [{
      id: 11,
      name: "Transferred Player",
      teamId: 1,
      season: { games: 2, goals: 4, assists: 2, saves: 0, shots: 8 }
    }],
    events: [{ id: 1, name: "Circuit League" }],
    uxMajors: { events: [{ id: 2, name: "Regional Major" }] },
    fixtures: [
      {
        id: 101, date: "2026-09-05", played: true, eventId: 1, homeId: 1, awayId: 2,
        homeGoals: 2, awayGoals: 1, homeWins: 2, awayWins: 1,
        games: [{ homeLines: [{ id: 11, goals: 1, assists: 0 }], awayLines: [] }]
      },
      {
        id: 102, date: "2026-09-06", played: true, eventId: 2, xevId: 2,
        homeId: 1, awayId: 2,
        homeGoals: 3, awayGoals: 1, homeWins: 2, awayWins: 0,
        compact: true, games: [], scorerIds: [], assistIds: []
      }
    ]
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });
  selectAnalysisViewIn(rendered, "players");
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "club",
      matches: (selector) => selector === "[data-srw-analysis-player-group]",
      getAttribute: (name) => name === "data-srw-analysis-player-context"
        ? "player-analytics" : null
    }
  }));
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "11",
      matches: (selector) => selector === "[data-srw-analysis-club-player]",
      getAttribute: (name) => name === "data-srw-analysis-player-context"
        ? "player-analytics" : null
    }
  }));
  const eventCoverageHtml = rendered.sandbox.tabInnerHtml();
  assert.match(eventCoverageHtml, /Circuit League<\/td><td>1<\/td><td>0<\/td><td>0<\/td><td>1/);
  assert.match(eventCoverageHtml, /Regional Major<\/td><td>0<\/td><td>1<\/td><td>0<\/td><td>1/);
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "recorded_goal_participation",
      getAttribute: (name) => name === "data-srw-analysis-player-column" ? "0" : null,
      matches: (selector) => selector === "[data-srw-analysis-player-column]"
    }
  }));
  const html = rendered.sandbox.tabInnerHtml();
  const tableStart = html.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const table = html.slice(tableStart, html.indexOf("</table>", tableStart));
  const row = table.match(/<tr><td>Transferred Player[\s\S]*?<\/tr>/)[0];
  const cells = row.match(/<td>[\s\S]*?<\/td>/g).map((cell) =>
    cell.slice(4, -5)
  );
  assert.equal(cells[10], "50% (1/2 recorded fixtures)");
});

test("Recorded Goal Participation excludes a player's previous-club contributions after a transfer", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 4,
    teams: [
      { id: 1, name: "Current Club", region: "APAC" },
      { id: 2, name: "Previous Club", region: "APAC" },
      { id: 3, name: "Rival Club", region: "APAC" }
    ],
    players: [{
      id: 11,
      name: "Transferred Player",
      teamId: 1,
      season: { games: 3, goals: 5, assists: 3, saves: 0, shots: 8 }
    }],
    fixtures: [
      {
        id: 101, date: "2026-09-05", played: true, homeId: 1, awayId: 3,
        homeGoals: 2, awayGoals: 1, homeWins: 2, awayWins: 1,
        games: [{ homeLines: [{ id: 11, goals: 1, assists: 0 }], awayLines: [] }]
      },
      {
        id: 102, date: "2026-09-06", played: true, homeId: 2, awayId: 3,
        homeGoals: 4, awayGoals: 2, homeWins: 2, awayWins: 0,
        games: [{ homeLines: [{ id: 11, goals: 4, assists: 3 }], awayLines: [] }]
      }
    ]
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });
  selectAnalysisViewIn(rendered, "players");
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "recorded_goal_participation",
      getAttribute: (name) => name === "data-srw-analysis-player-column" ? "0" : null,
      matches: (selector) => selector === "[data-srw-analysis-player-column]"
    }
  }));
  const html = rendered.sandbox.tabInnerHtml();
  const tableStart = html.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const table = html.slice(tableStart, html.indexOf("</table>", tableStart));
  const row = table.match(/<tr><td>Transferred Player[\s\S]*?<\/tr>/)[0];
  assert.match(row, /<td>50% \(1\/1 recorded fixtures\)<\/td>/);
});

test("goal contribution metrics include all played fixtures in the matching analysis scope", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 4,
    teams: [
      { id: 1, name: "Home Club", region: "APAC" },
      { id: 2, name: "Rival Club", region: "APAC" }
    ],
    players: [{
      id: 11,
      name: "Home Player",
      teamId: 1,
      season: { games: 3, goals: 30, assists: 30, saves: 3, shots: 60 }
    }],
    fixtures: [
      {
        id: 101, date: "2026-09-05", played: true, homeId: 1, awayId: 2,
        homeGoals: 4, awayGoals: 2, homeWins: 2, awayWins: 1,
        games: [{ homeLines: [{ id: 11, goals: 1, assists: 1, saves: 1, shots: 2, points: 100 }], awayLines: [] }]
      },
      {
        id: 102, date: "2026-09-06", played: true, homeId: 1, awayId: 2,
        homeGoals: 5, awayGoals: 5, homeWins: 0, awayWins: 0,
        games: [{ homeLines: [{ id: 11, saves: 1, points: 100 }], awayLines: [] }]
      },
      {
        id: 103, date: "2026-09-07", played: true, homeId: 2, awayId: 1,
        homeGoals: 2, awayGoals: 3, homeWins: null, awayWins: null,
        games: [{ homeLines: [], awayLines: [{ id: 11, saves: 1, points: 100 }] }]
      }
    ]
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });
  selectAnalysisViewIn(rendered, "players");
  [ "recorded_goal_participation", "shot_conversion", "saves_per_goal_allowed" ].forEach((metric, index) => {
    rendered.listeners.change.forEach((listener) => listener({
      target: {
        value: metric,
        getAttribute: (name) => name === "data-srw-analysis-player-column" ? String(index) : null,
        matches: (selector) => selector === "[data-srw-analysis-player-column]"
      }
    }));
  });
  const html = rendered.sandbox.tabInnerHtml();
  const tableStart = html.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const table = html.slice(tableStart, html.indexOf("</table>", tableStart));
  const row = table.match(/<tr><td>Home Player[\s\S]*?<\/tr>/)[0];
  assert.ok(row.endsWith("<td>16.67% (3/3 recorded fixtures)</td><td>50%</td><td>0.33</td><td>20</td><td>100</td></tr>"), row);
  assert.doesNotMatch(row, /1000%|2000%/);
});

test("Recorded Goal Participation falls back to fixture scorer and assist IDs when match-line stats are absent", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 4,
    teams: [
      { id: 1, name: "Home Club", region: "APAC" },
      { id: 2, name: "Rival Club", region: "APAC" }
    ],
    players: [{
      id: 11,
      name: "Home Player",
      teamId: 1,
      season: { games: 3, goals: 12, assists: 8, saves: 0, shots: 20 }
    }],
    fixtures: [
      {
        id: 201, date: "2026-09-05", played: true, homeId: 1, awayId: 2,
        homeGoals: 5, awayGoals: 2, homeWins: 2, awayWins: 1,
        scorerIds: [11, 11], assistIds: [11],
        games: [
          { homeLines: [{ id: 11 }], awayLines: [] },
          { homeLines: [{ id: 11 }], awayLines: [] }
        ]
      },
      {
        id: 202, date: "2026-09-08", played: true, homeId: 2, awayId: 1,
        homeGoals: 2, awayGoals: 4, homeWins: 0, awayWins: 2,
        scorerIds: [11], assistIds: [11, 11],
        games: [{ homeLines: [], awayLines: [{ id: 11 }] }]
      }
    ]
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });
  selectAnalysisViewIn(rendered, "players");
  rendered.listeners.change.forEach((listener) => listener({
    target: {
      value: "recorded_goal_participation",
      getAttribute: (name) => name === "data-srw-analysis-player-column" ? "0" : null,
      matches: (selector) => selector === "[data-srw-analysis-player-column]"
    }
  }));
  const html = rendered.sandbox.tabInnerHtml();
  const tableStart = html.indexOf('<table class="srw-analysis-table" data-srw-sortable-table="players">');
  const table = html.slice(tableStart, html.indexOf("</table>", tableStart));
  const row = table.match(/<tr><td>Home Player[\s\S]*?<\/tr>/)[0];
  assert.match(row, /<td>66\.67% \(2\/2 recorded fixtures\)<\/td>/);
});

test("team Goals For and Goals Against per individual game are available in tables and club stats", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 4,
    teams: [
      { id: 1, name: "Home Club", region: "APAC" },
      { id: 2, name: "Rival Club", region: "APAC" }
    ],
    players: [
      { id: 11, name: "Home Player", teamId: 1, season: { games: 2, goals: 1, assists: 0 } },
      { id: 21, name: "Rival Player", teamId: 2, season: { games: 2, goals: 1, assists: 0 } }
    ],
    fixtures: [{
      id: 101, date: "2026-09-05", played: true, homeId: 1, awayId: 2,
      homeGoals: 5, awayGoals: 3, homeWins: 2, awayWins: 0,
      games: [
        { homeLines: [{ id: 11, goals: 1 }], awayLines: [{ id: 21, goals: 1 }] },
        { homeLines: [{ id: 11 }], awayLines: [{ id: 21 }] }
      ]
    }]
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });
  const chooseMetric = (kind, index, value) => {
    rendered.listeners.change.forEach((listener) => listener({
      target: {
        value,
        getAttribute: (name) => name === "data-srw-analysis-" + kind + "-column"
          ? String(index) : null,
        matches: (selector) => selector.split(",").some((part) =>
          part.trim() === "[data-srw-analysis-" + kind + "-column]"
        )
      }
    }));
    return rendered.sandbox.tabInnerHtml();
  };
  let html = selectAnalysisViewIn(rendered, "club");
  assert.match(html, /Goals For per Individual Game/);
  assert.match(html, /Goals Against per Individual Game/);
  html = chooseMetric("club", 0, "goalsForPerGame");
  assert.match(html, /<option value="goalsForPerGame" selected>/);
  assert.match(html, /Home Club<\/td><td>APAC<\/td><td>2\.5<\/td>/);
  html = chooseMetric("club", 1, "goalsAgainstPerGame");
  assert.match(html, /<option value="goalsAgainstPerGame" selected>/);
  assert.match(html, /Home Club<\/td><td>APAC<\/td><td>2\.5<\/td><td>1\.5<\/td>/);
  html = chooseMetric("region", 0, "goalsForPerGame");
  assert.match(html, /<option value="goalsForPerGame" selected>/);
  assert.match(html, /APAC<\/td><td>2<\/td>/);
  assert.match(html, /Goals For per Individual Game/);
});

test("quadrant commentary explains named club players' relative stat positions", () => {
  const career = {
    userTeamId: 1,
    currentDate: "2026-09-10",
    season: 4,
    teams: [
      { id: 1, name: "Home Club", region: "APAC" },
      { id: 2, name: "Regional Club", region: "APAC" }
    ],
    players: [
      { id: 11, name: "Zen", teamId: 1, season: { games: 10, goals: 8, assists: 8 } },
      { id: 12, name: "Atow", teamId: 1, season: { games: 10, goals: 6, assists: 4 } },
      { id: 13, name: "Vatira", teamId: 1, season: { games: 10, goals: 12, assists: 2 } },
      { id: 21, name: "Regional One", teamId: 2, season: { games: 10, goals: 8, assists: 5 } },
      { id: 22, name: "Regional Two", teamId: 2, season: { games: 10, goals: 6, assists: 5 } }
    ],
    fixtures: []
  };
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "mid", tierLabel: "Tier II", wage: 11000 }
    ], TIERS)],
    career
  });
  const setAxis = (axis, value) => {
    const selector = axis === "x"
      ? "[data-srw-analysis-scatter-x]" : "[data-srw-analysis-scatter-y]";
    rendered.listeners.change.forEach((listener) => listener({
      target: {
        value,
        matches: (candidate) => candidate.split(",").some((part) => part.trim() === selector)
      }
    }));
  };
  setAxis("x", "assists_per_game");
  setAxis("y", "goals_per_game");
  selectAnalysisViewIn(rendered, "overview");
  const attributes = { "data-srw-analysis-insight-open": "quadrant" };
  const target = {
    disabled: false,
    closest: () => target,
    hasAttribute: (name) => Object.prototype.hasOwnProperty.call(attributes, name),
    getAttribute: (name) => attributes[name] || null
  };
  rendered.listeners.click.forEach((listener) => listener({
    target,
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  const insight = rendered.sandbox.tabInnerHtml();

  assert.match(insight, /Lower on Assists per Individual Game, higher on Goals per Individual Game: Vatira/);
  assert.match(insight, /Vatira leads your club in Goals per Individual Game \(1\.2\) and records Assists per Individual Game at 0\.2/);
  assert.match(insight, /Higher on both Assists per Individual Game and Goals per Individual Game: Zen/);
  assert.match(insight, /Lower on both Assists per Individual Game and Goals per Individual Game: Atow/);
  assert.doesNotMatch(insight, /\bmedian\b|\bmean\b/i);
});

test("club form displays the five latest recorded series in chronological order", () => {
  const fixtures = Array.from({ length: 6 }, (_, index) => {
    const number = index + 1;
    return {
      id: number,
      date: "2026-09-0" + number,
      played: true,
      homeId: 1,
      awayId: 2,
      homeGoals: 2,
      awayGoals: 1,
      homeWins: number % 2 ? 2 : 1,
      awayWins: number % 2 ? 1 : 2,
      games: []
    };
  });
  const rendered = render({
    openTab: "analysis",
    roles: [role("data_analyst", "Data Analyst", 1, [
      { id: 7, name: "Analyst", tier: "bad", tierLabel: "Tier I", wage: 5000 }
    ], TIERS)],
    career: {
      userTeamId: 1,
      currentDate: "2026-09-10",
      teams: [{ id: 1, name: "Home Club", region: "APAC" }],
      players: [],
      fixtures
    }
  });
  const html = selectAnalysisViewIn(rendered, "club");
  const form = html.match(/<span class="srw-club-form-results">([\s\S]*?)<\/span>/);
  assert.ok(form);
  assert.equal((form[1].match(/class="(?:win|loss)"/g) || []).length, 5);
  assert.doesNotMatch(form[1], />D<\/i>|draw/i);
  assert.doesNotMatch(form[1], /2026-09-01/);
  assert.match(form[1], />L<\/i><i class="win"/);
  assert.match(form[1], /<i class="loss" title="2026-09-06/);
});

test("a full scout roster renders one clean row per scout", () => {
  const html = render({
    budget: 8800000,
    totalWage: 850,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [
      role("scout", "Scout", 3, [
        { id: 1, name: "Sora Kim", tier: "best", tierLabel: "Tier III", wage: 550 },
        { id: 2, name: "Noor Haddad", tier: "bad", tierLabel: "Tier I", wage: 150 },
        { id: 3, name: "Luca Petrov", tier: "bad", tierLabel: "Tier I", wage: 150 }
      ], TIERS),
      role("mental_coach", "Mental Coach", 1, [], TIERS)
    ]
  }).html;

  assert.equal((html.match(/class="srw-member"/g) || []).length, 3);
  assert.match(html, /class="srw-roster"/);
  assert.match(html, /class="srw-count">3 \/ 3 hired</);
  assert.match(html, /Role capacity reached \(3\/3\)\./);
  assert.match(html, /value="best" selected/);
  assert.match(html, /data-srw-effect="scout"><b>Selected tier effect<\/b>Tier III effect\./);
  assert.doesNotMatch(html, /class="sr-card"/);
});

test("staff roles are grouped by purpose without changing their descriptions", () => {
  const html = render({
    roles: [
      role("assistant_coach", "Assistant Coach", 1, [], TIERS),
      role("scout", "Scout", 3, [
        { id: 1, name: "Sora Kim", tier: "bad", tierLabel: "Tier I", wage: 150 }
      ], TIERS),
      role("engineer", "Engineer", 1, [], TIERS)
    ]
  }).html;

  assert.match(html, /data-srw-staff-group="coaching"/);
  assert.match(html, /data-srw-staff-group="recruitment"/);
  assert.match(html, /data-srw-staff-group="operations"/);
  assert.match(html, /<h3>Coaching &amp; Player Development<\/h3>/);
  assert.match(html, /<h3>Recruitment &amp; Analysis<\/h3>/);
  assert.match(html, /<h3>Club Operations<\/h3>/);
  assert.match(html, /0 \/ 5 roles filled/);
  assert.match(html, /1 \/ 3 roles filled/);
  assert.match(html, /0 \/ 3 roles filled/);
  assert.match(html, /<h4>Assistant Coach<\/h4>/);
  assert.match(html, /Assistant Coach summary\./);
  assert.match(html, /Scout summary\./);
  assert.match(html, /Engineer summary\./);
  assert.ok(html.indexOf('data-srw-staff-group="coaching"') <
    html.indexOf('data-srw-staff-group="recruitment"'));
  assert.ok(html.indexOf('data-srw-staff-group="recruitment"') <
    html.indexOf('data-srw-staff-group="operations"'));
});

test("staff hire controls reflect weekly wage room", () => {
  const model = {
    weeklyWageRoom: 149,
    budget: 1000000,
    totalWage: 0,
    roles: [role("engineer", "Engineer", 1, [], [
      { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect." },
      { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect." },
      { key: "best", label: "Tier III", fee: 0, wage: 550, desc: "Tier III effect." }
    ])]
  };
  const html = render(model).html;
  assert.match(html, /Weekly Wage Budget Room/);
  assert.match(html, /data-srw-hire="engineer"[^>]*disabled/);
  assert.match(html, /Not enough weekly wage budget room: \$149 available; this action adds \$150 per week/);

  model.weeklyWageRoom = 150;
  const affordableHtml = render(model).html;
  assert.doesNotMatch(affordableHtml, /data-srw-hire="engineer"[^>]*disabled/);
  assert.match(affordableHtml, /data-srw-wage-warning hidden/);

  const upgradeHtml = render({
    weeklyWageRoom: 100,
    budget: 1000000,
    totalWage: 150,
    roles: [role("engineer", "Engineer", 1, [
      { id: 1, name: "Engineer One", tier: "bad", tierLabel: "Tier I", wage: 150 }
    ], [
      { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect." },
      { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect." },
      { key: "best", label: "Tier III", fee: 0, wage: 550, desc: "Tier III effect." }
    ])]
  }).html;
  assert.match(upgradeHtml, /data-srw-hire="engineer"[^>]*disabled/);
  assert.match(upgradeHtml, /Not enough weekly wage budget room: \$100 available; this action adds \$150 per week/);
});

test("header stat labels use title case", () => {
  const html = render({
    roles: [],
    budget: 1000,
    totalWage: 100,
    weeklyWageRoom: 200,
    monthlyRent: 1500
  }).html;
  assert.match(html, /<span>Club Budget<\/span>/);
  assert.match(html, /<span>Weekly Staff Wages<\/span>/);
  assert.match(html, /<span>Weekly Wage Budget Room<\/span>/);
  assert.match(html, /<span>Monthly Facility Rent<\/span>/);
});

test("Financial Preferences expose all budget policies only when a Director is hired", () => {
  const unlocked = render({
    roles: [],
    financialPreferencesUnlocked: true,
    autoManageFinances: true,
    autoManagePolicy: "transfer-surplus",
    sendMonthlyExpenseReport: false,
    autoPayArrears: true
  }).html;
  assert.match(unlocked, /data-srw-setting="autoManageFinances" checked/);
  assert.match(unlocked, /value="shortfall"/);
  assert.match(unlocked, /value="transfer-surplus" selected/);
  assert.match(unlocked, /value="wage-priority"/);
  assert.match(unlocked, /When automatic management is enabled, this policy moves wage allocation above verified payroll into the transfer budget\./);
  assert.match(unlocked, /<div class="srw-financial-toggles">/);
  assert.match(unlocked, /data-srw-setting="autoManageFinances" checked[\s\S]*data-srw-setting="sendMonthlyExpenseReport"[\s\S]*data-srw-setting="autoPayArrears"/);
  assert.match(unlocked, /<\/option><\/select><small class="srw-financial-policy-help">/);
  assert.match(unlocked, /<label class="srw-checkbox"><input type="checkbox" data-srw-setting="sendMonthlyExpenseReport"> <span>Send a monthly expense report to my inbox<\/span><\/label>/);
  assert.match(unlocked, /data-srw-setting="autoPayArrears" checked/);
  assert.match(unlocked, /<label class="srw-checkbox"><input type="checkbox" data-srw-setting="autoPayArrears" checked> <span>Automatically pay outstanding facility rent as soon as the club can afford it<\/span><\/label><\/div>/);
  assert.match(unlocked, /<div class="srw-financial-copy">[\s\S]*<span class="srw-locked">Budget automation requires a verified full payroll and budget split\. Expense reports summarize recorded transactions and list weekly payroll separately; they are not a full bank statement\.<\/span><\/div><\/fieldset>/);
  assert.match(unlocked, /<select data-srw-financial-policy>/);
  assert.match(unlocked, /class="srw-options srw-financial-options"/);
  assert.match(render({ roles: [], financialPreferencesUnlocked: true }).css, /\.srw-financial-options\{display:grid;grid-template-columns:minmax\(0,1\.05fr\) minmax\(0,1fr\)/);

  const policyDisabled = render({
    roles: [],
    financialPreferencesUnlocked: true,
    autoManageFinances: false,
    autoManagePolicy: "shortfall",
    sendMonthlyExpenseReport: false,
    autoPayArrears: false
  }).html;
  assert.match(policyDisabled, /<select data-srw-financial-policy disabled>/);
  assert.doesNotMatch(policyDisabled, /<select data-srw-financial-policy>/);

  const wagePriority = render({
    roles: [],
    financialPreferencesUnlocked: true,
    autoManageFinances: true,
    autoManagePolicy: "wage-priority",
    sendMonthlyExpenseReport: false
  }).html;
  assert.match(wagePriority, /value="wage-priority" selected/);
  assert.match(wagePriority, /Prioritize wages over transfers/);
  assert.match(wagePriority, /lowers transfers to the minimum supported amount and directs available allocation to wages/);

  const locked = render({ roles: [], financialPreferencesUnlocked: false }).html;
  assert.match(locked, /Hire a Financial Director to unlock Financial Preferences/);
  assert.match(locked, /data-srw-setting="autoManageFinances" disabled/);
  assert.match(locked, /data-srw-setting="autoPayArrears" disabled/);
});

test("a full roster of Tier III scouts only offers the fire action", () => {
  const best = { tier: "best", tierLabel: "Tier III", wage: 550 };
  const html = render({
    budget: 0,
    totalWage: 1650,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("scout", "Scout", 3, [
      Object.assign({ id: 1, name: "Sora Kim" }, best),
      Object.assign({ id: 2, name: "Noor Haddad" }, best),
      Object.assign({ id: 3, name: "Luca Petrov" }, best)
    ], TIERS)]
  }).html;

  assert.match(html, /Fire a Scout to free a slot\./);
  assert.doesNotMatch(html, /data-srw-tier="scout"/);
  assert.doesNotMatch(html, /srw-hire/);
});

test("an empty single-slot role shows the hire form", () => {
  const html = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: true,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("mental_coach", "Mental Coach", 1, [], TIERS)]
  }).html;

  assert.match(html, /Hire Mental Coach/);
  assert.match(html, /data-srw-hire="mental_coach"/);
  assert.match(html, /data-srw-name="mental_coach"/);
  assert.match(html, /value="bad" selected/);
  assert.doesNotMatch(html, /srw-limit/);
});

test("Media Trainer preferences expose mutually exclusive auto-acceptance and recommendation modes", () => {
  const html = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    mediaPreferencesUnlocked: true,
    mediaAutoAcceptSafeOffers: false,
    mediaRecommendSafeOffers: true,
    mediaScheduleBlockedReports: true,
    mediaAutoAcceptReports: true,
    roles: []
  }).html;

  assert.match(html, /Media offer preferences/);
  assert.match(html, /data-srw-media-mode/);
  assert.match(html, /<option value="manual">Manual — I choose whether to accept offers<\/option>/);
  assert.match(html, /<option value="auto">Automatically accept the highest-paying safe offer<\/option>/);
  assert.match(html, /<option value="recommend" selected>Email me the highest-paying safe offer for each player<\/option>/);
  assert.match(html, /data-srw-setting="mediaScheduleBlockedReports"/);
  assert.match(html, /data-srw-setting="mediaScheduleBlockedReports" checked/);
  assert.match(html, /Notify me when offers are blocked by the schedule or when players might miss games/);
  assert.match(html, /data-srw-setting="mediaAutoAcceptReports"/);
  assert.match(html, /Report when players are automatically sent on media offers/);
  assert.match(html, /known or uncertain schedule conflicts/);
  const autoHtml = render({
    roles: [],
    mediaPreferencesUnlocked: true,
    mediaAutoAcceptSafeOffers: true,
    mediaRecommendSafeOffers: false
  }).html;
  assert.match(autoHtml, /<option value="auto" selected>/);
  const idleHtml = render({
    roles: [],
    mediaPreferencesUnlocked: true,
    mediaAutoAcceptSafeOffers: false,
    mediaRecommendSafeOffers: false,
    mediaScheduleBlockedReports: true
  }).html;
  assert.match(idleHtml, /data-srw-setting="mediaScheduleBlockedReports" disabled checked/);
  assert.match(idleHtml, /Enable automatic acceptance or recommendations to receive blocked-offer notifications/);

  const recommendationChange = render({ roles: [], mediaPreferencesUnlocked: true });
  const target = {
    value: "recommend",
    matches: (selector) => selector === "[data-srw-media-mode]"
  };
  recommendationChange.listeners.change.forEach((listener) => {
    listener({ target });
  });
  assert.deepEqual(JSON.parse(JSON.stringify(recommendationChange.hubCalls[0][2])), {
    op: "settings",
    mediaAutoAcceptSafeOffers: false,
    mediaRecommendSafeOffers: true
  });
});

test("recommendation mail opens the media screen and highlights the referenced offer", () => {
  const rendered = render({
    roles: [],
    mediaRecommendedOfferIds: [42],
    mediaOffers: [{ id: 42, pid: 11, accepted: false, expires: "2026-09-10" }]
  });
  const body = rendered.mailBodyHtml({
    body: "Recommended offer details",
    data: { staffReworkMediaRecommendationReport: { recommendations: [{ offerId: 42 }] } }
  });
  assert.match(body, /default mail/);
  assert.match(body, /data-srw-media-recommendations-open/);
  assert.match(body, /data-srw-media-offer-ids="42"/);

  const target = {
    disabled: false,
    getAttribute: (name) => name === "data-srw-media-offer-ids" ? "42" : null,
    closest: (selector) => selector === "[data-srw-media-recommendations-open]" ? target : null
  };
  const event = {
    target,
    preventDefault: () => {},
    stopPropagation: () => {},
    stopImmediatePropagation: () => {}
  };
  for (const listener of rendered.listeners.click) listener(event);
  assert.equal(rendered.sandbox.bigList, "media");
  assert.equal(rendered.sandbox.mediaPick, 42);
  assert.equal(rendered.sandbox.officeOpen, false);
  assert.match(rendered.mediaDetailHtml({ id: 42 }), /Recommended by Media Trainer/);
  assert.doesNotMatch(rendered.mediaDetailHtml({ id: 43 }), /Recommended by Media Trainer/);
});

test("staff tier selectors label facility requirements and disable locked upgrades", () => {
  const tiers = [
    { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect.", requiredFacilityTier: 0, unlocked: true },
    { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect.", requiredFacilityTier: 1, requiredFacilityName: "Gaming house", unlocked: true },
    { key: "best", label: "Tier III", fee: 180000, wage: 550, desc: "Tier III effect.", requiredFacilityTier: 4, requiredFacilityName: "Performance centre", unlocked: false }
  ];
  const html = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("media_trainer", "Media Trainer", 1, [], tiers)]
  }).html;

  assert.match(html, /value="mid" data-wage="300">Tier II - Requires Gaming house \(HQ Tier 1\)/);
  assert.match(html, /value="best" data-wage="550" disabled>Tier III - Locked - requires Performance centre \(HQ Tier 4\)/);
});

test("grandfathered staff remain visible with a facility warning and disabled upgrade", () => {
  const tiers = [
    { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect.", requiredFacilityTier: 0, unlocked: true },
    { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect.", requiredFacilityTier: 1, requiredFacilityName: "Gaming house", unlocked: false },
    { key: "best", label: "Tier III", fee: 180000, wage: 550, desc: "Tier III effect.", requiredFacilityTier: 4, requiredFacilityName: "Performance centre", unlocked: false }
  ];
  const html = render({
    budget: 0,
    totalWage: 550,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("media_trainer", "Media Trainer", 1, [
      {
        id: 1,
        name: "Existing Media Trainer",
        tier: "best",
        tierLabel: "Tier III",
        wage: 550,
        requiredFacilityTier: 4,
        requiredFacilityName: "Performance centre",
        grandfathered: true
      }
    ], tiers)]
  }).html;

  assert.match(html, /Existing staff retained; Performance centre \(HQ Tier 4\) is required for new hires and upgrades/);
  assert.match(html, /data-srw-upgrade="1"[^>]*disabled/);
});

test("the hire selector shows zero Tier II signing fees and the Tier III fee", () => {
  const tiers = [
    { key: "bad", label: "Tier I", fee: 0, wage: 150, desc: "Tier I effect." },
    { key: "mid", label: "Tier II", fee: 0, wage: 300, desc: "Tier II effect." },
    { key: "best", label: "Tier III", fee: 180000, wage: 550, desc: "Tier III effect." }
  ];
  const html = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("scout", "Scout", 3, [], tiers)]
  }).html;

  assert.match(html, /Tier I - No signing fee \/ \$150 weekly/);
  assert.match(html, /Tier II - No signing fee \/ \$300 weekly/);
  assert.match(html, /Tier III - \$180,000 signing fee \/ \$550 weekly/);
});

test("a hired single-slot role suggests the next tier for an upgrade", () => {
  const html = render({
    budget: 0,
    totalWage: 150,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("engineer", "Engineer", 1, [
      { id: 1, name: "Pavel Rios", tier: "bad", tierLabel: "Tier I", wage: 160 }
    ], TIERS)]
  }).html;

  assert.match(html, /Change Engineer/);
  assert.match(html, /Upgrade \/ replace/);
  assert.match(html, /value="mid" selected/);
  assert.match(html, /Current effect: Tier I effect\./);
  assert.match(html, /data-srw-effect="engineer"><b>Selected tier effect<\/b>Tier II effect\./);
});

test("the hired Playstyle Coach exposes its saved focus selector", () => {
  const html = render({
    budget: 0,
    totalWage: 300,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    playstyleFocus: "anticipate",
    playstyleOptions: [
      { id: "bruiser", name: "Bruiser" },
      { id: "anticipate", name: "Anticipate" }
    ],
    roles: [role("playstyle_coach", "Playstyle Coach", 1, [
      { id: 1, name: "Rae Sullivan", tier: "mid", tierLabel: "Tier II", wage: 300, specialism: "bruiser" }
    ], TIERS)]
  }).html;

  assert.match(html, /data-srw-playstyle-focus/);
  assert.match(html, /<option value="anticipate" selected>Anticipate<\/option>/);
  // The focus option matching the coach's style specialty is tagged.
  assert.match(html, /<option value="bruiser">Bruiser \(Specialty\)<\/option>/);
});

test("multi-slot staff cards span the layout and keep each member in its own grid row", () => {
  const rendered = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("scout", "Scout", 3, [], TIERS)]
  });

  assert.match(rendered.html, /class="srw-card srw-card-multiple"/);
  assert.match(rendered.css, /\.srw-grid>\.srw-card-multiple\{grid-column:1\/-1\}/);
  assert.match(rendered.css, /\.srw-card \.srw-roster\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
  assert.match(rendered.css, /\.srw-card \.srw-member\{display:grid;grid-template-columns:minmax\(0,1fr\) auto/);
});

test("Staff Rework renders stored expense messages for compatibility", () => {
  const mailBody = render({ roles: [] }).mailBodyHtml({
    data: {
      rlcExpenses: {
        from: "2026-08-01",
        to: "2026-08-31",
        lines: [
          { k: "wages", amount: 100 },
          { k: "staff-role-wages", name: "Scout wages", amount: 200 },
          { k: "staff", amount: 300 },
          { k: "staff-role-fees", name: "Engineer signing fees", amount: 400 },
          { k: "rent", amount: 500 },
          { k: "business", amount: 600 }
        ],
        total: 2100,
        budget: 5000
      }
    }
  });

  assert.match(mailBody, /Player and staff wages/);
  assert.match(mailBody, /Scout wages/);
  assert.match(mailBody, /Staff signing fees/);
  assert.match(mailBody, /Engineer signing fees/);
  assert.match(mailBody, /Rent and upkeep/);
  assert.match(mailBody, /Club business purchases/);
  assert.match(mailBody, /\$2,100/);
  assert.match(mailBody, /\$5,000/);
});

test("Staff Rework displays facility rent without the incompatible Facility Rent add-on", () => {
  const facilitiesWindowHtml = render({ roles: [] }, {
    list: [{ upkeep: 1500 }]
  }).facilitiesWindowHtml;

  assert.match(facilitiesWindowHtml(), /Rent: \$1,500/);
  assert.match(facilitiesWindowHtml(), /<div class="fac-card-foot">/);
});

test("Notifications Staff Reports tab filters Staff Rework, Youth Academy, Finance Director, and Data Analyst reports", () => {
  const rendered = render({ roles: [] }, null, [
    { id: 1, title: "Playstyle report", data: { staffReworkPlaystyleReport: {} } },
    { id: 2, title: "Youth scouting report", data: { rlcYouthReport: 1 } },
    { id: 3, title: "Academy development report", data: { rlcYouthDevelopmentReport: 1 } },
    { id: 4, title: "Loan monthly report", data: { rlcYouthLoanId: 1, rlcYouthLoanMonth: "2026-11" } },
    { id: 5, title: "Monthly expense report", data: { rlcExpenses: {} } },
    { id: 6, title: "Non-youth loan report", data: { rlcStaffLoanId: 1, rlcStaffLoanMonth: "2026-11" } },
    { id: 7, title: "Loan offer", data: { rlcYouthLoanOffer: 1 } },
    { id: 8, title: "Non-youth loan offer", data: { rlcStaffLoanOffer: 1 } },
    { id: 9, title: "Ordinary message", type: "news" },
    { id: 10, title: "Media Trainer automation report", data: { staffReworkMediaReport: {} } },
    { id: 11, title: "Media Trainer recommendations", data: { staffReworkMediaRecommendationReport: { recommendations: [] } } },
    { id: 12, title: "Financial Director report", data: { rlcFinancialDirectorReport: "1:2026-11" } },
    { id: 13, title: "Data Analyst monthly report", data: {
      rlcDataAnalystMonthlyReport: { key: "1:2026-11" }
    } }
  ]);
  const allHtml = rendered.inboxPaneHtml();
  assert.match(allHtml, /data-srw-inbox-tab="all">All<span class="n">13<\/span>/);
  assert.match(allHtml, /data-srw-inbox-tab="staff-reports">Staff Reports<span class="n">9<\/span>/);

  const button = {
    getAttribute: () => "staff-reports",
    closest: (selector) => selector === "[data-srw-inbox-tab]" ? button : null
  };
  rendered.listeners.click[0]({
    target: button,
    preventDefault: () => {},
    stopPropagation: () => {}
  });

  const reportsHtml = rendered.inboxPaneHtml();
  assert.match(reportsHtml, /data-srw-report-filter/);
  assert.match(reportsHtml, /<option value="data-analyst">Data Analyst<\/option>/);
  assert.match(reportsHtml, /Youth Development Coach/);
  for (const title of [
    "Playstyle report",
    "Youth scouting report",
    "Academy development report",
    "Loan monthly report",
    "Non-youth loan report",
    "Media Trainer automation report",
    "Media Trainer recommendations",
    "Financial Director report",
    "Data Analyst monthly report"
  ]) {
    assert.match(reportsHtml, new RegExp(title));
  }
  assert.doesNotMatch(reportsHtml, /Monthly expense report|Loan offer|Ordinary message|Club Expenses/);
  assert.equal(rendered.career.inbox.length, 13);

  const mediaFilter = {
    value: "media-trainer",
    matches: (selector) => selector === "[data-srw-report-filter]"
  };
  for (const listener of rendered.listeners.change) listener({ target: mediaFilter });
  const mediaReportsHtml = rendered.inboxPaneHtml();
  assert.match(mediaReportsHtml, /Media Trainer automation report/);
  assert.match(mediaReportsHtml, /Media Trainer recommendations/);
  assert.doesNotMatch(mediaReportsHtml, /Playstyle report|Youth scouting report|Loan monthly report/);

  const analystFilter = {
    value: "data-analyst",
    matches: (selector) => selector === "[data-srw-report-filter]"
  };
  for (const listener of rendered.listeners.change) listener({ target: analystFilter });
  const analystReportsHtml = rendered.inboxPaneHtml();
  assert.match(analystReportsHtml, /Data Analyst monthly report/);
  assert.doesNotMatch(analystReportsHtml, /Financial Director report|Playstyle report/);
});

test("non-youth loans render in Transfers and Squad, with shared capacity gating acceptance", () => {
  const rendered = render({
    nonYouthLoans: {
      available: true,
      manager: { hired: true, capacity: 2, activeCount: 2 },
      players: [{
        id: 11,
        name: "First Player",
        contractSeasons: 3,
        eligible: true,
        loanListed: true,
        loan: null
      }, {
        id: 15,
        name: "Custom User Name",
        contractSeasons: 3,
        eligible: false,
        isUserPlayer: true,
        loanListed: false,
        loan: null
      }],
      offers: [{
        id: 4,
        playerName: "First Player",
        clubName: "Host Club",
        fixtures: 15,
        wageSplit: { parentPercent: 20, hostPercent: 80 }
      }],
      loans: [{
        id: 8,
        playerName: "Another Player",
        hostClubName: "Second Host",
        fixturesRemaining: 10,
        wageSplit: { parentPercent: 60, hostPercent: 40 }
      }],
      history: []
    },
    roles: []
  });
  const transfers = rendered.transfersHtml();
  assert.match(transfers, /Non-youth loans/);
  assert.match(transfers, /Shared Loan Manager capacity: 2\/2 youth and non-youth loans/);
  assert.match(transfers, /class="srw-loan-player-header"><span>Player<\/span><span>Contract<\/span><span>Status<\/span><span>Action<\/span>/);
  assert.match(transfers, /class="srw-loan-row srw-loan-player-row"/);
  assert.match(transfers, /class="srw-loan-player-cell"><span class="srw-loan-mobile-label">Contract<\/span><span>3 seasons<\/span>/);
  assert.match(rendered.css, /\.srw-loan-player-header,\.srw-loan-player-row\{display:grid;grid-template-columns:/);
  assert.match(transfers, /data-srw-loan-action="loan-unlist"/);
  assert.match(transfers, /data-srw-loan-action="loan-accept"[^>]*disabled/);
  assert.match(transfers, /Wage split \(you\/host\): 20% \/ 80%/);
  assert.match(transfers, /Wage split \(you\/host\): 60% \/ 40%/);
  assert.match(transfers, /Your player-manager character cannot be loaned/);
  assert.doesNotMatch(transfers, /data-srw-loan-player="15"/);
  assert.match(transfers, /class="btn sm srw-loan-accept" data-srw-loan-action="loan-accept"/);
  assert.match(transfers, /class="btn sm srw-loan-decline" data-srw-loan-action="loan-decline"/);
  assert.match(rendered.css, /\.srw-loan-accept\{background:#2563eb/);
  assert.match(rendered.css, /\.srw-loan-decline\{background:#b91c1c/);

  const squad = rendered.squadHtml();
  assert.match(squad, /data-srw-loan-action="loan-unlist"/);
});

test("Finance lists the parent club's weekly share for youth and non-youth loans", () => {
  const noLoans = render({ roles: [] }).financesViewHtml();
  assert.equal(noLoans, '<div class="ec-block">Wages</div><div class="fin-slider"></div>');

  const rendered = render({
    nonYouthLoans: {
      loans: [{
        playerId: 11,
        playerName: "Loaned Pro",
        hostClubName: "Host Club",
        wageSplit: { parentPercent: 90, hostPercent: 10 },
        parentWeeklyWage: 5220
      }]
    },
    youthAcademy: {
      loans: [{
        playerId: 22,
        playerName: "Loaned Prospect",
        hostClubName: "Youth Host",
        wageSplit: { parentPercent: 30, hostPercent: 70 },
        parentWeeklyWage: 30
      }]
    },
    roles: []
  });
  const finance = rendered.financesViewHtml();

  assert.match(finance, /Players out on loan/);
  assert.match(finance, /Loaned Pro/);
  assert.match(finance, /On Loan at Host Club; your club pays 90% of wages/);
  assert.match(finance, /\$5,220 \/ wk/);
  assert.match(finance, /Loaned Prospect/);
  assert.match(finance, /On Loan at Youth Host; your club pays 30% of wages/);
  assert.match(finance, /\$30 \/ wk/);
  assert.ok(finance.indexOf("Players out on loan") < finance.indexOf('class="fin-slider"'));
});

test("Assistant Coach training controls unlock progressively by tier", () => {
  const tierOne = render({
    autoTrainUnlocked: true,
    autoFillUnlocked: false,
    trainingStrategyUnlocked: false,
    kickoffTrainingUnlocked: false,
    kickoffTrainingAvailable: true,
    autoTrainEnabled: true,
    autoFill: false,
    skipCapped: false,
    trainingStrategy: "random",
    roles: []
  }).html;
  assert.match(tierOne, /data-srw-setting="autoTrainEnabled" checked/);
  assert.match(tierOne, /data-srw-setting="autoFill" disabled/);
  assert.doesNotMatch(tierOne, /data-srw-setting="autoFill" disabled checked/);
  assert.match(tierOne, /At Tier I, Auto-Train only processes manually filled sessions; it will not fill empty slots/);
  assert.match(tierOne, /data-srw-setting="skipCapped" disabled/);
  assert.match(tierOne, /data-srw-training-strategy disabled/);
  assert.match(tierOne, /data-srw-setting="kickoffTrainingEnabled" disabled/);
  assert.match(tierOne, /Tier III Assistant Coach unlocks kickoff-strategy training/);

  const tierTwo = render({
    autoTrainUnlocked: true,
    autoFillUnlocked: true,
    trainingStrategyUnlocked: false,
    kickoffTrainingUnlocked: false,
    kickoffTrainingAvailable: true,
    autoTrainEnabled: true,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: []
  }).html;
  assert.match(tierTwo, /data-srw-setting="autoFill" checked/);
  assert.match(tierTwo, /data-srw-setting="skipCapped"/);
  assert.match(tierTwo, /data-srw-training-strategy disabled/);
  assert.match(tierTwo, /data-srw-setting="kickoffTrainingEnabled" disabled/);

  const tierThree = render({
    autoTrainUnlocked: true,
    autoFillUnlocked: true,
    trainingStrategyUnlocked: true,
    kickoffTrainingUnlocked: true,
    kickoffTrainingAvailable: true,
    autoTrainEnabled: true,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: []
  }).html;
  assert.match(tierThree, /data-srw-training-strategy>/);
  assert.doesNotMatch(tierThree, /data-srw-training-strategy disabled/);
  assert.match(tierThree, /data-srw-setting="kickoffTrainingEnabled"/);
  assert.doesNotMatch(tierThree, /data-srw-setting="kickoffTrainingEnabled" disabled/);
  assert.match(tierThree, /data-srw-kickoff-strategy disabled/);
});

test("Tier III kickoff training controls display the selection and submit changes", () => {
  const rendered = render({
    roles: [],
    autoTrainUnlocked: true,
    autoFillUnlocked: true,
    trainingStrategyUnlocked: true,
    kickoffTrainingUnlocked: true,
    kickoffTrainingAvailable: true,
    kickoffTrainingEnabled: true,
    kickoffTrainingActive: true,
    kickoffTrainingStrategy: "fake",
    autoFill: true,
    skipCapped: true,
    trainingStrategy: "focus-varied",
    kickoffTrainingOptions: [
      { id: "delay", name: "Delay", sessions: 1 },
      { id: "fake", name: "Fake", sessions: 2 }
    ]
  });
  assert.match(rendered.html, /data-srw-setting="kickoffTrainingEnabled" checked/);
  assert.match(rendered.html, /data-srw-kickoff-strategy><option value="delay"/);
  assert.match(rendered.html, /<option value="fake" selected>Fake \(2 training sessions\)<\/option>/);
  assert.match(rendered.html, /instead of training players until it is learned/);
  assert.match(rendered.html, /data-srw-setting="autoFill" disabled checked/);
  assert.match(rendered.html, /data-srw-setting="skipCapped" disabled checked/);
  assert.match(rendered.html, /data-srw-training-strategy disabled/);
  assert.match(rendered.html, /saved preferences resume afterward/);

  const target = {
    value: "delay",
    matches: (selector) => selector === "[data-srw-kickoff-strategy]"
  };
  rendered.listeners.change.forEach((listener) => listener({ target }));
  assert.deepEqual(JSON.parse(JSON.stringify(rendered.hubCalls[0][2])), {
    op: "settings",
    kickoffTrainingStrategy: "delay"
  });
});

test("non-youth loan listing is not offered when transfer protection is unavailable", () => {
  const rendered = render({
    nonYouthLoans: {
      available: false,
      manager: { hired: true, capacity: 2, activeCount: 0 },
      players: [{
        id: 11,
        name: "First Player",
        contractSeasons: 3,
        eligible: true,
        loanListed: false,
        loan: null
      }],
      offers: [],
      loans: [],
      history: []
    },
    roles: []
  });

  assert.doesNotMatch(rendered.transfersHtml(), /data-srw-loan-action="loan-list"/);
  assert.doesNotMatch(rendered.squadHtml(), /data-srw-loan-action="loan-list"/);
});

test("loaned non-youth players are greyed out and unselectable in Squad", () => {
  const rendered = render({
    nonYouthLoans: {
      available: false,
      manager: { hired: false, capacity: 0, activeCount: 1 },
      players: [
        {
          id: 11,
          name: "First Player",
          contractSeasons: 3,
          eligible: false,
          loanListed: false,
          loan: { id: 7, fixturesRemaining: 8 }
        },
        {
          id: 22,
          name: "Away Player",
          contractSeasons: 2,
          eligible: false,
          loanListed: false,
          loan: { id: 8, fixturesRemaining: 6 }
        }
      ],
      offers: [],
      loans: [],
      history: []
    },
    roles: []
  });
  const squad = rendered.squadHtml();

  assert.match(squad, /class="player-row srw-squad-loaned-player"[^>]*aria-disabled="true" tabindex="-1"/);
  assert.doesNotMatch(squad, /data-action="player-detail"/);
  assert.match(squad, /class="srw-squad-loan-status">On Loan<\/span>/);
  assert.match(squad, /class="srw-squad-loaned-list"/);
  assert.match(squad, /data-srw-loaned-player="22" aria-disabled="true" tabindex="-1"/);
  assert.match(rendered.css, /\.srw-squad-loaned-player\{[^}]*pointer-events:none/);
});

test("Notifications Staff Reports tab displays an empty state without reports", () => {
  const rendered = render({ roles: [] }, null, [
    { id: 1, title: "Loan offer", data: { rlcYouthLoanOffer: 1 } }
  ]);
  const button = {
    getAttribute: () => "staff-reports",
    closest: (selector) => selector === "[data-srw-inbox-tab]" ? button : null
  };
  rendered.listeners.click[0]({
    target: button,
    preventDefault: () => {},
    stopPropagation: () => {}
  });

  assert.match(rendered.inboxPaneHtml(), /No staff reports yet\./);
});

test("Phase A UI renders contract status colour, severance, renewal controls, and season selector", () => {
  const rendered = render({
    budget: 50000,
    weeklyWageRoom: 50000,
    roles: [{
      key: "engineer",
      name: "Engineer",
      summary: "Discounts",
      max: 1,
      hired: [{
        id: 7,
        role: "engineer",
        roleName: "Engineer",
        name: "Pavel Rios",
        tier: "bad",
        tierLabel: "Tier I",
        wage: 4500,
        contractEnd: "2026-09-06",
        daysRemaining: 5,
        renewalOpen: true,
        renewalAskingWage: 4500,
        severance: 100000
      }],
      tiers: [
        { key: "bad", label: "Tier I", wage: 4500, fee: 0, unlocked: true, desc: "15% off" },
        { key: "mid", label: "Tier II", wage: 10000, fee: 0, unlocked: true, desc: "25% off" }
      ]
    }]
  });

  assert.match(rendered.html, /srw-contract-critical/);
  assert.match(rendered.html, /Contract ends 2026-09-06/);
  assert.match(rendered.html, /Severance if fired: \$100,000/);
  assert.match(rendered.html, /data-srw-fire="7" disabled/);
  assert.match(rendered.html, /data-srw-renew="7"/);
  assert.match(rendered.html, /data-srw-renew-seasons="7"/);
  assert.match(rendered.html, /data-srw-contract-seasons="engineer"/);

  const renewBtn = {
    disabled: false,
    hasAttribute: (attr) => attr === "data-srw-renew",
    getAttribute: (attr) => attr === "data-srw-renew" ? "7" : null,
    closest: (sel) => sel.indexOf("[data-srw-renew]") >= 0 ? renewBtn : null
  };
  rendered.listeners.click[2]({
    target: renewBtn,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.deepEqual(JSON.parse(JSON.stringify(rendered.hubCalls[0])), ["staff-rework", "staff", { op: "renew", id: 7, seasons: 2 }]);
});

test("market candidates render in the hire form with terms and listing details", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("engineer", "Engineer", 1, [], TIERS.map((tier) => Object.assign({}, tier)))]
  });
  rendered.sandbox.S.staffRework.roles[0].candidates = [
    {
      id: 41, name: "Mila Novak", tier: "bad", tierLabel: "Tier I",
      attributes: { organisation: 12 }, personalFactor: 1, specialism: "Youth Development",
      wage: 160, fee: 0, listedOn: "2026-09-02", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    },
    {
      id: 42, name: "Andrei Costa", tier: "mid", tierLabel: "Tier II",
      attributes: { organisation: 15 }, personalFactor: 1, specialism: null,
      wage: 320, fee: 25000, listedOn: "2026-09-05", formerStaff: true,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    }
  ];
  const html = rendered.sandbox.tabInnerHtml();

  assert.match(html, /<span>Candidate<\/span>/);
  assert.match(html, /data-srw-candidate="engineer"/);
  assert.match(html, /value="41"[^>]*data-tier="bad"[^>]*data-name="Mila Novak"[^>]*data-wage="160"/);
  assert.match(html, /Mila Novak - Tier I - Organisation: 12 - Specialty: Youth Development - \$160 weekly - listed 2026-09-02/);
  assert.match(html, /value="42"[^>]*data-tier="mid"/);
  assert.match(html, /Andrei Costa - Tier II - Organisation: 15 - \$25,000 signing fee \/ \$320 weekly - listed 2026-09-05/);
});

test("roles without market candidates keep the legacy hire form", () => {
  const html = render({
    budget: 0,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: true,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("mental_coach", "Mental Coach", 1, [], TIERS)]
  }).html;
  assert.doesNotMatch(html, /data-srw-candidate/);
  assert.match(html, /Hire Mental Coach/);
});

test("selecting a market candidate relabels the hire button and hire sends the listing", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("engineer", "Engineer", 1, [], TIERS.map((tier) => Object.assign({}, tier)))]
  });
  rendered.sandbox.S.staffRework.roles[0].candidates = [{
    id: 41, name: "Mila Novak", tier: "bad", tierLabel: "Tier I",
    attributes: {}, personalFactor: 1, specialism: null,
    wage: 160, fee: 0, listedOn: "2026-09-02", formerStaff: false,
    requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
  }];

  const hireBtn = {
    textContent: "Hire Engineer",
    disabled: true,
    title: "",
    hasAttribute: (attr) => attr === "data-srw-replace",
    getAttribute: (attr) => attr === "data-srw-current-wage" ? "0"
      : attr === "data-srw-current-tier" ? "" : null
  };
  const select = {
    value: "41",
    selectedIndex: 0,
    options: [{
      getAttribute: (attr) => attr === "data-tier" ? "bad"
        : attr === "data-name" ? "Mila Novak"
        : attr === "data-wage" ? "160" : null
    }],
    matches: (selector) => selector === "[data-srw-candidate]",
    getAttribute: (attr) => attr === "data-srw-candidate" ? "engineer" : null,
    closest: () => ({ querySelector: (selector) => selector === "[data-srw-hire]" ? hireBtn : null })
  };
  rendered.listeners.change.forEach((listener) => listener({ target: select }));

  assert.equal(hireBtn.textContent, "Replace with Mila Novak (Tier I)");
  assert.equal(hireBtn.disabled, false);

  const tierInput = { value: "bad" };
  const nameInput = { value: "" };
  const seasonsInput = { value: "2" };
  rendered.sandbox.document.querySelector = (selector) => {
    if (selector === '[data-srw-tier="engineer"]') return tierInput;
    if (selector === '[data-srw-name="engineer"]') return nameInput;
    if (selector === '[data-srw-contract-seasons="engineer"]') return seasonsInput;
    if (selector === '[data-srw-candidate="engineer"]') return select;
    return null;
  };
  const hireTarget = {
    disabled: false,
    hasAttribute: (attr) => attr === "data-srw-hire",
    getAttribute: (attr) => attr === "data-srw-hire" ? "engineer" : null
  };
  rendered.listeners.click.forEach((listener) => listener({
    target: { closest: (selector) => selector.indexOf("[data-srw-hire]") >= 0 ? hireTarget : null },
    preventDefault: () => {},
    stopPropagation: () => {}
  }));
  assert.deepEqual(JSON.parse(JSON.stringify(rendered.hubCalls[0])), [
    "staff-rework", "staff", { op: "hire", role: "engineer", tier: "bad", name: "", listingId: 41, seasons: 2 }
  ]);
});

test("candidate listings replace the tier dropdown as the single hiring control", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("engineer", "Engineer", 1, [], TIERS.map((tier) => Object.assign({}, tier)))]
  });
  rendered.sandbox.S.staffRework.roles[0].candidates = [
    {
      id: 41, name: "Mila Novak", tier: "bad", tierLabel: "Tier I",
      attributes: { organisation: 12 }, personalFactor: 1, specialism: null,
      wage: 160, fee: 0, listedOn: "2026-09-02", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    },
    {
      id: 42, name: "Andrei Costa", tier: "mid", tierLabel: "Tier II",
      attributes: {}, personalFactor: 1, specialism: null,
      wage: 320, fee: 0, listedOn: "2026-09-05", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    }
  ];
  const html = rendered.sandbox.tabInnerHtml();

  // The candidate dropdown is the only hiring control; the tier dropdown is hidden.
  assert.match(html, /data-srw-candidate="engineer"/);
  assert.doesNotMatch(html, /data-srw-tier="engineer"/);
  // The hire button and effect preview follow the first listed candidate.
  assert.match(html, />Hire Mila Novak<\/button>/);
  assert.match(html, /data-srw-effect="engineer"><b>Selected tier effect<\/b>Tier I effect\./);
});

test("the tier dropdown remains as a fallback when no candidates are listed", () => {
  const html = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("engineer", "Engineer", 1, [], TIERS.map((tier) => Object.assign({}, tier)))]
  }).html;
  assert.doesNotMatch(html, /data-srw-candidate/);
  assert.match(html, /data-srw-tier="engineer"/);
  assert.match(html, />Hire<\/button>/);
});

test("upgrade buttons bake in the selected tier when the tier dropdown is hidden", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("engineer", "Engineer", 1, [{
      id: 7, role: "engineer", roleName: "Engineer", name: "Pavel Rios",
      tier: "bad", tierLabel: "Tier I", wage: 150, contractEnd: "2027-06-30",
      daysRemaining: 200, renewalOpen: false, renewalAskingWage: 150, severance: 0
    }], TIERS.map((tier) => Object.assign({}, tier)))]
  });
  rendered.sandbox.S.staffRework.roles[0].candidates = [{
    id: 42, name: "Andrei Costa", tier: "mid", tierLabel: "Tier II",
    attributes: {}, personalFactor: 1, specialism: null,
    wage: 320, fee: 0, listedOn: "2026-09-05", formerStaff: false,
    requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
  }];
  const html = rendered.sandbox.tabInnerHtml();

  assert.doesNotMatch(html, /data-srw-tier="engineer"/);
  // The upgrade button carries the suggested tier so upgrades keep working
  // without a tier dropdown on the card.
  assert.match(html, /data-srw-upgrade="7"[^>]*data-srw-upgrade-tier="mid"/);
  // Replace button follows the single candidate (higher tier, affordable, so enabled).
  assert.match(html, />Replace with Andrei Costa \(Tier II\)<\/button>/);
});
test("upgrade buttons and the tier selector show the training costs", () => {
  const html = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    upgradeCosts: { mid: 25000, best: 100000 },
    roles: [
      role("physio", "Physio", 2, [
        { id: 3, name: "Dr. Anna Reed", tier: "bad", tierLabel: "Tier I", wage: 150 },
        { id: 4, name: "Dr. Ben Ortiz", tier: "mid", tierLabel: "Tier II", wage: 300 }
      ], TIERS.map((tier) => Object.assign({}, tier))),
      role("engineer", "Engineer", 1, [
        { id: 7, name: "Pavel Rios", tier: "bad", tierLabel: "Tier I", wage: 150 }
      ], TIERS.map((tier) => Object.assign({}, tier)))
    ]
  }).html;

  // The full role lists both training costs beside the Upgrade tier selector.
  assert.match(html, /Upgrading costs \$25,000 \(Tier II\) \/ \$100,000 \(Tier III\) from the club budget/);
  // Full-role upgrade buttons target Tier III and show its cost, with the
  // training cost still explained on hover while enabled.
  assert.match(html, />Upgrade to Tier III \(\$100,000\)<\/button>/);
  assert.match(html, /data-srw-upgrade="3"[^>]*title="Training cost: \$100,000"/);
  // The single-slot role's upgrade button targets the suggested Tier II.
  assert.match(html, />Upgrade to Tier II \(\$25,000\)<\/button>/);
  assert.match(html, /data-srw-upgrade="7"[^>]*title="Training cost: \$25,000"/);
});

test("attribute and specialism labels are formatted for display", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [role("scout", "Scout", 1, [], TIERS.map((tier) => Object.assign({}, tier)))]
  });
  rendered.sandbox.S.staffRework.roles[0].candidates = [
    {
      id: 51, name: "Ivan Petrov", tier: "best", tierLabel: "Tier III",
      attributes: { eye_for_talent: 14, efficiency: 11 }, personalFactor: 1, specialism: "mena",
      wage: 500, fee: 0, listedOn: "2026-09-01", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    },
    {
      id: 52, name: "Liam Cross", tier: "bad", tierLabel: "Tier I",
      attributes: {}, personalFactor: 1, specialism: "tiki_taka",
      wage: 150, fee: 0, listedOn: "2026-09-02", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    },
    {
      id: 53, name: "Zoe Bennett", tier: "mid", tierLabel: "Tier II",
      attributes: { efficiency: 9 }, personalFactor: 1, specialism: "na",
      wage: 300, fee: 0, listedOn: "2026-09-03", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    }
  ];
  const html = rendered.sandbox.tabInnerHtml();

  // Multi-word attribute keys lose their underscores and start with a capital.
  assert.match(html, /Eye for Talent: 14, Efficiency: 11/);
  // Scout region specialisms are shown in all caps.
  assert.match(html, /Ivan Petrov - Tier III - Eye for Talent: 14, Efficiency: 11 - Specialty: MENA/);
  assert.match(html, /Zoe Bennett - Tier II - Efficiency: 9 - Specialty: NA/);
  // Playstyle style specialisms are shown in title case.
  assert.match(html, /Liam Cross - Tier I - Specialty: Tiki Taka/);
});

test("hired scouts and playstyle coaches show their specialty in the roster", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [
      {
        key: "scout", name: "Scout", summary: "Scouts", max: 3,
        hired: [{
          id: 71, role: "scout", roleName: "Scout", name: "Rin Sato",
          tier: "mid", tierLabel: "Tier II", wage: 9500,
          specialism: "apac"
        }],
        tiers: [
          { key: "bad", label: "Tier I", wage: 4500, fee: 0, unlocked: true, desc: "d" },
          { key: "mid", label: "Tier II", wage: 9500, fee: 0, unlocked: true, desc: "d" },
          { key: "best", label: "Tier III", wage: 16500, fee: 0, unlocked: true, desc: "d" }
        ]
      },
      {
        key: "playstyle_coach", name: "Playstyle Coach", summary: "Coaches", max: 1,
        hired: [{
          id: 72, role: "playstyle_coach", roleName: "Playstyle Coach", name: "Rae Sullivan",
          tier: "best", tierLabel: "Tier III", wage: 21500,
          specialism: "bruiser"
        }],
        tiers: [
          { key: "bad", label: "Tier I", wage: 5500, fee: 0, unlocked: true, desc: "d" },
          { key: "mid", label: "Tier II", wage: 11500, fee: 0, unlocked: true, desc: "d" },
          { key: "best", label: "Tier III", wage: 21500, fee: 0, unlocked: true, desc: "d" }
        ]
      }
    ]
  });
  const html = rendered.html;
  // Scout regions are all caps; playstyle styles are title case.
  assert.match(html, /Specialty: APAC/);
  assert.match(html, /Specialty: Bruiser/);
  // Staff without a specialism show no specialty line.
  assert.doesNotMatch(html, /Specialty: Undefined/);
});

test("specialty descriptions explain what a Scout region and a Coach style do", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    playstyleFocus: "technical",
    roles: [
      {
        key: "scout", name: "Scout", summary: "Scouts", max: 3,
        effectAttribute: "efficiency",
        hired: [{
          id: 71, role: "scout", roleName: "Scout", name: "Rin Sato",
          tier: "mid", tierLabel: "Tier II", wage: 9500,
          specialism: "apac", attributes: { efficiency: 14 }
        }],
        tiers: [
          { key: "bad", label: "Tier I", wage: 4500, fee: 0, speed: 1, unlocked: true, desc: "d" },
          { key: "mid", label: "Tier II", wage: 9500, fee: 0, speed: 1.3, unlocked: true, desc: "d" },
          { key: "best", label: "Tier III", wage: 16500, fee: 0, speed: 1.8, unlocked: true, desc: "d" }
        ],
        candidates: [{
          id: 70, name: "Kai Moreno", tier: "best", tierLabel: "Tier III",
          attributes: { efficiency: 14 }, personalFactor: 1, specialism: "mena",
          wage: 550, fee: 0, listedOn: "2026-09-02", formerStaff: false,
          requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
        }]
      },
      {
        key: "playstyle_coach", name: "Playstyle Coach", summary: "Coaches", max: 1,
        effectAttribute: "tactics",
        hired: [{
          id: 72, role: "playstyle_coach", roleName: "Playstyle Coach", name: "Rae Sullivan",
          tier: "best", tierLabel: "Tier III", wage: 21500,
          specialism: "technical", attributes: { tactics: 14 }
        }],
        tiers: [
          { key: "bad", label: "Tier I", wage: 5500, fee: 0, winChance: 0.25, lossChance: 0.125, unlocked: true, desc: "d" },
          { key: "mid", label: "Tier II", wage: 11500, fee: 0, winChance: 0.40, lossChance: 0.20, unlocked: true, desc: "d" },
          { key: "best", label: "Tier III", wage: 21500, fee: 0, winChance: 0.40, lossChance: 0.20, unlocked: true, desc: "d" }
        ]
      }
    ]
  });
  const html = rendered.html;
  // The hired Scout's specialty spells out the Academy point shift for Tier II.
  assert.match(html, /Specialty APAC: Academy searches in APAC move 4 points from Standard to Promising \(Tier II\)/);
  // The listed candidate's specialty uses its own region and tier.
  assert.match(html, /Specialty MENA: Academy searches in MENA move 5 points from Standard to Promising \(Tier III\)/);
  // The Playstyle Coach's specialty spells out both roll chances with values.
  assert.match(html, /Specialty Technical: when your focus is Technical, the development roll chance rises from 40% to 44% after a win and from 20% to 22% after a loss \(capped at 50%\)/);
  // Efficiency now reports the real post-floor tier speed.
  assert.match(html, /Efficiency: 14 — scouting job speed \+15% \(1\.5x for this tier\)/);
});

test("a Scout at its tier's anchor states that Efficiency changes nothing", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [{
      key: "scout", name: "Scout", summary: "Scouts", max: 3,
      effectAttribute: "efficiency",
      hired: [{
        id: 81, role: "scout", roleName: "Scout", name: "Noor Haddad",
        tier: "bad", tierLabel: "Tier I", wage: 4500,
        specialism: null, attributes: { efficiency: 3 }
      }],
      tiers: [
        { key: "bad", label: "Tier I", wage: 4500, fee: 0, speed: 1, unlocked: true, desc: "d" },
        { key: "mid", label: "Tier II", wage: 9500, fee: 0, speed: 1.3, unlocked: true, desc: "d" },
        { key: "best", label: "Tier III", wage: 16500, fee: 0, speed: 1.8, unlocked: true, desc: "d" }
      ]
    }]
  });
  assert.match(rendered.html, /Efficiency: 3 — no change to this tier&#39;s scouting job speed \(at the tier base\)/);
});

test("effect preview shows the attribute bonus note for the selected candidate", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [Object.assign(role("engineer", "Engineer", 1, [], TIERS.map((tier) => Object.assign({}, tier))), { effectAttribute: "cost_control" })]
  });
  rendered.sandbox.S.staffRework.roles[0].candidates = [
    {
      id: 41, name: "Mila Novak", tier: "bad", tierLabel: "Tier I",
      attributes: { cost_control: 17 }, personalFactor: 1, specialism: null,
      wage: 160, fee: 0, listedOn: "2026-09-02", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    },
    {
      id: 42, name: "Andrei Costa", tier: "bad", tierLabel: "Tier I",
      attributes: { cost_control: 6 }, personalFactor: 1, specialism: null,
      wage: 320, fee: 0, listedOn: "2026-09-05", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    }
  ];
  const html = rendered.sandbox.tabInnerHtml();

  // The first candidate's attribute drives the supplementary note.
  assert.match(html, /Cost Control: 17 — facility, Academy and business discounts \+42% above the tier base/);

  // Switching candidates rebuilds the effect block; the note must survive.
  const effectDiv = { innerHTML: "" };
  const hireBtn = {
    textContent: "", disabled: false, title: "",
    hasAttribute: () => false,
    getAttribute: () => null
  };
  const select = {
    value: "42",
    selectedIndex: 0,
    options: [{
      getAttribute: (attr) => attr === "data-tier" ? "bad"
        : attr === "data-name" ? "Andrei Costa"
        : attr === "data-wage" ? "320" : null
    }],
    matches: (selector) => selector === "[data-srw-candidate]",
    getAttribute: (attr) => attr === "data-srw-candidate" ? "engineer" : null,
    closest: () => ({
      querySelector: (selector) => {
        if (selector === "[data-srw-hire]") return hireBtn;
        if (selector === '[data-srw-effect="engineer"]') return effectDiv;
        return null;
      }
    })
  };
  rendered.listeners.change.forEach((listener) => listener({ target: select }));
  // The note span must be part of the rebuilt effect block, not destroyed when
  // the tier description is refreshed.
  assert.ok(effectDiv.innerHTML.indexOf("data-srw-effect-attr") >= 0,
    "effect block should keep the note span: " + effectDiv.innerHTML);
  assert.ok(effectDiv.innerHTML.indexOf("Cost Control: 6 — facility, Academy and business discounts +9% above the tier base") >= 0,
    "effect block should contain the updated note: " + effectDiv.innerHTML);
});

test("attribute bonus note is hidden when attribute effects are disabled", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    attributeEffectsEnabled: false,
    roles: [Object.assign(role("engineer", "Engineer", 1, [], TIERS.map((tier) => Object.assign({}, tier))), { effectAttribute: "cost_control" })]
  });
  rendered.sandbox.S.staffRework.roles[0].candidates = [{
    id: 41, name: "Mila Novak", tier: "bad", tierLabel: "Tier I",
    attributes: { cost_control: 17 }, personalFactor: 1, specialism: null,
    wage: 160, fee: 0, listedOn: "2026-09-02", formerStaff: false,
    requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
  }];
  const html = rendered.sandbox.tabInnerHtml();
  assert.doesNotMatch(html, /business discounts boosted/);
  assert.match(html, /data-srw-effect-attr="engineer"><\/span>/);
});

test("hired staff show their attributes and effect note in the roster", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [{
      key: "assistant_coach", name: "Assistant Coach", summary: "Coaches", max: 1,
      effectAttribute: "training",
      hired: [{
        id: 81, role: "assistant_coach", roleName: "Assistant Coach", name: "Ari Novak",
        tier: "mid", tierLabel: "Tier II", wage: 12500,
        attributes: { training: 17 }
      }],
      tiers: [
        { key: "bad", label: "Tier I", wage: 6000, fee: 0, unlocked: true, desc: "d" },
        { key: "mid", label: "Tier II", wage: 12500, fee: 0, unlocked: true, desc: "d" },
        { key: "best", label: "Tier III", wage: 24000, fee: 0, unlocked: true, desc: "d" }
      ]
    }]
  });
  const html = rendered.html;
  // The hired member's attributes are listed with display labels.
  assert.match(html, /Attributes: Training: 17/);
  // The supplementary effect note stays for hired staff too.
  assert.match(html, /Training: 17 — training gains \+24% above the tier base/);
});

test("youth coach candidates show the Teaching effect note", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [Object.assign(role("youth_coach", "Youth Development Coach", 1, [], TIERS.map((tier) => Object.assign({}, tier))), { effectAttribute: "teaching" })]
  });
  rendered.sandbox.S.staffRework.roles[0].candidates = [
    {
      id: 91, name: "Nia Okoye", tier: "bad", tierLabel: "Tier I",
      attributes: { teaching: 7 }, personalFactor: 1, specialism: null,
      wage: 180, fee: 0, listedOn: "2026-09-02", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    }
  ];
  const html = rendered.sandbox.tabInnerHtml();
  // Teaching 7 at Tier I anchor 3 -> multiplier 1.12 -> +12% above the tier base.
  assert.match(html, /Teaching: 7 — Academy weekly growth chance \+12% above the tier base/);
});

test("scout notes describe both Efficiency and Eye for Talent", () => {
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [Object.assign(
      role("scout", "Scout", 3, [{
        id: 96, role: "scout", roleName: "Scout", name: "Milo Vega",
        tier: "mid", tierLabel: "Tier II", wage: 9500,
        attributes: { efficiency: 12, eye_for_talent: 6 }
      }], TIERS.map((tier) => Object.assign({}, tier))),
      { effectAttribute: "efficiency" }
    )]
  });
  rendered.sandbox.S.staffRework.roles[0].candidates = [
    {
      id: 95, name: "Rin Sato", tier: "mid", tierLabel: "Tier II",
      attributes: { efficiency: 12, eye_for_talent: 14 }, personalFactor: 1,
      specialism: "apac", wage: 300, fee: 0, listedOn: "2026-09-02", formerStaff: false,
      requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
    }
  ];
  const html = rendered.sandbox.tabInnerHtml();

  // The hire form shows the efficiency note and the Eye for Talent line.
  assert.match(html, /Efficiency: 12 — scouting job speed \+9% above the tier base/);
  assert.match(html, /Eye for Talent: 14 — Academy prospect quality odds shift 2\.5 points toward Promising and Prodigy \(mostly Promising\)/);
  // The hired scout's roster note describes his own Eye for Talent too.
  assert.match(html, /Eye for Talent: 6 — Academy prospect quality odds shift 1\.5 points toward Standard/);
  // Neutral Eye for Talent (10) adds no extra line.
  rendered.sandbox.S.staffRework.roles[0].candidates[0].attributes.eye_for_talent = 9;
  const neutral = rendered.sandbox.tabInnerHtml();
  const neutralNote = neutral.slice(neutral.indexOf("data-srw-effect-attr"), neutral.indexOf("</span></div>"));
  assert.doesNotMatch(neutralNote, /Eye for Talent/);
});

test("the efficiency note respects the scout speed floor at Tier I", () => {
  const tiersWithSpeed = [
    { key: "bad", label: "Tier I", fee: 0, wage: 150, speed: 1, desc: "Tier I effect." },
    { key: "mid", label: "Tier II", fee: 0, wage: 300, speed: 1.3, desc: "Tier II effect." },
    { key: "best", label: "Tier III", fee: 0, wage: 550, speed: 1.8, desc: "Tier III effect." }
  ];
  const rendered = render({
    budget: 1000000,
    totalWage: 0,
    monthlyRent: 0,
    rentArrears: 0,
    facilityBanUntil: null,
    autoTrainUnlocked: false,
    autoTrainEnabled: false,
    autoFill: true,
    skipCapped: false,
    trainingStrategy: "random",
    roles: [Object.assign(role("scout", "Scout", 3, [], tiersWithSpeed.map((tier) => Object.assign({}, tier))), { effectAttribute: "efficiency" })]
  });
  // Tier I (speed 1.0) with Efficiency 6: the engine floors the speed at
  // 1.0x, so no reduction note may be shown.
  rendered.sandbox.S.staffRework.roles[0].candidates = [{
    id: 97, name: "Tariq Vale", tier: "bad", tierLabel: "Tier I",
    attributes: { efficiency: 6 }, personalFactor: 1, specialism: null,
    wage: 150, fee: 0, listedOn: "2026-09-02", formerStaff: false,
    requiredFacilityTier: 0, requiredFacilityTierName: "None", unlocked: true
  }];
  const tierOne = rendered.sandbox.tabInnerHtml();
  assert.doesNotMatch(tierOne, /scouting job speed (reduced|below)/);
  // Tier II (speed 1.3) with the same Efficiency: the reduction is real.
  rendered.sandbox.S.staffRework.roles[0].candidates[0].tier = "mid";
  rendered.sandbox.S.staffRework.roles[0].candidates[0].tierLabel = "Tier II";
  const tierTwo = rendered.sandbox.tabInnerHtml();
  assert.match(tierTwo, /Efficiency: 6 — scouting job speed 9% below the tier base \(1\.18x for this tier\)/);
});

test("media and financial preferences render locked but visible before their staff are hired", () => {
  const html = render({ roles: [] }).html;

  // The full media fieldset is present with every control disabled.
  assert.match(html, /class="srw-options srw-media-options"/);
  assert.match(html, /<select data-srw-media-mode disabled>/);
  assert.match(html, /data-srw-setting="mediaScheduleBlockedReports" disabled/);
  assert.match(html, /data-srw-setting="mediaAutoAcceptReports" disabled/);
  assert.match(html, /Hire a Media Trainer to set media offer preferences/);

  // The full financial fieldset is present with every control disabled.
  assert.match(html, /class="srw-options srw-financial-options"/);
  assert.match(html, /data-srw-setting="autoManageFinances" disabled/);
  assert.match(html, /data-srw-setting="sendMonthlyExpenseReport" disabled/);
  assert.match(html, /data-srw-setting="autoPayArrears" disabled/);
  assert.match(html, /<select data-srw-financial-policy disabled>/);
  assert.match(html, /Hire a Financial Director to unlock Financial Preferences/);
});

test("unlocked media and financial preferences keep their controls enabled", () => {
  const html = render({
    roles: [],
    mediaPreferencesUnlocked: true,
    financialPreferencesUnlocked: true,
    autoManageFinances: true
  }).html;
  assert.doesNotMatch(html, /<select data-srw-media-mode disabled>/);
  assert.doesNotMatch(html, /<select data-srw-financial-policy disabled>/);
  assert.doesNotMatch(html, /Hire a Media Trainer to set media offer preferences/);
  assert.doesNotMatch(html, /Hire a Financial Director to unlock Financial Preferences/);
});

test("the staff XP help panel toggles from the question-mark button", () => {
  const rendered = render({ roles: [] });
  // The button is always present; the panel starts closed.
  assert.match(rendered.html, /data-srw-xp-help/);
  assert.match(rendered.html, /aria-expanded="false"/);
  assert.doesNotMatch(rendered.html, /class="srw-xp-help"/);

  const target = {
    disabled: false,
    hasAttribute: (name) => name === "data-srw-xp-help",
    getAttribute: () => null,
    closest: (selector) => selector.indexOf("[data-srw-xp-help]") >= 0 ? target : null
  };
  const click = () => rendered.listeners.click.forEach((listener) => listener({
    target,
    preventDefault: () => {},
    stopPropagation: () => {}
  }));

  click();
  const opened = rendered.sandbox.tabInnerHtml();
  assert.match(opened, /class="srw-xp-help"/);
  assert.match(opened, /aria-expanded="true"/);
  assert.match(opened, /Earning experience/);
  assert.match(opened, /Training points/);
  assert.match(opened, /\+5 XP for each newly played fixture of your club/);
  assert.match(opened, /\+15 XP per delivered scouting report/);
  assert.match(opened, /\+5 XP per Academy growth week/);
  assert.match(opened, /\+5 XP per successful loan development roll/);
  assert.match(opened, /Data Analysts earn no XP/);
  assert.match(opened, /100 XP at Tier I, 150 at Tier II, 200 at Tier III/);
  assert.match(opened, /[$]25,000 [(]Tier II[)] or [$]100,000 [(]Tier III[)]/);

  // A second click closes the panel again.
  click();
  const closed = rendered.sandbox.tabInnerHtml();
  assert.doesNotMatch(closed, /class="srw-xp-help"/);
  assert.match(closed, /aria-expanded="false"/);
});
