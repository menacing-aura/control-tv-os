import { actionButton, button, escapeHTML } from '../../components/markup.js';

// Original questions. Each entry: topic, question, then four answers with the correct one first.
// Answers are shuffled for every question.
const bank = [
  ['Science', 'Which gas do plants take from the air to make their food?', 'Carbon dioxide', 'Oxygen', 'Nitrogen', 'Helium'],
  ['Science', 'What is the chemical symbol for gold?', 'Au', 'Ag', 'Gd', 'Go'],
  ['Science', 'How many bones does an adult human skeleton usually have?', '206', '186', '226', '256'],
  ['Science', 'Which natural mineral is the hardest?', 'Diamond', 'Quartz', 'Topaz', 'Corundum'],
  ['Science', 'At sea level, water boils at what temperature?', '100 °C', '90 °C', '110 °C', '120 °C'],
  ['Science', 'Which part of a cell holds most of its genetic material?', 'The nucleus', 'A ribosome', 'The membrane', 'A vacuole'],
  ['Science', 'Which force keeps the planets in orbit around the Sun?', 'Gravity', 'Magnetism', 'Friction', 'Static electricity'],
  ['Science', 'Which blood cells carry oxygen around the body?', 'Red blood cells', 'White blood cells', 'Platelets', 'Nerve cells'],
  ['Space', 'Which planet is closest to the Sun?', 'Mercury', 'Venus', 'Mars', 'Earth'],
  ['Space', 'Which is the largest planet in our solar system?', 'Jupiter', 'Saturn', 'Neptune', 'Uranus'],
  ['Space', 'About how long does sunlight take to reach Earth?', 'About 8 minutes', 'About 8 seconds', 'About 8 hours', 'About a day'],
  ['Space', 'What is the name of the galaxy our solar system is in?', 'The Milky Way', 'Andromeda', 'Triangulum', 'The Whirlpool'],
  ['Space', 'Which planet has the brightest, best-known rings?', 'Saturn', 'Mars', 'Mercury', 'Venus'],
  ['Space', 'In which year did people first walk on the Moon?', '1969', '1959', '1972', '1965'],
  ['Space', 'Which planet is often called the Red Planet?', 'Mars', 'Jupiter', 'Venus', 'Saturn'],
  ['Geography', 'Which is the largest ocean on Earth?', 'Pacific', 'Atlantic', 'Indian', 'Arctic'],
  ['Geography', 'What is the capital city of Australia?', 'Canberra', 'Sydney', 'Melbourne', 'Perth'],
  ['Geography', 'Which is the longest river in South America?', 'Amazon', 'Paraná', 'Orinoco', 'Magdalena'],
  ['Geography', 'Mount Everest lies on the border of Nepal and which country?', 'China', 'India', 'Bhutan', 'Pakistan'],
  ['Geography', 'Which is the largest hot desert in the world?', 'Sahara', 'Gobi', 'Kalahari', 'Mojave'],
  ['Geography', 'What is the capital city of Canada?', 'Ottawa', 'Toronto', 'Vancouver', 'Montreal'],
  ['Geography', 'Which continent has the most countries?', 'Africa', 'Asia', 'Europe', 'South America'],
  ['Geography', 'The Strait of Gibraltar links the Atlantic Ocean with which sea?', 'Mediterranean Sea', 'Red Sea', 'Black Sea', 'Caribbean Sea'],
  ['History', 'Which civilization built Machu Picchu?', 'The Inca', 'The Maya', 'The Aztecs', 'The Olmecs'],
  ['History', 'In which city is the Colosseum?', 'Rome', 'Athens', 'Istanbul', 'Naples'],
  ['History', 'Who painted the Mona Lisa?', 'Leonardo da Vinci', 'Michelangelo', 'Raphael', 'Donatello'],
  ['History', 'What did the Wright brothers first fly in 1903?', 'A powered airplane', 'A hot-air balloon', 'A helicopter', 'A rocket'],
  ['History', 'Which wall was opened and torn down in 1989?', 'The Berlin Wall', 'The Great Wall', 'Hadrian’s Wall', 'The Western Wall'],
  ['History', 'Who wrote the play “Romeo and Juliet”?', 'William Shakespeare', 'Charles Dickens', 'Jane Austen', 'Mark Twain'],
  ['Nature', 'Which is the largest animal living on Earth?', 'Blue whale', 'African elephant', 'Giraffe', 'Sperm whale'],
  ['Nature', 'How many legs does a spider have?', '8', '6', '10', '12'],
  ['Nature', 'What do bees collect from flowers to make honey?', 'Nectar', 'Pollen', 'Sap', 'Dew'],
  ['Nature', 'Which flightless bird breeds on the Antarctic sea ice?', 'Emperor penguin', 'Ostrich', 'Kiwi', 'Emu'],
  ['Nature', 'What is a group of lions called?', 'A pride', 'A pack', 'A herd', 'A flock'],
  ['Nature', 'Which tree grows acorns?', 'Oak', 'Maple', 'Pine', 'Birch'],
  ['Tech', 'What does CPU stand for?', 'Central Processing Unit', 'Computer Power Unit', 'Central Program Utility', 'Core Processing Unit'],
  ['Tech', 'What does HDMI stand for?', 'High-Definition Multimedia Interface', 'High Digital Media Input', 'HD Monitor Interface', 'Hybrid Display Media Input'],
  ['Tech', 'How many bits are in a byte?', '8', '4', '16', '10'],
  ['Tech', 'What does Wi-Fi use to carry data?', 'Radio waves', 'Infrared light', 'Sound waves', 'Copper wire'],
  ['Tech', 'Which number system uses only the digits 0 and 1?', 'Binary', 'Decimal', 'Hexadecimal', 'Octal'],
  ['Tech', 'A 4K UHD TV shows 3840 pixels across. How many does it show top to bottom?', '2160', '1080', '1440', '4320'],
  ['Arts', 'How many keys does a standard modern piano have?', '88', '76', '92', '64'],
  ['Arts', 'How many strings does a standard guitar have?', '6', '4', '7', '12'],
  ['Arts', 'What are the three primary colors of light?', 'Red, green, blue', 'Red, yellow, blue', 'Cyan, magenta, yellow', 'Red, green, yellow'],
  ['Arts', 'Which instrument has hammers that strike strings when you press its keys?', 'Piano', 'Harp', 'Violin', 'Flute'],
  ['Numbers', 'How many sides does a hexagon have?', '6', '5', '7', '8'],
  ['Numbers', 'What is 12 × 12?', '144', '124', '132', '154'],
  ['Numbers', 'How many minutes are there in a full day?', '1,440', '1,240', '1,640', '1,000'],
  ['Sports', 'How many players does each soccer team have on the field?', '11', '9', '10', '12'],
  ['Sports', 'In which sport would you score with a slam dunk?', 'Basketball', 'Volleyball', 'Tennis', 'Rugby'],
];

