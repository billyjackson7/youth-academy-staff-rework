Staff Rework
============

For manager careers in RL Career Hub 0.2.0-beta.35.

The add-on provides eight roles, each with three tiers: Scout, Mental Coach,
Media Trainer, Assistant Coach, Engineer, Physiotherapist, Youth Development
Coach, and Playstyle Coach. It adds tiered hiring costs and wages, scouting
upgrades, training bonuses and optional Auto-Train, sponsor/follower bonuses,
facility discounts, monthly rent with arrears and a three-missed-payment
eviction rule (followed by a 180-day facility ban), and staff management in a
new Staff tab.

The add-on conflicts with rlc-staff, scout-levels, training-coach,
media-warning, modifier-club, and modifier-club-engine. Staff Rework displays
facility rent on facility cards and applies the Engineer's upkeep discount. It
does not generate monthly expense mail; staff and facility costs remain
recorded in the ledger. Club Business works with Staff Rework: the Engineer
discounts facility purchases and upkeep, including Youth Academy construction
and upgrades, while the Media Trainer boosts revenue.

Staff records remain in state.staff for compatibility with the game's staff
and scouting systems. Add-on settings are stored in the manager's own save
namespace. A legacy cpStaff settings object is read once when the add-on first
initializes; the original save data is not deleted. If a save carries the
legacy Career+ autoTrain flag, it is turned off so Auto-Train is controlled by
the Tier III Assistant Coach instead of running twice.
Finance bill rows identify each hired staff member by their Staff Rework role
and tier. The Staff tab shows each hired member's current tier effect beside
their weekly wage; the tier selector labels the effect of the selected tier.

The Youth Development Coach raises young players' effective potential and
reduces age-related rating decline. When the Youth Academy add-on is enabled,
the Coach also develops prospects on the Academy roster with a weekly chance
to improve their base rating: Tier I has a 10% chance to add 0.5, Tier II a 20%
chance to add 0.5, and Tier III a 30% chance to add 0.5. Gains stop at the prospect's
potential. These weekly gains apply
only while prospects remain in the Academy roster; they stop after a prospect
signs a first-team contract. Academy ratings are displayed as whole numbers,
and a monthly Youth Academy inbox report summarizes each prospect's gains.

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
are not eligible.

Names may be entered when hiring. This independent implementation does not
bundle Career+'s coach database or its original source files.

