// ===== Turing Machine engine + machine library =====
const B = '_';

// Hand-designed machines. rules[state][symbol] = [write, move, next]
const HAND = {
  add: {
    name: 'Addition (counting)', op: '+', start: 'q0', accept: ['qH'], reject: [],
    blurb: 'Subtract 1 from b, add 1 to a, repeat until b = 0. Simple, but the loop runs b times.',
    desc: {
      q0: 'Walk right to the end of the input',
      q1: 'Subtract 1 from b (borrow moves left)',
      q2: 'Walk left back to the + sign',
      q3: 'Add 1 to a (carry moves left)',
      q4: 'Walk right back to the end of b',
      q5: 'b was zero: erase b and +',
      qH: 'Halt: the answer is on the tape'
    },
    rules: {
      q0: { '0': ['0','R','q0'], '1': ['1','R','q0'], '+': ['+','R','q0'], _: [B,'L','q1'] },
      q1: { '0': ['1','L','q1'], '1': ['0','L','q2'], '+': [B,'R','q5'] },
      q2: { '0': ['0','L','q2'], '1': ['1','L','q2'], '+': ['+','L','q3'] },
      q3: { '0': ['1','R','q4'], '1': ['0','L','q3'], _: ['1','R','q4'] },
      q4: { '0': ['0','R','q4'], '1': ['1','R','q4'], '+': ['+','R','q4'], _: [B,'L','q1'] },
      q5: { '1': [B,'R','q5'], _: [B,'R','qH'] }
    }
  },
  fastadd: {
    name: 'Addition (ripple-carry)', op: '+', start: 's0', accept: ['qH'], reject: [],
    blurb: 'Adds column by column like on paper. Bits of a are marked X (=0) or Y (=1) once done. About n² steps.',
    desc: {
      s0: 'Walk right to the end of b',
      s1: 'Read and erase the last bit of b',
      c0: 'Carry bit 0 left to the + sign',
      c1: 'Carry bit 1 left to the + sign',
      a0: 'Add 0 to the next column of a, mark it',
      a1: 'Add 1 to the next column of a, mark it',
      cy: 'Propagate the carry left',
      f: 'b used up: unmark X→0, Y→1',
      qH: 'Halt: the answer is on the tape'
    },
    rules: {
      s0: { '0':['0','R','s0'], '1':['1','R','s0'], '+':['+','R','s0'], X:['X','R','s0'], Y:['Y','R','s0'], _:[B,'L','s1'] },
      s1: { '0':[B,'L','c0'], '1':[B,'L','c1'], '+':[B,'L','f'] },
      c0: { '0':['0','L','c0'], '1':['1','L','c0'], '+':['+','L','a0'] },
      c1: { '0':['0','L','c1'], '1':['1','L','c1'], '+':['+','L','a1'] },
      a0: { X:['X','L','a0'], Y:['Y','L','a0'], '0':['X','R','s0'], '1':['Y','R','s0'], _:['X','R','s0'] },
      a1: { X:['X','L','a1'], Y:['Y','L','a1'], '0':['Y','R','s0'], '1':['X','L','cy'], _:['Y','R','s0'] },
      cy: { '1':['0','L','cy'], '0':['1','R','s0'], _:['1','R','s0'] },
      f:  { X:['0','L','f'], Y:['1','L','f'], '0':['0','L','f'], '1':['1','L','f'], _:[B,'R','qH'] }
    }
  },
  sub: {
    name: 'Subtraction', op: '-', start: 'q0', accept: ['qH'], reject: ['qR'],
    blurb: 'Subtract 1 from both numbers until b = 0. If a runs out first, a < b and the machine rejects.',
    desc: {
      q0: 'Walk right to the end of the input',
      q1: 'Subtract 1 from b (borrow moves left)',
      q2: 'Walk left back to the − sign',
      q3: 'Subtract 1 from a (borrow moves left)',
      q4: 'Walk right back to the end of b',
      q5: 'b was zero: erase b and −',
      qH: 'Halt: the answer is on the tape',
      qR: 'Reject: a is smaller than b'
    },
    rules: {
      q0: { '0':['0','R','q0'], '1':['1','R','q0'], '-':['-','R','q0'], _:[B,'L','q1'] },
      q1: { '0':['1','L','q1'], '1':['0','L','q2'], '-':[B,'R','q5'] },
      q2: { '0':['0','L','q2'], '1':['1','L','q2'], '-':['-','L','q3'] },
      q3: { '0':['1','L','q3'], '1':['0','R','q4'], _:[B,'R','qR'] },
      q4: { '0':['0','R','q4'], '1':['1','R','q4'], '-':['-','R','q4'], _:[B,'L','q1'] },
      q5: { '1':[B,'R','q5'], _:[B,'R','qH'] }
    }
  }
};

