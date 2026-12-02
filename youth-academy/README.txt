Youth Academy
=============
Career: Manager Career only
Requires: Club Business and Staff Rework
Conflicts: Modifier Academy

The Youth Academy is a facility card in the Club Business window:
- Build Tier I for 200,000 before Engineer discounts; it accommodates 2 signed youth players.
- Upgrade to Tier II for 500,000 (capacity 3), then Tier III for 1,000,000 (capacity 4).
- Prices use the same real/legacy economy scaling as other Club Business facilities.
- The Engineer discounts Academy build and upgrade prices and rent by 15%/25%/40% at Tiers I/II/III.

Once built, the Youth Academy option in Transfers becomes available. Its searchable,
scrollable country list contains all 204 game countries; choosing a country automatically
sets its region. Choose a playstyle for each scout. You can assign multiple scouts to the
same country or region; each paid search sends one report and its scout assignment ends
after that report. Reassign the Scout and pay again to search again. Scout search costs
are 20,000/40,000/80,000 legacy for Tier I/II/III when the destination is in the user's
club region, or 40,000/80,000/100,000 for another region. Real-money economy values use
the Academy's existing economy scaling. Engineer tiers discount these costs by
15%/25%/40%. Reports and academy players use a complete existing bot profile, including its
main style, plus status, extra styles, and bot name. A requested style may match either
the main or extra style (for example, Anticipate maps to Fury or Ducky profiles). Remove
scouts individually. Monthly report size depends on the assigned Scout:
Tier I finds 1-2 prospects, Tier II finds 2-3, and Tier III finds 4-5. Prospects have
randomly generated esports handles and are 15 years old.
Before enrollment, Tier I reports reveal the base rating within a 15-value range,
Tier II within a 10-value range, and Tier III within a 5-value range.

Assign one of your hired Staff Rework Scouts to each search. Their actual staff names and
individual tiers are used in assignments and reports. Scouts already assigned to another
Academy search or a normal scouting job cannot be selected. Academy-assigned Scouts are
removed from the normal player-scouting picker until unassigned, and cannot be fired until
their Academy search is removed. Each Scout's tier I/II/III narrows the reported potential range to a maximum
difference of 30, 20, or 15 points respectively (subject to the player's rating and
the 99 potential cap).
Each paid Scout search sends exactly one report in the next month. After sending it,
the Scout is released and must be paid for and reassigned to generate another report.
The Youth Development Coach adds +1/+2/+3 to the prospect's potential, and the bonus is
preserved when the player signs. The Engineer discounts Academy prices and rent by
15%/25%/40% at Tiers I/II/III.
Academy rent is charged monthly at 1.5% of the facility's total purchase and upgrade
cost, recorded in the ledger. Staff Rework does not generate monthly expense mail.

Reports can be filtered by scout and are displayed in a responsive list; the full
Transfers page scrolls to fit the window. Passing a prospect removes it from the
review list while keeping its passed status in report history. Accepting a report
prospect puts the player in the Academy roster without a club contract or first-team
place. Its exact current rating is revealed there, along with the scout's true potential
range, region, country, and the scout who found it. The user can then sign it to the
normal squad with the fixed 100/week, two-year contract or remove it to free the Academy
place. The Academy roster heading
shows only currently enrolled youth players against the facility's capacity. Reports and
prospects are generated deterministically from the assignment and report month, so
advancing or loading a save does not reroll a report.
At season rollover, report prospects that were not accepted into the Academy roster
are removed from report history. Enrolled Academy players and already-promoted players
remain in their original reports.
The Youth Development Coach gives enrolled Academy players weekly rating rolls:
At age 15, Tier I has a 25% chance per roll, Tier II a 35% chance, and Tier III a
45% chance to gain +0.25 rating. Each season a prospect ages in the Academy reduces
both its per-roll chance and rating gain by 5 percentage points, to tier chance floors
of 5%/10%/15% and a gain floor of +0.05. After each successful roll, that prospect
rolls again for the same week until a roll fails. Growth cannot exceed potential and
stops once a player receives a normal-squad contract. A monthly inbox report shows
the player's age, starting and current ratings to two decimals, rating gained, and
successful roll count. After a player signs a two-year main-squad contract, they are
removed from future Academy development reports.
The roster also provides a history of recent monthly starting ratings, current ratings,
gains, and successful rolls. Academy prospects also age by one year when a new
season starts;
players signed into the main squad continue to age through the game's normal season
rollover.

