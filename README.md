# Matiks SFX vote site

Static site (GitHub Pages, served from `/docs`) that writes votes to a Firebase Realtime Database over its REST API.
Voters enter a name, hear each clip's two versions as "1" and "2" (order randomised per person, fixed on refresh),
and pick one or "no preference". Each pick saves immediately and can be changed.

## One-time setup
1. console.firebase.google.com -> Add project (Analytics off is fine).
2. Build -> Realtime Database -> Create database (any region, start in locked mode).
3. Rules tab -> paste `database.rules.json` -> Publish. (Public can write votes, nobody can read or delete.)
4. Data tab: copy the database URL at the top into `docs/config.js`.
5. Push to GitHub, Settings -> Pages -> Deploy from branch `main`, folder `/docs`.
6. Share `https://<you>.github.io/<repo>/`.

## Reading results
Firebase console -> Realtime Database -> Data -> `votes` -> three dots -> Export JSON, then
`python3 scripts/tally.py votes.json`. `choice` is the real version (A = yours, B = contrast).

## Rebuilding videos
`python3 scripts/build.py` re-copies `~/Documents/Matiks/sfx_vote/VOTE_VIDEOS` into `docs/videos` under hashed names and rewrites `docs/clips.js`.
The two `.mov` files (M1 A, R1 A) get an AAC-audio web copy; picture untouched.
