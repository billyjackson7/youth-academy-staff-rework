Staff Rework
============

For manager careers in RL Career Hub 0.2.0-beta.38.

The add-on provides eleven roles, each with three tiers: Scout, Mental Coach,
Media Trainer, Assistant Coach, Engineer, Physiotherapist, Youth Development
Coach, Playstyle Coach, Loan Manager, Financial Director, and Data Analyst. It adds tiered hiring costs and wages, scouting
upgrades, training bonuses and optional Auto-Train, sponsor/follower bonuses,
facility discounts, monthly rent with arrears and a three-missed-payment
eviction rule (followed by a 180-day facility ban), and staff management in a
new Staff tab. HQ facility levels unlock higher staff tiers on a role-specific
basis; the Engineer, Financial Director, and Data Analyst are available without
an HQ unlock.
Tier I and Tier II roles have no signing fee in either economy mode; weekly
wages still apply. Engineer has no signing fee at any tier. Tier III signing
fees for other roles are reduced by 20%; all weekly wages are unchanged.
When the Modifier add-on creates an orgless manager club, Staff Rework preserves
its own staff roster and effects, overriding that add-on's default no-staff rule.
If the club later signs with an organisation, Staff Rework restores that roster
as normal club staff.

Staff tier facility requirements
--------------------------------

Tier I is available with or without an HQ. Tier II and Tier III require the
following minimum HQ tiers:

Role                       Tier II unlock         Tier III unlock
Assistant Coach            Bootcamp house (HQ Tier II)  Performance centre (HQ Tier IV)
Engineer                   No HQ required         No HQ required
Financial Director         No HQ required         No HQ required
Data Analyst               No HQ required         No HQ required
Scout                      Training centre (HQ Tier III)  Esports campus (HQ Tier V)
Youth Development Coach    Training centre (HQ Tier III)  Esports campus (HQ Tier V)
Loan Manager               Training centre (HQ Tier III)  Esports campus (HQ Tier V)
Physiotherapist            Performance centre (HQ Tier IV)  Esports campus (HQ Tier V)
Mental Coach               Performance centre (HQ Tier IV)  Flagship headquarters (HQ Tier VI)
Playstyle Coach            Performance centre (HQ Tier IV)  Flagship headquarters (HQ Tier VI)
Media Trainer              Gaming house (HQ Tier I)  Performance centre (HQ Tier IV)

The Scout hire limit remains three. Losing or downgrading an HQ does not remove
or demote existing staff; however, hires and upgrades above the current HQ
unlock are blocked until the required facility tier is restored.

The add-on conflicts with rlc-staff, scout-levels, training-coach,
media-warning, modifier-club, and modifier-club-engine. Staff Rework displays
facility rent on facility cards and applies the Engineer's upkeep discount. It
can optionally generate monthly expense reports; these summarize recorded
ledger transactions rather than a complete bank statement. Club Business works with Staff Rework: the Engineer
discounts facility purchases and upkeep, including Youth Academy construction
and upgrades, while the Media Trainer boosts revenue.

Staff records remain in state.staff for compatibility with the game's staff
and scouting systems. Add-on settings are stored in the manager's own save
namespace. A legacy cpStaff settings object is read once when the add-on first
initializes; the original save data is not deleted. If a save carries the
legacy Career+ autoTrain flag, it is turned off so Auto-Train is controlled by
the Assistant Coach instead of running twice.
New Manager careers start with an empty staff roster. Staff Rework also
prevents the game's load-time default Scout seeding from repopulating an empty
roster in Manager saves where Staff Rework is active; other careers are
unaffected.
Finance bill rows identify each hired staff member by their Staff Rework role
and tier. Each Staff tab group header summarises its roles (for example 0/1 Assistant Coach, 1/1 Mental
Coach, 2/3 Scout), the group's total weekly wages and how many hired members can be upgraded right
now (next tier unlocked by the HQ and affordable within the weekly wage room); it stays visible
while the group is collapsed. Single-slot roles use a "Replace with <tier>" button and members of
multi-slot roles use "Upgrade to <tier>"; both labels follow the selected tier.
The Staff tab shows each hired member's current tier effect beside
their weekly wage; the tier selector labels the effect of the selected tier.
The Notifications Staff Reports filter can narrow reports by source: Scout,
Media Trainer, Youth Development Coach, Playstyle Coach, Loan Manager, or
Financial Director.
"All Staff Reports" shows every categorized report. The blocked-offer
notification setting is available only while automatic acceptance or manual
recommendation mode is enabled.

