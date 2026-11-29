Staff Rework
============

For manager careers in RL Career Hub 0.2.0-beta.35.

The add-on provides seven roles, each with three tiers: Scout, Mental Coach,
Media Trainer, Assistant Coach, Engineer, Physiotherapist, and Youth
Development Coach. It adds tiered hiring costs and wages, scouting upgrades,
training bonuses and optional Auto-Train, sponsor/follower bonuses, facility
discounts, monthly rent with arrears and a three-missed-payment eviction rule
(followed by a 180-day facility ban),
and staff management in a new Staff tab.

The add-on conflicts with rlc-staff, scout-levels, training-coach, and
media-warning. Staff Rework displays facility rent on facility cards and
applies the Engineer's upkeep discount. It does not generate monthly expense
mail; staff and facility costs remain recorded in the ledger. Club Business
works with Staff Rework: the Engineer discounts purchases and the Media Trainer
boosts revenue, even when using the unmodified default Club Business add-on.

Staff records remain in state.staff for compatibility with the game's staff
and scouting systems. Add-on settings are stored in the manager's own save
namespace. A legacy cpStaff settings object is read once when the add-on first
initializes; the original save data is not deleted. If a save carries the
legacy Career+ autoTrain flag, it is turned off so Auto-Train is controlled by
the Tier III Assistant Coach instead of running twice.
Finance bill rows identify each hired staff member by their Staff Rework role
and tier.

Names may be entered when hiring. This independent implementation does not
bundle Career+'s coach database or its original source files.

