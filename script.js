/* =========================================
   Sudoku — Full Playable Version
   ========================================= */

(function () {
  "use strict";

  /* -----------------------------------------
     1. CONFIGURATION
     ----------------------------------------- */
  const SIZE = 9;
  const MAX_MISTAKES = 26;       // how many wrong entries before game over

  /* -----------------------------------------
     2. STATE (all mutable data lives here)
     ----------------------------------------- */
  let solution = [];            // the FULL solved grid
  let boardState = [];          // current grid state (0 = empty)
  let givenMask = [];           // true = pre-filled (not editable)
  let errorCells = new Set();   // Set of "row,col" strings that are wrong
  let selectedCell = null;      // {row, col} or null
  let mistakes = 0;
  let gameOver = false;

  /*  LEVEL / THEME / STATS / HINT STATE */
  let currentLevel = "medium";       // easy | medium | hard
  const levelConfig = {
    easy:   { removals: 35 },
    medium: { removals: 45 },
    hard:   { removals: 55 },
  };

  const stats = {
    streak: Number(localStorage.getItem("sudoku_streak") || 0),
  };

  /* -----------------------------------------
     3. GRAB DOM ELEMENTS
     ----------------------------------------- */
  const boardEl = document.getElementById("sudokuBoard");
  const mistakesEl = document.getElementById("mistakesDisplay");
  const messageEl = document.getElementById("messageDisplay");
  const numpadEl = document.getElementById("numpad");
  const newGameBtn = document.getElementById("newGameBtn");

  /*  GRAB NEW DOM ELEMENTS */
  const hintEl = document.getElementById("hintDisplay");
  const hintPanelEl = hintEl ? hintEl.parentElement : null;
  const bestDisplayEl = document.getElementById("bestDisplay");
  const streakDisplayEl = document.getElementById("streakDisplay");
  const themeBtn = document.getElementById("themeBtn");

  /* -----------------------------------------
     4. SUDOKU GENERATOR
     ----------------------------------------- */

  // Check if `num` can be placed at (row, col) in grid
  function isValid(grid, row, col, num) {
    // Row check
    for (let c = 0; c < SIZE; c++) {
      if (grid[row][c] === num) return false;
    }
    // Column check
    for (let r = 0; r < SIZE; r++) {
      if (grid[r][col] === num) return false;
    }
    // 3×3 box check
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let r = boxRow; r < boxRow + 3; r++) {
      for (let c = boxCol; c < boxCol + 3; c++) {
        if (grid[r][c] === num) return false;
      }
    }
    return true;
  }

  // Fill a complete valid grid using backtracking
  function fillGrid(grid) {
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        if (grid[row][col] === 0) {
          const numbers = shuffle([1,2,3,4,5,6,7,8,9]);
          for (const num of numbers) {
            if (isValid(grid, row, col, num)) {
              grid[row][col] = num;
              if (fillGrid(grid)) return true;
              grid[row][col] = 0; // backtrack
            }
          }
          return false; // no valid number → backtrack
        }
      }
    }
    return true; // grid is complete
  }

  // Fisher–Yates shuffle — randomizes an array
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Count how many solutions a grid has (stops at `limit`)
  function countSolutions(grid, limit = 2) {
    let count = 0;
    const copy = grid.map(row => row.slice());

    function solve() {
      if (count >= limit) return;
      for (let row = 0; row < SIZE; row++) {
        for (let col = 0; col < SIZE; col++) {
          if (copy[row][col] === 0) {
            for (let num = 1; num <= 9; num++) {
              if (isValid(copy, row, col, num)) {
                copy[row][col] = num;
                solve();
                copy[row][col] = 0;
                if (count >= limit) return;
              }
            }
            return; // no number fits → dead end
          }
        }
      }
      count++; // reached a full grid
    }

    solve();
    return count;
  }

  // Create a new puzzle: start from a full grid, then remove cells
  //   accepts a level to control how many cells to remove
  function generatePuzzle(level = "medium") {
    // Step 1: build a complete valid grid
    const full = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
    fillGrid(full);

    // Step 2: remove cells while keeping a unique solution
    const puzzleGrid = full.map(row => row.slice());
    const cells = [];
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++) cells.push([r, c]);

    shuffle(cells); // random removal order → different every game

    //  how many cells to try to blank, based on level
    const targetRemovals = (levelConfig[level] && levelConfig[level].removals) || 45;
    let removed = 0;

    for (const [r, c] of cells) {
      if (removed >= targetRemovals) break;
      const backup = puzzleGrid[r][c];
      puzzleGrid[r][c] = 0;
      if (countSolutions(puzzleGrid, 2) !== 1) {
        puzzleGrid[r][c] = backup; // restore — removing broke uniqueness
      } else {
        removed++;
      }
    }

    return { solution: full, puzzle: puzzleGrid };
  }

  /* -----------------------------------------
     5. RENDER THE BOARD
     ----------------------------------------- */
  function renderBoard() {
    boardEl.innerHTML = "";

    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const cell = document.createElement("div");
        cell.classList.add("cell");
        cell.dataset.row = row;
        cell.dataset.col = col;

        const value = boardState[row][col];

        if (value !== 0) {
          cell.textContent = value;
          if (givenMask[row][col]) {
            cell.classList.add("given");
          } else {
            cell.classList.add("user");
          }
        }

        // Mark as error if in errorCells set
        if (errorCells.has(`${row},${col}`)) {
          cell.classList.add("error");
        }

        boardEl.appendChild(cell);
      }
    }
  }

  /* -----------------------------------------
     6. HIGHLIGHT HELPERS
     ----------------------------------------- */
    function clearHighlights() {
      document.querySelectorAll(".cell.selected, .cell.highlight, .cell.diag-highlight")
       .forEach(el => el.classList.remove("selected", "highlight", "diag-highlight"));
   }

    function highlightCell(row, col) {
      clearHighlights();
      if (row === null) return;

     const boxRow = Math.floor(row / 3) * 3;
     const boxCol = Math.floor(col / 3) * 3;

     document.querySelectorAll(".cell").forEach(cell => {
       const r = Number(cell.dataset.row);
       const c = Number(cell.dataset.col);

       if (r === row && c === col) {
         cell.classList.add("selected");
         return;
       }

      // Row / column / 3×3 box
       if (
         r === row || c === col ||
         (r >= boxRow && r < boxRow + 3 && c >= boxCol && c < boxCol + 3)
       ) {
         cell.classList.add("highlight");
       }

      //  Main diagonal + anti-diagonal of the selected cell
       if (r - c === row - col || r + c === row + col) {
         cell.classList.add("diag-highlight");
       }
     });
   }

  /* -----------------------------------------
     7. GAME LOGIC
     ----------------------------------------- */
  function updateStatus() {
    mistakesEl.textContent = `Mistakes: ${mistakes} / ${MAX_MISTAKES}`;
  }

  function checkWin() {
    // Win = every cell is filled and matches the solution
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (boardState[r][c] !== solution[r][c]) return false;
      }
    }
    return true;
  }

  /* =========================================
     HOT / COLD HINT
     Only shown after 5 mistakes.
     distance = |user - correct|
       <=1  → on fire
       <=3  → warm
       <=5  → cold
       >5   → freezing
     ========================================= */
  function updateHintPanel(row, col, userNumber) {
    if (!hintEl || !hintPanelEl) return;

    if (mistakes < 5 || userNumber === 0) {
      hintEl.textContent = "";
      hintPanelEl.className = "hint-panel";
      return;
    }

    const correct = solution[row][col];
    if (userNumber === correct) {
      hintEl.textContent = "";
      hintPanelEl.className = "hint-panel";
      return;
    }

    const diff = Math.abs(userNumber - correct);
    let label, cls;
    if (diff <= 1)      { label = "🔥 ON FIRE";   cls = "on-fire you re so close";}
    else if (diff <= 3) { label = "🌡 WARM";      cls = "warm";    }
    else if (diff <= 5) { label = "❄ COLD";      cls = "cold";    }
    else                { label = "🧊 FREEZING";  cls = "freezing"; }

    hintEl.textContent = label;
    hintPanelEl.className = `hint-panel ${cls}`;
  }

  function clearHintPanel() {
    if (!hintEl || !hintPanelEl) return;
    hintEl.textContent = "";
    hintPanelEl.className = "hint-panel";
  }

  /* =========================================
      STATS DISPLAY + PERSISTENCE
     ========================================= */
  function updateStatsDisplay() {
    if (bestDisplayEl)   bestDisplayEl.textContent   = stats.best || "—";
    if (streakDisplayEl) streakDisplayEl.textContent = stats.streak;
  }

  function saveStats() {
    localStorage.setItem("sudoku_best",   stats.best);
    localStorage.setItem("sudoku_streak", stats.streak);
  }

  function onWin() {
    stats.streak += 1;
    if (stats.streak > stats.best) stats.best = stats.streak;
    saveStats();
    updateStatsDisplay();
  }

  function onLose() {
    stats.streak = 0;
    saveStats();
    updateStatsDisplay();
  }

  /* =========================================
      THEME TOGGLE
     ========================================= */
  function toggleTheme() {
    document.body.classList.toggle("dark");
    const isDark = document.body.classList.contains("dark");
    localStorage.setItem("sudoku_dark", isDark ? "1" : "0");
    if (themeBtn) themeBtn.textContent = isDark ? "☀️" : "🌙";
  }

  function applySavedTheme() {
    const saved = localStorage.getItem("sudoku_dark") === "1";
    if (saved) document.body.classList.add("dark");
    if (themeBtn) themeBtn.textContent = saved ? "☀️" : "🌙";
  }


  function applySavedTheme() {
    const saved = localStorage.getItem("sudoku_dark") === "1";
    if (saved) document.body.classList.add("dark");
    if (themeBtn) themeBtn.textContent = saved ? "☀️" : "🌙";
  }
  /* =========================================
      LEVEL BACKGROUND THEME
     Switches the page background based on level:
       easy   → green
       medium → orange
       hard   → red
     ========================================= */
  function applyLevelTheme(level) {
    document.body.classList.remove("level-easy", "level-medium", "level-hard");
    document.body.classList.add(`level-${level}`);
  }
  /* =========================================
      WIN / GAME-OVER OVERLAY
     ========================================= */
  function showOverlay(type) {
    // Remove any existing overlay first
    const existing = document.getElementById("endOverlay");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "endOverlay";
    overlay.className = `overlay ${type}`;   // type = "win" or "lose"

    const isWin = type === "win";

    overlay.innerHTML = `
      <div class="overlay-card">
        <span class="overlay-icon">${isWin ? "🎉" : "💥"}</span>
        <div class="overlay-title">${isWin ? "You Win!" : "Game Over"}</div>
        <div class="overlay-sub">
          ${isWin
            ? `Great job! Streak: ${stats.streak} · Best: ${stats.best}`
            : `You reached ${mistakes} mistakes. Better luck next time!`}
        </div>
        <button class="overlay-btn" id="overlayPlayAgain">
          ${isWin ? "Play Again" : "Try Again"}
        </button>
      </div>
    `;

    document.body.appendChild(overlay);

    // Force reflow so the transition plays
    requestAnimationFrame(() => overlay.classList.add("show"));

    // Play Again button
    overlay.querySelector("#overlayPlayAgain").addEventListener("click", () => {
      hideOverlay();
      startNewGame(currentLevel);
    });

    // Clicking outside the card also closes it
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) hideOverlay();
    });
  }

  function hideOverlay() {
    const overlay = document.getElementById("endOverlay");
    if (!overlay) return;
    overlay.classList.remove("show");
    setTimeout(() => overlay.remove(), 350);
  }  
  





  /* 🔧 MODIFIED: placeNumber with hint + stats hooks */
  function placeNumber(num) {
    if (gameOver || !selectedCell) return;
    const { row, col } = selectedCell;

    // Can't edit given cells
    if (givenMask[row][col]) return;

    // Erase (num === 0)
    if (num === 0) {
      boardState[row][col] = 0;
      errorCells.delete(`${row},${col}`);
      clearHintPanel();               //  clear hint on erase
      renderBoard();
      highlightCell(row, col);
      return;
    }

    // Set value
    boardState[row][col] = num;

    // Check correctness
    if (num !== solution[row][col]) {
      errorCells.add(`${row},${col}`);
      mistakes++;
      updateStatus();

      //  show hot/cold hint (only activates at >= 5 mistakes)
      updateHintPanel(row, col, num);

      if (mistakes >= MAX_MISTAKES) {
        gameOver = true;
        messageEl.textContent = "💥 Game Over!";
        messageEl.style.color = "#c62828";
        onLose();
        showOverlay("lose");         // 
      }

    } else {
      errorCells.delete(`${row},${col}`);
      clearHintPanel();               //  clear hint on correct
    }

    renderBoard();
    highlightCell(row, col);

    // Win check
    if (!gameOver && checkWin()) {
      gameOver = true;
      messageEl.textContent = "🎉 You Win!";
      messageEl.style.color = "#1a7f3c";
      onWin();
      showOverlay("win");            
    }
  }

  /* -----------------------------------------
     8. NEW GAME
     ----------------------------------------- */
  //   accepts a level and refreshes level buttons + stats
  function startNewGame(level = currentLevel) {
    currentLevel = level;
    applyLevelTheme(level);
    hideOverlay();

    const { solution: sol, puzzle } = generatePuzzle(level);

    solution = sol;
    boardState = puzzle.map(row => row.slice());
    givenMask = puzzle.map(row => row.map(v => v !== 0));
    errorCells = new Set();
    selectedCell = null;
    mistakes = 0;
    gameOver = false;

    messageEl.textContent = "";
    clearHintPanel();                 // 
    updateStatus();
    renderBoard();
    clearHighlights();
    updateStatsDisplay();             // 

    //  highlight active level button
    document.querySelectorAll(".level-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.level === level);
    });
  }

  /* -----------------------------------------
     9. EVENT LISTENERS
     ----------------------------------------- */

  // Click a cell → select it
  boardEl.addEventListener("click", (e) => {
    const cell = e.target.closest(".cell");
    if (!cell || gameOver) return;

    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);

    if (givenMask[row][col]) {
      // Selecting a given cell is allowed (for highlighting) but not editing
      selectedCell = { row, col };
      highlightCell(row, col);
      return;
    }

    selectedCell = { row, col };
    highlightCell(row, col);
  });

  // Click a number → place it in the selected cell
  numpadEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".num-btn");
    if (!btn) return;
    const num = Number(btn.dataset.num);
    placeNumber(num);
  });

  // Keyboard support (1–9, Backspace/Delete to erase)
  document.addEventListener("keydown", (e) => {
    if (gameOver) return;
    if (e.key >= "1" && e.key <= "9") {
      placeNumber(Number(e.key));
    } else if (e.key === "Backspace" || e.key === "Delete") {
      placeNumber(0);
    } else if (e.key.startsWith("Arrow") && selectedCell) {
      // Arrow key navigation
      let { row, col } = selectedCell;
      if (e.key === "ArrowUp")    row = Math.max(0, row - 1);
      if (e.key === "ArrowDown")  row = Math.min(8, row + 1);
      if (e.key === "ArrowLeft")  col = Math.max(0, col - 1);
      if (e.key === "ArrowRight") col = Math.min(8, col + 1);
      selectedCell = { row, col };
      highlightCell(row, col);
      e.preventDefault();
    }
  });

  // New game button
  newGameBtn.addEventListener("click", startNewGame);

  /*  LEVEL BUTTONS */
  document.querySelectorAll(".level-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      startNewGame(btn.dataset.level);
    });
  });

  /*  THEME BUTTON */
  if (themeBtn) themeBtn.addEventListener("click", toggleTheme);

  /* -----------------------------------------
     10. BOOT
     ----------------------------------------- */
  applySavedTheme();                  //  apply saved theme first
  startNewGame("medium");             //  start on medium by default
})();