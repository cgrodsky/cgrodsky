
// =====================================================================================================
// ==== CPTEST HOOK - appended by tools/bds/play/run_play.sh. NOT part of the shipped pack.        ====
// ==== Everything above this banner is the script under test, byte for byte.                       ====
// ==== It (1) prints saved data on request, (2) prints the chat lines the script sends,            ====
// ==== (3) answers the script's menus from a queue (nobody can press a button for a simulated      ====
// ==== player). The real title()/body()/button() calls still run on the real engine.               ====
// =====================================================================================================
(function cptestHook() {
    const say = (s) => console.warn("[CPTEST] " + s);
    const queues = new Map();                 // player name -> answers still to give
    const meta = new WeakMap();               // form object -> what the script put on it
    const cfg = { delay: 2, real: false, msgs: true, forms: true };
    const P = ActionFormData.prototype;
    const real = { title: P.title, body: P.body, button: P.button, show: P.show };
    const rec = (f) => { let x = meta.get(f); if (!x) { x = { title: "", body: "", buttons: [] }; meta.set(f, x); } return x; };
    P.title = function (t) { rec(this).title = String(t); return real.title.apply(this, arguments); };
    P.body = function (t) { rec(this).body = String(t); return real.body.apply(this, arguments); };
    P.button = function (t) { rec(this).buttons.push(String(t)); return real.button.apply(this, arguments); };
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
        } else {
            const i = typeof a === "number" ? a : a.i;
            const label = x.buttons[i];
            how = "PRESS #" + i + " " + JSON.stringify(label);
            if (typeof a === "object" && a.expect !== undefined && a.expect !== label) how += " !!MISMATCH expected " + JSON.stringify(a.expect);
            resp = { canceled: false, cancelationReason: undefined, selection: i };
        }
        if (cfg.forms) say("FORM to=" + name + " title=" + JSON.stringify(x.title) + " bodyLen=" + x.body.length + " buttons=" + x.buttons.length + " -> " + how);
        try { system.sendScriptEvent("cptest:form", JSON.stringify({ p: name, title: x.title, buttons: x.buttons.length })); } catch (e) {}   // lets the tester pack count menus
        if (cfg.real) {                                                                 // optional: also hand the very same form to the real engine
            const t0 = system.currentTick, tag = "REALSHOW to=" + name + " title=" + JSON.stringify(x.title) + " buttons=" + x.buttons.length + " bodyLen=" + x.body.length;
            try {
                real.show.apply(this, arguments).then(
                    (r) => say(tag + " RESOLVED after " + (system.currentTick - t0) + " ticks canceled=" + r.canceled + " reason=" + r.cancelationReason + " selection=" + r.selection),
                    (e) => say(tag + " REJECTED after " + (system.currentTick - t0) + " ticks: " + e));
                say(tag + " accepted by the real engine (now pending)");
            } catch (e) { say(tag + " THREW " + e); }
        }
        return new Promise((resolve) => { system.runTimeout(() => resolve(resp), cfg.delay); });
    };
    const realSend = mc.Player.prototype.sendMessage;
    mc.Player.prototype.sendMessage = function (msg) {
        if (cfg.msgs) { let n = "?"; try { n = this.name; } catch (e) {} say("MSG to=" + n + " " + JSON.stringify(msg)); }
        return realSend.apply(this, arguments);
    };
    system.afterEvents.scriptEventReceive.subscribe((ev) => {
        try {
            if (ev.id === "cptest:answer") {
                const d = JSON.parse(ev.message);
                const q = d.reset ? [] : (queues.get(d.p) || []);
                for (const a of d.a) q.push(a);
                queues.set(d.p, q);
            } else if (ev.id === "cptest:cfg") {
                Object.assign(cfg, JSON.parse(ev.message)); say("CFG " + JSON.stringify(cfg));
            } else if (ev.id === "cptest:dump") {
                let g; try { g = world.getDynamicProperty("cp:grills"); } catch (e) { g = "ERR " + e; }
                let ids; try { ids = JSON.stringify(world.getDynamicPropertyIds()); } catch (e) { ids = "ERR " + e; }
                say("DUMP " + ev.message + " | cp:grills=" + (g === undefined ? "(not set)" : g) + " | animating=" + JSON.stringify([...animating]) + " | lastTap entries=" + lastTap.size + " | recentEats=" + JSON.stringify([...recentEats].map(([k, v]) => v.map((e) => e.id))) + " | world dynamic property ids=" + ids);
            }
        } catch (e) { say("HOOK ERROR " + e + " " + (e && e.stack)); }
    });
    say("hook installed");
})();