Staff attributes
----------------

Hired staff carry role attributes that add quality on top of their tier's
documented effects. Each attribute anchors at its tier's starting value
(Tier I 3, Tier II 9, Tier III 15), which delivers exactly the tier effects
listed below. A fresh market hire rolls each attribute inside its tier's
band (Tier I 3-8, Tier II 9-14, Tier III 15-20), so a new signing usually
lands slightly above the anchor.
Every attribute point above the anchor adds +3% to the role's effect values
(x1.15 at five points above the anchor); hire rolls and training points only
ever add quality on top of the documented tier baseline. Asking wages and
signing fees follow the same rule: the listed wage is the tier base at the
anchor, rising by up to +15% for a candidate five points above it. A Scout's
Efficiency scales scouting job speed the same way, and Eye for Talent shifts
Youth Academy prospect quality odds by 0.5 points per point above the anchor.
Upgrading a member to a higher tier sets their attributes to the new tier's
anchor (keeping any attribute already above it) and resets the XP bar. Staff
from older saves without attribute data act at their tier's anchor, so they
keep delivering exactly the documented tier effects.

Staff XP and training
---------------------

Every club operations staff member earns XP from work: +5 per newly played
club fixture, +15 per delivered scouting report (player searches and Academy
searches alike), +5 per Academy growth week while at least one prospect is
enrolled (Youth Development Coaches), and +5 per successful loan development
roll (Loan Managers). Data Analysts earn no XP: they have no attributes to
develop. Each tier has its own bar size: 100 XP at Tier I, 150 at Tier II,
200 at Tier III.

A full XP bar means one training point is ready. Spending it with Train +1
raises one role attribute by +1, up to 8 at Tier I, 14 at Tier II, or 20 at
Tier III. The bar holds at full and any further XP is discarded until the
point is spent, so staff whose XP is left unattended lose the overflow.
Experience gain pauses while every attribute sits at its tier maximum.
Upgrading to a higher tier costs $25,000 (Tier II) or $100,000 (Tier III) and
resets the XP bar.

When a staff member's XP bar fills, the club inbox receives one report per
member: "Staff Training Ready". It names the member, their role and tier,
confirms the training point is ready, and states which attribute Train +1
will raise (the weakest trainable one, or the one you pick in the Staff tab).
The report is sent once per full bar; spending the point or upgrading the
member clears it, so the next full bar mails again. No report is sent while
the bar is not full or when every attribute already sits at the tier maximum.

Role effects by tier
--------------------

Scout (up to three): Tier I uses standard player-scouting speed and ±3-point
potential estimates; Tier II is 1.3x speed (about 23% shorter) and ±2 points;
Tier III is 1.8x speed (about 44% shorter) and ±1 point. With Youth Academy,
prospect potential ranges are up to 30/20/15 points wide at Tiers I/II/III.
A Scout assigned to Youth Academy improves prospect estimates but cannot take
regular scouting jobs.

Mental Coach: On game advance, restores 5%/10%/15% of morale lost and adds
3%/6%/10% to morale gained at Tiers I/II/III. It also restores 5%/10%/20% of
morale losses caused by player-chat replies, refusals, or accepting media offers,
and reduces form loss after defeats by 10%/20%/30%. The form-loss reduction stacks
multiplicatively with the club's facility effect and applies only to your club's players.

Media Trainer: Increases club sponsorship income and follower growth by
10%/20%/30%; reduces the cooldown after an accepted media offer by up to
3/4/5 days. When Club Business is installed, supported income also receives
the corresponding 10%/20%/30% boost. Optional preferences, off by default at
all tiers, let you choose manual handling, automatic acceptance of the
highest-paying schedule-safe offer per player, or an email recommendation for
each player's highest-paying safe offer while keeping acceptance manual.
Recommendation mail is sent when the recommendation set
changes; its button opens the media-offers screen and marks the mentioned
offers "Recommended by Media Trainer." Automatic acceptance and recommendations
are mutually exclusive. Schedule conflicts and uncertain event participation
are skipped. The schedule check includes Modifier's extra tournament calendar and
Modifier: Tournaments; before their fields are drawn, the team is treated as a
possible participant. The user can enable a Staff Report for players with no schedule-safe
offer, and a separate report for players sent automatically. Reports include
the selected offer and fee, the player's expected return/availability date,
and the next known scheduled event. A report is generated once for a newly
checked group of blocked offers; the same pending offers do not repeatedly
trigger notices. The schedule check only covers fixtures and events currently
known to the save, so it cannot guarantee that an unknown future event will
not conflict.

