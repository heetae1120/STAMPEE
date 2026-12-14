// The session boundary must be ready before the first client render.
// The public Pages build never imports this module.
import {mount} from './main';
import Gate from './auth/Gate';
import Measurement from './Measurement';

mount(document.querySelector('meta[name="stampy-auth"]') ? {Gate, Measurement} : undefined);