// ---- Compiler: register program -> Turing Machine ----
// fields: [{name, width}], seps: separator symbol between field i-1 and i (seps[0] unused)
// prog: [{op:'inc'|'dec', f, next, zero?, label}] ; 'HALT' / 'REJECT' as targets
function compile(spec) {
  const { fields, seps, prog } = spec;
  const rules = {}, desc = {};
  const lb = k => k === 0 ? B : seps[k];
  const rb = k => k === fields.length - 1 ? B : seps[k + 1];
  const syms = ['0', '1', B, ...seps.slice(1)];
  const tgt = j => j === 'HALT' ? 'qH' : j === 'REJECT' ? 'qR' : `I${j}`;
  const rw = j => j === 'HALT' ? 'qH' : j === 'REJECT' ? 'qR' : `I${j}.back`;
  const add = (s, sym, w, m, n) => { (rules[s] ||= {})[sym] = [w, m, n]; };
  prog.forEach((ins, i) => {
    const F = fields[ins.f].name, R = rb(ins.f), L = lb(ins.f);
    const seek = `I${i}`, op = `I${i}.${ins.op}`;
    // seek: from left end, go right until right boundary of field
    desc[seek] = `Step ${i}: find the end of ${F}`;
    for (const s of syms) if (s !== R) add(seek, s, s, 'R', seek);
    add(seek, R, R, 'L', op);
    // rewind into this instruction: go left to the left blank
    const back = `I${i}.back`;
    desc[back] = `Rewind to the left end, then do step ${i}`;
    for (const s of syms) if (s !== B) add(back, s, s, 'L', back);
    add(back, B, B, 'R', seek);
    if (ins.op === 'inc') {
      desc[op] = `${F} + 1 (carry moves left)`;
      add(op, '1', '0', 'L', op);
      add(op, '0', '1', 'L', rw(ins.next));
      add(op, L, L, 'R', 'qO');
    } else {
      const fix = `I${i}.zero`;
      desc[op] = `${F} − 1, or detect ${F} = 0`;
      desc[fix] = `${F} was 0: undo the borrow (1→0)`;
      add(op, '0', '1', 'L', op);
      add(op, '1', '0', 'L', rw(ins.next));
      add(op, L, L, 'R', fix);
      add(fix, '1', '0', 'R', fix);
      add(fix, R, R, 'L', rw(ins.zero));
    }
  });
  // rewind states are reached from ops; make start state the first seek
  desc.qH = 'Halt: result is in ' + spec.result.join(' and ');
  desc.qR = 'Reject: ' + (spec.rejectMsg || 'invalid input');
  desc.qO = 'Overflow (should never happen)';
  return { rules, desc, start: 'I0', accept: ['qH'], reject: ['qR', 'qO'] };
}

const pad = (s, w) => s.padStart(w, '0');

const COMPILED = {
  mul: {
    name: 'Multiplication', op: '×',
    blurb: 'Multiplication = repeated addition. Each time b drops by 1, a is poured into c (and saved in t so a can be refilled).',
    program: [
      'step 0: if b = 0 → halt, else b = b − 1',
      'step 1: if a = 0 → go to step 4, else a = a − 1',
      'step 2: c = c + 1',
      'step 3: t = t + 1 → go to step 1',
      'step 4: if t = 0 → go to step 0, else t = t − 1',
      'step 5: a = a + 1 → go to step 4'
    ],
    build(a, b) {
      const wa = a.length, wb = b.length;
      const fields = [{ name: 'a', width: wa }, { name: 'b', width: wb }, { name: 'c', width: wa + wb }, { name: 't', width: wa }];
      const seps = [null, '*', '=', '#'];
      const prog = [
        { op: 'dec', f: 1, next: 1, zero: 'HALT' },
        { op: 'dec', f: 0, next: 2, zero: 4 },
        { op: 'inc', f: 2, next: 3 },
        { op: 'inc', f: 3, next: 1 },
        { op: 'dec', f: 3, next: 5, zero: 0 },
        { op: 'inc', f: 0, next: 4 }
      ];
      const tape = [pad(a, wa), '*', pad(b, wb), '=', '0'.repeat(wa + wb), '#', '0'.repeat(wa)].join('');
      return { ...compile({ fields, seps, prog, result: ['c'] }), tape, fields, seps, out: ['c'] };
    }
  },
  div: {
    name: 'Division', op: '÷',
    blurb: 'Division = repeated subtraction. Count how many times b fits into a (q), and keep what is left (r).',
    program: [
      'step 0: if b = 0 → reject (÷ by 0), else b = b − 1',
      'step 1: b = b + 1 (b restored) → go to step 2',
      'step 2: if b = 0 → go to step 5, else b = b − 1',
      'step 3: if a = 0 → go to step 9, else a = a − 1',
      'step 4: t = t + 1 → go to step 2',
      'step 5: q = q + 1 (b fitted once more)',
      'step 6: if t = 0 → go to step 2, else t = t − 1',
      'step 7: b = b + 1 → go to step 6',
      'step 8: if t = 0 → halt, else t = t − 1 (a ran out)',
      'step 9: r = r + 1 → go to step 8'
    ],
    build(a, b) {
      const wa = a.length, wb = b.length;
      const fields = [{ name: 'a', width: wa }, { name: 'b', width: wb }, { name: 'q', width: wa }, { name: 'r', width: wb }, { name: 't', width: wb }];
      const seps = [null, '/', '=', ';', '#'];
      const prog = [
        { op: 'dec', f: 1, next: 1, zero: 'REJECT' },
        { op: 'inc', f: 1, next: 2 },
        { op: 'dec', f: 1, next: 3, zero: 5 },
        { op: 'dec', f: 0, next: 4, zero: 8 },
        { op: 'inc', f: 4, next: 2 },
        { op: 'inc', f: 2, next: 6 },
        { op: 'dec', f: 4, next: 7, zero: 2 },
        { op: 'inc', f: 1, next: 6 },
        { op: 'dec', f: 4, next: 9, zero: 'HALT' },
        { op: 'inc', f: 3, next: 8 }
      ];
      const tape = [pad(a, wa), '/', pad(b, wb), '=', '0'.repeat(wa), ';', '0'.repeat(wb), '#', '0'.repeat(wb)].join('');
      const m = compile({ fields, seps, prog, result: ['q', 'r'], rejectMsg: 'division by zero' });
      return { ...m, tape, fields, seps, out: ['q', 'r'] };
    }
  }
};