Assistant Coach: Reduces the training cooldown by 1/2/2 days and increases
training gains by 5%/7%/10% at Tiers I/II/III. Every tier unlocks Auto-Train.
At Tier I, Auto-Train runs only sessions the manager manually filled; it does
not fill empty slots. Tier I keeps Auto-Fill, skip-ceiling, and slot-selection
preferences locked; Tier II unlocks Auto-Fill and skip-ceiling; Tier III
unlocks all slot-selection strategies as well as an optional kickoff-strategy
training preference. When enabled, ready Auto-Train sessions learn the selected
kickoff strategy instead of training players until that strategy is learned.
The kickoff strategy is trained by the base game's session requirements
(Delay: 1 session; Fake and Directional: 2 each; Spanish and Wall: 3 each).
After learning it, Auto-Train resumes player training. This setting is off by
default and has no effect unless Auto-Train is enabled. Auto-Fill and the other
player-training preferences are paused while the strategy is being learned;
their saved settings resume for player sessions afterward. The kickoff menu's
readiness and training action use the Assistant Coach's reduced cooldown too.

Engineer: Discounts facility purchase and upgrade costs, as well as monthly
facility rent/upkeep, by 15%/25%/40% at Tiers I/II/III. This also applies to
supported Club Business facility purchases, Youth Academy construction or
upgrades, and paid Youth Academy scout searches.

Physiotherapist: Shortens each newly applied player absence by up to
10%/20%/35% at Tiers I/II/III. The reduction is rounded down to whole days,
leaves at least one day of absence, and does not change existing absences
retroactively.

Youth Development Coach: Adds +1/+2/+3 to the reachable potential of club
players aged 22 or younger (up to 99). At season start, restores 15%/30%/50%
of rating lost by players aged 24 or older. In Youth Academy, it adds a
10%/20%/30% weekly growth chance and +0.25 rating per success at ages 15-17.
Every three-year age band, its chance decreases by 5 percentage points and its
gain by 0.05, down to chance floors of 5%/10%/15% and a +0.05 gain floor.
These Coach bonuses add to the Academy's level-based growth. Rolls repeat
after each success; failed rolls are retried only if the Youth Academy has the
Second Chance Programme specialisation. Growth is capped at potential.

Playstyle Coach: Choose one of six playstyles. A player gets one roll per
completed series only if that style is their main, secondary, or tertiary
style and they appeared. At Tiers I/II/III, a win gives a 25%/40%/40% chance
of +0.05/+0.05/+0.1 rating; a loss halves that chance. A draw produces no
roll, and gains stop at reachable potential and 99.

Loan Manager: Shared active-loan capacity for youth and non-youth is 2/3/5
players at Tiers I/II/III. For each completed host fixture, youth have a
30%/40%/50% chance of +0.05 rating after a win, half that chance after a loss;
non-youth players have a 20%/30%/40% chance of +0.02 after a win, half after a
loss. Appearance is not required; gains stop at reachable potential and 99.
The role enables incoming loan offers and monthly reports (including quiet
months), plus immediate completion reports. Loans are recalled seven days
before the next season. Returned players' morale is restored to Happy (70),
and wants-out/refusal flags are cleared.

