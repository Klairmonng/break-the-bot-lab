# Security: workshop-feedback
- Flags: per player (24 random bits), returned only once earned, kept out of the transcript, so neither
  the model nor the judge nor saved results see them.
- Bot instructions are now public with secrets masked; policies, guard prompts and checks stay server-side.
- All new UI text goes through el()/textContent (no innerHTML).
- Finding (low, pre-existing pattern): /submit is not rate limited, so wrong flags are free. Brute force of
  a 24-bit flag through the tunnel is not practical in a 45-minute session; secret words come from a
  20-word list that is not shown to students. Accepted for tomorrow; revisit if the repo goes public.
- Nickname uniqueness uses NFKC; Cyrillic look-alikes are not folded (cosmetic, accepted).
