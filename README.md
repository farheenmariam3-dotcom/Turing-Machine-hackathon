# PS07 – Turing Machine-Based Binary Arithmetic Processor

An interactive simulator of Turing Machines that perform binary **addition, subtraction, multiplication and integer division**, with live tape animation, state diagrams, transition tables and a complexity comparison.

**Live demo:** [farheenmariam3-dotcom.github.io/Turing-Machine-hackathon](https://farheenmariam3-dotcom.github.io/Turing-Machine-hackathon/)

## Features
- 5 Turing Machines: counting addition, ripple-carry addition, subtraction, multiplication, division
- Live tape with moving read/write head and current state
- Step, step back, run, speed control, finish, reset (keyboard: Space, arrows, R)
- State diagram and transition table with the active rule highlighted
- Result checked against normal arithmetic; rejects a < b (subtraction) and division by zero
- Complexity lab: steps vs input size for every machine (log scale)
- Multiplication and division are written as small register programs (+1, -1, is-zero) and compiled into Turing Machine states automatically

## How to run
1. Open this folder in VS Code (File > Open Folder).
2. Either double-click `index.html` in your file manager, or install the **Live Server** extension, right-click `index.html` and choose **Open with Live Server**.

No installation or build step is needed.

## Run the tests (optional, needs Node.js)
```
node tests/test.js
```
Runs every machine on all pairs of numbers from 0 to 20 and checks the answers.

## Project structure
| File | What it contains |
|---|---|
| `index.html` | Page layout |
| `style.css` | Styling, light and dark mode |
| `engine.js` | Turing Machine engine, machine definitions, register-program compiler |
| `app.js` | User interface: tape, controls, diagram, table, chart |
| `tests/test.js` | Automated correctness tests |

## Concepts
Turing machines, tape manipulation, state transitions, computational complexity.

## Credits
Built for the TOC Automata Hackathon (PS07).