The Youth Development Coach raises young players' effective potential and
reduces age-related rating decline. Youth Academy prospects develop weekly even
without a Coach; hiring one adds its growth chance and rating gain to the
Academy's level bonuses. At ages 15-17, the Coach adds a 10%/20%/30% chance
per roll and +0.25 rating per success at Tiers I/II/III. Coach chance falls by
5 percentage points and gain by 0.05 every three-year age band, to chance
floors of 5%/10%/15% and a +0.05 gain floor. Rolls repeat after each success.
Failed rolls are retried only with the Youth Academy's Second Chance Programme
specialisation (25% at Rank I, 50% at Rank II; the former built-in retry at Levels
9 and 10 was removed). A successful retry resumes the roll sequence; if no retry
occurs or it fails, that prospect's weekly growth ends. Gains stop at
the prospect's potential. Weekly gains apply only while prospects remain in the
Academy roster; they stop after a prospect signs a first-team contract. Monthly
Youth Academy inbox reports show age, decimal rating progress, and successful
roll counts.

The Playstyle Coach starts focused on Bruiser; you can change its focus to any
of the six playstyles in the Staff tab. A player is eligible when that style is
their main, secondary, or tertiary playstyle and they appeared for your team
during the completed series. Each eligible player gets one development roll per
series: Tier I has a 25% chance to gain 0.05 rating after a win (12.5% after a
loss), Tier II has a 40% chance to gain 0.05 (20% after a loss), and Tier III
has a 40% chance to gain 0.1 (20% after a loss). Development respects the
player's reachable rating ceiling and the 99 cap. The coach sends an inbox
report after each completed series, listing participating players, gains,
missed rolls, playstyle mismatches, and players already at their rating ceiling.
Draws are explicitly reported as having no development roll; unused substitutes
are not eligible. The report hook also covers the series-progression callback
used by Orgless competitions. Reports use an inbox category that is preserved
by the Orgless cleanup.

The Loan Manager supports Youth Academy and non-youth loans. Its capacity is
shared across both types: Tier I allows 2 active loans total, Tier II allows 3,
and Tier III allows 5. Each completed youth-loan fixture gives a development
roll regardless of appearance. A host-club win gives a 30%/40%/50% chance of
+0.05 rating and a loss gives a 15%/20%/25% chance at Loan Manager Tier I/II/III.
Youth growth stops at reachable potential and 99. Youth Academy sends monthly
inbox reports, with a final report immediately when the agreed fixture count
is completed.

With Staff Rework enabled, contracted non-youth first-team players can also be
listed for loan from Squad or Transfers. This flow works without Youth Academy.
The Transfers loan list presents each player's name, contract seasons, status,
and available action in aligned columns, adapting to narrow screens.
Signed Academy players use the Youth Academy loan flow until they renew their
main-squad contract; after renewal they are reclassified as non-youth players.
Players currently loaned out remain visible but disabled in Squad with an
"On Loan" status. Incoming offers
arrive during transfer windows. At most one offer per player is pending at a
time; after a decline, another offer can arrive on a later game advance, with
no per-window cap. Offer alerts appear in the inbox but not in Staff Reports.
Terms are 10-50 host-club fixtures in increments of five, capped by the host's
estimated best-case fixtures remaining before the seven-day season recall.
Every completed host fixture counts, whether or not the player appears.
Non-youth players with one or fewer contract seasons cannot be loaned. Their
parent roster/import place is reserved alongside any Youth Academy loan
reservations, host clubs must have roster/import space, and transfers are
blocked while a loan is active. The parent club can
recall a player at any time without penalty. Non-youth loans are recalled seven
days before the next season and receive monthly reports, including quiet
months, plus immediate reports on completion or recall. This first version
does not change non-youth players' contracts or stored contract wages. Offers
include a uniformly random parent/host wage split in 10-point increments from
0/100 through 100/0. The parent club pays its share and the host club pays the
remainder while the loan is active; payroll and wage-bill calculations reflect
those shares without changing the player's stored wage. When the loan ends, the
parent club again carries the full wage. Legacy active loans without split data
retain the previous behavior: 0% parent / 100% host. The offered split is shown
on the offer and active-loan panels and included in loan reports. Finance also
lists each loaned player as "On Loan" with the parent's exact weekly payment.
For each completed
host-club fixture, a non-youth player gets a development roll: wins give a
20%/30%/40% chance of +0.02 rating at Loan Manager Tier I/II/III, and losses
give half those chances (10%/15%/20%). Growth stops at reachable potential and
99. Monthly and final reports include the odds, rating gains, and before/after
ratings. When a non-youth loan ends or is recalled, low morale is restored to
Happy (70), and wants-out/refusal flags are cleared. If the Loan Manager is
downgraded, existing loans continue; new offers cannot be accepted until the
active total is below the new capacity.

