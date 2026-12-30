// stand-in for @minecraft/server-ui: a form is answered from a queue per player name
export const ui = { queues: new Map(), shown: [], delay: 2 };
import { system } from './server.mjs';
export class ActionFormData {
  constructor() { this._t = ''; this._b = ''; this._buttons = []; }
  title(t) { this._t = String(t); return this; }
  body(t) { this._b = String(t); return this; }
  button(t, icon) { this._buttons.push(String(t)); return this; }
  show(player) {
    if (!player || !player.isValid) throw new Error('player gone');
    const q = ui.queues.get(player.name) || [];
    const a = q.length ? q.shift() : 'cancel';
    ui.shown.push({ p: player.name, title: this._t, buttons: this._buttons.slice(), answer: a });
    let resp;
    if (a === 'cancel' || a === undefined) resp = { canceled: true, cancelationReason: 'UserClosed', selection: undefined };
    else { const i = typeof a === 'number' ? a : a.i; resp = { canceled: false, selection: i }; }
    const wait = (a && typeof a === 'object' && a.wait) ? a.wait : ui.delay;
    return new Promise((resolve) => { system.runTimeout(() => resolve(resp), wait); });
  }
}
