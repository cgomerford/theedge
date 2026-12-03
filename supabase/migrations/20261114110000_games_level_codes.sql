-- games.level: the Pitch Shape Lab and the MLB test call the Florida State League "fsl" (the Single-A league with pitch tracking), not just "a", so the games table has to be able to say it. Same level codes as
-- pitch_shape_*_milb (aaa, fsl, st, afl) plus the untracked levels. Run after 20261114100000_lab_foundation.sql.
alter table games drop constraint if exists games_level_check;
alter table games add constraint games_level_check check (level in ('mlb', 'aaa', 'aa', 'higha', 'a', 'fsl', 'rk', 'afl', 'st'));