Financial Director: Available without an HQ unlock. Weekly wages and Tier III
signing fees match the corresponding Media Trainer tier. Tier I/II/III reduces
player wage demands on new contracts and renewals by 5%/10%/15%; this does not
change the wage the user enters in a negotiation. It also reduces content-creator
DM demands by 5%/10%/15% when a new DM is opened. This is applied after the
game's starting demand is calculated and rounded to a whole currency unit;
existing DMs and user-entered offers are unchanged. Creator offers still use
the game's normal wage-budget checks. No transfer-fee reduction is applied
because the game does not expose a safe asking-price value to the add-on.

Data Analyst: Available without an HQ unlock. The Analysis tab is always visible;
without a hired analyst it displays a locked message and a link to Staff. Tier I
unlocks all Analysis features for available recorded career data. Tier II adds an
optional monthly inbox report on the managed club's results, standout players,
and areas to watch. Tier III adds an optional detailed preview of the next
opponent. Each report preference is enabled when its tier first becomes
available and can then be turned off in Analysis Preferences.

The monthly report summarizes the previous completed calendar month and is sent
once per month while enabled. Re-enabling it starts with the next completed
month rather than sending a backlog. Opponent previews are sent once for the
next unplayed user-club fixture when it is within seven days, or immediately
before the game is simulated. Reports use retained fixture and player-line data;
missing or compacted details are called out as unavailable rather than treated
as zero.

Monthly reports compare the club's win rate, goals scored/conceded, and goal
difference per recorded fixture with the preceding calendar month. Standout
players include the game's player Score (stored as match-line points), goals
plus assists, saves, shots, and shot conversion per recorded player line.
The Score label refers to the player's match Score, not league standings points.
A month-over-month change is shown when the same player has comparable records
in both months. A separate player-change section identifies increases or
declines in goal contributions per recorded line and shot-conversion rate,
showing the previous and current sample counts (including shot totals for
conversion). The goal-contribution concentration section reports the share of
recorded goals plus assists credited to up to the three highest-contributing
players, based only on complete player lines; it does not treat missing stats
as zero.
Changes in win rate, scoring, or goals conceded are flagged only when both
periods have at least three recorded samples.
The monthly report also names the month's best and worst series. The best series is
the won series with the largest margin in games (for example 3-0 beats 3-2); the worst
is the lost series with the largest margin against. Ties are broken by goal difference,
then the earlier date. Each shows the opponent, date, series score and goal totals, and
a side is omitted when the month has no series of that kind. A biggest-mover line names
the player whose output changed the most (in percent) against the previous month, using
Score per recorded game, or goals plus assists per game when Score is unavailable. The
player needs at least two recorded lines in both months and a positive previous value;
the line shows both months' values, the change and the line counts.

Opponent reviews compare the opponent's and user's last five played fixtures,
including form, series record, and goals per fixture, alongside available
head-to-head results. The report identifies evidence-based key findings from
the opponent's recent record and goal difference, leading recorded Score or
goal-contribution performer. It also lists recent standout players, including
saves per game and the number of recorded stat lines used. It does not infer
positional matchups or make guaranteed predictions.

Opponent reviews also include three tactical sections:
- Style profile: how many opponent players (and your own) have each playstyle as their
  main or an extra style, from the same profile data used by the Playstyle Coach. It
  reports how many opponent players have style data and which styles both squads share.
  It does not claim any style counters another.
- Top two threats: the opponent's two current players with the highest recorded goals +
  assists per game over the last five fixtures (Score per game if contribution data is
  missing). A player needs at least two recorded lines. Each is tagged Scorer, Playmaker
  or All-round from the goals/assists balance, with shots per game and shot conversion.
- Defensive weak point: compares the opponent's goals conceded per fixture and Saves per
  Goal Allowed (SVPGA) over its last five fixtures with the league-wide average of all
  retained earlier fixtures. The weakest indicator is the one furthest worse than the
  league and needs at least three recorded fixtures. Saves alone are never judged
  because they are not adjusted for shots faced.

