
// =====================================================================================================
// ==== CPTEST HOOK - appended by tools/bds/play/run_play.sh. NOT part of the shipped pack.        ====
// ==== Everything above this banner is the script under test, byte for byte.                       ====
// ==== It (1) prints saved data on request, (2) prints the chat lines the script sends,            ====
// ==== (3) answers the script's menus from a queue (nobody can press a button for a simulated      ====
// ==== player). The real title()/body()/button() calls still run on the real engine.               ====
// ==== (4) tells the tester pack (script events) which chat lines, sounds, action-bar lines and    ====
// ==== commands the script sends, and lets it read / set what a machine holds.                     ====
// ==== (5) can move the SCRIPT's clock (Date.now) on request - a device clock that is set back.     ====
// =====================================================================================================
(function cptestHook() {
    const say = (s) => console.warn("[CPTEST] " + s);
    const realNow = Date.now; let skew = 0;
    Date.now = () => realNow() + skew;        // the script's clock (this pack only; the tester pack keeps the real one)
    const queues = new Map();                 // player name -> answers still to give
    const meta = new WeakMap();               // form object -> what the script put on it
    const open = new Map();                   // player name -> closes the menu that stays open
    const UM = mc && mcui.UIManager && mcui.UIManager.prototype, realClose = UM && UM.closeAllForms;
    if (realClose) UM.closeAllForms = function (player) {
        const r = realClose.apply(this, arguments); let n = "?"; try { n = player.name; } catch (e) {}
        say("CLOSE ALL FORMS of " + n); note("cmd", { cmd: "closeAllForms " + n, ok: true });
        const f = open.get(n); open.delete(n); if (f) system.runTimeout(f, 1);
        return r;
    }; else say("HOOK ERROR no UIManager.closeAllForms");
    const cfg = { delay: 2, real: false, msgs: true, forms: true };
    const P = ActionFormData.prototype;
    const real = { title: P.title, body: P.body, button: P.button, show: P.show };
    const note = (kind, obj) => { try { system.sendScriptEvent("cptest:" + kind, JSON.stringify(obj)); } catch (e) { say("HOOK ERROR " + kind + " event not sent: " + e); } };
    const rec = (f) => { let x = meta.get(f); if (!x) { x = { title: "", body: "", buttons: [], icons: [] }; meta.set(f, x); } return x; };
    P.title = function (t) { rec(this).title = String(t); return real.title.apply(this, arguments); };
    P.body = function (t) { rec(this).body = String(t); return real.body.apply(this, arguments); };
    P.button = function (t, icon) { const x = rec(this); x.buttons.push(String(t)); x.icons.push(icon === undefined ? "" : String(icon)); return real.button.apply(this, arguments); };
    // THE FORM BOUNDARY: instead of waiting for a screen nobody can press, answer from the queue.
    P.show = function (player) {
        if (!player || !player.isValid) return real.show.apply(this, arguments);       // let the real engine complain about a gone player
        const x = rec(this), name = player.name;
        const q = queues.get(name) || [];
        const a = q.length ? q.shift() : undefined;
        let resp, how;
        if (a === undefined || a === null || a === "cancel") {
            resp = { canceled: true, cancelationReason: "UserClosed", selection: undefined };
            how = a === "cancel" ? "CLOSED (queued)" : "CLOSED (nothing queued)";
        } else if (a === "busy") {                                                      // the game could not show it (the player had the chat open)
            resp = { canceled: true, cancelationReason: "UserBusy", selection: undefined }; how = "BUSY (queued)";
        } else if (a === "open") {                                                      // stays on the screen until the script closes it (uiManager.closeAllForms)
            resp = { canceled: true, cancelationReason: "UserClosed", selection: undefined }; how = "STAYS OPEN (queued)";
        } else if (a === "reject") {
            resp = null; how = "REJECTED (queued)";
        } else {
            const i = typeof a === "number" ? a : a.i;
            const label = x.buttons[i];
            how = "PRESS #" + i + " " + JSON.stringify(label);
            if (typeof a === "object" && a.expect !== undefined && a.expect !== label) how += " !!MISMATCH expected " + JSON.stringify(a.expect);
            resp = { canceled: false, cancelationReason: undefined, selection: i };
        }
        if (cfg.forms) say("FORM to=" + name + " title=" + JSON.stringify(x.title) + " bodyLen=" + x.body.length + " buttons=" + x.buttons.length + " -> " + how);
        // lets the tester pack see the menus: title, number of buttons, the first 12 button texts and pictures (a script event holds about 2000 letters)
        try { system.sendScriptEvent("cptest:form", JSON.stringify({ p: name, title: x.title, buttons: x.buttons.length, pictures: x.icons.filter(Boolean).length,
                                                                    b: x.buttons.slice(0, 12).map((t) => t.slice(0, 48)), i: x.icons.slice(0, 12) })); }
        catch (e) { say("HOOK ERROR form event not sent: " + e); }
        if (cfg.real) {                                                                 // optional: also hand the very same form to the real engine
            const t0 = system.currentTick, tag = "REALSHOW to=" + name + " title=" + JSON.stringify(x.title) + " buttons=" + x.buttons.length + " bodyLen=" + x.body.length;
            try {
                real.show.apply(this, arguments).then(
                    (r) => say(tag + " RESOLVED after " + (system.currentTick - t0) + " ticks canceled=" + r.canceled + " reason=" + r.cancelationReason + " selection=" + r.selection),
                    (e) => say(tag + " REJECTED after " + (system.currentTick - t0) + " ticks: " + e));
                say(tag + " accepted by the real engine (now pending)"); note("real", { title: x.title, buttons: x.buttons.length, ok: true });
            } catch (e) { say(tag + " THREW " + e); note("real", { title: x.title, buttons: x.buttons.length, ok: false, err: String(e) }); }
        }
        const wait = (a && typeof a === "object" && a.wait) ? a.wait : cfg.delay;          // { i: 3, wait: 75 } = the press comes 75 ticks later
        if (a === "open") return new Promise((resolve) => { open.set(name, () => resolve(resp)); });
        return new Promise((resolve, reject) => { system.runTimeout(() => (resp ? resolve(resp) : reject(new Error("cptest: rejected"))), wait); });
    };
    const realSend = mc.Player.prototype.sendMessage;
    mc.Player.prototype.sendMessage = function (msg) {
        if (cfg.msgs) { let n = "?"; try { n = this.name; } catch (e) {} say("MSG to=" + n + " " + JSON.stringify(msg)); if (typeof msg === "string") note("msg", { p: n, m: msg.slice(0, 300) }); }
        return realSend.apply(this, arguments);
    };
    // sounds, action-bar lines and commands: reported, then done for real
    const nameOf = (p) => { try { return p.name; } catch (e) { return "?"; } };
    const dimPlay = mc.Dimension.prototype.playSound;
    mc.Dimension.prototype.playSound = function (id, loc, o) { note("sound", { id, at: "world", x: loc && loc.x, y: loc && loc.y, z: loc && loc.z, v: o && o.volume }); return dimPlay.apply(this, arguments); };
    const plPlay = mc.Player.prototype.playSound;
    mc.Player.prototype.playSound = function (id) { note("sound", { id, at: nameOf(this) }); return plPlay.apply(this, arguments); };
    const bar = mc.ScreenDisplay.prototype.setActionBar;
    mc.ScreenDisplay.prototype.setActionBar = function (t) { note("bar", { m: String(t) }); return bar.apply(this, arguments); };
    const runCmd = mc.Entity.prototype.runCommand;
    mc.Entity.prototype.runCommand = function (cmd) {
        let r;
        try { r = runCmd.apply(this, arguments); } catch (e) { note("cmd", { cmd, ok: false, err: String(e) }); throw e; }
        note("cmd", { cmd, ok: true, n: r && r.successCount });
        return r;
    };
    system.afterEvents.scriptEventReceive.subscribe((ev) => {
        try {
            if (ev.id === "cptest:answer") {
                const d = JSON.parse(ev.message);
                const q = d.reset ? [] : (queues.get(d.p) || []);
                for (const a of d.a) q.push(a);
                queues.set(d.p, q);
            } else if (ev.id === "cptest:clock") {               // { ms: -600000 } = the device clock now runs 10 minutes behind
                skew = JSON.parse(ev.message).ms; say("CLOCK moved by " + skew + " ms");
            } else if (ev.id === "cptest:cfg") {
                Object.assign(cfg, JSON.parse(ev.message)); say("CFG " + JSON.stringify(cfg));
            } else if (ev.id === "cptest:state") {                // the tester asks for the script's own notes (answered with a script event)
                const machines = {};
                for (const id of world.getDynamicPropertyIds()) if (id.startsWith("cpm:")) { try { machines[id] = JSON.parse(world.getDynamicProperty(id)); } catch (e) { machines[id] = "ERR " + e; } }
                system.sendScriptEvent("cptest:state_is", JSON.stringify({ ask: ev.message, uiSel: [...uiSel.entries()], machineTap: machineTap.size, lastPress: lastPress.size, machines, animating: [...animating], moving: [...movingSet()], movingSaved: world.getDynamicProperty(MOVING_KEY) }));
            } else if (ev.id === "cptest:animate") {              // the tester sets a machine block moving, as a tap would: { w: {dim,x,y,z}, cycles, swing }
                const d = JSON.parse(ev.message), b = blockAt(d.w);
                if (b) animate(b, d.cycles, d.swing); else say("ANIMATE: nothing loaded at " + JSON.stringify(d.w));
            } else if (ev.id === "cptest:machine") {              // the tester sets what a machine holds: { mid, w: {dim,x,y,z}, set: {...} } or { wipe: true }
                const d = JSON.parse(ev.message);
                if (d.wipe) { for (const id of world.getDynamicPropertyIds()) if (id.startsWith("cpm:")) world.setDynamicProperty(id, undefined); }
                else saveState(d.w, Object.assign(loadState(d.mid, d.w), d.set));
            } else if (ev.id === "cptest:dump") {
                let g; try { g = world.getDynamicProperty("cp:grills"); } catch (e) { g = "ERR " + e; }
                let ids; try { ids = JSON.stringify(world.getDynamicPropertyIds()); } catch (e) { ids = "ERR " + e; }
                say("DUMP " + ev.message + " | cp:grills=" + (g === undefined ? "(not set)" : g) + " | animating=" + JSON.stringify([...animating]) + " | lastTap entries=" + lastTap.size + " | recentEats=" + JSON.stringify([...recentEats].map(([k, v]) => v.map((e) => e.id))) + " | world dynamic property ids=" + ids);
            }
        } catch (e) { say("HOOK ERROR " + e + " " + (e && e.stack)); }
    });
    say("hook installed");
})();
