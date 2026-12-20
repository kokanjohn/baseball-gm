/**
 * data/cards-backfire.js — r397 §122.295 when a yes goes wrong. The plan the user approved (Dec 15): an answer that
 * lifts the crowd can backfire; some messages hint at the risk, some don't, and a message always says what happened.
 *
 * Each entry is a follow-up (FOLLOWUP_POOL's shape, spread into it in cards-pool.js) to the message named in `type`,
 * sent by that message's `_followup` ({ on, chance, delayMin, delayMax, backfire: true }) when the roll goes wrong.
 * r404 §122.302 a result is a decision (§122.228): the result lands whichever answer, and the GM chooses the response
 * (ANSWERS). Those without answers yet are still notices (Understood).
 * r401 §122.299 luck: a message whose entries carry odds (`p`) can go wrong (`_backfire`) or better than expected
 * (`_goodLuck`); what's left of the odds, nothing comes of it. How it went is remembered for the next time it comes.
 * The words name no one: the follow-up's tokens aren't the original's, so it never names a player or an outlet.
 */

// ── r404 §122.302 a result is a decision (§122.228): how the GM responds. The result lands whichever; the first answer
// costs something and wins some of it back (or builds on it), the second is free (letting it pass, or Thank You), and
// it's what a lapsed message takes. Keyed by the notice's id.
const THANKS = { label: ['Thank You'], thanks: true, msg: ['Thanked.', 'A thank-you went back.'] };
const XS = 'misc_cost_xs';
const ANSWERS = {
  // the press (r397)
  ag_media_win_bf: { yes: { label: ['Put Out the Full Quote and Thank the Fans', 'A Statement and a Fan Thank-You'], cost: XS, fx: { atmo: 1 }, msg: ['The full quote is out, with a thank-you to the fans.', 'Statement out. It took some of the sting away.'] },
    no: { label: ['Let It Blow Over', 'Ride It Out'], msg: ['We\'ll let it blow over.', 'Riding it out.'] } },
  ag_road_media_bf: { yes: { label: ['Clarify It on the Home Broadcast', 'Have It Cleared Up at Home'], fx: { atmo: 1, morale: -1 }, msg: ['Cleared up on the home broadcast. Not everyone in the room liked being asked.', 'Clarified at home.'] },
    no: { label: ['Let It Go', 'Leave It Alone'], msg: ['We\'re letting it go.', 'Left alone.'] } },
  ag_spring_radio_bf: { yes: { label: ['Take the Players Who Were Named to Dinner', 'Dinner With the Players Named'], cost: XS, fx: { morale: 1 }, msg: ['Dinner with the players named, and an apology from the front office.', 'Dinner, and an apology.'] },
    no: { label: ['Let Camp Move On', 'Leave It'], msg: ['Camp will move on.', 'Left it.'] } },
  ag_spring_star_bf: { yes: { label: ['Ask the Paper to Run the Full Transcript', 'Get the Full Interview Out'], cost: XS, fx: { atmo: 1 }, msg: ['The full transcript ran. It reads better in context.', 'The whole interview is out now.'] },
    no: { label: ['Let It Run Its Course', 'Leave the Story Alone'], msg: ['It\'ll run its course.', 'Leaving it alone.'] } },
  tier_media_feature_bf: { yes: { label: ['Ask the Outlet to Cut the Clip', 'Push Back on the Clip'], cost: XS, fx: { morale: 1, atmo: 1 }, msg: ['They trimmed the clip after our call. The players noticed we tried.', 'The clip came down a notch.'] },
    no: { label: ['Let the Feature Stand', 'Leave It As It Ran'], msg: ['The feature stands as it ran.', 'Left as it ran.'] } },
  wt_studio_bf: { yes: { label: ['Call Their GM to Clear the Air', 'A Call to Smooth It Over'], fx: { atmo: 1, ownerTrust: -1 }, msg: ['The call cleared the air. The owner wondered why it was needed.', 'Smoothed over.'] },
    no: { label: ['Let It Pass', 'Say Nothing More'], msg: ['We\'ll let it pass.', 'Nothing more said.'] } },
  od_sth_town_hall_bf: { yes: { label: ['Call the Holders Who Walked Out', 'Reach Out to Them One by One'], cost: XS, fx: { atmo: 1 }, msg: ['We called them, with tickets for a game. Most took the call well.', 'Calls made.'] },
    no: { label: ['Let It Settle', 'Give It Time'], msg: ['We\'ll let it settle.', 'Giving it time.'] } },
  pg30_anthem_bf: { yes: { label: ['Invite the Singer Back on a Better Night', 'Give Them Another Chance'], cost: XS, fx: { atmo: 1 }, msg: ['The singer is coming back, and the crowd likes a comeback.', 'Invited back.'] },
    no: { label: ['Move On', 'Leave It Behind'], msg: ['Moving on.', 'Left behind.'] } },
  lv_fan_on_field_bf: { yes: { label: ['Reduce It to a One-Season Ban', 'Ease the Ban'], fx: { atmo: 1, ownerTrust: -1 }, msg: ['A season, not a lifetime. The story cooled; the owner wanted a harder line.', 'Ban eased.'] },
    no: { label: ['Stand by the Ban', 'Keep the Ban'], msg: ['The ban stands.', 'Kept.'] } },

  // community and fans (r401)
  fr1_bad: { yes: { label: ['Thank the Volunteers With Tickets', 'Tickets for the Boosters Who Worked It'], cost: XS, fx: { atmo: 1 }, msg: ['The volunteers got tickets and a thank-you.', 'Tickets sent.'] },
    no: { label: ['Let It Go', 'Chalk It Up'], msg: ['Chalked up.', 'Let go.'] } },
  fr1_good: { yes: { label: ['Give the Boosters a Night at the Park', 'Host the Boosters at a Game'], cost: XS, fx: { atmo: 1 }, msg: ['The boosters get a night at the park.', 'Hosted.'] }, no: THANKS },
  fr2_bad: { yes: { label: ['Host the Organizers at a Game', 'Bring the Organizers Out to the Park'], cost: XS, fx: { atmo: 1 }, msg: ['The organizers will be our guests.', 'Invited out.'] },
    no: { label: ['Let It Pass', 'Leave It'], msg: ['We\'ll let it pass.', 'Left it.'] } },
  fr2_good: { yes: { label: ['Host the Alumni at a Game', 'An Alumni Night at the Park'], cost: XS, fx: { atmo: 1 }, msg: ['The alumni get a night at the park.', 'Alumni night set.'] }, no: THANKS },
  fr3_bad: { yes: { label: ['Call the Family and Add Coaches', 'Reach Out, and More Coaches'], cost: XS, fx: { atmo: 1 }, msg: ['We called the family, and the camp gets more coaches.', 'Done.'] },
    no: { label: ['Let the Boosters Handle It', 'Leave It to the Boosters'], msg: ['The boosters will handle it.', 'Left to the boosters.'] } },
  fr3_good: { yes: { label: ['Fund Scholarships for the Youth Camp', 'Pay for Kids Who Couldn\'t Afford It'], cost: XS, fx: { atmo: 1 }, msg: ['The club funded scholarships for the youth camp.', 'Scholarships funded.'] }, no: THANKS },
  ag_charity_visit_bad: { yes: { label: ['Send That Player Back on Their Own Time', 'A Second Visit From That Player'], fx: { atmo: 1, morale: -1 }, msg: ['They\'ll go back. Not thrilled about it.', 'A second visit is set.'] },
    no: { label: ['Let It Pass', 'Leave It'], msg: ['We\'ll let it pass.', 'Left it.'] } },
  ag_charity_visit_good: { yes: { label: ['Make It a Regular Visit', 'Go Back Every Month'], cost: XS, fx: { atmo: 1 }, msg: ['A regular visit, then.', 'Monthly, from now on.'] }, no: THANKS },
  od4_bad: { yes: { label: ['Send the Hosts a Signed Bat and an Apology', 'An Apology and Something Signed'], cost: XS, fx: { atmo: 1 }, msg: ['A signed bat and an apology went over.', 'Sent.'] },
    no: { label: ['Let It Go', 'Leave It'], msg: ['Let go.', 'Left it.'] } },
  od4_good: { yes: { label: ['Run It on Our Channels', 'Share the Story Everywhere'], cost: XS, fx: { atmo: 1 }, msg: ['It\'s on all our channels.', 'Shared.'] }, no: THANKS },
  wt_caravan_bad: { yes: { label: ['Send Tickets to the Towns We Missed', 'Make It Up to the Missed Towns'], cost: XS, fx: { atmo: 1 }, msg: ['The towns we missed get tickets.', 'Made up to them.'] },
    no: { label: ['Let It Go', 'Leave It'], msg: ['Let go.', 'Left it.'] } },
  wt_caravan_good: { yes: { label: ['Send Pocket Schedules to Every Town', 'Mail Every Town a Schedule and a Thank-You'], cost: XS, fx: { atmo: 1 }, msg: ['Every caravan town got a schedule and a thank-you.', 'Mailed.'] }, no: THANKS },
  city_street_closure_bad: { yes: { label: ['Pay the District\'s Cleanup and Security Bill', 'Cover the District\'s Costs'], cost: XS, fx: { atmo: 1 }, msg: ['The club covered the district\'s bill.', 'Covered.'] },
    no: { label: ['Leave It to the District', 'The District\'s Call'], msg: ['It\'s the district\'s to handle.', 'Left to them.'] } },
  city_street_closure_good: { yes: { label: ['Thank the Shops With a Club Night', 'A Night at the Park for the Street\'s Shops'], cost: XS, fx: { atmo: 1 }, msg: ['The shops on the street get a night at the park.', 'Hosted.'] }, no: THANKS },
  city_chamber_lunch_bad: { yes: { label: ['Send the Members Tickets and a Note', 'A Note and Tickets for the Chamber'], cost: XS, fx: { ownerTrust: 1 }, msg: ['The members got tickets and a note from the club.', 'Sent.'] },
    no: { label: ['Let It Go', 'Leave It'], msg: ['Let go.', 'Left it.'] } },
  city_chamber_lunch_good: { yes: { label: ['Bring the New Sponsor to a Game', 'Host the Sponsor in a Suite'], cost: XS, fx: { ownerTrust: 1 }, msg: ['The new sponsor gets a suite night. The owner liked that.', 'Hosted.'] }, no: THANKS },
  city_budget_hearing_bad: { yes: { label: ['Send the Council a Lease Proposal', 'Answer the Lease Questions in Writing'], cost: XS, fx: { ownerTrust: 1 }, msg: ['A written answer on the lease went to the council.', 'Proposal sent.'] },
    no: { label: ['Let It Lie', 'Leave It'], msg: ['We\'ll let it lie.', 'Left it.'] } },
  city_budget_hearing_good: { yes: { label: ['Thank the Council in Public', 'A Public Thank-You to the Council'], cost: XS, fx: { atmo: 1 }, msg: ['A public thank-you went out.', 'Thanked in public.'] }, no: THANKS },
  ag_spring_fence_bad: { yes: { label: ['Invite the Kids Back for a Signing', 'A Signing Just for Kids'], cost: XS, fx: { atmo: 1 }, msg: ['A kids-only signing is set.', 'Invited back.'] },
    no: { label: ['Let It Pass', 'Leave It'], msg: ['We\'ll let it pass.', 'Left it.'] } },
  ag_spring_fence_good: { yes: { label: ['Send the Family Tickets', 'Tickets for That Family'], cost: XS, fx: { atmo: 1 }, msg: ['The family gets tickets.', 'Sent.'] }, no: THANKS },
  city_holiday_drive_good: { yes: { label: ['Match the Drive With a Donation', 'Add a Club Donation'], cost: XS, fx: { atmo: 1 }, msg: ['The club matched the drive.', 'Donation made.'] }, no: THANKS },
  // comfort events and promotions (r402) — r405 §122.303
  f2_bad: { yes: { label: ['Comp the Fans Who Were There', 'Tickets for Everyone Who Sat Through It'], cost: XS, fx: { atmo: 1 }, msg: ['Everyone at that game gets a ticket back.', 'Comped.'] },
    no: { label: ['An Apology on the PA', 'Apologize at the Next Game'], msg: ['An apology on the PA.', 'Apologized.'] } },
  f2_good: { yes: { label: ['Add a Pregame Show on the New Board', 'Build a Pregame Show Around It'], cost: XS, fx: { atmo: 1 }, msg: ['The board gets a pregame show.', 'Show added.'] }, no: THANKS },
  sp4_bad: { yes: { label: ['Pay for a Full Food-Safety Audit', 'Bring In Our Own Inspector'], cost: XS, fx: { atmo: 1 }, msg: ['Our own inspector went through every stand. Fans heard about it.', 'Audited.'] },
    no: { label: ['Leave It to the Vendor', 'The Vendor\'s Problem'], msg: ['The vendor will fix it.', 'Left to them.'] } },
  sp4_good: { yes: { label: ['Give the Vendor a Second Stand', 'Open Another Stand for Them'], cost: XS, fx: { atmo: 1 }, msg: ['A second stand opens on the upper deck.', 'Second stand open.'] }, no: THANKS },
  ag_gk_logo_bad: { yes: { label: ['Repaint It With a Sealant Coat', 'Redo It Properly'], cost: XS, fx: { atmo: 1 }, msg: ['Repainted and sealed.', 'Redone.'] },
    no: { label: ['Leave the Touch-Up As Is', 'It\'ll Do'], msg: ['The touch-up stays.', 'It\'ll do.'] } },
  ag_gk_logo_good: { yes: { label: ['Put the Logo on a Shirt', 'Sell It at the Team Store'], cost: XS, fx: { atmo: 1 }, msg: ['The logo is on a shirt now.', 'In the store.'] }, no: THANKS },
  ag_tc_trip_bad: { yes: { label: ['Buy the Players Dinner on the Road', 'Dinner for the Room, on the Club'], cost: XS, fx: { morale: 1 }, msg: ['Dinner on the club, and a word that the trip stays the trip.', 'Dinner bought.'] },
    no: { label: ['Let the Room Get Over It', 'Leave It'], msg: ['They\'ll get over it.', 'Left it.'] } },
  ag_tc_trip_good: { yes: { label: ['Treat the Radio Crew to Dinner', 'A Thank-You Dinner for the Broadcasters'], cost: XS, fx: { atmo: 1 }, msg: ['The radio crew got a dinner on the club.', 'Treated.'] }, no: THANKS },
  ag_family_trip_bad: { yes: { label: ['Hire Sitters for the Rest of the Trip', 'Childcare for the Rest of the Trip'], cost: XS, fx: { morale: 1 }, msg: ['Sitters for the rest of the trip. The players can focus.', 'Hired.'] },
    no: { label: ['Let It Play Out', 'Leave It'], msg: ['It\'ll play out.', 'Left it.'] } },
  ag_family_trip_good: { yes: { label: ['Pay for a Families\' Dinner on the Road', 'A Dinner for the Families, on the Club'], cost: XS, fx: { morale: 1 }, msg: ['The families got a dinner on the club.', 'Done.'] }, no: THANKS },
  ill5b_bad: { yes: { label: ['Lean Into It: a Blooper Night', 'Make the Tumble a Bit'], cost: XS, fx: { atmo: 1 }, msg: ['We turned the tumble into a bit. The crowd played along.', 'Leaned in.'] },
    no: { label: ['Let the Clip Die Down', 'Leave It'], msg: ['It\'ll die down.', 'Left it.'] } },
  ill5b_good: { yes: { label: ['Book the Stand-In for a Few More Games', 'Keep the Stand-In Around a While'], cost: XS, fx: { atmo: 1 }, msg: ['The stand-in is booked for a few more games.', 'Booked.'] }, no: THANKS },
  ill5c_bad: { yes: { label: ['Bring Our Announcer Back With a Bonus', 'Get Our Announcer Back Early'], cost: XS, fx: { morale: 1 }, msg: ['Our announcer is back early, with a bonus for it.', 'Back early.'] },
    no: { label: ['Let It Pass', 'Leave It'], msg: ['We\'ll let it pass.', 'Left it.'] } },
  ill5c_good: { yes: { label: ['Book the Fill-In for a Theme Night', 'Give the Fill-In a Night of Their Own'], cost: XS, fx: { atmo: 1 }, msg: ['The fill-in gets a theme night.', 'Booked.'] }, no: THANKS },
  ill5a_bad: { yes: { label: ['Bring the Consultant Back to Fix It Our Way', 'Have the Consultant Redo the Mound'], cost: XS, fx: { morale: 1 }, msg: ['The mound is back the way our pitchers like it.', 'Redone.'] },
    no: { label: ['Let Our Crew Reset It', 'Our Crew Will Handle It'], msg: ['Our crew will reset it.', 'Left to the crew.'] } },
  ill5a_good: { yes: { label: ['Keep the Consultant On for a Week', 'A Week More of the Consultant'], cost: XS, fx: { morale: 1 }, msg: ['The consultant stays a week.', 'Kept on.'] }, no: THANKS },
  sp6_bad: { yes: { label: ['Rush a Corrected Batch', 'Pay to Fix It Now'], cost: XS, fx: { atmo: 1 }, msg: ['A corrected batch is rushed.', 'Fixed.'] },
    no: { label: ['Pull That Jersey From Use', 'Shelve the Misprint'], msg: ['That jersey is out of rotation.', 'Shelved.'] } },

  // the clubhouse (r403): the GM's levers only (money, staff, the press); the room itself is the manager's (§122.214)
  x1_bad: { yes: { label: ['Pay for a Team Dinner to Clear the Air', 'A Dinner on the Club'], cost: XS, fx: { morale: 1 }, msg: ['Dinner on the club. It helped.', 'Dinner bought.'] },
    no: { label: ['Leave It to the Manager', 'The Manager\'s to Handle'], msg: ['The manager has it.', 'Left to the manager.'] } },
  x1_good: { yes: { label: ['Frame the Outing Photo for the Clubhouse', 'Hang the Team Photo'], cost: XS, fx: { morale: 1 }, msg: ['The photo is up in the clubhouse.', 'Framed.'] }, no: THANKS },
  ag_comeback_bad: { yes: { label: ['Donate to a Local Cause in the Team\'s Name', 'A Donation to Change the Story'], cost: XS, fx: { atmo: 1 }, msg: ['A donation in the team\'s name changed the story.', 'Donated.'] },
    no: { label: ['Let It Blow Over', 'Leave It'], msg: ['It\'ll blow over.', 'Left it.'] } },
  ag_comeback_good: { yes: { label: ['Pick Up the Staff\'s Tab Too', 'Treat the Coaches as Well'], cost: XS, fx: { morale: 1 }, msg: ['The staff\'s tab is on the club too.', 'Treated.'] }, no: { ...THANKS, thanks: { staff: 'manager' } } },
  wt_mentor_bad: { yes: { label: ['Pay for a Sports Psychologist to Visit', 'Bring In Someone to Help Them Talk'], cost: XS, fx: { morale: 1 }, msg: ['Someone is going out to help them talk it through.', 'Arranged.'] },
    no: { label: ['Leave It to the Manager', 'The Manager\'s to Handle'], msg: ['The manager has it.', 'Left to the manager.'] } },
  wt_mentor_good: { yes: { label: ['Cover the Veteran\'s Costs as a Thank-You', 'Pay the Veteran\'s Expenses'], cost: XS, fx: { morale: 1 }, msg: ['The veteran\'s costs are covered, with thanks.', 'Covered.'] }, no: { ...THANKS, thanks: { staff: 'manager' } } },
  wt_minicamp_bad: { yes: { label: ['Bring In a Former Player to Help', 'A Familiar Face for the Young Players'], cost: XS, fx: { morale: 1 }, msg: ['A former player is coming in to help.', 'Arranged.'] },
    no: { label: ['Let the Staff Work Through It', 'Leave It to the Staff'], msg: ['The staff will work through it.', 'Left to the staff.'] } },
  wt_minicamp_good: { yes: { label: ['Send Each Player Home With a Training Plan', 'Training Plans for Every Young Player'], cost: XS, fx: { morale: 1 }, msg: ['Every young player went home with a plan.', 'Sent.'] }, no: THANKS },
  o3_bad: { yes: { label: ['Have the Club Issue an Apology', 'A Statement From the Club'], cost: XS, fx: { atmo: 1 }, msg: ['The club put out an apology.', 'Statement out.'] },
    no: { label: ['Let It Fade', 'Leave It'], msg: ['It\'ll fade.', 'Left it.'] } },
  o3_good: { yes: { label: ['Frame the Night\'s Photo for the Owner\'s Box', 'A Keepsake for the Owner'], cost: XS, fx: { ownerTrust: 1 }, msg: ['The owner has the night on the wall.', 'Framed.'] }, no: THANKS },
  c2_bad: { yes: { label: ['Pay to End the Consulting Early', 'Buy Out the Rest of It'], cost: XS, fx: { morale: 1 }, msg: ['The consulting ended early. The coaches exhaled.', 'Ended.'] },
    no: { label: ['Let Them Work It Out', 'Give It Time'], msg: ['They\'ll work it out.', 'Giving it time.'] } },
  c2_good: { yes: { label: ['Extend the Consultant\'s Contract', 'Keep the Consultant On'], cost: XS, fx: { morale: 1 }, msg: ['The consultant stays on.', 'Extended.'] }, no: THANKS },
  c4_bad: { yes: { label: ['Bring Back the Old Bullpen Catcher Part-Time', 'Pay the Old One to Help Out'], cost: XS, fx: { morale: 1 }, msg: ['The old bullpen catcher is back part-time, and the relievers are easier.', 'Both on hand.'] },
    no: { label: ['Give It Time', 'Let It Settle'], msg: ['Giving it time.', 'It\'ll settle.'] } },
  c4_good: { yes: { label: ['Give the Bullpen Catcher a Bonus', 'A Bonus for the New Hire'], cost: XS, fx: { morale: 1 }, msg: ['A bonus for the bullpen catcher.', 'Paid.'] }, no: { ...THANKS, thanks: { staff: 'manager' } } },
  pg_locker_room_bad: { yes: { label: ['Buy the Clubhouse Lunch', 'Lunch for the Room, on the Club'], cost: XS, fx: { morale: 1 }, msg: ['Lunch for the room. No speech this time.', 'Lunch bought.'] },
    no: { label: ['Leave Them Be', 'Let It Pass'], msg: ['We\'ll leave them be.', 'Let it pass.'] } },
  pg_locker_room_good: { yes: { label: ['Put the Line on the Clubhouse Wall', 'Paint It Over the Door'], cost: XS, fx: { morale: 1 }, msg: ['The line is on the clubhouse wall now.', 'Painted.'] }, no: { ...THANKS, thanks: { staff: 'manager' } } },
  wtn_checkin_bad: { yes: { label: ['Fly Out to See the Player', 'Make It Right in Person'], cost: XS, fx: { morale: 1 }, msg: ['A visit in person smoothed it over.', 'Visited.'] },
    no: { label: ['Leave It to the Manager', 'The Manager\'s to Handle'], msg: ['The manager has it.', 'Left to the manager.'] } },
  wtn_checkin_good: { yes: { label: ['Send the Player a Signed Note and a Gift', 'A Gift and a Note'], cost: XS, fx: { morale: 1 }, msg: ['A note and a gift went out.', 'Sent.'] }, no: { ...THANKS, thanks: { staff: 'manager' } } },
  // outside partners (r407 §122.305): decisions from the start
  // r426 §122.324 the jerseys are ours already: giving them away costs nothing but the sales; selling them off brings a little
  ms_1_bad: { yes: { label: ['Donate the Extra Stock to Youth Leagues', 'Give the Leftovers to the Youth Leagues'], fx: { atmo: 1 }, msg: ['The extra jerseys went to the youth leagues.', 'Donated.'] },
    no: { label: ['Sell Them Off at a Discount', 'A Clearance Sale'], fx: { funds: 10 }, msg: ['They went at a discount; a little back, and the storeroom is clear.', 'Cleared at a discount.'] } },
  ms_1_good: { yes: { label: ['Approve a Second Run', 'Order More'], cost: XS, fx: { funds: 20 }, msg: ['A second run is in the store.', 'Ordered.'] }, no: THANKS },
  ad4_bad: { yes: { label: ['Pull the Logo Early', 'Take the Logo Off the Helmets'], fx: { atmo: 1, funds: -20 }, msg: ['The logo is off. We gave back part of the fee.', 'Pulled.'] },
    no: { label: ['Keep the Logo On', 'Honor the Deal'], msg: ['The deal stands.', 'Kept.'] } },
  ad4_good: { yes: { label: ['Supply Players for the Shoot', 'Send a Few Players to the Shoot'], fx: { funds: 20, morale: -1 }, msg: ['A few players did the shoot. It paid; they gave up an off day.', 'Done.'] }, no: THANKS },
  fn4_bad: { yes: { label: ['Thank the City in Public for the Grant', 'A Public Thank-You to the City'], cost: XS, fx: { ownerTrust: 1 }, msg: ['A public thank-you went out. The owner liked that we kept face.', 'Thanked.'] },
    no: { label: ['Move On', 'Leave It'], msg: ['Moving on.', 'Left it.'] } },
  fn4_good: { yes: { label: ['Send the Kids Tickets to a Game', 'Tickets for Every Kid Who Came'], cost: XS, fx: { atmo: 1 }, msg: ['Every kid from the field day gets a ticket.', 'Sent.'] }, no: THANKS },
  ag_promo_night_bad: { yes: { label: ['Mail Giveaways to Everyone Who Missed Out', 'Send the Rest by Mail'], cost: XS, fx: { atmo: 1 }, msg: ['Everyone who missed out gets one in the mail.', 'Mailed.'] },
    no: { label: ['Apologize at the Gates', 'An Apology on the Board'], msg: ['An apology at the gates.', 'Apologized.'] } },
  ag_promo_night_good: { yes: { label: ['Put the Giveaway in the Team Store', 'Sell It at the Store'], cost: XS, fx: { funds: 15 }, msg: ['It\'s in the team store now.', 'In the store.'] }, no: THANKS },
  ag_big_night_bad: { yes: { label: ['Reprint Them Right Away', 'Fix the Shirts Now'], cost: XS, fx: { atmo: 1 }, msg: ['The corrected shirts are printing.', 'Reprinted.'] },
    no: { label: ['Sell the Misprints as Collectibles', 'Call Them Collector\'s Items'], fx: { funds: 5 }, msg: ['The misprints sold as collector\'s items. Some fans laughed; some didn\'t.', 'Sold as they are.'] } },
  ag_big_night_good: { yes: { label: ['Print a Second Design', 'Add Another Shirt'], cost: XS, fx: { funds: 15 }, msg: ['A second design is in the store.', 'Printed.'] }, no: THANKS },
  wt_uniform_bad: { yes: { label: ['Let the Fans Vote on Changes', 'Put Tweaks to a Fan Vote'], cost: XS, fx: { atmo: 1 }, msg: ['The fans will vote on the tweaks.', 'Vote set.'] },
    no: { label: ['Keep the Design', 'Stand by It'], msg: ['The design stays.', 'Kept.'] } },
  wt_uniform_good: { yes: { label: ['Add a Matching Cap to the Store', 'A Friday-Night Cap'], cost: XS, fx: { funds: 15 }, msg: ['A matching cap is in the store.', 'Added.'] }, no: THANKS },
  od_charity_golf_bad: { yes: { label: ['Send the Sponsor a Signed Apology', 'An Apology and Something Signed'], cost: XS, fx: { ownerTrust: 1 }, msg: ['The sponsor got an apology and a signed ball.', 'Sent.'] },
    no: { label: ['Let It Pass', 'Leave It'], msg: ['We\'ll let it pass.', 'Left it.'] } },
  od_charity_golf_good: { yes: { label: ['Host the Sponsor in a Suite', 'A Suite Night for the Sponsor'], cost: XS, fx: { ownerTrust: 1 }, msg: ['The sponsor gets a suite night.', 'Hosted.'] }, no: THANKS },
  od_open_house_bad: { yes: { label: ['Call the Holder Personally', 'A Personal Call to the Holder'], cost: XS, fx: { atmo: 1 }, msg: ['We called, with a seat upgrade. They came around.', 'Called.'] },
    no: { label: ['Let It Pass', 'Leave It'], msg: ['We\'ll let it pass.', 'Left it.'] } },
  od_open_house_good: { yes: { label: ['Give Early Renewers a Perk', 'A Gift for Everyone Who Renews Early'], cost: XS, fx: { atmo: 1 }, msg: ['Early renewers get a gift.', 'Done.'] }, no: THANKS },
};