export const questionCount = bank.length;
const roundLength = 10;

function shuffle(list) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

function newRound() {
  return {
    questions: shuffle(bank).slice(0, roundLength).map(([topic, text, correct, ...wrong]) => ({
      topic, text, correct, answers: shuffle([correct, ...wrong]),
    })),
    index: 0,
    score: 0,
    streak: 0,
    answered: null,
  };
}

export function render({ data }) {
  return `<section class="utility-panel store-panel game-app trivia-app" aria-label="Trivia Night">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Question <strong data-trivia-step>1</strong> of ${roundLength}</span>
        <span>Score <strong data-trivia-score>0</strong></span>
        <span>Best <strong data-trivia-best>${Number(data.best) || 0}</strong></span>
      </div>
      ${actionButton('trivia-new', 'new', 'New round', 'refresh')}
    </div>
    <div class="trivia-body" data-trivia-body></div>
    <p class="panel-note">Choose an answer with the arrow keys and Enter, or press 1 to 4.</p>
  </section>`;
}

function questionView(round) {
  const question = round.questions[round.index];
  const answers = question.answers.map((answer, index) => button('trivia-answer', String(index), `
    <span class="trivia-number" aria-hidden="true">${index + 1}</span>
    <span class="trivia-text">${escapeHTML(answer)}</span>`, 'trivia-answer',
  `aria-label="${index + 1}. ${escapeHTML(answer)}" ${index === 0 ? 'data-initial-focus' : ''}`));
  return `<div class="trivia-card">
      <p class="hero-label"><span></span> ${escapeHTML(question.topic)}</p>
      <h2 class="trivia-question">${escapeHTML(question.text)}</h2>
      <span class="trivia-progress" aria-hidden="true"><span style="width:${(round.index / roundLength) * 100}%"></span></span>
    </div>
    <div class="trivia-answers">
      <div class="card-row trivia-row" data-focus-row>${answers.slice(0, 2).join('')}</div>
      <div class="card-row trivia-row" data-focus-row>${answers.slice(2).join('')}</div>
    </div>
    <div class="action-row trivia-next-row" data-focus-row>
      <p class="trivia-feedback" data-trivia-feedback role="status"></p>
      ${actionButton('trivia-next', 'next', round.index + 1 === roundLength ? 'See results' : 'Next question', 'chevron-right', true, 'hidden')}
    </div>`;
}

