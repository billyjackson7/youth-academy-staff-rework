Youth Academy
=============
Career: Manager Career only
Requires: Staff Rework
Optional: Club Business (adds an Academy card to its window; not needed)
Conflicts: Modifier Academy

The Youth Academy is built and upgraded from the Squad tab (see below); it works without
Club Business. If Club Business is installed, the Academy also appears as a card in its window.
- Build Level 1 for 200,000 before Engineer discounts; it accommodates 2 signed youth players.
- Upgrade through Level 10. Capacities rise by one per level, from 2 at Level 1 to 11 at Level 10.
- Upgrade costs for Levels 2-10 are 500,000 / 1,000,000 / 1,200,000 / 1,400,000 /
  1,600,000 / 1,800,000 / 2,000,000 / 3,000,000 / 5,000,000. Total base investment
  through Level 10 is 17,700,000 before economy scaling and Engineer discounts.
- Prices use the real/legacy economy scaling used by the game's other facilities.
- The Engineer discounts Academy build and upgrade prices and rent by 15%/25%/40% at Tiers I/II/III.
- Each level adds 0.5 percentage points to the Academy's weekly development chance and
  +0.01 rating per successful roll. The Academy's weekly chance is 10% at Level 1 and rises
  by 0.5 points per level to 14.5% at Level 10. These benefits work without a
  Youth Development Coach and do not decay with prospect age.
- Levels 9 and 10 no longer retry failed development rolls on their own; retries now come
  from the Second Chance Programme specialisation (see Specialisations below).
- The Squad > Youth Academy screen (and the Club Business card, if installed) show the capacity, cost,
  weekly Academy chance, and Academy gain for every level.

A Youth Academy tile always appears in the Squad tab directly below Training. Before the
Academy is built, clicking it opens a prompt with the cost, starting capacity, monthly rent
and club budget; confirming builds Level 1 and opens the Academy screen, and the build is
blocked (button disabled) when the club cannot afford it. The Academy screen has an Upgrade
button that opens the same kind of prompt for the next level (new capacity, weekly chance and
monthly rent); upgrades are blocked while Academy rent is suspended. Once built, the tile
opens the prospect scouting, reports, and Academy roster view; youth loans remain
in Transfers. Its searchable, scrollable country list contains all 204 game countries; choosing a country automatically
sets its region. Choose a playstyle, duration, and one hired Scout for each search.
Duration determines the report quantity independently of Scout tier: 2 months yields
0-1 prospects, 4 months yields 1-2, and 6 months yields 1-3. The search fee is charged
upfront and applies equally to all Scout tiers. Base prices for club-region/other-region
searches are $20,000/$40,000 for 2 months, $35,000/$70,000 for 4 months, and
$50,000/$100,000 for 6 months. Existing economy scaling multiplies these by 35 when
`state.real` is not true and by 1 when it is true; Engineer discounts of 15%/25%/40%
apply after scaling. The UI shows the exact charged cost.

The Scout remains occupied during the selected duration. One report is sent to the
inbox only after that duration completes. Canceling or removing the assignment early
does not refund the fee and produces no report. A completed search that finds no prospects
(possible only for 2-month searches, which yield 0-1) still sends an inbox report saying the
Scout was unable to find any youth prospects; the fee is not refunded. You can assign multiple Scouts to the
same country or region. Reports and Academy players use a complete existing bot profile, including its
main style, plus status, extra styles, and bot name. A requested style may match either
the main or extra style (for example, Anticipate maps to Fury or Ducky profiles). Remove
scouts individually. Prospects have randomly generated esports handles and are 15 years old.
Before enrollment, Tier I reports reveal the base rating within a 15-value range,
Tier II within a 10-value range, and Tier III within a 5-value range. The true rating
and potential sit at a random position inside each reported range (the window is shifted,
not cut, at the 40/69/99 limits), so the middle of a range does not reveal the true value.

