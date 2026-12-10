# Matiks SFX vote site

Static site on GitHub Pages. Votes are written to a Supabase table.
Voters enter a name, hear each clip's two versions as "1" and "2" (order randomised per person and fixed on refresh),
and pick one or "no preference". Each pick is saved immediately and can be changed.

## One-time setup
1. supabase.com -> New project (free). Wait for it to finish.
2. SQL Editor -> paste `supabase.sql` -> Run.
3. Project Settings -> API: copy the Project URL and the `anon` public key into `docs/config.js`.
4. Push to GitHub, then Settings -> Pages -> Deploy from branch `main`, folder `/docs`.
5. Share `https://<you>.github.io/<repo>/`.

## Reading results
Supabase dashboard -> Table Editor -> `votes` (export CSV) and the `tally` view (per-clip A/B counts).
`choice` is the real version (A = yours, B = contrast); `shown_first` says which was labelled "1".

## Rebuilding videos
`python3 scripts/build.py` re-copies `~/Documents/Matiks/sfx_vote/VOTE_VIDEOS` into `docs/videos` under hashed names and rewrites `docs/clips.js`.
The two `.mov` files (M1 A, R1 A) get an AAC-audio web copy; the picture is untouched.
