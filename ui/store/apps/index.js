import * as ambient from './ambient.js';
import * as blackjack from './blackjack.js';
import * as blockdrop from './blockdrop.js';
import * as breathe from './breathe.js';
import * as calculator from './calculator.js';
import * as circuit from './circuit.js';
import * as clock from './clock.js';
import * as converter from './converter.js';
import * as four from './four.js';
import * as merge from './merge.js';
import * as netcheck from './netcheck.js';
import * as notes from './notes.js';
import * as paint from './paint.js';
import * as pong from './pong.js';
import * as radio from './radio.js';
import * as snake from './snake.js';
import * as streaming from './streaming.js';
import * as sudoku from './sudoku.js';
import * as sysinfo from './sysinfo.js';
import * as terminal from './terminal.js';
import * as trivia from './trivia.js';
import * as weather from './weather.js';
import * as worldclock from './worldclock.js';

// Each store app module exports render(context) for its markup and mount(context) for its behavior.
export const appModules = {
  ambient, blackjack, blockdrop, breathe, calculator, circuit, clock, converter, four, merge, netcheck, notes, paint, pong, radio, snake, streaming, sudoku, sysinfo, terminal, trivia, weather, worldclock,
};
