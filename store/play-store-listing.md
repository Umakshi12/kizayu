# Kizayu: Google Play listing

Copy each part into Play Console. Check every answer against how you actually run the app before you submit.

## Store listing

**App name** (30 characters max)
Kizayu: Family, Safety & Study

**Short description** (80 characters max)
Private family circles with SOS, health, habits, brain games and a study planner.

**Full description**

Kizayu keeps your family close, safe and on track, in private circles that only the people you invite can see.

STAY CLOSE
• Private circles for family and friends, with a shared feed, stories and group chat
• Shared photo albums and an "On this day" strip of memories
• A family calendar for birthdays, anniversaries and plans, with Going / Maybe / Can't replies
• Shared lists for groceries and to-dos

STAY SAFE
• SOS: one tap alerts your circles and emergency contacts with your location and a private live link
• Safe walk: set a timer before you travel. If you don't check in, your family is alerted
• Share your location with the circle you choose, for as long as you choose
• An emergency card with blood group, allergies and who to call

STAY HEALTHY
• A health vault for vitals, medicines and records, with daily medicine reminders
• Your family is told if an important dose is missed
• Chat with your family doctor
• Walks, runs and rides with family challenges and a weekly leaderboard
• Daily habits with streaks

STUDY BETTER
• Brain Gym: a 30 second math sprint, a memory matrix, a focus test and quant and logic puzzles. Earn XP and keep a daily streak
• Aaj Ka Plan: a weekly timetable with reminders, assignments with one tap scheduling, a syllabus tracker with exam countdown, and a vault for notes and formulas
• Kizayu Buddy: a friendly study companion for planning your day, quick quizzes and a bit of motivation

FOR THE WHOLE FAMILY
• Chores and rewards: kids earn points that parents approve
• Badges for real progress
• Games to play together

PRIVATE BY DESIGN
Your circles are invite only. Location is shared only when you turn it on. You can delete your account and all your data at any time, in the app or at https://kizayu.onrender.com/delete-account.

Kizayu is not a medical device and does not replace emergency services. In an emergency, call your local emergency number.

**Category:** Lifestyle (or Parenting)
**Contact email:** your support email (the server shows `SUPPORT_EMAIL`, currently support@kizayu.app, so make sure that inbox exists or change it)
**Privacy policy:** https://kizayu.onrender.com/privacy
**Account deletion URL:** https://kizayu.onrender.com/delete-account

## Graphics you need
- App icon: 512 × 512 PNG (export from `mobile/assets/icon.png`)
- Feature graphic: 1024 × 500 PNG
- Phone screenshots: at least 2, ideally 6 to 8. Suggested screens: Home feed, SOS, Safety map, Health vault, Brain Gym, Aaj Ka Plan, Kizayu Buddy, Family calendar

## App access (for Google's reviewers)
"All features need sign-in." Create a reviewer account and give its email and password here. Put it in a circle with a second test account so the family features have something to show.

## Ads
No, the app has no ads.

## Content rating (questionnaire)
- No violence, sexual content, gambling or drugs
- Users can talk to each other: **Yes** (chat inside private, invite-only circles)
- Shares location with other users: **Yes**
- Expected rating: around Teen / 12+

## Target audience
13 and over. Do **not** tick under-13 age groups, because that brings in the Families policy and its extra rules.

## Data safety (draft answers)
Data is **encrypted in transit**: Yes. Users **can request deletion**: Yes (in the app and at the deletion URL).
Is data **shared** with third parties? No. Hosting, storage and push delivery providers process data on your behalf, which Google does not count as sharing.

| Data type | Collected | Why | Optional? |
|---|---|---|---|
| Name, email, phone number | Yes | Account management | Phone is optional |
| User IDs | Yes | Account management | No |
| Precise location | Yes | App functionality (location sharing, SOS, safe walk, workouts) | Yes, only when the user turns it on |
| Photos and videos | Yes | App functionality (posts, albums, SOS clips, study notes) | Yes |
| Audio | Yes | App functionality (SOS audio clips) | Yes |
| Messages (chat) | Yes | App functionality | Yes |
| Health info (vitals, medicines, records) | Yes | App functionality | Yes |
| Fitness info (workouts, steps) | Yes | App functionality | Yes |
| Calendar events (family calendar) | Yes | App functionality | Yes |
| App activity (study, habits, brain games) | Yes | App functionality | Yes |

## Permissions to declare
- **Location (foreground only):** sharing location with circles, SOS and safe walk, recording workouts. Background location is blocked in the app.
- **Camera and microphone:** taking photos, and recording SOS video and audio clips.
- **Notifications:** reminders and family alerts.

## Before you submit
- Sign in on a phone with the reviewer account and check it works
- Make sure `SMTP_URL` is set on Render so password reset emails arrive
- New personal developer account: run Closed testing with at least 12 testers for 14 days, then apply for production
