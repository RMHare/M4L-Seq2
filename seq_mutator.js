inlets = 1;
outlets = 1;

// Global Parameters
var prob_octave = 0;
var prob_swap = 0;
var density = 1.0;
var len_mult = 1.0;
var vel_rand = 0;
var use_markov = 0;

// Setters
function set_octave(v) { prob_octave = v / 100.0; }
function set_swap(v) { prob_swap = v / 100.0; }
function set_density(v) { density = v / 100.0; }
function set_length(v) { len_mult = v; }
function set_velocity(v) { vel_rand = v; }
function set_mode(v) { use_markov = v; }

// 1. GENERATE RANDOM
function generate_random(target_name) {
    outlet(0, "target", target_name);
    for (var i = 1; i <= 16; i++) {
        var p = 48 + Math.floor(Math.random() * 36);
        var is_rest = Math.random() < 0.3; 
        var v = is_rest ? 0 : 70 + Math.floor(Math.random() * 57);
        var d = 60 + Math.floor(Math.random() * 200);
        outlet(0, "step", i, p, v, d, 0, 0);
    }
}

// 2. TRANSFER TRIGGER
function mutate_transfer(source_name, target_name) {
    outlet(0, "target", target_name); 
    // sending 'dump' to live.step makes it output all steps out of Outlet 1
    outlet(0, "get_source", source_name); 
}

// 3. INCOMING DATA PROCESSING
function step() {
    // live.step outputs: "step" [index] [pitch] [vel] [dur] [extra1] [extra2]
    var a = arrayfromargs(arguments);
    
    // We expect the arguments to start from index (1-based)
    // a[0] = step index
    // a[1] = pitch
    // a[2] = velocity
    // a[3] = duration
    // a[4] = extra1 (optional)
    // a[5] = extra2 (optional)

    var step_idx = a[0] - 1; // Convert to 0-based for array logic
    
    // Create step object
    var s = {
        pitch: a[1],
        velocity: a[2],
        duration: a[3],
        extra1: (a.length > 4) ? a[4] : 0,
        extra2: (a.length > 5) ? a[5] : 0
    };

    // We process this SINGLE step immediately and output it
    // (Simplification: simpler than storing the whole array for Markov in this robust version, 
    // but if we want Markov we need to store it. Let's store it.)
    
    if (typeof this.stored_seq === 'undefined') this.stored_seq = new Array(16);
    this.stored_seq[step_idx] = s;

    // If we just received the last step (16), trigger the mutation output
    if (step_idx === 15) {
        process_and_output();
    }
}

function process_and_output() {
    var src = this.stored_seq;
    var new_seq = [];

    if (use_markov) {
        new_seq = apply_markov(src);
    } else {
        new_seq = apply_random_musical(src);
    }

    for (var i = 0; i < 16; i++) {
        var s = new_seq[i];
        
        // Safety checks
        var p = Math.max(0, Math.min(127, Math.floor(s.pitch)));
        var v = Math.max(0, Math.min(127, Math.floor(s.velocity)));
        var d = Math.max(1, Math.min(1000, Math.floor(s.duration))); // duration can be long
        
        outlet(0, "step", i + 1, p, v, d, s.extra1, s.extra2);
    }
}

// --- ALGORITHMS ---
function apply_random_musical(src) {
    var res = JSON.parse(JSON.stringify(src)); // Deep copy
    
    // Swap
    if (Math.random() < prob_swap) {
        for (var i = 0; i < res.length; i++) {
            if (Math.random() < 0.3) {
                var t = Math.floor(Math.random() * res.length);
                var temp = res[i]; res[i] = res[t]; res[t] = temp;
            }
        }
    }

    // Modify
    for (var i = 0; i < res.length; i++) {
        if (Math.random() > density) res[i].velocity = 0;
        
        if (res[i].velocity > 0 && Math.random() < prob_octave) {
            res[i].pitch += (Math.random() > 0.5 ? 12 : -12);
        }
        
        res[i].duration *= len_mult;
        
        if (res[i].velocity > 0) {
            res[i].velocity += ((Math.random() * vel_rand * 2) - vel_rand);
        }
    }
    return res;
}

function apply_markov(src) {
    var transitions = {};
    for (var i = 0; i < src.length - 1; i++) {
        var c = src[i].pitch;
        var n = src[i+1].pitch;
        if (!transitions[c]) transitions[c] = [];
        transitions[c].push(n);
    }
    
    var res = [];
    var curr = src[0].pitch;
    
    for (var i = 0; i < src.length; i++) {
        var s = {
            pitch: curr,
            velocity: src[i].velocity,
            duration: src[i].duration,
            extra1: src[i].extra1,
            extra2: src[i].extra2
        };
        
        if (Math.random() > density) s.velocity = 0;
        s.duration *= len_mult;
        if (s.velocity > 0) s.velocity += ((Math.random() * vel_rand * 2) - vel_rand);
        
        res.push(s);
        
        if (transitions[curr] && transitions[curr].length > 0) {
            curr = transitions[curr][Math.floor(Math.random() * transitions[curr].length)];
        } else {
            curr = src[Math.floor(Math.random() * src.length)].pitch;
        }
    }
    return res;
}