After a prospect has entered the Academy roster, sign it into the club roster for a fixed
100/week, two-year contract. The player leaves the Academy roster and the Academy place
is freed, and the player's current Academy age is preserved on promotion. The game's
seven-player club roster limit applies to the final first-team contract. Once a signed
Academy player renews their main-squad contract, they are reclassified as a non-youth
player, removed from Youth Academy loan eligibility, and can use Staff Rework's non-youth
loan flow if they have more than one contract season remaining.
Scouting assignments can be changed or removed from the Transfers panel.

With a Staff Rework Loan Manager hired, signed Youth Academy players can be listed for
loan from the Squad tab or the Youth Academy loans panel. Listed players can be removed
from either place. Offers arrive during transfer windows and last 10-50 completed host-club
fixtures in increments of five, capped to the host club's estimated best-case fixtures
remaining in the current season. The remaining event calendar, played fixtures, and
Modifier's aggregate Swiss records reduce that estimate. Offers are not created or
accepted within seven days of the next season. Pending offers from earlier versions keep
their original length. Loan Manager
tiers I/II/III allow 2/3/5 active loans combined across Youth Academy and
non-youth players. The parent club reserves the player's roster and import place for the return, counting
both Youth Academy and Staff Rework non-youth loans; the host club must have room under
its own roster and import limits. The user can recall a player at any time. When a
player returns, any morale below Happy is restored to 70 (Happy); wants-out and refusing
flags are cleared.
Each loan offer also includes a uniformly random parent/host weekly wage split
in 10-point increments from 0/100 through 100/0. The parent club pays its share
and the host club pays the remainder while the loan is active; payroll
calculations use those shares without changing the player's stored contract
wage. When the loan ends, the parent club again carries the full wage. Legacy
active loans without split data retain the previous behavior: 0% parent / 100%
host. The split is shown on incoming offers and active loans, the Finance view
shows the parent club's exact weekly share, and Youth Academy loan reports
include the agreed split.

After each completed host-club fixture, every loaned youth player gets a development roll,
whether or not they appeared. A host-club win gives a 30%/40%/50% chance of +0.05 rating
at Loan Manager Tiers I/II/III; a loss gives a 15%/20%/25% chance. RL Career Hub fixtures
resolve as wins or losses; player appearance does not affect development. Growth is capped
at the player's reachable potential and 99.

The Loan Manager sends one inbox report per calendar month, including months with no
recorded host-club fixtures. Reports summarize that month's results, win/loss development
rolls and rating change, plus the remaining loan term or return status. When the agreed
fixture count is completed, a final report is sent immediately instead of waiting for the
monthly report; it includes that month's accumulated progress. If simulation advances
across multiple months at once, missed monthly reports are sent together. Any active loan
is recalled seven days before the next season; season rollover also returns any remaining
loans as a safety net.

Modifier's aggregate Swiss simulations store each club's win/loss totals rather than each
individual result. Youth Academy tracks changes to the host club's Swiss totals and
applies one +0.05 development roll per counted win or loss, using the same Loan Manager
odds as other fixtures. Monthly reports include the aggregate results; exact opponents
are not available. If a batch exceeds the loan's remaining fixture count, the counted
win/loss results are sampled from that batch's aggregate record.

Staff Rework also supports loans for contracted non-youth first-team players, managed
from its Transfers panel and the Squad list. These loans share the capacity above but use Staff Rework's separate development rules:
each host-club win gives a 20%/30%/40% chance of +0.02 rating at Loan Manager Tiers
I/II/III; losses give half those chances (10%/15%/20%). Growth is capped at reachable
potential and 99. On return, low morale is restored to Happy (70) and wants-out/refusal
flags are cleared. See the Staff Rework documentation for eligibility, roster
reservations, reports, and recall behavior.

Install the youth-academy folder in Documents\RLC Hub Addon Manager\addons, restart the
manager, and enable Youth Academy with its required Club Business and Staff Rework addons
for a career.