Assign one of your hired Staff Rework Scouts to each search. Their actual staff names and
individual tiers are used in assignments and reports. Scouts already assigned to another
Academy search or a normal scouting job cannot be selected. Academy-assigned Scouts are
removed from the normal player-scouting picker until unassigned, and cannot be fired until
their Academy search is removed. Scout tier determines base potential quality odds:
prospects are categorized as Standard (current rating-79), Promising (80-89), or
Prodigy (90-99). In the club's region, Tier I odds are 70%/25%/5%, Tier II odds are
55%/35%/10%, and Tier III odds are 45%/40%/15% for those categories respectively.
Searching another region shifts 5 percentage points from Standard to Prodigy. Scout
tier also retains its existing estimate precision: the reported potential range is at
most 30, 20, or 15 points wide for Tiers I/II/III respectively, subject to the player's
rating and the 99 potential cap. The assigned Scout's Eye for Talent attribute then
shifts those quality odds by 0.5 points per attribute point above the tier's anchor
value (Tier I 3, Tier II 9, Tier III 15), moving them from Standard mostly to Promising
and partly to Prodigy; a Scout without attribute data acts at its tier's anchor.
The Youth Development Coach adds +1/+2/+3 to the prospect's potential after the Scout's
quality roll, and the bonus is
preserved when the player signs. The Engineer discounts Academy prices and rent by
15%/25%/40% at Tiers I/II/III.
Academy rent is charged monthly at 1.5% of the facility's total purchase and upgrade
cost, recorded in the ledger. Staff Rework does not generate monthly expense mail.
Unpaid Academy rent is added to the arrears and the club is warned by inbox mail on each of
the first three consecutive missed months. After three consecutive missed payments the Academy
is suspended: prospects stop developing (the weeks still pass, they are not replayed later),
and new scout searches and upgrades are blocked. Existing reports, enrolled prospects and
loans are not affected and the facility is never lost. Paying the outstanding rent reopens the
Academy; the next monthly charge also clears arrears automatically if the budget covers them.
Staff Rework's Pay now button and the Financial Director's auto-pay settle Academy arrears
together with facility rent.

Specialisations
---------------
At Academy Level 5 the Academy unlocks one specialisation, chosen on the
Squad > Youth Academy screen. At Level 10 the chosen specialisation can be upgraded from
Rank I to Rank II. There is exactly one specialisation per Academy at a time, and fees are
never refunded. Specialisation fees are charged when you choose, switch or upgrade,
use the same real/legacy scaling and Engineer discount as other Academy prices, are shown
in the confirmation prompt, are recorded in the ledger, and do not change the monthly rent
(rent is based on level costs only). Choosing, switching or upgrading is blocked while the
Academy is suspended for unpaid rent.
Switching: a specialised Academy can change to a different specialisation from the
"Change specialisation" panel on the Squad > Youth Academy screen. A switch costs 2,000,000
(base price, before economy scaling; the Engineer discount applies, so 1,700,000 / 1,500,000 /
1,200,000 at Tiers I/II/III on the real economy), is recorded in the ledger, and can be done
once per season: after a switch the option unlocks again when the next season starts. The
new specialisation always starts at Rank I, so ranks bought for the old one are lost; Rank II
must be bought again with the normal upgrade fee at Level 10. The first choice does not
use up the season's switch. Switching away from Residence is blocked while more prospects
are enrolled than the Academy's level alone can hold (free up the places first). Open
Trials allowances belong to the season, not the specialisation, so switching does not
reset a trial already run this season. A club can choose at any time once it has reached Level 5 (a
specialisation chosen for the first time at Level 10 is paid at Rank I and Rank II
separately). Base prices, before scaling and Engineer discounts:
- Training Ground: Rank I 1,500,000 (+4 percentage points weekly growth chance for every
  enrolled prospect); Rank II upgrade +2,500,000 (+8 points in total).
- Performance Lab: Rank I 1,500,000 (+0.05 rating on every successful growth roll);
  Rank II upgrade +2,500,000 (+0.10 in total).
- Second Chance Programme: Rank I 1,500,000 (a failed growth roll has a 25% chance of one
  retry); Rank II upgrade +2,500,000 (50%). This replaces the former built-in retry at
  Levels 9 and 10, which has been removed.
- Residence: Rank I 3,000,000 (+2 Academy places); Rank II upgrade +5,000,000 (+5 places
  in total, so 16 places at Level 10).
- Open Trials: Rank I 500,000; Rank II upgrade +1,000,000. Once per season a free home
  trial can be run from the Academy screen, with an optional playstyle: it needs no Scout
  and immediately sends an inbox report labelled Open Trials with 1-2 prospects at Rank I
  (Tier I scouting odds and estimate ranges) or 2-3 prospects at Rank II (Tier II odds and
  ranges). Rank II also allows one overseas trial per season in a chosen other region, which
  costs the price of a 2-month search in another region (including the different-region
  odds shift). Trials are generated deterministically like normal reports, so reloading a
  save does not reroll them, and the allowance resets each season. Unaccepted trial
  prospects are removed at season rollover like other report prospects.
