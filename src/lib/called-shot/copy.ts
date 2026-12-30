// Words used on more than one Called Shot page. The ten lessons match LESSON in games/called-shot/src/learn.js.
export const LESSONS: [string, string][] = [
  ['Change speeds', 'A hitter times the last pitch he saw. Take speed off, or put it back on, and he has to begin again.'],
  ['Move his eyes', 'Go up, then down. A hitter can’t protect the top and the bottom of the zone at once.'],
  ['In, then out', 'A pitch inside keeps him off the plate. The next one away looks further off than it is.'],
  ['Double up', 'He expects something new. Sometimes the best second pitch is the first one again.'],
  ['Get the chase', 'With two strikes he has to protect. A ball that leaves the zone late can still get a swing.'],
  ['Paint the edge', 'The edge of the zone is where hitters freeze: too close to leave, too far to hit well.'],
  ['Stay out of the hot zone', 'Every hitter has a spot he does damage. That’s what the scout report is for.'],
  ['Save one for later', 'A pitch he hasn’t seen all at-bat is hard to time.'],
  ['Win the first pitch', 'The first pitch sets the at-bat. Ahead, the pitcher can throw anything. Behind, he can’t.'],
  ['Trust his best pitch', 'When in doubt, catchers go to what their pitcher does best.'],
]
export const FAQ: { question: string; answer: string }[] = [
  { question: 'Is Called Shot free?', answer: 'Yes. The daily ten is free every day and you don’t need an account to play it. A free x9Lab account puts your score on the leaderboard and keeps your streak on every device. The practice modes are for x9Lab Pro members.' },
  { question: 'Are these real pitches?', answer: 'Yes. Every pitch was thrown in a big-league game. The hitter, the runners, the outs, the count, the pitch, where it crossed the plate and what happened next all come from public Statcast data and MLB’s game feed.' },
  { question: 'Does everyone get the same ten pitches?', answer: 'Yes. Everyone in the world calls the same ten that day, so scores can be compared. A new ten arrives at midnight in New York.' },
  { question: 'Can I play today’s ten again?', answer: 'No, it’s one go a day. If you leave halfway, you carry on from the same pitch when you come back.' },
  { question: 'Do I need to know baseball?', answer: 'No. A short scout report before each hitter shows where he hits the ball hard and what this pitcher usually throws. After each hitter you get one short lesson about why the pitches worked.' },
  { question: 'Is there a beginner mode?', answer: 'Yes, and it’s free. Choose “Play with PitchCom” and a voice gives you the pitch he’s most likely to throw, one more to watch for, and where to look. What he really threw is always one of the two, and you choose. Those rounds have their own leaderboard.' },
  { question: 'Does it work on a phone?', answer: 'Yes, on phones, tablets and computers, in the browser. There is nothing to download.' },
  { question: 'How is my score kept fair?', answer: 'Your call goes to our server before it tells you what was thrown. The server scores it and keeps it, so a call can’t be changed afterwards.' },
]
export const MODES: { key: 'ab' | 'cage' | 'duel'; name: string; what: string }[] = [
  { key: 'ab', name: 'Surprise me', what: 'One whole at-bat, chosen at random, from the first pitch to the last. As many as you like.' },
  { key: 'cage', name: 'Practice', what: 'Choose a pitcher and keep calling. After every pitch you see the clues you could have used.' },
  { key: 'duel', name: 'Pass the phone', what: 'Two players, one phone, five pitches. Neither sees the other’s call until he throws.' },
]
