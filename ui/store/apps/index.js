import * as ambient from './ambient.js';
import * as breathe from './breathe.js';
import * as calculator from './calculator.js';
import * as clock from './clock.js';
import * as converter from './converter.js';
import * as merge from './merge.js';
import * as notes from './notes.js';
import * as radio from './radio.js';
import * as snake from './snake.js';
import * as streaming from './streaming.js';
import * as weather from './weather.js';

// Each store app module exports render(context) for its markup and mount(context) for its behavior.
export const appModules = { ambient, breathe, calculator, clock, converter, merge, notes, radio, snake, streaming, weather };
