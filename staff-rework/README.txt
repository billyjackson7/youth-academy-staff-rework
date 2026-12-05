Staff Rework
============

For manager careers in RL Career Hub 0.2.0-beta.35.

The add-on provides ten roles, each with three tiers: Scout, Mental Coach,
Media Trainer, Assistant Coach, Engineer, Physiotherapist, Youth Development
Coach, Playstyle Coach, Loan Manager, and Financial Director. It adds tiered hiring costs and wages, scouting
upgrades, training bonuses and optional Auto-Train, sponsor/follower bonuses,
facility discounts, monthly rent with arrears and a three-missed-payment
eviction rule (followed by a 180-day facility ban), and staff management in a
new Staff tab. HQ facility levels unlock higher staff tiers on a role-specific
basis; the Engineer is exempt so Tier III can be hired early to reduce facility
costs. The Financial Director is also available without an HQ unlock.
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
and tier. The Staff tab shows each hired member's current tier effect beside
their weekly wage; the tier selector labels the effect of the selected tier.
The Notifications Staff Reports filter can narrow reports by source: Scout,
Media Trainer, Youth Development Coach, Playstyle Coach, Loan Manager, or
Financial Director.
"All Staff Reports" shows every categorized report. The blocked-offer
notification setting is available only while automatic acceptance or manual
recommendation mode is enabled.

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

Assistant Coach: Reduces the training cooldown by 1/2/3 days and increases
training gains by 5%/10%/15% at Tiers I/II/III. Every tier unlocks Auto-Train.
At Tier I, Auto-Train runs only sessions the manager manually filled; it does
not fill empty slots. Tier I keeps Auto-Fill, skip-ceiling, and slot-selection
preferences locked; Tier II unlocks Auto-Fill and skip-ceiling; Tier III
unlocks all slot-selection strategies as well.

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
of rating lost by players aged 24 or older. In Youth Academy at age 15,
prospects get a 25%/35%/45% chance per roll to gain +0.25 rating each week.
After each season they age in the Academy, both gain and chance decrease by
0.05, down to +0.05 and chance floors of 5%/10%/15% by tier. Rolls repeat for
that prospect in the same week until one fails; growth is capped at potential.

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
reduces age-related rating decline. When the Youth Academy add-on is enabled,
the Coach also develops prospects on the Academy roster. At age 15, Tiers I/II/III
have a 25%/35%/45% chance per roll to add +0.25 rating each week. Each season the
prospect ages in the Academy reduces the gain and chance by 0.05, down to +0.05
and chance floors of 5%/10%/15% by tier. Rolls repeat after each success until one
fails, and gains stop at the prospect's potential. Weekly gains apply only while
prospects remain in the Academy roster; they stop after a prospect signs a first-team
contract. Monthly Youth Academy inbox reports show age, decimal rating progress, and
successful roll counts.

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

Financial Preferences are unlocked while a Financial Director is employed.
Auto-manage Finances is optional and off by default. The "Correct payroll
shortfalls only" policy changes the budget split only when the wage allocation
cannot cover the verified full weekly payroll; it does not move surplus wages
into transfers. "Keep payroll covered; move excess wage allowance to transfers"
sets the wage allocation to the minimum rounded amount that covers the verified
weekly payroll and moves the rest to transfers. Both policies refuse to apply
an unverified or unsafe split, do not run for Orgless clubs, and preserve manual
slider changes until a later supported finance event or explicit preference
change calls for recalculation. If the required split cannot be applied, the
game's existing allocation is left unchanged and the failure is logged.

Monthly expense reports are optional and off by default. They summarize
transactions recorded while the preference is enabled, show player/staff/creator
weekly payroll at month end (not total wages paid during the month), and compare
transfer-allocation movement against recorded transactions. The game does not
provide a complete total of wages paid or expose a separate bank balance, so
reports are not a complete monthly cash statement. Youth Academy
construction, upgrades, scout searches, and rent are included when Youth
Academy is enabled.

Names may be entered when hiring. This independent implementation does not
bundle Career+'s coach database or its original source files.