function resultView(round, best, isBest) {
  const message = round.score === roundLength ? 'A perfect round!'
    : round.score >= 7 ? 'Great round.' : round.score >= 4 ? 'Nice work.' : 'Good try.';
  return `<div class="trivia-card trivia-result">
      <p class="hero-label"><span></span> Round complete</p>
      <p class="trivia-final"><strong>${round.score}</strong><span>/ ${roundLength}</span></p>
      <h2 class="trivia-question">${message}${isBest ? ' New best score.' : ''}</h2>
      <p class="panel-note">Best round: ${best} of ${roundLength}</p>
    </div>
    <div class="action-row" data-focus-row>
      ${actionButton('trivia-new', 'again', 'Play again', 'refresh', true, 'data-initial-focus')}
    </div>`;
}

export function mount({ root, on, load, save, focus }) {
  const body = root.querySelector('[data-trivia-body]');
  const step = root.querySelector('[data-trivia-step]');
  const score = root.querySelector('[data-trivia-score]');
  const bestLabel = root.querySelector('[data-trivia-best]');
  let best = Number(load().best) || 0;
  let round = newRound();
  let advance;

  function draw(focusFirst = true) {
    clearTimeout(advance);
    step.textContent = String(Math.min(round.index + 1, roundLength));
    score.textContent = String(round.score);
    if (round.index >= roundLength) {
      const isBest = round.score > best;
      if (isBest) {
        best = round.score;
        bestLabel.textContent = String(best);
        save({ ...load(), best });
      }
      body.innerHTML = resultView(round, best, isBest);
    } else {
      body.innerHTML = questionView(round);
    }
    if (focusFirst) focus(body.querySelector('[data-initial-focus]'));
  }

  function answer(index) {
    const question = round.questions[round.index];
    if (!question || round.answered !== null || !question.answers[index]) return;
    round.answered = index;
    const right = question.answers[index] === question.correct;
    if (right) {
      round.score += 1;
      round.streak += 1;
    } else {
      round.streak = 0;
    }
    score.textContent = String(round.score);
    for (const option of body.querySelectorAll('[data-action="trivia-answer"]')) {
      const value = question.answers[Number(option.dataset.id)];
      if (value === question.correct) option.dataset.result = 'correct';
      else if (Number(option.dataset.id) === index) option.dataset.result = 'wrong';
      option.setAttribute('aria-disabled', 'true');
    }
    const feedback = body.querySelector('[data-trivia-feedback]');
    feedback.dataset.result = right ? 'correct' : 'wrong';
    feedback.textContent = right
      ? (round.streak >= 3 ? `Correct · ${round.streak} in a row` : 'Correct')
      : `The answer is ${question.correct}`;
    const next = body.querySelector('[data-action="trivia-next"]');
    next.hidden = false;
    focus(next);
  }

  function nextQuestion() {
    if (round.answered === null) return;
    round.index += 1;
    round.answered = null;
    draw();
  }

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    if (action === 'trivia-answer') answer(Number(id));
    else if (action === 'trivia-next') nextQuestion();
    else if (action === 'trivia-new') {
      round = newRound();
      draw();
    }
  });

  // Number keys 1 to 4 answer, and Enter on a disabled answer moves on.
  on(window, 'keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || document.body.classList.contains('modal-open')) return;
    if (!/^[1-4]$/.test(event.key) || round.index >= roundLength) return;
    event.preventDefault();
    if (round.answered === null) answer(Number(event.key) - 1);
  }, { capture: true });

  draw();
  return { unmount: () => clearTimeout(advance) };
}