The Overview adds three player cards. Rating vs. Production plots rating against Score
per game (goals + assists per game when Score is unavailable) with a fitted line, and
lists players above and below the line; only players whose rating the game shows and
who have at least three recorded individual games are included, and it follows the
usual player group, region and playstyle filters. Contribution Share shows how each
stat (goals, assists, saves, shots) is split across your club's current roster using
season totals. Win Share compares your club's series win rate with and without each
player, counted from that player's first recorded appearance for the club, using only
series with retained player lines; players need at least three appearances and samples
under five series are flagged. It shows an association, not proof of impact.

The dashboard derives club records and goals per fixture from played fixtures.
Player season totals include games, goals, assists, saves, shots, MVPs, wins,
and losses when the career has recorded them. The player statistics table
combines wins and losses into one sortable W/L record column. Wins and losses
remain available as totals and per-fixture rates; individual-game win/loss
rates are not shown because outcomes are recorded per fixture. Player Score is
summed from per-game match-line points, which are not part of season-total
records. The dashboard uses actionable comparisons. A club radar compares
the managed club with the selected region's group, using win rate, goals for and against
per fixture, and player production per individual game. A player radar
compares the selected player's per-game output with other players in the
selected comparison group. Both comparisons show exact values
beside labeled axes, use scope-based metric scales, and display metric-specific
sample counts beside preview and table values (also available in tooltips). The
selected club and player are included in their respective averages. A metric is shown only when at least two
clubs or players have recorded values; missing metrics are excluded rather than
treated as zero. Player Score uses retained
match-line points because there is no season-total Score field. Quadrant
commentary describes where your players sit across the selected stats, names
the players in each area, and highlights your club's leading player on the
vertical stat. Other-club players use hollow markers in player scatter plots,
while your club's filled markers have a contrasting outline and are drawn on
top to remain visible when points overlap. The Club Attack vs Defense chart
keeps solid markers for every club and highlights your club with the same
contrasting outline.
Trends compare up to the latest five recorded fixtures with up to five
immediately preceding fixtures. When fewer fixtures are available, the data is
split into earlier and later periods. The chart labels actual sample sizes and
cautions when either period contains fewer than five fixtures. A comparison is
unavailable unless both periods contain recorded fixtures. The result
comparison shows per-fixture player statistics for wins
and losses, labels each sample, excludes draws and fixtures without a recorded
player line, and cautions when either result group has fewer than five entries.
Each trend comparison lets the user choose horizontal bars, a radar chart, or
a values table; the latest-fixtures comparison defaults to radar and the result
comparison also defaults to radar. Each chart keeps its selected format.
Player-based visualizations can be filtered by playstyle; a player matches when
the selected style is their main, secondary, or tertiary style, and the filter
is scoped to each visualization. Players without accessible style data are
excluded from style-specific views. Club-level visualizations are not affected
by player playstyle filters. The player-controlled character is excluded from
player-focused visualizations and their filters, but remains in player tables
and club-level aggregates. Analysis
has four sections: Overview, Team Analytics, Player Analytics, and Analysis
Preferences. Overview
contains the available visualization previews, including club and player
comparisons, rankings, quadrants, finishing efficiency, fixture trends, Club
Attack vs Defense, and Defensive Contribution. The Finishing Efficiency card compares player shots
per individual game with Shot Conversion% in a scatter plot, and includes goals
per individual game plus the player-season games and shots sample. Its
player-season sample may include prior clubs after a transfer. Club Attack vs
Defense compares each club's goals for and goals against per individual game,
marks the managed club with a contrasting outline, and reports its W/L
and fixture sample. Its scatter plot labels each quadrant by high/low goals
for and goals against. Click a club marker to highlight it and view its per-game
rates, record, and recorded-fixture count. It uses
retained series scores and game counts, so compacted fixtures can contribute
when their game count remains available; clubs without complete data are
omitted. Defensive Contribution plots player saves per individual game against
their club's goals conceded per individual game, with Saves per Goal Allowed
(SVPGA) available on a selected player. It is not a save percentage and does
not adjust for shots faced. Club vs Region Average also reports the managed club's W/L and fixture
sample, while the player comparison reports the selected player's season game
count and Goal Participation recorded-fixture coverage. Its average excludes
the selected player. Each card pairs a compact visualization with a short,
plain-language finding; selecting it opens the full chart and a summary of the
key findings. The detail view provides relevant filters such as club/player
search, ranking metric and order, quadrant axes, trend metric, or chart format.
Each Overview player card stores its own player group, region, and player
selection, independent of other cards and Player Analytics. Player Analytics
has its own group and region filters. No individual player is selected by
default; the user chooses one before individual-player analysis is shown.
Changing the player group clears that selection so a previously chosen player
is not silently carried into a different group. The club-roster selector is
available only when "Players in your club" is selected. In that group, the
player search and its suggestions are limited to your club; in the other
groups, the search only offers players outside your club. Both lists respect
the selected region. Cards remain visible when a
filter leaves insufficient data, with an explicit limited-data message. Team
Analytics has a separate region filter for its club search suggestions, club
form, and regional/club tables. In Club Attack vs Defense, nearby overlapping
club markers are slightly separated to keep each club visible; their tooltips
retain the exact rates. The
Latest vs Previous Recorded Fixtures card compares per-fixture average output
across up to five latest recorded player fixtures with up to five immediately
preceding fixtures; only fixtures with retained player lines appear. Team
Analytics keeps club form and the regional/club tables; Player Analytics keeps
player search and the player statistics table. Visualization cards use a larger layout on the
Overview. Radar charts label each spoke and show both compared values beside
the axes. Club and player comparison radars scale each metric against the
highest recorded value in the comparison group; trend radars scale each metric
against the higher of the two periods. Radar shapes do not make different
statistic types directly comparable. The old page-wide Region, Opposing Club,
Break Down By, and Fixture filters remain removed. Player rankings can sort totals, per-game
rates, and per-fixture rates from highest or lowest; Score is ranked per
recorded Score line because it has no season-total field. Here,
an individual game is one match within a series, while a fixture is the full
series. Individual-game rates use the player's recorded game count.
Per-fixture rates combine a player's recorded match lines within each series
and count only fixtures with the relevant data; Score and series outcomes
require their own recorded values. Individual-game MVP rates use season totals
because retained match-line outcomes are recorded at fixture level. The
Player trend visualizations show period-by-period data and can chart
goals, assists, saves, shots, MVPs, wins, losses, or Score.
Trend points normalize goals, assists, saves, and shots per individual game;
Score per line with Score recorded; and MVPs, wins, and losses per recorded
player fixture. Point tooltips show the denominator, and the accompanying note
shows the total and combined sample.
A selectable quadrant scatter plot compares player totals, individual-game
rates, or per-fixture rates on two axes, splitting the displayed player group at
each stat's median.
Weekly wage and the game's estimated market value are available as horizontal
scatter axes and selectable player-table columns. Market value can also be used
to rank players. It is the game's player valuation, not a transfer fee or
asking price; values are included only when the game's player view marks the
player rating as known. Unknown values are omitted from the corresponding
comparison. Both financial metrics can be compared against individual-game or
per-fixture output. All recorded match data in the career
is included in the plotted performance metric, while weekly wage remains the
player's current weekly wage.
Club form shows the last five recorded series for each club with results, with
green wins and red losses. Only fixtures with a recorded winner are included in club
records, averages, and form; equal or missing series results are not classified.
Goal Participation% (Recorded Fixtures) is the only goal-participation metric.
It divides the player's goals and assists by their current club's goals in the
same played fixtures with retained player lines. When goal or assist values are
missing from player lines, fixture-level scorer and assist IDs are used where
available. Its display includes recorded-fixture coverage; it is a sample rate,
not a full-season rate, and values with different coverage should not be
compared as if they were complete. This avoids mixing whole-season totals from
a previous club with current-club goals.
Player Analytics also includes an expandable event-coverage breakdown for the
selected player's current club. It lists each event's recorded, compacted, and
other incomplete fixtures so that missing match detail can be traced to its
event where the save provides an event association.
Team and Player Analytics show their detailed tables without duplicate summary
stat cards. An expandable Analysis Stats Guide in the Analysis navigation
defines the displayed statistics, their calculation scope, and how to interpret
them.
Shot Conversion% is goals divided
by shots. SVPGA (Saves per Goal
Allowed) is total player saves divided by goals conceded by the player's current
club over the same fixture scope; transferred players may have whole-season
saves against the current club's conceded-goal total. These derived player metrics are available in
rankings, comparisons, summary cards, scatter axes, and configurable table
columns. Percentages and SVPGA with a zero or unavailable denominator are shown
as unavailable. Goal Difference per Fixture is goals for minus goals against,
divided by recorded fixtures, and is
available in club comparisons, club statistics, and configurable club and
regional table columns. Fixture-by-fixture trend points show each series'
combined individual-game statistics. “Score per Fixture with Recorded Lines”
is a player's recorded match-line Score total divided by the number of fixtures
with at least one recorded Score line for that player. Fixtures without
recorded Score lines are excluded from the average.
Goals For and Goals Against per Individual Game divide a club's recorded goals
for or against by the number of recorded individual games in its played
fixtures. They are available in club and regional table columns, club stats,
and the club-versus-region comparison; missing game detail makes the rate
unavailable.
Detailed club, regional, and player tables are secondary and expandable.
Regional and club table statistic columns can each be changed independently,
and their headings sort the displayed values. Tables support horizontal
mouse-drag scrolling; Shift+mouse-wheel also scrolls them horizontally.
Chart marks show their recorded values on hover. In the quadrant chart, your
club's players are blue and other clubs' players pink; select a point to
highlight the player and inspect their name, club, and plotted values. Click a
data-table heading to sort by that column; click it again to reverse the order.
The first click sorts ascending, and clicking the same heading toggles the
direction.