// Build a runnable machine for operation key with binary inputs a, b
function buildMachine(key, a, b) {
  if (HAND[key]) {
    const h = HAND[key];
    return { ...h, tape: a + h.op + b, key, kind: 'hand' };
  }
  const c = COMPILED[key];
  return { ...c, ...c.build(a, b), key, kind: 'compiled' };
}

// Runner with history (for step-back)
class TM {
  constructor(m) {
    this.m = m;
    this.tape = new Map();
    [...m.tape].forEach((ch, i) => { if (ch !== B) this.tape.set(i, ch); });
    this.head = 0; this.state = m.start; this.steps = 0; this.moves = 0;
    this.minPos = 0; this.maxPos = m.tape.length - 1;
    this.last = null; this.hist = []; this.visited = new Set([m.start]);
  }
  read(i = this.head) { return this.tape.get(i) ?? B; }
  get halted() { return this.m.accept.includes(this.state) || this.m.reject.includes(this.state) || this.stuck; }
  get accepted() { return this.m.accept.includes(this.state); }
  step(record = true) {
    if (this.halted) return false;
    const sym = this.read();
    const r = this.m.rules[this.state]?.[sym];
    if (!r) { this.stuck = true; return false; }
    const [w, mv, nx] = r;
    if (record) { this.hist.push([this.head, sym, this.state, this.last]); if (this.hist.length > 5000) this.hist.shift(); }
    this.last = { from: this.state, read: sym, write: w, move: mv, to: nx, pos: this.head };
    if (w === B) this.tape.delete(this.head); else this.tape.set(this.head, w);
    this.head += mv === 'R' ? 1 : -1; this.moves++;
    this.state = nx; this.steps++; this.visited.add(nx);
    if (this.head < this.minPos) this.minPos = this.head;
    if (this.head > this.maxPos) this.maxPos = this.head;
    return true;
  }
  back() {
    const h = this.hist.pop(); if (!h) return false;
    const [pos, sym, st, last] = h;
    if (sym === B) this.tape.delete(pos); else this.tape.set(pos, sym);
    this.head = pos; this.state = st; this.last = last; this.steps--; this.moves--; this.stuck = false;
    return true;
  }
  run(max = 5e6) { while (!this.halted && this.steps < max) this.step(false); return this; }
  contents() {
    const ks = [...this.tape.keys()]; if (!ks.length) return '';
    let lo = Math.min(...ks), hi = Math.max(...ks), s = '';
    for (let i = lo; i <= hi; i++) s += this.read(i);
    return s;
  }
  // value of a named field (compiled machines) or whole tape
  result() {
    const c = this.contents();
    if (this.m.kind === 'hand') return { tape: c, parts: [{ name: 'result', bits: c.replace(/[^01]/g, '') }] };
    const parts = c.split(new RegExp('[' + this.m.seps.slice(1).map(s => '\\' + s).join('') + ']'));
    return { tape: c, parts: this.m.out.map(n => ({ name: n, bits: parts[this.m.fields.findIndex(f => f.name === n)] })) };
  }
}

if (typeof module !== 'undefined') module.exports = { HAND, COMPILED, buildMachine, TM, B };