The Academy level benefits table shows the chosen specialisation's bonus in colour on every
row: (+2) / (+5) beside Youth slots for Residence, (+4%) / (+8%) beside Academy chance / week
for Training Ground, (+0.05) / (+0.10) beside Academy gain / success for Performance Lab, and
an extra Retry chance column (25% / 50%) for Second Chance Programme. Open Trials does not
change the table. The table updates immediately when a specialisation is chosen or upgraded.
If a Youth Development Coach is hired, the table also shows the Coach's Academy bonus on every row in a
separate orange colour, labelled "coach": (+10%)/(+20%)/(+30%) coach beside Academy chance / week and
(+0.25) coach beside Academy gain / success at Tiers I/II/III. These are the ages 15-17 values; the
Coach's bonus falls with prospect age as described below, and a note under the table gives the floors.
Growth specialisations add to the level bonuses and Youth Development Coach bonuses, and
growth chance is capped at 95%. Residence and Open Trials do not affect growth. Saves made
before specialisations existed keep their Academy; clubs at Level 5 or above can choose a
specialisation immediately.

Reports can be filtered by scout and are displayed in a responsive list; the Academy
view scrolls to fit the window. Passing a prospect removes it from the
review list while keeping its passed status in report history. Accepting a report
prospect puts the player in the Academy roster without a club contract or first-team
place. Ratings are shown rounded down, like the rest of the game, and the exact decimal
rating carries over when the player signs. Its exact current rating is revealed there, along with the scout's true potential
range, region, country, and the scout who found it. The user can then sign it to the
normal squad as a sub for 100/week or as a starter for 200/week; both contracts last
two years. The game marks sub signings with its native squad-role setting. Either choice
can be blocked independently when the remaining wage budget is too low, or the player
can be removed to free the Academy place. The Academy roster heading
shows only currently enrolled youth players against the facility's capacity. Reports and
prospects are generated deterministically from the assignment and report month, so
advancing or loading a save does not reroll a report.
At season rollover, report prospects that were not accepted into the Academy roster
are removed from report history. Enrolled Academy players and already-promoted players
remain in their original reports.
Enrolled Academy players receive weekly development rolls whether or not a Youth
Development Coach is hired. The Academy's level-based chance and rating gain are added
to the Coach's contribution when one is hired. Coach chance contributions at ages 15-17
are 10%/20%/30% for Tiers I/II/III; they decrease by 5 percentage points at each age
band (18-20, 21-23, etc.) to floors of 5%/10%/15%. The Coach adds +0.25 rating per
successful roll at ages 15-17, decreasing by +0.05 each age band to a +0.05 floor.
Academy-level bonuses remain flat with age. The Coach's Teaching attribute scales
these chance contributions by +3% per point above the tier's anchor value (Tier I 3,
Tier II 9, Tier III 15); the +0.25 rating gain per success is not scaled. A Coach
without attribute data acts at the tier's anchor.

After each successful roll, that prospect rolls again for the same week. A failed roll
ends that prospect's development for the week unless the Second Chance Programme
specialisation triggers one retry (25% at Rank I, 50% at Rank II); a successful retry
resumes the normal repeat-roll sequence, and a failed retry ends the week. Growth cannot
exceed potential and stops once a player receives a normal-squad contract. A monthly inbox report shows
the player's age, starting and current ratings to two decimals, rating gained, and
successful roll count. After a player signs a two-year main-squad contract, they are
removed from future Academy development reports.
The roster also provides a history of recent monthly starting ratings, current ratings,
gains, and successful rolls. Academy prospects also age by one year when a new
season starts;
players signed into the main squad continue to age through the game's normal season
rollover.

After a prospect has entered the Academy roster, sign it into the club roster as a sub
(100/week) or starter (200/week) on a two-year contract. Before signing, a roster
player can be renamed with the Rename button; names are trimmed and limited to 2-24
characters, and the new name is used on the first-team contract and in the original
scout report. The game applies its native sub
role when selected; a starter signing clears that role. The player leaves the Academy
roster and the Academy place is freed, and the player's current Academy age is preserved on promotion. The game's
seven-player club roster limit applies to the final first-team contract. Once a signed
Academy player renews their main-squad contract, they are reclassified as a non-youth
player, removed from Youth Academy loan eligibility, and can use Staff Rework's non-youth
loan flow if they have more than one contract season remaining.
Scouting assignments can be changed or removed from Squad > Youth Academy.

With a Staff Rework Loan Manager hired, signed Youth Academy players can be listed for
loan from the Squad tab or Transfers > Youth Loans. Removing a player from the list also
withdraws their offer; listing them again in the same window brings the same offer back. Listed players can be removed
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
manager, and enable Youth Academy with its required Staff Rework addon for a career.
Club Business is optional.