Missing match detail is displayed as unavailable rather than zero. Club
comparison averages use clubs with recorded values in the selected region;
player averages use players with recorded games.
Regional and world
coverage depends on the save: a region may have clubs without recorded player
lines or played fixtures. The dashboard does not
invent statistics for aggregate-only events. For transferred players, season
totals may include their entire season while the player is listed under their
current club; fixture-based rankings and trends use actual match lines across
the recorded career data. Compacted older fixtures can lack player
lines, so fixture-based rankings, trends, and win/loss comparisons may be
incomplete.
Radar charts normalize each statistic independently to the appropriate
comparison-group maximum; the shape does not imply that different statistic
types share a common scale. Score is omitted from the latest-versus-previous fixture
comparison unless both periods contain recorded Score lines. Staff Rework does
currently preserve extra historical match detail.

Financial Preferences are unlocked while a Financial Director is employed.
Auto-manage Finances is optional and off by default. The "Correct payroll
shortfalls only" policy changes the budget split only when the wage allocation
cannot cover the verified full weekly payroll; it does not move surplus wages
into transfers. "Keep payroll covered; move excess wage allowance to transfers"
sets the wage allocation to the minimum rounded amount that covers the verified
weekly payroll and moves the rest to transfers. "Prioritize wages over
transfers" lowers the transfer allocation to the game's minimum supported
positive amount, directing as much of the available allocation as possible to
wages. All policies refuse to apply an unverified or unsafe split, do not run
for Orgless clubs, and preserve manual slider changes until a later supported
finance event or explicit preference change calls for recalculation. If the
required split cannot be applied, the game's existing allocation is left
unchanged and the failure is logged.

Monthly expense reports are optional and off by default. They summarize
transactions recorded while the preference is enabled, show player/staff/creator
weekly payroll at month end (not total wages paid during the month), and compare
transfer-allocation movement against recorded transactions. The game does not
provide a complete total of wages paid or expose a separate bank balance, so
reports are not a complete monthly cash statement. Youth Academy
construction, upgrades, scout searches, and rent are included when Youth
Academy is enabled.

Outstanding facility rent can also be settled automatically. When the Financial
Director's auto-pay preference is enabled, arrears the club budget can fully
cover are paid immediately on the next supported finance update (budget
adjustment, transfer, or advance) instead of waiting for the next monthly rent
cycle. The manual Pay now button remains available. Arrears that cannot be fully
covered still follow the normal three-missed-payment eviction rule.
With Youth Academy enabled, its outstanding rent is included in the same Outstanding rent
total: Pay now and the Financial Director's auto-pay settle facility and Academy arrears
together. Academy arrears follow the Youth Academy's own three-missed-payment suspension rule
(no eviction), and the facility-rent eviction counter is unaffected.

Names may be entered when hiring. This independent implementation does not
bundle Career+'s coach database or its original source files.