const plus = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = (o[k] || 0) + v; return o; };

const notice = (type, id, sender, tag, avatar, gmReason, fx, words, luck = null) => {
  const a = ANSWERS[id];
  // (r404 §122.302 with its answers, a result as a decision: the result in both answers' effects, so it lands
  // whichever; the first answer's own cost and effect on top; the second, free, is what a lapsed message takes)
  const asks = a ? {
    yesLabel: a.yes.cost ? a.yes.label.map(l => `${l} ({${a.yes.cost}})`) : a.yes.label, noLabel: a.no.label,   // (a paid answer says its price)
    yesMsg: a.yes.msg, noMsg: a.no.msg,
    yesEffect: plus(fx, a.yes.fx), noEffect: plus(fx, a.no.fx), autoResolve: 'no', _result: true,
    ...(a.yes.cost ? { _budgetCost: a.yes.cost } : {}),
    ...(a.no.thanks ? { onNo: 'report_thanks', ...(typeof a.no.thanks === 'object' ? { _thanks: a.no.thanks } : {}) } : {}),   // (Thank You warms a staff sender)
  } : { yesLabel: 'Understood', noLabel: 'Understood', yesMsg: ['Noted.'], noMsg: ['Noted.'], autoResolve: 'yes', _toastOnly: true, yesEffect: fx, noEffect: fx };
  return {
    type, subtype: luck?.good ? 'A' : 'B', ...(luck ? { p: luck.p } : {}), card: {
      id, from: words.from, parts: { open: words.open, more: words.more }, body: '{@open} {@more}',
      subject: words.subject, preview: words.preview, ...asks,
      ...(luck?.good ? { _goodLuck: true } : { _backfire: true }), _gmReason: gmReason, _fx: fx,
      type: 'normal', tag, sender, avatar,
    },
  };
};

