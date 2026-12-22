"use strict";

(function () {
  var analysisView = "overview";
  var analysisInsightModels = [];
  var analysisOverviewModels = [];
  var analysisInsightOpenId = null;
  var analysisTeamId = null;
  var analysisPlayerFilterStates = Object.create(null);
  var analysisTeamRegion = "all";
  var analysisTrendMetricByContext = Object.create(null);
  var analysisRegionId = "all";
  var analysisOpponentId = "all";
  var analysisTeamSearchQuery = null;
  var analysisOpponentSearchQuery = null;
  var analysisPeriod = "fixture";
  var analysisFixtureId = "all";
  var analysisMonth = "all";
  var analysisRankingMetric = "goals_per_game";
  var analysisRankingOrder = "desc";
  var analysisScatterX = "goals_per_game";
  var analysisScatterY = "assists_per_game";
  var analysisScatterSelectedPlayerId = null;
  var analysisScatterSelectedClubId = null;
  var analysisPerGameMetrics = [
    "goals_per_game", "assists_per_game", "saves_per_game", "shots_per_game",
    "mvps_per_game", "score_per_game"
  ];
  var analysisPerFixtureMetrics = [
    "goals_per_fixture", "assists_per_fixture", "saves_per_fixture", "shots_per_fixture",
    "mvps_per_fixture", "wins_per_fixture", "losses_per_fixture", "score_per_fixture"
  ];
  var analysisTotalMetrics = [
    "goals", "assists", "saves", "shots", "mvps", "wins", "losses"
  ];
  var analysisDerivedMetrics = [
    "recorded_goal_participation",
    "shot_conversion", "saves_per_goal_allowed"
  ];
  var analysisPlayerMetricColumns = [
    "goals_per_game", "assists_per_game", "saves_per_game",
    "shots_per_game", "score_per_game"
  ];
  var analysisRegionMetricColumns = [
    "fixtures", "winRate", "goalsFor", "goalsAgainst",
    "players", "playerGames", "playerGoals"
  ];
  var analysisClubMetricColumns = ["fixtures", "record", "goalsFor", "goalsAgainst"];
  var analysisPlayerMetricOptions = analysisPerGameMetrics.concat(
    analysisDerivedMetrics, ["wage", "market_value"]
  );
  var analysisPerformanceMetrics = analysisPerGameMetrics
    .concat(analysisPerFixtureMetrics, analysisTotalMetrics, analysisDerivedMetrics);
  var analysisRankingMetrics = analysisPerformanceMetrics.concat(["market_value"]);
  var analysisScatterYMetrics = analysisPerformanceMetrics;
  var analysisScatterXMetrics = analysisScatterYMetrics.concat(["wage", "market_value"]);
  var analysisTableSort = {};
  var analysisDetailsOpen = {};
  var analysisRegionMetricOptions = [
    ["fixtures", "Fixture Sample"], ["winRate", "Win Rate"], ["wins", "Team Wins"],
    ["losses", "Team Losses"], ["goalsFor", "Goals For per Fixture"],
    ["goalsAgainst", "Goals Against per Fixture"],
    ["goalsForPerGame", "Goals For per Individual Game"],
    ["goalsAgainstPerGame", "Goals Against per Individual Game"],
    ["goalDifference", "Goal Difference per Fixture"], ["players", "Players with Data"],
    ["playerGames", "Player Games"], ["playerGoals", "Player Goals per Individual Game"],
    ["playerAssists", "Player Assists per Individual Game"],
    ["playerSaves", "Player Saves per Individual Game"],
    ["playerShots", "Player Shots per Individual Game"],
    ["playerMvps", "Player MVPs per Individual Game"]
  ];
  var analysisClubMetricOptions = [
    ["fixtures", "Team Fixtures"], ["record", "Series Record"],
    ["wins", "Team Wins"], ["losses", "Team Losses"], ["winRate", "Win Rate"],
    ["goalsFor", "Goals For per Fixture"], ["goalsAgainst", "Goals Against per Fixture"],
    ["goalsForPerGame", "Goals For per Individual Game"],
    ["goalsAgainstPerGame", "Goals Against per Individual Game"],
    ["goalDifference", "Goal Difference per Fixture"],
    ["players", "Players with Data"], ["playerGames", "Player Games"],
    ["playerGoals", "Player Goals per Individual Game"],
    ["playerAssists", "Player Assists per Individual Game"],
    ["playerSaves", "Player Saves per Individual Game"],
    ["playerShots", "Player Shots per Individual Game"],
    ["playerMvps", "Player MVPs per Individual Game"]
  ];
  var analysisSortableColumns = {
    "comparison-recent-fixtures": ["stat", "first", "second"],
    "comparison-result-performance": ["stat", "first", "second"],
    regions: ["region", "clubs", "regionMetric0", "regionMetric1", "regionMetric2", "regionMetric3", "regionMetric4", "regionMetric5", "regionMetric6"],
    clubs: ["club", "region", "clubMetric0", "clubMetric1", "clubMetric2", "clubMetric3"],
    players: [
      "player", "club", "games", "goals", "assists", "saves", "shots", "mvps",
      "record", "score", "playerMetric0", "playerMetric1", "playerMetric2",
      "playerMetric3", "playerMetric4"
    ]
  };
  var analysisVisualizationTypes = {
    "recent-fixtures": "radar",
    "result-performance": "radar"
  };
  var analysisComparisonMetricFilters = {};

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
      var analystMonthly = message && message.data && message.data.rlcDataAnalystMonthlyReport;
      var analystOpponent = message && message.data && message.data.rlcDataAnalystOpponentReport;
      if (analystMonthly || analystOpponent) {
        var players = (analystMonthly || analystOpponent).players || [];
        function analystRate(value, suffix) {
          return value == null || !Number.isFinite(Number(value))
            ? tl("Unavailable")
            : Number(value).toFixed(1) + (suffix || "");
        }
        function analystPlayerRows(rows, monthly) {
          if (!rows.length) {
            return '<tr><td colspan="' + (monthly ? "8" : "7") + '">' +
              escHtml(tl("No recorded player match lines are available for this period.")) +
              "</td></tr>";
          }
          return rows.map(function (player) {
            var change = player.previousMonth && player.previousMonth.change;
            var changeText = !monthly ? ""
              : change == null ? tl("No comparable previous-month sample")
              : tl("{metric}: {previous} -> {current} ({change})", {
                metric: player.metric === "pointsPerGame"
                  ? tl("Score per recorded game") : tl("Goals + assists per game"),
                previous: Number(player.previousMonth.comparableValue).toFixed(1),
                current: Number(player[player.metric]).toFixed(1),
                change: (change > 0 ? "+" : "") + Number(change).toFixed(1)
              });
            var pointsPerGame = player.pointsPerGame != null
              ? player.pointsPerGame
              : player.pointsGames ? Number(player.points || 0) / player.pointsGames : null;
            return "<tr><td>" + escHtml(player.name || tl("Unknown player")) +
              '</td><td>' + escHtml(tl("{count} lines", { count: player.games || 0 })) +
              "</td><td>" + escHtml(analystMetric(pointsPerGame, player.pointsGames, "lines")) +
              "</td><td>" + escHtml(analystMetric(
                player.contributionsPerGame, player.contributionGames, "lines"
              )) +
              "</td><td>" + escHtml(analystMetric(player.savesPerGame, player.savesGames, "lines")) +
              "</td><td>" + escHtml(analystMetric(player.shotsPerGame, player.shotsGames, "lines")) +
              "</td><td>" + escHtml(analystMetric(
                player.shotConversion, player.conversionGames, "lines", "%"
              )) +
              (monthly ? "</td><td>" + escHtml(changeText) : "") + "</td></tr>";
          }).join("");
        }
        function analystPlayerTable(rows, monthly) {
          return '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr>' +
            "<th>" + escHtml(tl("Player")) + "</th><th>" + escHtml(tl("Recorded lines")) +
            "</th><th>" + escHtml(tl("Score per recorded game")) + "</th><th>" +
            escHtml(tl("Goals + assists per game")) + "</th><th>" +
            escHtml(tl("Saves per game")) + "</th><th>" +
            escHtml(tl("Shots per game")) + "</th><th>" + escHtml(tl("Shot conversion")) +
            (monthly ? "</th><th>" + escHtml(tl("Change vs previous month")) : "") +
            "</th></tr></thead><tbody>" + analystPlayerRows(rows, monthly) +
            "</tbody></table></div>";
        }
        function analystMetric(value, samples, unit, suffix) {
          return analystRate(value, suffix) + " (" + (Number(samples) || 0) + " " +
            tl(unit) + ")";
        }
        function analystPlayerChangeCell(change, metric) {
          if (!change) return escHtml(tl("Not comparable"));
          if (!change.change) return escHtml(tl("No change"));
          var status = change.change > 0 ? tl("Improved") : tl("Declined");
          var changeValue = (change.change > 0 ? "+" : "") +
            analystRate(change.change);
          var detail = metric === "goalContributions"
            ? tl("Previous: {previous} per game ({previousSamples} lines); current: {current} per game ({currentSamples} lines); change: {change} per game.", {
              previous: analystRate(change.previous),
              previousSamples: change.previousSamples,
              current: analystRate(change.current),
              currentSamples: change.currentSamples,
              change: changeValue
            })
            : tl("Previous: {previous}% ({previousGoals}/{previousShots} shots, {previousSamples} lines); current: {current}% ({currentGoals}/{currentShots} shots, {currentSamples} lines); change: {change} percentage points.", {
              previous: analystRate(change.previous),
              previousGoals: change.previousGoals,
              previousShots: change.previousShots,
              previousSamples: change.previousSamples,
              current: analystRate(change.current),
              currentGoals: change.currentGoals,
              currentShots: change.currentShots,
              currentSamples: change.currentSamples,
              change: changeValue
            });
          return "<strong>" + escHtml(status) + "</strong><br>" +
            escHtml(detail);
        }
        function analystSeriesHighlightsSection(report) {
          var highlights = report.seriesHighlights;
          if (!highlights) return "";
          function goalsText(entry) {
            if (entry.goalsFor == null || entry.goalsAgainst == null) return "";
            return " " + tl("Goals: {for}-{against} ({difference}).", {
              for: entry.goalsFor, against: entry.goalsAgainst,
              difference: (entry.goalDifference > 0 ? "+" : "") + entry.goalDifference
            });
          }
          var items = [];
          if (highlights.best) {
            items.push(tl("Best series: won {winsFor}-{winsAgainst} against {opponent} on {date} (margin +{margin}).", {
              winsFor: highlights.best.winsFor, winsAgainst: highlights.best.winsAgainst,
              opponent: highlights.best.opponentName, date: highlights.best.date,
              margin: highlights.best.margin
            }) + goalsText(highlights.best));
          } else {
            items.push(tl("No series were won this month."));
          }
          if (highlights.worst) {
            items.push(tl("Worst series: lost {winsFor}-{winsAgainst} against {opponent} on {date} (margin {margin}).", {
              winsFor: highlights.worst.winsFor, winsAgainst: highlights.worst.winsAgainst,
              opponent: highlights.worst.opponentName, date: highlights.worst.date,
              margin: highlights.worst.margin
            }) + goalsText(highlights.worst));
          } else {
            items.push(tl("No series were lost this month."));
          }
          return "<h4>" + escHtml(tl("Best and worst series")) + "</h4>" + (highlights.samples
            ? "<ul>" + items.map(function (item) { return "<li>" + escHtml(item) + "</li>"; }).join("") + "</ul>"
            : "<p>" + escHtml(tl("No decided series were recorded this month.")) + "</p>");
        }
        function analystBiggestMoverSection(report) {
          if (!("biggestMover" in report)) return "";
          var mover = report.biggestMover;
          var body;
          if (mover) {
            body = tl("{player}'s {metric} {direction} from {previous} to {current} per game ({change}, {percent}%), based on {previousSamples} lines last month and {currentSamples} lines this month.", {
              player: mover.name,
              metric: (mover.metric === "pointsPerGame"
                ? tl("Score per recorded game") : tl("Goals + assists per game")).toLowerCase(),
              direction: mover.change > 0 ? tl("rose") : tl("fell"),
              previous: Number(mover.previous).toFixed(1), current: Number(mover.current).toFixed(1),
              change: (mover.change > 0 ? "+" : "") + Number(mover.change).toFixed(1),
              percent: (mover.changePercent > 0 ? "+" : "") + Number(mover.changePercent).toFixed(0),
              previousSamples: mover.previousSamples, currentSamples: mover.currentSamples
            }) + " " + tl("Compared {count} players with at least {min} recorded lines in both months.", {
              count: mover.candidates, min: mover.minLines
            });
          } else {
            body = tl("No player has at least 2 recorded lines in both months with a comparable output rate.");
          }
          return "<h4>" + escHtml(tl("Biggest mover")) + "</h4><p>" + escHtml(body) + "</p>";
        }
        function analystPlayerChangesSection(report) {
          var changes = Array.isArray(report.playerChanges) ? report.playerChanges : [];
          var content;
          if (changes.length) {
            content = '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr>' +
              "<th>" + escHtml(tl("Player")) + "</th><th>" +
              escHtml(tl("Goal contributions per game")) + "</th><th>" +
              escHtml(tl("Shot conversion")) + "</th></tr></thead><tbody>" +
              changes.map(function (player) {
                return "<tr><td>" + escHtml(player.name || tl("Unknown player")) +
                  "</td><td>" + analystPlayerChangeCell(
                    player.goalContributions, "goalContributions"
                  ) + "</td><td>" + analystPlayerChangeCell(
                    player.shotConversion, "shotConversion"
                  ) + "</td></tr>";
              }).join("") + "</tbody></table></div>";
          } else {
            content = '<p>' + escHtml(report.playerComparisonCount
              ? tl("No comparable player rates improved or declined between these months.")
              : tl("No players have comparable recorded samples in both months.")) + "</p>";
          }
          return "<h4>" + escHtml(tl("Player improvements and declines")) +
            "</h4>" + content;
        }
        function analystContributionConcentrationSection(report) {
          var concentration = report.contributionConcentration || {};
          var leaders = Array.isArray(concentration.leaders) ? concentration.leaders : [];
          var content;
          if (concentration.available && leaders.length) {
            content = "<p>" + escHtml(tl(
              "{leaderCount} leading contributors accounted for {share}% of recorded goals + assists ({leading} of {total}), among {players} players and {lines} complete player lines.",
              {
                leaderCount: concentration.leaderCount,
                share: analystRate(concentration.leadingShare),
                leading: concentration.leadingContributions,
                total: concentration.totalContributions,
                players: concentration.playersWithData,
                lines: concentration.lineSamples
              }
            )) + "</p>" +
              '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr>' +
              "<th>" + escHtml(tl("Player")) + "</th><th>" +
              escHtml(tl("Goal contributions")) + "</th><th>" +
              escHtml(tl("Recorded lines")) + "</th><th>" +
              escHtml(tl("Share of recorded contributions")) +
              "</th></tr></thead><tbody>" + leaders.map(function (player) {
                return "<tr><td>" + escHtml(player.name || tl("Unknown player")) +
                  "</td><td>" + escHtml(player.contributions) + "</td><td>" +
                  escHtml(player.contributionGames) + "</td><td>" +
                  escHtml(analystRate(player.share, "%")) + "</td></tr>";
              }).join("") + "</tbody></table></div>";
          } else {
            content = '<p>' + escHtml(concentration.playersWithData
              ? tl("No goal contributions were recorded in {lines} complete player lines.", {
                lines: concentration.lineSamples
              })
              : tl("Contribution concentration is unavailable because no complete goal and assist lines were recorded.")) +
              "</p>";
          }
          return "<h4>" + escHtml(tl("Goal contribution concentration")) +
            "</h4>" + content;
        }
        if (analystMonthly) {
          var previousMonthStats = analystMonthly.previous || {};
          var areas = (analystMonthly.areasToWatch || []).map(function (area) {
            if (area === "below_half_series_wins") {
              return tl("Won fewer than half of the {count} recorded series.", {
                count: analystMonthly.seriesSamples
              });
            }
            if (area === "negative_goal_difference") {
              return tl("Conceded {count} more goals than scored across the recorded fixtures.", {
                count: analystMonthly.goalsAgainst - analystMonthly.goalsFor
              });
            }
            if (area === "declining_goal_output") {
              return tl("Goals scored per fixture fell from {previous} to {current}.", {
                previous: analystRate(previousMonthStats.goalsForPerFixture),
                current: analystRate(analystMonthly.goalsForPerFixture)
              });
            }
            if (area === "increasing_goals_conceded") {
              return tl("Goals conceded per fixture rose from {previous} to {current}.", {
                previous: analystRate(previousMonthStats.goalsAgainstPerFixture),
                current: analystRate(analystMonthly.goalsAgainstPerFixture)
              });
            }
            if (area === "declining_win_rate") {
              return tl("Win rate fell from {previous}% to {current}%.", {
                previous: analystRate(previousMonthStats.winRate),
                current: analystRate(analystMonthly.winRate)
              });
            }
            if (area === "insufficient_match_data") return tl("There is not enough recorded match data to identify reliable areas to watch.");
            return tl("No clear performance warning was found in this sample.");
          }).map(function (area) { return "<li>" + escHtml(area) + "</li>"; }).join("");
          var monthRows = [
            {
              label: "Win rate", current: analystMonthly.winRate,
              previous: previousMonthStats.winRate, suffix: "%",
              currentSamples: analystMonthly.seriesSamples,
              previousSamples: previousMonthStats.seriesSamples, unit: "series"
            },
            {
              label: "Goals scored per fixture", current: analystMonthly.goalsForPerFixture,
              previous: previousMonthStats.goalsForPerFixture,
              currentSamples: analystMonthly.goalSamples,
              previousSamples: previousMonthStats.goalSamples, unit: "fixtures"
            },
            {
              label: "Goals conceded per fixture", current: analystMonthly.goalsAgainstPerFixture,
              previous: previousMonthStats.goalsAgainstPerFixture,
              currentSamples: analystMonthly.goalSamples,
              previousSamples: previousMonthStats.goalSamples, unit: "fixtures"
            },
            {
              label: "Goal difference per fixture", current: analystMonthly.goalDifferencePerFixture,
              previous: previousMonthStats.goalDifferencePerFixture,
              currentSamples: analystMonthly.goalSamples,
              previousSamples: previousMonthStats.goalSamples, unit: "fixtures"
            }
          ].map(function (row) {
            return "<tr><td>" + escHtml(tl(row.label)) + "</td><td>" +
              escHtml(analystMetric(row.current, row.currentSamples, row.unit, row.suffix)) +
              "</td><td>" +
              escHtml(analystMetric(row.previous, row.previousSamples, row.unit, row.suffix)) +
              "</td></tr>";
          }).join("");
          return '<div class="srw-analyst-mail"><h3>' +
            escHtml(tl("{club} — {month}", {
              club: analystMonthly.clubName || tl("Your club"), month: analystMonthly.month
            })) + "</h3><p>" +
            escHtml(tl("{count} played fixtures recorded.", { count: analystMonthly.fixtures || 0 })) +
            "</p><p>" +
            escHtml(analystMonthly.form && analystMonthly.form.length
              ? tl("Form: {form}.", { form: analystMonthly.form.join("-") })
              : tl("No complete results are available for form.")) +
            "</p><p>" + escHtml(analystMonthly.seriesSamples
              ? tl("Series record: {wins} wins, {losses} losses ({count} recorded series).", {
                wins: analystMonthly.wins, losses: analystMonthly.losses,
                count: analystMonthly.seriesSamples
              })
              : tl("No complete series results were recorded.")) + "</p><p>" +
            escHtml(analystMonthly.goalSamples
              ? tl("Goals: {for} scored, {against} conceded ({count} recorded fixtures).", {
                for: analystMonthly.goalsFor, against: analystMonthly.goalsAgainst,
                count: analystMonthly.goalSamples
              })
              : tl("Goal totals are unavailable for this sample.")) +
            "</p><h4>" + escHtml(tl("Month-over-month comparison")) + " — " +
            escHtml(analystMonthly.comparisonMonth) + "</h4>" +
            '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr><th>' +
            escHtml(tl("Metric")) + "</th><th>" + escHtml(tl(analystMonthly.month)) +
            "</th><th>" + escHtml(tl(analystMonthly.comparisonMonth)) +
            "</th></tr></thead><tbody>" + monthRows + "</tbody></table></div>" +
            analystSeriesHighlightsSection(analystMonthly) +
            analystBiggestMoverSection(analystMonthly) +
            analystPlayerChangesSection(analystMonthly) +
            analystContributionConcentrationSection(analystMonthly) +
            "<h4>" + escHtml(tl("Standout players")) + "</h4>" +
            analystPlayerTable(players, true) +
            "<h4>" + escHtml(tl("Areas to watch")) + "</h4><ul>" + areas + "</ul></div>";
        }
        var opponentPeriod = analystOpponent.opponentRecentPeriod || {};
        var clubPeriod = analystOpponent.clubRecentPeriod || {};
        var keyFindingRows = (analystOpponent.keyFindings || [])
          .filter(function (finding) {
            return finding && finding.type !== "save_leader";
          }).map(function (finding) {
          var text;
          if (finding.type === "form_streak") {
            text = finding.result === "W"
              ? tl("Opponent has won {count} straight recorded series.", { count: finding.count })
              : tl("Opponent has lost {count} straight recorded series.", { count: finding.count });
          } else if (finding.type === "recent_record") {
            text = tl("Opponent won {wins} of {count} recent recorded series.", {
              wins: finding.wins, count: finding.samples
            });
          } else if (finding.type === "goal_difference") {
            text = finding.goalsFor > finding.goalsAgainst
              ? tl("Opponent outscored its rivals {for} to {against} across {count} recorded fixtures.", {
                for: finding.goalsFor, against: finding.goalsAgainst, count: finding.samples
              })
              : finding.goalsFor < finding.goalsAgainst
              ? tl("Opponent conceded more than it scored: {against} against {for} across {count} recorded fixtures.", {
                for: finding.goalsFor, against: finding.goalsAgainst, count: finding.samples
              })
              : tl("Opponent scored and conceded {goals} goals across {count} recorded fixtures.", {
                goals: finding.goalsFor, count: finding.samples
              });
          } else if (finding.type === "leading_player") {
            text = finding.metric === "pointsPerGame"
              ? tl("{name} leads the opponent's recorded Score, averaging {value} per game across {count} lines.", {
                name: finding.name, value: Number(finding.value).toFixed(1), count: finding.samples
              })
              : tl("{name} leads the opponent's recorded goal contributions, averaging {value} per game across {count} lines.", {
                name: finding.name, value: Number(finding.value).toFixed(1), count: finding.samples
              });
          } else if (finding.type === "head_to_head") {
            text = tl("Your club won {wins} and lost {losses} of {count} recent head-to-head series.", {
              wins: finding.wins, losses: finding.losses, count: finding.samples
            });
          } else {
            text = tl("There is not enough recorded data to identify reliable opponent findings.");
          }
          return "<li>" + escHtml(text) + "</li>";
        }).join("");
        if (!keyFindingRows) {
          keyFindingRows = "<li>" + escHtml(
            tl("No key findings were stored in this report.")
          ) + "</li>";
        }
        function analystOpponentExtras() {
          var out = "";
          var sp = analystOpponent.styleProfile;
          if (sp && sp.opponent) {
            var ids = [];
            var byId = { opp: {}, club: {} };
            (sp.opponent.styles || []).forEach(function (style) { byId.opp[style.id] = style; if (ids.indexOf(style.id) < 0) ids.push(style.id); });
            ((sp.club && sp.club.styles) || []).forEach(function (style) { byId.club[style.id] = style; if (ids.indexOf(style.id) < 0) ids.push(style.id); });
            function styleCell(style) {
              if (!style) return "—";
              var parts = [];
              if (style.main) parts.push(tl("{n} main", { n: style.main }));
              if (style.secondary) parts.push(tl("{n} extra", { n: style.secondary }));
              return parts.join(" · ") || "—";
            }
            out += "<h4>" + escHtml(tl("Style profile")) + "</h4>";
            if (sp.opponent.known && ids.length) {
              var shared = ids.filter(function (id) {
                return byId.opp[id] && byId.club[id] && byId.opp[id].main && byId.club[id].main;
              }).map(function (id) { return tl(byId.opp[id].name); });
              out += '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr><th>' +
                escHtml(tl("Playstyle")) + "</th><th>" + escHtml(analystOpponent.opponentName || tl("Opponent")) +
                "</th><th>" + escHtml(tl("Your club")) + "</th></tr></thead><tbody>" + ids.map(function (id) {
                  var name = (byId.opp[id] || byId.club[id]).name;
                  return "<tr><td>" + escHtml(tl(name)) + "</td><td>" + escHtml(styleCell(byId.opp[id])) +
                    "</td><td>" + escHtml(styleCell(byId.club[id])) + "</td></tr>";
                }).join("") + "</tbody></table></div><p>" + escHtml(tl("Style data is available for {known} of {total} opponent players.", {
                  known: sp.opponent.known, total: sp.opponent.players
                })) + (shared.length ? " " + escHtml(tl("Both squads have players built around: {styles}.", { styles: shared.join(", ") })) : "") + "</p>";
            } else {
              out += "<p>" + escHtml(tl("Playstyle data is unavailable for the opponent's players.")) + "</p>";
            }
          }
          var threats = analystOpponent.threats;
          if (threats) {
            out += "<h4>" + escHtml(tl("Top two threats")) + "</h4>";
            if (threats.players && threats.players.length) {
              out += "<ul>" + threats.players.map(function (threat) {
                var role = threat.role === "scorer" ? tl("Scorer")
                  : threat.role === "playmaker" ? tl("Playmaker")
                  : threat.role === "all_round" ? tl("All-round threat") : "";
                var head = threat.name + (threat.styleName ? " (" + tl(threat.styleName) + ")" : "") +
                  (role ? " — " + role : "");
                var detail = threats.metric === "pointsPerGame"
                  ? tl("Score {value} per game over {count} lines.", {
                    value: analystRate(threat.pointsPerGame), count: threat.samples
                  })
                  : tl("{value} goals + assists per game ({goals} goals, {assists} assists), {shots} shots per game, {conversion} shot conversion; {count} lines.", {
                    value: analystRate(threat.contributionsPerGame),
                    goals: analystRate(threat.goalsPerGame), assists: analystRate(threat.assistsPerGame),
                    shots: analystRate(threat.shotsPerGame),
                    conversion: analystRate(threat.shotConversion, "%"), count: threat.samples
                  });
                return "<li><strong>" + escHtml(head) + "</strong><br>" + escHtml(detail) + "</li>";
              }).join("") + "</ul>";
            } else {
              out += "<p>" + escHtml(tl("Not enough recorded player lines to name reliable threats (at least 2 lines per player).")) + "</p>";
            }
          }
          var defense = analystOpponent.defense;
          if (defense) {
            out += "<h4>" + escHtml(tl("Defensive weak point")) + "</h4>";
            var labels = { goals_against: "Goals conceded per fixture", svpga: "Saves per Goal Allowed (SVPGA)" };
            if (defense.indicators && defense.indicators.length) {
              out += '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr><th>' +
                escHtml(tl("Indicator")) + "</th><th>" + escHtml(analystOpponent.opponentName || tl("Opponent")) +
                "</th><th>" + escHtml(tl("League average")) + "</th><th>" + escHtml(tl("Gap vs league")) +
                "</th></tr></thead><tbody>" + defense.indicators.map(function (item) {
                  var weakest = item.key === defense.weakest;
                  return "<tr><td>" + escHtml(tl(labels[item.key] || item.key)) + (weakest
                    ? ' <strong>(' + escHtml(tl("Weakest")) + ")</strong>" : "") + "</td><td>" +
                    escHtml(Number(item.value).toFixed(2) + " (" + item.samples + " " + tl("fixtures") + ")") +
                    "</td><td>" + escHtml(Number(item.league).toFixed(2)) + "</td><td>" +
                    escHtml((item.gapPercent > 0 ? "+" : "") + Math.round(item.gapPercent) + "% " +
                      (item.gapPercent > 0 ? tl("worse") : tl("better or equal"))) + "</td></tr>";
                }).join("") + "</tbody></table></div>";
              var weakestItem = defense.indicators.filter(function (item) { return item.key === defense.weakest; })[0];
              out += "<p>" + escHtml(weakestItem
                ? tl("Weakest defensive indicator: {indicator}, {gap}% worse than the league average over {count} recorded fixtures.", {
                  indicator: tl(labels[weakestItem.key]).toLowerCase(), gap: Math.round(weakestItem.gapPercent), count: weakestItem.samples
                })
                : tl("No defensive indicator is clearly worse than the league average over at least {min} recorded fixtures.", { min: defense.minSamples })) +
                "</p><p>" + escHtml(tl("Saves per Goal Allowed is saves divided by goals conceded; lower means fewer shots stopped per goal. Saves are not adjusted for shots faced.")) + "</p>";
            } else {
              out += "<p>" + escHtml(tl("Not enough recorded data to judge the opponent's defence.")) + "</p>";
            }
          }
          return out;
        }
        function teamReviewRow(name, period) {
          return "<tr><td>" + escHtml(name) + "</td><td>" +
            escHtml(period.form && period.form.length ? period.form.join("-") : tl("Unavailable")) +
            "</td><td>" + escHtml(period.seriesSamples
              ? tl("{wins}-{losses} ({count} series)", {
                wins: period.wins, losses: period.losses, count: period.seriesSamples
              }) : tl("Unavailable")) + "</td><td>" +
            escHtml(analystMetric(period.goalsForPerFixture, period.goalSamples, "fixtures")) +
            "</td><td>" +
            escHtml(analystMetric(period.goalsAgainstPerFixture, period.goalSamples, "fixtures")) +
            "</td></tr>";
        }
        return '<div class="srw-analyst-mail"><h3>' +
          escHtml(tl("Upcoming match: {date}", {
            date: analystOpponent.fixtureDate ? fmtDateShort(analystOpponent.fixtureDate) : tl("Date unavailable")
          })) + "</h3><p>" +
          escHtml(tl("Opponent: {club}", { club: analystOpponent.opponentName || tl("Unknown club") })) +
          "</p><p>" +
          escHtml(analystOpponent.priorFixtures
            ? tl("Recent record: {wins} wins, {losses} losses from {count} recorded fixtures.", {
              wins: analystOpponent.wins, losses: analystOpponent.losses,
              count: analystOpponent.priorFixtures
            })
            : tl("No prior played fixtures are available for this opponent.")) +
          "</p><p>" +
          escHtml(analystOpponent.form && analystOpponent.form.length
            ? tl("Recent form: {form}.", { form: analystOpponent.form.join("-") })
            : tl("No complete recent results are available for form.")) +
          "</p><p>" +
          escHtml(analystOpponent.headToHeadSamples
            ? tl("Head-to-head: your club won {wins} of {count} completed series and lost {losses}.", {
              wins: analystOpponent.headToHeadWins,
              losses: analystOpponent.headToHeadLosses,
              count: analystOpponent.headToHeadSamples
            })
            : tl("No completed head-to-head series are available.")) +
          "</p><p>" +
          escHtml(analystOpponent.goalSamples
            ? tl("Recent goals: {for} scored, {against} conceded ({count} recorded fixtures).", {
              for: analystOpponent.goalsFor, against: analystOpponent.goalsAgainst,
              count: analystOpponent.goalSamples
            })
            : tl("Recent goal data is unavailable.")) +
          "</p><h4>" + escHtml(tl("Recent team comparison")) + "</h4>" +
          '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr><th>' +
          escHtml(tl("Club")) + "</th><th>" + escHtml(tl("Recent form")) + "</th><th>" +
          escHtml(tl("Series record")) + "</th><th>" + escHtml(tl("Goals scored per fixture")) +
          "</th><th>" + escHtml(tl("Goals conceded per fixture")) + "</th></tr></thead><tbody>" +
          teamReviewRow(analystOpponent.opponentName || tl("Opponent"), opponentPeriod) +
          teamReviewRow(tl("Your club"), clubPeriod) +
          "</tbody></table></div><h4>" + escHtml(tl("Recent standout players")) + "</h4>" +
          analystPlayerTable(players, false) + analystOpponentExtras() +
          "<h4>" + escHtml(tl("Key findings")) + "</h4><ul>" +
          keyFindingRows + "</ul></div>";
      }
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
    { key: "contracts", label: "Staff Contracts" },
    { key: "media-trainer", label: "Media Trainer" },
    { key: "playstyle-coach", label: "Playstyle Coach" },
    { key: "youth-development-coach", label: "Youth Development Coach" },
    { key: "scout", label: "Scout" },
    { key: "loan-manager", label: "Loan Manager" },
    { key: "financial-director", label: "Financial Director" },
    { key: "data-analyst", label: "Data Analyst" }
  ];
  function isStaffReport(message) {
    var data = message && message.data;
    return !!data && (
      data.staffReworkContract != null ||
      data.staffReworkPlaystyleReport != null ||
      data.staffReworkMediaReport != null ||
      data.staffReworkMediaRecommendationReport != null ||
      data.rlcYouthReport != null ||
      data.rlcYouthDevelopmentReport != null ||
      data.rlcYouthLoanId != null ||
      data.rlcStaffLoanId != null ||
      data.rlcFinancialDirectorReport != null ||
      data.rlcDataAnalystMonthlyReport != null ||
      data.rlcDataAnalystOpponentReport != null
    );
  }

  function staffReportCategory(message) {
    var data = message && message.data;
    if (!data) return null;
    if (data.staffReworkContract != null) return "contracts";
    if (data.staffReworkMediaReport != null ||
        data.staffReworkMediaRecommendationReport != null) return "media-trainer";
    if (data.staffReworkPlaystyleReport != null) return "playstyle-coach";
    if (data.rlcYouthDevelopmentReport != null) return "youth-development-coach";
    if (data.rlcYouthReport != null) return "scout";
    if (data.rlcFinancialDirectorReport != null) return "financial-director";
    if (data.rlcDataAnalystMonthlyReport != null ||
        data.rlcDataAnalystOpponentReport != null) return "data-analyst";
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

  // Display labels for market candidate attributes and specialisms.
  var SPECIALISM_LABELS = {
    // Scout regions are shown in all caps.
    eu: "EU", na: "NA", sam: "SAM", oce: "OCE", mena: "MENA", apac: "APAC", ssa: "SSA",
    // Playstyle styles are shown in title case.
    bruiser: "Bruiser", relentless: "Relentless", tiki_taka: "Tiki Taka",
    anticipate: "Anticipate", technical: "Technical", trickster: "Trickster"
  };

  var LABEL_STOPWORDS = { for: true, of: true, and: true, the: true, in: true, on: true, at: true, to: true };

  function titleCaseWords(key) {
    // "eye_for_talent" -> "Eye for Talent", "tiki_taka" -> "Tiki Taka",
    // "efficiency" -> "Efficiency". Small words stay lowercase unless first.
    return String(key == null ? "" : key).split("_").map(function (word, index) {
      if (!word) return word;
      if (index > 0 && LABEL_STOPWORDS[word.toLowerCase()]) return word.toLowerCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(" ");
  }

  function attributeLabel(key) {
    return titleCaseWords(key);
  }

  function specialismLabel(key) {
    if (!key) return "";
    if (SPECIALISM_LABELS[key]) return SPECIALISM_LABELS[key];
    return titleCaseWords(key);
  }

  // What each role's effect attribute actually scales, named in the
  // supplementary note so players see the exact mechanic affected.
  var EFFECT_MECHANIC_LABELS = {
    scout: "scouting job speed",
    mental_coach: "morale and form protection",
    media_trainer: "sponsorship income and follower growth",
    assistant_coach: "training gains",
    physio: "absence shortening",
    financial_director: "wage demand discounts",
    playstyle_coach: "development roll chances",
    loan_manager: "loan development chances",
    engineer: "facility, Academy and business discounts",
    youth_coach: "Academy weekly growth chance"
  };

  // Exact values behind the specialism notes. Scout regions add points from
  // Standard to Promising by tier; the Playstyle Coach adds points to its
  // development roll chances when the chosen focus matches its style.
  var SCOUT_SPECIALISM_POINTS = { bad: 0.03, mid: 0.04, best: 0.05 };
  var PLAYSTYLE_SPECIALISM_WIN_BONUS = 0.04;
  var PLAYSTYLE_SPECIALISM_LOSS_BONUS = 0.02;
  var TIER_ROMAN = { bad: "I", mid: "II", best: "III" };

  // Each tier's role attributes anchor at the bottom of its band (Tier I 3,
  // Tier II 9, Tier III 15): a fresh hire sits exactly at the tier's listed
  // effect values, and every point above the anchor adds +3% quality.
  var EFFECT_ANCHORS = { bad: 3, mid: 9, best: 15 };
  function attributeAnchorOf(tierDef) {
    return (tierDef && EFFECT_ANCHORS[tierDef.key]) || 10;
  }

  // Supplementary effect-preview note: how the selected candidate's effect
  // attribute scales this role's effect values (mirrors scaleTierEffects,
  // including the per-role caps on the scaled value).
  var EFFECT_VALUE_CAPS = {
    engineer: { field: "discount", cap: 0.45 },
    financial_director: { field: "negotiationDiscount", cap: 0.20 },
    playstyle_coach: { field: "winChance", cap: 1 }
  };

  // Scout job speed is floored at 1.0x by the engine, so the note reports the
  // speed change that actually happens once the floor is applied.
  function multiplierOf(value, tierDef) {
    return 1 + (Number(value) - attributeAnchorOf(tierDef)) * 0.03;
  }

  function scoutSpeedNote(role, attributes, tierDef) {
    if (!role || role.key !== "scout" || !attributes) return "";
    var value = Number(attributes.efficiency);
    if (!Number.isFinite(value)) return "";
    var base = Number(tierDef && tierDef.speed);
    if (!Number.isFinite(base) || base <= 0) {
      // No tier speed in the model: fall back to the raw attribute effect so
      // the note never disappears.
      var rawPct = Math.round(Math.abs(multiplierOf(value, tierDef) - 1) * 1000) / 10;
      if (!(rawPct > 0)) return "";
      return '<span class="srw-effect-attr-line">' + escHtml(
        multiplierOf(value, tierDef) > 1
          ? tl("Efficiency: {value} — scouting job speed +{pct} above the tier base", { value: value, pct: rawPct + "%" })
          : tl("Efficiency: {value} — scouting job speed {pct} below the tier base", { value: value, pct: rawPct + "%" })
      ) + "</span>";
    }
    var floored = Math.max(1, base * multiplierOf(value, tierDef));
    if (Math.abs(floored - base) < 0.005) {
      return '<span class="srw-effect-attr-line">' + escHtml(
        tl("Efficiency: {value} — no change to this tier's scouting job speed (at the tier base)", { value: value })
      ) + "</span>";
    }
    var pct = Math.round((floored / base - 1) * 1000) / 10;
    return '<span class="srw-effect-attr-line">' + escHtml(
      pct > 0
        ? tl("Efficiency: {value} — scouting job speed +{pct} ({speed}x for this tier)", {
          value: value, pct: pct + "%", speed: Math.round(floored * 100) / 100
        })
        : tl("Efficiency: {value} — scouting job speed {pct} below the tier base ({speed}x for this tier)", {
          value: value, pct: Math.abs(pct) + "%", speed: Math.round(floored * 100) / 100
        })
    ) + "</span>";
  }

  function attributeEffectNote(role, attributes, model, tierDef) {
    if (!model || model.attributeEffectsEnabled === false) return "";
    var attrKey = role && role.effectAttribute;
    if (!attrKey || !attributes) return "";
    var value = Number(attributes[attrKey]);
    if (!Number.isFinite(value)) return "";
    var multiplier = 1 + (value - attributeAnchorOf(tierDef)) * 0.03;
    if (multiplier === 1) return "";
    // The scout note is rendered by scoutSpeedNote so it can report the real
    // post-floor speed instead of a misleading raw percentage.
    if (role && role.key === "scout") return "";
    var pct = Math.round(Math.abs(multiplier - 1) * 1000) / 10;
    var capInfo = role && EFFECT_VALUE_CAPS[role.key];
    if (capInfo && tierDef) {
      var base = Number(tierDef[capInfo.field]);
      if (Number.isFinite(base) && base > 0) {
        var scaled = Math.min(base * multiplier, capInfo.cap);
        pct = Math.round(Math.abs(scaled - base) / base * 1000) / 10;
      }
    }
    if (!(pct > 0)) return "";
    var mechanic = EFFECT_MECHANIC_LABELS[role && role.key] || "effect values";
    return multiplier > 1
      ? tl("{attribute}: {value} — {mechanic} +{pct} above the tier base", { attribute: attributeLabel(attrKey), value: value, mechanic: mechanic, pct: pct + "%" })
      : tl("{attribute}: {value} — {mechanic} {pct} below the tier base", { attribute: attributeLabel(attrKey), value: value, mechanic: mechanic, pct: pct + "%" });
  }

  // Extra per-attribute descriptions beyond the role's effect attribute.
  // Scouts carry Eye for Talent, which shifts Youth Academy prospect quality
  // odds (0.5 points per attribute point away from the tier's anchor; above
  // the anchor moves odds from Standard mostly to Promising and partly to
  // Prodigy, below it the reverse). Mirrors scoutProspectQualityOdds in the
  // Youth Academy.
  function attributeExtraNoteHtml(role, attributes, model, tierDef) {
    if (!model || model.attributeEffectsEnabled === false) return "";
    if (!role || !attributes) return "";
    var html = "";
    if (role.key === "scout") {
      html += scoutSpeedNote(role, attributes, tierDef);
      var value = Number(attributes.eye_for_talent);
      if (Number.isFinite(value)) {
        var shift = (value - attributeAnchorOf(tierDef)) * 0.5;
        if (shift) {
          var pts = Math.round(Math.abs(shift) * 10) / 10;
          html += '<span class="srw-effect-attr-line">' + escHtml(
            shift > 0
              ? tl("Eye for Talent: {value} — Academy prospect quality odds shift {pts} points toward Promising and Prodigy (mostly Promising)", { value: value, pts: pts })
              : tl("Eye for Talent: {value} — Academy prospect quality odds shift {pts} points toward Standard", { value: value, pts: pts })
          ) + "</span>";
        }
      }
    }
    return html;
  }

  // What a Scout's regional specialism does, with the exact values.
  function scoutSpecialismNoteHtml(specialism, tierKey, regionName) {
    if (!specialism || !SCOUT_SPECIALISM_POINTS[tierKey]) return "";
    var points = Math.round(SCOUT_SPECIALISM_POINTS[tierKey] * 100);
    return '<span class="srw-effect-attr-line">' + escHtml(
      tl("Specialty {region}: Academy searches in {region} move {points} points from Standard to Promising (Tier {tier})", {
        region: regionName || specialismLabel(specialism), points: points, tier: TIER_ROMAN[tierKey] || ""
      })
    ) + "</span>";
  }

  // What a Playstyle Coach's style specialism does, with the exact values.
  function playstyleSpecialismNoteHtml(specialism, tierDef) {
    if (!specialism || !tierDef) return "";
    var win = Number(tierDef.winChance);
    var loss = Number(tierDef.lossChance);
    if (!Number.isFinite(win) || !Number.isFinite(loss)) return "";
    var winPct = Math.round(win * 1000) / 10;
    var lossPct = Math.round(loss * 1000) / 10;
    var winBoosted = Math.round(Math.min(0.50, win + PLAYSTYLE_SPECIALISM_WIN_BONUS) * 1000) / 10;
    var lossBoosted = Math.round(Math.min(0.50, loss + PLAYSTYLE_SPECIALISM_LOSS_BONUS) * 1000) / 10;
    return '<span class="srw-effect-attr-line">' + escHtml(
      tl("Specialty {style}: when your focus is {style}, the development roll chance rises from {win}% to {winBoosted}% after a win and from {loss}% to {lossBoosted}% after a loss (capped at 50%)", {
        style: specialismLabel(specialism), win: winPct, loss: lossPct,
        winBoosted: winBoosted, lossBoosted: lossBoosted
      })
    ) + "</span>";
  }

  // Full note HTML for one role: the effect-attribute note plus any extra
  // per-attribute description lines, each on its own line.
  function effectNoteHtml(role, attributes, model, tierDef, specialism, focus) {
    return escHtml(attributeEffectNote(role, attributes, model, tierDef)) +
      attributeExtraNoteHtml(role, attributes, model, tierDef) +
      specialismNoteHtml(role, specialism, tierDef, focus);
  }

  function specialismNoteHtml(role, specialism, tierDef, focus) {
    if (!role || !specialism) return "";
    if (role.key === "scout") {
      return scoutSpecialismNoteHtml(specialism, tierKeyOfTier(tierDef), scoutRegionName(specialism));
    }
    if (role.key === "playstyle_coach") {
      return playstyleSpecialismNoteHtml(specialism, tierDef, focus);
    }
    return "";
  }

  function tierKeyOfTier(tierDef) {
    return tierDef && tierDef.key ? tierDef.key : "";
  }

  // Academy region ids are shown in caps, matching the market labels.
  function scoutRegionName(regionId) {
    return regionId ? specialismLabel(regionId) : "";
  }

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

  function nextUnlockedTier(role, member) {
    var currentRank = TIER_RANK[tierKey(member)];
    return role.tiers.find(function (tier) {
      return TIER_RANK[tier.key] > currentRank && tier.unlocked !== false;
    }) || null;
  }

  // Hired members of a role that could be upgraded right now: the next tier is
  // unlocked by the HQ. Upgrades are training and never change the wage, so
  // the wage budget room does not gate them.
  function roleUpgradesAvailable(role, model) {
    return (role.hired || []).filter(function (member) {
      return !!nextUnlockedTier(role, member);
    }).length;
  }

  function groupSummaryHtml(groupRoles, model) {
    var wages = 0;
    var upgrades = 0;
    var chips = groupRoles.map(function (role) {
      var hired = Array.isArray(role.hired) ? role.hired : [];
      hired.forEach(function (member) { wages += Number(member.wage) || 0; });
      upgrades += roleUpgradesAvailable(role, model);
      var fill = hired.length >= role.max ? "full" : hired.length ? "partial" : "empty";
      return '<span class="srw-role-chip srw-role-chip-' + fill + '">' +
        escHtml(tl("{n}/{max} {role}", { n: hired.length, max: role.max, role: tl(role.name) })) + "</span>";
    }).join("");
    var badge = upgrades
      ? '<span class="srw-upgrade-badge">' + escHtml(upgrades === 1
        ? tl("{n} upgrade available", { n: upgrades })
        : tl("{n} upgrades available", { n: upgrades })) + "</span>"
      : "";
    return '<div class="srw-group-summary"><div class="srw-role-chips">' + chips + "</div>" +
      '<div class="srw-group-meta"><span>' + escHtml(tl("Weekly wages: {money}", { money: money(wages) })) +
      "</span>" + badge + "</div></div>";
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

  function contractSeasonsOptionsHtml(defaultSeasons, prefix) {
    var chosen = defaultSeasons || 2;
    var options = [];
    for (var s = 1; s <= 5; s++) {
      var label = s === 1
        ? (prefix ? tl("+1 season") : tl("1 season"))
        : (prefix ? tl("+{n} seasons", { n: s }) : tl("{n} seasons", { n: s }));
      options.push('<option value="' + s + '"' + (s === chosen ? " selected" : "") + ">" +
        escHtml(label) + "</option>");
    }
    return options.join("");
  }

  function formatContractRemaining(days) {
    if (days == null || !Number.isFinite(Number(days))) return "";
    days = Math.round(Number(days));
    if (days <= 0) return tl("Expires today");
    if (days < 14) return days === 1 ? tl("1 day left") : tl("{n} days left", { n: days });
    if (days < 60) {
      var weeks = Math.ceil(days / 7);
      return weeks === 1 ? tl("1 week left") : tl("{n} weeks left", { n: weeks });
    }
    if (days < 365) {
      var months = Math.round(days / 30);
      return months <= 1 ? tl("1 month left") : tl("{n} months left", { n: months });
    }
    var years = Math.floor(days / 365);
    var remMonths = Math.round((days % 365) / 30);
    if (remMonths >= 12) {
      years += 1;
      remMonths = 0;
    }
    if (remMonths > 0) return tl("{y}y {m}m left", { y: years, m: remMonths });
    return years === 1 ? tl("1 year left") : tl("{n} years left", { n: years });
  }

  function contractStatusClass(days) {
    if (days == null || !Number.isFinite(Number(days))) return "srw-contract-ok";
    if (days <= 7) return "srw-contract-critical";
    if (days <= 56) return "srw-contract-soon";
    if (days <= 335) return "srw-contract-renewal";
    return "srw-contract-ok";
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
      // Upgrades are training: the member keeps their wage and contract, so
      // the wage budget room never gates the Upgrade button. A flat training
      // cost from the club budget does.
      var upgradeTierSelected = !!selectedTierDef && selectedRank > currentRank;
      var upgradeCost = upgradeTierSelected
        ? Number((model.upgradeCosts || {})[selectedTier]) || 0 : 0;
      var upgradeBudget = model && model.budget != null ? Number(model.budget) : Infinity;
      var upgradeAffordable = !upgradeCost || !Number.isFinite(upgradeBudget) || upgradeBudget >= upgradeCost;
      var upgradeEnabled = canUpgrade && upgradeTierSelected && upgradeAffordable;
      var upgradeTitle = memberMax ? tl("Tier III already reached")
        : !canUpgrade && nextTier
          ? tl("Requires {facility} (HQ Tier {tier})", {
            facility: tl(nextTier.requiredFacilityName),
            tier: nextTier.requiredFacilityTier
          })
          : !upgradeTierSelected
            ? tl("Choose a higher tier to upgrade.")
            : !upgradeAffordable
              ? tl("Not enough club budget for the {money} training cost.", { money: money(upgradeCost) })
              : upgradeCost > 0
                ? tl("Training cost: {money}", { money: money(upgradeCost) })
                : "";
      var daysRemaining = member.daysRemaining;
      var remainingText = formatContractRemaining(daysRemaining);
      var contractText = member.contractEnd
        ? tl("Contract ends {date}", { date: member.contractEnd }) +
          (remainingText ? " (" + remainingText + ")" : "")
        : "";
      var contractClass = contractStatusClass(daysRemaining);
      var severance = Number(member.severance) || 0;
      var budgetAvailable = model && model.budget != null ? Number(model.budget) : Infinity;
      var canAffordFire = severance <= 0 || !Number.isFinite(budgetAvailable) || budgetAvailable >= severance;
      var fireTitle = !canAffordFire
        ? tl("Not enough club budget for {money} severance.", { money: money(severance) })
        : severance > 0
          ? tl("Severance payout: {money}", { money: money(severance) })
          : "";
      var memberAttrKeys = member.attributes && typeof member.attributes === "object"
        ? Object.keys(member.attributes) : [];
      var memberAttributesText = memberAttrKeys.map(function (key) {
        return attributeLabel(key) + ": " + member.attributes[key];
      }).join(", ");
      var memberTierDef = (role.tiers || []).find(function (tier) {
        return tier.key === member.tier;
      }) || null;
      var memberNoteHtml = effectNoteHtml(role, member.attributes, model, memberTierDef,
        member.specialism, model && model.playstyleFocus);
      // Staff XP: a progress bar toward the next training point, plus
      // a Train +1 control when a point is ready to spend.
      var xpHtml = "";
      var trainHtml = "";
      if (!member.xpExempt) {
        var xpBarSize = Number(member.xpBar) || 100;
        var xpValue = Math.max(0, Math.min(Number(member.xp) || 0, xpBarSize));
        var xpPointsCount = xpValue >= xpBarSize ? 1 : 0;
        var xpPercent = Math.round((xpValue / xpBarSize) * 100);
        var xpText = member.xpMaxed
          ? tl("Development maxed for {tier} - upgrade to keep developing.", { tier: tl(member.tierLabel) })
          : tl("Experience {xp}/{bar}", { xp: xpValue, bar: xpBarSize });
        xpHtml = '<span class="srw-member-effect srw-xp-line">' +
          '<span class="srw-xp-bar"><span class="srw-xp-fill" style="width:' + xpPercent + '%"></span></span>' +
          '<span>' + escHtml(xpText) +
          (xpPointsCount >= 1 ? " " + escHtml(tl("training point ready")) : "") +
          "</span></span>";
        if (member.trainable) {
          var trainableAttrs = Object.keys(member.attributes || {}).filter(function (key) {
            return (Number(member.attributes[key]) || 0) < (Number(member.xpCap) || 20);
          });
          if (trainableAttrs.length > 1) {
            trainHtml = '<select class="srw-train-select" data-srw-train-attribute="' + escHtml(member.id) + '">' +
              trainableAttrs.map(function (key) {
                return '<option value="' + escHtml(key) + '">' +
                  escHtml(attributeLabel(key) + ": " + member.attributes[key]) + "</option>";
              }).join("") + "</select>";
          }
          trainHtml += '<button class="btn sm srw-train" data-srw-train="' + escHtml(member.id) + '"' +
            ' title="' + escHtml(tl("Spend the training point to raise one attribute by +1.")) + '">' +
            escHtml(tl("Train +1")) + "</button>";
        }
      }
      var renewalHtml = "";
      if (member.renewalOpen) {
        var currentMemberWage = Number(member.wage) || 0;
        var askingWage = member.renewalAskingWage != null ? Number(member.renewalAskingWage) : currentMemberWage;
        var renewIncrease = Math.max(0, askingWage - currentMemberWage);
        var renewAffordable = canAffordWeeklyWage(model, renewIncrease);
        var renewPrompt = askingWage !== currentMemberWage
          ? tl("Renewal asking wage: {asking}/week (currently {old}/week)", {
            asking: money(askingWage),
            old: money(currentMemberWage)
          })
          : tl("Renewal wage: {asking}/week", { asking: money(askingWage) });
        renewalHtml = '<div class="srw-renew-row" data-srw-renew-box="' + escHtml(member.id) + '">' +
          '<span class="srw-renew-wage">' + escHtml(renewPrompt) + "</span>" +
          '<select class="srw-renew-select" data-srw-renew-seasons="' + escHtml(member.id) + '">' +
          contractSeasonsOptionsHtml(2, true) + "</select>" +
          '<button type="button" class="btn sm srw-renew" data-srw-renew="' + escHtml(member.id) + '"' +
          (!renewAffordable ? ' disabled title="' + escHtml(weeklyWageWarning(model, renewIncrease)) + '"' : "") +
          ">" + escHtml(tl("Renew")) + "</button></div>";
      }
      return '<div class="srw-member">' +
        '<div class="srw-member-main">' +
        '<div class="srw-member-title"><b>' + escHtml(member.name) + "</b>" + tierBadge(member) + "</div>" +
        '<span class="srw-member-wage">' +
        escHtml(tl("{money} per week", { money: money(member.wage) })) + "</span>" +
        (member.specialism ? '<span class="srw-member-effect">' +
          escHtml(tl("Specialty: {specialism}", { specialism: specialismLabel(member.specialism) })) + "</span>" : "") +
        (memberAttributesText ? '<span class="srw-member-effect">' +
          escHtml(tl("Attributes: {attrs}", { attrs: memberAttributesText })) + "</span>" : "") +
        (memberNoteHtml ? '<span class="srw-member-effect">' +
          memberNoteHtml + "</span>" : "") +
        xpHtml +
        (contractText ? '<span class="srw-contract-line ' + contractClass + '">' +
          escHtml(contractText) + "</span>" : "") +
        (severance > 0 ? '<span class="srw-member-effect">' +
          escHtml(tl("Severance if fired: {money}", { money: money(severance) })) + "</span>" : "") +
        (currentEffect ? '<span class="srw-member-effect">' +
          escHtml(tl("Current effect: {effect}", { effect: currentEffect })) + "</span>" : "") +
        (member.grandfathered ? '<span class="srw-member-effect">' +
          escHtml(tl("Existing staff retained; {facility} (HQ Tier {tier}) is required for new hires and upgrades.", {
            facility: tl(member.requiredFacilityName),
            tier: member.requiredFacilityTier
          })) + "</span>" : "") +
        renewalHtml +
        "</div>" +
        '<div class="srw-member-actions">' +
        trainHtml +
        '<button class="btn sm srw-upgrade" data-srw-upgrade="' + escHtml(member.id) +
        '" data-srw-role="' + escHtml(role.key) + '"' +
        ' data-srw-can-upgrade="' + (canUpgrade ? "true" : "false") +
        '" data-srw-current-wage="' + escHtml(Number(member.wage) || 0) +
        '" data-srw-current-tier="' + escHtml(tierKey(member)) + '"' +
        ' data-srw-upgrade-tier="' + escHtml(selectedTier) + '"' +
        (!upgradeEnabled ? " disabled" : "") +
        (upgradeTitle ? ' title="' + escHtml(upgradeTitle) + '"' : "") +
        ">" + escHtml(canUpgrade && selectedTierDef && selectedRank > currentRank
          ? (upgradeCost > 0
            ? tl("Upgrade to {tier} ({money})", {
              tier: tl(selectedTierDef.label),
              money: money(upgradeCost)
            })
            : tl("Upgrade to {tier}", { tier: tl(selectedTierDef.label) }))
          : tl("Upgrade")) + "</button>" +
        '<button class="btn sm srw-fire" data-srw-fire="' + escHtml(member.id) + '"' +
        (!canAffordFire ? " disabled" : "") +
        (fireTitle ? ' title="' + escHtml(fireTitle) + '"' : "") + ">" +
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
      // Mark the focus options that match a hired coach's style specialty.
      var coachSpecialisms = hired.map(function (member) {
        return member.specialism;
      }).filter(Boolean);
      var focusOptions = (model.playstyleOptions || []).map(function (style) {
        var specialtyTag = coachSpecialisms.indexOf(style.id) >= 0 ? " (Specialty)" : "";
        return '<option value="' + escHtml(style.id) + '"' +
          (style.id === model.playstyleFocus ? " selected" : "") + ">" +
          escHtml(tl(style.name) + specialtyTag) + "</option>";
      }).join("");
      focusControl = '<div class="srw-controls srw-controls-compact srw-playstyle-focus">' +
        '<label class="srw-field"><span>' + escHtml(tl("Coach focus")) + "</span>" +
        '<select data-srw-playstyle-focus>' + focusOptions + "</select></label></div>";
    }
    var field;
    if (full) {
      var allMax = hired.every(function (member) { return member.tier === "best"; });
      var anyUpgrade = hired.some(function (member) { return canUpgradeRole(role, member); });
      // Visible upgrade pricing: a legend under the tier selector listing the
      // flat training cost of every paid tier, straight from the report model.
      var upgradeCostHint = "";
      var upgradeCosts = (model && model.upgradeCosts) || {};
      var costParts = role.tiers.filter(function (tier) {
        return Number(upgradeCosts[tier.key]) > 0;
      }).map(function (tier) {
        return money(upgradeCosts[tier.key]) + " (" + tl(tier.label) + ")";
      });
      if (costParts.length) {
        upgradeCostHint = '<div class="srw-upgrade-costs">' +
          escHtml(tl("Upgrading costs {costs} from the club budget; wage and contract stay the same.", {
            costs: costParts.join(" / ")
          })) + "</div>";
      }
      field = '<div class="srw-limit"><b>' +
        escHtml(tl("Role capacity reached ({n}/{max}).", { n: hired.length, max: role.max })) +
        "</b><span>" + escHtml(allMax
          ? tl("Fire a {role} to free a slot.", { role: tl(role.name) })
          : anyUpgrade
            ? tl("Fire a {role} to free a slot, or pick a higher tier and press Upgrade.", { role: tl(role.name) })
            : tl("Fire a {role} to free a slot.", { role: tl(role.name) })) +
        "</span></div>" +
        (allMax || !anyUpgrade ? "" : '<div class="srw-controls">' +
          '<label class="srw-field"><span>' + escHtml(tl("Upgrade tier")) + "</span>" +
          '<select data-srw-tier="' + escHtml(role.key) + '">' + options + "</select></label>" +
          '<label class="srw-field"><span>' + escHtml(tl("Contract length")) + "</span>" +
          '<select data-srw-contract-seasons="' + escHtml(role.key) + '">' +
          contractSeasonsOptionsHtml(2, false) + "</select></label></div>" +
          upgradeCostHint +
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
      // Phase B: persistent staff market candidates for this role. When the
      // market lists candidates for this role, the candidate dropdown is the
      // single hiring control and the tier dropdown is hidden; the tier
      // dropdown only remains as a fallback when no candidates are listed.
      var candidates = Array.isArray(role.candidates) ? role.candidates : [];
      var firstCandidate = candidates.length ? candidates[0] : null;
      var candidateField = "";
      var tierField = "";
      var effectiveTierDef;
      var effectiveWage;
      if (firstCandidate) {
        var candidateOptions = candidates.map(function (candidate) {
          var attrText = Object.keys(candidate.attributes || {}).map(function (key) {
            return attributeLabel(key) + ": " + candidate.attributes[key];
          }).join(", ");
          var terms = Number(candidate.fee) === 0
            ? tl("{wage} weekly", { wage: money(candidate.wage) })
            : tl("{fee} signing fee / {wage} weekly", { fee: money(candidate.fee), wage: money(candidate.wage) });
          var label = candidate.name + " - " + tl(candidate.tierLabel) +
            (attrText ? " - " + attrText : "") +
            (candidate.specialism ? " - " + tl("Specialty: {specialism}", { specialism: specialismLabel(candidate.specialism) }) : "") +
            " - " + terms +
            (candidate.listedOn ? " - " + tl("listed {date}", { date: candidate.listedOn }) : "");
          return '<option value="' + escHtml(candidate.id) + '" data-tier="' + escHtml(candidate.tier) +
            '" data-name="' + escHtml(candidate.name) + '" data-wage="' + escHtml(candidate.wage) + '">' +
            escHtml(label) + "</option>";
        }).join("");
        candidateField = '<label class="srw-field"><span>' + escHtml(tl("Candidate")) + "</span>" +
          '<select data-srw-candidate="' + escHtml(role.key) + '">' + candidateOptions + "</select></label>";
        effectiveTierDef = role.tiers.find(function (tier) { return tier.key === firstCandidate.tier; }) || null;
        effectiveWage = Number(firstCandidate.wage) || 0;
      } else {
        tierField = '<label class="srw-field"><span>' + escHtml(tl("Tier")) + "</span>" +
          '<select data-srw-tier="' + escHtml(role.key) + '">' + options + "</select></label>";
        effectiveTierDef = selectedTierDef;
        effectiveWage = selectedTierDef ? Number(selectedTierDef.wage) || 0 : 0;
      }
      var effectiveTierRank = effectiveTierDef ? TIER_RANK[effectiveTierDef.key] : -1;
      var higherTierSelected = currentTierRank < 0 || effectiveTierRank > currentTierRank;
      var wageAffordable = !!effectiveTierDef && canAffordWeeklyWage(model, effectiveWage - currentWage);
      var hireEnabled = higherTierSelected && wageAffordable;
      if (higherTierSelected && !wageAffordable) {
        wageWarningText = weeklyWageWarning(model, effectiveWage - currentWage);
      }
      var initialEffectText = effectiveTierDef ? tl(effectiveTierDef.desc) : effectText;
      var hireButtonLabel = firstCandidate
        ? (role.max === 1 && hired.length
          ? tl("Replace with {name} ({tier})", { name: firstCandidate.name, tier: effectiveTierDef ? tl(effectiveTierDef.label) : "" })
          : tl("Hire {name}", { name: firstCandidate.name }))
        : (role.max === 1 && hired.length
          ? tl("Replace with {tier}", { tier: tl(selectedTierDef ? selectedTierDef.label : "") })
          : tl("Hire"));
      field = '<div class="srw-hire"><div class="srw-hire-head">' + escHtml(heading) + "</div>" +
        '<div class="srw-controls">' +
        candidateField +
        tierField +
        '<label class="srw-field"><span>' + escHtml(tl("Staff name")) + "</span>" +
        '<input data-srw-name="' + escHtml(role.key) + '" maxlength="50" placeholder="' +
        escHtml(tl("Optional")) + '"></label>' +
        '<label class="srw-field"><span>' + escHtml(tl("Contract length")) + "</span>" +
        '<select data-srw-contract-seasons="' + escHtml(role.key) + '">' +
        contractSeasonsOptionsHtml(2, false) + "</select></label>" +
        '<button class="btn primary srw-hire-btn" data-srw-hire="' + escHtml(role.key) +
        '"' + (role.max === 1 && hired.length ? ' data-srw-replace="true"' : "") +
        ' data-srw-current-wage="' + escHtml(currentWage) +
        '" data-srw-current-tier="' + (currentTierRank < 0 ? "" : escHtml(tierKey(hired[0]))) + '"' +
        (hireEnabled ? "" : ' disabled title="' + escHtml(!higherTierSelected
          ? tl("Choose a higher tier to upgrade.")
          : weeklyWageWarning(model, effectiveWage - currentWage)) + '"') + ">" +
        escHtml(hireButtonLabel) + "</button></div>" +
        wageWarningHtml(wageWarningText) +
        '<div class="srw-effect" data-srw-effect="' + escHtml(role.key) + '"><b>' +
        escHtml(tl("Selected tier effect")) + "</b>" +
        escHtml(initialEffectText) +
        '<span class="srw-effect-attr" data-srw-effect-attr="' + escHtml(role.key) + '">' +
        effectNoteHtml(role, firstCandidate ? firstCandidate.attributes : null, model, effectiveTierDef,
          firstCandidate ? firstCandidate.specialism : null, model && model.playstyleFocus) +
        "</span></div></div>";
    }
    return '<section class="srw-card' + (role.max > 1 ? ' srw-card-multiple' : '') + '"><header class="srw-card-head"><div class="srw-card-title"><h4>' +
      escHtml(tl(role.name)) + "</h4><p>" + escHtml(tl(role.summary)) +
      '</p></div><span class="srw-count">' +
      escHtml(tl("{n} / {max} hired", { n: hired.length, max: role.max })) + "</span></header>" +
      (members ? '<div class="srw-roster">' + members + "</div>"
        : '<div class="srw-empty">' + escHtml(tl("No staff hired.")) + "</div>") +
      focusControl + field + "</section>";
  }

  var STAFF_GROUPS = [
    {
      key: "coaching",
      title: "Coaching & Player Development",
      roles: ["assistant_coach", "mental_coach", "physio", "playstyle_coach", "youth_coach"]
    },
    {
      key: "recruitment",
      title: "Recruitment & Analysis",
      roles: ["scout", "loan_manager", "data_analyst"]
    },
    {
      key: "operations",
      title: "Club Operations",
      roles: ["engineer", "media_trainer", "financial_director"]
    }
  ];

  // Staff groups start collapsed; the groups you open stay open while you play.
  var staffGroupsOpen = {};
  var xpHelpOpen = false;

  function staffGroupSectionHtml(key, title, groupRoles, totalRoles, model) {
    var open = !!staffGroupsOpen[key];
    var filled = groupRoles.filter(function (role) {
      return Array.isArray(role.hired) && role.hired.length > 0;
    }).length;
    var bodyId = "srw-staff-group-" + key;
    return '<section class="srw-staff-group' + (open ? "" : " srw-group-collapsed") +
      '" data-srw-staff-group="' + escHtml(key) + '">' +
      '<header class="srw-group-head" data-srw-group-toggle="' + escHtml(key) + '"><h3>' +
      '<button type="button" class="srw-group-toggle" data-srw-group-toggle="' + escHtml(key) +
      '" aria-expanded="' + (open ? "true" : "false") + '" aria-controls="' + bodyId + '">' +
      '<span class="srw-group-chevron" aria-hidden="true"></span><span>' + escHtml(tl(title)) +
      "</span></button></h3>" +
      '<span class="srw-group-count">' +
      escHtml(tl("{n} / {max} roles filled", { n: filled, max: totalRoles })) +
      "</span>" + groupSummaryHtml(groupRoles, model) + "</header>" +
      '<div class="srw-grid" id="' + bodyId + '">' +
      groupRoles.map(function (role) { return roleCard(role, model); }).join("") +
      "</div></section>";
  }

  function staffGroupsHtml(roles, model) {
    roles = Array.isArray(roles) ? roles : [];
    var byKey = {};
    roles.forEach(function (role) {
      if (role && role.key) byKey[role.key] = role;
    });
    var grouped = {};
    var groups = STAFF_GROUPS.map(function (group) {
      var groupRoles = group.roles.map(function (key) {
        return byKey[key];
      }).filter(function (role) {
        if (!role || grouped[role.key]) return false;
        grouped[role.key] = true;
        return true;
      });
      if (!groupRoles.length) return "";
      return staffGroupSectionHtml(group.key, group.title, groupRoles, group.roles.length, model);
    }).filter(Boolean);
    var otherRoles = roles.filter(function (role) {
      return role && role.key && !grouped[role.key];
    });
    if (otherRoles.length) {
      groups.push(staffGroupSectionHtml("other", "Other Staff", otherRoles, otherRoles.length, model));
    }
    return groups.join("");
  }

  // A compact explainer of the staff XP system, toggled from the
  // question-mark button beside the "Your staff" heading.
  function xpHelpHtml() {
    return '<div class="srw-xp-help">' +
      '<div class="srw-xp-help-col"><h3>' + escHtml(tl("Earning experience")) + '</h3><ul>' +
      '<li>' + escHtml(tl("Every club operations staff member earns +5 XP for each newly played fixture of your club.")) + '</li>' +
      '<li>' + escHtml(tl("Scouts earn +15 XP per delivered scouting report, from player searches and Academy searches alike.")) + '</li>' +
      '<li>' + escHtml(tl("Youth Development Coaches earn +5 XP per Academy growth week while at least one prospect is enrolled.")) + '</li>' +
      '<li>' + escHtml(tl("Loan Managers earn +5 XP per successful loan development roll.")) + '</li>' +
      '<li>' + escHtml(tl("Data Analysts earn no XP: they have no attributes to develop.")) + '</li>' +
      '</ul></div>' +
      '<div class="srw-xp-help-col"><h3>' + escHtml(tl("Training points")) + '</h3><ul>' +
      '<li>' + escHtml(tl("A full XP bar means one training point is ready: 100 XP at Tier I, 150 at Tier II, 200 at Tier III. The bar holds at full and further XP is discarded until you spend the point.")) + '</li>' +
      '<li>' + escHtml(tl("Spend a point with Train +1 to raise one attribute by +1, up to 8 at Tier I, 14 at Tier II, or 20 at Tier III.")) + '</li>' +
      '<li>' + escHtml(tl("Experience gain pauses while every attribute sits at its tier maximum.")) + '</li>' +
      '<li>' + escHtml(tl("Upgrading to a higher tier costs $25,000 (Tier II) or $100,000 (Tier III) and sets attributes to the new tier's starting value; the XP bar resets.")) + '</li>' +
      '<li>' + escHtml(tl("Each role attribute anchors at its tier's starting value (Tier I 3, Tier II 9, Tier III 15): a fresh hire delivers exactly the listed tier effect.")) + '</li>' +
      '<li>' + escHtml(tl("Every attribute point above the anchor adds +3% to the role's effect values; hire rolls and training points only ever add quality.")) + '</li>' +
      '</ul></div></div>';
  }

  function pageHtml() {
    var model = S && S.staffRework;
    if (!model) return '<div class="srw-page"><div class="srw-layout"><h2>' + escHtml(tl("Staff Rework")) + '</h2><p>' +
      escHtml(tl("Staff data is not available for this career.")) + "</p></div>";
    var staffGroups = staffGroupsHtml(model.roles || [], model);
    var auto = model.autoTrainUnlocked
      ? '<label><input type="checkbox" data-srw-setting="autoTrainEnabled"' + (model.autoTrainEnabled ? " checked" : "") + "> " +
        escHtml(tl("Enable Assistant Coach Auto-Train")) + "</label>"
      : '<span class="srw-locked">' + escHtml(tl("Hire an Assistant Coach to unlock Auto-Train.")) + "</span>";
    var fillSettingsLock = model.autoFillUnlocked && !model.kickoffTrainingActive ? "" : " disabled";
    var strategyLock = model.trainingStrategyUnlocked && !model.kickoffTrainingActive ? "" : " disabled";
    var kickoffTrainingLock = model.kickoffTrainingUnlocked && model.kickoffTrainingAvailable
      ? "" : " disabled";
    var kickoffTrainingStrategyLock = kickoffTrainingLock || !model.kickoffTrainingEnabled ? " disabled" : "";
    var kickoffTrainingOptions = Array.isArray(model.kickoffTrainingOptions) &&
      model.kickoffTrainingOptions.length
      ? model.kickoffTrainingOptions
      : [
        { id: "delay", name: "Delay", sessions: 1 },
        { id: "fake", name: "Fake", sessions: 2 },
        { id: "directional", name: "Directional", sessions: 2 },
        { id: "spanish", name: "Spanish", sessions: 3 },
        { id: "wall", name: "Wall", sessions: 3 }
      ];
    var kickoffTrainingStrategy = model.kickoffTrainingStrategy || "delay";
    var kickoffTrainingHelp = !model.kickoffTrainingUnlocked
      ? tl("Tier III Assistant Coach unlocks kickoff-strategy training.")
      : !model.kickoffTrainingAvailable
        ? tl("Kickoff-strategy training is unavailable in this game version.")
        : tl("When enabled, each ready Auto-Train session learns the selected kickoff strategy instead of training players until it is learned.");
    var kickoffTrainingOptionsHtml = kickoffTrainingOptions.map(function (option) {
      var sessionsLabel = option.sessions === 1 ? "1 training session" : option.sessions + " training sessions";
      var label = option.name + " (" + sessionsLabel + ")";
      return '<option value="' + escHtml(option.id) +
        (kickoffTrainingStrategy === option.id ? '" selected>' : '">') +
        escHtml(tl(label)) + "</option>";
    }).join("");
    var preferenceNote = model.kickoffTrainingActive
      ? '<span class="srw-locked">' + escHtml(tl("Auto-Fill and other player-training preferences are paused while this kickoff strategy is being learned; saved preferences resume afterward.")) + "</span>"
      : model.autoTrainUnlocked && !model.autoFillUnlocked
      ? '<span class="srw-locked">' + escHtml(tl("At Tier I, Auto-Train only processes manually filled sessions; it will not fill empty slots. Auto-Fill and skip-ceiling unlock at Tier II.")) + "</span>"
      : model.autoFillUnlocked && !model.trainingStrategyUnlocked
        ? '<span class="srw-locked">' + escHtml(tl("Tier III Assistant Coach unlocks slot-selection strategies.")) + "</span>"
        : "";
    var strategy = model.trainingStrategy || "random";
    var mediaAutomationEnabled = !!(model.mediaAutoAcceptSafeOffers || model.mediaRecommendSafeOffers);
    var mediaOfferMode = model.mediaAutoAcceptSafeOffers ? "auto"
      : model.mediaRecommendSafeOffers ? "recommend" : "manual";
    var financialPolicyDescription = model.autoManagePolicy === "wage-priority"
      ? tl("When automatic management is enabled, this policy lowers transfers to the minimum supported amount and directs available allocation to wages.")
      : model.autoManagePolicy === "transfer-surplus"
        ? tl("When automatic management is enabled, this policy moves wage allocation above verified payroll into the transfer budget.")
        : tl("When automatic management is enabled, this policy raises wage allocation only when it is below verified payroll.");
    // Media offer preferences are always visible, mirroring the training
    // preferences pattern: every control renders disabled until a Media
    // Trainer is hired.
    var mediaLocked = !model.mediaPreferencesUnlocked;
    var mediaPreferences = '<fieldset class="srw-options srw-media-options"><label class="srw-strategy"><span>' +
      escHtml(tl("Media offer handling")) + '</span><select data-srw-media-mode' +
      (mediaLocked ? " disabled" : "") + '>' +
      '<option value="manual"' + (mediaOfferMode === "manual" ? " selected" : "") + ">" +
      escHtml(tl("Manual — I choose whether to accept offers")) + "</option>" +
      '<option value="auto"' + (mediaOfferMode === "auto" ? " selected" : "") + ">" +
      escHtml(tl("Automatically accept the highest-paying safe offer")) + "</option>" +
      '<option value="recommend"' + (mediaOfferMode === "recommend" ? " selected" : "") + ">" +
      escHtml(tl("Email me the highest-paying safe offer for each player")) + "</option>" +
      "</select></label>" +
      '<label><input type="checkbox" data-srw-setting="mediaScheduleBlockedReports"' +
      (mediaLocked || !mediaAutomationEnabled ? " disabled" : "") +
      (model.mediaScheduleBlockedReports ? " checked" : "") + "> " +
      escHtml(tl("Notify me when offers are blocked by the schedule or when players might miss games")) + "</label>" +
      '<label><input type="checkbox" data-srw-setting="mediaAutoAcceptReports"' +
      (mediaLocked || !model.mediaAutoAcceptSafeOffers ? " disabled" : "") +
      (model.mediaAutoAcceptReports ? " checked" : "") + "> " +
      escHtml(tl("Report when players are automatically sent on media offers")) + "</label></fieldset>" +
      (mediaLocked
        ? '<span class="srw-locked">' + escHtml(tl("Hire a Media Trainer to set media offer preferences.")) + "</span>"
        : !mediaAutomationEnabled
          ? '<span class="srw-locked">' + escHtml(tl("Enable automatic acceptance or recommendations to receive blocked-offer notifications.")) + "</span>"
          : "");
    // Financial preferences are always visible too: every control renders
    // disabled until a Financial Director is hired.
    var financialLocked = !model.financialPreferencesUnlocked;
    var financialPreferences = '<fieldset class="srw-options srw-financial-options"><div class="srw-financial-toggles">' +
      '<label class="srw-checkbox"><input type="checkbox" data-srw-setting="autoManageFinances"' +
      (financialLocked ? " disabled" : "") +
      (model.autoManageFinances ? " checked" : "") + "> <span>" +
      escHtml(tl("Automatically manage the transfer and wage budget split")) + "</span></label>" +
      '<label class="srw-checkbox"><input type="checkbox" data-srw-setting="sendMonthlyExpenseReport"' +
      (financialLocked ? " disabled" : "") +
      (model.sendMonthlyExpenseReport ? " checked" : "") + "> <span>" +
      escHtml(tl("Send a monthly expense report to my inbox")) + "</span></label>" +
      '<label class="srw-checkbox"><input type="checkbox" data-srw-setting="autoPayArrears"' +
      (financialLocked ? " disabled" : "") +
      (model.autoPayArrears ? " checked" : "") + "> <span>" +
      escHtml(tl("Automatically pay outstanding facility rent as soon as the club can afford it")) + "</span></label></div>" +
      '<div class="srw-financial-copy"><label class="srw-strategy"><span>' + escHtml(tl("Budget management policy")) +
      '</span><select data-srw-financial-policy' +
      (financialLocked || !model.autoManageFinances ? " disabled" : "") + '>' +
      '<option value="shortfall"' + (model.autoManagePolicy === "shortfall" ? " selected" : "") + ">" +
      escHtml(tl("Correct payroll shortfalls only")) + "</option>" +
      '<option value="transfer-surplus"' + (model.autoManagePolicy === "transfer-surplus" ? " selected" : "") + ">" +
      escHtml(tl("Keep payroll covered; move excess wage allowance to transfers")) + "</option>" +
      '<option value="wage-priority"' + (model.autoManagePolicy === "wage-priority" ? " selected" : "") + ">" +
      escHtml(tl("Prioritize wages over transfers")) + "</option>" +
      '</select><small class="srw-financial-policy-help">' + escHtml(financialPolicyDescription) + "</small></label>" +
      '<span class="srw-locked">' +
      escHtml(tl("Budget automation requires a verified full payroll and budget split. Expense reports summarize recorded transactions and list weekly payroll separately; they are not a full bank statement.")) +
      "</span></div></fieldset>" +
      (financialLocked
        ? '<span class="srw-locked">' + escHtml(tl("Hire a Financial Director to unlock Financial Preferences.")) + "</span>"
        : "");
    var rent = model.monthlyRent
      ? '<div class="srw-stat"><b>' + escHtml(money(model.monthlyRent)) + '</b><span>' + escHtml(tl("Monthly Facility Rent")) + "</span></div>"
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
      '<div class="srw-stats"><div class="srw-stat"><b>' + escHtml(money(model.budget)) + '</b><span>' + escHtml(tl("Club Budget")) +
      '</span></div><div class="srw-stat"><b>' + escHtml(money(model.totalWage)) + '</b><span>' + escHtml(tl("Weekly Staff Wages")) +
      '</span></div><div class="srw-stat"><b>' + escHtml(wageRoom) + '</b><span>' +
      escHtml(tl("Weekly Wage Budget Room")) + "</span></div>" + rent + "</div></header>" + ban + arrears +
      '<section class="srw-settings"><div class="srw-settings-head"><h2>' + escHtml(tl("Training preferences")) + '</h2><p>' +
      escHtml(tl("Choose how your Assistant Coach fills player-training slots; Tier III can also prioritize a kickoff strategy.")) +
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
      "</select></label>" + preferenceNote + auto + "</fieldset>" +
      '<fieldset class="srw-options srw-kickoff-options"><label><input type="checkbox" data-srw-setting="kickoffTrainingEnabled"' +
      kickoffTrainingLock + (model.kickoffTrainingEnabled ? " checked" : "") + "> " +
      escHtml(tl("Prioritize kickoff-strategy training")) + "</label>" +
      '<label class="srw-strategy"><span>' + escHtml(tl("Kickoff strategy to prioritize")) +
      '</span><select data-srw-kickoff-strategy' + kickoffTrainingStrategyLock + ">" +
      kickoffTrainingOptionsHtml + "</select></label><span class=\"srw-locked\">" +
      escHtml(kickoffTrainingHelp) + "</span></fieldset></section>" +
      '<section class="srw-settings"><div class="srw-settings-head"><h2>' +
      escHtml(tl("Media offer preferences")) + "</h2><p>" +
      escHtml(tl("Choose how to handle existing offers. Offers with known or uncertain schedule conflicts are skipped; new offers are never created automatically.")) +
      "</p></div>" + mediaPreferences + "</section>" +
      '<section class="srw-settings"><div class="srw-settings-head"><h2>' +
      escHtml(tl("Financial Preferences")) + "</h2><p>" +
      escHtml(tl("The Financial Director can help protect payroll, adjust the budget split under your chosen policy, and report on recorded monthly expenses.")) +
      "</p></div>" + financialPreferences + "</section>" +
      '<section class="srw-staff-section"><div class="srw-section-head"><div><h2>' + escHtml(tl("Your staff")) +
      ' <button type="button" class="srw-xp-help-btn" data-srw-xp-help aria-expanded="' + (xpHelpOpen ? "true" : "false") +
      '" title="' + escHtml(tl("How staff experience works")) + '">?</button>' +
      '</h2><p>' + escHtml(tl("Manage your specialists and their contracts.")) + "</p></div></div>" +
      (xpHelpOpen ? xpHelpHtml() : "") +
      '<div class="srw-group-tools"><button type="button" class="btn sm" data-srw-group-toggle-all="open">' +
      escHtml(tl("Expand all")) + '</button><button type="button" class="btn sm" data-srw-group-toggle-all="close">' +
      escHtml(tl("Collapse all")) + "</button></div>" +
      '<div class="srw-staff-groups">' + staffGroups + "</div></section></div></main>";
  }

  function analysisFixtures(career) {
    var fixtures = [];
    var seen = {};
    function add(list, season) {
      (Array.isArray(list) ? list : []).forEach(function (fixture) {
        if (!fixture) return;
        var key = String(season == null ? career.season : season) + ":" +
          (fixture.id == null ? [fixture.date, fixture.homeId, fixture.awayId].join(":") : fixture.id);
        if (seen[key]) return;
        seen[key] = true;
        fixtures.push({ fixture: fixture, season: season == null ? career.season : season });
      });
    }
    (Array.isArray(career.seasonHistory) ? career.seasonHistory : []).forEach(function (entry) {
      if (entry) add(entry.fixtures, entry.season);
    });
    add(career.fixtures, career.season);
    return fixtures;
  }

  function analysisFixtureHasPlayer(entry, playerId, scopedTeamIds) {
    var fixture = entry && entry.fixture;
    var games = fixture && Array.isArray(fixture.games) ? fixture.games : [];
    return games.some(function (game) {
      return game && [
        { teamId: fixture.homeId, lines: game.homeLines },
        { teamId: fixture.awayId, lines: game.awayLines }
      ].some(function (side) {
        return scopedTeamIds[String(side.teamId)] &&
          (Array.isArray(side.lines) ? side.lines : []).some(function (line) {
            return line && String(line.id) === String(playerId);
        });
      });
    });
  }

  function analysisSearchChoices(items, getId, getLabel) {
    var choices = items.map(function (item) {
      return { id: String(getId(item)), label: String(getLabel(item)) };
    });
    var labelCounts = Object.create(null);
    choices.forEach(function (choice) {
      labelCounts[choice.label] = (labelCounts[choice.label] || 0) + 1;
    });
    return choices.map(function (choice) {
      if (labelCounts[choice.label] > 1) choice.label += " (#" + choice.id + ")";
      return choice;
    });
  }

  function analysisPlayerMatchesPlaystyle(row, playstyleId, profiles) {
    if (playstyleId === "all") return true;
    var player = row && row.player;
    var profile = player && player.youthAcademyStyleProfile ||
      player && profiles && profiles[String(player.id)] ||
      player && typeof playstylesOf === "function" && playstylesOf(player.id);
    return !!profile && (profile.main === playstyleId ||
      Array.isArray(profile.extra) && profile.extra.indexOf(playstyleId) >= 0);
  }

  function analysisIsUserPlayer(player, userPlayerId) {
    return !!(player && (player.isUser === true ||
      userPlayerId != null && String(player.id) === String(userPlayerId)));
  }

  function analysisFilterPlayerRows(
    rows, userTeamId, group, regionId, playstyleId, profiles,
    userPlayerId, excludeUserPlayer
  ) {
    return rows.filter(function (row) {
      if (excludeUserPlayer && analysisIsUserPlayer(row.player, userPlayerId)) return false;
      var isUserClubPlayer = row.team &&
        String(row.team.id) === String(userTeamId);
      if (group === "club" && !isUserClubPlayer) return false;
      if (group === "other" && isUserClubPlayer) return false;
      if (regionId !== "all" &&
          (!row.team || String(row.team.region) !== String(regionId))) return false;
      if (!analysisPlayerMatchesPlaystyle(row, playstyleId || "all", profiles)) return false;
      return true;
    });
  }

  function analysisPlayerFilterState(context) {
    if (!analysisPlayerFilterStates[context]) {
      analysisPlayerFilterStates[context] = {
        group: "all",
        region: "all",
        playstyle: "all",
        playerId: null,
        playerSource: "club",
        searchQuery: null
      };
    }
    return analysisPlayerFilterStates[context];
  }

  function analysisTrendMetric(context) {
    var metric = analysisTrendMetricByContext[context];
    return ["goals", "assists", "saves", "shots", "mvps", "wins", "losses", "score"]
      .indexOf(metric) >= 0 ? metric : "goals";
  }

  function analysisTrendMetricInfo(metric) {
    if (metric === "score") {
      return {
        totalKey: "points", sampleKey: "pointAppearances",
        label: "Score per Recorded Individual Game",
        totalLabel: "Score points",
        sampleOne: "player line with Score recorded",
        sampleMany: "player lines with Score recorded",
        caption: "Each point divides Score by the player's game lines with Score recorded in that period."
      };
    }
    if (["mvps", "wins", "losses"].indexOf(metric) >= 0) {
      var fixtureMetricLabels = {
        mvps: "MVPs", wins: "Wins", losses: "Losses"
      };
      return {
        totalKey: metric, sampleKey: "fixtures",
        label: analysisMetricLabel(metric + "_per_fixture"),
        totalLabel: fixtureMetricLabels[metric],
        sampleOne: "recorded player fixture",
        sampleMany: "recorded player fixtures",
        caption: "Each point divides the selected result count by the player's recorded fixtures in that period."
      };
    }
    var gameMetricLabels = {
      goals: "Goals", assists: "Assists", saves: "Saves", shots: "Shots"
    };
    return {
      totalKey: metric, sampleKey: "games",
      label: analysisMetricLabel(metric + "_per_game"),
      totalLabel: gameMetricLabels[metric],
      sampleOne: "individual game",
      sampleMany: "individual games",
      caption: "Each point divides the selected stat by the player's recorded individual games in that period."
    };
  }

  function analysisTrendPointRows(rows, metric) {
    var info = analysisTrendMetricInfo(metric);
    return rows.map(function (row) {
      var sample = analysisNumber(row[info.sampleKey]);
      var total = analysisNumber(row[info.totalKey]);
      return Object.assign({}, row, {
        trendValue: sample > 0 ? Number((total / sample).toFixed(2)) : null
      });
    }).filter(function (row) {
      return row.trendValue != null && Number.isFinite(row.trendValue);
    });
  }

  function analysisTrendSummary(playerName, rows, metric) {
    var info = analysisTrendMetricInfo(metric);
    var summary = rows.reduce(function (current, row) {
      current.total += analysisNumber(row[info.totalKey]);
      current.sample += analysisNumber(row[info.sampleKey]);
      return current;
    }, { total: 0, sample: 0 });
    if (!summary.sample) return "";
    return tl("{player} recorded {total} {metric} over {sample} {sampleLabel} ({rate} {rateLabel}).", {
      player: playerName,
      total: analysisRate(summary.total, 1),
      metric: tl(info.totalLabel).toLowerCase(),
      sample: summary.sample,
      rate: analysisRate(summary.total, summary.sample),
      rateLabel: tl(info.label).toLowerCase(),
      sampleLabel: tl(summary.sample === 1 ? info.sampleOne : info.sampleMany)
    });
  }

  function analysisSelectedPlayer(rows, state) {
    return rows.find(function (row) {
      return state.playerId != null &&
        String(row.player.id) === String(state.playerId);
    }) || null;
  }

  function analysisSearchPicker(kind, label, inputAttribute, choices, selected, placeholder, query, context) {
    var pickerId = "srw-analysis-" + kind + "-search";
    var inputValue = query == null ? selected ? selected.label : "" : query;
    var normalizedQuery = String(query == null ? "" : query).trim().toLowerCase();
    var filteredChoices = choices.filter(function (choice) {
      return choice.label.toLowerCase().indexOf(normalizedQuery) >= 0;
    });
    var options = filteredChoices.map(function (choice) {
      return '<button type="button" class="srw-analysis-search-choice" role="option" ' +
        'aria-selected="' + (selected && choice.id === selected.id ? "true" : "false") +
        '" data-srw-analysis-search-choice data-srw-analysis-search-kind="' + kind +
        (context ? '" data-srw-analysis-search-context="' + escHtml(context) : "") +
        '" data-id="' + escHtml(choice.id) + '" data-search-label="' +
        escHtml(choice.label.toLowerCase()) + '">' + escHtml(choice.label) + "</button>";
    }).join("");
    return '<div class="srw-analysis-picker"><label for="' + pickerId + '">' +
      escHtml(tl(label)) + '<input id="' + pickerId + '" type="search" ' + inputAttribute +
      (context ? ' data-srw-analysis-player-context="' + escHtml(context) + '"' : "") +
      ' value="' + escHtml(inputValue) + '" placeholder="' + escHtml(tl(placeholder)) +
      '" autocomplete="off" aria-autocomplete="list" aria-controls="' + pickerId +
      '-options"></label><div id="' + pickerId +
      '-options" class="srw-analysis-search-list" role="listbox" data-srw-analysis-search-list>' +
      options + '<span class="srw-analysis-search-empty" data-srw-analysis-search-empty' +
      (filteredChoices.length ? " hidden" : "") + ">" +
      escHtml(tl("No matching options.")) + "</span></div></div>";
  }

  function analysisNumber(value) {
    var number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  function analysisRate(total, sample) {
    if (!sample) return tl("Unavailable");
    return String(Number((total / sample).toFixed(2)));
  }

  function analysisScoreText(row) {
    if (!row.pointAppearances) return tl("Unavailable");
    return row.pointAppearances < row.lineAppearances
      ? tl("{score} (partial)", { score: row.points })
      : String(row.points);
  }

  function analysisDate(value) {
    var time = Date.parse(String(value || "") + "T00:00:00Z");
    return Number.isFinite(time) ? time : null;
  }

  function analysisFixtureKey(entry) {
    var fixture = entry.fixture;
    return String(entry.season == null ? "" : entry.season) + ":" +
      (fixture.id == null
        ? [fixture.date, fixture.homeId, fixture.awayId].join(":")
        : fixture.id);
  }

  function analysisFixtureMonth(fixture) {
    var date = String(fixture && fixture.date || "");
    return /^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : null;
  }

  function analysisMetricValue(row, metric) {
    if (metric === "recorded_goal_participation") {
      var teamGoalTotal = row && row.recordedTeamGoals;
      var playerContributions = row && row.recordedGoalContributions;
      if (teamGoalTotal == null || playerContributions == null) return null;
      var teamGoals = Number(teamGoalTotal);
      var contributions = Number(playerContributions);
      return Number.isFinite(teamGoals) && teamGoals > 0 &&
        Number.isFinite(contributions) && contributions >= 0 && contributions <= teamGoals
        ? contributions / teamGoals * 100
        : null;
    }
    if (metric === "shot_conversion") {
      var shots = analysisNumber(row && row.shots);
      return shots > 0 ? analysisNumber(row.goals) / shots * 100 : null;
    }
    if (metric === "saves_per_goal_allowed") {
      var goalsAllowed = Number(row && row.teamGoalsAgainst);
      return Number.isFinite(goalsAllowed) && goalsAllowed > 0
        ? analysisNumber(row.saves) / goalsAllowed : null;
    }
    if (metric === "team_goals_against_per_game") {
      var goalsAgainstPerGame = Number(row && row.teamGoalsAgainstPerGame);
      return Number.isFinite(goalsAgainstPerGame) ? goalsAgainstPerGame : null;
    }
    if (metric === "wage") {
      var wage = row && row.player && row.player.wage;
      return wage == null || wage === "" || !Number.isFinite(Number(wage))
        ? null : Number(wage);
    }
    if (metric === "market_value") {
      var marketValue = row && row.marketValue;
      return marketValue == null || marketValue === "" || !Number.isFinite(Number(marketValue))
        ? null : Number(marketValue);
    }
    var parts = String(metric || "").split("_");
    var key = parts[0];
    if (key === "score") {
      if (parts[1] === "total" || !parts[1]) {
        return row.pointAppearances
          ? analysisNumber(row.points) : null;
      }
      if (parts[1] === "per" && parts[2] === "fixture") {
        var fixtureScore = row.fixtureStats;
        return fixtureScore && fixtureScore.pointFixtures
          ? fixtureScore.points / fixtureScore.pointFixtures : null;
      }
      return row.pointAppearances
        ? analysisNumber(row.points) / row.pointAppearances : null;
    }
    if (!["goals", "assists", "saves", "shots", "mvps", "wins", "losses"].includes(key)) return null;
    if (parts[1] === "per" && parts[2] === "fixture") {
      var fixtureStats = row.fixtureStats;
      var sample = fixtureStats && (key === "mvps" ? fixtureStats.mvpFixtures
        : key === "wins" || key === "losses" ? fixtureStats.resultFixtures
          : fixtureStats.fixtures);
      return sample ? analysisNumber(fixtureStats[key]) / sample : null;
    }
    if (parts[1] === "per" && parts[2] === "game" && row.filteredMatchStats &&
        ["mvps", "wins", "losses"].includes(key)) {
      return null;
    }
    var total = analysisNumber(row[key]);
    return parts[1] === "per" && parts[2] === "game"
      ? (row.games ? total / row.games : null)
      : total;
  }

  function analysisMetricLabel(metric) {
    if (metric === "wage") return "Weekly wage";
    if (metric === "market_value") return "Market value";
    if (metric === "recorded_goal_participation") {
      return "Goal Participation% (Recorded Fixtures)";
    }
    if (metric === "shot_conversion") return "Shot Conversion%";
    if (metric === "saves_per_goal_allowed") return "Saves per Goal Allowed (SVPGA)";
    if (metric === "team_goals_against_per_game") {
      return "Team Goals Against per Individual Game";
    }
    var labels = {
      goals: "Goals", assists: "Assists", saves: "Saves", shots: "Shots",
      mvps: "MVPs", wins: "Wins", losses: "Losses", score: "Score"
    };
    var parts = String(metric || "").split("_");
    var label = labels[parts[0]] || "Goals";
    if (parts[1] !== "per") return label + " (total)";
    if (parts[2] === "fixture") {
      return parts[0] === "score"
        ? "Score per Fixture with Recorded Lines"
        : label + " per Fixture (Series)";
    }
    return parts[0] === "score"
      ? "Score per Recorded Individual Game"
      : label + " per Individual Game";
  }

  function analysisMetricDisplayValue(metric, value, row) {
    if (metric === "wage" || metric === "market_value") return money(value);
    var displayValue = analysisRate(value, 1);
    if (metric === "recorded_goal_participation") {
      var coverage = row && row.goalParticipationCoverage;
      return displayValue + "%" + (coverage
        ? " (" + coverage.recorded + "/" + coverage.total + " " +
          tl("recorded fixtures") + ")"
        : "");
    }
    return displayValue +
      (metric === "shot_conversion" ? "%" : "");
  }

  // ---- Rating vs. production (value over rating) ----
  var VOR_MIN_GAMES = 3;

  function analysisValueOverRating(players) {
    var eligible = players.filter(function (row) {
      return row.rating != null && Number.isFinite(Number(row.rating)) &&
        analysisNumber(row.games) >= VOR_MIN_GAMES;
    });
    function build(kind) {
      var list = [];
      eligible.forEach(function (row) {
        var y = null;
        if (kind === "score") y = analysisMetricValue(row, "score_per_game");
        else {
          var goals = analysisMetricValue(row, "goals_per_game");
          var assists = analysisMetricValue(row, "assists_per_game");
          y = goals != null && assists != null ? goals + assists : null;
        }
        if (y != null && Number.isFinite(y)) list.push({ row: row, x: Number(row.rating), y: y });
      });
      return list;
    }
    var kind = "score";
    var points = build(kind);
    if (points.length < 4) {
      kind = "contributions";
      points = build(kind);
    }
    if (points.length < 4) return null;
    var n = points.length;
    var meanX = points.reduce(function (sum, point) { return sum + point.x; }, 0) / n;
    var meanY = points.reduce(function (sum, point) { return sum + point.y; }, 0) / n;
    var sxx = 0;
    var sxy = 0;
    points.forEach(function (point) {
      sxx += (point.x - meanX) * (point.x - meanX);
      sxy += (point.x - meanX) * (point.y - meanY);
    });
    if (!(sxx > 0)) return null;
    var slope = sxy / sxx;
    var intercept = meanY - slope * meanX;
    points.forEach(function (point) {
      point.expected = intercept + slope * point.x;
      point.delta = point.y - point.expected;
    });
    return {
      kind: kind,
      label: kind === "score" ? "Score per Recorded Individual Game" : "Goals + assists per game",
      points: points,
      slope: slope,
      intercept: intercept
    };
  }

  function analysisVorFormat(model, value) {
    return String(Number(Number(value).toFixed(model.kind === "score" ? 1 : 2)));
  }

  function analysisVorSigned(model, value) {
    var text = analysisVorFormat(model, Math.abs(value));
    return (value < 0 ? "-" : "+") + text;
  }

  function analysisVorBounds(model) {
    var xs = model.points.map(function (point) { return point.x; });
    var ys = model.points.map(function (point) { return point.y; });
    var minX = Math.floor(Math.min.apply(null, xs)) - 1;
    var maxX = Math.ceil(Math.max.apply(null, xs)) + 1;
    var maxY = Math.max.apply(null, ys.concat([
      model.intercept + model.slope * maxX,
      model.intercept + model.slope * minX,
      0.01
    ])) * 1.08;
    return { minX: minX, maxX: maxX, maxY: maxY };
  }

  function analysisVorLineY(model, bounds, x) {
    return Math.max(0, Math.min(bounds.maxY, model.intercept + model.slope * x));
  }

  function analysisValueOverRatingPreview(model, userTeamId) {
    var bounds = analysisVorBounds(model);
    var w = 100;
    var h = 60;
    function sx(x) { return ((x - bounds.minX) / (bounds.maxX - bounds.minX) * (w - 6) + 3).toFixed(2); }
    function sy(y) { return (h - 3 - y / bounds.maxY * (h - 6)).toFixed(2); }
    var dots = model.points.slice().sort(function (a, b) {
      var aUser = a.row.team && String(a.row.team.id) === String(userTeamId);
      var bUser = b.row.team && String(b.row.team.id) === String(userTeamId);
      return Number(aUser) - Number(bUser);
    }).map(function (point) {
      var isUser = point.row.team && String(point.row.team.id) === String(userTeamId);
      return '<circle class="' + (isUser ? "srw-vor-dot-user" : "srw-vor-dot-other") +
        '" cx="' + sx(point.x) + '" cy="' + sy(point.y) + '" r="1.7"></circle>';
    }).join("");
    return '<svg class="srw-vor-preview" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' +
      escHtml(tl("Rating vs. Production")) + '"><line class="srw-vor-line" x1="' +
      sx(bounds.minX) + '" y1="' + sy(analysisVorLineY(model, bounds, bounds.minX)) +
      '" x2="' + sx(bounds.maxX) + '" y2="' + sy(analysisVorLineY(model, bounds, bounds.maxX)) +
      '"></line>' + dots + '</svg><span class="srw-insight-quadrant-axes">' +
      escHtml(tl("Rating")) + " × " + escHtml(tl(model.label)) +
      '</span><span class="srw-insight-preview-legend"><span><i class="srw-scatter-dot-user"></i>' +
      escHtml(tl("Your club")) + '</span><span><i class="srw-scatter-dot-other"></i>' +
      escHtml(tl("Other clubs")) + "</span></span>";
  }

  function analysisValueOverRatingChart(model, userTeamId) {
    var width = 660;
    var height = 390;
    var left = 58;
    var right = 22;
    var top = 26;
    var bottom = 54;
    var plotWidth = width - left - right;
    var plotHeight = height - top - bottom;
    var bounds = analysisVorBounds(model);
    function sx(x) { return left + (x - bounds.minX) / (bounds.maxX - bounds.minX) * plotWidth; }
    function sy(y) { return top + plotHeight - y / bounds.maxY * plotHeight; }
    var grid = [0.25, 0.5, 0.75].map(function (fraction) {
      var x = left + fraction * plotWidth;
      var y = top + fraction * plotHeight;
      return '<line class="srw-scatter-grid" x1="' + x.toFixed(1) + '" y1="' + top +
        '" x2="' + x.toFixed(1) + '" y2="' + (height - bottom) +
        '"></line><line class="srw-scatter-grid" x1="' + left + '" y1="' + y.toFixed(1) +
        '" x2="' + (width - right) + '" y2="' + y.toFixed(1) + '"></line>';
    }).join("");
    var ticks = [0, 0.5, 1].map(function (fraction) {
      var x = left + fraction * plotWidth;
      var y = top + plotHeight - fraction * plotHeight;
      return '<text class="srw-scatter-tick" x="' + x.toFixed(1) + '" y="' + (height - bottom + 18) +
        '" text-anchor="middle">' +
        escHtml(String(Math.round(bounds.minX + fraction * (bounds.maxX - bounds.minX)))) +
        '</text><text class="srw-scatter-tick" x="' + (left - 8) + '" y="' + (y + 4).toFixed(1) +
        '" text-anchor="end">' + escHtml(analysisVorFormat(model, bounds.maxY * fraction)) + "</text>";
    }).join("");
    var line = '<line class="srw-vor-line" x1="' + sx(bounds.minX).toFixed(1) + '" y1="' +
      sy(analysisVorLineY(model, bounds, bounds.minX)).toFixed(1) + '" x2="' +
      sx(bounds.maxX).toFixed(1) + '" y2="' +
      sy(analysisVorLineY(model, bounds, bounds.maxX)).toFixed(1) + '"></line>';
    var dots = model.points.slice().sort(function (a, b) {
      var aUser = a.row.team && String(a.row.team.id) === String(userTeamId);
      var bUser = b.row.team && String(b.row.team.id) === String(userTeamId);
      return Number(aUser) - Number(bUser);
    }).map(function (point) {
      var isUser = point.row.team && String(point.row.team.id) === String(userTeamId);
      var details = point.row.player.name + " — " +
        (point.row.team ? point.row.team.name : tl("Unknown")) + ": " + tl("Rating") + " " +
        point.x + ", " + tl(model.label) + " " + analysisVorFormat(model, point.y) + ", " +
        tl("Expected for this rating") + " " + analysisVorFormat(model, point.expected) + " (" +
        analysisVorSigned(model, point.delta) + ")";
      return '<circle class="srw-scatter-dot ' +
        (isUser ? "srw-scatter-dot-user" : "srw-scatter-dot-other") + '" cx="' +
        sx(point.x).toFixed(1) + '" cy="' + sy(point.y).toFixed(1) + '" r="5" role="img" aria-label="' +
        escHtml(details) + '"><title>' + escHtml(details) + "</title></circle>";
    }).join("");
    return '<section class="srw-analysis-chart"><h2>' + escHtml(tl("Rating vs. Production")) +
      '</h2><p class="srw-chart-caption">' +
      escHtml(tl("Each dot is a player. The dashed line is the typical production for a given rating; dots above it produce more than their rating suggests.")) +
      '</p><svg class="srw-scatter-chart" viewBox="0 0 ' + width + " " + height +
      '" role="img" aria-label="' + escHtml(tl("Rating vs. Production")) + '">' + grid + ticks + line +
      dots + '<text class="srw-scatter-tick" x="' + (left + plotWidth / 2) + '" y="' + (height - 8) +
      '" text-anchor="middle">' + escHtml(tl("Rating")) + '</text><text class="srw-scatter-tick" x="' +
      left + '" y="' + (top - 10) + '" text-anchor="start">' + escHtml(tl(model.label)) +
      '</text></svg><div class="srw-scatter-legend"><span><i class="srw-scatter-dot-user"></i>' +
      escHtml(tl("Your club")) + '</span><span><i class="srw-scatter-dot-other"></i>' +
      escHtml(tl("Other clubs")) + "</span></div></section>";
  }

  function analysisValueOverRatingTable(model) {
    var sorted = model.points.slice().sort(function (a, b) { return b.delta - a.delta; });
    function rows(list) {
      return list.map(function (point) {
        return "<tr><td>" + escHtml(point.row.player.name) + "</td><td>" +
          escHtml(point.row.team ? point.row.team.name : tl("Unknown")) + "</td><td>" +
          escHtml(String(point.x)) + "</td><td>" + escHtml(analysisVorFormat(model, point.y)) +
          "</td><td>" + escHtml(analysisVorFormat(model, point.expected)) + "</td><td>" +
          escHtml(analysisVorSigned(model, point.delta)) + "</td></tr>";
      }).join("");
    }
    function table(title, list) {
      if (!list.length) return "";
      return "<h4>" + escHtml(tl(title)) + '</h4><div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr><th>' +
        escHtml(tl("Player")) + "</th><th>" + escHtml(tl("Club")) + "</th><th>" + escHtml(tl("Rating")) +
        "</th><th>" + escHtml(tl(model.label)) + "</th><th>" + escHtml(tl("Expected for this rating")) +
        "</th><th>" + escHtml(tl("Difference")) + "</th></tr></thead><tbody>" + rows(list) +
        "</tbody></table></div>";
    }
    var over = sorted.slice(0, 5).filter(function (point) { return point.delta > 0; });
    var under = sorted.slice(-5).reverse().filter(function (point) { return point.delta < 0; });
    return table("Outperforming their rating", over) + table("Below what their rating suggests", under);
  }

  function analysisValueOverRatingCommentary(model, userTeamId) {
    var sorted = model.points.slice().sort(function (a, b) { return b.delta - a.delta; });
    var best = sorted[0];
    var worst = sorted[sorted.length - 1];
    var lines = [];
    if (best.delta > 0) {
      lines.push(tl("{player} outperforms their rating the most: {actual} against {expected} expected at rating {rating} ({diff}).", {
        player: best.row.player.name, actual: analysisVorFormat(model, best.y),
        expected: analysisVorFormat(model, best.expected), rating: best.x,
        diff: analysisVorSigned(model, best.delta)
      }));
    }
    if (worst.delta < 0 && worst !== best) {
      lines.push(tl("{player} is furthest below what their rating suggests: {actual} against {expected} expected at rating {rating} ({diff}).", {
        player: worst.row.player.name, actual: analysisVorFormat(model, worst.y),
        expected: analysisVorFormat(model, worst.expected), rating: worst.x,
        diff: analysisVorSigned(model, worst.delta)
      }));
    }
    var club = sorted.filter(function (point) {
      return point.row.team && String(point.row.team.id) === String(userTeamId);
    });
    if (club.length && club[0] !== best && club[0].delta > 0) {
      lines.push(tl("In your club, {player} gives the most production for their rating ({diff}).", {
        player: club[0].row.player.name, diff: analysisVorSigned(model, club[0].delta)
      }));
    }
    lines.push(tl("Based on {count} players with a known rating and at least {games} recorded individual games.", {
      count: model.points.length, games: VOR_MIN_GAMES
    }));
    return lines;
  }

  // ---- Contribution share ----
  var SHARE_METRICS = [["goals", "Goals"], ["assists", "Assists"], ["saves", "Saves"], ["shots", "Shots"]];

  function analysisShareColor(index) {
    return "hsl(" + Math.round((index * 137.5) % 360) + " 55% 50%)";
  }

  function analysisContributionShare(clubRows) {
    var roster = clubRows.slice().sort(function (a, b) {
      return String(a.player.name).localeCompare(String(b.player.name));
    });
    var colors = {};
    roster.forEach(function (row, index) { colors[String(row.player.id)] = analysisShareColor(index); });
    var metrics = [];
    SHARE_METRICS.forEach(function (entry) {
      var total = roster.reduce(function (sum, row) { return sum + analysisNumber(row[entry[0]]); }, 0);
      if (!(total > 0)) return;
      var segments = roster.filter(function (row) { return analysisNumber(row[entry[0]]) > 0; })
        .map(function (row) {
          var value = analysisNumber(row[entry[0]]);
          return {
            id: row.player.id, name: row.player.name, value: value,
            share: value / total * 100, color: colors[String(row.player.id)]
          };
        }).sort(function (a, b) { return b.value - a.value || a.name.localeCompare(b.name); });
      metrics.push({ key: entry[0], label: entry[1], total: total, segments: segments });
    });
    if (!metrics.length || roster.length < 2) return null;
    return { metrics: metrics, roster: roster.map(function (row) {
      return { id: row.player.id, name: row.player.name, color: colors[String(row.player.id)] };
    }) };
  }

  function analysisShareBars(model, compact) {
    return '<div class="srw-share-bars' + (compact ? " srw-share-compact" : "") + '">' +
      model.metrics.map(function (metric) {
        return '<div class="srw-share-row">' + (compact ? "" :
          '<span class="srw-share-label">' + escHtml(tl(metric.label)) + " <small>(" +
          escHtml(String(metric.total)) + ")</small></span>") +
          '<span class="srw-share-bar" role="img" aria-label="' + escHtml(tl(metric.label)) + '">' +
          metric.segments.map(function (seg) {
            var title = seg.name + ": " + seg.value + " (" + seg.share.toFixed(1) + "%)";
            return '<span class="srw-share-seg" style="width:' + seg.share.toFixed(2) +
              "%;background:" + seg.color + '" title="' + escHtml(title) + '">' +
              (!compact && seg.share >= 12 ? "<b>" + Math.round(seg.share) + "%</b>" : "") + "</span>";
          }).join("") + "</span></div>";
      }).join("") + "</div>";
  }

  function analysisShareLegend(model) {
    return '<ul class="srw-share-legend">' + model.roster.map(function (entry) {
      return '<li><i style="background:' + entry.color + '"></i>' + escHtml(entry.name) + "</li>";
    }).join("") + "</ul>";
  }

  function analysisShareCommentary(model) {
    var ranked = model.metrics.slice().sort(function (a, b) {
      return b.segments[0].share - a.segments[0].share;
    });
    var lines = ranked.slice(0, 2).map(function (metric) {
      return tl("{player} accounts for {share}% of the club's recorded {metric}.", {
        player: metric.segments[0].name, share: Math.round(metric.segments[0].share),
        metric: tl(metric.label)
      });
    });
    return lines;
  }

  // ---- Win share ----
  var WIN_SHARE_MIN_WITH = 3;
  var WIN_SHARE_CAUTION = 5;

  function analysisWinShare(fixtures, clubRows, userTeamId) {
    var teamKey = String(userTeamId);
    var eligible = [];
    (Array.isArray(fixtures) ? fixtures : []).forEach(function (fixture, index) {
      if (!fixture || !fixture.played) return;
      var isHome = String(fixture.homeId) === teamKey;
      var isAway = String(fixture.awayId) === teamKey;
      if (!isHome && !isAway) return;
      var homeWins = Number(fixture.homeWins);
      var awayWins = Number(fixture.awayWins);
      if (fixture.homeWins == null || fixture.awayWins == null ||
          !Number.isFinite(homeWins) || !Number.isFinite(awayWins) || homeWins === awayWins) return;
      var appeared = {};
      var any = false;
      (Array.isArray(fixture.games) ? fixture.games : []).forEach(function (game) {
        if (!game) return;
        var lines = isHome ? game.homeLines : game.awayLines;
        (Array.isArray(lines) ? lines : []).forEach(function (line) {
          if (line && line.id != null) {
            appeared[String(line.id)] = true;
            any = true;
          }
        });
      });
      if (!any) return;
      eligible.push({
        order: index, date: String(fixture.date || ""),
        won: isHome ? homeWins > awayWins : awayWins > homeWins, appeared: appeared
      });
    });
    eligible.sort(function (a, b) { return a.date.localeCompare(b.date) || a.order - b.order; });
    if (!eligible.length) return null;
    var clubWins = eligible.filter(function (entry) { return entry.won; }).length;
    var players = [];
    var alwaysPlayed = 0;
    clubRows.forEach(function (row) {
      var id = String(row.player.id);
      var first = -1;
      for (var i = 0; i < eligible.length; i++) {
        if (eligible[i].appeared[id]) { first = i; break; }
      }
      if (first < 0) return;
      var withN = 0;
      var withWins = 0;
      var withoutN = 0;
      var withoutWins = 0;
      // Only count series from the player's first recorded appearance for the club onward.
      for (var j = first; j < eligible.length; j++) {
        if (eligible[j].appeared[id]) {
          withN++;
          if (eligible[j].won) withWins++;
        } else {
          withoutN++;
          if (eligible[j].won) withoutWins++;
        }
      }
      if (withN < WIN_SHARE_MIN_WITH) return;
      if (!withoutN) {
        alwaysPlayed++;
        return;
      }
      var withRate = withWins / withN * 100;
      var withoutRate = withoutWins / withoutN * 100;
      players.push({
        row: row, name: row.player.name, withN: withN, withWins: withWins,
        withoutN: withoutN, withoutWins: withoutWins, withRate: withRate,
        withoutRate: withoutRate, delta: withRate - withoutRate,
        limited: withN < WIN_SHARE_CAUTION || withoutN < WIN_SHARE_CAUTION
      });
    });
    if (!players.length) return null;
    players.sort(function (a, b) { return b.delta - a.delta || a.name.localeCompare(b.name); });
    return {
      players: players, alwaysPlayed: alwaysPlayed, sample: eligible.length,
      clubWinRate: clubWins / eligible.length * 100
    };
  }

  function analysisWinShareTrack(delta, maxAbs) {
    var width = maxAbs > 0 ? Math.min(50, Math.abs(delta) / maxAbs * 50) : 0;
    return '<span class="srw-ws-track"><span class="srw-ws-fill ' +
      (delta >= 0 ? "srw-ws-pos" : "srw-ws-neg") + '" style="left:' +
      (delta >= 0 ? 50 : 50 - width).toFixed(1) + "%;width:" + width.toFixed(1) + '%"></span></span>';
  }

  function analysisWinShareMaxAbs(model) {
    return Math.max.apply(null, model.players.map(function (entry) { return Math.abs(entry.delta); }).concat([1]));
  }

  function analysisWinSharePreview(model) {
    var maxAbs = analysisWinShareMaxAbs(model);
    var top = model.players.slice().sort(function (a, b) {
      return Math.abs(b.delta) - Math.abs(a.delta);
    }).slice(0, 3);
    return '<div class="srw-ws-preview">' + top.map(function (entry) {
      return '<span class="srw-ws-row"><span class="srw-ws-name">' + escHtml(entry.name) + "</span>" +
        analysisWinShareTrack(entry.delta, maxAbs) + "</span>";
    }).join("") + '</div><span class="srw-insight-quadrant-axes">' +
      escHtml(tl("Series win rate with vs. without the player")) + "</span>";
  }

  function analysisWinShareTable(model) {
    var maxAbs = analysisWinShareMaxAbs(model);
    return '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr><th>' +
      escHtml(tl("Player")) + "</th><th>" + escHtml(tl("Series win rate when playing")) + "</th><th>" +
      escHtml(tl("Series win rate when not playing")) + "</th><th>" + escHtml(tl("Difference")) +
      "</th></tr></thead><tbody>" + model.players.map(function (entry) {
        return "<tr><td>" + escHtml(entry.name) + (entry.limited
          ? ' <small title="' + escHtml(tl("Small sample: interpret with caution.")) + '">*</small>' : "") +
          "</td><td>" + escHtml(Math.round(entry.withRate) + "% (" + entry.withWins + "/" + entry.withN + ")") +
          "</td><td>" + escHtml(Math.round(entry.withoutRate) + "% (" + entry.withoutWins + "/" + entry.withoutN + ")") +
          "</td><td>" + analysisWinShareTrack(entry.delta, maxAbs) + " " +
          escHtml((entry.delta > 0 ? "+" : "") + Math.round(entry.delta) + " " + tl("pts")) +
          "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  function analysisWinShareCommentary(model) {
    function sentence(entry) {
      return tl("The club wins {withRate}% of recorded series when {player} plays and {withoutRate}% when they do not ({delta} points; {withN} and {withoutN} series).", {
        player: entry.name, withRate: Math.round(entry.withRate), withoutRate: Math.round(entry.withoutRate),
        delta: (entry.delta > 0 ? "+" : "") + Math.round(entry.delta),
        withN: entry.withN, withoutN: entry.withoutN
      }) + (entry.limited ? " " + tl("Small sample: interpret with caution.") : "");
    }
    var lines = [];
    var best = model.players[0];
    var worst = model.players[model.players.length - 1];
    if (best.delta > 0) lines.push(sentence(best));
    if (worst !== best && worst.delta < 0) lines.push(sentence(worst));
    if (!lines.length) lines.push(sentence(best));
    return lines;
  }

  function analysisStatGuideHtml() {
    var rows = [
      ["Player totals", "Games", "Individual game appearances recorded for the season; may include appearances for a previous club after a transfer.", "Use as the sample size for season-wide individual-game rates."],
      ["Player totals", "Goals", "Player goals recorded in the season totals.", "Shows scoring output; totals can include previous clubs after a transfer."],
      ["Player totals", "Assists", "Player assists recorded in the season totals.", "Shows setup output; totals can include previous clubs after a transfer."],
      ["Player totals", "Saves", "Player saves recorded in the season totals.", "Shows defensive action volume; totals can include previous clubs after a transfer."],
      ["Player totals", "Shots", "Player shots recorded in the season totals.", "Provides context for scoring efficiency."],
      ["Player totals", "MVPs", "Player MVP awards recorded in the season totals.", "Shows recognition across the season; season totals may include previous clubs."],
      ["Player totals", "W/L", "The player's season wins and losses, shown together.", "Gives a compact view of recorded individual results; may include previous clubs."],
      ["Player totals", "Score", "Sum of Score values from retained player match lines.", "Useful as an overall match-line output measure, but unavailable where lines or Score values were not retained."],
      ["Individual-game rates", "Goals per Individual Game", "Season goals divided by season individual games.", "Compares scoring pace across players with different game counts; transferred players' rates cover their whole season."],
      ["Individual-game rates", "Assists per Individual Game", "Season assists divided by season individual games.", "Compares setup pace; transferred players' rates cover their whole season."],
      ["Individual-game rates", "Saves per Individual Game", "Season saves divided by season individual games.", "Compares save volume; it is not adjusted for shots faced."],
      ["Individual-game rates", "Shots per Individual Game", "Season shots divided by season individual games.", "Compares shooting volume."],
      ["Individual-game rates", "MVPs per Individual Game", "Season MVP awards divided by season individual games.", "Compares award frequency; MVP totals come from season totals, not retained per-game lines."],
      ["Individual-game rates", "Score per Recorded Individual Game", "Recorded player-line Score divided by the number of appearances with Score recorded.", "Compares available Score output; compacted or missing lines are excluded."],
      ["Per-fixture rates", "Goals per Fixture (Series)", "Goals from recorded player lines in a series divided by recorded fixtures with player data.", "Compares output per series rather than per individual game; compacted fixtures are absent."],
      ["Per-fixture rates", "Assists per Fixture (Series)", "Assists from recorded player lines divided by recorded fixtures with player data.", "Compares setup output per series; compacted fixtures are absent."],
      ["Per-fixture rates", "Saves per Fixture (Series)", "Saves from recorded player lines divided by recorded fixtures with player data.", "Compares saves per series; it is not adjusted for shots faced."],
      ["Per-fixture rates", "Shots per Fixture (Series)", "Shots from recorded player lines divided by recorded fixtures with player data.", "Compares shooting volume per series."],
      ["Per-fixture rates", "MVPs per Fixture (Series)", "Recorded fixture MVP awards divided by fixtures where MVP data is known.", "Compares award frequency per series."],
      ["Per-fixture rates", "Wins per Fixture (Series)", "Recorded player wins divided by fixtures with a known series result and player line.", "Shows results in fixtures where the player appeared; missing or tied results are excluded."],
      ["Per-fixture rates", "Losses per Fixture (Series)", "Recorded player losses divided by fixtures with a known series result and player line.", "Shows results in fixtures where the player appeared; missing or tied results are excluded."],
      ["Per-fixture rates", "Score per Fixture with Recorded Lines", "Player Score divided by fixtures with at least one retained Score line.", "Compares Score per series while making the recorded-line sample explicit."],
      ["Derived player metrics", "Goal Participation% (Recorded Fixtures)", "(Player goals + assists) divided by team goals, using only the same fixtures with complete retained player lines.", "Shows the player's share of their current club's goals in the recorded sample. Coverage is shown beside the value; it is not a full-season rate when fixtures are missing."],
      ["Derived player metrics", "Shot Conversion%", "Player goals divided by player shots, using the available player totals or recorded filtered lines.", "Shows how often shots become goals; useful alongside shots per game to distinguish volume from finishing."],
      ["Derived player metrics", "Rating vs. Production", "Compares each player's production per individual game (Score, or goals + assists when Score is unavailable) with the typical production for players of the same rating, using a straight-line fit across the displayed group.", "Highlights players who produce more or less than their rating suggests. Only players with a known rating and at least 3 recorded games are included, and it describes the displayed group rather than predicting results."],
      ["Derived player metrics", "Contribution Share", "A player's share of the club's recorded goals, assists, saves or shots, using season totals for the current roster.", "Shows who carries each part of the team's output; totals can include previous clubs after a transfer."],
      ["Derived player metrics", "Win Share", "The club's recorded series win rate when a player appears compared with series they did not appear in, counted from the player's first recorded appearance for the club.", "Shows how results differ with and without a player. It is an association, not proof of impact, and small samples are flagged."],
      ["Derived player metrics", "Saves per Goal Allowed (SVPGA)", "Player saves divided by goals conceded by the player's current club in the matching fixture scope.", "Relates a player's saves to team goals allowed. It is not a player-only conceded-goal stat, and transferred players' season saves may cover more than their current club."],
      ["Player finances", "Weekly wage", "The player's current weekly wage.", "Compares current payroll cost; it is not a season average."],
      ["Player finances", "Market value", "The game's estimated player market value, when known.", "Provides a valuation comparison; it is not a transfer fee or asking price."],
      ["Club and region", "Team Fixtures / Fixture Sample", "Number of played fixtures with recorded series results in the selected scope.", "Shows how much result data supports the team metrics."],
      ["Club and region", "Series Record", "Team wins and losses across fixtures with a recorded winner.", "Summarizes series outcomes; ties or missing results are not classified."],
      ["Club and region", "Team Wins / Team Losses", "Count of fixtures won or lost by the team.", "Shows outcome totals in the recorded sample."],
      ["Club and region", "Win Rate", "Team wins divided by fixtures with a recorded winner.", "Compares results across teams with different fixture counts."],
      ["Club and region", "Goals For per Fixture", "Team goals scored divided by played fixtures in scope.", "Compares scoring output per series."],
      ["Club and region", "Goals Against per Fixture", "Team goals conceded divided by played fixtures in scope.", "Compares goals allowed per series; lower is generally better."],
      ["Club and region", "Goals For per Individual Game", "Team goals scored divided by the individual games recorded in those fixtures.", "Compares scoring output per individual game."],
      ["Club and region", "Goals Against per Individual Game", "Team goals conceded divided by the individual games recorded in those fixtures.", "Compares goals allowed per individual game."],
      ["Club and region", "Goal Difference per Fixture", "(Team goals for - goals against) divided by played fixtures.", "Summarizes average series goal margin; positive is favorable."],
      ["Club and region", "Players with Data", "Number of current-roster players with recorded games in the selected scope.", "Indicates the size of the player sample behind squad averages."],
      ["Club and region", "Player Games", "Sum of individual player game appearances in the selected scope.", "Shows the player-appearance sample behind team or region player averages."],
      ["Club and region", "Player Goals / Assists / Saves / Shots / MVPs per Individual Game", "The squad or region total for that player stat divided by recorded player games.", "Compares average player output; compacted fixtures and absent player lines are not included."],
      ["Club form", "Last 5 Fixtures", "The latest five recorded series with a known winner, ordered oldest to newest.", "Quickly shows recent results; ties and fixtures without a recorded series winner are excluded."]
    ];
    return '<details class="srw-analysis-details" data-srw-analysis-details="stats-guide"' +
      (analysisDetailsOpen["stats-guide"] ? " open" : "") + "><summary>" +
      escHtml(tl("Analysis Stats Guide")) +
      '</summary><section class="srw-analysis-section"><h2>' +
      escHtml(tl("Analysis Stats Guide")) + '</h2><div class="srw-analysis-table-wrap">' +
      '<table class="srw-analysis-table srw-stat-guide-table"><thead><tr><th>' + escHtml(tl("Category")) +
      "</th><th>" + escHtml(tl("Stat")) + "</th><th>" +
      escHtml(tl("What it means")) + "</th><th>" +
      escHtml(tl("How it is useful")) +
      "</th></tr></thead><tbody>" + rows.map(function (row) {
        return "<tr><td>" + escHtml(tl(row[0])) + "</td><td>" +
          escHtml(tl(row[1])) + "</td><td>" + escHtml(tl(row[2])) +
          "</td><td>" + escHtml(tl(row[3])) + "</td></tr>";
      }).join("") + "</tbody></table></div></section></details>";
  }

  function analysisFilteredPlayerRows(career, data, filters) {
    var rowsByPlayer = {};
    data.players.forEach(function (playerRow) {
      rowsByPlayer[String(playerRow.player.id)] = [];
    });
    analysisFixtures(career).forEach(function (entry) {
      var fixture = entry.fixture;
      if (!fixture || !fixture.played) return;
      var fixtureKey = analysisFixtureKey(entry);
      var month = analysisFixtureMonth(fixture);
      if (filters.fixtureId !== "all" && fixtureKey !== String(filters.fixtureId)) return;
      if (filters.month !== "all" && month !== filters.month) return;
      if (filters.opponentId !== "all" &&
          String(fixture.homeId) !== String(filters.opponentId) &&
          String(fixture.awayId) !== String(filters.opponentId)) return;
      var fixtureRows = {};
      (Array.isArray(fixture.games) ? fixture.games : []).forEach(function (game) {
        if (!game) return;
        [game.homeLines, game.awayLines].forEach(function (side, sideIndex) {
          (Array.isArray(side) ? side : []).forEach(function (line) {
            if (!line || line.id == null) return;
            var playerId = String(line.id);
            var playerRow = data.playerById[playerId];
            if (!playerRow) return;
            var teamId = sideIndex === 0 ? fixture.homeId : fixture.awayId;
            if (!data.teamIds[String(teamId)]) return;
            var opponentId = String(teamId) === String(fixture.homeId)
              ? fixture.awayId : fixture.homeId;
            if (filters.opponentId !== "all" &&
                String(opponentId) !== String(filters.opponentId)) return;
            if (!fixtureRows[playerId]) {
              fixtureRows[playerId] = {
                player: playerRow.player, team: playerRow.team, teamId: teamId,
                opponentId: opponentId, date: fixture.date || "", month: month || "",
                fixtureId: fixtureKey, season: entry.season,
                goals: 0, assists: 0, saves: 0, shots: 0,
                points: 0, pointAppearances: 0, mvps: 0, wins: 0, losses: 0, games: 0,
                goalStatsRecorded: false,
                scorerIds: fixture.scorerIds,
                assistIds: fixture.assistIds,
                mvpRecorded: fixture.mvpId != null, resultRecorded: false
              };
            }
            var row = fixtureRows[playerId];
            if (line.goals != null || line.assists != null) row.goalStatsRecorded = true;
            row.goals += analysisNumber(line.goals);
            row.assists += analysisNumber(line.assists);
            row.saves += analysisNumber(line.saves);
            row.shots += analysisNumber(line.shots);
            row.games++;
            if (line.points != null && Number.isFinite(Number(line.points))) {
              row.points += Number(line.points);
              row.pointAppearances++;
            }
          });
        });
      });
      Object.keys(fixtureRows).forEach(function (playerId) {
        var row = fixtureRows[playerId];
        if (String(fixture.mvpId) === playerId) row.mvps = 1;
        var homeWins = analysisNumber(fixture.homeWins);
        var awayWins = analysisNumber(fixture.awayWins);
        if (homeWins !== awayWins) {
          row.resultRecorded = true;
          var playerWon = String(row.teamId) === String(fixture.homeId)
            ? homeWins > awayWins : awayWins > homeWins;
          row[playerWon ? "wins" : "losses"] = 1;
        }
        rowsByPlayer[playerId].push(row);
      });
    });
    Object.keys(rowsByPlayer).forEach(function (playerId) {
      rowsByPlayer[playerId].sort(function (a, b) {
        return String(a.date).localeCompare(String(b.date)) ||
          String(a.fixtureId).localeCompare(String(b.fixtureId));
      });
    });
    return rowsByPlayer;
  }

  function analysisPlayerFixtureStats(matches) {
    var stats = {
      fixtures: 0, pointFixtures: 0, mvpFixtures: 0, resultFixtures: 0,
      goals: 0, assists: 0, saves: 0,
      shots: 0, mvps: 0, wins: 0, losses: 0, points: 0
    };
    matches.forEach(function (match) {
      stats.fixtures++;
      ["goals", "assists", "saves", "shots", "mvps", "wins", "losses"].forEach(function (key) {
        stats[key] += analysisNumber(match[key]);
      });
      if (match.mvpRecorded) stats.mvpFixtures++;
      if (match.resultRecorded) stats.resultFixtures++;
      if (match.pointAppearances) {
        stats.points += analysisNumber(match.points);
        stats.pointFixtures++;
      }
    });
    return stats;
  }

  function analysisGroupPlayerRows(rowsByPlayer, period, teamById) {
    var grouped = {};
    Object.keys(rowsByPlayer).forEach(function (playerId) {
      grouped[playerId] = [];
      var groups = {};
      rowsByPlayer[playerId].forEach(function (row) {
        var key = period === "monthly" ? row.month || row.date : row.fixtureId;
        if (!groups[key]) {
          groups[key] = Object.assign({}, row, {
            date: period === "monthly" ? key : row.date,
            goals: 0, assists: 0, saves: 0, shots: 0, points: 0,
            pointAppearances: 0, pointFixtures: 0, mvps: 0, wins: 0, losses: 0, games: 0,
            fixtures: 0
          });
        }
        var group = groups[key];
        ["goals", "assists", "saves", "shots", "points", "pointAppearances",
          "mvps", "wins", "losses", "games"].forEach(function (metric) {
          group[metric] += row[metric];
        });
        if (row.pointAppearances) group.pointFixtures++;
        group.fixtures++;
      });
      grouped[playerId] = Object.keys(groups).map(function (key) {
        var row = groups[key];
        row.opponent = row.opponentId != null && teamById[String(row.opponentId)]
          ? teamById[String(row.opponentId)].name : "";
        return row;
      }).sort(function (a, b) {
        return String(a.date).localeCompare(String(b.date)) ||
          String(a.fixtureId).localeCompare(String(b.fixtureId));
      });
    });
    return grouped;
  }

  function analysisScatterChart(players, xMetric, yMetric, userTeamId, chartTitle, options) {
    chartTitle = chartTitle || "Player Quadrant Comparison";
    options = options || {};
    var points = players.map(function (row) {
      return {
        row: row,
        x: analysisMetricValue(row, xMetric),
        y: analysisMetricValue(row, yMetric)
      };
    }).filter(function (point) {
      return point.x != null && point.y != null &&
        Number.isFinite(point.x) && Number.isFinite(point.y);
    });
    if (!points.length) {
      analysisScatterSelectedPlayerId = null;
      return '<section class="srw-analysis-chart"><h2>' + escHtml(tl(chartTitle)) +
        '</h2><p class="srw-chart-caption">' +
        escHtml(tl("No players have enough recorded data for these axes.")) + "</p></section>";
    }
    var selectedPoint = points.find(function (point) {
      return String(point.row.player.id) === String(analysisScatterSelectedPlayerId);
    });
    if (!selectedPoint) analysisScatterSelectedPlayerId = null;
    var width = 660;
    var height = 390;
    var left = 58;
    var right = 22;
    var top = 26;
    var bottom = 54;
    var plotWidth = width - left - right;
    var plotHeight = height - top - bottom;
    var maxX = Math.max.apply(null, points.map(function (point) { return point.x; }).concat([1]));
    var maxY = Math.max.apply(null, points.map(function (point) { return point.y; }).concat([1]));
    var xValues = points.map(function (point) { return point.x; }).sort(function (a, b) { return a - b; });
    var yValues = points.map(function (point) { return point.y; }).sort(function (a, b) { return a - b; });
    var midX = analysisMedian(xValues);
    var midY = analysisMedian(yValues);
    var xMid = left + midX / maxX * plotWidth;
    var yMid = top + plotHeight - midY / maxY * plotHeight;
    var grid = [0.25, 0.5, 0.75].map(function (fraction) {
      var x = left + fraction * plotWidth;
      var y = top + fraction * plotHeight;
      return '<line class="srw-scatter-grid" x1="' + x.toFixed(1) + '" y1="' + top +
        '" x2="' + x.toFixed(1) + '" y2="' + (height - bottom) +
        '"></line><line class="srw-scatter-grid" x1="' + left + '" y1="' +
        y.toFixed(1) + '" x2="' + (width - right) + '" y2="' + y.toFixed(1) +
        '"></line>';
    }).join("");
    var ticks = [0, 0.5, 1].map(function (fraction) {
      var x = left + fraction * plotWidth;
      var y = top + plotHeight - fraction * plotHeight;
      return '<text class="srw-scatter-tick" x="' + x.toFixed(1) + '" y="' +
        (height - bottom + 18) + '" text-anchor="middle">' +
        escHtml(analysisMetricDisplayValue(xMetric, maxX * fraction)) + '</text><text class="srw-scatter-tick" x="' +
        (left - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' +
        escHtml(analysisMetricDisplayValue(yMetric, maxY * fraction)) + "</text>";
    }).join("");
    function quadrantLabel(xDirection, yDirection, x, y, anchor) {
      var xLabel = tl(xDirection + " {metric}", {
        metric: tl(analysisMetricLabel(xMetric))
      });
      var yLabel = tl(yDirection + " {metric}", {
        metric: tl(analysisMetricLabel(yMetric))
      });
      return '<text class="srw-scatter-quadrant" x="' + x + '" y="' + y +
        '" text-anchor="' + anchor + '"><tspan x="' + x + '">' +
        escHtml(xLabel) + '</tspan><tspan x="' + x + '" dy="12">' +
        escHtml(yLabel) + "</tspan></text>";
    }
    var leftQuadrantX = left + 8;
    var rightQuadrantX = width - right - 8;
    var quadrants = quadrantLabel("Low", "High", leftQuadrantX, top + 14, "start") +
      quadrantLabel("High", "High", rightQuadrantX, top + 14, "end") +
      quadrantLabel("Low", "Low", leftQuadrantX, height - bottom - 24, "start") +
      quadrantLabel("High", "Low", rightQuadrantX, height - bottom - 24, "end");
    var dots = points.slice().sort(function (a, b) {
      var aIsUserClub = a.row.team && String(a.row.team.id) === String(userTeamId);
      var bIsUserClub = b.row.team && String(b.row.team.id) === String(userTeamId);
      return Number(aIsUserClub) - Number(bIsUserClub);
    }).map(function (point) {
      var x = left + point.x / maxX * plotWidth;
      var y = top + plotHeight - point.y / maxY * plotHeight;
      var isSelected = selectedPoint &&
        String(point.row.player.id) === String(selectedPoint.row.player.id);
      var isUserClub = point.row.team &&
        String(point.row.team.id) === String(userTeamId);
      var details = point.row.player.name + " — " +
        (point.row.team ? point.row.team.name : tl("Unknown")) + ": " +
        tl(analysisMetricLabel(xMetric)) + " " +
        analysisMetricDisplayValue(xMetric, point.x, point.row) + ", " +
        tl(analysisMetricLabel(yMetric)) + " " +
        analysisMetricDisplayValue(yMetric, point.y, point.row);
      if (options.includeSeasonSample) {
        details += ", " + tl("Player-season sample: {games} individual games and {shots} shots.", {
          games: analysisNumber(point.row.games),
          shots: analysisNumber(point.row.shots)
        });
      }
      var className = "srw-scatter-dot " +
        (isUserClub ? "srw-scatter-dot-user" : "srw-scatter-dot-other") +
        (isSelected ? " srw-scatter-dot-selected" : "");
      return '<circle class="' + className + '" cx="' + x.toFixed(1) + '" cy="' +
        y.toFixed(1) + '" r="5" role="button" tabindex="0" aria-pressed="' +
        (isSelected ? "true" : "false") + '" aria-label="' + escHtml(details) +
        '" data-srw-scatter-player-id="' + escHtml(point.row.player.id) +
        '"><title>' + escHtml(details) + "</title></circle>";
    }).join("");
    var selection = selectedPoint
      ? '<section class="srw-scatter-selection" aria-live="polite"><div><span>' +
        escHtml(tl("Selected player")) + '</span><strong>' +
        escHtml(selectedPoint.row.player.name) + '</strong><small>' +
        escHtml(selectedPoint.row.team ? selectedPoint.row.team.name : tl("Unknown")) +
        '</small></div><div><span>' + escHtml(tl(analysisMetricLabel(xMetric))) +
        '</span><strong>' + escHtml(analysisMetricDisplayValue(
          xMetric, selectedPoint.x, selectedPoint.row
        )) +
        '</strong></div><div><span>' + escHtml(tl(analysisMetricLabel(yMetric))) +
        '</span><strong>' + escHtml(analysisMetricDisplayValue(
          yMetric, selectedPoint.y, selectedPoint.row
        )) +
        '</strong></div>' +
        (options.additionalMetrics || []).map(function (metric) {
          var value = analysisMetricValue(selectedPoint.row, metric.key);
          return value == null ? "" : '<div><span>' + escHtml(tl(metric.label)) +
            '</span><strong>' + escHtml(analysisMetricDisplayValue(
              metric.key, value, selectedPoint.row
            )) + "</strong></div>";
        }).join("") +
        (options.includeSeasonSample
          ? '<p class="srw-scatter-sample">' + escHtml(tl(
            "Player-season sample: {games} individual games and {shots} shots.", {
              games: analysisNumber(selectedPoint.row.games),
              shots: analysisNumber(selectedPoint.row.shots)
            }
          )) + "</p>" : "") +
        '<button type="button" class="srw-scatter-clear" data-srw-scatter-clear>' +
        escHtml(tl("Clear selection")) + "</button></section>"
      : '<p class="srw-chart-caption">' +
        escHtml(tl("Click a player dot to highlight it and show its details.")) + "</p>";
    return '<section class="srw-analysis-chart"><h2>' + escHtml(tl(chartTitle)) +
      '</h2><p class="srw-chart-caption">' +
      escHtml(tl("Each dot represents a player. The guide lines divide the group into higher and lower values for the selected stats.")) +
      '</p><svg class="srw-scatter-chart" viewBox="0 0 ' + width + " " + height +
      '" role="img" aria-label="' + escHtml(tl(chartTitle)) +
      '">' + grid + ticks + quadrants + '<line class="srw-scatter-axis" x1="' +
      xMid.toFixed(1) + '" y1="' + top +
      '" x2="' + xMid.toFixed(1) + '" y2="' + (height - bottom) +
      '"></line><line class="srw-scatter-axis" x1="' + left + '" y1="' +
      yMid.toFixed(1) + '" x2="' + (width - right) + '" y2="' + yMid.toFixed(1) +
      '"></line>' + dots +
      '<text class="srw-scatter-label" x="' + (left + plotWidth / 2) + '" y="' +
      (height - 12) + '" text-anchor="middle">' + escHtml(tl(analysisMetricLabel(xMetric))) +
      '</text><text class="srw-scatter-label" transform="translate(16 ' +
      (top + plotHeight / 2) + ') rotate(-90)" text-anchor="middle">' +
      escHtml(tl(analysisMetricLabel(yMetric))) +
      '</text></svg><div class="srw-scatter-legend"><span><i class="srw-scatter-dot-user"></i>' +
      escHtml(tl("Your club")) + '</span><span><i class="srw-scatter-dot-other"></i>' +
      escHtml(tl("Other clubs")) + "</span></div>" + selection + "</section>";
  }

  function analysisClubAttackDefensePoints(teams, records, teamGameStats, userTeamId) {
    return teams.map(function (team) {
      var id = String(team.id);
      var record = records[id];
      var stats = teamGameStats[id];
      if (!record || !record.fixtures || !stats || !stats.games) return null;
      return {
        team: team,
        goalsFor: stats.goalsFor / stats.games,
        goalsAgainst: stats.goalsAgainst / stats.games,
        fixtures: stats.fixtures,
        wins: record.wins,
        losses: record.losses,
        isUserClub: String(team.id) === String(userTeamId)
      };
    }).filter(function (point) {
      return point && Number.isFinite(point.goalsFor) &&
        Number.isFinite(point.goalsAgainst);
    });
  }

  function analysisClubAttackDefenseChart(points, compact) {
    if (!points || points.length < 2) {
      analysisScatterSelectedClubId = null;
      return "";
    }
    var selectedPoint = points.find(function (point) {
      return String(point.team.id) === String(analysisScatterSelectedClubId);
    });
    if (!selectedPoint) analysisScatterSelectedClubId = null;
    var width = compact ? 360 : 720;
    var height = compact ? 190 : 410;
    var left = compact ? 28 : 72;
    var right = compact ? 12 : 24;
    var top = compact ? 12 : 28;
    var bottom = compact ? 22 : 58;
    var plotWidth = width - left - right;
    var plotHeight = height - top - bottom;
    var maxX = Math.max.apply(null, points.map(function (point) {
      return point.goalsFor;
    }).concat([1]));
    var maxY = Math.max.apply(null, points.map(function (point) {
      return point.goalsAgainst;
    }).concat([1]));
    var xValues = points.map(function (point) { return point.goalsFor; })
      .sort(function (a, b) { return a - b; });
    var yValues = points.map(function (point) { return point.goalsAgainst; })
      .sort(function (a, b) { return a - b; });
    var midX = left + analysisMedian(xValues) / maxX * plotWidth;
    var midY = top + plotHeight - analysisMedian(yValues) / maxY * plotHeight;
    var grid = [0.25, 0.5, 0.75].map(function (fraction) {
      var x = left + fraction * plotWidth;
      var y = top + fraction * plotHeight;
      return '<line class="srw-scatter-grid" x1="' + x.toFixed(1) + '" y1="' + top +
        '" x2="' + x.toFixed(1) + '" y2="' + (height - bottom) +
        '"></line><line class="srw-scatter-grid" x1="' + left + '" y1="' +
        y.toFixed(1) + '" x2="' + (width - right) + '" y2="' + y.toFixed(1) +
        '"></line>';
    }).join("");
    var ticks = compact ? "" : [0, 0.5, 1].map(function (fraction) {
      var x = left + fraction * plotWidth;
      var y = top + plotHeight - fraction * plotHeight;
      return '<text class="srw-scatter-tick" x="' + x.toFixed(1) + '" y="' +
        (height - bottom + 18) + '" text-anchor="middle">' +
        escHtml(analysisRate(maxX * fraction, 1)) + '</text><text class="srw-scatter-tick" x="' +
        (left - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' +
        escHtml(analysisRate(maxY * fraction, 1)) + "</text>";
    }).join("");
    var positionedPoints = points.map(function (point) {
      return {
        point: point,
        x: left + point.goalsFor / maxX * plotWidth,
        y: top + plotHeight - point.goalsAgainst / maxY * plotHeight
      };
    });
    var collisionDistance = compact ? 14 : 18;
    var collisionGroups = [];
    positionedPoints.forEach(function (position) {
      var group = collisionGroups.find(function (candidate) {
        var dx = candidate[0].x - position.x;
        var dy = candidate[0].y - position.y;
        return Math.sqrt(dx * dx + dy * dy) < collisionDistance;
      });
      if (group) group.push(position);
      else collisionGroups.push([position]);
    });
    collisionGroups.forEach(function (group) {
      if (group.length < 2) return;
      var centerX = group.reduce(function (sum, position) {
        return sum + position.x;
      }, 0) / group.length;
      var centerY = group.reduce(function (sum, position) {
        return sum + position.y;
      }, 0) / group.length;
      var hasUserClub = group.some(function (position) {
        return position.point.isUserClub;
      });
      var offsetPoints = group.filter(function (position) {
        return !hasUserClub || !position.point.isUserClub;
      });
      var offsetRadius = compact ? 8 : 11;
      var markerRadius = (compact ? 5 : 7) + 2;
      offsetPoints.forEach(function (position, index) {
        var angle = -Math.PI / 2 + 2 * Math.PI * index / offsetPoints.length;
        position.x = Math.max(left + markerRadius, Math.min(
          width - right - markerRadius,
          centerX + Math.cos(angle) * offsetRadius
        ));
        position.y = Math.max(top + markerRadius, Math.min(
          height - bottom - markerRadius,
          centerY + Math.sin(angle) * offsetRadius
        ));
      });
    });
    var dots = positionedPoints.sort(function (a, b) {
      return Number(a.point.isUserClub) - Number(b.point.isUserClub);
    }).map(function (position) {
      var point = position.point;
      var isSelected = selectedPoint &&
        String(point.team.id) === String(selectedPoint.team.id);
      var details = tl("{club}: {forRate} goals for and {againstRate} goals against per individual game; {record} across {fixtures} recorded fixtures.", {
        club: point.team.name,
        forRate: analysisRate(point.goalsFor, 1),
        againstRate: analysisRate(point.goalsAgainst, 1),
        record: tl("{wins}-{losses}", { wins: point.wins, losses: point.losses }),
        fixtures: point.fixtures
      });
      var interactiveAttributes = compact ? "" :
        ' role="button" tabindex="0" aria-pressed="' + (isSelected ? "true" : "false") +
        '" aria-label="' + escHtml(details) + '" data-srw-club-scatter-id="' +
        escHtml(point.team.id) + '"';
      return '<circle class="srw-club-scatter-dot ' +
        (point.isUserClub ? "srw-club-scatter-dot-user" : "srw-club-scatter-dot-other") +
        (isSelected ? " srw-club-scatter-dot-selected" : "") +
        '" cx="' + position.x.toFixed(1) + '" cy="' + position.y.toFixed(1) +
        '" r="' + (compact ? "5" : "7") + '"' + interactiveAttributes + '><title>' +
        escHtml(details) + "</title></circle>";
    }).join("");
    var axisLabels = compact ? "" :
      '<text class="srw-scatter-label" x="' + (left + plotWidth / 2) +
      '" y="' + (height - 12) + '" text-anchor="middle">' +
      escHtml(tl("Goals For per Individual Game")) +
      '</text><text class="srw-scatter-label" transform="translate(18 ' +
      (top + plotHeight / 2) + ') rotate(-90)" text-anchor="middle">' +
      escHtml(tl("Goals Against per Individual Game")) + "</text>";
    function quadrantLabel(xDirection, yDirection, x, y, anchor) {
      var xLabel = tl(xDirection + " {metric}", {
        metric: tl("Goals For per Individual Game")
      });
      var yLabel = tl(yDirection + " {metric}", {
        metric: tl("Goals Against per Individual Game")
      });
      return '<text class="srw-scatter-quadrant" x="' + x + '" y="' + y +
        '" text-anchor="' + anchor + '"><tspan x="' + x + '">' +
        escHtml(xLabel) + '</tspan><tspan x="' + x + '" dy="12">' +
        escHtml(yLabel) + "</tspan></text>";
    }
    var quadrantLabels = compact ? "" :
      quadrantLabel("Low", "High", left + 8, top + 14, "start") +
      quadrantLabel("High", "High", width - right - 8, top + 14, "end") +
      quadrantLabel("Low", "Low", left + 8, height - bottom - 24, "start") +
      quadrantLabel("High", "Low", width - right - 8, height - bottom - 24, "end");
    var svg = '<svg class="srw-scatter-chart srw-club-attack-defense-chart" viewBox="0 0 ' +
      width + " " + height + '" role="img" aria-label="' +
      escHtml(tl("Club Attack vs Defense")) + '">' + grid + ticks +
      quadrantLabels +
      '<line class="srw-scatter-axis" x1="' + midX.toFixed(1) +
      '" y1="' + top + '" x2="' + midX.toFixed(1) + '" y2="' +
      (height - bottom) + '"></line><line class="srw-scatter-axis" x1="' +
      left + '" y1="' + midY.toFixed(1) + '" x2="' + (width - right) +
      '" y2="' + midY.toFixed(1) + '"></line>' + dots + axisLabels + "</svg>";
    if (compact) {
      return '<div class="srw-club-attack-defense-preview">' + svg +
        '<span class="srw-insight-quadrant-axes">' +
        escHtml(tl("Goals For per Individual Game")) + " × " +
        escHtml(tl("Goals Against per Individual Game")) +
        '</span><span class="srw-insight-preview-legend"><span><i class="srw-club-scatter-dot-user"></i>' +
        escHtml(tl("Your club")) + '</span><span><i class="srw-club-scatter-dot-other"></i>' +
        escHtml(tl("Other clubs")) + "</span></span></div>";
    }
    var selection = selectedPoint
        ? '<section class="srw-scatter-selection srw-club-scatter-selection" aria-live="polite"><div><span>' +
          escHtml(tl("Selected club")) + '</span><strong>' +
          escHtml(selectedPoint.team.name) + '</strong></div><div><span>' +
          escHtml(tl("Goals For per Individual Game")) + '</span><strong>' +
          escHtml(analysisRate(selectedPoint.goalsFor, 1)) + '</strong></div><div><span>' +
          escHtml(tl("Goals Against per Individual Game")) + '</span><strong>' +
          escHtml(analysisRate(selectedPoint.goalsAgainst, 1)) + '</strong></div><div><span>' +
          escHtml(tl("Record")) + '</span><strong>' +
          escHtml(tl("{wins}-{losses}", {
            wins: selectedPoint.wins, losses: selectedPoint.losses
          })) + '</strong></div><div><span>' +
          escHtml(tl("Recorded Fixtures")) + '</span><strong>' +
          escHtml(selectedPoint.fixtures) + '</strong></div>' +
          '<button type="button" class="srw-scatter-clear" data-srw-club-scatter-clear>' +
          escHtml(tl("Clear selection")) + "</button></section>"
        : '<p class="srw-chart-caption">' +
          escHtml(tl("Click a club dot to highlight it and show its details.")) + "</p>";
    return '<section class="srw-analysis-chart"><h2>' +
      escHtml(tl("Club Attack vs Defense")) + '</h2><p class="srw-chart-caption">' +
      escHtml(tl("Each dot is an accessible club with complete team goals and individual-game counts. Guide lines split the displayed clubs at the median; the blue dot is your club. Overlapping dots are separated slightly; tooltips show exact rates.")) +
      "</p>" + svg + '<div class="srw-scatter-legend srw-club-scatter-legend"><span><i class="srw-club-scatter-dot-user"></i>' +
      escHtml(tl("Your club")) + '</span><span><i class="srw-club-scatter-dot-other"></i>' +
        escHtml(tl("Other clubs")) + "</span></div>" + selection + "</section>";
  }

  function analysisMetricAverage(row, key) {
    return row && row.games ? analysisNumber(row[key]) / row.games : 0;
  }

  function analysisPairedBarsContent(firstLabel, secondLabel, rows) {
    return '<div class="srw-chart-legend"><span><i class="srw-chart-first"></i>' +
      escHtml(firstLabel) + '</span><span><i class="srw-chart-second"></i>' +
      escHtml(secondLabel) + "</span></div>" +
      rows.map(function (row) {
        var maximum = Math.max(
          row.signed ? Math.abs(row.first) : row.first,
          row.signed ? Math.abs(row.second) : row.second,
          1
        );
        var firstValue = analysisRate(row.first, 1) + (row.suffix || "");
        var secondValue = analysisRate(row.second, 1) + (row.suffix || "");
        var firstWidth = Math.round((row.signed ? Math.abs(row.first) : row.first) / maximum * 100);
        var secondWidth = Math.round((row.signed ? Math.abs(row.second) : row.second) / maximum * 100);
        var firstClass = "srw-chart-first" +
          (row.signed && row.first < 0 ? " srw-chart-negative" : "");
        var secondClass = "srw-chart-second" +
          (row.signed && row.second < 0 ? " srw-chart-negative" : "");
        var firstSample = row.firstSample == null ? "" : " · n=" + row.firstSample;
        var secondSample = row.secondSample == null ? "" : " · n=" + row.secondSample;
        return '<div class="srw-pair-row" title="' + escHtml(tl(row.label) + " · " +
          firstLabel + ": " + firstValue + firstSample + " · " +
          secondLabel + ": " + secondValue + secondSample) +
          '"><b>' + escHtml(tl(row.label)) +
          '</b><div class="srw-pair-values"><span title="' + escHtml(firstLabel + ": " + firstValue + firstSample) +
          '"><i class="' + firstClass + '" style="width:' +
          Math.max(row.first ? 2 : 0, firstWidth) + '%"></i><em>' +
          escHtml(firstValue) + '</em></span><span title="' + escHtml(secondLabel + ": " + secondValue + secondSample) +
          '"><i class="' + secondClass + '" style="width:' +
          Math.max(row.second ? 2 : 0, secondWidth) + '%"></i><em>' +
          escHtml(secondValue) + "</em></span></div></div>";
      }).join("");
  }

  function analysisRadarContent(firstLabel, secondLabel, rows) {
    var values = rows.map(function (row) {
      return {
        label: tl(row.label),
        first: row.first,
        second: row.second,
        suffix: row.suffix || "",
        firstSample: row.firstSample,
        secondSample: row.secondSample,
        signed: !!row.signed,
        max: row.scaleMax || Math.max(row.first, row.second)
      };
    });
    var centerX = 390;
    var centerY = 300;
    var radius = 184;
    function point(index, scale) {
      var angle = -Math.PI / 2 + index * Math.PI * 2 / values.length;
      return {
        x: centerX + Math.cos(angle) * radius * scale,
        y: centerY + Math.sin(angle) * radius * scale
      };
    }
    function valueScale(item, value) {
      if (item.signed) {
        var maximumMagnitude = Math.max(Math.abs(item.first), Math.abs(item.second), 1);
        return 0.5 + value / (2 * maximumMagnitude);
      }
      return item.max ? value / item.max : 0;
    }
    function polygon(which) {
      return values.map(function (item, index) {
        var scale = valueScale(item, item[which]);
        var coordinate = point(index, scale);
        return coordinate.x.toFixed(1) + "," + coordinate.y.toFixed(1);
      }).join(" ");
    }
    var grid = [0.2, 0.4, 0.6, 0.8, 1].map(function (scale) {
      return '<polygon class="srw-radar-grid" points="' + values.map(function (_item, index) {
        var coordinate = point(index, scale);
        return coordinate.x.toFixed(1) + "," + coordinate.y.toFixed(1);
      }).join(" ") + '"></polygon>';
    }).join("");
    var signedZeroMarks = values.map(function (item, index) {
      if (!item.signed) return "";
      var inner = point(index, 0.47);
      var outer = point(index, 0.53);
      return '<line class="srw-radar-axis" x1="' + inner.x.toFixed(1) +
        '" y1="' + inner.y.toFixed(1) + '" x2="' + outer.x.toFixed(1) +
        '" y2="' + outer.y.toFixed(1) + '" stroke-dasharray="2 2"><title>' +
        escHtml(tl("Zero goal difference")) + "</title></line>";
    }).join("");
    var axes = values.map(function (item, index) {
      var end = point(index, 1);
      return '<line class="srw-radar-axis" x1="' + centerX + '" y1="' + centerY +
        '" x2="' + end.x.toFixed(1) + '" y2="' + end.y.toFixed(1) +
        '"></line>';
    }).join("");
    var markers = values.map(function (item, index) {
      return ["first", "second"].map(function (which) {
        var coordinate = point(index, valueScale(item, item[which]));
        var seriesLabel = which === "first" ? firstLabel : secondLabel;
        var value = analysisRate(item[which], 1) + (item.suffix || "");
        var sample = item[which + "Sample"];
        var title = seriesLabel + " · " + item.label + ": " + value +
          (sample == null ? "" : " · n=" + sample);
        if (which === "second") {
          return '<rect class="srw-radar-point-second" x="' +
            (coordinate.x - 4.5).toFixed(1) + '" y="' +
            (coordinate.y - 4.5).toFixed(1) +
            '" width="9" height="9"><title>' + escHtml(title) + "</title></rect>";
        }
        return '<circle class="srw-radar-point-' + which + '" cx="' +
          coordinate.x.toFixed(1) + '" cy="' + coordinate.y.toFixed(1) +
          '" r="5"><title>' + escHtml(title) + "</title></circle>";
      }).join("");
    }).join("");
    var valueLabels = values.map(function (item, index) {
      var label = point(index, 1.3);
      var anchor = label.x < centerX - 5 ? "end"
        : label.x > centerX + 5 ? "start" : "middle";
      var firstValue = analysisRate(item.first, 1) + (item.suffix || "");
      var secondValue = analysisRate(item.second, 1) + (item.suffix || "");
      var firstTitle = firstLabel + " · " + item.label + ": " + firstValue +
        (item.firstSample == null ? "" : " · n=" + item.firstSample);
      var secondTitle = secondLabel + " · " + item.label + ": " + secondValue +
        (item.secondSample == null ? "" : " · n=" + item.secondSample);
      return '<text class="srw-radar-value srw-radar-value-first" x="' +
        label.x.toFixed(1) + '" y="' + (label.y - 5).toFixed(1) +
        '" text-anchor="' + anchor + '"><title>' + escHtml(firstTitle) +
        '</title><tspan>' + escHtml(firstValue) + '</tspan><tspan dx="8" class="srw-radar-value-second">' +
        escHtml(secondValue) + "</tspan></text><text class=\"srw-radar-label\" x=\"" +
        label.x.toFixed(1) + '" y="' + (label.y + 11).toFixed(1) +
        '" text-anchor="' + anchor + '">' + escHtml(item.label) + "</text>";
    }).join("");
    return '<p class="srw-chart-caption">' +
      escHtml(tl(values.some(function (item) { return item.signed; })
        ? "Signed metrics use the midpoint as zero; exact values appear beside each metric."
        : "Each spoke uses the same scale for both values; exact values appear beside each metric.")) +
      '</p><svg class="srw-radar" viewBox="0 0 780 600" role="img" aria-label="' +
      escHtml(tl("Radar chart comparing {first} and {second}", {
        first: firstLabel, second: secondLabel
      })) + '">' + grid + axes +
      '<polygon class="srw-radar-first" points="' + polygon("first") + '"><title>' +
      escHtml(firstLabel + ": " + values.map(function (item) {
        return item.label + " " + analysisRate(item.first, 1) + (item.suffix || "");
      }).join(", ")) + "</title></polygon>" +
      '<polygon class="srw-radar-second" points="' + polygon("second") + '"><title>' +
      escHtml(secondLabel + ": " + values.map(function (item) {
        return item.label + " " + analysisRate(item.second, 1) + (item.suffix || "");
      }).join(", ")) + "</title></polygon>" + markers +
      signedZeroMarks + valueLabels + '</svg><div class="srw-chart-legend"><span><i class="srw-radar-legend-first"></i>' +
      escHtml(firstLabel) + '</span><span><i class="srw-radar-legend-second"></i>' +
      escHtml(secondLabel) + "</span></div>";
  }

  function analysisSortableHeader(tableId, column, label) {
    var sort = analysisTableSort[tableId];
    var active = sort && sort.column === column;
    var direction = active ? sort.direction : "none";
    var indicator = direction === "ascending" ? "↑" : direction === "descending" ? "↓" : "↕";
    return '<th aria-sort="' + direction + '"><button type="button" class="srw-sort-button" ' +
      'data-srw-table-sort="' + escHtml(tableId) + '" data-srw-table-column="' +
      escHtml(column) + '" title="' + escHtml(tl("Click to sort")) + '">' +
      escHtml(tl(label)) + ' <span aria-hidden="true">' + indicator + "</span></button></th>";
  }

  function analysisMetricColumnHeader(tableId, index, metric, options, inputAttribute) {
    var columnPrefix = tableId === "players" ? "playerMetric"
      : tableId === "regions" ? "regionMetric" : "clubMetric";
    var column = columnPrefix + index;
    var sort = analysisTableSort[tableId];
    var active = sort && sort.column === column;
    var direction = active ? sort.direction : "none";
    var indicator = direction === "ascending" ? "↑" : direction === "descending" ? "↓" : "↕";
    var optionMarkup = options.map(function (option) {
      return '<option value="' + escHtml(option[0]) + '"' +
        (option[0] === metric ? " selected" : "") + ">" +
        escHtml(tl(option[1])) + "</option>";
    }).join("");
    return '<th aria-sort="' + direction + '"><label class="srw-analysis-column-picker">' +
      '<span class="srw-analysis-column-picker-label">' +
      escHtml(tl("Column {n} statistic", { n: index + 1 })) + "</span>" +
      '<select ' + inputAttribute + '="' + index + '" aria-label="' +
      escHtml(tl("Column {n} statistic", { n: index + 1 })) + '">' + optionMarkup +
      '</select></label><button type="button" class="srw-sort-button" ' +
      'data-srw-table-sort="' + tableId + '" data-srw-table-column="' + column +
      '" title="' + escHtml(tl("Click to sort")) + '"><span aria-hidden="true">' +
      indicator + "</span></button></th>";
  }

  function analysisPlayerMetricHeader(index, metric) {
    var options = analysisPlayerMetricOptions.map(function (option) {
      return [option, analysisMetricLabel(option)];
    });
    return analysisMetricColumnHeader(
      "players", index, metric, options, "data-srw-analysis-player-column"
    );
  }

  function analysisTableMetricText(metric, value, record) {
    if (metric === "record") {
      return record && record.fixtures
        ? record.wins + "–" + record.losses : tl("Unavailable");
    }
    if (value == null) return tl("Unavailable");
    if (metric === "winRate") return analysisRate(value, 1) + "%";
    if (metric === "goalsFor" || metric === "goalsAgainst" ||
        metric === "goalsForPerGame" || metric === "goalsAgainstPerGame" ||
        metric === "goalDifference" ||
        /^player(Goals|Assists|Saves|Shots|Mvps|Wins|Losses)$/.test(metric)) {
      return analysisRate(value, 1);
    }
    return String(value);
  }

  function analysisSortedRows(tableId, rows, valueFor) {
    var sort = analysisTableSort[tableId];
    if (!sort) return rows;
    return rows.slice().sort(function (first, second) {
      var firstValue = valueFor(first, sort.column);
      var secondValue = valueFor(second, sort.column);
      if (firstValue == null) return secondValue == null ? 0 : 1;
      if (secondValue == null) return -1;
      var comparison = tableId === "players" && sort.column === "record"
        ? first.wins - second.wins || first.losses - second.losses
        : typeof firstValue === "number" && typeof secondValue === "number"
          ? firstValue - secondValue
          : String(firstValue).localeCompare(String(secondValue));
      return sort.direction === "ascending" ? comparison : -comparison;
    });
  }

  function analysisComparisonTable(firstLabel, secondLabel, rows, chartId) {
    var tableId = "comparison-" + chartId;
    var sortedRows = analysisSortedRows(tableId, rows, function (row, column) {
      return column === "stat" ? tl(row.label)
        : column === "first" ? row.first : row.second;
    });
    return '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table" data-srw-sortable-table="' +
      escHtml(tableId) + '"><thead><tr>' +
      analysisSortableHeader(tableId, "stat", "Stat") +
      analysisSortableHeader(tableId, "first", firstLabel) +
      analysisSortableHeader(tableId, "second", secondLabel) +
      "</tr></thead><tbody>" + sortedRows.map(function (row) {
        var firstValue = analysisRate(row.first, 1) + (row.suffix || "");
        var secondValue = analysisRate(row.second, 1) + (row.suffix || "");
        var firstSample = row.firstSample == null ? "" : " · n=" + row.firstSample;
        var secondSample = row.secondSample == null ? "" : " · n=" + row.secondSample;
        return '<tr title="' + escHtml(tl(row.label) + " · " +
          firstLabel + ": " + firstValue + firstSample + " · " +
          secondLabel + ": " + secondValue + secondSample) +
          '"><th>' + escHtml(tl(row.label)) + '</th><td title="' +
          escHtml(firstLabel + ": " + firstValue + firstSample) + '">' + escHtml(firstValue) +
          (row.firstSample == null ? "" : '<small class="srw-comparison-sample">n=' +
            escHtml(row.firstSample) + "</small>") +
          '</td><td title="' + escHtml(secondLabel + ": " + secondValue) +
          secondSample + '">' + escHtml(secondValue) +
          (row.secondSample == null ? "" : '<small class="srw-comparison-sample">n=' +
            escHtml(row.secondSample) + "</small>") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  function analysisRelativeDifference(first, second) {
    var firstValue = Number(first);
    var secondValue = Number(second);
    var maximum = Math.max(Math.abs(firstValue), Math.abs(secondValue));
    return maximum ? Math.abs(firstValue - secondValue) / maximum : 0;
  }

  function analysisInsightCommentary(model) {
    var rows = model.rows.filter(function (row) {
      return row.first != null && row.second != null &&
        Number.isFinite(Number(row.first)) && Number.isFinite(Number(row.second));
    }).map(function (row) {
      return Object.assign({}, row, {
        difference: analysisRelativeDifference(row.first, row.second)
      });
    }).sort(function (first, second) {
      return second.difference - first.difference;
    });
    if (!rows.length) {
      return [tl("There is not enough recorded information to compare these results.")];
    }
    if (rows[0].difference === 0) {
      return [tl("The recorded values are the same for both sides of this comparison.")];
    }
    var main = rows[0];
    var observations = [tl("{metric} stands out: {first} recorded {firstValue}, compared with {second} at {secondValue}.", {
      metric: tl(main.label),
      first: model.firstLabel,
      firstValue: analysisRate(main.first, 1) + (main.suffix || ""),
      second: model.secondLabel,
      secondValue: analysisRate(main.second, 1) + (main.suffix || "")
    })];
    var secondary = rows.find(function (row) {
      return row.difference > 0 && row.label !== main.label;
    });
    if (secondary) {
      observations.push(tl("{metric} differs: {first} recorded {firstValue}, while {second} recorded {secondValue}.", {
        first: model.firstLabel,
        second: model.secondLabel,
        metric: tl(secondary.label),
        firstValue: analysisRate(secondary.first, 1) + (secondary.suffix || ""),
        secondValue: analysisRate(secondary.second, 1) + (secondary.suffix || "")
      }));
    }
    observations.push(tl("Only recorded stats are included."));
    return observations;
  }

  function analysisComparisonStatus(model) {
    var rows = model.rows.filter(function (row) {
      return row.first != null && row.second != null &&
        Number.isFinite(Number(row.first)) && Number.isFinite(Number(row.second));
    });
    if (!rows.length) return tl("Limited data");
    var difference = rows.reduce(function (sum, row) {
      return sum + analysisRelativeDifference(row.first, row.second);
    }, 0) / rows.length;
    if (difference < 0.1) return tl("Very similar stats");
    if (difference < 0.3) return tl("Some stats differ");
    return tl("Clear differences");
  }

  function analysisInsightMiniChart(model) {
    var rows = model.rows.filter(function (row) {
      return row.first != null && row.second != null &&
        Number.isFinite(Number(row.first)) && Number.isFinite(Number(row.second));
    }).sort(function (first, second) {
      var firstDifference = analysisRelativeDifference(first.first, first.second);
      var secondDifference = analysisRelativeDifference(second.first, second.second);
      return secondDifference - firstDifference;
    }).slice(0, 3);
    if (!rows.length) {
      return '<div class="srw-insight-preview"><span class="srw-insight-preview-empty">' +
        escHtml(tl("There is not enough recorded information to compare these results.")) +
        "</span></div>";
    }
    return '<div class="srw-insight-preview">' + rows.map(function (row) {
      var maximum = Math.max(Math.abs(row.first), Math.abs(row.second), 1);
      function valueBar(value, series, label) {
        var width = value ? Math.max(3, Math.round(Math.abs(value) / maximum * 100)) : 0;
        var formatted = analysisRate(value, 1) + (row.suffix || "");
        var negativeClass = row.signed && value < 0 ? " srw-chart-negative" : "";
        return '<span class="srw-insight-preview-value" title="' +
          escHtml(label + ": " + formatted) + '"><i class="srw-chart-' + series + negativeClass +
          '" style="width:' + width + '%"></i><em>' + escHtml(formatted) + "</em></span>";
      }
      var sample = row.firstSample == null || row.secondSample == null ? "" :
        '<small>' + escHtml(tl("n={first} vs n={second}", {
          first: row.firstSample, second: row.secondSample
        })) + "</small>";
      return '<span class="srw-insight-preview-row"><strong><span>' +
        escHtml(tl(row.label)) + "</span>" + sample +
        '</strong><span class="srw-insight-preview-bars">' +
        valueBar(row.first, "first", model.firstLabel) +
        valueBar(row.second, "second", model.secondLabel) +
        "</span></span>";
    }).join("") + '<span class="srw-insight-preview-legend"><span><i class="srw-chart-first"></i>' +
      escHtml(model.firstLabel) + '</span><span><i class="srw-chart-second"></i>' +
      escHtml(model.secondLabel) + "</span></span></div>";
  }

  function analysisRankingMiniPreview(rows, metric, order) {
    var leaders = analysisLeaderboard(rows, metric, order).slice(0, 3);
    if (!leaders.length) return "";
    var maximum = Math.max.apply(null, leaders.map(function (item) {
      return Math.abs(item.value);
    }).concat([1]));
    return '<div class="srw-insight-ranking-preview">' + leaders.map(function (item, index) {
      var value = analysisMetricDisplayValue(metric, item.value, item.row);
      var width = item.value ? Math.max(3, Math.round(Math.abs(item.value) / maximum * 100)) : 0;
      return '<span class="srw-insight-ranking-row"><b>#' + (index + 1) +
        '</b><span><strong>' + escHtml(item.row.player.name) + '</strong><small>' +
        escHtml(item.row.team ? item.row.team.name : tl("Unknown")) +
        '</small></span><i><em style="width:' + width + '%"></em></i><strong>' +
        escHtml(value) + "</strong></span>";
    }).join("") + "</div>";
  }

  function analysisClubScopeReport(selectedTeam, teams, records) {
    var metrics = [
      { key: "winRate", label: "Win rate", lowerIsBetter: false },
      { key: "goalsFor", label: "Goals for per Fixture", lowerIsBetter: false },
      { key: "goalsAgainst", label: "Goals against per Fixture", lowerIsBetter: true }
    ];
    var rankedClubs = teams.map(function (team) {
      return { team: team, record: records[String(team.id)] };
    }).filter(function (item) {
      return item.record && item.record.fixtures > 0;
    });
    if (!selectedTeam || !rankedClubs.some(function (item) {
      return String(item.team.id) === String(selectedTeam.id);
    })) return null;
    var rows = metrics.map(function (metric) {
      var selectedRecord = records[String(selectedTeam.id)];
      var valueFor = function (record) {
        return metric.key === "winRate"
          ? record.wins / record.fixtures * 100
          : record[metric.key] / record.fixtures;
      };
      var ordered = rankedClubs.slice().sort(function (first, second) {
        var difference = valueFor(first.record) - valueFor(second.record);
        return (metric.lowerIsBetter ? difference : -difference) ||
          String(first.team.name).localeCompare(String(second.team.name));
      });
      var selectedValue = valueFor(selectedRecord);
      var rank = ordered.findIndex(function (item) {
        return String(item.team.id) === String(selectedTeam.id);
      }) + 1;
      var tiedCount = ordered.filter(function (item) {
        return valueFor(item.record) === selectedValue;
      }).length;
      var percentile = ordered.length > 1
        ? (1 - (rank - 1 + (tiedCount - 1) / 2) / (ordered.length - 1)) * 100
        : null;
      return {
        label: metric.label,
        value: selectedValue,
        display: metric.key === "winRate"
          ? analysisRate(selectedValue, 1) + "%"
          : analysisRate(selectedValue, 1),
        rank: rank,
        clubCount: ordered.length,
        percentile: percentile == null ? null : Math.max(0, Math.min(100, percentile)),
        sample: selectedRecord.fixtures,
        lowerIsBetter: metric.lowerIsBetter
      };
    });
    var bestRow = rows.slice().sort(function (first, second) {
      return (second.percentile || 0) - (first.percentile || 0);
    })[0];
    function markup(compact) {
      return '<div class="srw-analysis-rank-report' + (compact ? " compact" : "") + '">' +
        rows.map(function (row) {
          var rankLabel = tl("#{rank} of {count}", {
            rank: row.rank, count: row.clubCount
          });
          var percentileLabel = row.percentile == null
            ? tl("Not enough clubs to calculate a percentile")
            : tl("{value} percentile", { value: Math.round(row.percentile) });
          return '<div class="srw-analysis-rank-row"><span><strong>' +
            escHtml(tl(row.label)) + '</strong><small>' +
            escHtml(tl("{count} recorded fixtures", { count: row.sample })) +
            '</small></span><i aria-hidden="true"><b style="width:' +
            (row.percentile == null ? 0 : row.percentile) + '%"></b></i><span class="srw-analysis-rank-value"><strong>' +
            escHtml(row.display) + '</strong><small>' +
            escHtml(rankLabel + " · " + percentileLabel) +
            "</small></span></div>";
        }).join("") + (rankedClubs.length < 2
          ? '<p class="srw-chart-caption">' +
            escHtml(tl("Only one club has recorded fixtures; its rank is not a comparison.")) +
            "</p>" : "") + "</div>";
    }
    return {
      id: "club-scope-rank",
      title: "Club rank in analyst scope",
      rows: rows,
      commentary: [tl("{club} ranks {rank} of {count} clubs for {metric} ({fixtures} fixtures recorded).", {
        club: selectedTeam.name,
        rank: bestRow.rank,
        count: bestRow.clubCount,
        metric: tl(bestRow.label),
        fixtures: bestRow.sample
      }), tl("Fewer goals against means the club conceded fewer goals per fixture.")],
      previewHtml: markup(true),
      detailHtml: '<section class="srw-analysis-chart"><h2>' +
        escHtml(tl("Club rank in analyst scope")) +
        '</h2><p class="srw-chart-caption">' +
        escHtml(tl("Rankings compare recorded results across clubs in this career. Goals against is lower-is-better; the fixture count shows the sample size.")) +
        "</p>" + markup(false) + "</section>"
    };
  }

  function analysisPlayerSquadReport(selectedPlayer, playerRows) {
    if (!selectedPlayer || !selectedPlayer.team) return null;
    var squad = playerRows.filter(function (row) {
      return row.team && String(row.team.id) === String(selectedPlayer.team.id) && row.games > 0;
    });
    if (!squad.length) return null;
    var metrics = [
      { key: "goals_per_game", total: "goals", label: "Goals per Individual Game" },
      { key: "assists_per_game", total: "assists", label: "Assists per Individual Game" },
      { key: "saves_per_game", total: "saves", label: "Saves per Individual Game" },
      { key: "score_per_game", total: "points", label: "Score per Recorded Individual Game" }
    ];
    var reportRows = metrics.map(function (metric) {
      var selectedValue = analysisMetricValue(selectedPlayer, metric.key);
      var values = squad.map(function (row) {
        return analysisMetricValue(row, metric.key);
      }).filter(function (value) {
        return value != null && Number.isFinite(value);
      });
      var percentile = null;
      if (selectedValue != null && Number.isFinite(selectedValue) && values.length) {
        var below = values.filter(function (value) { return value < selectedValue; }).length;
        var tied = values.filter(function (value) { return value === selectedValue; }).length;
        percentile = values.length === 1 ? 100
          : ((below + (tied - 1) / 2) / (values.length - 1)) * 100;
        if (!Number.isFinite(percentile)) percentile = null;
      }
      var total = squad.reduce(function (sum, row) {
        return sum + analysisNumber(row[metric.total]);
      }, 0);
      var share = selectedPlayer[metric.total] == null || total <= 0
        ? null : analysisNumber(selectedPlayer[metric.total]) / total * 100;
      return {
        label: metric.label,
        value: selectedValue,
        percentile: percentile == null ? null : Math.max(0, Math.min(100, percentile)),
        share: share,
        sample: values.length,
        displayValue: selectedValue == null ? tl("Unavailable")
          : analysisRate(selectedValue, 2),
        displayPercentile: percentile == null ? tl("Unavailable")
          : tl("{value}%", { value: Math.round(percentile) }),
        displayShare: share == null ? tl("Unavailable")
          : analysisRate(share, 1) + "%"
      };
    }).filter(function (row) {
      return row.value != null || row.share != null;
    });
    if (!reportRows.length) return null;
    function markup(compact) {
      return '<div class="srw-analysis-squad-report' + (compact ? " compact" : "") +
        '"><div class="srw-analysis-squad-head"><span>' + escHtml(tl("Metric")) +
        "</span><span>" + escHtml(tl("Player value")) + "</span><span>" +
        escHtml(tl("Squad percentile")) + "</span><span>" +
        escHtml(tl("Club contribution")) + "</span></div>" +
        reportRows.map(function (row) {
          var percentileMarkup = row.percentile == null
            ? '<span class="srw-analysis-percentile-unavailable">' +
              escHtml(tl("Unavailable")) + "</span>"
            : '<span class="srw-analysis-percentile" role="img" aria-label="' +
              escHtml(tl("Squad percentile: {value}%", {
                value: Math.round(row.percentile)
              })) + '"><span class="srw-analysis-percentile-plot"><i>' +
              '<b style="width:' + row.percentile + '%"></b><em style="left:' +
              row.percentile + '%"></em></i><span><span>0</span><span>100</span></span></span>' +
              '<strong>' + escHtml(row.displayPercentile) + "</strong></span>";
          return '<div class="srw-analysis-squad-row"><strong>' +
            escHtml(tl(row.label)) + '</strong><span>' +
            escHtml(row.displayValue) + '</span><span class="srw-analysis-percentile-cell">' +
            percentileMarkup +
            (compact ? "" : '<small>' + escHtml(tl("Among {count} players with recorded values.", {
              count: row.sample
            })) + "</small>") + '</span><span>' +
            escHtml(row.displayShare) + "</span></div>";
        }).join("") + "</div>";
    }
    var standoutRow = reportRows.filter(function (row) {
      return row.value != null;
    }).sort(function (first, second) {
      return (second.percentile || 0) - (first.percentile || 0);
    })[0] || reportRows[0];
    var standoutCommentary = standoutRow.value == null
      ? tl("Recorded stats for {player} are shown alongside teammates.", {
        player: selectedPlayer.player.name
      })
      : tl("{player} stands out most for {metric} compared with teammates ({value} per game).", {
        player: selectedPlayer.player.name,
        metric: tl(standoutRow.label),
        value: analysisRate(standoutRow.value, 2)
      });
    return {
      id: "player-squad-impact",
      title: "Player squad standing and contribution",
      rows: reportRows,
      commentary: [standoutCommentary, standoutRow.share == null ? "" : tl("That is {share} of the club's recorded {metric}.", {
        share: standoutRow.displayShare,
        metric: tl(standoutRow.label)
      })].filter(Boolean),
      previewHtml: markup(true),
      detailHtml: '<section class="srw-analysis-chart"><h2>' +
        escHtml(tl("Player squad standing and contribution")) +
        '</h2><p class="srw-chart-caption">' +
        escHtml(tl("The selected player is included in the squad percentile comparison. Player values are per individual game; contribution is a share of the club total, and Score uses retained match-line points.")) +
        "</p>" + markup(false) + "</section>"
    };
  }

  function analysisClubRegionAverageReport(
    selectedTeam, teams, records, teamPlayerStats, teamGameStats, regionName
  ) {
    if (!selectedTeam) return null;
    var regionTeams = teams.filter(function (team) {
      return String(team.region) === String(selectedTeam.region);
    });
    if (regionTeams.length < 2) return null;
    var metrics = [
      { key: "winRate", label: "Win Rate", suffix: "%" },
      { key: "goalsFor", label: "Goals For per Fixture" },
      { key: "goalsAgainst", label: "Goals Against per Fixture" },
      { key: "goalsForPerGame", label: "Goals For per Individual Game" },
      { key: "goalsAgainstPerGame", label: "Goals Against per Individual Game" },
      { key: "goalDifference", label: "Goal Difference per Fixture" },
      { key: "goals", label: "Goals per Individual Game" },
      { key: "assists", label: "Assists per Individual Game" },
      { key: "saves", label: "Saves per Individual Game" },
      { key: "shots", label: "Shots per Individual Game" },
      { key: "mvps", label: "MVPs per Individual Game" }
    ];
    function metricValue(team, metric) {
      var id = String(team.id);
      var record = records[id];
      if (metric.key === "winRate") {
        return record && record.fixtures
          ? record.wins / record.fixtures * 100 : null;
      }
      if (metric.key === "goalsFor" || metric.key === "goalsAgainst") {
        return record && record.fixtures
          ? record[metric.key] / record.fixtures : null;
      }
      if (metric.key === "goalsForPerGame" || metric.key === "goalsAgainstPerGame") {
        var gameStats = teamGameStats[id];
        var gameMetric = metric.key === "goalsForPerGame" ? "goalsFor" : "goalsAgainst";
        return gameStats && gameStats.games
          ? gameStats[gameMetric] / gameStats.games : null;
      }
      if (metric.key === "goalDifference") {
        return record && record.fixtures
          ? (record.goalsFor - record.goalsAgainst) / record.fixtures : null;
      }
      var stats = teamPlayerStats[id];
      return stats && stats.games ? stats[metric.key] / stats.games : null;
    }
    var rows = metrics.map(function (metric) {
      var selectedValue = metricValue(selectedTeam, metric);
      var values = regionTeams.map(function (team) {
        return metricValue(team, metric);
      }).filter(function (value) {
        return value != null && Number.isFinite(value);
      });
      if (selectedValue == null || !Number.isFinite(selectedValue) || values.length < 2) {
        return null;
      }
      return {
        label: metric.label,
        first: selectedValue,
        second: values.reduce(function (sum, value) { return sum + value; }, 0) / values.length,
        firstSample: 1,
        secondSample: values.length,
        scaleMax: Math.max.apply(Math, values.concat([selectedValue])),
        suffix: metric.suffix || "",
        signed: metric.key === "goalDifference"
      };
    }).filter(Boolean);
    if (!rows.length) return null;
    var selectedRecord = records[String(selectedTeam.id)];
    var recordSummary = selectedRecord && selectedRecord.fixtures
      ? tl("{club} record: {wins}-{losses} across {fixtures} recorded fixtures.", {
        club: selectedTeam.name,
        wins: selectedRecord.wins,
        losses: selectedRecord.losses,
        fixtures: selectedRecord.fixtures
      })
      : tl("No recorded fixtures are available for {club}.", {
        club: selectedTeam.name
      });
    var report = {
      id: "club-region-average",
      title: "Club vs Region Average",
      firstLabel: selectedTeam.name,
      secondLabel: tl("{region} average", { region: regionName }),
      defaultType: rows.length < 3 ? "table" : "radar",
      rows: rows,
      previewStatus: selectedRecord && selectedRecord.fixtures
        ? tl("{wins}-{losses} · {fixtures} fixtures", {
          wins: selectedRecord.wins,
          losses: selectedRecord.losses,
          fixtures: selectedRecord.fixtures
        })
        : tl("No recorded fixtures"),
      note: recordSummary + " " + tl("Compares {club} with other accessible clubs in {region}. Only stats recorded for both sides are shown.", {
        club: selectedTeam.name,
        region: regionName
      })
    };
    report.commentary = analysisInsightCommentary(report);
    report.commentary.unshift(recordSummary);
    return report;
  }

  function analysisPlayerScopeAverageReport(selectedPlayer, playerRows, playerGroup) {
    if (!selectedPlayer) return null;
    var population = playerRows.filter(function (row) {
      return row.games > 0 &&
        String(row.player.id) !== String(selectedPlayer.player.id);
    });
    var metrics = [
      { key: "goals_per_game", label: "Goals per Individual Game" },
      { key: "assists_per_game", label: "Assists per Individual Game" },
      { key: "saves_per_game", label: "Saves per Individual Game" },
      { key: "shots_per_game", label: "Shots per Individual Game" },
      { key: "mvps_per_game", label: "MVPs per Individual Game" },
      { key: "score_per_game", label: "Score per Recorded Individual Game" },
      { key: "recorded_goal_participation", label: "Goal Participation% (Recorded Fixtures)", suffix: "%" },
      { key: "shot_conversion", label: "Shot Conversion%", suffix: "%" },
      { key: "saves_per_goal_allowed", label: "Saves per Goal Allowed (SVPGA)" }
    ];
    var rows = metrics.map(function (metric) {
      var selectedValue = analysisMetricValue(selectedPlayer, metric.key);
      var values = population.map(function (row) {
        return analysisMetricValue(row, metric.key);
      }).filter(function (value) {
        return value != null && Number.isFinite(value);
      });
      if (selectedValue == null || !Number.isFinite(selectedValue) || values.length < 2) {
        return null;
      }
      return {
        label: metric.label,
        first: selectedValue,
        second: values.reduce(function (sum, value) { return sum + value; }, 0) / values.length,
        firstSample: 1,
        secondSample: values.length,
        scaleMax: Math.max.apply(Math, values.concat([selectedValue])),
        suffix: metric.suffix || ""
      };
    }).filter(Boolean);
    if (!rows.length) return null;
    var coverage = selectedPlayer.goalParticipationCoverage;
    var coverageSummary = coverage
      ? tl("Goal Participation coverage: {recorded} of {total} fixtures.", {
        recorded: coverage.recorded,
        total: coverage.total
      })
      : tl("Goal Participation coverage is unavailable for this player.");
    var seasonGames = analysisNumber(selectedPlayer.games);
    var playerSample = tl("{player} has {games} player-season individual games.", {
      player: selectedPlayer.player.name,
      games: seasonGames
    });
    var groupLabel = playerGroup === "club" ? tl("your club's players")
      : playerGroup === "other" ? tl("players at other clubs")
        : tl("all accessible players");
    var groupAverageLabel = playerGroup === "club" ? tl("Your-club player average")
      : playerGroup === "other" ? tl("Other-club player average")
        : tl("Accessible-player average");
    var reportTitle = playerGroup === "club" ? "Player vs Club-Player Average"
      : playerGroup === "other" ? "Player vs Other-Player Average"
        : "Player vs Accessible-Player Average";
    var report = {
      id: "player-scope-average",
      title: reportTitle,
      firstLabel: selectedPlayer.player.name,
      secondLabel: groupAverageLabel,
      defaultType: rows.length < 3 ? "table" : "radar",
      rows: rows,
      previewStatus: coverage
        ? tl("{games} season games · Goal Participation {recorded}/{total}", {
          games: seasonGames,
          recorded: coverage.recorded,
          total: coverage.total
        })
        : tl("{games} season games · Goal Participation coverage unavailable", {
          games: seasonGames
        }),
      note: playerSample + " " + coverageSummary + " " +
        tl("Player-season totals may include previous clubs after a transfer.") + " " +
      tl("The selected player is excluded from the average.") + " " +
      tl("Compares {player} with {group}. Only stats recorded for both sides are shown.", {
        player: selectedPlayer.player.name,
        group: groupLabel
      })
    };
    report.commentary = analysisInsightCommentary(report);
    report.commentary.unshift(playerSample + " " + coverageSummary);
    return report;
  }

  function analysisMedian(values) {
    var middle = Math.floor(values.length / 2);
    return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  }

  function analysisQuadrantCommentary(players, xMetric, yMetric, userTeamId) {
    var points = players.map(function (row) {
        return {
          row: row,
          x: analysisMetricValue(row, xMetric),
          y: analysisMetricValue(row, yMetric)
        };
    }).filter(function (point) {
        return point.x != null && point.y != null &&
          Number.isFinite(point.x) && Number.isFinite(point.y);
    });
    var clubPlayers = players.filter(function (row) {
        return row.team && String(row.team.id) === String(userTeamId);
    });
    var clubPoints = points.filter(function (point) {
        return point.row.team && String(point.row.team.id) === String(userTeamId);
    });
    if (!clubPoints.length) {
        return [tl("No players from your club have recorded values for both selected axes.")];
    }

    var xValues = points.map(function (point) { return point.x; }).sort(function (a, b) { return a - b; });
    var yValues = points.map(function (point) { return point.y; }).sort(function (a, b) { return a - b; });
    var xMedian = analysisMedian(xValues);
    var yMedian = analysisMedian(yValues);
    var xLabel = tl(analysisMetricLabel(xMetric));
    var yLabel = tl(analysisMetricLabel(yMetric));
    var quadrants = [
        {
          matches: function (point) { return point.x >= xMedian && point.y >= yMedian; },
          message: "Higher on both {x} and {y}: {players}."
        },
        {
          matches: function (point) { return point.x < xMedian && point.y >= yMedian; },
          message: "Lower on {x}, higher on {y}: {players}."
        },
        {
          matches: function (point) { return point.x < xMedian && point.y < yMedian; },
          message: "Lower on both {x} and {y}: {players}."
        },
        {
          matches: function (point) { return point.x >= xMedian && point.y < yMedian; },
          message: "Higher on {x}, lower on {y}: {players}."
        }
    ];
    var commentary = quadrants.map(function (quadrant) {
        var names = clubPoints.filter(quadrant.matches).map(function (point) {
          return point.row.player.name || tl("Unknown");
        }).sort(function (a, b) { return a.localeCompare(b); });
        return names.length ? tl(quadrant.message, {
          x: xLabel, y: yLabel, players: names.join(", ")
        }) : "";
    }).filter(Boolean);

    var leadingPlayer = clubPoints.slice().sort(function (first, second) {
        return second.y - first.y ||
          String(first.row.player.name).localeCompare(String(second.row.player.name));
    })[0];
    commentary.push(tl("{player} leads your club in {y} ({yValue}) and records {x} at {xValue}.", {
          player: leadingPlayer.row.player.name || tl("Unknown"),
          x: xLabel,
          xValue: analysisMetricDisplayValue(xMetric, leadingPlayer.x, leadingPlayer.row),
          y: yLabel,
          yValue: analysisMetricDisplayValue(yMetric, leadingPlayer.y, leadingPlayer.row)
        }));
    if (clubPlayers.length > clubPoints.length) {
        commentary.push(tl("{count} of your club's players are omitted because they lack recorded values for one or both selected axes.", {
          count: clubPlayers.length - clubPoints.length
        }));
    }
    return commentary;
  }

  function analysisFinishingCommentary(players, userTeamId) {
    var points = players.map(function (row) {
      return {
        row: row,
        shots: analysisMetricValue(row, "shots_per_game"),
        conversion: analysisMetricValue(row, "shot_conversion"),
        goals: analysisMetricValue(row, "goals_per_game")
      };
    }).filter(function (point) {
      return point.shots != null && point.conversion != null &&
        Number.isFinite(point.shots) && Number.isFinite(point.conversion);
    });
    var clubPoints = points.filter(function (point) {
      return point.row.team && String(point.row.team.id) === String(userTeamId);
    });
    var focus = clubPoints.length ? clubPoints : points;
    if (!focus.length) {
      return [tl("No players have recorded both shots and goals for this comparison.")];
    }
    var conversionLeader = focus.slice().sort(function (first, second) {
      return second.conversion - first.conversion ||
        String(first.row.player.name).localeCompare(String(second.row.player.name));
    })[0];
    var volumeLeader = focus.slice().sort(function (first, second) {
      return second.shots - first.shots ||
        String(first.row.player.name).localeCompare(String(second.row.player.name));
    })[0];
    var scope = clubPoints.length ? tl("your club") : tl("the accessible player group");
    var commentary = [tl("{player} leads {scope} in Shot Conversion% at {conversion}, with {shots} shots and {goals} goals per individual game ({games} season games; {totalShots} total shots).", {
      player: conversionLeader.row.player.name,
      scope: scope,
      conversion: analysisMetricDisplayValue("shot_conversion", conversionLeader.conversion),
      shots: analysisMetricDisplayValue("shots_per_game", conversionLeader.shots),
      goals: conversionLeader.goals == null
        ? tl("Unavailable")
        : analysisMetricDisplayValue("goals_per_game", conversionLeader.goals),
      games: analysisNumber(conversionLeader.row.games),
      totalShots: analysisNumber(conversionLeader.row.shots)
    })];
    if (volumeLeader.row.player.id !== conversionLeader.row.player.id) {
      commentary.push(tl("{player} takes the most shots at {shots} per individual game, with a Shot Conversion% of {conversion}.", {
        player: volumeLeader.row.player.name,
        shots: analysisMetricDisplayValue("shots_per_game", volumeLeader.shots),
        conversion: analysisMetricDisplayValue("shot_conversion", volumeLeader.conversion)
      }));
    } else {
      commentary.push(tl("{player} leads in both shot volume and Shot Conversion%.", {
        player: volumeLeader.row.player.name
      }));
    }
    commentary.push(tl("Higher dots convert a larger share of shots; dots farther right take more shots per game."));
    return commentary;
  }

  function analysisDefensiveCommentary(players, userTeamId) {
    var points = players.map(function (row) {
      return {
        row: row,
        saves: analysisMetricValue(row, "saves_per_game"),
        goalsAgainst: analysisMetricValue(row, "team_goals_against_per_game"),
        savesPerGoalAllowed: analysisMetricValue(row, "saves_per_goal_allowed")
      };
    }).filter(function (point) {
      return point.saves != null && point.goalsAgainst != null &&
        Number.isFinite(point.saves) && Number.isFinite(point.goalsAgainst);
    });
    var clubPoints = points.filter(function (point) {
      return point.row.team && String(point.row.team.id) === String(userTeamId);
    });
    var focus = clubPoints.length ? clubPoints : points;
    if (!focus.length) {
      return [tl("No players have recorded saves alongside team goals-against data.")];
    }
    var saveLeader = focus.slice().sort(function (first, second) {
      return second.saves - first.saves ||
        String(first.row.player.name).localeCompare(String(second.row.player.name));
    })[0];
    var scope = clubPoints.length ? tl("your club") : tl("the accessible player group");
    var commentary = [tl("{player} leads {scope} in saves at {saves} per individual game; their club conceded {against} goals per individual game ({playerGames} player games, {teamGames} team games).", {
      player: saveLeader.row.player.name || tl("Unknown"),
      scope: scope,
      saves: analysisMetricDisplayValue("saves_per_game", saveLeader.saves, saveLeader.row),
      against: analysisMetricDisplayValue(
        "team_goals_against_per_game", saveLeader.goalsAgainst, saveLeader.row
      ),
      playerGames: analysisNumber(saveLeader.row.games),
      teamGames: analysisNumber(saveLeader.row.teamGoalsAgainstGames)
    })];
    var ratioLeaders = focus.filter(function (point) {
      return point.savesPerGoalAllowed != null &&
        Number.isFinite(point.savesPerGoalAllowed);
    }).sort(function (first, second) {
      return second.savesPerGoalAllowed - first.savesPerGoalAllowed ||
        String(first.row.player.name).localeCompare(String(second.row.player.name));
    });
    if (ratioLeaders.length) {
      commentary.push(tl("{player} leads this group in Saves per Goal Allowed (SVPGA) at {value}.", {
        player: ratioLeaders[0].row.player.name || tl("Unknown"),
        value: analysisMetricDisplayValue(
          "saves_per_goal_allowed", ratioLeaders[0].savesPerGoalAllowed,
          ratioLeaders[0].row
        )
      }));
    }
    commentary.push(tl("Saves are raw counts, not a save percentage; this comparison does not account for shots faced."));
    return commentary;
  }

  function analysisQuadrantMiniPreview(players, xMetric, yMetric, userTeamId, chartTitle) {
    chartTitle = chartTitle || "Player Quadrant Comparison";
    var points = players.map(function (row) {
      return {
        row: row,
        x: analysisMetricValue(row, xMetric),
        y: analysisMetricValue(row, yMetric)
      };
    }).filter(function (point) {
      return point.x != null && point.y != null &&
        Number.isFinite(point.x) && Number.isFinite(point.y);
    });
    if (!points.length) return "";
    var maxX = Math.max.apply(null, points.map(function (point) { return point.x; }).concat([1]));
    var maxY = Math.max.apply(null, points.map(function (point) { return point.y; }).concat([1]));
    var xValues = points.map(function (point) { return point.x; }).sort(function (a, b) { return a - b; });
    var yValues = points.map(function (point) { return point.y; }).sort(function (a, b) { return a - b; });
    var xMedian = analysisMedian(xValues) / maxX * 100;
    var yMedian = 100 - analysisMedian(yValues) / maxY * 100;
    var dots = points.map(function (point) {
      var isUserClub = point.row.team &&
        String(point.row.team.id) === String(userTeamId);
      return '<i class="' + (isUserClub ? "srw-scatter-dot-user" : "srw-scatter-dot-other") +
        '" style="left:' + (point.x / maxX * 100).toFixed(2) + "%;top:" +
        (100 - point.y / maxY * 100).toFixed(2) + '%"></i>';
    }).join("");
    return '<div class="srw-insight-quadrant-preview" role="img" aria-label="' +
      escHtml(tl(chartTitle) + " · " +
        tl(analysisMetricLabel(xMetric)) + " · " + tl(analysisMetricLabel(yMetric))) +
      '"><i class="srw-insight-quadrant-mid-x" style="left:' +
      xMedian.toFixed(2) + '%"></i><i class="srw-insight-quadrant-mid-y" style="top:' +
      yMedian.toFixed(2) + '%"></i>' + dots +
      '</div><span class="srw-insight-quadrant-axes">' +
      escHtml(tl(analysisMetricLabel(xMetric))) + " × " +
      escHtml(tl(analysisMetricLabel(yMetric))) + '</span><span class="srw-insight-preview-legend">' +
      '<span><i class="srw-scatter-dot-user"></i>' + escHtml(tl("Your club")) +
      '</span><span><i class="srw-scatter-dot-other"></i>' + escHtml(tl("Other clubs")) +
      "</span></span>";
  }

  function analysisInsightDialog(model) {
    var commentary = model.commentary || analysisInsightCommentary(model);
    var detail = model.detailHtml || analysisComparisonChart(
      model.title, model.firstLabel, model.secondLabel, model.rows,
      model.id, model.defaultType, model.note, false
    );
    return '<div class="srw-analysis-insight-overlay"><button type="button" class="srw-analysis-insight-backdrop" ' +
      'data-srw-analysis-insight-close aria-label="' + escHtml(tl("Close")) +
      '"></button><section class="srw-analysis-insight-dialog" role="dialog" aria-modal="true" tabindex="-1" ' +
      'data-srw-analysis-insight-dialog aria-labelledby="srw-analysis-insight-title">' +
      '<header class="srw-analysis-insight-dialog-head"><div><p>' +
      escHtml(tl("Detailed analysis")) + '</p><h2 id="srw-analysis-insight-title">' +
      escHtml(tl(model.title)) + '</h2></div><button type="button" class="srw-analysis-insight-close" ' +
      'data-srw-analysis-insight-close aria-label="' + escHtml(tl("Close")) +
      '">×</button></header><div class="srw-analysis-insight-dialog-body"><aside class="srw-analysis-commentary">' +
      '<h3>' + escHtml(tl("Summary and key insights")) + "</h3>" +
      commentary.map(function (text) { return "<p>" + escHtml(text) + "</p>"; }).join("") +
      (model.note ? '<p class="srw-analysis-note">' + escHtml(tl(model.note)) + "</p>" : "") +
      '</aside><div class="srw-analysis-insight-detail-chart">' +
      detail + "</div></div></section></div>";
  }

  function analysisOverview(models, extraModels) {
    var available = models.concat(extraModels || []);
    analysisOverviewModels = available;
    var selected = available.find(function (model) {
      return model.id === analysisInsightOpenId;
    });
    if (!selected) analysisInsightOpenId = null;
    return '<section class="srw-analysis-overview"><div class="srw-analysis-overview-heading"><h2>' +
      escHtml(tl("Analysis overview")) + '</h2><p>' +
      escHtml(tl("Select a card to view the full chart and more key findings.")) +
      "</p></div>" +
      (available.length
        ? '<div class="srw-analysis-insight-grid">' + available.map(function (model) {
          var commentary = model.commentary || analysisInsightCommentary(model);
          return '<button type="button" class="srw-analysis-insight-card" data-srw-analysis-insight-open="' +
            escHtml(model.id) + '" aria-haspopup="dialog" aria-expanded="' +
            (model.id === analysisInsightOpenId ? "true" : "false") + '">' +
            '<span class="srw-analysis-insight-card-heading"><strong>' +
            escHtml(tl(model.title)) + '</strong><span>' +
            escHtml(tl("View detailed analysis")) + " →</span></span>" +
            '<span class="srw-analysis-insight-status">' +
            escHtml(tl(model.previewStatus || (Array.isArray(model.rows)
              ? analysisComparisonStatus(model) : "Key insight"))) + "</span>" +
            (model.previewHtml || analysisInsightMiniChart(model)) +
            '<span class="srw-analysis-insight-takeaway">' + escHtml(commentary[0]) + "</span></button>";
        }).join("") + "</div>"
        : '<p class="srw-analysis-note">' + escHtml(tl(
          "No comparisons are available with the recorded data in this career."
        )) +
          "</p>") +
      (selected ? analysisInsightDialog(selected) : "") + "</section>";
  }

  function analysisComparisonMetricFilter(chartId, rows) {
    if (rows.length < 2) return "";
    var selected = analysisComparisonMetricFilters[chartId];
    var knownSelections = Array.isArray(selected) ? selected.filter(function (label) {
      return rows.some(function (row) { return String(row.label) === label; });
    }) : [];
    var useAll = !knownSelections.length;
    return '<fieldset class="srw-analysis-metric-filter"><legend>' +
      escHtml(tl("Metrics shown")) + "</legend>" +
      rows.map(function (row) {
        var label = String(row.label);
        return '<label><input type="checkbox" data-srw-analysis-comparison-metric="' +
          escHtml(chartId) + '" data-srw-analysis-metric-label="' + escHtml(label) +
          '"' + (useAll || knownSelections.indexOf(label) >= 0 ? " checked" : "") +
          "><span>" + escHtml(tl(label)) + "</span></label>";
      }).join("") + "</fieldset>";
  }

  function analysisFilteredComparisonRows(chartId, rows) {
    var selected = analysisComparisonMetricFilters[chartId];
    if (!Array.isArray(selected)) return rows;
    var filtered = rows.filter(function (row) {
      return selected.indexOf(String(row.label)) >= 0;
    });
    return filtered.length ? filtered : rows;
  }

  function analysisComparisonChart(title, firstLabel, secondLabel, rows, chartId, defaultType, note, registerInsight) {
    var chartTypes = ["bars", "radar", "table"];
    var chartType = analysisVisualizationTypes[chartId];
    if (chartTypes.indexOf(chartType) < 0) chartType = defaultType;
    if (registerInsight !== false) {
      analysisInsightModels.push({
        id: chartId,
        title: title,
        firstLabel: firstLabel,
        secondLabel: secondLabel,
        rows: rows.map(function (row) { return Object.assign({}, row); }),
        defaultType: defaultType,
        note: note || ""
      });
    }
    var chartTypeOptions = [
      ["bars", "Horizontal bars"],
      ["radar", "Radar chart"],
      ["table", "Values table"]
    ].map(function (item) {
      return '<option value="' + item[0] + '"' + (chartType === item[0] ? " selected" : "") + ">" +
        escHtml(tl(item[1])) + "</option>";
    }).join("");
    var visibleRows = analysisFilteredComparisonRows(chartId, rows);
    var hasComparableRows = visibleRows.some(function (row) {
      return row.first != null && row.second != null &&
        Number.isFinite(Number(row.first)) && Number.isFinite(Number(row.second));
    });
    var chartContent = !hasComparableRows
      ? '<p class="srw-chart-caption">' +
        escHtml(tl("There is not enough recorded information to compare these results.")) +
        "</p>"
      : chartType === "radar"
      ? analysisRadarContent(firstLabel, secondLabel, visibleRows)
      : chartType === "table"
        ? analysisComparisonTable(firstLabel, secondLabel, visibleRows, chartId)
        : analysisPairedBarsContent(firstLabel, secondLabel, visibleRows);
    return '<section class="srw-analysis-chart" data-srw-analysis-chart="' + escHtml(chartId) +
      '" data-srw-analysis-chart-type="' + chartType + '"><div class="srw-chart-heading"><h2>' +
      escHtml(tl(title)) + '</h2><label class="srw-chart-type-control">' +
      escHtml(tl("Visualization")) + '<select data-srw-analysis-visualization data-srw-analysis-chart-id="' +
      escHtml(chartId) + '">' + chartTypeOptions + "</select></label></div>" +
      analysisComparisonMetricFilter(chartId, rows) +
      (note ? '<p class="srw-chart-caption">' + escHtml(tl(note)) + "</p>" : "") +
      chartContent + "</section>";
  }

  function analysisPairedBars(title, firstLabel, secondLabel, rows, chartId, note) {
    return analysisComparisonChart(title, firstLabel, secondLabel, rows, chartId, "bars", note);
  }

  function analysisSingleBars(title, rows) {
    var maximum = Math.max.apply(null, rows.map(function (row) { return row.value; }).concat([1]));
    return '<section class="srw-analysis-chart"><h2>' + escHtml(tl(title)) +
      '</h2><div class="srw-single-bars">' + rows.map(function (row) {
        var details = tl(row.label) + ": " + row.value;
        return '<div class="srw-single-row" title="' + escHtml(details) +
          '"><span>' + escHtml(tl(row.label)) +
          '</span><i title="' + escHtml(details) + '"><b style="width:' +
          Math.max(row.value ? 2 : 0, Math.round(row.value / maximum * 100)) +
          '%"></b></i><strong>' + escHtml(row.value) + "</strong></div>";
      }).join("") + "</div></section>";
  }

  function analysisRadar(title, firstLabel, secondLabel, first, second, note, chartId, registerInsight) {
    var metrics = [
      { key: "goals", label: "Goals" },
      { key: "shots", label: "Shots" },
      { key: "saves", label: "Saves" },
      { key: "assists", label: "Assists" }
    ];
    var scoreAvailable = first.scoreCount > 0 && second.scoreCount > 0;
    if (scoreAvailable) metrics.splice(1, 0, { key: "points", label: "Score" });
    var rows = metrics.map(function (metric) {
      var firstSample = metric.key === "points" ? first.scoreCount : first.count;
      var secondSample = metric.key === "points" ? second.scoreCount : second.count;
      return {
        label: metric.label,
        first: firstSample ? first[metric.key] / firstSample : 0,
        second: secondSample ? second[metric.key] / secondSample : 0
      };
    });
    var firstPeriodLabel = firstLabel + " (" + first.count + ")";
    var secondPeriodLabel = secondLabel + " (" + second.count + ")";
    var chartNote = note || "";
    if (!scoreAvailable) {
      chartNote = [chartNote, "Score is omitted because one or both periods have no recorded Score lines."]
        .filter(Boolean).join(" ");
    }
    return analysisComparisonChart(
      title, firstPeriodLabel, secondPeriodLabel, rows,
      chartId || "recent-fixtures", "radar", chartNote, registerInsight
    );
  }

  function analysisLineChart(
    title, metricLabel, rows, key, pointCaption, sampleKey, sampleOne, sampleMany
  ) {
    if (!rows.length) {
      return '<section class="srw-analysis-chart"><h2>' + escHtml(title) +
        '</h2><p class="srw-chart-caption">' + escHtml(tl("Not enough recorded match detail to draw this chart.")) +
        "</p></section>";
    }
    var width = 640;
    var height = 250;
    var left = 44;
    var right = 18;
    var top = 18;
    var bottom = 38;
    var plotWidth = width - left - right;
    var plotHeight = height - top - bottom;
    var maxValue = Math.max.apply(null, rows.map(function (row) { return row[key]; }).concat([1]));
    function x(index) {
      return rows.length === 1 ? left + plotWidth / 2 : left + index / (rows.length - 1) * plotWidth;
    }
    function y(value) {
      return top + plotHeight - value / maxValue * plotHeight;
    }
    var grid = [0, 0.5, 1].map(function (fraction) {
      var position = top + plotHeight * fraction;
      var label = (maxValue * (1 - fraction)).toFixed(1).replace(/\.0$/, "");
      return '<line class="srw-line-grid" x1="' + left + '" y1="' + position.toFixed(1) +
        '" x2="' + (width - right) + '" y2="' + position.toFixed(1) +
        '"></line><text class="srw-line-label" x="' + (left - 8) + '" y="' +
        (position + 4).toFixed(1) + '" text-anchor="end">' + label + "</text>";
    }).join("");
    var line = rows.map(function (row, index) {
      return x(index).toFixed(1) + "," + y(row[key]).toFixed(1);
    }).join(" ");
    var dots = rows.map(function (row, index) {
      var pointTitle = row.date + ": " + analysisRate(row[key], 1) + " " + metricLabel;
      if (sampleKey && sampleOne && sampleMany) {
        var sample = analysisNumber(row[sampleKey]);
        pointTitle += " (" + sample + " " +
          tl(sample === 1 ? sampleOne : sampleMany) + ")";
      }
      return '<circle class="srw-line-dot" cx="' + x(index).toFixed(1) +
        '" cy="' + y(row[key]).toFixed(1) + '" r="4"><title>' +
        escHtml(pointTitle) + "</title></circle>";
    }).join("");
    return '<section class="srw-analysis-chart"><h2>' + escHtml(title) +
      '</h2><p class="srw-chart-caption">' + escHtml(tl(pointCaption || "Each point is one recorded fixture appearance.")) +
      '</p><svg class="srw-line-chart" viewBox="0 0 ' + width + " " + height +
      '" role="img" aria-label="' + escHtml(title) + '">' + grid +
      '<polyline class="srw-line-series" points="' + line + '"></polyline>' + dots +
      '<text class="srw-line-date" x="' + left + '" y="' + (height - 8) + '">' +
      escHtml(rows[0].date) + '</text><text class="srw-line-date" x="' + (width - right) +
      '" y="' + (height - 8) + '" text-anchor="end">' + escHtml(rows[rows.length - 1].date) +
      "</text></svg><div class=\"srw-line-axis-label\">" + escHtml(metricLabel) + "</div></section>";
  }

  function analysisLineMiniPreview(rows, key) {
    if (!rows.length) {
      return '<p class="srw-chart-caption">' +
        escHtml(tl("Not enough recorded match detail to draw this chart.")) + "</p>";
    }
    var width = 320;
    var height = 100;
    var values = rows.map(function (row) { return analysisNumber(row[key]); });
    var maximum = Math.max.apply(null, values.concat([1]));
    var minimum = Math.min.apply(null, values.concat([0]));
    var range = Math.max(1, maximum - minimum);
    var points = values.map(function (value, index) {
      var x = values.length < 2 ? width / 2 : index / (values.length - 1) * width;
      var y = height - (value - minimum) / range * height;
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    return '<svg class="srw-insight-line-preview" viewBox="0 0 ' + width + " " + height +
      '" role="img" aria-label="' + escHtml(tl("Fixture-by-fixture trend")) +
      '"><polyline points="' + points + '"></polyline></svg>';
  }

  function analysisData(career, analyst, regionFilter, marketValues, playerRatings) {
    var teams = Array.isArray(career.teams) ? career.teams : [];
    var players = Array.isArray(career.players) ? career.players : [];
    var teamById = {};
    var regionNames = {};
    (Array.isArray(career.regions) ? career.regions : []).forEach(function (region) {
      if (region && region.id != null) {
        regionNames[String(region.id)] = region.short || region.name || String(region.id).toUpperCase();
      }
    });
    teams.forEach(function (team) {
      if (team && team.id != null) teamById[String(team.id)] = team;
    });
    var tier = analyst && analyst.tier;
    var tierRank = tier === "best" ? 2 : tier === "mid" ? 1 : 0;
    var analystTeams = teams.filter(function (team) {
      return !!team && team.id != null;
    });
    var accessibleRegions = [];
    var seenRegions = {};
    analystTeams.forEach(function (team) {
      if (team.region == null) return;
      var id = String(team.region);
      if (seenRegions[id]) return;
      seenRegions[id] = true;
      accessibleRegions.push({
        id: id,
        name: regionNames[id] || id
      });
    });
    accessibleRegions.sort(function (a, b) { return a.name.localeCompare(b.name); });
    if (regionFilter !== "all" && !seenRegions[String(regionFilter)]) {
      analysisRegionId = "all";
      regionFilter = "all";
    }
    var scopedTeams = analystTeams.filter(function (team) {
      return regionFilter === "all" || String(team.region) === String(regionFilter);
    });
    var scopedTeamIds = {};
    scopedTeams.forEach(function (team) { scopedTeamIds[String(team.id)] = true; });
    var scopedPlayers = players.filter(function (player) {
      return player && player.id != null && !player.retired && scopedTeamIds[String(player.teamId)];
    });
    var currentRecords = {};
    scopedTeams.forEach(function (team) {
      currentRecords[String(team.id)] = {
        team: team, fixtures: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0
      };
    });
    var lineStats = {};
    (Array.isArray(career.fixtures) ? career.fixtures : []).forEach(function (fixture) {
      if (!fixture || !fixture.played) return;
      var home = currentRecords[String(fixture.homeId)];
      var away = currentRecords[String(fixture.awayId)];
      var homeWins = Number(fixture.homeWins);
      var awayWins = Number(fixture.awayWins);
      var hasSeriesResult = fixture.homeWins != null && fixture.awayWins != null &&
        Number.isFinite(homeWins) && Number.isFinite(awayWins) && homeWins !== awayWins;
      if (hasSeriesResult && home) {
        home.fixtures++;
        home.goalsFor += analysisNumber(fixture.homeGoals);
        home.goalsAgainst += analysisNumber(fixture.awayGoals);
        if (homeWins > awayWins) home.wins++;
        else home.losses++;
      }
      if (hasSeriesResult && away) {
        away.fixtures++;
        away.goalsFor += analysisNumber(fixture.awayGoals);
        away.goalsAgainst += analysisNumber(fixture.homeGoals);
        if (awayWins > homeWins) away.wins++;
        else away.losses++;
      }
      (Array.isArray(fixture.games) ? fixture.games : []).forEach(function (game) {
        if (!game) return;
        [game.homeLines, game.awayLines].forEach(function (side) {
          (Array.isArray(side) ? side : []).forEach(function (line) {
            if (!line || line.id == null) return;
            var id = String(line.id);
            if (!lineStats[id]) lineStats[id] = { points: 0, appearances: 0, pointAppearances: 0 };
            lineStats[id].appearances++;
            if (line.points != null && Number.isFinite(Number(line.points))) {
              lineStats[id].points += Number(line.points);
              lineStats[id].pointAppearances++;
            }
          });
        });
      });
    });
    var playerRows = scopedPlayers.map(function (player) {
      var season = player.season || {};
      var stats = lineStats[String(player.id)] || { points: 0, appearances: 0, pointAppearances: 0 };
      return {
        player: player,
        team: teamById[String(player.teamId)],
        marketValue: marketValues && marketValues[String(player.id)] != null &&
          Number.isFinite(Number(marketValues[String(player.id)]))
          ? Number(marketValues[String(player.id)]) : null,
        rating: playerRatings && playerRatings[String(player.id)] != null &&
          Number.isFinite(Number(playerRatings[String(player.id)]))
          ? Number(playerRatings[String(player.id)]) : null,
        games: analysisNumber(season.games),
        goals: analysisNumber(season.goals),
        assists: analysisNumber(season.assists),
        saves: analysisNumber(season.saves),
        shots: analysisNumber(season.shots),
        mvps: analysisNumber(season.mvps),
        wins: analysisNumber(season.wins),
        losses: analysisNumber(season.losses),
        points: stats.points,
        pointAppearances: stats.pointAppearances,
        lineAppearances: stats.appearances
      };
    });
    var allRegions = {};
    scopedTeams.forEach(function (team) {
      var region = regionNames[String(team.region)] || String(team.region || tl("Unknown region"));
      if (!allRegions[region]) allRegions[region] = {
        region: region, teams: 0, teamsWithData: 0, fixtures: 0, wins: 0, losses: 0,
        goalsFor: 0, goalsAgainst: 0,
        playersWithData: 0, playerGames: 0, playerGoals: 0, playerAssists: 0,
        playerSaves: 0, playerShots: 0, playerMvps: 0, playerWins: 0, playerLosses: 0
      };
      var summary = allRegions[region];
      summary.teams++;
      var record = currentRecords[String(team.id)];
      if (record.fixtures) summary.teamsWithData++;
      summary.fixtures += record.fixtures;
      summary.wins += record.wins;
      summary.losses += record.losses;
      summary.goalsFor += record.goalsFor;
      summary.goalsAgainst += record.goalsAgainst;
    });
    var teamPlayerStats = {};
    playerRows.forEach(function (row) {
      if (!row.team) return;
      var teamId = String(row.team.id);
      if (!teamPlayerStats[teamId]) {
        teamPlayerStats[teamId] = {
          playersWithData: 0, games: 0, goals: 0, assists: 0, saves: 0, shots: 0, mvps: 0, wins: 0, losses: 0
        };
      }
      if (!row.games) return;
      var clubPlayers = teamPlayerStats[teamId];
      clubPlayers.playersWithData++;
      clubPlayers.games += row.games;
      ["goals", "assists", "saves", "shots", "mvps", "wins", "losses"].forEach(function (key) {
        clubPlayers[key] += row[key];
      });
      var region = regionNames[String(row.team.region)] || String(row.team.region || tl("Unknown region"));
      if (allRegions[region]) {
        allRegions[region].playersWithData++;
        allRegions[region].playerGames += row.games;
        ["goals", "assists", "saves", "shots", "mvps", "wins", "losses"].forEach(function (key) {
          var regionKey = key === "goals" ? "playerGoals" : "player" + key.charAt(0).toUpperCase() + key.slice(1);
          allRegions[region][regionKey] += row[key];
        });
      }
    });
    var selectedTeam = scopedTeams.find(function (team) {
      return String(team.id) === String(analysisTeamId);
    }) || scopedTeams.find(function (team) {
      return String(team.id) === String(career.userTeamId);
    }) || scopedTeams[0] || null;
    if (selectedTeam) analysisTeamId = selectedTeam.id;
    var selectedPlayer = analysisSelectedPlayer(
      playerRows, analysisPlayerFilterState("player-analytics")
    );
    var playerById = {};
    playerRows.forEach(function (row) {
      playerById[String(row.player.id)] = row;
    });
    return {
      tierRank: tierRank,
      tierLabel: tierRank === 2 ? tl("Tier III") : tierRank === 1 ? tl("Tier II") : tl("Tier I"),
      teams: scopedTeams,
      teamIds: scopedTeamIds,
      players: playerRows,
      playerById: playerById,
      records: currentRecords,
      teamPlayerStats: teamPlayerStats,
      regions: Object.keys(allRegions).sort().map(function (key) { return allRegions[key]; }),
      accessibleRegions: accessibleRegions,
      regionFilter: regionFilter,
      selectedTeam: selectedTeam,
      selectedPlayer: selectedPlayer,
      teamById: teamById,
      regionNames: regionNames
    };
  }

  function recentPlayerTrend(career, playerId, scopedTeamIds, daysBack, filters) {
    var fixtures = analysisFixtures(career);
    var currentDate = analysisDate(career.currentDate);
    if (currentDate == null) return { rows: [], missing: 0 };
    var offset = Math.max(0, Number(daysBack) || 0);
    var latest = currentDate - offset * 86400000;
    var earliest = latest - 29 * 86400000;
    var rows = [];
    var missing = 0;
    fixtures.forEach(function (entry) {
      var fixture = entry.fixture;
      var date = analysisDate(fixture.date);
      if (!fixture.played || date == null || date < earliest || date > latest ||
          (filters && filters.fixtureId !== "all" &&
            analysisFixtureKey(entry) !== String(filters.fixtureId)) ||
          (filters && filters.month !== "all" &&
            analysisFixtureMonth(fixture) !== filters.month) ||
          (!scopedTeamIds[String(fixture.homeId)] && !scopedTeamIds[String(fixture.awayId)])) return;
      var row = {
        date: fixture.date, goals: 0, assists: 0, saves: 0, shots: 0,
        points: 0, pointLines: 0, mvps: 0, wins: 0, losses: 0, games: 0, teamId: null
      };
      (Array.isArray(fixture.games) ? fixture.games : []).forEach(function (game) {
        if (!game) return;
        [game.homeLines, game.awayLines].forEach(function (side, sideIndex) {
          (Array.isArray(side) ? side : []).forEach(function (line) {
            if (!line || String(line.id) !== String(playerId)) return;
            var lineTeamId = sideIndex === 0 ? fixture.homeId : fixture.awayId;
            if (!scopedTeamIds[String(lineTeamId)]) return;
            row.teamId = lineTeamId;
            row.goals += analysisNumber(line.goals);
            row.assists += analysisNumber(line.assists);
            row.saves += analysisNumber(line.saves);
            row.shots += analysisNumber(line.shots);
            if (line.points != null && Number.isFinite(Number(line.points))) {
              row.points += Number(line.points);
              row.pointLines++;
            }
            row.games++;
          });
        });
      });
      if (row.games) {
        var opponentId = String(row.teamId) === String(fixture.homeId)
          ? fixture.awayId : fixture.homeId;
        if (filters && filters.opponentId !== "all" &&
            String(opponentId) !== String(filters.opponentId)) return;
        if (String(fixture.mvpId) === String(playerId)) row.mvps = 1;
        if (row.teamId != null && analysisNumber(fixture.homeWins) !== analysisNumber(fixture.awayWins)) {
          var homePlayer = String(row.teamId) === String(fixture.homeId);
          var playerWon = homePlayer
            ? analysisNumber(fixture.homeWins) > analysisNumber(fixture.awayWins)
            : analysisNumber(fixture.awayWins) > analysisNumber(fixture.homeWins);
          if (playerWon) row.wins = 1;
          else row.losses = 1;
        }
        rows.push(row);
      }
      else if (!Array.isArray(fixture.games) || !fixture.games.some(function (game) {
        return game && ((Array.isArray(game.homeLines) && game.homeLines.length) ||
          (Array.isArray(game.awayLines) && game.awayLines.length));
      })) missing++;
    });
    rows.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    return { rows: rows, missing: missing };
  }

  function summarizePlayerPeriod(rows) {
    var summary = {
      count: rows.length, goals: 0, assists: 0, saves: 0, shots: 0,
      points: 0, scoreCount: 0
    };
    rows.forEach(function (row) {
      ["goals", "assists", "saves", "shots"].forEach(function (key) {
        summary[key] += row[key];
      });
      if (row.pointLines) {
        summary.points += row.points;
        summary.scoreCount++;
      }
    });
    return summary;
  }

  function playerOutcomeStats(career, playerId, scopedTeamIds, filters) {
    var summary = {
      wins: { count: 0, goals: 0, assists: 0, saves: 0, shots: 0, points: 0, pointFixtures: 0 },
      losses: { count: 0, goals: 0, assists: 0, saves: 0, shots: 0, points: 0, pointFixtures: 0 }
    };
    analysisFixtures(career).forEach(function (entry) {
      var fixture = entry.fixture;
      if (!fixture || !fixture.played) return;
      if (filters && filters.fixtureId !== "all" &&
          analysisFixtureKey(entry) !== String(filters.fixtureId)) return;
      if (filters && filters.month !== "all" &&
          analysisFixtureMonth(fixture) !== filters.month) return;
      var homeWins = analysisNumber(fixture.homeWins);
      var awayWins = analysisNumber(fixture.awayWins);
      if (homeWins === awayWins) return;
      var winningSide = homeWins > awayWins ? "home" : "away";
      var stats = { goals: 0, assists: 0, saves: 0, shots: 0, points: 0, pointLines: 0, teamId: null, lines: 0 };
      (Array.isArray(fixture.games) ? fixture.games : []).forEach(function (game) {
        if (!game) return;
        [game.homeLines, game.awayLines].forEach(function (side, sideIndex) {
          (Array.isArray(side) ? side : []).forEach(function (line) {
            if (!line || String(line.id) !== String(playerId)) return;
            stats.teamId = sideIndex === 0 ? fixture.homeId : fixture.awayId;
            stats.goals += analysisNumber(line.goals);
            stats.assists += analysisNumber(line.assists);
            stats.saves += analysisNumber(line.saves);
            stats.shots += analysisNumber(line.shots);
            if (line.points != null && Number.isFinite(Number(line.points))) {
              stats.points += Number(line.points);
              stats.pointLines++;
            }
            stats.lines++;
          });
        });
      });
      if (!stats.lines || stats.teamId == null || !scopedTeamIds[String(stats.teamId)]) return;
      var opponentId = String(stats.teamId) === String(fixture.homeId)
        ? fixture.awayId : fixture.homeId;
      if (filters && filters.opponentId !== "all" &&
          String(opponentId) !== String(filters.opponentId)) return;
      var won = (winningSide === "home" && String(stats.teamId) === String(fixture.homeId)) ||
        (winningSide === "away" && String(stats.teamId) === String(fixture.awayId));
      var group = summary[won ? "wins" : "losses"];
      group.count++;
      ["goals", "assists", "saves", "shots"].forEach(function (key) { group[key] += stats[key]; });
      if (stats.pointLines) {
        group.points += stats.points;
        group.pointFixtures++;
      }
    });
    return summary;
  }

  function analysisClubForm(allFixtures, teamId) {
    var fixtures = allFixtures.filter(function (entry) {
      var fixture = entry.fixture;
      return fixture && fixture.played &&
        fixture.homeWins != null && fixture.awayWins != null &&
        Number.isFinite(Number(fixture.homeWins)) && Number.isFinite(Number(fixture.awayWins)) &&
        Number(fixture.homeWins) !== Number(fixture.awayWins) &&
        (String(fixture.homeId) === String(teamId) || String(fixture.awayId) === String(teamId));
    }).sort(function (a, b) {
      return String(a.fixture.date || "").localeCompare(String(b.fixture.date || "")) ||
        String(analysisFixtureKey(a)).localeCompare(String(analysisFixtureKey(b)));
    }).slice(-5);
    return fixtures.map(function (entry) {
      var fixture = entry.fixture;
      var home = String(fixture.homeId) === String(teamId);
      var ownWins = analysisNumber(home ? fixture.homeWins : fixture.awayWins);
      var opponentWins = analysisNumber(home ? fixture.awayWins : fixture.homeWins);
      var result = ownWins > opponentWins ? "W" : "L";
      return { result: result, date: fixture.date || "" };
    });
  }

  function analysisTeamRecord(team, entries, filters) {
    var record = {
      team: team, fixtures: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0
    };
    entries.forEach(function (entry) {
      var fixture = entry.fixture;
      if (!fixture || !fixture.played ||
          fixture.homeWins == null || fixture.awayWins == null ||
          !Number.isFinite(Number(fixture.homeWins)) ||
          !Number.isFinite(Number(fixture.awayWins)) ||
          Number(fixture.homeWins) === Number(fixture.awayWins) ||
          (filters.fixtureId !== "all" &&
            analysisFixtureKey(entry) !== String(filters.fixtureId)) ||
          (filters.month !== "all" &&
            analysisFixtureMonth(fixture) !== filters.month)) return;
      var home = String(fixture.homeId) === String(team.id);
      var away = String(fixture.awayId) === String(team.id);
      if (!home && !away) return;
      var opponentId = home ? fixture.awayId : fixture.homeId;
      if (filters.opponentId !== "all" &&
          String(opponentId) !== String(filters.opponentId)) return;
      record.fixtures++;
      record.goalsFor += analysisNumber(home ? fixture.homeGoals : fixture.awayGoals);
      record.goalsAgainst += analysisNumber(home ? fixture.awayGoals : fixture.homeGoals);
      var ownWins = analysisNumber(home ? fixture.homeWins : fixture.awayWins);
      var opponentWins = analysisNumber(home ? fixture.awayWins : fixture.homeWins);
      if (ownWins > opponentWins) record.wins++;
      else record.losses++;
    });
    return record;
  }

  function analysisTeamFixtureInScope(team, entry, filters, season) {
    var fixture = entry.fixture;
    if (!fixture || !fixture.played ||
        (season != null && String(entry.season) !== String(season)) ||
        (filters && filters.fixtureId !== "all" &&
          analysisFixtureKey(entry) !== String(filters.fixtureId)) ||
        (filters && filters.month !== "all" &&
          analysisFixtureMonth(fixture) !== filters.month)) return null;
    var home = String(fixture.homeId) === String(team.id);
    var away = String(fixture.awayId) === String(team.id);
    if (!home && !away) return null;
    var opponentId = home ? fixture.awayId : fixture.homeId;
    if (filters && filters.opponentId !== "all" &&
        String(opponentId) !== String(filters.opponentId)) return null;
    return { fixture: fixture, home: home };
  }

  function analysisTeamGoals(team, entries, filters, season) {
    var totals = { fixtures: 0, goalsFor: 0, goalsAgainst: 0, complete: true };
    entries.forEach(function (entry) {
      var scopedFixture = analysisTeamFixtureInScope(team, entry, filters, season);
      if (!scopedFixture) return;
      var fixture = scopedFixture.fixture;
      var home = scopedFixture.home;
      if (fixture.homeGoals == null || fixture.homeGoals === "" ||
          fixture.awayGoals == null || fixture.awayGoals === "" ||
          !Number.isFinite(Number(fixture.homeGoals)) ||
          !Number.isFinite(Number(fixture.awayGoals))) {
        totals.complete = false;
        return;
      }
      totals.fixtures++;
      totals.goalsFor += analysisNumber(home ? fixture.homeGoals : fixture.awayGoals);
      totals.goalsAgainst += analysisNumber(home ? fixture.awayGoals : fixture.homeGoals);
    });
    return totals.fixtures && totals.complete ? totals : null;
  }

  function analysisTeamGoalParticipationScope(team, entries, filters, season) {
    var totals = {
      fixtures: 0, recordedFixtures: 0, recordedGoalsFor: 0,
      recordedFixtureIds: Object.create(null)
    };
    entries.forEach(function (entry) {
      var scopedFixture = analysisTeamFixtureInScope(team, entry, filters, season);
      if (!scopedFixture) return;
      var fixture = scopedFixture.fixture;
      var home = scopedFixture.home;
      totals.fixtures++;
      if (fixture.homeGoals == null || fixture.homeGoals === "" ||
          fixture.awayGoals == null || fixture.awayGoals === "" ||
          !Number.isFinite(Number(fixture.homeGoals)) ||
          !Number.isFinite(Number(fixture.awayGoals))) {
        return;
      }
      var goalsFor = analysisNumber(home ? fixture.homeGoals : fixture.awayGoals);
      var teamLineKey = home ? "homeLines" : "awayLines";
      var games = fixture.games;
      var hasTeamLines = Array.isArray(games) && games.some(function (game) {
        return game && Array.isArray(game[teamLineKey]) && game[teamLineKey].length > 0;
      });
      var hasCompleteLines = !fixture.compact && Array.isArray(games) &&
        games.length > 0 && hasTeamLines && games.every(function (game) {
          return game && Array.isArray(game[teamLineKey]);
        });
      if (hasCompleteLines) {
        totals.recordedFixtures++;
        totals.recordedGoalsFor += goalsFor;
        totals.recordedFixtureIds[analysisFixtureKey(entry)] = true;
      }
    });
    return totals.fixtures ? totals : null;
  }

  function analysisFindEvent(events, id) {
    return (Array.isArray(events) ? events : []).find(function (event) {
      return event && event.id != null && String(event.id) === String(id);
    }) || null;
  }

  function analysisFixtureEventInfo(career, fixture) {
    function eventInfo(type, id, events) {
      var event = analysisFindEvent(events, id);
      return {
        key: type + ":" + String(id),
        name: event && event.name || fixture.eventName ||
          tl("Unresolved Event {id}", { id: id })
      };
    }

    if (fixture.xevId != null) {
      var majorEvents = career.uxMajors && career.uxMajors.events;
      var major = analysisFindEvent(majorEvents, fixture.xevId);
      if (major && major.swiss && major.openId != null) {
        var open = analysisFindEvent(career.events, major.openId);
        if (!open && career.regionEvents) {
          Object.keys(career.regionEvents).some(function (regionId) {
            open = analysisFindEvent(career.regionEvents[regionId], major.openId);
            return !!open;
          });
        }
        if (open) return { key: "event:" + String(open.id), name: open.name };
      }
      return eventInfo("major", fixture.xevId, majorEvents);
    }
    if (fixture.ctId != null) {
      return eventInfo(
        "custom-tournament", fixture.ctId,
        career.customTournaments && career.customTournaments.events
      );
    }
    if (fixture.cupId != null) {
      var tierB = career.tierB || {};
      var cup = analysisFindEvent(tierB.cups, fixture.cupId) ||
        (Array.isArray(tierB.history) ? tierB.history : []).find(function (entry) {
          return entry && entry.cupId != null &&
            String(entry.cupId) === String(fixture.cupId);
        });
      return {
        key: "cup:" + String(fixture.cupId),
        name: cup && cup.name || fixture.eventName ||
          tl("Unresolved Event {id}", { id: fixture.cupId })
      };
    }
    if (fixture.promoId != null) {
      return { key: "promotion:" + String(fixture.promoId), name: tl("Promotion Group") };
    }
    if (fixture.invId != null) {
      return eventInfo(
        "invitational", fixture.invId,
        career.uxClub && career.uxClub.inv
      );
    }
    if (fixture.eventId != null) {
      var event = analysisFindEvent(career.events, fixture.eventId);
      if (!event && career.regionEvents) {
        Object.keys(career.regionEvents).some(function (regionId) {
          event = analysisFindEvent(career.regionEvents[regionId], fixture.eventId);
          return !!event;
        });
      }
      if (!event) event = analysisFindEvent(
        career.uxMajors && career.uxMajors.events, fixture.eventId
      );
      if (!event) event = analysisFindEvent(
        career.customTournaments && career.customTournaments.events, fixture.eventId
      );
      if (event) return { key: "event:" + String(fixture.eventId), name: event.name };
      return eventInfo("event", fixture.eventId, []);
    }
    if (fixture.eventName) {
      return { key: "event-name:" + fixture.eventName, name: fixture.eventName };
    }
    return { key: "non-event", name: tl("League / non-event fixtures") };
  }

  function analysisGoalParticipationEventCoverage(team, entries, filters, season, career) {
    var scope = analysisTeamGoalParticipationScope(team, entries, filters, season);
    if (!scope) return [];
    var groups = {};
    entries.forEach(function (entry) {
      var scopedFixture = analysisTeamFixtureInScope(team, entry, filters, season);
      if (!scopedFixture) return;
      var fixture = scopedFixture.fixture;
      var event = analysisFixtureEventInfo(career, fixture);
      if (!groups[event.key]) {
        groups[event.key] = {
          event: event.name, recorded: 0, compacted: 0, incomplete: 0, total: 0
        };
      }
      var group = groups[event.key];
      group.total++;
      if (scope.recordedFixtureIds[analysisFixtureKey(entry)]) group.recorded++;
      else if (fixture.compact) group.compacted++;
      else group.incomplete++;
    });
    return Object.keys(groups).map(function (key) {
      return groups[key];
    }).sort(function (a, b) {
      return b.total - a.total || a.event.localeCompare(b.event);
    });
  }

  function analysisTeamGameGoals(team, entries, filters, season) {
    var totals = { fixtures: 0, games: 0, goalsFor: 0, goalsAgainst: 0, complete: true };
    entries.forEach(function (entry) {
      var fixture = entry.fixture;
      if (!fixture || !fixture.played ||
          (season != null && String(entry.season) !== String(season)) ||
          (filters && filters.fixtureId !== "all" &&
            analysisFixtureKey(entry) !== String(filters.fixtureId)) ||
          (filters && filters.month !== "all" &&
            analysisFixtureMonth(fixture) !== filters.month)) return;
      var home = String(fixture.homeId) === String(team.id);
      var away = String(fixture.awayId) === String(team.id);
      if (!home && !away) return;
      var opponentId = home ? fixture.awayId : fixture.homeId;
      if (filters && filters.opponentId !== "all" &&
          String(opponentId) !== String(filters.opponentId)) return;
      if (fixture.homeGoals == null || fixture.homeGoals === "" ||
          fixture.awayGoals == null || fixture.awayGoals === "" ||
          !Number.isFinite(Number(fixture.homeGoals)) ||
          !Number.isFinite(Number(fixture.awayGoals))) {
        totals.complete = false;
        return;
      }
      var gameCount = 0;
      if (Array.isArray(fixture.games) && fixture.games.length) {
        gameCount = fixture.games.filter(Boolean).length;
        if (gameCount !== fixture.games.length) totals.complete = false;
      } else {
        var homeWins = Number(fixture.homeWins);
        var awayWins = Number(fixture.awayWins);
        if (Number.isFinite(homeWins) && Number.isFinite(awayWins) &&
            homeWins >= 0 && awayWins >= 0) {
          gameCount = homeWins + awayWins;
        }
      }
      if (!gameCount) {
        totals.complete = false;
        return;
      }
      totals.fixtures++;
      totals.games += gameCount;
      totals.goalsFor += analysisNumber(home ? fixture.homeGoals : fixture.awayGoals);
      totals.goalsAgainst += analysisNumber(home ? fixture.awayGoals : fixture.homeGoals);
    });
    return totals.fixtures && totals.games && totals.complete ? totals : null;
  }

  function analysisPlayerGoalContributions(matches, playerId, teamId, season, fixtureIds) {
    var teamGames = 0;
    var goals = 0;
    var assists = 0;
    matches.forEach(function (match) {
      if (season != null && String(match.season) !== String(season)) return;
      if (fixtureIds && !fixtureIds[String(match.fixtureId)]) return;
      if (String(match.teamId) !== String(teamId)) return;
      teamGames += analysisNumber(match.games);
      if (match.goalStatsRecorded) {
        goals += analysisNumber(match.goals);
        assists += analysisNumber(match.assists);
        return;
      }
      [match.scorerIds, match.assistIds].forEach(function (ids, index) {
        if (!Array.isArray(ids)) return;
        var count = ids.filter(function (id) {
          return String(id) === String(playerId);
        }).length;
        if (index === 0) goals += count;
        else assists += count;
      });
    });
    return teamGames > 0 ? goals + assists : null;
  }

  function analysisRankingRows(data, filteredRows, filters, season) {
    var useFilteredMatches = filters.opponentId !== "all" ||
      filters.fixtureId !== "all" || filters.month !== "all";
    return data.players.map(function (playerRow) {
      var row = Object.assign({}, playerRow);
      var recordedMatches = filteredRows[String(playerRow.player.id)] || [];
      var fixtureMatches = useFilteredMatches
        ? recordedMatches
        : recordedMatches.filter(function (match) {
          return String(match.season) === String(season);
        });
      row.fixtureStats = analysisPlayerFixtureStats(fixtureMatches);
      row.filteredMatchStats = useFilteredMatches;
      if (useFilteredMatches) {
        if (!recordedMatches.length) return null;
        row.games = 0;
        row.goals = 0;
        row.assists = 0;
        row.saves = 0;
        row.shots = 0;
        row.mvps = 0;
        row.wins = 0;
        row.losses = 0;
        row.points = 0;
        row.pointAppearances = 0;
        row.lineAppearances = 0;
        recordedMatches.forEach(function (match) {
          ["games", "goals", "assists", "saves", "shots", "mvps", "wins",
            "losses", "points", "pointAppearances"].forEach(function (key) {
            row[key] += analysisNumber(match[key]);
          });
        });
        row.lineAppearances = row.games;
      }
      if (!row.games) return null;
      return row;
    }).filter(Boolean);
  }

  function analysisLeaderboard(rows, metric, order) {
    var validRows = rows.map(function (row) {
      return { row: row, value: analysisMetricValue(row, metric) };
    }).filter(function (item) {
      return item.value != null && Number.isFinite(item.value);
    });
    validRows.sort(function (a, b) {
      var difference = a.value - b.value;
      return (order === "asc" ? difference : -difference) ||
        String(a.row.player.name).localeCompare(String(b.row.player.name));
    });
    return validRows;
  }

  function analysisLeaderboardHtml(rows, metric, order) {
    var ranked = analysisLeaderboard(rows, metric, order);
    var visible = ranked.slice(0, 10);
    if (!visible.length) {
      return '<section class="srw-analysis-chart"><h2>' + escHtml(tl("Player rankings")) +
        '</h2><p class="srw-chart-caption">' +
        escHtml(tl("No players have recorded data for this stat.")) +
        "</p></section>";
    }
    var maxValue = Math.max.apply(null, visible.map(function (item) {
      return Math.abs(item.value);
    }).concat([1]));
    return '<section class="srw-analysis-chart"><h2>' +
      escHtml(tl(order === "asc" ? "Lowest ranked players" : "Top players")) +
      " · " + escHtml(tl(analysisMetricLabel(metric))) +
      '</h2><div class="srw-leaderboard">' + visible.map(function (item, index) {
        var value = Number(item.value.toFixed(2));
        var displayValue = analysisMetricDisplayValue(metric, value, item.row);
        var playerName = item.row.player.name;
        var teamName = item.row.team ? item.row.team.name : tl("Unknown");
        var details = playerName + " — " + teamName + " · " +
          tl(analysisMetricLabel(metric)) + ": " + displayValue;
        return '<div class="srw-leaderboard-row" title="' + escHtml(details) +
          '"><b class="srw-rank">#' + (index + 1) +
          '</b><span class="srw-leaderboard-player"><strong>' + escHtml(playerName) +
          '</strong><small>' + escHtml(teamName) + "</small></span><i title=\"" +
          escHtml(details) + "\"><b style=\"width:" +
          Math.max(value ? 2 : 0, Math.round(Math.abs(value) / maxValue * 100)) +
          '%\"></b></i><strong class="srw-leaderboard-value">' +
          escHtml(displayValue) + "</strong></div>";
      }).join("") + "</div></section>";
  }

  function analysisPage() {
    var model = S && S.staffRework;
    var career = typeof C === "function" ? C() : null;
    var role = model && (model.roles || []).find(function (entry) {
      return entry && entry.key === "data_analyst";
    });
    var analyst = role && Array.isArray(role.hired) ? role.hired[0] : null;
    var base = '<main class="srw-page srw-analysis"><div class="srw-layout"><header class="srw-head">' +
      '<div class="srw-title"><h1>' + escHtml(tl("Analysis")) + '</h1><p>' +
      escHtml(tl("Explore recorded club and player performance from this career.")) + "</p></div></header>";
    if (!analyst) {
      return base + '<section class="srw-analysis-lock"><h2>' + escHtml(tl("Analysis is locked")) +
        "</h2><p>" + escHtml(tl("Hire a Data Analyst to unlock analysis for your club and players.")) +
        '</p><button class="btn primary" type="button" data-action="tab" data-tab="staff-rework">' +
        escHtml(tl("Go to Staff")) + "</button></section></div></main>";
    }
    if (!career || !Array.isArray(career.teams) || !Array.isArray(career.players)) {
      return base + '<section class="srw-analysis-lock"><h2>' + escHtml(tl("Career data unavailable")) +
        "</h2><p>" + escHtml(tl("The game has not provided the team and player data needed for this analysis.")) +
        "</p></section></div></main>";
    }
    analysisRegionId = "all";
    analysisOpponentId = "all";
    analysisPeriod = "fixture";
    analysisFixtureId = "all";
    analysisMonth = "all";
    var data = analysisData(
      career, analyst, analysisRegionId, S.staffRework && S.staffRework.marketValues,
      S.staffRework && S.staffRework.playerRatings
    );
    Object.keys(analysisPlayerFilterStates).forEach(function (context) {
      var state = analysisPlayerFilterState(context);
      if (["all", "club", "other"].indexOf(state.group) < 0) state.group = "all";
      if (state.playstyle !== "all" && !(Array.isArray(model.playstyleOptions) &&
          model.playstyleOptions.some(function (style) {
            return style && style.id === state.playstyle;
          }))) state.playstyle = "all";
      if (state.group === "other" && !data.players.some(function (row) {
        return !analysisIsUserPlayer(row.player, career.userPlayerId) &&
          row.team && String(row.team.id) !== String(career.userTeamId);
      })) state.group = "all";
      if (state.region !== "all" && !data.accessibleRegions.some(function (region) {
        return String(region.id) === String(state.region);
      })) state.region = "all";
      var selectedPlayerRow = state.playerId == null ? null : data.players.find(function (row) {
        return String(row.player.id) === String(state.playerId);
      });
      if (state.playerId != null && (!selectedPlayerRow ||
          analysisIsUserPlayer(selectedPlayerRow.player, career.userPlayerId))) {
        state.playerId = null;
        state.playerSource = "club";
        state.searchQuery = null;
      }
    });
    if (analysisTeamRegion !== "all" && !data.accessibleRegions.some(function (region) {
      return String(region.id) === String(analysisTeamRegion);
    })) analysisTeamRegion = "all";
    analysisInsightModels = [];
    var overviewExtraModels = [];
    if (!data.teams.length) {
      return base + '<section class="srw-analysis-lock"><h2>' + escHtml(tl("No clubs available")) +
        "</h2><p>" + escHtml(tl("The current career has no clubs with recorded data.")) +
        "</p></section></div></main>";
    }
    var teamIds = data.teamIds;
    var availableFixtures = analysisFixtures(career).filter(function (entry) {
      var fixture = entry.fixture;
      if (!fixture || !fixture.played) return false;
      var homeInScope = !!teamIds[String(fixture.homeId)];
      var awayInScope = !!teamIds[String(fixture.awayId)];
      if (!homeInScope && !awayInScope) return false;
      return true;
    });
    var filteredFixtures = availableFixtures.filter(function (entry) {
      var fixture = entry.fixture;
      return analysisOpponentId === "all" ||
        String(fixture.homeId) === String(analysisOpponentId) ||
        String(fixture.awayId) === String(analysisOpponentId);
    });
    var filters = {
      opponentId: analysisOpponentId,
      fixtureId: analysisPeriod === "fixture" ? analysisFixtureId : "all",
      month: analysisPeriod === "monthly" ? analysisMonth : "all"
    };
    var filteredPlayerRows = analysisFilteredPlayerRows(career, data, filters);
    var groupedPlayerRows = analysisGroupPlayerRows(filteredPlayerRows, analysisPeriod, data.teamById);
    var rankedPlayers = analysisRankingRows(data, filteredPlayerRows, filters, career.season);
    var hasMatchFilters = filters.opponentId !== "all" ||
      filters.fixtureId !== "all" || filters.month !== "all";
    var activeRecords = data.records;
    var activeTeamPlayerStats = data.teamPlayerStats;
    var regionStats = data.regions;
    var activeTeamGameStats = {};
    if (hasMatchFilters) {
      activeRecords = {};
      activeTeamPlayerStats = {};
      var activeRegionMap = {};
      data.teams.forEach(function (team) {
        var teamId = String(team.id);
        var record = analysisTeamRecord(team, availableFixtures, filters);
        activeRecords[teamId] = record;
        activeTeamPlayerStats[teamId] = {
          playersWithData: 0, games: 0, goals: 0, assists: 0, saves: 0,
          shots: 0, mvps: 0, wins: 0, losses: 0
        };
        var region = data.regionNames[String(team.region)] ||
          String(team.region || tl("Unknown region"));
        if (!activeRegionMap[region]) {
          activeRegionMap[region] = {
            region: region, teams: 0, teamsWithData: 0, fixtures: 0, wins: 0,
            goalsFor: 0, goalsAgainst: 0, playersWithData: 0, playerGames: 0,
            playerGoals: 0, playerAssists: 0, playerSaves: 0, playerShots: 0,
            playerMvps: 0, playerWins: 0, playerLosses: 0
          };
        }
        var regionSummary = activeRegionMap[region];
        regionSummary.teams++;
        if (record.fixtures) regionSummary.teamsWithData++;
        ["fixtures", "wins", "goalsFor", "goalsAgainst"].forEach(function (key) {
          regionSummary[key] += record[key];
        });
      });
      data.players.forEach(function (playerRow) {
        var team = playerRow.team;
        if (!team) return;
        var teamStats = activeTeamPlayerStats[String(team.id)];
        var regionName = data.regionNames[String(team.region)] ||
          String(team.region || tl("Unknown region"));
        var regionSummary = activeRegionMap[regionName];
        if (!teamStats || !regionSummary) return;
        var matches = filteredPlayerRows[String(playerRow.player.id)] || [];
        var playerStats = {
          games: 0, goals: 0, assists: 0, saves: 0, shots: 0, mvps: 0, wins: 0, losses: 0
        };
        matches.forEach(function (match) {
          Object.keys(playerStats).forEach(function (key) {
            playerStats[key] += analysisNumber(match[key]);
          });
        });
        if (!playerStats.games) return;
        teamStats.playersWithData++;
        regionSummary.playersWithData++;
        teamStats.games += playerStats.games;
        regionSummary.playerGames += playerStats.games;
        ["goals", "assists", "saves", "shots", "mvps", "wins", "losses"].forEach(function (key) {
          teamStats[key] += playerStats[key];
          var regionKey = key === "goals" ? "playerGoals" :
            "player" + key.charAt(0).toUpperCase() + key.slice(1);
          regionSummary[regionKey] += playerStats[key];
        });
      });
      regionStats = Object.keys(activeRegionMap).sort().map(function (key) {
        return activeRegionMap[key];
      });
    }
    data.teams.forEach(function (team) {
      activeTeamGameStats[String(team.id)] = analysisTeamGameGoals(
        team, availableFixtures, hasMatchFilters ? filters : null,
        hasMatchFilters ? null : career.season
      );
    });
    data.players.forEach(function (row) {
      var totals = row.team
        ? analysisTeamGoals(row.team, availableFixtures, null, career.season) : null;
      var teamGameTotals = row.team
        ? activeTeamGameStats[String(row.team.id)] : null;
      var participationScope = row.team
        ? analysisTeamGoalParticipationScope(row.team, availableFixtures, null, career.season)
        : null;
      row.teamGoalsAgainst = totals ? totals.goalsAgainst : null;
      row.teamGoalsAgainstPerGame = teamGameTotals && teamGameTotals.games
        ? teamGameTotals.goalsAgainst / teamGameTotals.games : null;
      row.teamGoalsAgainstGames = teamGameTotals ? teamGameTotals.games : 0;
      row.recordedTeamGoals = participationScope
        ? participationScope.recordedGoalsFor : null;
      row.goalParticipationCoverage = participationScope
        ? {
          recorded: participationScope.recordedFixtures,
          total: participationScope.fixtures
        }
        : null;
      row.recordedGoalContributions = row.team && participationScope
        ? analysisPlayerGoalContributions(
          filteredPlayerRows[String(row.player.id)] || [],
          row.player.id, row.team.id, career.season,
          participationScope.recordedFixtureIds
        )
        : null;
    });
    rankedPlayers.forEach(function (row) {
      var totals = row.team
        ? analysisTeamGoals(
          row.team, availableFixtures, hasMatchFilters ? filters : null,
          hasMatchFilters ? null : career.season
        )
        : null;
      var teamGameTotals = row.team
        ? activeTeamGameStats[String(row.team.id)] : null;
      var participationScope = row.team
        ? analysisTeamGoalParticipationScope(
          row.team, availableFixtures, hasMatchFilters ? filters : null,
          hasMatchFilters ? null : career.season
        )
        : null;
      row.teamGoalsAgainst = totals ? totals.goalsAgainst : null;
      row.teamGoalsAgainstPerGame = teamGameTotals && teamGameTotals.games
        ? teamGameTotals.goalsAgainst / teamGameTotals.games : null;
      row.teamGoalsAgainstGames = teamGameTotals ? teamGameTotals.games : 0;
      row.recordedTeamGoals = participationScope
        ? participationScope.recordedGoalsFor : null;
      row.goalParticipationCoverage = participationScope
        ? {
          recorded: participationScope.recordedFixtures,
          total: participationScope.fixtures
        }
        : null;
      row.recordedGoalContributions = row.team && participationScope
        ? analysisPlayerGoalContributions(
          filteredPlayerRows[String(row.player.id)] || [],
          row.player.id, row.team.id, hasMatchFilters ? null : career.season,
          participationScope.recordedFixtureIds
        )
        : null;
    });
    function playerPopulationFor(context) {
      var state = analysisPlayerFilterState(context);
      return analysisFilterPlayerRows(
        rankedPlayers, career.userTeamId, state.group, state.region,
        state.playstyle, career.playstyles, career.userPlayerId, true
      );
    }
    function playerFor(context) {
      return analysisSelectedPlayer(playerPopulationFor(context), analysisPlayerFilterState(context));
    }
    var playerAnalyticsState = analysisPlayerFilterState("player-analytics");
    var playerPopulation = playerPopulationFor("player-analytics");
    var playerTablePopulation = analysisFilterPlayerRows(
      rankedPlayers, career.userTeamId, playerAnalyticsState.group,
      playerAnalyticsState.region, playerAnalyticsState.playstyle,
      career.playstyles, career.userPlayerId, false
    );
    var selectedRecord = data.selectedTeam && activeRecords[String(data.selectedTeam.id)];
    var player = playerFor("player-analytics");
    if (hasMatchFilters && player) {
      var selectedFilteredPlayer = rankedPlayers.find(function (row) {
        return String(row.player.id) === String(player.player.id);
      });
      player = selectedFilteredPlayer || Object.assign({}, player, {
        games: 0, goals: 0, assists: 0, saves: 0, shots: 0, mvps: 0,
        wins: 0, losses: 0, points: 0, pointAppearances: 0, lineAppearances: 0
      });
    }
    var recentTrend = player ? recentPlayerTrend(career, player.player.id, teamIds, 0, filters) : { rows: [], missing: 0 };
    var outcomeStats = player ? playerOutcomeStats(career, player.player.id, teamIds, filters) : null;
    var selectedRegionName = data.selectedTeam
      ? data.regionNames[String(data.selectedTeam.region)] ||
        String(data.selectedTeam.region || tl("Unknown region"))
      : "";
    var clubRegionReport = analysisClubRegionAverageReport(
      data.selectedTeam, data.teams, activeRecords, activeTeamPlayerStats,
      activeTeamGameStats, selectedRegionName
    );
    if (clubRegionReport) overviewExtraModels.push(clubRegionReport);
    var attackDefensePoints = analysisClubAttackDefensePoints(
      data.teams, activeRecords, activeTeamGameStats, career.userTeamId
    );
    if (attackDefensePoints.length >= 2) {
      var selectedClubPoint = attackDefensePoints.find(function (point) {
        return point.isUserClub;
      });
      var attackDefenseStatus = selectedClubPoint
        ? tl("Your club: {fixtures} fixtures · {clubs} clubs shown", {
          fixtures: selectedClubPoint.fixtures,
          clubs: attackDefensePoints.length
        })
        : tl("Your club unavailable · {clubs} accessible clubs shown", {
          clubs: attackDefensePoints.length
        });
      var attackDefenseCommentary = selectedClubPoint
        ? [tl("{club} scores {forRate} and concedes {againstRate} goals per individual game across {fixtures} fixtures ({wins}-{losses}).", {
          club: selectedClubPoint.team.name,
          forRate: analysisRate(selectedClubPoint.goalsFor, 1),
          againstRate: analysisRate(selectedClubPoint.goalsAgainst, 1),
          fixtures: selectedClubPoint.fixtures,
          wins: selectedClubPoint.wins,
          losses: selectedClubPoint.losses
        })]
        : [tl("Your club has no complete team goals and individual-game sample; the chart shows the other accessible clubs.")];
      overviewExtraModels.push({
        id: "club-attack-defense",
        title: "Club Attack vs Defense",
        previewStatus: attackDefenseStatus,
        previewHtml: analysisClubAttackDefenseChart(attackDefensePoints, true),
        commentary: attackDefenseCommentary,
        note: "Only accessible clubs with complete team goals and individual-game counts are plotted. Compact fixtures can be included when their series game counts are retained.",
        detailHtml: analysisClubAttackDefenseChart(attackDefensePoints, false)
      });
    }
    var playerScopeState = analysisPlayerFilterState("player-scope-average");
    var playerScopePlayer = playerFor("player-scope-average");
    var playerScopeReport = playerScopePlayer
      ? analysisPlayerScopeAverageReport(
        playerScopePlayer, playerPopulationFor("player-scope-average"), playerScopeState.group
      ) : null;
    var tabs = [
      ["overview", "Overview"],
      ["club", "Team Analytics"],
      ["players", "Player Analytics"],
      ["preferences", "Analysis Preferences"]
    ].map(function (item) {
      return '<button type="button" class="srw-analysis-tab' + (analysisView === item[0] ? " active" : "") +
        '" data-srw-analysis-view="' + item[0] + '">' + escHtml(tl(item[1])) + "</button>";
    }).join("");
    var sortedTeams = data.teams.slice().sort(function (a, b) {
      return String(a.region).localeCompare(String(b.region)) || String(a.name).localeCompare(String(b.name));
    });
    function teamChoiceLabel(team) {
      return (data.regionNames[String(team.region)] || String(team.region || "")) +
        " — " + team.name;
    }
    var allTeamChoices = analysisSearchChoices(sortedTeams, function (team) {
      return team.id;
    }, teamChoiceLabel);
    var teamChoices = analysisSearchChoices(sortedTeams.filter(function (team) {
      return analysisTeamRegion === "all" ||
        String(team.region) === String(analysisTeamRegion);
    }), function (team) {
      return team.id;
    }, teamChoiceLabel);
    var selectedTeamChoice = allTeamChoices.find(function (choice) {
      return data.selectedTeam && choice.id === String(data.selectedTeam.id);
    });
    var clubPlayerRows = data.players.filter(function (row) {
      return row.team && String(row.team.id) === String(career.userTeamId);
    }).sort(function (a, b) {
      return String(a.player.name).localeCompare(String(b.player.name));
    });
    var hasExternalPlayers = data.players.some(function (row) {
      return !analysisIsUserPlayer(row.player, career.userPlayerId) &&
        row.team && String(row.team.id) !== String(career.userTeamId);
    });
    function playerFilterControl(context, selectedPlayer) {
      var state = analysisPlayerFilterState(context);
      function sortedPlayerRows(group) {
        return analysisFilterPlayerRows(
          data.players, career.userTeamId, group, state.region,
          state.playstyle, career.playstyles, career.userPlayerId, true
        ).sort(function (a, b) {
        return String(a.player.name).localeCompare(String(b.player.name));
        });
      }
      var externalPlayerRows = sortedPlayerRows("other");
      var clubPlayerChoices = sortedPlayerRows("club");
      var searchPlayerRows = sortedPlayerRows(state.group);
      var playerChoices = analysisSearchChoices(searchPlayerRows, function (row) {
        return row.player.id;
      }, function (row) {
        return row.player.name + (row.team ? " — " + row.team.name : "");
      });
      var selectedPlayerChoice = playerChoices.find(function (choice) {
        return selectedPlayer && choice.id === String(selectedPlayer.player.id);
      });
      var playerRegionOptions = [
        '<option value="all"' + (state.region === "all" ? " selected" : "") +
          ">" + escHtml(tl("All regions")) + "</option>"
      ].concat(data.accessibleRegions.map(function (region) {
        return '<option value="' + escHtml(region.id) + '"' +
          (String(state.region) === String(region.id) ? " selected" : "") +
          ">" + escHtml(region.name) + "</option>";
      })).join("");
      var playerGroupOptions = [
        ["all", "All accessible players"],
        ["club", "Players in your club"],
        ["other", "Players at other clubs"]
      ].map(function (option) {
        return '<option value="' + option[0] + '"' +
          (state.group === option[0] ? " selected" : "") +
          (option[0] === "other" && !hasExternalPlayers ? " disabled" : "") + ">" +
          escHtml(tl(option[1])) + "</option>";
      }).join("");
      var playerPlaystyleOptions = [
        { id: "all", name: "All playstyles" }
      ].concat(Array.isArray(model.playstyleOptions) ? model.playstyleOptions : [])
        .filter(function (style) { return style && style.id != null; })
        .map(function (style) {
          return '<option value="' + escHtml(style.id) + '"' +
            (state.playstyle === style.id ? " selected" : "") + ">" +
            escHtml(tl(style.name)) + "</option>";
        }).join("");
      var playerPopulationControl = '<section class="srw-analysis-controls">' +
        '<label>' + escHtml(tl("Player group")) +
        '<select data-srw-analysis-player-group data-srw-analysis-player-context="' +
        escHtml(context) + '">' + playerGroupOptions + "</select></label>" +
        '<label>' + escHtml(tl("Player region")) +
        '<select data-srw-analysis-player-region data-srw-analysis-player-context="' +
        escHtml(context) + '">' + playerRegionOptions + "</select></label>" +
        '<label>' + escHtml(tl("Playstyle")) +
        '<select data-srw-analysis-player-playstyle data-srw-analysis-player-context="' +
        escHtml(context) + '">' + playerPlaystyleOptions + "</select></label></section>";
      var selectedClubPlayerId = selectedPlayer && selectedPlayer.team &&
        String(selectedPlayer.team.id) === String(career.userTeamId) &&
        clubPlayerChoices.some(function (row) {
          return String(row.player.id) === String(selectedPlayer.player.id);
        })
        ? String(selectedPlayer.player.id) : "";
      var clubPlayerOptions = ['<option value=""' + (!selectedClubPlayerId ? " selected" : "") +
        ">" + escHtml(tl("Choose a player in your club")) + "</option>"]
        .concat(clubPlayerChoices.map(function (row) {
          return '<option value="' + escHtml(row.player.id) + '"' +
            (String(row.player.id) === selectedClubPlayerId ? " selected" : "") + ">" +
            escHtml(row.player.name) + "</option>";
        })).join("");
      var clubPlayerPicker = '<label>' + escHtml(tl("Players in your club")) +
        '<select data-srw-analysis-club-player data-srw-analysis-player-context="' +
        escHtml(context) + '"' + (state.group === "club" ? "" : " disabled") + ">" +
        clubPlayerOptions + "</select></label>";
      var playerPicker = analysisSearchPicker(
        "player",
        state.group === "club" ? "Players in your club"
          : state.group === "other" ? "Other players" : "All players",
        'data-srw-analysis-player-search',
        playerChoices,
        selectedPlayerChoice,
        state.group === "club" ? "Search players in your club"
          : state.group === "other" ? "Search players outside your club" : "Search all players",
        state.searchQuery,
        context
      );
      return playerPopulationControl + '<section class="srw-analysis-controls">' +
        clubPlayerPicker + playerPicker + "</section>";
    }
    var playerAnalyticsFilterControl = playerFilterControl("player-analytics", player);
    var playerScopeTitle = playerScopeState.group === "club"
      ? "Player vs Club-Player Average"
      : playerScopeState.group === "other"
        ? "Player vs Other-Player Average"
        : "Player vs Accessible-Player Average";
    overviewExtraModels.push(playerScopeReport || unavailablePlayerInsight(
      "player-scope-average", playerScopeTitle, "player-scope-average", true
    ));
    function noPlayerDataMessage() {
      return tl("No player data is available for this comparison with the current filters.");
    }
    function choosePlayerMessage() {
      return tl("Choose a player to view individual analysis.");
    }
    function unavailablePlayerInsight(id, title, context, requiresPlayer) {
      var selectedPlayer = requiresPlayer ? playerFor(context) : null;
      var message = requiresPlayer && !selectedPlayer
        ? choosePlayerMessage() : noPlayerDataMessage();
      return {
        id: id,
        title: title,
        previewStatus: "Limited data",
        previewHtml: '<span class="srw-insight-preview-empty">' +
          escHtml(message) + "</span>",
        commentary: [message],
        detailHtml: playerFilterControl(context, selectedPlayer) +
          '<p class="srw-analysis-note">' + escHtml(message) + "</p>"
      };
    }
    var seasonName = career.season == null ? tl("Current season") : tl("Season {season}", { season: career.season });
    var teamPicker = analysisSearchPicker(
      "team", "Club", 'data-srw-analysis-team-search', teamChoices,
      selectedTeamChoice, "Search clubs", analysisTeamSearchQuery
    );
    var teamRegionOptions = [
      '<option value="all"' + (analysisTeamRegion === "all" ? " selected" : "") +
        ">" + escHtml(tl("All regions")) + "</option>"
    ].concat(data.accessibleRegions.map(function (region) {
      return '<option value="' + escHtml(region.id) + '"' +
        (String(analysisTeamRegion) === String(region.id) ? " selected" : "") +
        ">" + escHtml(region.name) + "</option>";
    })).join("");
    var teamRegionControl = '<label>' + escHtml(tl("Team region")) +
      '<select data-srw-analysis-team-region>' + teamRegionOptions + "</select></label>";
    var clubFilterControl = '<section class="srw-analysis-controls">' +
      teamRegionControl + teamPicker + "</section>";
    var clubContent = clubFilterControl;
    var clubFormFixtures = analysisFixtures(career);
    var teamAnalyticsTeams = data.teams.filter(function (team) {
      return analysisTeamRegion === "all" ||
        String(team.region) === String(analysisTeamRegion);
    });
    var teamRegionName = data.accessibleRegions.find(function (region) {
      return String(region.id) === String(analysisTeamRegion);
    });
    var teamAnalyticsRegions = analysisTeamRegion === "all"
      ? regionStats
      : regionStats.filter(function (region) {
        return teamRegionName && region.region === teamRegionName.name;
      });
    var clubForms = teamAnalyticsTeams.map(function (team) {
      return { team: team, form: analysisClubForm(clubFormFixtures, team.id) };
    }).filter(function (item) { return item.form.length; });
    clubContent += '<section class="srw-analysis-chart"><h2>' +
      escHtml(tl("Club form · last 5 fixtures")) + '</h2><p class="srw-chart-caption">' +
      escHtml(tl("Results run oldest to newest; the most recent is on the right.")) +
      '</p><div class="srw-club-form-list">' +
      (clubForms.length ? clubForms.map(function (item) {
        return '<div class="srw-club-form-row"><strong>' + escHtml(item.team.name) +
          '</strong><span class="srw-club-form-results">' + item.form.map(function (entry) {
            var className = entry.result === "W" ? "win" : "loss";
            return '<i class="' + className + '" title="' + escHtml(entry.date + " · " +
              (entry.result === "W" ? tl("Win") : tl("Loss"))) +
              '">' + entry.result + "</i>";
          }).join("") + "</span></div>";
      }).join("") : '<p class="srw-chart-caption">' + escHtml(tl("No recent club fixtures are recorded.")) + "</p>") +
      "</div></section>";
    var regionGameStats = {};
    teamAnalyticsTeams.forEach(function (team) {
      var stats = activeTeamGameStats[String(team.id)];
      if (!stats) return;
      var regionName = data.regionNames[String(team.region)] ||
        String(team.region || tl("Unknown region"));
      if (!regionGameStats[regionName]) {
        regionGameStats[regionName] = {
          games: 0, goalsFor: 0, goalsAgainst: 0
        };
      }
      regionGameStats[regionName].games += stats.games;
      regionGameStats[regionName].goalsFor += stats.goalsFor;
      regionGameStats[regionName].goalsAgainst += stats.goalsAgainst;
    });
    function regionTableMetricValue(region, metric) {
      if (metric === "fixtures") return region.fixtures || null;
      if (metric === "winRate") {
        return region.fixtures ? region.wins / region.fixtures * 100 : null;
      }
      if (metric === "wins") return region.fixtures ? region.wins : null;
      if (metric === "losses") return region.fixtures ? region.losses : null;
      if (metric === "goalsFor") {
        return region.fixtures ? region.goalsFor / region.fixtures : null;
      }
      if (metric === "goalsAgainst") {
        return region.fixtures ? region.goalsAgainst / region.fixtures : null;
      }
      if (metric === "goalsForPerGame" || metric === "goalsAgainstPerGame") {
        var gameStats = regionGameStats[region.region];
        var gameMetric = metric === "goalsForPerGame" ? "goalsFor" : "goalsAgainst";
        return gameStats && gameStats.games
          ? gameStats[gameMetric] / gameStats.games : null;
      }
      if (metric === "goalDifference") {
        return region.fixtures
          ? (region.goalsFor - region.goalsAgainst) / region.fixtures : null;
      }
      if (metric === "players") return region.playersWithData || null;
      if (metric === "playerGames") return region.playerGames || null;
      return region.playerGames ? region[metric] / region.playerGames : null;
    }
    function clubTableMetricValue(team, metric) {
      var record = activeRecords[String(team.id)];
      var playerStats = activeTeamPlayerStats[String(team.id)];
      if (metric === "fixtures") return record && record.fixtures || null;
      if (metric === "record") {
        return record && record.fixtures ? record.wins / record.fixtures : null;
      }
      if (metric === "wins") return record && record.fixtures ? record.wins : null;
      if (metric === "losses") return record && record.fixtures ? record.losses : null;
      if (metric === "winRate") {
        return record && record.fixtures ? record.wins / record.fixtures * 100 : null;
      }
      if (metric === "goalsFor") {
        return record && record.fixtures ? record.goalsFor / record.fixtures : null;
      }
      if (metric === "goalsAgainst") {
        return record && record.fixtures ? record.goalsAgainst / record.fixtures : null;
      }
      if (metric === "goalsForPerGame" || metric === "goalsAgainstPerGame") {
        var gameStats = activeTeamGameStats[String(team.id)];
        var gameMetric = metric === "goalsForPerGame" ? "goalsFor" : "goalsAgainst";
        return gameStats && gameStats.games
          ? gameStats[gameMetric] / gameStats.games : null;
      }
      if (metric === "goalDifference") {
        return record && record.fixtures
          ? (record.goalsFor - record.goalsAgainst) / record.fixtures : null;
      }
      if (metric === "players") return playerStats && playerStats.playersWithData || null;
      if (metric === "playerGames") return playerStats && playerStats.games || null;
      var playerMetric = metric.replace(/^player/, "").toLowerCase();
      return playerStats && playerStats.games
        ? playerStats[playerMetric] / playerStats.games : null;
    }
    var sortedRegionStats = analysisSortedRows("regions", teamAnalyticsRegions, function (region, column) {
      if (column === "region") return region.region;
      if (column === "clubs") return region.teamsWithData;
      var match = column.match(/^regionMetric([0-6])$/);
      return match ? regionTableMetricValue(region, analysisRegionMetricColumns[Number(match[1])]) : null;
    });
    var sortedClubTeams = analysisSortedRows("clubs", teamAnalyticsTeams.slice().sort(function (a, b) {
      return String(a.region).localeCompare(String(b.region)) || String(a.name).localeCompare(String(b.name));
    }), function (team, column) {
      if (column === "club") return team.name;
      if (column === "region") {
        return data.regionNames[String(team.region)] || team.region || tl("Unknown");
      }
      var match = column.match(/^clubMetric([0-3])$/);
      return match ? clubTableMetricValue(team, analysisClubMetricColumns[Number(match[1])]) : null;
    });
    clubContent += '<details class="srw-analysis-details" data-srw-analysis-details="club-tables"' +
      (analysisDetailsOpen["club-tables"] ? " open" : "") + "><summary>" +
      escHtml(tl("Regional and club data tables")) +
      '</summary><section class="srw-analysis-section"><h2>' + escHtml(tl("Regional comparison")) +
      '</h2><div class="srw-analysis-table-wrap"><table class="srw-analysis-table" data-srw-sortable-table="regions"><thead><tr>' +
      analysisSortableHeader("regions", "region", "Region") +
      analysisSortableHeader("regions", "clubs", "Clubs with data") +
      analysisRegionMetricColumns.map(function (metric, index) {
        return analysisMetricColumnHeader(
          "regions", index, metric, analysisRegionMetricOptions, "data-srw-analysis-region-column"
        );
      }).join("") +
      "</tr></thead><tbody>" + (sortedRegionStats.length ? sortedRegionStats.map(function (region) {
        return "<tr><td>" + escHtml(region.region) + "</td><td>" +
          escHtml(region.teamsWithData || tl("No data")) +
          "</td>" + analysisRegionMetricColumns.map(function (metric) {
            return "<td>" + escHtml(analysisTableMetricText(
              metric, regionTableMetricValue(region, metric)
            )) + "</td>";
          }).join("") + "</tr>";
      }).join("") : '<tr><td colspan="' + (2 + analysisRegionMetricColumns.length) + '">' +
        escHtml(tl("No regions match the selected region filter.")) + "</td></tr>") +
      "</tbody></table></div></section>" +
      '<section class="srw-analysis-section"><h2>' + escHtml(tl("Club results")) +
      '</h2><div class="srw-analysis-table-wrap"><table class="srw-analysis-table" data-srw-sortable-table="clubs"><thead><tr>' +
      analysisSortableHeader("clubs", "club", "Club") +
      analysisSortableHeader("clubs", "region", "Region") +
      analysisClubMetricColumns.map(function (metric, index) {
        return analysisMetricColumnHeader(
          "clubs", index, metric, analysisClubMetricOptions, "data-srw-analysis-club-column"
        );
      }).join("") +
      "</tr></thead><tbody>" + (sortedClubTeams.length ? sortedClubTeams.map(function (team) {
        var record = activeRecords[String(team.id)];
        return "<tr><td>" + escHtml(team.name) + "</td><td>" +
          escHtml(data.regionNames[String(team.region)] || team.region || tl("Unknown")) +
          "</td>" + analysisClubMetricColumns.map(function (metric) {
            return "<td>" + escHtml(analysisTableMetricText(
              metric, clubTableMetricValue(team, metric), record
            )) + "</td>";
          }).join("") + "</tr>";
      }).join("") : '<tr><td colspan="' + (2 + analysisClubMetricColumns.length) + '">' +
        escHtml(tl("No clubs match the selected region filter.")) + "</td></tr>") +
      "</tbody></table></div></section></details>";
    var sortedPlayerRows = analysisSortedRows("players", playerTablePopulation.slice().sort(function (a, b) {
      return b.goals - a.goals || b.games - a.games || String(a.player.name).localeCompare(String(b.player.name));
    }), function (row, column) {
      var values = {
        player: row.player.name,
        club: row.team ? row.team.name : tl("Unknown"),
        games: row.games,
        goals: row.goals,
        assists: row.assists,
        saves: row.saves,
        shots: row.shots,
        mvps: row.mvps,
        record: row.games ? row.wins + "–" + row.losses : null,
        score: row.pointAppearances ? row.points : null
      };
      analysisPlayerMetricColumns.forEach(function (metric, index) {
        values["playerMetric" + index] = analysisMetricValue(row, metric);
      });
      return values[column];
    });
    var playerTable = sortedPlayerRows.map(function (row) {
      var rowHtml = "<tr><td>" + escHtml(row.player.name) + "</td><td>" +
        escHtml(row.team ? row.team.name : tl("Unknown")) + "</td><td>" +
        escHtml(row.games || tl("No data")) + "</td><td>" + escHtml(row.games ? row.goals : tl("Unavailable")) +
        "</td><td>" + escHtml(row.games ? row.assists : tl("Unavailable")) + "</td><td>" +
        escHtml(row.games ? row.saves : tl("Unavailable")) + "</td><td>" +
        escHtml(row.games ? row.shots : tl("Unavailable")) + "</td><td>" +
        escHtml(row.games ? row.mvps : tl("Unavailable")) + "</td><td>" +
        escHtml(row.games ? row.wins + "–" + row.losses : tl("Unavailable")) + "</td><td>" +
        escHtml(analysisScoreText(row)) + "</td>";
      analysisPlayerMetricColumns.forEach(function (metric) {
        var value = row.games || metric === "wage" || metric === "market_value"
            || metric === "recorded_goal_participation"
          ? analysisMetricValue(row, metric) : null;
        rowHtml += "<td>" + escHtml(value == null
            ? tl("Unavailable") : analysisMetricDisplayValue(metric, value, row)) + "</td>";
      });
      return rowHtml + "</tr>";
    }).join("") || '<tr><td colspan="' + (10 + analysisPlayerMetricColumns.length) +
      '">' + escHtml(tl("No players match the selected group and region.")) + "</td></tr>";
    if (clubRegionReport) {
      clubRegionReport.detailHtml = clubFilterControl + analysisComparisonChart(
        clubRegionReport.title, clubRegionReport.firstLabel, clubRegionReport.secondLabel,
        clubRegionReport.rows, clubRegionReport.id, clubRegionReport.defaultType,
        clubRegionReport.note, false
      );
    } else if (selectedRecord && selectedRecord.fixtures) {
      var clubResultRows = [
        { label: "Wins", value: selectedRecord.wins },
        { label: "Losses", value: selectedRecord.losses }
      ];
      overviewExtraModels.push({
        id: "club-results",
        title: "Club Results",
        previewStatus: "Current record",
        previewHtml: '<div class="srw-insight-club-results">' +
          clubResultRows.map(function (row) {
            return '<span><strong>' + escHtml(tl(row.label)) +
              '</strong><b>' + escHtml(row.value) + "</b></span>";
          }).join("") + "</div>",
        commentary: [tl("{club} recorded {wins} wins and {losses} losses in the current analysis period.", {
          club: data.selectedTeam.name, wins: selectedRecord.wins, losses: selectedRecord.losses
        })],
        detailHtml: clubFilterControl + analysisSingleBars("Club Results", clubResultRows)
      });
    }
    if (playerScopeReport) {
      playerScopeReport.detailHtml = playerFilterControl("player-scope-average", playerScopePlayer) +
        analysisComparisonChart(
        playerScopeReport.title, playerScopeReport.firstLabel, playerScopeReport.secondLabel,
        playerScopeReport.rows, playerScopeReport.id, playerScopeReport.defaultType,
        playerScopeReport.note, false
      );
    }
    var playerContent = playerAnalyticsFilterControl;
    if (!player) {
      playerContent += '<p class="srw-analysis-note">' +
        escHtml(data.players.length ? choosePlayerMessage() : noPlayerDataMessage()) +
        "</p>";
    }
    if (player && player.team) {
      var eventCoverage = analysisGoalParticipationEventCoverage(
        player.team, availableFixtures, filters, career.season, career
      );
      playerContent += '<details class="srw-analysis-details" data-srw-analysis-details="goal-participation-events"' +
        (analysisDetailsOpen["goal-participation-events"] ? " open" : "") +
        "><summary>" + escHtml(tl("Goal Participation Coverage by Event")) +
        '</summary><section class="srw-analysis-section"><h2>' +
        escHtml(tl("Goal Participation Coverage by Event")) + '</h2><p>' +
        escHtml(tl("Each row groups {club}'s fixtures by event. Compacted counts use the fixture's compact flag; incomplete counts lack full club player lines without that flag.", {
          club: player.team.name
        })) + "</p>" +
        (eventCoverage.length
          ? '<div class="srw-analysis-table-wrap"><table class="srw-analysis-table"><thead><tr>' +
            "<th>" + escHtml(tl("Event")) + "</th><th>" + escHtml(tl("Recorded Fixtures")) +
            "</th><th>" + escHtml(tl("Compacted Fixtures")) + "</th><th>" +
            escHtml(tl("Incomplete Fixtures")) + "</th><th>" + escHtml(tl("Total Fixtures")) +
            "</th></tr></thead><tbody>" + eventCoverage.map(function (row) {
              return "<tr><td>" + escHtml(row.event) + "</td><td>" +
                escHtml(row.recorded) + "</td><td>" + escHtml(row.compacted) +
                "</td><td>" + escHtml(row.incomplete) + "</td><td>" +
                escHtml(row.total) + "</td></tr>";
            }).join("") + "</tbody></table></div>"
          : '<p class="srw-chart-caption">' +
            escHtml(tl("No played fixtures were found for this player's current club in this scope.")) +
            "</p>") + "</section></details>";
    }
    if (analysisRankingMetrics.indexOf(analysisRankingMetric) < 0) analysisRankingMetric = "goals_per_game";
    if (analysisScatterXMetrics.indexOf(analysisScatterX) < 0) analysisScatterX = "goals_per_game";
    if (analysisScatterYMetrics.indexOf(analysisScatterY) < 0) analysisScatterY = "assists_per_game";
    var rankOptions = analysisRankingMetrics.map(function (metric) {
      return '<option value="' + metric + '"' +
        (analysisRankingMetric === metric ? " selected" : "") + ">" +
        escHtml(tl(analysisMetricLabel(metric))) + "</option>";
    }).join("");
    var scatterMetricOptions = analysisScatterYMetrics.map(function (metric) {
      return '<option value="' + metric + '">' + escHtml(tl(analysisMetricLabel(metric))) +
        "</option>";
    }).join("");
    var scatterXMetricOptions = analysisScatterXMetrics.map(function (metric) {
      return '<option value="' + metric + '">' + escHtml(tl(analysisMetricLabel(metric))) +
        "</option>";
    }).join("");
    var rankingControls = '<section class="srw-analysis-controls srw-analysis-ranking-controls">' +
      '<label>' + escHtml(tl("Rank players by")) + '<select data-srw-analysis-ranking-metric>' +
      rankOptions + "</select></label>" +
      '<label>' + escHtml(tl("Order")) + '<select data-srw-analysis-ranking-order>' +
      '<option value="desc"' + (analysisRankingOrder === "desc" ? " selected" : "") + ">" +
      escHtml(tl("Highest first")) + '</option><option value="asc"' +
      (analysisRankingOrder === "asc" ? " selected" : "") + ">" +
      escHtml(tl("Lowest first")) + "</option></select></label></section>";
    var scatterAxisControls =
      '<section class="srw-analysis-controls srw-analysis-ranking-controls">' +
      '<label>' + escHtml(tl("Horizontal axis")) + '<select data-srw-analysis-scatter-x>' +
      scatterXMetricOptions.replace(
        'value="' + analysisScatterX + '"',
        'value="' + analysisScatterX + '" selected'
      ) + "</select></label>" +
      '<label>' + escHtml(tl("Vertical axis")) + '<select data-srw-analysis-scatter-y>' +
      scatterMetricOptions.replace(
        'value="' + analysisScatterY + '"',
        'value="' + analysisScatterY + '" selected'
      ) + "</select></label></section>";
    playerContent += '<details class="srw-analysis-details" data-srw-analysis-details="player-table"' +
      (analysisDetailsOpen["player-table"] ? " open" : "") + "><summary>" +
      escHtml(tl("Player statistics table")) +
      '</summary><section class="srw-analysis-section"><h2>' + escHtml(tl("Player statistics")) +
      '</h2><p>' + escHtml(tl("Season totals are shown for each player's current club roster; transferred players may include their whole-season totals.")) +
      '</p><div class="srw-analysis-table-wrap"><table class="srw-analysis-table" data-srw-sortable-table="players"><thead><tr>' +
      analysisSortableHeader("players", "player", "Player") +
      analysisSortableHeader("players", "club", "Current club") +
      analysisSortableHeader("players", "games", "Games") +
      analysisSortableHeader("players", "goals", "Goals") +
      analysisSortableHeader("players", "assists", "Assists") +
      analysisSortableHeader("players", "saves", "Saves") +
      analysisSortableHeader("players", "shots", "Shots") +
      analysisSortableHeader("players", "mvps", "MVPs") +
      analysisSortableHeader("players", "record", "W/L") +
      analysisSortableHeader("players", "score", "Score") +
      analysisPlayerMetricColumns.map(function (metric, index) {
        return analysisPlayerMetricHeader(index, metric);
      }).join("") +
      "</tr></thead><tbody>" + playerTable + "</tbody></table></div></section></details>";
    var playerAnalyticsTrendMetric = analysisTrendMetric("player-analytics");
    var trendMetricOptions = ["goals", "assists", "saves", "shots", "mvps", "wins", "losses", "score"].map(function (metric) {
        var label = tl(analysisTrendMetricInfo(metric).label);
        return '<option value="' + metric + '"' + (playerAnalyticsTrendMetric === metric ? " selected" : "") +
          ">" + escHtml(label) + "</option>";
      }).join("");
    var trendMetricControl = '<label>' + escHtml(tl("Trend metric")) +
      '<select data-srw-analysis-metric data-srw-analysis-metric-context="player-analytics">' +
      trendMetricOptions + "</select></label>";
      var trendDetailControls = playerAnalyticsFilterControl +
        '<section class="srw-analysis-controls">' + trendMetricControl + "</section>";
      var trendContent = '<section class="srw-analysis-controls">' + trendMetricControl + "</section>";
    if (player) {
      var trendMetricInfo = analysisTrendMetricInfo(playerAnalyticsTrendMetric);
      var trendLabel = tl(trendMetricInfo.label);
      var trendRows = groupedPlayerRows[String(player.player.id)] || [];
      if (trendMetricInfo.totalKey === "points") {
        trendRows = trendRows.filter(function (row) { return row.pointFixtures > 0; });
      }
      var trendPointRows = analysisTrendPointRows(trendRows, playerAnalyticsTrendMetric);
      var trendTitle = tl(analysisPeriod === "monthly" ? "Monthly {metric}" : "Fixture-by-Fixture {metric}", {
        metric: trendLabel
      });
      var trendCaption = tl(trendMetricInfo.caption);
      var trendChart = analysisLineChart(
        trendTitle, trendLabel, trendPointRows, "trendValue", trendCaption,
        trendMetricInfo.sampleKey, trendMetricInfo.sampleOne,
        trendMetricInfo.sampleMany
      );
      trendContent += trendChart;
      var firstTrendValue = trendPointRows.length ? trendPointRows[0].trendValue : null;
      var latestTrendValue = trendPointRows.length
        ? trendPointRows[trendPointRows.length - 1].trendValue : null;
      var trendStatus = trendPointRows.length < 2 ? "Limited data"
        : latestTrendValue > firstTrendValue ? "Recent increase"
          : latestTrendValue < firstTrendValue ? "Recent decrease" : "No change";
      var trendValueText = trendPointRows.length > 1
        ? tl("{player}'s {metric} changed from {first} in the first period to {last} in the latest.", {
          player: player.player.name,
          metric: trendLabel.toLowerCase(),
          first: analysisRate(firstTrendValue, 1),
          last: analysisRate(latestTrendValue, 1)
        })
        : trendPointRows.length
          ? tl("There is only one recorded period for {player}'s {metric}.", {
            player: player.player.name, metric: trendLabel.toLowerCase()
          })
          : tl("No recorded {metric} match lines were found for this player in the selected period.", {
            metric: tl(trendMetricInfo.totalLabel).toLowerCase()
          });
      var playerTrendModel = {
        id: "player-trend",
        title: trendTitle,
        previewStatus: trendStatus,
        previewHtml: analysisLineMiniPreview(trendPointRows, "trendValue"),
        commentary: [trendValueText],
        detailHtml: trendDetailControls + trendChart
      };
      if (trendPointRows.length) {
        var trendAverageNote = '<p class="srw-analysis-note">' +
          escHtml(analysisTrendSummary(
            player.player.name, trendRows, playerAnalyticsTrendMetric
          )) + "</p>";
        trendContent += trendAverageNote;
        playerTrendModel.detailHtml += trendAverageNote;
      } else {
        trendContent += '<p class="srw-analysis-note">' +
            escHtml(tl("No recorded {metric} match lines were found for this player in the selected period.", {
              metric: tl(trendMetricInfo.totalLabel).toLowerCase()
            })) + "</p>";
      }
      if (recentTrend.missing) {
        var missingTrendNote = '<p class="srw-analysis-note">' +
          escHtml(tl("{count} fixtures had no player stats recorded and are not shown.", {
              count: recentTrend.missing
          })) + "</p>";
        trendContent += missingTrendNote;
        playerTrendModel.detailHtml += missingTrendNote;
      }
      if (trendMetricInfo.totalKey === "points") {
        var missingScoreLines = recentTrend.rows.reduce(function (sum, row) {
          return sum + Math.max(0, row.games - row.pointLines);
        }, 0);
        if (missingScoreLines) {
          var missingScoreNote = '<p class="srw-analysis-note">' +
            escHtml(tl("{count} player match lines had no Score recorded and are not shown.", {
              count: missingScoreLines
            })) + "</p>";
          trendContent += missingScoreNote;
          playerTrendModel.detailHtml += missingScoreNote;
        }
      }
      var playerFixtureRows = (groupedPlayerRows[String(player.player.id)] || []).filter(function (row) {
        return row.games > 0;
      });
      var recentFixtureCount = playerFixtureRows.length > 5
        ? 5 : Math.ceil(playerFixtureRows.length / 2);
      var previousFixtureEnd = playerFixtureRows.length - recentFixtureCount;
      var recentFixtureRows = playerFixtureRows.slice(previousFixtureEnd);
      var previousFixtureRows = playerFixtureRows.slice(
        Math.max(0, previousFixtureEnd - 5), previousFixtureEnd
      );
      var recentSummary = summarizePlayerPeriod(recentFixtureRows);
      var previousSummary = summarizePlayerPeriod(previousFixtureRows);
      if (recentSummary.count && previousSummary.count) {
        var recentComparisonNote = "Compares per-fixture average output across up to five latest recorded player fixtures with up to five immediately preceding recorded fixtures. Only retained player lines appear.";
        if (recentSummary.count < 5 || previousSummary.count < 5) {
          recentComparisonNote += " One or both periods have fewer than five recorded fixtures; interpret this comparison cautiously.";
        }
        trendContent += analysisRadar(
            "Latest vs Previous Recorded Fixtures",
            tl("Previous recorded fixtures"),
            tl("Latest recorded fixtures"),
            previousSummary,
            recentSummary,
            recentComparisonNote,
            "player-analytics-recent-fixtures",
            false
        );
      } else {
        trendContent += '<section class="srw-analysis-chart"><h2>' +
            escHtml(tl("Latest vs Previous Recorded Fixtures")) + '</h2><p class="srw-chart-caption">' +
            escHtml(tl("At least two recorded fixtures are needed to compare the latest and previous periods.")) +
            "</p></section>";
      }
      var wins = outcomeStats.wins;
      var losses = outcomeStats.losses;
      var outcomeRows = [
        { label: "Goals per Fixture", first: wins.count ? wins.goals / wins.count : null,
            second: losses.count ? losses.goals / losses.count : null },
        { label: "Assists per Fixture", first: wins.count ? wins.assists / wins.count : null,
            second: losses.count ? losses.assists / losses.count : null },
        { label: "Saves per Fixture", first: wins.count ? wins.saves / wins.count : null,
            second: losses.count ? losses.saves / losses.count : null },
        { label: "Shots per Fixture", first: wins.count ? wins.shots / wins.count : null,
            second: losses.count ? losses.shots / losses.count : null }
      ];
      if (wins.pointFixtures && losses.pointFixtures) {
        outcomeRows.push({
            label: "Score per Fixture",
            first: wins.points / wins.pointFixtures,
            second: losses.points / losses.pointFixtures
        });
      }
      var resultSampleNote = wins.count < 5 || losses.count < 5
        ? "One or both result groups have fewer than five recorded player fixtures; interpret this comparison cautiously."
        : "";
      resultSampleNote = [resultSampleNote,
        "Drawn fixtures and fixtures without a recorded player line are excluded from this comparison."
      ].filter(Boolean).join(" ");
      if (wins.count && losses.count) {
        trendContent += analysisComparisonChart(
            "Player Performance by Fixture Result",
            tl("Wins ({count})", { count: wins.count }),
            tl("Losses ({count})", { count: losses.count }),
            outcomeRows,
            "player-analytics-result-performance",
            "radar",
            resultSampleNote,
            false
        );
      } else {
        trendContent += '<section class="srw-analysis-chart"><h2>' +
          escHtml(tl("Player Performance by Fixture Result")) +
          '</h2><p class="srw-chart-caption">' +
          escHtml(tl("Both a recorded win and a recorded loss with player match lines are needed for this comparison.")) +
          "</p></section>";
      }
    } else if (data.players.length) {
      trendContent += '<p class="srw-analysis-note">' +
        escHtml(choosePlayerMessage()) + "</p>";
    } else {
      trendContent += '<section class="srw-analysis-lock"><p>' +
        escHtml(tl("No current players are available for this comparison.")) + "</p></section>";
    }
    function overviewTrendMetricControl(context, selectedMetric) {
      var options = ["goals", "assists", "saves", "shots", "mvps", "wins", "losses", "score"]
        .map(function (metric) {
          var label = tl(analysisTrendMetricInfo(metric).label);
          return '<option value="' + metric + '"' +
            (selectedMetric === metric ? " selected" : "") + ">" +
            escHtml(label) + "</option>";
        }).join("");
      return '<label>' + escHtml(tl("Trend metric")) +
        '<select data-srw-analysis-metric data-srw-analysis-metric-context="' +
        escHtml(context) + '">' + options + "</select></label>";
    }

    var trendContext = "player-trend";
    var overviewTrendPlayer = playerFor(trendContext);
    if (overviewTrendPlayer) {
      var overviewTrendMetric = analysisTrendMetric(trendContext);
      var overviewTrendInfo = analysisTrendMetricInfo(overviewTrendMetric);
      var overviewTrendLabel = tl(overviewTrendInfo.label);
      var overviewTrendSourceRows = (groupedPlayerRows[String(overviewTrendPlayer.player.id)] || [])
        .filter(function (row) {
          return overviewTrendInfo.totalKey !== "points" || row.pointFixtures > 0;
        });
      var overviewTrendRows = analysisTrendPointRows(
        overviewTrendSourceRows, overviewTrendMetric
      );
      var overviewTrendTitle = tl(analysisPeriod === "monthly"
        ? "Monthly {metric}" : "Fixture-by-Fixture {metric}", {
        metric: overviewTrendLabel
      });
      var overviewTrendFirst = overviewTrendRows.length
        ? overviewTrendRows[0].trendValue : null;
      var overviewTrendLatest = overviewTrendRows.length
        ? overviewTrendRows[overviewTrendRows.length - 1].trendValue : null;
      var overviewTrendMessage = overviewTrendRows.length > 1
        ? tl("{player}'s {metric} changed from {first} in the first period to {last} in the latest.", {
          player: overviewTrendPlayer.player.name,
          metric: overviewTrendLabel.toLowerCase(),
          first: analysisRate(overviewTrendFirst, 1),
          last: analysisRate(overviewTrendLatest, 1)
        })
        : overviewTrendRows.length
          ? tl("There is only one recorded period for {player}'s {metric}.", {
            player: overviewTrendPlayer.player.name,
            metric: overviewTrendLabel.toLowerCase()
          })
          : noPlayerDataMessage();
      var overviewTrendDetailHtml = playerFilterControl(trendContext, overviewTrendPlayer) +
        '<section class="srw-analysis-controls">' +
        overviewTrendMetricControl(trendContext, overviewTrendMetric) + "</section>" +
        analysisLineChart(
          overviewTrendTitle, overviewTrendLabel, overviewTrendRows,
          "trendValue", tl(overviewTrendInfo.caption),
          overviewTrendInfo.sampleKey, overviewTrendInfo.sampleOne,
          overviewTrendInfo.sampleMany
        );
      var overviewTrendCoverage = recentPlayerTrend(
        career, overviewTrendPlayer.player.id, teamIds, 0, filters
      );
      if (overviewTrendCoverage.missing) {
        overviewTrendDetailHtml += '<p class="srw-analysis-note">' +
          escHtml(tl("{count} fixtures had no player stats recorded and are not shown.", {
            count: overviewTrendCoverage.missing
          })) + "</p>";
      }
      if (overviewTrendRows.length) {
        overviewTrendDetailHtml += '<p class="srw-analysis-note">' +
          escHtml(analysisTrendSummary(
            overviewTrendPlayer.player.name,
            overviewTrendSourceRows, overviewTrendMetric
          )) + "</p>";
      } else {
        overviewTrendDetailHtml += '<p class="srw-analysis-note">' +
          escHtml(noPlayerDataMessage()) + "</p>";
      }
      var overviewTrendModel = {
        id: "player-trend",
        title: overviewTrendTitle,
        previewStatus: overviewTrendRows.length < 2
          ? "Limited data"
          : overviewTrendLatest > overviewTrendFirst ? "Recent increase"
            : overviewTrendLatest < overviewTrendFirst ? "Recent decrease" : "No change",
        previewHtml: overviewTrendRows.length
          ? analysisLineMiniPreview(overviewTrendRows, "trendValue")
          : '<span class="srw-insight-preview-empty">' +
            escHtml(noPlayerDataMessage()) + "</span>",
        commentary: [overviewTrendMessage],
        detailHtml: overviewTrendDetailHtml
      };
      overviewExtraModels.push(overviewTrendModel);
    } else {
      overviewExtraModels.push(unavailablePlayerInsight(
        "player-trend", "Fixture-by-Fixture Goals", trendContext, true
      ));
    }

    var recentContext = "recent-fixtures";
    var recentPlayer = playerFor(recentContext);
    var recentRows = [];
    var recentNote = "Compares per-fixture average output across up to five latest recorded player fixtures with up to five immediately preceding recorded fixtures. Only retained player lines appear.";
    var recentModel;
    if (recentPlayer) {
      var recentPlayerRows = (groupedPlayerRows[String(recentPlayer.player.id)] || [])
        .filter(function (row) { return row.games > 0; });
      var recentCount = recentPlayerRows.length > 5
        ? 5 : Math.ceil(recentPlayerRows.length / 2);
      var previousEnd = recentPlayerRows.length - recentCount;
      var latestSummary = summarizePlayerPeriod(recentPlayerRows.slice(previousEnd));
      var previousSummary = summarizePlayerPeriod(recentPlayerRows.slice(
        Math.max(0, previousEnd - 5), previousEnd
      ));
      if (latestSummary.count && previousSummary.count) {
        if (latestSummary.count < 5 || previousSummary.count < 5) {
          recentNote += " One or both periods have fewer than five recorded fixtures; interpret this comparison cautiously.";
        }
        [
          ["Goals per Fixture", "goals"],
          ["Assists per Fixture", "assists"],
          ["Saves per Fixture", "saves"],
          ["Shots per Fixture", "shots"]
        ].forEach(function (metric) {
          recentRows.push({
            label: metric[0],
            first: previousSummary[metric[1]] / previousSummary.count,
            second: latestSummary[metric[1]] / latestSummary.count,
            firstSample: previousSummary.count,
            secondSample: latestSummary.count
          });
        });
        if (previousSummary.scoreCount && latestSummary.scoreCount) {
          recentRows.push({
            label: "Score per Recorded Fixture",
            first: previousSummary.points / previousSummary.scoreCount,
            second: latestSummary.points / latestSummary.scoreCount,
            firstSample: previousSummary.scoreCount,
            secondSample: latestSummary.scoreCount
          });
        }
      }
      recentModel = {
        id: recentContext,
        title: "Latest vs Previous Recorded Fixtures",
        firstLabel: tl("Previous recorded fixtures ({count})", {
          count: previousSummary.count
        }),
        secondLabel: tl("Latest recorded fixtures ({count})", {
          count: latestSummary.count
        }),
        rows: recentRows,
        defaultType: "radar",
        note: recentNote,
        previewStatus: recentRows.length ? analysisComparisonStatus({ rows: recentRows }) : "Limited data",
        previewHtml: recentRows.length
          ? analysisInsightMiniChart({
            firstLabel: tl("Previous recorded fixtures"),
            secondLabel: tl("Latest recorded fixtures"),
            rows: recentRows
          })
          : '<span class="srw-insight-preview-empty">' +
            escHtml(noPlayerDataMessage()) + "</span>",
        commentary: recentRows.length
          ? analysisInsightCommentary({
            firstLabel: tl("Previous recorded fixtures"),
            secondLabel: tl("Latest recorded fixtures"),
            rows: recentRows
          })
          : [noPlayerDataMessage()],
        detailHtml: recentRows.length
          ? playerFilterControl(recentContext, recentPlayer) + analysisComparisonChart(
            "Latest vs Previous Recorded Fixtures",
            tl("Previous recorded fixtures ({count})", {
              count: previousSummary.count
            }),
            tl("Latest recorded fixtures ({count})", {
              count: latestSummary.count
            }),
            recentRows,
            recentContext,
            "radar",
            recentNote,
            false
          )
          : playerFilterControl(recentContext, recentPlayer) +
            '<p class="srw-analysis-note">' + escHtml(noPlayerDataMessage()) + "</p>"
      };
    } else {
      recentModel = unavailablePlayerInsight(
        recentContext, "Latest vs Previous Recorded Fixtures", recentContext, true
      );
    }
    analysisInsightModels.push(recentModel);

    var resultContext = "result-performance";
    var resultPlayer = playerFor(resultContext);
    var resultModel;
    if (resultPlayer) {
      var resultStats = playerOutcomeStats(
        career, resultPlayer.player.id, teamIds, filters
      );
      var resultWins = resultStats.wins;
      var resultLosses = resultStats.losses;
      var resultRows = [
        { label: "Goals per Fixture", first: resultWins.count ? resultWins.goals / resultWins.count : null,
          second: resultLosses.count ? resultLosses.goals / resultLosses.count : null,
          firstSample: resultWins.count, secondSample: resultLosses.count },
        { label: "Assists per Fixture", first: resultWins.count ? resultWins.assists / resultWins.count : null,
          second: resultLosses.count ? resultLosses.assists / resultLosses.count : null,
          firstSample: resultWins.count, secondSample: resultLosses.count },
        { label: "Saves per Fixture", first: resultWins.count ? resultWins.saves / resultWins.count : null,
          second: resultLosses.count ? resultLosses.saves / resultLosses.count : null,
          firstSample: resultWins.count, secondSample: resultLosses.count },
        { label: "Shots per Fixture", first: resultWins.count ? resultWins.shots / resultWins.count : null,
          second: resultLosses.count ? resultLosses.shots / resultLosses.count : null,
          firstSample: resultWins.count, secondSample: resultLosses.count }
      ];
      if (resultWins.pointFixtures && resultLosses.pointFixtures) {
        resultRows.push({
          label: "Score per Fixture",
          first: resultWins.points / resultWins.pointFixtures,
          second: resultLosses.points / resultLosses.pointFixtures,
          firstSample: resultWins.pointFixtures,
          secondSample: resultLosses.pointFixtures
        });
      }
      var resultNote = (resultWins.count < 5 || resultLosses.count < 5
        ? "One or both result groups have fewer than five recorded player fixtures; interpret this comparison cautiously. "
        : "") +
        "Drawn fixtures and fixtures without a recorded player line are excluded from this comparison.";
      var resultComparison = { rows: resultRows };
      var hasResultComparison = resultWins.count > 0 && resultLosses.count > 0;
      resultModel = {
        id: resultContext,
        title: "Player Performance by Fixture Result",
        firstLabel: tl("Wins ({count})", { count: resultWins.count }),
        secondLabel: tl("Losses ({count})", { count: resultLosses.count }),
        rows: resultRows,
        defaultType: "radar",
        note: resultNote,
        previewStatus: hasResultComparison
          ? analysisComparisonStatus(resultComparison) : "Limited data",
        previewHtml: hasResultComparison
          ? analysisInsightMiniChart({
            firstLabel: tl("Wins ({count})", { count: resultWins.count }),
            secondLabel: tl("Losses ({count})", { count: resultLosses.count }),
            rows: resultRows
          })
          : '<span class="srw-insight-preview-empty">' +
            escHtml(tl("Both a recorded win and a recorded loss with player match lines are needed for this comparison.")) +
            "</span>",
        commentary: hasResultComparison
          ? analysisInsightCommentary({
            firstLabel: tl("Wins ({count})", { count: resultWins.count }),
            secondLabel: tl("Losses ({count})", { count: resultLosses.count }),
            rows: resultRows
          })
          : [tl("Both a recorded win and a recorded loss with player match lines are needed for this comparison.")],
        detailHtml: playerFilterControl(resultContext, resultPlayer) +
          (hasResultComparison ? analysisComparisonChart(
            "Player Performance by Fixture Result",
            tl("Wins ({count})", { count: resultWins.count }),
            tl("Losses ({count})", { count: resultLosses.count }),
            resultRows,
            resultContext,
            "radar",
            resultNote,
            false
          ) : '<p class="srw-analysis-note">' +
            escHtml(tl("Both a recorded win and a recorded loss with player match lines are needed for this comparison.")) +
            "</p>")
      };
    } else {
      resultModel = unavailablePlayerInsight(
        resultContext, "Player Performance by Fixture Result", resultContext, true
      );
    }
    analysisInsightModels.push(resultModel);

    var overviewRankedPlayers = analysisLeaderboard(
      playerPopulationFor("top-players"), analysisRankingMetric, analysisRankingOrder
    );
    var topPlayersPopulation = playerPopulationFor("top-players");
    if (overviewRankedPlayers.length) {
      var leadingPlayer = overviewRankedPlayers[0];
      overviewExtraModels.push({
        id: "top-players",
        title: analysisRankingOrder === "asc" ? "Lowest Ranked Players" : "Top Players",
        previewHtml: analysisRankingMiniPreview(
          topPlayersPopulation, analysisRankingMetric, analysisRankingOrder
        ),
        previewStatus: analysisRankingOrder === "asc" ? "Lowest ranked player" : "Top ranked player",
        commentary: [tl("{player} is first in this ranking for {metric}, with {value}.", {
          player: leadingPlayer.row.player.name,
          value: analysisMetricDisplayValue(
            analysisRankingMetric, leadingPlayer.value, leadingPlayer.row
          ),
          metric: tl(analysisMetricLabel(analysisRankingMetric))
        })],
        detailHtml: playerFilterControl("top-players", playerFor("top-players")) +
          rankingControls +
          analysisLeaderboardHtml(topPlayersPopulation, analysisRankingMetric, analysisRankingOrder)
      });
    } else {
      overviewExtraModels.push(unavailablePlayerInsight(
        "top-players", "Top Players", "top-players"
      ));
    }
    var quadrantPopulation = playerPopulationFor("quadrant");
    var quadrantPreview = analysisQuadrantMiniPreview(
      quadrantPopulation, analysisScatterX, analysisScatterY, career.userTeamId
    );
    if (quadrantPreview) {
      overviewExtraModels.push({
        id: "quadrant",
        title: "Player Quadrant Comparison",
        previewStatus: "Player positions",
        previewHtml: quadrantPreview,
        commentary: [tl("The chart compares {x} with {y}; your players are grouped by their position on both stats.", {
          x: tl(analysisMetricLabel(analysisScatterX)),
          y: tl(analysisMetricLabel(analysisScatterY))
        }), tl("Your club's players are blue; players at other clubs are pink.")].concat(
          analysisQuadrantCommentary(
            quadrantPopulation, analysisScatterX, analysisScatterY, career.userTeamId
          )
        ),
        detailHtml: playerFilterControl("quadrant", playerFor("quadrant")) +
          '<p class="srw-chart-caption">' +
          escHtml(tl("Weekly wage and game-estimated market value are available as player metrics. Market value is not a transfer asking price. Unknown values are omitted; choose either financial metric horizontally and an individual-game or per-fixture stat vertically to compare it with performance.")) +
          "</p>" + scatterAxisControls + analysisScatterChart(
            quadrantPopulation, analysisScatterX, analysisScatterY, career.userTeamId
          )
      });
    } else {
      overviewExtraModels.push(unavailablePlayerInsight(
        "quadrant", "Player Quadrant Comparison", "quadrant"
      ));
    }
    var finishingPopulation = playerPopulationFor("finishing-efficiency");
    var finishingEfficiencyPreview = analysisQuadrantMiniPreview(
      finishingPopulation, "shots_per_game", "shot_conversion",
      career.userTeamId, "Finishing Efficiency"
    );
    if (finishingEfficiencyPreview) {
      overviewExtraModels.push({
        id: "finishing-efficiency",
        title: "Finishing Efficiency",
        previewStatus: "Shot volume vs conversion",
        previewHtml: finishingEfficiencyPreview,
        commentary: analysisFinishingCommentary(finishingPopulation, career.userTeamId),
        note: "Compares shots per individual game with the share of shots converted into goals. Only players with both recorded values appear. Player-season totals may include previous clubs after a transfer.",
        detailHtml: playerFilterControl("finishing-efficiency", playerFor("finishing-efficiency")) +
          analysisScatterChart(
          finishingPopulation, "shots_per_game", "shot_conversion",
          career.userTeamId, "Finishing Efficiency", {
            additionalMetrics: [{ key: "goals_per_game", label: "Goals per Individual Game" }],
            includeSeasonSample: true
          }
        )
      });
    } else {
      overviewExtraModels.push(unavailablePlayerInsight(
        "finishing-efficiency", "Finishing Efficiency", "finishing-efficiency"
      ));
    }
    var defensivePopulation = playerPopulationFor("defensive-contribution");
    var defensivePreview = analysisQuadrantMiniPreview(
      defensivePopulation, "saves_per_game", "team_goals_against_per_game",
      career.userTeamId, "Defensive Contribution"
    );
    if (defensivePreview) {
      var defensiveNote = "Compares player saves per individual game with their club's goals conceded per individual game. This is not a save percentage and does not adjust for shots faced. Player-season saves may include previous clubs after a transfer.";
      overviewExtraModels.push({
        id: "defensive-contribution",
        title: "Defensive Contribution",
        previewStatus: "Saves vs team goals conceded",
        previewHtml: defensivePreview,
        commentary: analysisDefensiveCommentary(
          defensivePopulation, career.userTeamId
        ),
        note: defensiveNote,
        detailHtml: playerFilterControl(
          "defensive-contribution", playerFor("defensive-contribution")
        ) + '<p class="srw-chart-caption">' + escHtml(tl(defensiveNote)) + "</p>" +
          analysisScatterChart(
            defensivePopulation, "saves_per_game", "team_goals_against_per_game",
            career.userTeamId, "Defensive Contribution", {
              additionalMetrics: [{
                key: "saves_per_goal_allowed",
                label: "Saves per Goal Allowed (SVPGA)"
              }],
              includeSeasonSample: true
            }
          )
      });
    } else {
      overviewExtraModels.push(unavailablePlayerInsight(
        "defensive-contribution", "Defensive Contribution",
        "defensive-contribution"
      ));
    }
    var vorContext = "value-over-rating";
    var vorPopulation = playerPopulationFor(vorContext);
    var vorModel = analysisValueOverRating(vorPopulation);
    if (vorModel) {
      overviewExtraModels.push({
        id: "value-over-rating",
        title: "Rating vs. Production",
        previewStatus: "Production vs rating",
        previewHtml: analysisValueOverRatingPreview(vorModel, career.userTeamId),
        commentary: analysisValueOverRatingCommentary(vorModel, career.userTeamId),
        note: "Ratings come from the game's own player view, so players whose rating is hidden are excluded. Player-season totals may include previous clubs after a transfer.",
        detailHtml: playerFilterControl(vorContext, playerFor(vorContext)) +
          analysisValueOverRatingChart(vorModel, career.userTeamId) +
          analysisValueOverRatingTable(vorModel)
      });
    } else {
      overviewExtraModels.push(unavailablePlayerInsight(
        "value-over-rating", "Rating vs. Production", vorContext
      ));
    }
    var shareClubRows = rankedPlayers.filter(function (row) {
      return row.team && String(row.team.id) === String(career.userTeamId);
    });
    var shareModel = analysisContributionShare(shareClubRows);
    if (shareModel) {
      overviewExtraModels.push({
        id: "contribution-share",
        title: "Contribution Share",
        previewStatus: "Share of club output",
        previewHtml: analysisShareBars(shareModel, true),
        commentary: analysisShareCommentary(shareModel),
        note: "Uses recorded season totals for your club's current roster. Totals can include games for previous clubs after a transfer, so shares may not add up to the club's whole output.",
        detailHtml: '<section class="srw-analysis-chart"><h2>' + escHtml(tl("Contribution Share")) +
          '</h2><p class="srw-chart-caption">' +
          escHtml(tl("Each bar splits one stat across your club's players. Hover a segment for exact values.")) +
          "</p>" + analysisShareBars(shareModel, false) + analysisShareLegend(shareModel) + "</section>"
      });
    } else {
      overviewExtraModels.push({
        id: "contribution-share",
        title: "Contribution Share",
        previewStatus: "Limited data",
        previewHtml: '<span class="srw-insight-preview-empty">' + escHtml(noPlayerDataMessage()) + "</span>",
        commentary: [noPlayerDataMessage()],
        detailHtml: '<p class="srw-analysis-note">' + escHtml(noPlayerDataMessage()) + "</p>"
      });
    }
    var winShareModel = analysisWinShare(career.fixtures, shareClubRows, career.userTeamId);
    if (winShareModel) {
      overviewExtraModels.push({
        id: "win-share",
        title: "Win Share",
        previewStatus: "Results with vs. without",
        previewHtml: analysisWinSharePreview(winShareModel),
        commentary: analysisWinShareCommentary(winShareModel),
        note: "Counts recorded series with retained player lines for your club, from each player's first recorded appearance. It shows an association, not proof of impact, and also reflects the opposition faced.",
        detailHtml: '<section class="srw-analysis-chart"><h2>' + escHtml(tl("Win Share")) +
          '</h2><p class="srw-chart-caption">' +
          escHtml(tl("Your club's series win rate when each player appears compared with series they missed. Players need at least {n} recorded appearances; * marks a small sample.", { n: WIN_SHARE_MIN_WITH })) +
          "</p>" + analysisWinShareTable(winShareModel) +
          '<p class="srw-analysis-note">' + escHtml(tl("{sample} recorded series; club win rate {rate}%.", {
            sample: winShareModel.sample, rate: Math.round(winShareModel.clubWinRate)
          })) + (winShareModel.alwaysPlayed
            ? " " + escHtml(tl("{count} players appeared in every series since their first appearance, so they have no comparison.", { count: winShareModel.alwaysPlayed }))
            : "") + "</p></section>"
      });
    } else {
      overviewExtraModels.push({
        id: "win-share",
        title: "Win Share",
        previewStatus: "Limited data",
        previewHtml: '<span class="srw-insight-preview-empty">' + escHtml(tl("Not enough recorded series with player lines to compare results with and without a player.")) + "</span>",
        commentary: [tl("Not enough recorded series with player lines to compare results with and without a player.")],
        detailHtml: '<p class="srw-analysis-note">' + escHtml(tl("Not enough recorded series with player lines to compare results with and without a player.")) + "</p>"
      });
    }
    var preferences = model.analysisPreferences || {};
    var preferencesContent = '<section class="srw-settings"><div class="srw-settings-head"><h2>' +
      escHtml(tl("Analysis Preferences")) + '</h2><p>' +
      escHtml(tl("Choose which optional Data Analyst reports are delivered to your inbox.")) +
      "</p></div><fieldset class=\"srw-options\">";
    preferencesContent += preferences.monthlyAvailable
      ? '<label><input type="checkbox" data-srw-setting="analysisMonthlyReportEnabled"' +
        (preferences.monthlyEnabled ? " checked" : "") + "> " +
        escHtml(tl("Send a monthly report about my club")) + "</label>"
      : '<p class="srw-locked">' + escHtml(tl("Tier II Data Analyst required for monthly club reports.")) + "</p>";
    preferencesContent += preferences.opponentAvailable
      ? '<label><input type="checkbox" data-srw-setting="analysisOpponentPreviewEnabled"' +
        (preferences.opponentEnabled ? " checked" : "") + "> " +
        escHtml(tl("Send a preview before each upcoming match")) + "</label>"
      : '<p class="srw-locked">' + escHtml(tl("Tier III Data Analyst required for opponent previews.")) + "</p>";
    preferencesContent += "</fieldset></section>";
    var body = analysisView === "overview" ? analysisOverview(analysisInsightModels, overviewExtraModels)
      : analysisView === "players" ? playerContent
      : analysisView === "preferences" ? preferencesContent : clubContent;
    return base + '<div class="srw-analysis-meta">' + escHtml(tl("{tier} Data Analyst · {season}", {
      tier: data.tierLabel, season: seasonName
    })) + "</div>" +
      '<p class="srw-analysis-note">' +
      escHtml(tl("Only recorded fixtures and player match lines are counted. Missing or compacted detail is unavailable, not zero; club rankings include only clubs with recorded results.")) +
      "</p>" + '<nav class="srw-analysis-nav">' + tabs + "</nav>" +
      analysisStatGuideHtml() +
      body + "</div></main>";
  }

  var previousTab = tabInnerHtml;
  tabInnerHtml = function () {
    if (tab === "staff-rework") return pageHtml();
    if (tab === "analysis") return analysisPage();
    return previousTab.apply(this, arguments);
  };

  var previousTopbar = topbarHtml;
  topbarHtml = function () {
    var html = previousTopbar.apply(this, arguments);
    var button = '<button class="' + (tab === "staff-rework" ? "active" : "") +
      '" data-action="tab" data-tab="staff-rework">' + escHtml(tl("Staff")) + "</button>" +
      '<button class="' + (tab === "analysis" ? "active" : "") +
      '" data-action="tab" data-tab="analysis">' + escHtml(tl("Analysis")) + "</button>";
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

  function captureWindowScroll() {
    var scrollingElement = typeof document !== "undefined" && document.scrollingElement;
    var canScrollWindow = typeof window !== "undefined" &&
      typeof window.scrollTo === "function";
    // The staff page scrolls inside its own .srw-page container
    // (height:100%; overflow:auto), so the window scroll stays at 0 and
    // restoring only the window would be a no-op.
    var page = typeof document !== "undefined" && document.querySelector
      ? document.querySelector(".srw-page") : null;
    return {
      left: scrollingElement ? scrollingElement.scrollLeft
        : canScrollWindow ? window.scrollX || window.pageXOffset || 0 : 0,
      top: scrollingElement ? scrollingElement.scrollTop
        : canScrollWindow ? window.scrollY || window.pageYOffset || 0 : 0,
      pageLeft: page ? page.scrollLeft : 0,
      pageTop: page ? page.scrollTop : 0
    };
  }

  function restoreWindowScroll(position) {
    function apply() {
      var scrollingElement = typeof document !== "undefined" && document.scrollingElement;
      var canScrollWindow = typeof window !== "undefined" &&
        typeof window.scrollTo === "function";
      if (scrollingElement) {
        scrollingElement.scrollLeft = position.left;
        scrollingElement.scrollTop = position.top;
      } else if (canScrollWindow) {
        window.scrollTo(position.left, position.top);
      }
      // Restore the in-page scroll container that the host render just
      // replaced; the fresh .srw-page starts at scrollTop 0.
      var page = typeof document !== "undefined" && document.querySelector
        ? document.querySelector(".srw-page") : null;
      if (page) {
        page.scrollLeft = position.pageLeft;
        page.scrollTop = position.pageTop;
      }
    }
    apply();
    // The host re-render can settle after this frame; restore once more.
    if (typeof window !== "undefined" &&
        typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(apply);
    }
  }

  function callStaff(command) {
    // Capture the scroll position before the async round-trip so the page
    // does not jump back to the top when the re-render lands.
    var scrollPosition = captureWindowScroll();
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
      restoreWindowScroll(scrollPosition);
    }).catch(function (error) {
      showToast(tl("Error: {message}", { message: error.message }), "error");
    });
  }

  function renderPreservingScroll(scrollOrigin) {
    var scrollingElement = typeof document !== "undefined" && document.scrollingElement;
    var canScrollWindow = typeof window !== "undefined" &&
      typeof window.scrollTo === "function";
    var left = scrollingElement ? scrollingElement.scrollLeft
      : canScrollWindow ? window.scrollX || window.pageXOffset || 0 : 0;
    var top = scrollingElement ? scrollingElement.scrollTop
      : canScrollWindow ? window.scrollY || window.pageYOffset || 0 : 0;
    var scrollPositions = [];
    function elementIdentity(element) {
      return {
        id: element.id || "",
        tagName: element.tagName || "",
        className: typeof element.className === "string" ? element.className : ""
      };
    }
    function sameElementIdentity(element, identity) {
      var currentIdentity = elementIdentity(element);
      return currentIdentity.id === identity.id &&
        currentIdentity.tagName === identity.tagName &&
        currentIdentity.className === identity.className;
    }
    function matchingElements(identity) {
      if (!identity.id && !identity.className || !document.querySelectorAll) return [];
      var elements = document.querySelectorAll("*");
      var matches = [];
      for (var index = 0; index < elements.length; index++) {
        if (sameElementIdentity(elements[index], identity)) matches.push(elements[index]);
      }
      return matches;
    }
    function captureScrollPosition(element) {
      if (!element || (!element.scrollTop && !element.scrollLeft)) return;
      var identity = elementIdentity(element);
      var matches = matchingElements(identity);
      scrollPositions.push({
        element: element,
        left: element.scrollLeft,
        top: element.scrollTop,
        identity: identity,
        matchIndex: matches.indexOf(element)
      });
    }
    captureScrollPosition(scrollingElement);
    for (var ancestor = scrollOrigin; ancestor && ancestor !== document;
         ancestor = ancestor.parentElement) {
      captureScrollPosition(ancestor);
    }
    function restoreScrollPosition() {
      scrollPositions.forEach(function (position) {
        var element = position.element;
        if (element.isConnected === false) {
          var matches = matchingElements(position.identity);
          element = matches[position.matchIndex] || matches[0];
        }
        if (!element) return;
        element.scrollLeft = position.left;
        element.scrollTop = position.top;
      });
      if (scrollingElement) {
        scrollingElement.scrollLeft = left;
        scrollingElement.scrollTop = top;
      } else if (canScrollWindow) {
        window.scrollTo(left, top);
      }
    }
    render();
    restoreScrollPosition();
    if (typeof window !== "undefined" &&
        typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(restoreScrollPosition);
    }
  }

  function toggleScatterSelection(playerId, scrollOrigin) {
    var selectedId = String(playerId);
    analysisScatterSelectedPlayerId =
      String(analysisScatterSelectedPlayerId) === selectedId ? null : selectedId;
    renderPreservingScroll(scrollOrigin);
  }

  function toggleClubScatterSelection(clubId, scrollOrigin) {
    var selectedId = String(clubId);
    analysisScatterSelectedClubId =
      String(analysisScatterSelectedClubId) === selectedId ? null : selectedId;
    renderPreservingScroll(scrollOrigin);
  }

  function analysisSearchInputKind(target) {
    if (target.matches("[data-srw-analysis-team-search]")) return "team";
    if (target.matches("[data-srw-analysis-player-search]")) return "player";
    if (target.matches("[data-srw-analysis-opponent-search]")) return "opponent";
    return null;
  }

  function filterAnalysisSearchChoices(target) {
    var picker = target.closest(".srw-analysis-picker");
    var list = picker && picker.querySelector("[data-srw-analysis-search-list]");
    if (!list) return;
    var choices = list.querySelectorAll("[data-srw-analysis-search-choice]");
    var query = String(target.value || "").trim().toLowerCase();
    var visibleCount = 0;
    for (var index = 0; index < choices.length; index++) {
      var label = choices[index].getAttribute("data-search-label") || "";
      choices[index].hidden = label.indexOf(query) < 0;
      if (!choices[index].hidden) visibleCount++;
    }
    var empty = list.querySelector("[data-srw-analysis-search-empty]");
    if (empty) empty.hidden = visibleCount > 0;
    var kind = analysisSearchInputKind(target);
    if (kind === "team") analysisTeamSearchQuery = target.value;
    else if (kind === "player") {
      var playerContext = target.getAttribute("data-srw-analysis-player-context") ||
        "player-analytics";
      analysisPlayerFilterState(playerContext).searchQuery = target.value;
    }
    else if (kind === "opponent") analysisOpponentSearchQuery = target.value;
  }

  function selectAnalysisSearchChoice(choice, scrollOrigin) {
    var kind = choice.getAttribute("data-srw-analysis-search-kind");
    var id = choice.getAttribute("data-id");
    if (id == null) return;
    if (kind === "team") {
      analysisTeamId = id;
      analysisTeamSearchQuery = null;
    } else if (kind === "player") {
      var playerContext = choice.getAttribute("data-srw-analysis-search-context") ||
        "player-analytics";
      var playerState = analysisPlayerFilterState(playerContext);
      playerState.playerId = id;
      playerState.playerSource = playerState.group === "club" ? "club" : "other";
      playerState.searchQuery = null;
    } else if (kind === "opponent") {
      if (id !== analysisOpponentId) {
        analysisOpponentId = id;
        analysisFixtureId = "all";
        analysisMonth = "all";
      }
      analysisOpponentSearchQuery = null;
    } else {
      return;
    }
    renderPreservingScroll(scrollOrigin);
  }

  document.addEventListener("toggle", function (event) {
    var target = event.target;
    if (!target || !target.matches) return;
    if (!target.matches("[data-srw-analysis-details]")) return;
    var key = target.getAttribute("data-srw-analysis-details");
    if (key) analysisDetailsOpen[key] = !!target.open;
  }, true);

  document.addEventListener("input", function (event) {
    var target = event.target;
    if (target && target.matches && analysisSearchInputKind(target)) filterAnalysisSearchChoices(target);
  }, true);

  var analysisTableDrag = null;
  document.addEventListener("pointerdown", function (event) {
    var target = event.target;
    var wrapper = target && target.closest
      ? target.closest(".srw-analysis-table-wrap") : null;
    if (!wrapper || (event.pointerType && event.pointerType !== "mouse") ||
        (event.button != null && event.button !== 0) ||
        wrapper.scrollWidth <= wrapper.clientWidth ||
        (target.closest && target.closest("button, a, input, select, textarea, summary, [contenteditable=true]"))) {
      return;
    }
    analysisTableDrag = {
      wrapper: wrapper,
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: wrapper.scrollLeft,
      moved: false
    };
    if (event.preventDefault) event.preventDefault();
  }, true);
  document.addEventListener("pointermove", function (event) {
    if (!analysisTableDrag ||
        (analysisTableDrag.pointerId != null && event.pointerId !== analysisTableDrag.pointerId)) return;
    var distance = event.clientX - analysisTableDrag.startX;
    if (!analysisTableDrag.moved && Math.abs(distance) < 4) return;
    analysisTableDrag.moved = true;
    analysisTableDrag.wrapper.classList.add("is-dragging");
    analysisTableDrag.wrapper.scrollLeft = analysisTableDrag.startScrollLeft - distance;
  }, true);
  function finishAnalysisTableDrag(event) {
    if (!analysisTableDrag ||
        (analysisTableDrag.pointerId != null && event.pointerId != null &&
          event.pointerId !== analysisTableDrag.pointerId)) return;
    analysisTableDrag.wrapper.classList.remove("is-dragging");
    analysisTableDrag = null;
  }
  document.addEventListener("pointerup", finishAnalysisTableDrag, true);
  document.addEventListener("pointercancel", finishAnalysisTableDrag, true);
  document.addEventListener("wheel", function (event) {
    var target = event.target;
    var wrapper = event.shiftKey && target && target.closest
      ? target.closest(".srw-analysis-table-wrap") : null;
    if (!wrapper || wrapper.scrollWidth <= wrapper.clientWidth || !event.deltaY) return;
    wrapper.scrollLeft += event.deltaY;
    event.preventDefault();
  }, { capture: true, passive: false });

  document.addEventListener("click", function (event) {
    var target = event.target && event.target.closest
      ? event.target.closest("[data-srw-group-toggle], [data-srw-group-toggle-all], [data-srw-analysis-insight-open], [data-srw-analysis-insight-close], [data-srw-analysis-search-choice], [data-srw-analysis-view], [data-srw-hire], [data-srw-upgrade], [data-srw-renew], [data-srw-train], [data-srw-fire], [data-srw-xp-help], [data-srw-pay-rent], [data-srw-loan-action], [data-srw-scatter-player-id], [data-srw-scatter-clear], [data-srw-club-scatter-id], [data-srw-club-scatter-clear], [data-srw-table-sort]")
      : null;
    if (!target || target.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    if (target.hasAttribute("data-srw-group-toggle-all")) {
      var openAll = target.getAttribute("data-srw-group-toggle-all") === "open";
      Array.prototype.forEach.call(document.querySelectorAll("[data-srw-staff-group]"), function (section) {
        staffGroupsOpen[section.getAttribute("data-srw-staff-group")] = openAll;
      });
      renderPreservingScroll(target);
    } else if (target.hasAttribute("data-srw-group-toggle")) {
      var groupKey = target.getAttribute("data-srw-group-toggle");
      staffGroupsOpen[groupKey] = !staffGroupsOpen[groupKey];
      renderPreservingScroll(target);
      var groupButton = document.querySelector('button[data-srw-group-toggle="' + groupKey + '"]');
      if (groupButton && typeof groupButton.focus === "function") groupButton.focus();
    } else if (target.hasAttribute("data-srw-analysis-insight-open")) {
      var insightId = target.getAttribute("data-srw-analysis-insight-open");
      if (analysisOverviewModels.some(function (model) { return model.id === insightId; })) {
        analysisInsightOpenId = insightId;
        renderPreservingScroll(target);
        var closeButton = document.querySelector(".srw-analysis-insight-close");
        if (closeButton && typeof closeButton.focus === "function") closeButton.focus();
      }
    } else if (target.hasAttribute("data-srw-analysis-insight-close")) {
      var closedInsightId = analysisInsightOpenId;
      analysisInsightOpenId = null;
      renderPreservingScroll(target);
      var insightTrigger = document.querySelector(
        '[data-srw-analysis-insight-open="' + closedInsightId + '"]'
      );
      if (insightTrigger && typeof insightTrigger.focus === "function") insightTrigger.focus();
    } else if (target.hasAttribute("data-srw-analysis-search-choice")) {
      selectAnalysisSearchChoice(target, target);
    } else if (target.hasAttribute("data-srw-table-sort")) {
      var tableId = target.getAttribute("data-srw-table-sort");
      var column = target.getAttribute("data-srw-table-column");
      var allowedColumns = analysisSortableColumns[tableId];
      if (allowedColumns && allowedColumns.indexOf(column) >= 0) {
        var currentSort = analysisTableSort[tableId];
        analysisTableSort[tableId] = {
          column: column,
          direction: currentSort && currentSort.column === column &&
            currentSort.direction === "ascending" ? "descending" : "ascending"
        };
        renderPreservingScroll(target);
      }
    } else if (target.hasAttribute("data-srw-analysis-view")) {
      var requestedView = target.getAttribute("data-srw-analysis-view");
      if (requestedView === "overview" || requestedView === "club" ||
          requestedView === "players" || requestedView === "preferences") {
        analysisView = requestedView;
        analysisInsightOpenId = null;
        renderPreservingScroll(target);
      }
    } else if (target.hasAttribute("data-srw-scatter-player-id")) {
      toggleScatterSelection(target.getAttribute("data-srw-scatter-player-id"), target);
    } else if (target.hasAttribute("data-srw-scatter-clear")) {
      analysisScatterSelectedPlayerId = null;
      renderPreservingScroll(target);
    } else if (target.hasAttribute("data-srw-club-scatter-id")) {
      toggleClubScatterSelection(target.getAttribute("data-srw-club-scatter-id"), target);
    } else if (target.hasAttribute("data-srw-club-scatter-clear")) {
      analysisScatterSelectedClubId = null;
      renderPreservingScroll(target);
    } else if (target.hasAttribute("data-srw-loan-action")) {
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
      var seasonsInput = document.querySelector('[data-srw-contract-seasons="' + role + '"]');
      var candidateInput = document.querySelector('[data-srw-candidate="' + role + '"]');
      var hirePayload = {
        op: "hire",
        role: role,
        tier: tierInput ? tierInput.value : "bad",
        name: nameInput ? nameInput.value : ""
      };
      // Phase B: when a market candidate is selected, hire that exact listing.
      if (candidateInput && candidateInput.value) {
        hirePayload.listingId = Number(candidateInput.value);
        var selectedCandidateOption = candidateInput.options && candidateInput.options[candidateInput.selectedIndex];
        var candidateTierAttr = selectedCandidateOption && selectedCandidateOption.getAttribute("data-tier");
        if (candidateTierAttr) hirePayload.tier = candidateTierAttr;
      }
      if (seasonsInput && seasonsInput.value) hirePayload.seasons = Number(seasonsInput.value);
      callStaff(hirePayload);
    } else if (target.hasAttribute("data-srw-upgrade")) {
      var upgradeRole = target.getAttribute("data-srw-role");
      var card = target.closest(".srw-card");
      var upgradeTier = card && card.querySelector('[data-srw-tier="' + upgradeRole + '"]');
      var upgradeName = card && card.querySelector('[data-srw-name="' + upgradeRole + '"]');
      var upgradeSeasons = card && card.querySelector('[data-srw-contract-seasons="' + upgradeRole + '"]');
      var upgradePayload = {
        op: "hire",
        role: upgradeRole,
        tier: upgradeTier ? upgradeTier.value : (target.getAttribute("data-srw-upgrade-tier") || "bad"),
        name: upgradeName ? upgradeName.value : "",
        replaceId: Number(target.getAttribute("data-srw-upgrade"))
      };
      if (upgradeSeasons && upgradeSeasons.value) upgradePayload.seasons = Number(upgradeSeasons.value);
      callStaff(upgradePayload);
    } else if (target.hasAttribute("data-srw-renew")) {
      var renewId = Number(target.getAttribute("data-srw-renew"));
      var renewSeasonsInput = document.querySelector('[data-srw-renew-seasons="' + renewId + '"]');
      callStaff({
        op: "renew",
        id: renewId,
        seasons: renewSeasonsInput && renewSeasonsInput.value ? Number(renewSeasonsInput.value) : 2
      });
    } else if (target.hasAttribute("data-srw-train")) {
      var trainId = Number(target.getAttribute("data-srw-train"));
      var trainSelect = document.querySelector('[data-srw-train-attribute="' + trainId + '"]');
      callStaff({
        op: "train",
        id: trainId,
        attribute: trainSelect && trainSelect.value ? trainSelect.value : null
      });
    } else if (target.hasAttribute("data-srw-xp-help")) {
      xpHelpOpen = !xpHelpOpen;
      renderPreservingScroll(target);
      var xpHelpButton = document.querySelector("[data-srw-xp-help]");
      if (xpHelpButton && typeof xpHelpButton.focus === "function") xpHelpButton.focus();
    } else if (target.hasAttribute("data-srw-fire")) {
      callStaff({ op: "fire", id: Number(target.getAttribute("data-srw-fire")) });
    } else {
      callStaff({ op: "pay-rent" });
    }
  }, true);

  document.addEventListener("keydown", function (event) {
    var target = event.target;
    if (!target || !target.matches || !analysisSearchInputKind(target)) return;
    if (event.key === "Escape") {
      var kind = analysisSearchInputKind(target);
      if (kind === "team") analysisTeamSearchQuery = null;
      else if (kind === "player") {
        var playerContext = target.getAttribute("data-srw-analysis-player-context") ||
          "player-analytics";
        analysisPlayerFilterState(playerContext).searchQuery = null;
      }
      else analysisOpponentSearchQuery = null;
      renderPreservingScroll(target);
      return;
    }
    if (event.key !== "Enter" && event.key !== "ArrowDown") return;
    var picker = target.closest(".srw-analysis-picker");
    var list = picker && picker.querySelector("[data-srw-analysis-search-list]");
    var choices = list && list.querySelectorAll("[data-srw-analysis-search-choice]");
    if (!choices) return;
    for (var index = 0; index < choices.length; index++) {
      if (choices[index].hidden) continue;
      event.preventDefault();
      if (event.key === "Enter") selectAnalysisSearchChoice(choices[index], target);
      else if (typeof choices[index].focus === "function") choices[index].focus();
      return;
    }
  }, true);

  document.addEventListener("keydown", function (event) {
    if (!analysisInsightOpenId) return;
    if (event.key === "Escape") {
      event.preventDefault();
      var closedInsightId = analysisInsightOpenId;
      analysisInsightOpenId = null;
      renderPreservingScroll(event.target);
      var insightTrigger = document.querySelector(
        '[data-srw-analysis-insight-open="' + closedInsightId + '"]'
      );
      if (insightTrigger && typeof insightTrigger.focus === "function") insightTrigger.focus();
      return;
    }
    if (event.key !== "Tab") return;
    var dialog = document.querySelector("[data-srw-analysis-insight-dialog]");
    var focusable = dialog && dialog.querySelectorAll(
      'button:not([disabled]), select:not([disabled]), [tabindex="0"]'
    );
    if (!focusable || !focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }, true);

  document.addEventListener("keydown", function (event) {
    var target = event.target;
    if ((event.key !== "Enter" && event.key !== " ") ||
        !target || !target.matches ||
        !target.matches("[data-srw-scatter-player-id], [data-srw-club-scatter-id]")) return;
    event.preventDefault();
    if (target.matches("[data-srw-club-scatter-id]")) {
      toggleClubScatterSelection(target.getAttribute("data-srw-club-scatter-id"), target);
    } else {
      toggleScatterSelection(target.getAttribute("data-srw-scatter-player-id"), target);
    }
  }, true);

  document.addEventListener("change", function (event) {
    var target = event.target;
    if (!target || !target.matches) return;
    if (target.matches("[data-srw-analysis-comparison-metric]")) {
      var metricChartId = target.getAttribute("data-srw-analysis-comparison-metric");
      var metricLabel = target.getAttribute("data-srw-analysis-metric-label");
      var comparisonModel = analysisOverviewModels.find(function (model) {
        return model.id === metricChartId;
      });
      if (!comparisonModel || !Array.isArray(comparisonModel.rows) || !metricLabel) return;
      var selectedMetrics = Array.isArray(analysisComparisonMetricFilters[metricChartId])
        ? analysisComparisonMetricFilters[metricChartId].slice()
        : comparisonModel.rows.map(function (row) { return String(row.label); });
      if (target.checked) {
        if (selectedMetrics.indexOf(metricLabel) < 0) selectedMetrics.push(metricLabel);
      } else {
        selectedMetrics = selectedMetrics.filter(function (label) { return label !== metricLabel; });
        if (!selectedMetrics.length) {
          target.checked = true;
          return;
        }
      }
      analysisComparisonMetricFilters[metricChartId] = selectedMetrics;
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-visualization]")) {
      var chartId = target.getAttribute("data-srw-analysis-chart-id");
      var chartTypes = ["bars", "radar", "table"];
      if (chartTypes.indexOf(target.value) >= 0) {
        analysisVisualizationTypes[chartId] = target.value;
      }
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-player-group]")) {
      if (["all", "club", "other"].indexOf(target.value) >= 0) {
        var groupContext = target.getAttribute("data-srw-analysis-player-context") ||
          "player-analytics";
        var groupState = analysisPlayerFilterState(groupContext);
        if (groupState.group !== target.value) {
          groupState.playerId = null;
          groupState.playerSource = target.value === "club" ? "club" : "other";
          groupState.searchQuery = null;
        }
        groupState.group = target.value;
      }
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-player-region]")) {
      var regionContext = target.getAttribute("data-srw-analysis-player-context") ||
        "player-analytics";
      var regionState = analysisPlayerFilterState(regionContext);
      regionState.region = target.value || "all";
      regionState.searchQuery = null;
      if (regionState.playerSource === "other") {
        regionState.playerId = null;
        regionState.playerSource = "club";
      }
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-player-playstyle]")) {
      var playstyleContext = target.getAttribute("data-srw-analysis-player-context") ||
        "player-analytics";
      var availablePlaystyles = S && S.staffRework && S.staffRework.playstyleOptions;
      var validPlaystyle = target.value === "all" ||
        Array.isArray(availablePlaystyles) && availablePlaystyles.some(function (style) {
          return style && style.id === target.value;
        });
      if (validPlaystyle) {
        var playstyleState = analysisPlayerFilterState(playstyleContext);
        playstyleState.playstyle = target.value;
        playstyleState.playerId = null;
        playstyleState.searchQuery = null;
      }
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-club-player]")) {
      var clubPlayerContext = target.getAttribute("data-srw-analysis-player-context") ||
        "player-analytics";
      var clubPlayerState = analysisPlayerFilterState(clubPlayerContext);
      if (clubPlayerState.group !== "club") return;
      clubPlayerState.playerId = target.value || null;
      clubPlayerState.playerSource = "club";
      clubPlayerState.searchQuery = null;
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-team-region]")) {
      analysisTeamRegion = target.value || "all";
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-region]")) {
      analysisRegionId = target.value || "all";
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-period]")) {
      analysisPeriod = target.value === "monthly" ? "monthly" : "fixture";
      analysisFixtureId = "all";
      analysisMonth = "all";
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-fixture]")) {
      analysisFixtureId = target.value || "all";
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-month]")) {
      analysisMonth = target.value || "all";
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-ranking-metric]")) {
      if (analysisRankingMetrics.indexOf(target.value) >= 0) analysisRankingMetric = target.value;
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-ranking-order]")) {
      if (target.value === "asc" || target.value === "desc") analysisRankingOrder = target.value;
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-region-column], [data-srw-analysis-club-column]")) {
      var regionColumn = target.matches("[data-srw-analysis-region-column]");
      var columns = regionColumn ? analysisRegionMetricColumns : analysisClubMetricColumns;
      var options = regionColumn ? analysisRegionMetricOptions : analysisClubMetricOptions;
      var columnIndex = Number(target.getAttribute(
        regionColumn ? "data-srw-analysis-region-column" : "data-srw-analysis-club-column"
      ));
      if (Number.isInteger(columnIndex) && columnIndex >= 0 &&
          columnIndex < columns.length && options.some(function (option) {
            return option[0] === target.value;
          })) {
        columns[columnIndex] = target.value;
        renderPreservingScroll(target);
      }
      return;
    }
    if (target.matches("[data-srw-analysis-player-column]")) {
      var columnIndex = Number(target.getAttribute("data-srw-analysis-player-column"));
      if (Number.isInteger(columnIndex) && columnIndex >= 0 &&
          columnIndex < analysisPlayerMetricColumns.length &&
          analysisPlayerMetricOptions.indexOf(target.value) >= 0) {
        analysisPlayerMetricColumns[columnIndex] = target.value;
        renderPreservingScroll(target);
      }
      return;
    }
    if (target.matches("[data-srw-analysis-scatter-x], [data-srw-analysis-scatter-y]")) {
      var isHorizontalAxis = target.matches("[data-srw-analysis-scatter-x]");
      var axisMetrics = isHorizontalAxis ? analysisScatterXMetrics : analysisScatterYMetrics;
      if (axisMetrics.indexOf(target.value) >= 0) {
        if (isHorizontalAxis) analysisScatterX = target.value;
        else analysisScatterY = target.value;
      }
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-analysis-metric]")) {
      if (["goals", "assists", "saves", "shots", "mvps", "wins", "losses", "score"].includes(target.value)) {
        var metricContext = target.getAttribute
          ? target.getAttribute("data-srw-analysis-metric-context") || "player-analytics"
          : "player-analytics";
        analysisTrendMetricByContext[metricContext] = target.value;
      }
      renderPreservingScroll(target);
      return;
    }
    if (target.matches("[data-srw-candidate]")) {
      var candidateCard = target.closest(".srw-card");
      var candidateRoleKey = target.getAttribute("data-srw-candidate");
      var selectedOption = target.options && target.options[target.selectedIndex];
      var candidateTier = selectedOption ? selectedOption.getAttribute("data-tier") : null;
      var candidateName = selectedOption ? selectedOption.getAttribute("data-name") : null;
      var candidateWage = selectedOption ? Number(selectedOption.getAttribute("data-wage")) || 0 : 0;
      var candidateTierDef = candidateTier && S && S.staffRework && S.staffRework.roles ?
        (S.staffRework.roles.find(function (item) { return item.key === candidateRoleKey; }) || {}).tiers ?
        S.staffRework.roles.find(function (item) { return item.key === candidateRoleKey; }).tiers.find(function (item) { return item.key === candidateTier; }) :
        null : null;
      var hireBtn = candidateCard && candidateCard.querySelector("[data-srw-hire]");
      var candidateCurrentWage = Number(hireBtn && hireBtn.getAttribute("data-srw-current-wage")) || 0;
      var candidateHigherOk = true;
      var candidateAffordable = true;
      if (hireBtn && candidateName) {
        var isReplace = hireBtn.hasAttribute("data-srw-replace");
        hireBtn.textContent = isReplace
          ? tl("Replace with {name} ({tier})", { name: candidateName, tier: candidateTierDef ? tl(candidateTierDef.label) : candidateTier })
          : tl("Hire {name}", { name: candidateName });
        var currentTierAttr = hireBtn.getAttribute("data-srw-current-tier");
        var currentRankAttr = currentTierAttr ? TIER_RANK[currentTierAttr] : -1;
        var candidateRank = candidateTier ? TIER_RANK[candidateTier] : -1;
        candidateHigherOk = currentRankAttr < 0 || candidateRank > currentRankAttr;
        candidateAffordable = canAffordWeeklyWage(S.staffRework, candidateWage - candidateCurrentWage);
        hireBtn.disabled = !candidateHigherOk || !candidateAffordable;
        hireBtn.title = !candidateHigherOk ? tl("Choose a higher tier to upgrade.")
          : !candidateAffordable ? weeklyWageWarning(S.staffRework, candidateWage - candidateCurrentWage) : "";
      }
      var candidateRoleDef = S && S.staffRework && S.staffRework.roles ?
        S.staffRework.roles.find(function (item) { return item.key === candidateRoleKey; }) : null;
      var candidateListing = candidateRoleDef && Array.isArray(candidateRoleDef.candidates) ?
        candidateRoleDef.candidates.find(function (item) { return String(item.id) === String(target.value); }) : null;
      var candidateNoteHtml = candidateListing
        ? effectNoteHtml(candidateRoleDef, candidateListing.attributes, S.staffRework, candidateTierDef,
          candidateListing.specialism, S.staffRework && S.staffRework.playstyleFocus)
        : "";
      var candidateEffect = candidateCard && candidateCard.querySelector('[data-srw-effect="' + candidateRoleKey + '"]');
      if (candidateEffect && candidateTierDef) {
        // Rebuild the whole effect block (tier description + attribute note) in a
        // single write; updating only the description would destroy the note span.
        candidateEffect.innerHTML = "<b>" + escHtml(tl("Selected tier effect")) + "</b>" +
          escHtml(tl(candidateTierDef.desc)) +
          '<span class="srw-effect-attr" data-srw-effect-attr="' + escHtml(candidateRoleKey) + '">' +
          candidateNoteHtml + "</span>";
      }
      var candidateWarning = candidateCard && candidateCard.querySelector("[data-srw-wage-warning]");
      if (candidateWarning) {
        var candidateWarningText = candidateHigherOk && !candidateAffordable
          ? weeklyWageWarning(S.staffRework, candidateWage - candidateCurrentWage)
          : "";
        candidateWarning.textContent = candidateWarningText;
        candidateWarning.hidden = !candidateWarningText;
      }
      return;
    }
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
          if (hireButton.hasAttribute("data-srw-replace")) {
            hireButton.textContent = tl("Replace with {tier}", { tier: tl(tier.label) });
          }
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
          var higherTierSelected = selectedRank > memberRank;
          // Upgrades are training and keep the member's wage; only the flat
          // training cost (from the club budget) gates them.
          var upgradeCost = higherTierSelected
            ? Number((S.staffRework.upgradeCosts || {})[tier.key]) || 0 : 0;
          var budget = Number(S.staffRework.budget);
          var affordable = !upgradeCost || !Number.isFinite(budget) || budget >= upgradeCost;
          button.disabled = !higherTierSelected || !affordable;
          button.textContent = higherTierSelected
            ? (upgradeCost > 0
              ? tl("Upgrade to {tier} ({money})", {
                tier: tl(tier.label),
                money: money(upgradeCost)
              })
              : tl("Upgrade to {tier}", { tier: tl(tier.label) }))
            : tl("Upgrade");
          button.title = !higherTierSelected
            ? tl("Choose a higher tier to upgrade.")
            : !affordable
              ? tl("Not enough club budget for the {money} training cost.", { money: money(upgradeCost) })
              : upgradeCost > 0 ? tl("Training cost: {money}", { money: money(upgradeCost) }) : "";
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
    if (target.matches("[data-srw-kickoff-strategy]")) {
      callStaff({ op: "settings", kickoffTrainingStrategy: target.value });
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
    ".srw-settings{display:flex;justify-content:space-between;align-items:flex-start;gap:22px;padding:18px 20px;margin-bottom:30px;background:var(--panel-2);border:1px solid var(--rule);border-radius:12px}.srw-settings-head h2,.srw-section-head h2{margin:0;font-size:18px}.srw-options{display:flex;align-items:flex-start;gap:12px 22px;flex-wrap:wrap;justify-content:flex-end;font-size:var(--f-small);border:0;min-width:0;margin:0;padding:0}.srw-options:disabled{opacity:.62}.srw-options label{display:flex;align-items:flex-start;gap:8px;min-height:30px;line-height:1.45}.srw-options input{width:16px;height:16px;flex:none;accent-color:var(--accent,#5b8def)}.srw-options label>input[type=checkbox]{margin-top:2px}.srw-options .srw-strategy{align-items:flex-start;flex-direction:column;gap:5px;min-width:230px;line-height:normal}.srw-strategy select{max-width:100%;padding:8px 10px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}.srw-locked{color:var(--text-dim)}" +
    ".srw-section-head{margin-bottom:15px}.srw-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;align-items:start}.srw-grid>.srw-card-multiple{grid-column:1/-1}.srw-card{display:block;position:relative;min-width:0;padding:22px;background:var(--card,var(--panel-2));border:1px solid var(--rule);border-radius:13px;overflow:visible}.srw-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:16px;border-bottom:1px solid var(--rule)}.srw-card-title{flex:1 1 auto;min-width:0}.srw-card h4{margin:0;font-size:19px;letter-spacing:-.01em}.srw-count{flex-shrink:0;padding:5px 9px;border-radius:20px;background:var(--panel);font-size:var(--f-tiny);color:var(--text-dim);white-space:nowrap}.srw-empty{padding:15px 0;color:var(--text-dim);font-size:var(--f-small)}" +
    ".srw-card .srw-roster{display:grid;grid-template-columns:minmax(0,1fr);margin-top:6px}.srw-card .srw-member{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:14px;padding:12px 0;border-bottom:1px solid var(--rule)}.srw-card .srw-roster .srw-member:last-child{border-bottom:0}.srw-card .srw-member-main{display:flex;flex-direction:column;min-width:0;gap:4px}.srw-member-title{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}.srw-member-title b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--f-body,15px)}.srw-tier{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;border:1px solid var(--rule);background:var(--panel);color:var(--text-dim);font-size:var(--f-tiny);font-weight:700;white-space:nowrap}.srw-tier-best{color:var(--accent,#5b8def);border-color:currentColor}.srw-member-wage,.srw-member-effect{font-size:var(--f-tiny);color:var(--text-dim);line-height:1.45}.srw-card .srw-member-actions{display:flex;gap:7px;flex-shrink:0}.srw-member-actions .srw-upgrade{background:#2563eb!important;border-color:#2563eb!important;color:#fff!important}.srw-member-actions .srw-upgrade:hover:not(:disabled){background:#1d4ed8!important;border-color:#1d4ed8!important}.srw-member-actions .srw-fire{background:#b91c1c!important;border-color:#b91c1c!important;color:#fff!important}.srw-member-actions .srw-fire:hover{background:#991b1b!important;border-color:#991b1b!important}.srw-member-actions button:disabled{opacity:.5;cursor:not-allowed}" +
    ".srw-hire,.srw-limit{margin-top:18px;padding-top:18px;border-top:1px solid var(--rule)}.srw-hire-head{margin-bottom:10px;font-size:var(--f-small);font-weight:700;color:var(--text-dim)}.srw-limit b{display:block;font-size:var(--f-small);color:var(--text)}.srw-limit span{display:block;margin-top:4px;font-size:var(--f-tiny);color:var(--text-dim);line-height:1.5}.srw-controls{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:10px}.srw-controls-compact{grid-template-columns:minmax(0,1fr);margin-top:12px}.srw-field{display:flex;flex-direction:column;gap:5px;min-width:0}.srw-field>span{font-size:var(--f-tiny);color:var(--text-dim)}.srw-controls select,.srw-controls input{width:100%;min-width:0;box-sizing:border-box;padding:11px 12px;border:1px solid var(--rule);border-radius:8px;background:var(--panel);color:var(--text);font:inherit}.srw-hire-btn{grid-column:1/-1;min-height:42px;white-space:nowrap}.srw-effect{padding:10px 12px;margin-top:10px;border-radius:8px;background:var(--panel);font-size:var(--f-tiny);color:var(--text-dim);line-height:1.5}.srw-effect b{display:block;margin-bottom:3px;color:var(--text)}.srw-effect-attr{display:block;margin-top:6px}.srw-effect-attr:empty{display:none}.srw-effect-attr-line{display:block;margin-top:3px}.srw-upgrade-costs{margin-top:8px;font-size:var(--f-tiny);color:var(--text-dim);line-height:1.5}" +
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
  style.textContent += ".srw-analysis-meta,.srw-analysis-note{color:var(--text-dim);font-size:var(--f-small);line-height:1.55}.srw-analysis-note{padding:10px 13px;border:1px solid var(--rule);border-radius:8px;background:var(--panel-2)}.srw-analysis-nav{display:flex;gap:8px;margin:18px 0}.srw-analysis-tab{padding:9px 14px;border:1px solid var(--rule);border-radius:8px;background:var(--panel-2);color:var(--text);font:inherit;cursor:pointer}.srw-analysis-tab.active{border-color:var(--accent,#5b8def);color:var(--accent,#5b8def)}.srw-analysis-controls{display:flex;gap:12px;margin:16px 0}.srw-analysis-controls label{display:flex;flex-direction:column;gap:6px;min-width:min(360px,100%);color:var(--text-dim);font-size:var(--f-tiny)}.srw-analysis-controls select{padding:9px 11px;border:1px solid var(--rule);border-radius:7px;background:var(--panel-2);color:var(--text);font:inherit}.srw-analysis-section{margin:24px 0}.srw-analysis-section h2{margin:0 0 10px;font-size:18px}.srw-analysis-section>p{color:var(--text-dim);font-size:var(--f-tiny);line-height:1.5}.srw-analysis-table-wrap{width:100%;overflow:auto;border:1px solid var(--rule);border-radius:9px;cursor:grab;overscroll-behavior-x:contain}.srw-analysis-table-wrap.is-dragging{cursor:grabbing;user-select:none}.srw-analysis-table{width:100%;border-collapse:collapse;font-size:var(--f-tiny);white-space:nowrap}.srw-analysis-table th,.srw-analysis-table td{padding:9px 11px;border-bottom:1px solid var(--rule);text-align:left}.srw-analysis-table th{position:sticky;top:0;background:var(--panel-2);color:var(--text-dim);font-weight:700}.srw-analysis-table tbody tr:last-child td{border-bottom:0}.srw-analysis-stats{margin:14px 0}.srw-analysis-lock{padding:22px;border:1px solid var(--rule);border-radius:11px;background:var(--panel-2)}.srw-analysis-lock h2{margin:0 0 7px}.srw-analysis-lock p{color:var(--text-dim);line-height:1.5}.srw-trend-bars{display:flex;flex-direction:column;gap:9px;margin:14px 0}.srw-trend-row{display:grid;grid-template-columns:110px minmax(100px,1fr) 32px;align-items:center;gap:10px;font-size:var(--f-tiny)}.srw-trend-row time{color:var(--text-dim)}.srw-trend-track{height:10px;overflow:hidden;border-radius:20px;background:var(--panel-2)}.srw-trend-track i{display:block;height:100%;border-radius:20px;background:var(--accent,#5b8def)}.srw-trend-row b{text-align:right}";
  style.textContent += ".srw-analysis-chart{min-width:0;margin:18px 0;padding:19px 21px;border:1px solid var(--rule);border-radius:12px;background:var(--panel-2)}.srw-analysis-chart h2{margin:0 0 12px;font-size:18px}.srw-chart-caption{margin:0 0 12px;color:var(--text-dim);font-size:var(--f-tiny);line-height:1.5}.srw-chart-legend{display:flex;justify-content:center;gap:20px;flex-wrap:wrap;margin:10px 0;color:var(--text-dim);font-size:var(--f-tiny)}.srw-chart-legend span{display:inline-flex;align-items:center;gap:7px}.srw-chart-legend i{display:inline-block;width:11px;height:11px;border-radius:3px}.srw-chart-first{background:#3187e8}.srw-chart-second{background:#e75494}.srw-pair-row{display:grid;grid-template-columns:minmax(125px,.8fr) minmax(220px,2fr);align-items:center;gap:16px;padding:10px 0;border-top:1px solid var(--rule)}.srw-pair-row>b{font-size:var(--f-tiny)}.srw-pair-values{display:grid;grid-template-columns:1fr 1fr;gap:14px}.srw-pair-values>span{display:grid;grid-template-columns:minmax(30px,1fr) 44px;align-items:center;gap:8px}.srw-pair-values i{display:block;height:10px;min-width:0;border-radius:8px}.srw-pair-values em{font-size:var(--f-tiny);font-style:normal;text-align:right}.srw-single-bars{display:flex;flex-direction:column;gap:12px}.srw-single-row{display:grid;grid-template-columns:90px minmax(100px,1fr) 40px;align-items:center;gap:11px;font-size:var(--f-tiny)}.srw-single-row>i{height:10px;overflow:hidden;border-radius:8px;background:var(--panel)}.srw-single-row>i>b{display:block;height:100%;border-radius:8px;background:var(--accent,#5b8def)}.srw-single-row>strong{text-align:right}.srw-radar{display:block;width:min(100%,420px);height:auto;margin:0 auto}.srw-radar-grid{fill:none;stroke:var(--rule);stroke-width:1}.srw-radar-axis{stroke:var(--rule);stroke-width:1}.srw-radar-label{fill:var(--text-dim);font-size:10px;text-anchor:middle}.srw-radar-first{fill:#3187e855;stroke:#3187e8;stroke-width:2}.srw-radar-second{fill:#e7549444;stroke:#e75494;stroke-width:2}.srw-line-chart{display:block;width:100%;height:auto;overflow:visible}.srw-line-grid{stroke:var(--rule);stroke-width:1}.srw-line-label,.srw-line-date{fill:var(--text-dim);font-size:11px}.srw-line-series{fill:none;stroke:var(--accent,#5b8def);stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.srw-line-dot{fill:var(--panel-2);stroke:var(--accent,#5b8def);stroke-width:3}.srw-line-axis-label{text-align:center;color:var(--text-dim);font-size:var(--f-tiny)}.srw-analysis-details{margin:16px 0;border:1px solid var(--rule);border-radius:9px;background:var(--panel-2)}.srw-analysis-details>summary{padding:12px 15px;cursor:pointer;font-size:var(--f-small);font-weight:700}.srw-analysis-details .srw-analysis-section{margin:0;padding:0 14px 14px}";
  style.textContent += ".srw-analysis-controls label{font-size:max(var(--f-tiny),13px)}.srw-analysis-controls input{padding:9px 11px;border:1px solid var(--rule);border-radius:7px;background:var(--panel-2);color:var(--text);font:inherit}.srw-analysis-table{font-size:max(var(--f-tiny),13px)}.srw-analysis-stats .srw-stat span{font-size:max(var(--f-tiny),13px)}.srw-pair-row>b,.srw-pair-values em,.srw-single-row{font-size:max(var(--f-tiny),13px)}";
  style.textContent += ".srw-radar{width:min(100%,700px)}.srw-radar-label{font-size:12px;font-weight:600;paint-order:stroke;stroke:var(--panel-2);stroke-width:3px;stroke-linejoin:round}.srw-radar-value{font-size:12px;font-weight:700;paint-order:stroke;stroke:var(--panel-2);stroke-width:3px;stroke-linejoin:round}.srw-radar-value-first tspan:first-child,.srw-radar-point-first{fill:#22b8b2}.srw-radar-value-second,.srw-radar-point-second{fill:#e8942b}.srw-radar-first{fill:#22b8b230;stroke:#22b8b2;stroke-width:2.5}.srw-radar-second{fill:#e8942b30;stroke:#e8942b;stroke-width:2.5}.srw-radar-legend-first{background:#22b8b2;border-radius:50%!important}.srw-radar-legend-second{background:#e8942b}.srw-radar-point-first,.srw-radar-point-second{stroke:var(--panel-2);stroke-width:2}.srw-radar-axis{opacity:.7}.srw-radar-grid{stroke-width:1;opacity:.65}@media(max-width:600px){.srw-radar-label,.srw-radar-value{font-size:10px}}";
  style.textContent += ".srw-analysis-picker{flex:1;min-width:min(260px,100%)}.srw-analysis-picker>label{display:flex;flex-direction:column;gap:6px;color:var(--text-dim);font-size:max(var(--f-tiny),13px)}.srw-analysis-picker input{width:100%;box-sizing:border-box}.srw-analysis-search-list{max-height:180px;overflow-y:auto;overscroll-behavior:contain;margin-top:6px;padding:3px;border:1px solid var(--rule);border-radius:7px;background:var(--panel-2)}.srw-analysis-search-choice{display:block;width:100%;padding:7px 9px;border:0;border-bottom:1px solid var(--rule);background:transparent;color:var(--text);font:inherit;text-align:left;cursor:pointer}.srw-analysis-search-choice:last-of-type{border-bottom:0}.srw-analysis-search-choice:hover,.srw-analysis-search-choice[aria-selected=true]{background:var(--panel);color:var(--accent,#5b8def)}.srw-analysis-search-choice:focus-visible{outline:2px solid var(--accent,#5b8def);outline-offset:-2px}.srw-analysis-search-empty{display:block;padding:8px;color:var(--text-dim);font-size:max(var(--f-tiny),13px)}.srw-analysis-search-empty[hidden],.srw-analysis-search-choice[hidden]{display:none!important}.srw-analysis-column-picker{display:flex;flex-direction:column;gap:4px;min-width:160px}.srw-analysis-column-picker-label{font-size:11px;font-weight:400}.srw-analysis-column-picker select{max-width:210px;padding:5px;border:1px solid var(--rule);border-radius:5px;background:var(--panel);color:var(--text);font:inherit;font-weight:400;text-transform:none}";
  style.textContent += ".srw-analysis-stats .srw-stat select{width:100%;min-width:0;margin-top:3px;padding:3px 4px;border:1px solid var(--rule);border-radius:5px;background:var(--panel);color:var(--text-dim);font:inherit;font-size:max(var(--f-tiny),13px);cursor:pointer}";
  style.textContent += ".srw-analysis-filters label{min-width:min(210px,100%);flex:1}.srw-analysis-ranking-controls label{min-width:min(240px,100%);flex:1}.srw-leaderboard{display:flex;flex-direction:column;gap:8px}.srw-leaderboard-row{display:grid;grid-template-columns:38px minmax(130px,1fr) minmax(80px,1fr) 52px;align-items:center;gap:12px;padding:8px 0;border-top:1px solid var(--rule)}.srw-rank{color:var(--text-dim)}.srw-leaderboard-player{min-width:0}.srw-leaderboard-player strong,.srw-leaderboard-player small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.srw-leaderboard-player small{margin-top:3px;color:var(--text-dim);font-size:var(--f-tiny)}.srw-leaderboard-row>i{height:10px;overflow:hidden;border-radius:8px;background:var(--panel)}.srw-leaderboard-row>i>b{display:block;height:100%;border-radius:8px;background:var(--accent,#5b8def)}.srw-leaderboard-value{text-align:right}.srw-scatter-chart{display:block;width:100%;height:auto}.srw-scatter-axis{stroke:var(--text-dim);stroke-dasharray:5 5;stroke-width:1}.srw-scatter-dot{fill:var(--accent,#5b8def);stroke:var(--panel-2);stroke-width:2;opacity:.82}.srw-scatter-label{fill:var(--text-dim);font-size:12px}.srw-scatter-quadrants{display:flex;justify-content:space-between;gap:10px;color:var(--text-dim);font-size:var(--f-tiny)}.srw-club-form-list{display:flex;flex-direction:column;gap:8px}.srw-club-form-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:8px 0;border-top:1px solid var(--rule)}.srw-club-form-results{display:flex;gap:5px}.srw-club-form-results i{display:inline-flex;width:24px;height:24px;align-items:center;justify-content:center;border-radius:5px;color:#fff;font-size:11px;font-style:normal;font-weight:800}.srw-club-form-results .win{background:#16803c}.srw-club-form-results .loss{background:#c53030}.srw-club-form-results .draw{background:#b7791f}";
  style.textContent += ".srw-scatter-grid{stroke:var(--rule);stroke-width:1;opacity:.55}.srw-scatter-tick{fill:var(--text-dim);font-size:10px}.srw-scatter-quadrant{fill:var(--text-dim);font-size:10px;opacity:.8}";
  style.textContent += ".srw-radar-point-first{fill:#3187e8;stroke:var(--panel-2);stroke-width:2}.srw-radar-point-second{fill:#e75494;stroke:var(--panel-2);stroke-width:2}.srw-scatter-dot{cursor:pointer;transition:opacity .12s,stroke-width .12s}.srw-scatter-dot-user{fill:#3187e8}.srw-scatter-dot-other{fill:none;stroke:#e75494;stroke-width:1.75;opacity:.95}.srw-scatter-dot-selected,.srw-scatter-dot:focus{stroke:#f6c445;stroke-width:4;opacity:1;outline:none}.srw-scatter-legend{display:flex;justify-content:center;gap:16px;margin:9px 0;color:var(--text-dim);font-size:var(--f-tiny)}.srw-scatter-legend span{display:inline-flex;align-items:center;gap:6px}.srw-scatter-legend i{width:10px;height:10px;border-radius:50%}.srw-scatter-selection{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-top:12px;padding:12px;border:1px solid var(--accent,#5b8def);border-radius:8px;background:var(--panel)}.srw-scatter-selection>div{display:flex;flex-direction:column;gap:3px}.srw-scatter-selection span,.srw-scatter-selection small{color:var(--text-dim);font-size:var(--f-tiny)}.srw-scatter-selection strong{font-size:var(--f-small)}.srw-scatter-clear{margin-left:auto;padding:6px 9px;border:1px solid var(--rule);border-radius:6px;background:var(--panel-2);color:var(--text);font:inherit;cursor:pointer}";
  style.textContent += ".srw-scatter-legend i.srw-scatter-dot-user{background:#3187e8}.srw-scatter-legend i.srw-scatter-dot-other{background:transparent;border:1.5px solid #e75494}.srw-radar-point-first,.srw-radar-point-second{cursor:help}";
  style.textContent += ".srw-scatter-chart:not(.srw-club-attack-defense-chart) .srw-scatter-dot-user{stroke:#f6c445;stroke-width:2.5;paint-order:stroke}.srw-scatter-chart:not(.srw-club-attack-defense-chart) .srw-scatter-dot-selected,.srw-scatter-chart:not(.srw-club-attack-defense-chart) .srw-scatter-dot:focus{stroke:#f6c445;stroke-width:4;opacity:1;outline:none}.srw-club-attack-defense-chart .srw-club-scatter-dot-user{fill:#3187e8;stroke:#f6c445;stroke-width:3}.srw-club-attack-defense-chart .srw-club-scatter-dot-other{fill:#e75494;stroke:var(--panel-2);stroke-width:2}.srw-club-scatter-legend i.srw-scatter-dot-user,.srw-club-attack-defense-preview .srw-insight-preview-legend i.srw-scatter-dot-user{background:#3187e8;border:2px solid #f6c445;box-sizing:border-box}.srw-club-scatter-legend i.srw-scatter-dot-other{background:#e75494;border:0}";
  style.textContent += ".srw-club-scatter-legend i.srw-club-scatter-dot-user,.srw-club-attack-defense-preview .srw-insight-preview-legend i.srw-club-scatter-dot-user{background:#3187e8;border:2px solid #f6c445;box-sizing:border-box}.srw-club-scatter-legend i.srw-club-scatter-dot-other,.srw-club-attack-defense-preview .srw-insight-preview-legend i.srw-club-scatter-dot-other{background:#e75494;border:0}";
  style.textContent += ".srw-club-attack-defense-chart circle[role=button]{cursor:pointer;transition:opacity .12s,stroke-width .12s}.srw-club-attack-defense-chart .srw-club-scatter-dot-selected,.srw-club-attack-defense-chart circle[role=button]:focus{stroke:#f6c445;stroke-width:4;opacity:1;outline:none}";
  style.textContent += ".srw-chart-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}.srw-chart-heading h2{margin-bottom:12px}.srw-chart-type-control{display:flex;align-items:center;gap:8px;flex-shrink:0;color:var(--text-dim);font-size:var(--f-tiny)}.srw-chart-type-control select{max-width:180px;padding:7px 9px;border:1px solid var(--rule);border-radius:7px;background:var(--panel);color:var(--text);font:inherit}";
  style.textContent += ".srw-radar-value{font-size:10px;font-weight:700;paint-order:stroke;stroke:var(--panel-2);stroke-width:3px;stroke-linejoin:round}.srw-radar-value-first{fill:#63a8ff}.srw-radar-value-second{fill:#ff83b4}";
  style.textContent += ".srw-analysis-overview{margin:18px 0}.srw-analysis-overview-heading{margin-bottom:14px}.srw-analysis-overview-heading h2{margin:0 0 5px;font-size:19px}.srw-analysis-overview-heading p{margin:0;color:var(--text-dim);line-height:1.5}.srw-analysis-insight-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}.srw-analysis-insight-card{display:flex;flex-direction:column;gap:12px;min-width:0;padding:15px;border:1px solid var(--rule);border-radius:10px;background:var(--panel-2);color:var(--text);font:inherit;text-align:left;cursor:pointer;transition:border-color .15s,transform .15s}.srw-analysis-insight-card:hover,.srw-analysis-insight-card:focus-visible{border-color:var(--accent,#5b8def);transform:translateY(-1px);outline:none}.srw-analysis-insight-card-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}.srw-analysis-insight-card-heading strong{font-size:var(--f-small)}.srw-analysis-insight-card-heading>span{flex-shrink:0;color:var(--accent,#5b8def);font-size:var(--f-tiny)}.srw-insight-preview{display:flex;flex-direction:column;gap:9px}.srw-insight-preview-row{display:grid;grid-template-columns:minmax(90px,.8fr) minmax(0,1.4fr);align-items:center;gap:10px}.srw-insight-preview-row>strong{overflow:hidden;color:var(--text-dim);font-size:var(--f-tiny);text-overflow:ellipsis;white-space:nowrap}.srw-insight-preview-bars{display:grid;grid-template-columns:1fr 1fr;gap:8px}.srw-insight-preview-value{display:grid;grid-template-columns:minmax(0,1fr) 40px;align-items:center;gap:5px;min-width:0}.srw-insight-preview-value i{display:block;height:7px;min-width:2px;border-radius:6px}.srw-insight-preview-value em{font-size:11px;font-style:normal;text-align:right}.srw-insight-preview-legend{display:flex;gap:14px;flex-wrap:wrap;color:var(--text-dim);font-size:11px}.srw-insight-preview-legend>span{display:inline-flex;align-items:center;gap:5px}.srw-insight-preview-legend i{width:8px;height:8px;border-radius:2px}.srw-analysis-insight-takeaway{display:-webkit-box;overflow:hidden;color:var(--text-dim);font-size:var(--f-tiny);line-height:1.45;-webkit-box-orient:vertical;-webkit-line-clamp:2}.srw-analysis-insight-overlay{position:fixed;z-index:10000;inset:0;display:flex;align-items:center;justify-content:center;padding:3vh 3vw}.srw-analysis-insight-backdrop{position:absolute;inset:0;border:0;background:rgba(0,0,0,.72);cursor:default}.srw-analysis-insight-dialog{position:relative;display:flex;flex-direction:column;width:min(1180px,100%);max-height:94vh;overflow:auto;border:1px solid var(--rule);border-radius:12px;background:var(--panel);box-shadow:0 18px 70px rgba(0,0,0,.5)}.srw-analysis-insight-dialog-head{position:sticky;top:0;z-index:1;display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:16px 20px;border-bottom:1px solid var(--rule);background:var(--panel)}.srw-analysis-insight-dialog-head p{margin:0 0 4px;color:var(--text-dim);font-size:var(--f-tiny)}.srw-analysis-insight-dialog-head h2{margin:0;font-size:20px}.srw-analysis-insight-close{width:34px;height:34px;flex-shrink:0;border:1px solid var(--rule);border-radius:7px;background:var(--panel-2);color:var(--text);font-size:22px;cursor:pointer}.srw-analysis-insight-dialog-body{display:grid;grid-template-columns:minmax(220px,.65fr) minmax(0,1.7fr);gap:18px;padding:18px}.srw-analysis-commentary{align-self:start;padding:15px;border:1px solid var(--rule);border-radius:9px;background:var(--panel-2)}.srw-analysis-commentary h3{margin:0 0 10px;font-size:16px}.srw-analysis-commentary p{color:var(--text-dim);font-size:var(--f-small);line-height:1.55}.srw-analysis-insight-detail-chart{min-width:0}.srw-analysis-insight-detail-chart .srw-analysis-chart{margin:0}.srw-analysis-insight-dialog:focus{outline:none}";
  style.textContent += ".srw-analysis-insight-detail-chart .srw-analysis-controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:10px;min-width:0}.srw-analysis-insight-detail-chart .srw-analysis-controls label{width:100%;min-width:0;max-width:100%}.srw-analysis-insight-detail-chart .srw-analysis-controls select,.srw-analysis-insight-detail-chart .srw-analysis-controls input{box-sizing:border-box;width:100%;min-width:0;max-width:100%}";
  style.textContent += ".srw-analysis-visual-picker{margin:0 0 16px;border:1px solid var(--rule);border-radius:9px;background:var(--panel-2)}.srw-analysis-visual-picker>summary{display:flex;justify-content:space-between;gap:14px;padding:12px 15px;cursor:pointer}.srw-analysis-visual-picker>summary>span{color:var(--text-dim);font-size:var(--f-tiny)}.srw-analysis-visual-picker-content{padding:0 15px 14px}.srw-analysis-visual-picker-content>p{color:var(--text-dim);font-size:var(--f-tiny)}.srw-analysis-visual-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px}.srw-analysis-visual-group{display:grid;grid-template-columns:minmax(0,1fr) 36px;align-items:start;gap:8px;padding:9px;border:1px solid var(--rule);border-radius:8px}.srw-analysis-visual-category,.srw-analysis-visual-items label{display:flex;align-items:center;gap:8px;min-width:0;color:var(--text);font-size:max(var(--f-tiny),13px);cursor:pointer}.srw-analysis-visual-category input,.srw-analysis-visual-items input{width:16px;height:16px;flex:none}.srw-analysis-visual-group details>summary{padding:3px 8px;list-style:none;text-align:center;cursor:pointer}.srw-analysis-visual-group details>summary::-webkit-details-marker{display:none}.srw-analysis-visual-group details[open]>summary>span{display:inline-block;transform:rotate(180deg)}.srw-analysis-visual-items{grid-column:1/-1;display:flex;flex-direction:column;gap:9px;padding:5px 2px 2px}.srw-insight-ranking-preview{display:flex;flex-direction:column;gap:8px}.srw-insight-ranking-row{display:grid;grid-template-columns:25px minmax(85px,1fr) minmax(50px,.8fr) 48px;align-items:center;gap:8px;font-size:var(--f-tiny)}.srw-insight-ranking-row>span{min-width:0}.srw-insight-ranking-row>span strong,.srw-insight-ranking-row>span small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.srw-insight-ranking-row>span small{color:var(--text-dim)}.srw-insight-ranking-row>i{height:8px;overflow:hidden;border-radius:8px;background:var(--panel)}.srw-insight-ranking-row>i em{display:block;height:100%;border-radius:8px;background:var(--accent,#5b8def)}.srw-insight-ranking-row>strong{text-align:right}.srw-insight-quadrant-preview{position:relative;height:150px;overflow:hidden;margin:5px 0;border:1px solid var(--rule);border-radius:6px;background:linear-gradient(90deg,transparent 49.7%,var(--rule) 49.7%,var(--rule) 50.3%,transparent 50.3%),linear-gradient(transparent 49.7%,var(--rule) 49.7%,var(--rule) 50.3%,transparent 50.3%)}.srw-insight-quadrant-preview>i:not(.srw-insight-quadrant-mid-x):not(.srw-insight-quadrant-mid-y){position:absolute;width:8px;height:8px;border-radius:50%;transform:translate(-50%,-50%)}.srw-insight-quadrant-mid-x,.srw-insight-quadrant-mid-y{position:absolute;z-index:1;display:block;background:var(--text-dim);opacity:.5}.srw-insight-quadrant-mid-x{top:0;bottom:0;width:1px}.srw-insight-quadrant-mid-y{left:0;right:0;height:1px}.srw-insight-quadrant-axes{display:block;color:var(--text-dim);font-size:var(--f-tiny);text-align:center}";
  style.textContent += ".srw-analysis-squad-report{display:flex;flex-direction:column;gap:8px;overflow-x:auto}.srw-analysis-squad-head,.srw-analysis-squad-row{display:grid;grid-template-columns:minmax(150px,1.3fr) repeat(3,minmax(120px,1fr));align-items:center;gap:12px;min-width:620px}.srw-analysis-squad-head{padding-bottom:7px;border-bottom:1px solid var(--rule);color:var(--text-dim);font-size:var(--f-tiny);font-weight:700}.srw-analysis-squad-row{padding:8px 0;border-bottom:1px solid var(--rule)}.srw-analysis-squad-row>strong{font-size:var(--f-small)}.srw-analysis-squad-row>span{min-width:0}.srw-analysis-percentile-cell{display:flex;flex-direction:column;gap:4px}.srw-analysis-percentile-cell>small{color:var(--text-dim);font-size:11px}.srw-analysis-percentile{display:grid;grid-template-columns:minmax(38px,1fr) auto;align-items:center;gap:6px}.srw-analysis-percentile-plot{display:grid;gap:3px;min-width:0}.srw-analysis-percentile-plot>i{position:relative;display:block;height:8px;border-radius:8px;background:var(--panel)}.srw-analysis-percentile-plot>i>b{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#6596e8,#57c2a5)}.srw-analysis-percentile-plot>i>em{position:absolute;top:50%;width:10px;height:10px;border:2px solid var(--panel-2);border-radius:50%;background:var(--accent,#5b8def);transform:translate(-50%,-50%)}.srw-analysis-percentile-plot>span{display:flex;justify-content:space-between;color:var(--text-dim);font-size:10px;line-height:1}.srw-analysis-percentile>strong{font-size:var(--f-tiny);text-align:right}.srw-analysis-percentile-unavailable{color:var(--text-dim);font-size:var(--f-tiny)}.srw-analysis-squad-report.compact .srw-analysis-squad-head,.srw-analysis-squad-report.compact .srw-analysis-squad-row{grid-template-columns:minmax(88px,1.1fr) repeat(3,minmax(0,1fr));gap:6px;min-width:0}.srw-analysis-squad-report.compact .srw-analysis-squad-head{font-size:10px}.srw-analysis-squad-report.compact .srw-analysis-squad-row>strong{font-size:11px}.srw-analysis-squad-report.compact .srw-analysis-percentile{grid-template-columns:minmax(24px,1fr);gap:2px}.srw-analysis-squad-report.compact .srw-analysis-percentile>strong{text-align:left}";
  style.textContent += "@media(max-width:650px){.srw-chart-heading{flex-direction:column;gap:4px}.srw-chart-type-control{align-self:flex-end}}";
  style.textContent += ".srw-sort-button{display:inline-flex;align-items:center;gap:5px;padding:0;border:0;background:transparent;color:inherit;font:inherit;font-weight:inherit;text-align:left;white-space:nowrap;cursor:pointer}.srw-sort-button:hover{text-decoration:underline}.srw-sort-button:focus-visible{outline:2px solid var(--accent,#5b8def);outline-offset:2px}.srw-sort-button span{color:var(--accent,#5b8def)}";
  style.textContent += "@media(max-width:650px){.srw-pair-row{grid-template-columns:1fr;gap:7px}.srw-pair-values{gap:8px}.srw-analysis-chart{padding:15px}.srw-single-row{grid-template-columns:75px minmax(60px,1fr) 35px}.srw-analysis-controls{flex-wrap:wrap}.srw-leaderboard-row{grid-template-columns:30px minmax(90px,1fr) minmax(50px,.8fr) 42px;gap:7px}.srw-scatter-quadrants{flex-direction:column}.srw-club-form-row{align-items:flex-start;flex-direction:column;gap:7px}}";
  style.textContent += "@media(max-width:700px){.srw-analysis-insight-overlay{padding:10px}.srw-analysis-insight-dialog{max-height:96vh}.srw-analysis-insight-dialog-body{grid-template-columns:1fr;padding:12px}.srw-analysis-insight-card-heading{flex-direction:column}.srw-insight-preview-row{grid-template-columns:minmax(75px,.8fr) minmax(0,1.4fr)}}";
  style.textContent += ".srw-page:not(.srw-analysis) .srw-title p,.srw-page:not(.srw-analysis) .srw-card p{font-size:max(var(--f-small),13px)}.srw-page:not(.srw-analysis) .srw-member-effect,.srw-page:not(.srw-analysis) .srw-effect,.srw-page:not(.srw-analysis) .srw-upgrade-costs,.srw-page:not(.srw-analysis) .srw-limit span,.srw-page:not(.srw-analysis) .srw-loan-management p,.srw-page:not(.srw-analysis) .srw-loan-empty,.srw-page:not(.srw-analysis) .srw-loan-history-row span,.srw-page:not(.srw-analysis) .srw-loan-player-cell>span:not(.srw-loan-mobile-label){font-size:max(var(--f-tiny),13px)}";
  style.textContent += ".srw-analysis .srw-analysis-nav,.srw-analysis .srw-analysis-controls label,.srw-analysis .srw-analysis-stats .srw-stat span,.srw-analysis .srw-analysis-section h2,.srw-analysis .srw-analysis-chart h2,.srw-analysis .srw-analysis-table th,.srw-analysis .srw-sort-button,.srw-analysis .srw-chart-legend,.srw-analysis .srw-pair-row>b,.srw-analysis .srw-single-row>span,.srw-analysis .srw-radar-label,.srw-analysis .srw-line-axis-label,.srw-analysis .srw-scatter-quadrant,.srw-analysis .srw-chart-type-control,.srw-analysis .srw-analysis-details>summary,.srw-analysis .srw-analysis-tab,.srw-analysis .srw-analysis-stats .srw-stat select{text-transform:capitalize}.srw-analysis .srw-analysis-controls input{text-transform:none}";
  style.textContent += ".srw-chart-negative{background:#dc5b5b}";
  style.textContent += ".srw-options label.srw-checkbox{display:grid;grid-template-columns:16px minmax(0,1fr);align-items:start;column-gap:8px;row-gap:0;min-height:30px;line-height:1.45}.srw-options label.srw-checkbox>input[type=checkbox]{grid-column:1;grid-row:1;margin-top:2px}.srw-options label.srw-checkbox>span{grid-column:2;grid-row:1;min-width:0}";
  style.textContent += ".srw-staff-groups{display:flex;flex-direction:column;gap:30px}.srw-staff-group{min-width:0}.srw-group-head{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:12px;padding-bottom:9px;border-bottom:1px solid var(--rule)}.srw-group-head h3{margin:0;font-size:16px;letter-spacing:-.01em}.srw-group-count{flex-shrink:0;color:var(--text-dim);font-size:var(--f-tiny);white-space:nowrap}@media(max-width:560px){.srw-group-head{align-items:flex-start;flex-direction:column;gap:5px}}";
  style.textContent += ".srw-settings:has(>.srw-financial-options){gap:22px 28px}.srw-settings:has(>.srw-financial-options) .srw-settings-head{flex:0 1 240px;max-width:280px}.srw-financial-options{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);align-items:start;gap:14px 36px;flex:1 1 0;width:auto;max-width:none;min-width:min(100%,380px)}.srw-financial-toggles,.srw-financial-copy{display:flex;flex-direction:column;gap:12px;min-width:0}.srw-financial-options label.srw-checkbox{width:100%}.srw-financial-options .srw-strategy{width:100%;min-width:0}.srw-financial-options .srw-strategy select{width:100%;box-sizing:border-box}.srw-financial-copy>.srw-locked{line-height:1.5}";
  style.textContent += ".srw-financial-policy-help{display:block;max-width:none;color:var(--text-dim);font-size:max(var(--f-tiny),13px);line-height:1.45}";
  style.textContent += "@media(max-width:900px){.srw-settings:has(>.srw-financial-options) .srw-settings-head{flex-basis:auto;max-width:none}.srw-financial-options{grid-template-columns:1fr;min-width:0}}";
  style.textContent += ".srw-analysis-insight-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:18px}.srw-analysis-insight-card{min-height:240px;padding:20px;gap:15px}.srw-analysis-insight-card-heading strong{font-size:max(var(--f-small),16px)}.srw-analysis-insight-card-heading>span{font-size:max(var(--f-tiny),13px)}.srw-insight-preview-row>strong,.srw-insight-ranking-row,.srw-analysis-insight-takeaway{font-size:max(var(--f-tiny),13px)}.srw-insight-preview-value em,.srw-insight-preview-legend,.srw-insight-quadrant-axes{font-size:12px}.srw-insight-line-preview{display:block;width:100%;height:auto;min-height:110px;overflow:visible}.srw-insight-line-preview polyline{fill:none;stroke:var(--accent,#5b8def);stroke-width:4;stroke-linecap:round;stroke-linejoin:round}.srw-insight-club-results{display:grid;grid-template-columns:1fr 1fr;gap:14px}.srw-insight-club-results>span{display:flex;align-items:center;justify-content:space-between;padding:15px;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}.srw-insight-club-results strong{font-size:max(var(--f-small),15px)}.srw-insight-club-results b{font-size:22px}";
  style.textContent += ".srw-analysis-insight-status{align-self:flex-start;padding:4px 9px;border:1px solid var(--rule);border-radius:999px;background:var(--panel);color:var(--text-dim);font-size:max(var(--f-tiny),11px);font-weight:700}";
  style.textContent += ".srw-insight-preview-row>strong{display:block;white-space:normal}.srw-insight-preview-row>strong>span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.srw-insight-preview-row>strong>small,.srw-comparison-sample{display:block;margin-top:3px;color:var(--text-dim);font-size:11px;font-weight:400;line-height:1.2}.srw-scatter-sample{flex-basis:100%;margin:0;color:var(--text-dim);font-size:var(--f-tiny)}.srw-club-scatter-dot{stroke:var(--panel-2);stroke-width:2;opacity:.85}";
  style.textContent += ".srw-club-attack-defense-preview{display:flex;flex-direction:column;gap:4px}.srw-club-attack-defense-preview .srw-scatter-chart{width:100%;height:auto}.srw-club-attack-defense-preview .srw-insight-preview-legend{margin-top:4px}.srw-club-attack-defense-preview .srw-insight-preview-legend i.srw-scatter-dot-user{background:#3187e8}.srw-club-attack-defense-preview .srw-insight-preview-legend i.srw-scatter-dot-other{background:#e75494}";
  style.textContent += ".srw-analysis-metric-filter{display:flex;flex-wrap:wrap;gap:8px 14px;padding:10px 12px;margin:12px 0;border:1px solid var(--rule);border-radius:8px}.srw-analysis-metric-filter legend{padding:0 5px;color:var(--text-dim);font-size:max(var(--f-tiny),13px)}.srw-analysis-metric-filter label{display:inline-flex;align-items:center;gap:6px;color:var(--text);font-size:max(var(--f-tiny),13px);cursor:pointer}.srw-analysis-metric-filter input{width:15px;height:15px;accent-color:var(--accent,#5b8def)}";
  style.textContent += ".srw-stat-guide-table{min-width:860px;table-layout:fixed;white-space:normal}.srw-stat-guide-table th,.srw-stat-guide-table td{white-space:normal;vertical-align:top;line-height:1.45}.srw-stat-guide-table th:nth-child(1){width:15%}.srw-stat-guide-table th:nth-child(2){width:23%}.srw-stat-guide-table th:nth-child(3){width:31%}.srw-stat-guide-table th:nth-child(4){width:31%}";
  style.textContent += "@media(max-width:700px){.srw-analysis-insight-grid{grid-template-columns:1fr}.srw-analysis-insight-card{min-height:210px;padding:16px}}";
  style.textContent += ".srw-vor-preview{display:block;width:100%;height:120px}.srw-vor-dot-user{fill:var(--accent)}.srw-vor-dot-other{fill:none;stroke:var(--text-dim);stroke-width:.6}.srw-vor-line{stroke:var(--text-dim);stroke-width:1.5;stroke-dasharray:5 4;opacity:.8}.srw-share-bars{display:grid;gap:10px}.srw-share-compact{gap:6px;margin:8px 0}.srw-share-row{display:grid;grid-template-columns:minmax(80px,120px) minmax(0,1fr);align-items:center;gap:10px}.srw-share-compact .srw-share-row{grid-template-columns:minmax(0,1fr)}.srw-share-label{font-size:var(--f-small);color:var(--text)}.srw-share-label small{color:var(--text-dim)}.srw-share-bar{display:flex;height:26px;border-radius:6px;overflow:hidden;background:var(--panel-2);border:1px solid var(--rule)}.srw-share-compact .srw-share-bar{height:12px}.srw-share-seg{display:flex;align-items:center;justify-content:center;min-width:2px;color:#fff;font-size:11px;overflow:hidden;border-right:1px solid rgba(0,0,0,.25)}.srw-share-seg b{font-weight:600;text-shadow:0 1px 2px rgba(0,0,0,.45)}.srw-share-legend{display:flex;flex-wrap:wrap;gap:6px 16px;margin:14px 0 0;padding:0;list-style:none;font-size:var(--f-small)}.srw-share-legend i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:6px;vertical-align:-1px}.srw-ws-track{position:relative;display:inline-block;width:120px;height:12px;vertical-align:middle;border-radius:6px;background:var(--panel-2);border:1px solid var(--rule)}.srw-ws-track::before{content:'';position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:var(--text-dim)}.srw-ws-fill{position:absolute;top:1px;bottom:1px;border-radius:5px}.srw-ws-pos{background:#2e9e5b}.srw-ws-neg{background:var(--danger,#d0503f)}.srw-ws-preview{display:grid;gap:6px;margin:8px 0}.srw-ws-row{display:grid;grid-template-columns:minmax(0,90px) 1fr;align-items:center;gap:8px;font-size:var(--f-tiny)}.srw-ws-row .srw-ws-track{width:100%}.srw-ws-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}";
  style.textContent += ".srw-group-head[data-srw-group-toggle]{cursor:pointer}.srw-group-head h3{margin:0}.srw-group-toggle{display:inline-flex;align-items:center;gap:9px;margin:0;padding:2px 0;border:0;background:none;color:inherit;font:inherit;font-size:16px;font-weight:inherit;letter-spacing:-.01em;cursor:pointer;text-align:left}.srw-group-toggle:focus-visible{outline:2px solid var(--accent,#35c2ca);outline-offset:3px;border-radius:4px}.srw-group-chevron{display:inline-block;width:8px;height:8px;border-right:2px solid var(--text-dim);border-bottom:2px solid var(--text-dim);transform:rotate(45deg);transition:transform .15s ease;margin:-3px 2px 0 1px}.srw-group-collapsed .srw-group-chevron{transform:rotate(-45deg);margin:0 4px 0 -1px}.srw-group-collapsed .srw-grid{display:none}.srw-group-collapsed .srw-group-head{margin-bottom:0;border-bottom-color:transparent}.srw-group-tools{display:flex;justify-content:flex-end;gap:8px;margin:-6px 0 12px}";
  style.textContent += ".srw-group-head{flex-wrap:wrap}.srw-group-summary{width:100%;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px 14px}.srw-role-chips{display:flex;flex-wrap:wrap;gap:6px}.srw-role-chip{padding:2px 9px;border:1px solid var(--rule);border-radius:999px;font-size:var(--f-tiny);color:var(--text-dim);white-space:nowrap}.srw-role-chip-partial{color:var(--text)}.srw-role-chip-full{color:var(--text);border-color:var(--accent,#35c2ca)}.srw-role-chip-empty{opacity:.7}.srw-group-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;color:var(--text-dim);font-size:var(--f-tiny)}.srw-upgrade-badge{padding:2px 9px;border-radius:999px;background:rgba(53,194,202,.16);color:var(--accent,#35c2ca);font-weight:600;white-space:nowrap}";
  style.textContent += ".srw-contract-line{display:inline-flex;align-items:center;font-size:var(--f-tiny);font-weight:600;line-height:1.4}.srw-contract-ok{color:var(--text-dim)}.srw-contract-renewal{color:var(--accent,#5b8def)}.srw-contract-soon{color:#d97706}.srw-contract-critical{color:#dc2626}.srw-renew-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:6px;padding:7px 9px;border:1px solid var(--rule);border-radius:7px;background:var(--panel)}.srw-renew-wage{font-size:var(--f-tiny);color:var(--text-dim);flex:1 1 180px}.srw-renew-select{padding:5px 8px;border:1px solid var(--rule);border-radius:6px;background:var(--panel-2);color:var(--text);font:inherit;font-size:var(--f-tiny)}.srw-renew{background:#0f766e!important;border-color:#0f766e!important;color:#fff!important}.srw-renew:hover:not(:disabled){background:#0d9488!important;border-color:#0d9488!important}.srw-renew:disabled,.srw-fire:disabled{opacity:.5;cursor:not-allowed}";
  style.textContent += ".srw-xp-line{display:flex;align-items:center;gap:7px}.srw-xp-bar{flex:0 0 92px;height:6px;border-radius:3px;background:var(--panel-2);border:1px solid var(--rule);overflow:hidden}.srw-xp-fill{display:block;height:100%;border-radius:3px;background:var(--accent,#5b8def)}.srw-member-actions .srw-train{background:#7c3aed!important;border-color:#7c3aed!important;color:#fff!important}.srw-member-actions .srw-train:hover:not(:disabled){background:#6d28d9!important;border-color:#6d28d9!important}.srw-train-select{padding:5px 8px;border:1px solid var(--rule);border-radius:6px;background:var(--panel-2);color:var(--text);font:inherit;font-size:var(--f-tiny)}";
  style.textContent += ".srw-xp-help-btn{display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;margin-left:7px;padding:0;border:1px solid var(--rule);border-radius:50%;background:var(--panel-2);color:var(--text-dim);font-size:12px;font-weight:700;line-height:1;cursor:pointer;vertical-align:2px}.srw-xp-help-btn:hover,.srw-xp-help-btn:focus-visible{border-color:var(--accent,#5b8def);color:var(--accent,#5b8def);outline:none}.srw-xp-help{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px 26px;margin:0 0 16px;padding:13px 16px;border:1px solid var(--rule);border-radius:8px;background:var(--panel)}.srw-xp-help h3{margin:0 0 6px;font-size:max(var(--f-small),14px)}.srw-xp-help ul{margin:0;padding-left:17px;display:grid;gap:5px}.srw-xp-help li{font-size:var(--f-tiny);line-height:1.45;color:var(--text-dim)}";
  document.head.appendChild(style);
})();