export const BACKFIRE_FOLLOWUPS = [

  // The media rounds after a big win (ag_media_win): a line taken the wrong way. A surprise.
  notice('ag_media_win', 'ag_media_win_bf', 'PR Dept.', 'MARKETING', '🎙️', 'press', { atmo: -2 }, {
    from: 'dept:media_relations',
    open: ['One line from the morning-show rounds is getting more attention than the win.',
           'The media rounds after the win went fine, except for one answer.',
           'A throwaway answer on the radio rounds has turned into the story.'],
    more: ['Out of context it sounds like a shot at our own fans, and the call-in shows have run with it. We\'re putting out the full quote.',
           'It read as taking the crowd for granted. The talk shows have spent two days on it, and we\'re working on it.',
           'It came off as a dig at the people who buy the tickets. We\'ve clarified it, but some of the goodwill from the win is gone.'],
    subject: ['One answer from the media rounds', 'A quote that got away from us', 'The talk shows found a line'],
    preview: ['One line from the media rounds…', 'A throwaway answer has turned into the story…'],
  }),

  // A player's interview on the road (ag_road_media): a quote back home. A surprise.
  notice('ag_road_media', 'ag_road_media_bf', 'PR Dept.', 'MARKETING', '🎙️', 'press', { atmo: -2 }, {
    from: 'dept:media_relations',
    open: ['The pregame interview on the road made it back home, and not for the right reason.',
           'Something from the road interview is playing badly here.',
           'The interview on the trip had one answer we wish we had back.'],
    more: ['Asked about the crowds here, the answer sounded like the road parks are louder. Our fans heard it.',
           'A joke about our home park didn\'t land the way it was meant, and it\'s all over the local sports pages.',
           'The answer about playing at home came out flat, and the fan pages have taken it personally. We\'re smoothing it over.'],
    subject: ['The road interview, back home', 'A quote from the trip', 'One answer from the road'],
    preview: ['The road interview made it back home…', 'One answer from the trip is playing badly here…'],
  }),

  // A player in the spring radio booth (ag_spring_radio): too honest about the roster. A surprise.
  notice('ag_spring_radio', 'ag_spring_radio_bf', 'PR Dept.', 'MARKETING', '📻', 'press', { atmo: -1, morale: -1 }, {
    from: 'dept:media_relations',
    open: ['The inning in the radio booth went long on honesty.',
           'The spring radio spot had one moment we didn\'t plan for.',
           'Our player in the booth got talking, and kept talking.'],
    more: ['Asked about the roster battles, the answer named who looks like they\'re on the bubble. The clubhouse heard it before the game was over.',
           'A comment about who\'s winning a job made it around camp by the next morning, and not everyone laughed.',
           'Some easy talk about a teammate\'s slow spring got picked up by the beat writers. It\'s a small thing, but camp noticed.'],
    subject: ['The radio booth', 'A little too honest on the radio', 'The spring radio spot'],
    preview: ['The inning in the radio booth went long on honesty…', 'One moment on the radio we didn\'t plan for…'],
  }),

  // The beat writers with a star in camp (ag_spring_star): the story came out as bragging. A surprise.
  notice('ag_spring_star', 'ag_spring_star_bf', 'PR Dept.', 'MARKETING', '📰', 'press', { atmo: -1, morale: -1 }, {
    from: 'dept:media_relations',
    open: ['The spring feature ran, and the headline isn\'t the one we wanted.',
           'The beat writers\' piece from camp is out, with a sharper angle than the interview had.',
           'The camp story came out, and one quote is carrying it.'],
    more: ['A line about being ready to carry the club reads like bragging in print. A few teammates have mentioned it.',
           'Something said about the team\'s chances sounds like a guarantee on the page, and the columnists are having fun with it.',
           'The piece makes it sound like the rest of the roster is along for the ride. That isn\'t what was said, but it\'s what ran.'],
    subject: ['The spring feature ran', 'A sharper headline than expected', 'The camp story'],
    preview: ['The spring feature ran…', 'One quote from camp is carrying the story…'],
  }),

  // The long-form feature (tier_media_feature): the scene we'd have kept private. Hinted at ("places you might prefer to control").
  notice('tier_media_feature', 'tier_media_feature_bf', 'PR Dept.', 'MARKETING', '📰', 'press', { atmo: -3, morale: -2 }, {
    from: 'dept:media_relations',
    open: ['The feature is out, and most of it is everything we hoped for.',
           'The long-form piece published, and it\'s mostly good.',
           'The feature ran. The coverage is big, and mostly kind.'],
    more: ['Mostly. The crew caught a heated moment in the clubhouse, and that\'s the part everyone is sharing. The players aren\'t happy it\'s out there.',
           'The section everyone is quoting is a tense closed-door conversation we\'d never have shown. It\'s become the takeaway, in the clubhouse too.',
           'But the clip going around is a blowup behind closed doors, and it makes the club look like it\'s coming apart. It isn\'t, and the players resent the portrayal.'],
    subject: ['The feature is out', 'The long-form piece ran', 'The feature, and one scene'],
    preview: ['The feature is out, and most of it is good…', 'The long-form piece published…'],
  }),

  // The studio show (wt_studio): words about a trade partner. Hinted at ("choose your words").
  notice('wt_studio', 'wt_studio_bf', 'PR Dept.', 'MARKETING', '🎙️', 'press', { atmo: -2 }, {
    from: 'dept:media_relations',
    open: ['The studio hour is getting replayed for one answer.',
           'Most of the studio show went well. One answer didn\'t.',
           'The network keeps running one clip from the studio set.'],
    more: ['An offhand comment about another club\'s roster is being read as a lowball before any talks start, and our fans think it made us look petty.',
           'A remark about a rival\'s front office went further than intended. The fans aren\'t thrilled to see the club in that kind of fight.',
           'A joke at another club\'s expense is all over the winter coverage, and it isn\'t landing well with our own fans either.'],
    subject: ['One answer from the studio', 'The studio clip', 'A remark from the studio set'],
    preview: ['The studio hour is getting replayed for one answer…', 'One clip from the studio set…'],
  }),

  // The season-ticket town hall (od_sth_town_hall): a hard night that got out. Hinted at ("some of the questions will be hard").
  notice('od_sth_town_hall', 'od_sth_town_hall_bf', 'Ticket Office', 'MARKETING', '🎟️', 'fans', { atmo: -2 }, {
    from: 'dept:ticket_office',
    open: ['The town hall with the season-ticket group went sideways after the first half hour.',
           'The advisory group\'s evening turned tense once prices came up.',
           'The town hall started well. It didn\'t end that way.'],
    more: ['Someone recorded the shouting about prices, and the clip has made the rounds. The longtime holders are talking about it.',
           'A few of the longest-tenured holders walked out, and they\'ve told everyone why. We\'re calling them one by one.',
           'The back-and-forth over the bullpen got heated, and the version going around makes it sound worse than it was.'],
    subject: ['The town hall, afterward', 'A tense evening with the holders', 'The advisory group'],
    preview: ['The town hall went sideways…', 'The evening turned tense once prices came up…'],
  }),

  // The volunteer anthem singer (pg30_anthem, a "no"): rough. Hinted at ("could be memorable, could be rough").
  notice('pg30_anthem', 'pg30_anthem_bf', 'Stadium Ops.', 'OPERATIONS', '🎤', 'fans', { atmo: -3 }, {
    from: 'dept:ops',
    open: ['The volunteer anthem did not go well.',
           'The anthem from our stand-in was rough.',
           'We found someone in the building for the anthem. It was a lot.'],
    more: ['Started too high, lost the words in the middle, and the clip is already everywhere. The crowd was kind about it; the internet isn\'t.',
           'Nerves took over halfway, and the crowd went quiet in the wrong way. The video is getting passed around.',
           'They gave it everything, and it showed in the wrong places. People are sharing it, and not kindly.'],
    subject: ['The anthem', 'About the volunteer anthem', 'The stand-in anthem'],
    preview: ['The volunteer anthem did not go well…', 'The anthem from our stand-in was rough…'],
  }),

  // The lifetime ban for the fan on the field (lv_fan_on_field): read as heavy-handed. A surprise.
  notice('lv_fan_on_field', 'lv_fan_on_field_bf', 'Stadium Ops.', 'OPERATIONS', '🏃', 'press', { atmo: -2 }, {
    from: 'dept:ops',
    open: ['The lifetime ban is getting more attention than the game it interrupted.',
           'The fan we banned for life turned out to be a teenager on a dare.',
           'Word of the lifetime ban got out, and the reaction isn\'t what we expected.'],
    more: ['The family went to the local news, and a lot of people think a lifetime ban was heavy-handed. We stand by the safety call, but it\'s a bad look.',
           'A lot of fans are calling it an overreaction for a harmless stunt, and it\'s all over the call-in shows.',
           'The story now is the club coming down hard on a kid. It\'ll pass, but the crowd hasn\'t loved it.'],
    subject: ['The lifetime ban', 'The fan on the field, afterward', 'Reaction to the ban'],
    preview: ['The lifetime ban is getting attention…', 'The fan we banned turned out to be a teenager…'],
  }),
  // ── r401 §122.299 community and fans: luck both ways (bad p .2, good p .15) ──────────────────────────────────

  notice('fr1', 'fr1_bad', 'Booster Club', 'REVENUE', '💵', 'fans', { funds: -20, atmo: -1 }, {
    from: 'party:boosters',
    open: ['The business sponsor for the fundraiser night pulled out two days before.', 'Our sponsor for the game night backed out at the last minute.', 'The sponsor who was covering the fundraiser night\'s costs withdrew.'],
    more: ['We held it anyway, and the club covered the costs so the raffle could go on. The turnout was thin.', 'The night went ahead on the club\'s dime, and it felt smaller than we promised.', 'The club picked up the bill to save the night. People noticed the empty tables.'],
    subject: ['The fundraiser lost its sponsor', 'A sponsor backed out of the game night'],
    preview: ['The sponsor for the fundraiser night pulled out…', 'Our sponsor backed out at the last minute…'],
  }, { p: 0.2 }),
  notice('fr1', 'fr1_good', 'Booster Club', 'REVENUE', '💵', 'fans', { atmo: 1 }, {
    from: 'party:boosters',
    open: ['The fundraiser night was a hit.', 'The game night raised far more than we planned.', 'The fundraiser blew past its goal.'],
    more: ['The silent auction went late, and people are still talking about it.', 'The raffle sold out, and the boosters want to make it a yearly thing.', 'It was the best night the boosters have had in years, and the fans felt it.'],
    subject: ['The fundraiser was a hit', 'A big night for the boosters'],
    preview: ['The fundraiser night was a hit…', 'The game night raised far more than planned…'],
  }, { p: 0.15, good: true }),

  notice('fr2', 'fr2_bad', 'Booster Club', 'REVENUE', '💵', 'fans', { atmo: -1 }, {
    from: 'party:alumni',
    open: ['The alumni pledge drive came up well short.', 'The pledge drive didn\'t get close to its goal.', 'The alumni drive closed, and the total is disappointing.'],
    more: ['The organizers are embarrassed, and a few longtime fans wondered aloud whether the club pushed it at all.', 'Some of the old players took it personally, and the fan pages noticed.', 'It\'s an awkward look for something with the club\'s name on it.'],
    subject: ['The pledge drive fell short', 'A disappointing pledge drive'],
    preview: ['The alumni pledge drive came up short…', 'The pledge drive didn\'t get close…'],
  }, { p: 0.2 }),
  notice('fr2', 'fr2_good', 'Booster Club', 'REVENUE', '💵', 'fans', { funds: 25 }, {
    from: 'party:alumni',
    open: ['The alumni pledge drive passed its goal.', 'The pledge drive did better than anyone expected.', 'The alumni drive closed well over its target.'],
    more: ['The extra is coming to the club, and the old players want to do it again next year.', 'The overflow goes to the club, with a thank-you from the alumni.', 'They sent the extra our way. The video helped.'],
    subject: ['The pledge drive passed its goal', 'The alumni came through'],
    preview: ['The alumni pledge drive passed its goal…', 'The pledge drive did better than expected…'],
  }, { p: 0.15, good: true }),

  notice('fr3', 'fr3_bad', 'Booster Club', 'REVENUE', '💵', 'fans', { atmo: -2 }, {
    from: 'party:boosters',
    open: ['A camper was hurt at the youth camp. It\'s minor: a sprained wrist.', 'There was an injury at the youth camp, nothing serious.', 'One of the kids at the youth camp went home with a sprained ankle.'],
    more: ['The parents went to the local paper about the supervision, and the story ran with our name on it.', 'A parent complained publicly about how many coaches were on the field, and it got picked up.', 'The family is fine, but their complaint about the staffing made the news.'],
    subject: ['An injury at the youth camp', 'A complaint from the youth camp'],
    preview: ['A camper was hurt at the youth camp…', 'There was an injury at the camp…'],
  }, { p: 0.2 }),
  notice('fr3', 'fr3_good', 'Booster Club', 'REVENUE', '💵', 'fans', { atmo: 2 }, {
    from: 'party:boosters',
    open: ['A parent\'s post about the youth camp has gone around town.', 'The youth camp is the talk of the youth leagues.', 'One family\'s story from the youth camp is everywhere this week.'],
    more: ['Their kid met a player who stayed late to help with a swing, and half the city has seen the photo.', 'The youth camp is already full for next year, and the families are bringing it up at the ballpark.', 'The goodwill is real, and people are mentioning it at the gate.'],
    subject: ['The youth camp got noticed', 'A great week at the youth camp'],
    preview: ['A parent\'s post about the camp has gone around…', 'The youth camp is the talk of the leagues…'],
  }, { p: 0.15, good: true }),

  notice('ag_charity_visit', 'ag_charity_visit_bad', 'Community Relations', 'MARKETING', '🤝', 'fans', { atmo: -2 }, {
    from: 'dept:community',
    open: ['One photo from the charity visit is getting the wrong kind of attention.', 'The visit went fine, except for one picture.', 'A photo from the visit is making the rounds.'],
    more: ['One of our players looks bored to tears in it, and the comments haven\'t been kind.', 'Someone caught a player on a phone in the middle of it, and people are calling it a photo op.', 'It looks like we sent people who didn\'t want to be there. The hosts were gracious about it; the internet wasn\'t.'],
    subject: ['A photo from the charity visit', 'The visit, and one picture'],
    preview: ['One photo from the visit is getting attention…', 'The visit went fine, except for one picture…'],
  }, { p: 0.2 }),
  notice('ag_charity_visit', 'ag_charity_visit_good', 'Community Relations', 'MARKETING', '🤝', 'fans', { atmo: 2 }, {
    from: 'dept:community',
    open: ['A moment from the charity visit has gone everywhere.', 'The video from the visit is all over town.', 'Something from the visit caught on.'],
    more: ['A player sat on the floor with the kids for an hour, and the clip has been shared all week.', 'One of our players handed a kid a game-worn cap, and the clip got to everyone.', 'The hosts posted it, and the fans can\'t stop sharing it.'],
    subject: ['The charity visit caught on', 'A moment from the visit'],
    preview: ['A moment from the visit has gone everywhere…', 'The video from the visit is all over town…'],
  }, { p: 0.15, good: true }),

  notice('od4', 'od4_bad', 'Community Relations', 'MARKETING', '🤝', 'fans', { atmo: -1 }, {
    from: 'dept:community',
    open: ['Our group got to the community event late.', 'The players arrived late to the event.', 'We showed up late to the event, and the hosts noticed.'],
    more: ['The bus left from the wrong lot, and by the time they got there the crowd had thinned. The hosts were polite about it.', 'They missed the opening, and the organizers mentioned it to the local paper.', 'Half the families had gone home. It looked like we didn\'t care.'],
    subject: ['Late to the community event', 'The event, and our late arrival'],
    preview: ['Our group got to the event late…', 'The players arrived late…'],
  }, { p: 0.2 }),
  notice('od4', 'od4_good', 'Community Relations', 'MARKETING', '🤝', 'fans', { atmo: 1 }, {
    from: 'dept:community',
    open: ['The local news ran a warm piece on the players\' afternoon.', 'The players\' visit made the evening news.', 'The community event got a nice story on the news.'],
    more: ['It showed the players giving up their day off, and it played well.', 'They stayed after the cameras left, and the reporter said so.', 'A good story on a slow news day, and the fans saw it.'],
    subject: ['The players\' afternoon made the news', 'A good story from the event'],
    preview: ['The local news ran a warm piece…', 'The players\' visit made the evening news…'],
  }, { p: 0.15, good: true }),

  notice('wt_caravan', 'wt_caravan_bad', 'Community Relations', 'MARKETING', '🚌', 'fans', { funds: -15 }, {
    from: 'dept:community',
    open: ['The caravan bus broke down two days into the trip.', 'The winter caravan lost its bus to a breakdown.', 'A breakdown stranded the caravan for two days.'],
    more: ['We paid for a replacement and the extra hotel nights, and lost three stops. The towns we missed were disappointed.', 'The repair and the extra nights cost us, and a few stops had to be canceled.', 'Two towns waited for a bus that never came, and the extra nights cost us.'],
    subject: ['The caravan bus broke down', 'A breakdown on the caravan route'],
    preview: ['The caravan bus broke down…', 'A breakdown stranded the caravan…'],
  }, { p: 0.2 }),
  notice('wt_caravan', 'wt_caravan_good', 'Community Relations', 'MARKETING', '🚌', 'fans', { funds: 30, atmo: 1 }, {
    from: 'dept:community',
    open: ['The winter caravan drew big crowds at every stop.', 'The caravan turned out bigger than we planned.', 'Every stop on the caravan was packed.'],
    more: ['The ticket office saw a bump in season-ticket sales from the towns we visited.', 'Season-ticket orders came in from places we\'ve never sold before.', 'It sold tickets, too: a run of new season plans from the caravan towns.'],
    subject: ['The caravan drew crowds', 'A strong winter caravan'],
    preview: ['The winter caravan drew big crowds…', 'Every stop on the caravan was packed…'],
  }, { p: 0.15, good: true }),

  notice('city_street_closure', 'city_street_closure_bad', 'Community Relations', 'MARKETING', '🏘️', 'fans', { atmo: -2 }, {
    from: 'dept:community',
    open: ['The block party outside the ballpark got out of hand late.', 'The street party went too long and too loud.', 'There was trouble at the block party after the game.'],
    more: ['The neighbors called the police over the noise, and a scuffle near the gate made the news.', 'A shoving match broke out by the gates, and the district is getting calls.', 'The noise went past midnight, and the neighborhood association isn\'t happy with us.'],
    subject: ['Trouble at the block party', 'The block party went too far'],
    preview: ['The block party got out of hand…', 'The street party went too long and too loud…'],
  }, { p: 0.2 }),
  notice('city_street_closure', 'city_street_closure_good', 'Community Relations', 'MARKETING', '🏘️', 'fans', { atmo: 2 }, {
    from: 'dept:community',
    open: ['The block party was the district\'s favorite night of the summer.', 'The street party was a huge success.', 'People are calling the block party the best night of the year.'],
    more: ['Families stayed for hours, and the district wants to make it a tradition.', 'The shops along the street had their best night in years, and they said so.', 'It filled the street with our colors, and the crowd carried it into the weekend.'],
    subject: ['The block party was a hit', 'A great night on the street'],
    preview: ['The block party was the district\'s favorite night…', 'The street party was a huge success…'],
  }, { p: 0.15, good: true }),

  notice('city_chamber_lunch', 'city_chamber_lunch_bad', 'Community Relations', 'MARKETING', '💼', 'press', { ownerTrust: -1 }, {
    from: 'dept:community',
    open: ['One of the talks at the Chamber lunch fell flat.', 'The Chamber luncheon didn\'t go the way we hoped.', 'The room at the Chamber lunch went cold for one of our speakers.'],
    more: ['A joke about the business community landed badly, and a few members mentioned it to the owner.', 'It ran long and wandered, and the owner heard about it from friends who were there.', 'The members were polite, but the owner got a few calls afterward.'],
    subject: ['The Chamber lunch', 'A flat talk at the Chamber'],
    preview: ['One of the talks fell flat…', 'The luncheon didn\'t go as hoped…'],
  }, { p: 0.2 }),
  notice('city_chamber_lunch', 'city_chamber_lunch_good', 'Community Relations', 'MARKETING', '💼', 'money', { funds: 25 }, {
    from: 'dept:community',
    open: ['A business owner at the Chamber lunch wants to sponsor something.', 'The Chamber talk turned into a sponsorship.', 'Someone in the room at the Chamber called us the next morning.'],
    more: ['They signed on for a small in-park sign. The players\' talk sold it.', 'A local firm took a sponsorship after hearing the players.', 'A new sponsor, small but real, straight from the luncheon.'],
    subject: ['A sponsor from the Chamber lunch', 'The Chamber talk paid off'],
    preview: ['A business owner at the lunch wants to sponsor…', 'The Chamber talk turned into a sponsorship…'],
  }, { p: 0.15, good: true }),

  notice('city_budget_hearing', 'city_budget_hearing_bad', 'Community Relations', 'MARKETING', '🏛️', 'press', { ownerTrust: -1 }, {
    from: 'dept:community',
    open: ['The council used the hearing to go after the ballpark lease.', 'The budget hearing turned into questions about our lease.', 'Our testimony became a hearing about the club.'],
    more: ['Two members grilled us about the city\'s costs at the ballpark, and the clip ran on the news. The owner saw it.', 'The questions were pointed and public, and the owner wasn\'t happy to see it on the evening news.', 'We came to talk about the city and spent the hour on the lease. It reached the owner.'],
    subject: ['A rough budget hearing', 'The council and the lease'],
    preview: ['The council went after the ballpark lease…', 'The hearing turned into questions about us…'],
  }, { p: 0.2 }),
  notice('city_budget_hearing', 'city_budget_hearing_good', 'Community Relations', 'MARKETING', '🏛️', 'relations', { ownerTrust: 1 }, {
    from: 'dept:community',
    open: ['The council\'s vote went our way.', 'The budget came out of the hearings the way we hoped.', 'Our testimony helped.'],
    more: ['The funding for the ballpark district held, and the owner was pleased.', 'The district improvements we asked for are in the budget. The owner noticed.', 'The council kept the money for the area around the ballpark, and the owner called to say well done.'],
    subject: ['The council vote went our way', 'Good news from the budget hearings'],
    preview: ['The council\'s vote went our way…', 'The budget came out the way we hoped…'],
  }, { p: 0.15, good: true }),

  notice('ag_spring_fence', 'ag_spring_fence_bad', 'Fan Relations', 'MARKETING', '✍️', 'fans', { atmo: -1 }, {
    from: 'dept:fan_relations',
    open: ['The autograph time at the fence got crowded by dealers.', 'Autograph collectors pushed the kids out at the fence.', 'The fence was a scrum of dealers with binders.'],
    more: ['A few parents complained that their kids never got close, and one posted about it.', 'The kids were stuck at the back, and the parents let us know.', 'It wasn\'t what we set it up for, and the families said so.'],
    subject: ['Dealers at the fence', 'The autograph line went wrong'],
    preview: ['The autograph time got crowded by dealers…', 'Collectors pushed the kids out…'],
  }, { p: 0.2 }),
  notice('ag_spring_fence', 'ag_spring_fence_good', 'Fan Relations', 'MARKETING', '✍️', 'fans', { atmo: 1 }, {
    from: 'dept:fan_relations',
    open: ['A kid\'s moment at the fence got shared everywhere.', 'One photo from the autograph line is all over town.', 'The fence produced the best picture of the spring.'],
    more: ['A player signed a cast and talked to the kid for five minutes. The family posted it.', 'A player gave a kid their batting gloves, and the parents\' video went around.', 'It\'s the kind of picture that sells the season, and the fans loved it.'],
    subject: ['A moment at the fence', 'The picture of the spring'],
    preview: ['A kid\'s moment at the fence got shared…', 'One photo from the autograph line…'],
  }, { p: 0.15, good: true }),

  notice('city_holiday_drive', 'city_holiday_drive_good', 'Community Relations', 'MARKETING', '🎁', 'fans', { atmo: 1 }, {
    from: 'dept:community',
    open: ['The holiday toy drive set a record.', 'The toy drive at the ballpark was the biggest the city has had.', 'The holiday drive filled the concourse.'],
    more: ['The mayor\'s office said it was the best year they\'ve had, and people remember where it happened.', 'The city thanked the club in public, and fans keep mentioning it.', 'The trucks needed two trips. It was a good winter for the club\'s name.'],
    subject: ['A record toy drive', 'The holiday drive set a record'],
    preview: ['The holiday toy drive set a record…', 'The toy drive was the biggest yet…'],
  }, { p: 0.2, good: true }),
  // ── r402 §122.300 comfort events and promotions: luck both ways, none of it weather (the radar is the weather's word) ──

  notice('f2', 'f2_bad', 'Stadium Ops.', 'FACILITIES', '🏟️', 'ballpark', { atmo: -2 }, {
    from: 'dept:ops',
    open: ['The new screens weren\'t ready for the homestand opener.', 'The scoreboard install ran over.', 'The ribbon boards went dark for the first night back.'],
    more: ['The contractor hit a wiring problem, and the crowd got a blank board for a night. It\'s working now.', 'We opened the homestand with half the boards dark. The fans noticed.', 'One night of a dead board while the crew finished. Not the debut we wanted.'],
    subject: ['The new screens ran late', 'A dark board for the opener'],
    preview: ['The new screens weren\'t ready…', 'The scoreboard install ran over…'],
  }, { p: 0.2 }),
  notice('f2', 'f2_good', 'Stadium Ops.', 'FACILITIES', '🏟️', 'ballpark', { atmo: 2 }, {
    from: 'dept:ops',
    open: ['The new screens are a hit.', 'People are coming early to see the new boards.', 'The ribbon boards have become a thing.'],
    more: ['The replays and the light shows have the crowd on its feet between innings.', 'Fans are filming the board as much as the field.', 'The between-innings shows are the talk of the concourse.'],
    subject: ['The new screens are a hit', 'Everyone\'s watching the new boards'],
    preview: ['The new screens are a hit…', 'People are coming early for the boards…'],
  }, { p: 0.15, good: true }),

  notice('sp4', 'sp4_bad', 'Concessions Mgmt.', 'OPERATIONS', '🍺', 'ballpark', { atmo: -2 }, {
    from: 'dept:concessions',
    open: ['The health inspector closed the new vendor\'s stand.', 'The new food stand failed its first inspection.', 'We had to shut the new vendor down for a week.'],
    more: ['Temperature logs weren\'t kept, and the stand was dark for a week while they fixed it. The local news had it.', 'They\'re back open now, but the story ran, and the line hasn\'t come back.', 'A week of a closed stand with our name over it. The fans who\'d heard the buzz were disappointed.'],
    subject: ['The new vendor was shut down', 'A failed inspection at the new stand'],
    preview: ['The inspector closed the new stand…', 'The new food stand failed inspection…'],
  }, { p: 0.2 }),
  notice('sp4', 'sp4_good', 'Concessions Mgmt.', 'OPERATIONS', '🍺', 'ballpark', { atmo: 1, funds: 15 }, {
    from: 'dept:concessions',
    open: ['The new vendor is the hit of the season.', 'The line at the new stand is the longest in the park.', 'Fans have found their new favorite thing to eat here.'],
    more: ['It\'s become the park\'s signature food, and our cut is coming in ahead of plan.', 'Food writers have come out for it, and our share is running ahead of projections.', 'People are coming for the food, and the revenue share shows it.'],
    subject: ['The new vendor is a hit', 'The park has a signature food'],
    preview: ['The new vendor is the hit of the season…', 'The line at the new stand…'],
  }, { p: 0.15, good: true }),

  notice('ag_gk_logo', 'ag_gk_logo_bad', 'Head Groundskeeper', 'OPERATIONS', '🌱', 'ballpark', { atmo: -1 }, {
    from: 'dept:grounds',
    open: ['A sprinkler head went off over the new logo overnight.', 'The logo behind the plate got smeared before it set.', 'The paint behind the plate didn\'t hold.'],
    more: ['We repainted it, but the first broadcast showed the smudged version.', 'The crew fixed it, but the TV shots caught it half-faded first.', 'It\'s been redone, after a night of looking sloppy on camera.'],
    subject: ['The logo smeared', 'A problem with the new logo'],
    preview: ['A sprinkler went off over the new logo…', 'The logo got smeared before it set…'],
  }, { p: 0.2 }),
  notice('ag_gk_logo', 'ag_gk_logo_good', 'Head Groundskeeper', 'OPERATIONS', '🌱', 'ballpark', { atmo: 1 }, {
    from: 'dept:grounds',
    open: ['The TV crews love the new logo behind the plate.', 'The new logo is on every center-field shot.', 'The logo turned out better than the sketch.'],
    more: ['The broadcast keeps lingering on it, and fans are asking for it on a shirt.', 'It looks sharp on camera, and people are noticing.', 'The broadcast team mentioned it on air twice.'],
    subject: ['The logo looks great on TV', 'The new logo got noticed'],
    preview: ['The TV crews love the new logo…', 'The new logo is on every shot…'],
  }, { p: 0.15, good: true }),

  notice('ag_tc_trip', 'ag_tc_trip_bad', 'Travel Coordinator', 'OPERATIONS', '✈️', 'press', { morale: -1 }, {
    from: 'dept:travel',
    open: ['One of the radio crew told a story from the road trip on air.', 'Something said on the trip made the broadcast.', 'The radio crew shared a little too much from the trip.'],   // (r418 the trip, not the plane: the club may have gone by bus)
    more: ['It was meant to be funny. Some of the players didn\'t think so.', 'A card game on the way became an on-air bit, and a couple of players were annoyed.', 'The players felt the trip should stay the trip.'],
    subject: ['A story from the trip, on air', 'The road trip made the broadcast'],
    preview: ['A story from the trip went on air…', 'Something from the trip made the broadcast…'],
  }, { p: 0.2 }),
  notice('ag_tc_trip', 'ag_tc_trip_good', 'Travel Coordinator', 'OPERATIONS', '✈️', 'fans', { atmo: 1 }, {
    from: 'dept:travel',
    open: ['The road broadcasts have been the best of the year.', 'Traveling with the club gave the radio crew a lot to work with.', 'The radio crew had a great trip.'],
    more: ['The stories from the road are landing with listeners, and the ratings ticked up.', 'Fans back home say it felt like they were on the trip.', 'The broadcasts had a warmth to them, and people noticed.'],
    subject: ['Great broadcasts from the road', 'The radio crew\'s trip paid off'],
    preview: ['The road broadcasts have been the best of the year…', 'The radio crew had a great trip…'],
  }, { p: 0.15, good: true }),

  notice('ag_family_trip', 'ag_family_trip_bad', 'Travel Coordinator', 'OPERATIONS', '✈️', 'roster', { morale: -1 }, {
    from: 'dept:travel',
    open: ['The family trip was more of a distraction than we hoped.', 'The families on the trip made for a busy week.', 'The trip got hectic with everyone along.'],
    more: ['Late nights, early pickups, a lost stroller at the airport. The manager mentioned the focus.', 'The players were stretched thin, and the manager wasn\'t thrilled.', 'It was a lot to juggle, and the clubhouse felt it.'],
    subject: ['The family trip, in hindsight', 'A hectic family trip'],
    preview: ['The family trip was a distraction…', 'The trip got hectic…'],
  }, { p: 0.2 }),
  notice('ag_family_trip', 'ag_family_trip_good', 'Travel Coordinator', 'OPERATIONS', '✈️', 'roster', { morale: 2 }, {
    from: 'dept:travel',
    open: ['The family trip brought the room together.', 'Having the families along was a great idea.', 'The players are still talking about the family trip.'],
    more: ['Dinners together, kids in the hotel lobby: the clubhouse feels closer for it.', 'It\'s the loosest the room has been all year.', 'The families got to know each other, and so did the players.'],
    subject: ['A great family trip', 'The family trip paid off'],
    preview: ['The family trip brought the room together…', 'Having the families along was a great idea…'],
  }, { p: 0.15, good: true }),

  notice('ill5b', 'ill5b_bad', 'Stadium Ops.', 'OPERATIONS', '🎭', 'fans', { atmo: -1 }, {
    from: 'dept:ops',
    open: ['The stand-in mascot took a tumble on the dugout roof.', 'The fill-in mascot had a rough night.', 'The stand-in in the costume fell during the seventh-inning stretch.'],
    more: ['Nobody was hurt, but the clip is everywhere, and not because it was charming.', 'It\'s been shared all over, with the club\'s name attached.', 'The costume is fine. The clip is getting laughs at our expense.'],
    subject: ['The stand-in mascot\'s tumble', 'A rough night for the fill-in mascot'],
    preview: ['The stand-in mascot took a tumble…', 'The fill-in mascot had a rough night…'],
  }, { p: 0.2 }),
  notice('ill5b', 'ill5b_good', 'Stadium Ops.', 'OPERATIONS', '🎭', 'fans', { atmo: 1 }, {
    from: 'dept:ops',
    open: ['The fans loved the stand-in mascot.', 'The fill-in mascot was a hit.', 'People are asking for the stand-in back.'],
    more: ['A dance-off with a kid in the stands went over big.', 'They worked the crowd all night, and the kids followed them everywhere.', 'It was a better show than we\'ve had in a while.'],
    subject: ['The stand-in mascot was a hit', 'Fans loved the fill-in'],
    preview: ['The fans loved the stand-in…', 'The fill-in mascot was a hit…'],
  }, { p: 0.15, good: true }),

  notice('ill5c', 'ill5c_bad', 'Stadium Ops.', 'OPERATIONS', '🎙️', 'fans', { morale: -1 }, {
    from: 'dept:ops',
    open: ['The fill-in PA announcer mispronounced several names.', 'Our fill-in at the mic had trouble with the lineup.', 'The substitute announcer got a few of our players\' names wrong.'],
    more: ['A couple of players heard their names mangled at home and weren\'t amused.', 'The players noticed, and so did the crowd.', 'It\'s a small thing, but the players felt it.'],
    subject: ['The fill-in announcer\'s rough night', 'Names on the PA'],
    preview: ['The fill-in announcer mispronounced names…', 'The substitute had trouble with the lineup…'],
  }, { p: 0.2 }),
  notice('ill5c', 'ill5c_good', 'Stadium Ops.', 'OPERATIONS', '🎙️', 'fans', { atmo: 1 }, {
    from: 'dept:ops',
    open: ['Fans loved the fill-in PA announcer.', 'People keep asking who was on the mic.', 'The substitute announcer was a hit.'],
    more: ['The voice gave the night an old-ballpark feel, and the requests are coming in.', 'The crowd took to the style right away.', 'It added something to the night, and people said so.'],
    subject: ['The fill-in announcer was a hit', 'Who was on the PA?'],
    preview: ['Fans loved the fill-in announcer…', 'People keep asking who was on the mic…'],
  }, { p: 0.15, good: true }),

  notice('ill5a', 'ill5a_bad', 'Head Groundskeeper', 'OPERATIONS', '🌱', 'ballpark', { morale: -1 }, {
    from: 'dept:grounds',
    open: ['The consultant set the mound differently than our pitchers are used to.', 'The pitchers didn\'t like the mound the consultant left.', 'The fill-in work on the mound got complaints.'],
    more: ['A couple of the starters said the landing spot felt off. It\'s back to normal now.', 'It took a game to fix, and the bullpen let us know.', 'We\'ve set it back our way, but the pitchers grumbled.'],
    subject: ['The mound, after the consultant', 'Complaints about the mound'],
    preview: ['The consultant set the mound differently…', 'The pitchers didn\'t like the mound…'],
  }, { p: 0.2 }),
  notice('ill5a', 'ill5a_good', 'Head Groundskeeper', 'OPERATIONS', '🌱', 'ballpark', { morale: 1 }, {
    from: 'dept:grounds',
    open: ['The consultant left us a better way to work the clay.', 'We picked up a trick from the consultant.', 'The fill-in taught the crew something.'],
    more: ['The infield plays truer with it, and the infielders noticed.', 'The crew is keeping it, and the players like the surface.', 'It\'s a small change the players can feel.'],
    subject: ['A trick from the consultant', 'The consultant left something behind'],
    preview: ['The consultant left us a better way…', 'We picked up a trick…'],
  }, { p: 0.15, good: true }),

  notice('sp6', 'sp6_bad', 'Equipment Mgr.', 'OPERATIONS', '🧢', 'ballpark', { atmo: -1 }, {
    from: 'dept:equipment',
    open: ['The rushed batch of alternate jerseys came with a misspelled name.', 'One of the expedited jerseys has a typo on the back.', 'The fast-tracked jerseys arrived with a mistake.'],
    more: ['A player wore it for an inning before anyone caught it, and the photo got around.', 'It made it onto the field, and the internet noticed first.', 'We\'ve fixed it, after a few innings and a lot of screenshots.'],
    subject: ['A typo on the alternate jerseys', 'The rushed jerseys had a mistake'],
    preview: ['The rushed jerseys came with a misspelled name…', 'A typo on the back…'],
  }, { p: 0.2 }),
  // ── r403 §122.301 the clubhouse: luck both ways, about people only (never a game, an injury or a player's development) ──

  notice('x1', 'x1_bad', 'Player Rep.', 'CULTURE', '🤝', 'roster', { morale: -1 }, {
    from: 'dept:player_rep',
    open: ['The team outing got more competitive than anyone planned.', 'The outing ended with two players not speaking.', 'Things got heated at the team outing.'],
    more: ['A friendly bet turned into an argument, and it followed them back into the clubhouse.', 'It started as trash talk and ended with a cold shoulder that\'s still going.', 'The rest of the room had a good time. Those two didn\'t, and everyone can tell.'],
    subject: ['The outing, and a falling-out', 'A heated team outing'],
    preview: ['The team outing got more competitive than planned…', 'Two players aren\'t speaking after the outing…'],
  }, { p: 0.2 }),
  notice('x1', 'x1_good', 'Player Rep.', 'CULTURE', '🤝', 'roster', { morale: 2 }, {
    from: 'dept:player_rep',
    open: ['The team outing was exactly what the room needed.', 'The players came back from the outing closer than they\'ve been all year.', 'The outing worked.'],
    more: ['The inside jokes from it are all over the clubhouse now.', 'Players who barely talked before are sitting together on the bus.', 'It\'s the loosest the room has been in months.'],
    subject: ['The outing brought them together', 'A good team outing'],
    preview: ['The team outing was what the room needed…', 'The players came back closer…'],
  }, { p: 0.15, good: true }),

  notice('ag_comeback', 'ag_comeback_bad', '{manager_name} (Manager)', 'CULTURE', '📋', 'press', { atmo: -1 }, {
    from: 'staff:manager',
    open: ['A photo from the comeback dinner is going around.', 'Somebody posted a picture from the team dinner.', 'The dinner after the comeback made the rounds online.'],
    more: ['It was late, it looked rowdier than it was, and the timing made it look worse. A few fans weren\'t happy.', 'Out of context it looks like a party at two in the morning. The talk shows had fun with it.', 'Nothing happened, but the picture tells a different story.'],
    subject: ['A photo from the team dinner', 'The comeback dinner, online'],
    preview: ['A photo from the dinner is going around…', 'Somebody posted a picture from the dinner…'],
  }, { p: 0.2 }),
  notice('ag_comeback', 'ag_comeback_good', '{manager_name} (Manager)', 'CULTURE', '📋', 'roster', { morale: 1 }, {
    from: 'staff:manager',
    open: ['The dinner after the comeback was the best night we\'ve had.', 'That team dinner is still all they talk about.', 'The coaches came to the dinner, and it turned into something.'],
    more: ['The staff and the players stayed late telling stories. That room believes in itself right now.', 'It turned a good win into a real moment for the club.', 'Everyone came out of it a little more together.'],
    subject: ['A great team dinner', 'The comeback dinner'],
    preview: ['The dinner was the best night we\'ve had…', 'That team dinner is still all they talk about…'],
  }, { p: 0.15, good: true }),

  notice('wt_mentor', 'wt_mentor_bad', '{manager_name} (Manager)', 'CULTURE', '📋', 'roster', { morale: -1 }, {
    from: 'staff:manager',
    open: ['The winter workouts hit a snag.', 'There\'s been friction at the winter workouts.', 'The veteran\'s workouts didn\'t go smoothly for everyone.'],
    more: ['One of the young players clashed with the routine and went home early. They\'ll be fine, but it\'s awkward.', 'One of the kids pushed back on the routine, and it got personal. I\'ll smooth it over before camp.', 'It worked for most of them. One left early, and the two of them aren\'t on great terms.'],
    subject: ['A snag at the winter workouts', 'Friction at the workouts'],
    preview: ['The winter workouts hit a snag…', 'There\'s been friction at the workouts…'],
  }, { p: 0.2 }),
  notice('wt_mentor', 'wt_mentor_good', '{manager_name} (Manager)', 'CULTURE', '📋', 'roster', { morale: 2 }, {
    from: 'staff:manager',
    open: ['The winter workouts went better than I hoped.', 'The young players came back from the workouts different.', 'The month with the veteran did a lot for the kids.'],
    more: ['They picked up the habits, and they\'ll walk into camp sharp and sure of themselves.', 'You can hear it in how they talk now: they want to be here early.', 'They\'re acting like big leaguers already.'],
    subject: ['The winter workouts paid off', 'The young players grew up this winter'],
    preview: ['The winter workouts went better than hoped…', 'The young players came back different…'],
  }, { p: 0.15, good: true }),

  notice('wt_minicamp', 'wt_minicamp_bad', 'Player Development', 'TRAINING', '🏋️', 'staff', { morale: -1 }, {
    from: 'dept:player_dev',
    open: ['The January minicamp didn\'t land with everyone.', 'Some of the young players pushed back at the minicamp.', 'The minicamp was a mixed week.'],
    more: ['The new staff\'s approach rubbed a few of them the wrong way, and we\'ll have work to do in the spring.', 'A few players found the new way of doing things too much, too soon.', 'Not everyone bought in. It\'s early, but we noticed.'],
    subject: ['A mixed minicamp', 'The minicamp, and some pushback'],
    preview: ['The minicamp didn\'t land with everyone…', 'Some young players pushed back…'],
  }, { p: 0.2 }),
  notice('wt_minicamp', 'wt_minicamp_good', 'Player Development', 'TRAINING', '🏋️', 'staff', { morale: 1 }, {
    from: 'dept:player_dev',
    open: ['The January minicamp was a good week.', 'The young players took to the minicamp.', 'The minicamp worked.'],
    more: ['They know what the staff expects now, and they\'ll show up to spring ahead.', 'The new staff and the young players hit it off.', 'They left asking when the next one is.'],
    subject: ['A good minicamp', 'The minicamp paid off'],
    preview: ['The January minicamp was a good week…', 'The young players took to the minicamp…'],
  }, { p: 0.15, good: true }),

  notice('o3', 'o3_bad', '{owner_name}', 'OWNERSHIP', '💼', 'press', { atmo: -2 }, {
    from: 'owner',
    open: ['Legends Night went off script at the microphone.', 'One of the legends\' speeches went somewhere it shouldn\'t have.', 'The Legends Night speeches got away from us.'],
    more: ['A shot at the current roster got the headline instead of the night. I\'m not pleased.', 'An old grudge came out on the mic, and that\'s what people are talking about.', 'It was a great night until the speeches. Now it\'s a story for the wrong reason.'],
    subject: ['Legends Night went off script', 'A speech at Legends Night'],
    preview: ['Legends Night went off script…', 'One speech went somewhere it shouldn\'t…'],
  }, { p: 0.2 }),
  notice('o3', 'o3_good', '{owner_name}', 'OWNERSHIP', '💼', 'fans', { atmo: 2, funds: 20 }, {
    from: 'owner',
    open: ['Legends Night was everything I wanted.', 'What a Legends Night.', 'The Legends Night packed the house.'],
    more: ['Sold out, and people will talk about it all summer. The merchandise table nearly emptied.', 'The old players had the crowd on its feet, and the sales came with it.', 'A full house and a full register. That\'s the kind of night this club should have.'],
    subject: ['Legends Night was a hit', 'A packed Legends Night'],
    preview: ['Legends Night was everything I wanted…', 'What a Legends Night…'],
  }, { p: 0.15, good: true }),

  notice('c2', 'c2_bad', 'Analytics', 'COACHING', '📋', 'staff', { morale: -2 }, {
    from: 'dept:analytics',
    open: ['The consultant and the coaches aren\'t getting along.', 'There\'s friction between the consultant and the staff.', 'The coaches have pushed back on the consultant.'],
    more: ['A few of the recommendations came across as second-guessing, and the staff took it personally.', 'The coaches feel lectured, and the players can feel the tension.', 'It\'s turned into a standoff over who decides what.'],
    subject: ['Friction with the consultant', 'The consultant and the coaches'],
    preview: ['The consultant and the coaches aren\'t getting along…', 'There\'s friction with the staff…'],
  }, { p: 0.2 }),
  notice('c2', 'c2_good', 'Analytics', 'COACHING', '📋', 'staff', { morale: 1 }, {
    from: 'dept:analytics',
    open: ['One of the consultant\'s ideas has caught on with the staff.', 'The coaches have adopted something from the consultant.', 'The consultant made a real difference.'],
    more: ['The coaches use the new prep sheets every series, and the players like them.', 'It\'s become part of the routine, and nobody wants to go back.', 'The staff asked us to keep the consultant\'s reports coming.'],
    subject: ['The consultant\'s idea caught on', 'A win from the consultant'],
    preview: ['One of the consultant\'s ideas caught on…', 'The coaches adopted something…'],
  }, { p: 0.15, good: true }),

  notice('c4', 'c4_bad', '{manager_name} (Manager)', 'COACHING', '📋', 'staff', { morale: -1 }, {
    from: 'staff:manager',
    open: ['The new bullpen catcher isn\'t clicking with the relievers.', 'The bullpen hasn\'t warmed to the new catcher.', 'It\'s not working with the new bullpen catcher yet.'],
    more: ['A couple of the arms say the setup is off, and the warmups are taking longer.', 'The relievers miss the old routine, and they\'re letting me know.', 'It may take time. Right now the bullpen is grumbling.'],
    subject: ['The new bullpen catcher', 'Growing pains in the bullpen'],
    preview: ['The new bullpen catcher isn\'t clicking…', 'The bullpen hasn\'t warmed to the new catcher…'],
  }, { p: 0.2 }),
  notice('c4', 'c4_good', '{manager_name} (Manager)', 'COACHING', '📋', 'staff', { morale: 1 }, {
    from: 'staff:manager',
    open: ['The relievers love the new bullpen catcher.', 'The new bullpen catcher was the right call.', 'The bullpen has taken to the new catcher.'],
    more: ['The communication problems are gone, and the warmups are crisp.', 'The arms say they\'ve never felt more ready coming in.', 'It\'s a small hire that changed the mood out there.'],
    subject: ['The bullpen catcher fits', 'A good hire for the bullpen'],
    preview: ['The relievers love the new bullpen catcher…', 'The new catcher was the right call…'],
  }, { p: 0.15, good: true }),

  notice('pg_locker_room', 'pg_locker_room_bad', '{manager_name} (Manager)', 'CULTURE', '📋', 'roster', { morale: -1 }, {
    from: 'staff:manager',
    open: ['Your talk in the clubhouse didn\'t land the way you meant it.', 'The room didn\'t quite know what to do with what you said.', 'Honestly, the visit to the clubhouse fell a little flat.'],
    more: ['It broke the mood they had going. They\'ll get it back, but I\'d let them be next time.', 'Whatever was building in there went quiet after. No harm meant, but they noticed.', 'They were in their own rhythm, and it interrupted it.'],
    subject: ['About your visit to the clubhouse', 'The clubhouse talk'],
    preview: ['Your talk didn\'t land the way you meant…', 'The room didn\'t know what to do with it…'],
  }, { p: 0.2 }),
  notice('pg_locker_room', 'pg_locker_room_good', '{manager_name} (Manager)', 'CULTURE', '📋', 'roster', { morale: 2 }, {
    from: 'staff:manager',
    open: ['What you said in the clubhouse stuck.', 'The players are still repeating what you told them.', 'Your visit to the clubhouse was the right call.'],
    more: ['They took it and ran with it. You could feel it in the dugout.', 'A couple of the veterans have made it their line now.', 'It gave them something to rally around.'],
    subject: ['Your clubhouse talk stuck', 'The room heard you'],
    preview: ['What you said in the clubhouse stuck…', 'The players are still repeating it…'],
  }, { p: 0.15, good: true }),

  notice('wtn_checkin', 'wtn_checkin_bad', '{manager_name} (Manager)', 'CULTURE', '📋', 'press', { morale: -1 }, {
    from: 'staff:manager',
    open: ['One of your winter calls went badly.', 'A player you called vented to a reporter afterward.', 'Not every call this winter went well.'],
    more: ['They took the call as pressure and said so in an interview. I\'ll talk to them.', 'Something about the call rubbed them wrong, and it ended up in a column.', 'The quote is out there now. It\'ll blow over, but the room read it.'],
    subject: ['A winter call that went badly', 'About one of the calls'],
    preview: ['One of your winter calls went badly…', 'A player vented to a reporter…'],
  }, { p: 0.2 }),
  notice('wtn_checkin', 'wtn_checkin_good', '{manager_name} (Manager)', 'CULTURE', '📋', 'roster', { morale: 1 }, {
    from: 'staff:manager',
    open: ['One of the players you called said so in public.', 'Your winter calls got noticed.', 'A player brought up your call in an interview.'],
    more: ['They said it meant a lot to hear from the front office in January. The others read it too.', 'It\'s a small thing that the whole room heard about.', 'They talked about feeling wanted here. That travels.'],
    subject: ['Your winter call got noticed', 'A thank-you, in public'],
    preview: ['One of the players you called said so in public…', 'Your winter calls got noticed…'],
  }, { p: 0.15, good: true }),
  // ── r407 §122.305 outside partners: luck both ways, decisions from the start ──

  notice('ms_1', 'ms_1_bad', 'Partnerships', 'MARKETING', '👕', 'money', { funds: -15 }, {
    from: 'dept:partnerships',
    open: ['The alternate jersey pre-orders didn\'t turn into sales.', 'The alternate jersey is sitting on the shelves.', 'The jersey run sold slower than the pre-orders promised.'],
    more: ['We\'re holding a lot of stock, and clearing it will cost us.', 'The vendor\'s projections were rosy. The storage bill is ours.', 'A good share of the run is still in boxes.'],
    subject: ['The alternate jersey didn\'t sell', 'Slow sales on the jersey'],
    preview: ['The pre-orders didn\'t turn into sales…', 'The alternate jersey is sitting on the shelves…'],
  }, { p: 0.2 }),
  notice('ms_1', 'ms_1_good', 'Partnerships', 'MARKETING', '👕', 'money', { funds: 25 }, {
    from: 'dept:partnerships',
    open: ['The alternate jersey sold out.', 'Every alternate jersey is gone.', 'The jersey run sold out in days.'],
    more: ['The vendor wants a second run, and our share came in ahead of plan.', 'Our cut beat the projection, and the vendor is asking for more.', 'It beat every projection, and the vendor called the next morning.'],
    subject: ['The alternate jersey sold out', 'A sellout on the jersey'],
    preview: ['The alternate jersey sold out…', 'Every jersey is gone…'],
  }, { p: 0.15, good: true }),

  notice('ad4', 'ad4_bad', 'Marketing Dept.', 'SPONSORSHIP', '🤝', 'press', { atmo: -2 }, {
    from: 'dept:marketing',
    open: ['The brand on our helmets is in the middle of a public controversy.', 'Our helmet sponsor is taking heat this week.', 'The helmet brand landed in the news for the wrong reasons.'],
    more: ['The photos of the story keep showing our helmets, and fans are asking why we\'re attached.', 'Our logo next to theirs is in every picture, and people are noticing.', 'Fans want to know why our players are wearing it.'],
    subject: ['Our helmet sponsor\'s controversy', 'Trouble for the helmet brand'],
    preview: ['The brand on our helmets is in a controversy…', 'Our helmet sponsor is taking heat…'],
  }, { p: 0.2 }),
  notice('ad4', 'ad4_good', 'Marketing Dept.', 'SPONSORSHIP', '🤝', 'fans', { atmo: 1 }, {
    from: 'dept:marketing',
    open: ['The helmet brand wants to feature our club in a national ad.', 'Our helmet sponsor is putting us in a national spot.', 'The brand on our helmets loved the partnership.'],
    more: ['They\'d like a few players for a shoot, and the exposure alone is worth something.', 'It would run on national TV with our colors in it.', 'Our fans would see the club in a national campaign.'],
    subject: ['A national ad with our club', 'The helmet brand wants us in a spot'],
    preview: ['The helmet brand wants to feature our club…', 'A national spot…'],
  }, { p: 0.15, good: true }),

  notice('fn4', 'fn4_bad', '{cfo_name} (CFO)', 'FINANCE', '💰', 'money', { funds: -20 }, {
    from: 'dept:finance',
    open: ['The local business co-sponsoring the field day backed out.', 'We lost the field day\'s co-sponsor.', 'The field day went ahead without its co-sponsor.'],
    more: ['We carried the event ourselves to keep the grant, and it cost us.', 'The grant\'s terms meant we had to cover the gap.', 'We kept our word to the city, at our own expense.'],
    subject: ['The field day lost its co-sponsor', 'We carried the field day'],
    preview: ['The co-sponsor backed out…', 'We lost the field day\'s co-sponsor…'],
  }, { p: 0.2 }),
  notice('fn4', 'fn4_good', '{cfo_name} (CFO)', 'FINANCE', '💰', 'relations', { atmo: 1 }, {
    from: 'dept:finance',
    open: ['The city\'s field day was a hit.', 'The youth field day went better than anyone planned.', 'The grant\'s field day got great reviews.'],
    more: ['The council mentioned it at its next meeting, by name.', 'The city wants to point to it as a model.', 'Families are still talking about it.'],
    subject: ['The field day was a hit', 'Good news from the field day'],
    preview: ['The city\'s field day was a hit…', 'The field day went better than planned…'],
  }, { p: 0.15, good: true }),

  notice('ag_promo_night', 'ag_promo_night_bad', 'Ticket Office', 'MARKETING', '🎁', 'fans', { atmo: -1 }, {
    from: 'dept:ticket_office',
    open: ['The giveaway shipment came up short for the promotion night.', 'We ran out of giveaways at the gates.', 'The promotion night\'s giveaway didn\'t stretch.'],
    more: ['Hundreds of fans who came for it went home without one, and they let us know.', 'The vendor shorted the order, and the fans at the back of the line felt it.', 'The gates ran dry early. Not the night we promised.'],
    subject: ['The giveaway ran short', 'Not enough giveaways'],
    preview: ['The giveaway came up short…', 'We ran out at the gates…'],
  }, { p: 0.2 }),
  notice('ag_promo_night', 'ag_promo_night_good', 'Ticket Office', 'MARKETING', '🎁', 'fans', { atmo: 1, funds: 20 }, {
    from: 'dept:ticket_office',
    open: ['The promotion night sold out.', 'We sold every seat for the promotion night.', 'The promotion drew a full house.'],
    more: ['The giveaway was a hit, and people are asking where to get one.', 'Walk-up sales were the best of the year.', 'A packed park, and the gate showed it.'],
    subject: ['A sellout for the promotion', 'The promotion night sold out'],
    preview: ['The promotion night sold out…', 'We sold every seat…'],
  }, { p: 0.15, good: true }),

  notice('ag_big_night', 'ag_big_night_bad', 'Marketing', 'MARKETING', '👕', 'fans', { atmo: -1 }, {
    from: 'dept:marketing',
    open: ['The printer got the name wrong on the first batch of shirts.', 'The big-night shirts came back misspelled.', 'The first run of the shirt has a typo.'],
    more: ['A few sold before anyone caught it, and the photos are out there.', 'Fans noticed before we did.', 'It\'s a small thing, but it\'s the kind people remember.'],
    subject: ['A typo on the shirts', 'The shirts came back wrong'],
    preview: ['The printer got the name wrong…', 'The shirts came back misspelled…'],
  }, { p: 0.2 }),
  notice('ag_big_night', 'ag_big_night_good', 'Marketing', 'MARKETING', '👕', 'money', { funds: 25 }, {
    from: 'dept:marketing',
    open: ['The big-night shirt is the team store\'s best seller this month.', 'That shirt is flying off the shelves.', 'The shirt sold through its first run.'],
    more: ['People want more of it, and the margin is good.', 'We\'re reordering, and our share is well ahead.', 'It\'s outselling the regular gear.'],
    subject: ['The shirt is a best seller', 'The big-night shirt sold out'],
    preview: ['The big-night shirt is the best seller…', 'That shirt is flying off the shelves…'],
  }, { p: 0.15, good: true }),

  notice('wt_uniform', 'wt_uniform_bad', 'Partnerships', 'MARKETING', '👕', 'fans', { atmo: -2 }, {
    from: 'dept:partnerships',
    open: ['The fans don\'t like the alternate uniform.', 'The reaction to the new uniform hasn\'t been kind.', 'The alternate uniform is getting panned.'],
    more: ['The comments are rough, and the season-ticket holders are writing in.', 'People are calling it a jersey ad, not a uniform.', 'It\'s become a joke on the fan pages.'],
    subject: ['The fans don\'t like the new uniform', 'A rough reaction to the uniform'],
    preview: ['The fans don\'t like the alternate uniform…', 'The reaction hasn\'t been kind…'],
  }, { p: 0.2 }),
  notice('wt_uniform', 'wt_uniform_good', 'Partnerships', 'MARKETING', '👕', 'money', { atmo: 1, funds: 25 }, {
    from: 'dept:partnerships',
    open: ['The alternate uniform\'s reveal went over big.', 'People love the new uniform.', 'The city-colors uniform is a hit before it\'s been worn.'],
    more: ['Replica pre-orders are the strongest we\'ve had, and fans are already planning their Friday nights.', 'The store can\'t keep the replicas in stock.', 'It\'s on pace to be the best-selling jersey we\'ve had in years.'],
    subject: ['The new uniform caught on', 'A hit with the fans'],
    preview: ['The alternate uniform has caught on…', 'People love the new uniform…'],
  }, { p: 0.15, good: true }),

  notice('od_charity_golf', 'od_charity_golf_bad', 'Partnerships', 'MARKETING', '⛳', 'relations', { ownerTrust: -1 }, {
    from: 'dept:partnerships',
    open: ['Something one of our players said on the course ended up in the sponsor\'s newsletter.', 'A comment from the golf day made the sponsor\'s newsletter.', 'The sponsor\'s newsletter quoted one of our players, and not kindly.'],
    more: ['It was a joke about the bank\'s fees. The owner\'s friends at the bank didn\'t laugh.', 'It read worse in print than it sounded on the course, and the owner heard about it.', 'A throwaway line about the sponsor got printed. The owner got a call.'],
    subject: ['A comment from the golf day', 'The sponsor\'s newsletter'],
    preview: ['A comment from the golf day ended up in print…', 'The sponsor\'s newsletter quoted a player…'],
  }, { p: 0.2 }),
  notice('od_charity_golf', 'od_charity_golf_good', 'Partnerships', 'MARKETING', '⛳', 'money', { funds: 30 }, {
    from: 'dept:partnerships',
    open: ['The golf day sponsor renewed early, and bigger.', 'The sponsor from the golf day wants to do more.', 'The charity golf day turned into a bigger deal.'],
    more: ['They were so pleased with the players that they added to their sponsorship.', 'They upped their commitment on the spot.', 'They renewed before we asked, at a higher level.'],
    subject: ['The sponsor renewed early', 'A bigger deal from the golf day'],
    preview: ['The sponsor renewed early, and bigger…', 'The sponsor wants to do more…'],
  }, { p: 0.15, good: true }),

  notice('od_open_house', 'od_open_house_bad', 'Ticket Office', 'MARKETING', '🎟️', 'fans', { atmo: -1 }, {
    from: 'dept:ticket_office',
    open: ['A season-ticket holder cornered a reporter at the open house.', 'The open house made the paper, for one holder\'s complaint.', 'One holder used the open house to talk to the press about prices.'],
    more: ['The quote about renewal prices ran in the morning paper.', 'It was one voice, but it\'s the one that got printed.', 'The rest of the day went well; that\'s not what ran.'],
    subject: ['A complaint at the open house', 'The open house made the paper'],
    preview: ['A holder cornered a reporter…', 'The open house made the paper…'],
  }, { p: 0.2 }),
  notice('od_open_house', 'od_open_house_good', 'Ticket Office', 'MARKETING', '🎟️', 'money', { funds: 25 }, {
    from: 'dept:ticket_office',
    open: ['Renewals are off to a strong start since the open house.', 'The open house is paying off in renewals.', 'Season-ticket renewals jumped after the open house.'],
    more: ['Holders who came are renewing early, and some are adding seats.', 'The early numbers are the best in years.', 'Word got around, and the renewals followed.'],
    subject: ['Renewals are off to a strong start', 'The open house paid off'],
    preview: ['Renewals are off to a strong start…', 'The open house is paying off…'],
  }, { p: 0.15, good: true }),
];
