// sodukooooo//

(function () {
  "use strict";

  const SIZE = 9;
  const MAX_MISTAKES = 26;   


  let solution = [];            // the FULL solved grid
  let boardState = [];          // current grid state (0 = empty)
  let givenMask = [];           // true = pre-filled (not editable)
  let errorCells = new Set();   // Set of "row,col" strings that are wrong
  let selectedCell = null;      // {row, col} or null
  let mistakes = 0;
  let gameOver = false;
  let idleTimer = null;

 
  let currentLevel = "medium";    
  const levelConfig = {
    easy:   { removals: 35 },
    medium: { removals: 45 },
    hard:   { removals: 55 },
  };

  const stats = {
    streak: Number(localStorage.getItem("sudoku_streak") || 0),
  };


  const boardEl = document.getElementById("sudokuBoard");
  const mistakesEl = document.getElementById("mistakesDisplay");
  const messageEl = document.getElementById("messageDisplay");
  const numpadEl = document.getElementById("numpad");
  const newGameBtn = document.getElementById("newGameBtn");


  const hintEl = document.getElementById("hintDisplay");
  const hintPanelEl = hintEl ? hintEl.parentElement : null;
  const bestDisplayEl = document.getElementById("bestDisplay");
  const streakDisplayEl = document.getElementById("streakDisplay");
  const themeBtn = document.getElementById("themeBtn");




  function isValid(grid, row, col, num) {
    
    for (let c = 0; c < SIZE; c++) {
      if (grid[row][c] === num) return false;
    }
    
    for (let r = 0; r < SIZE; r++) {
      if (grid[r][col] === num) return false;
    }
    
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let r = boxRow; r < boxRow + 3; r++) {
      for (let c = boxCol; c < boxCol + 3; c++) {
        if (grid[r][c] === num) return false;
      }
    }
    return true;
  }


  function fillGrid(grid) {
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        if (grid[row][col] === 0) {
          const numbers = shuffle([1,2,3,4,5,6,7,8,9]);
          for (const num of numbers) {
            if (isValid(grid, row, col, num)) {
              grid[row][col] = num;
              if (fillGrid(grid)) return true;
              grid[row][col] = 0; 
            }
          }
          return false; 
        }
      }
    }
    return true;
  }

 
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }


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
            return; 
          }
        }
      }
      count++; 
    }

    solve();
    return count;
  }


  function generatePuzzle(level = "medium") {
    const full = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
    fillGrid(full);


    const puzzleGrid = full.map(row => row.slice());
    const cells = [];
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++) cells.push([r, c]);

    shuffle(cells);


    const targetRemovals = (levelConfig[level] && levelConfig[level].removals) || 45;
    let removed = 0;

    for (const [r, c] of cells) {
      if (removed >= targetRemovals) break;
      const backup = puzzleGrid[r][c];
      puzzleGrid[r][c] = 0;
      if (countSolutions(puzzleGrid, 2) !== 1) {
        puzzleGrid[r][c] = backup; 
      } else {
        removed++;
      }
    }

    return { solution: full, puzzle: puzzleGrid };
  }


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


        if (errorCells.has(`${row},${col}`)) {
          cell.classList.add("error");
        }

        boardEl.appendChild(cell);
      }
    }
  }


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

     
       if (
         r === row || c === col ||
         (r >= boxRow && r < boxRow + 3 && c >= boxCol && c < boxCol + 3)
       ) {
         cell.classList.add("highlight");
       }

     
       if (r - c === row - col || r + c === row + col) {
         cell.classList.add("diag-highlight");
       }
     });
   }


   
  function updateStatus() {
    mistakesEl.textContent = `Mistakes: ${mistakes} / ${MAX_MISTAKES}`;
  }

  function checkWin() {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (boardState[r][c] !== solution[r][c]) return false;
      }
    }
    return true;
  }

  function startIdleTimer() {
  clearTimeout(idleTimer); 
  idleTimer = setTimeout(() => {
    if (gameOver) return;
    mistakes++;
    updateStatus();
    messageEl.textContent = " Time's up! Mistake added.";
    messageEl.style.color = "#c62828";
    selectedCell = null;
    clearHighlights();
    if (mistakes >= MAX_MISTAKES) {
      gameOver = true;
      messageEl.textContent = "💥 Game Over!";
      onLose();
      showOverlay("lose");
    }
    startIdleTimer();
  }, 10000);
}

function stopIdleTimer() {
  clearTimeout(idleTimer); 
}

  function updateHintPanel(row, col, userNumber) {
    if (!hintEl || !hintPanelEl) return;

    if (mistakes < 15 || userNumber === 0) {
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


  function updateStatsDisplay() {
    if (streakDisplayEl) streakDisplayEl.textContent = stats.streak;
  }

  function saveStats() {
    localStorage.setItem("sudoku_streak", stats.streak);
  }

  function onWin() {
    stats.streak += 1;
    saveStats();
    updateStatsDisplay();
  }

  function onLose() {
    stats.streak = 0;
    saveStats();
    updateStatsDisplay();
  }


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


  function applyLevelTheme(level) {
    document.body.classList.remove("level-easy", "level-medium", "level-hard");
    document.body.classList.add(`level-${level}`);
  }


  function showOverlay(type) {

    const existing = document.getElementById("endOverlay");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "endOverlay";
    overlay.className = `overlay ${type}`; 

    const isWin = type === "win";

    overlay.innerHTML = ` /* win or lose tpoppi ken ki tirba7 wala ta5sir minch dima mawjoouda fil html*/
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

   
    requestAnimationFrame(() => overlay.classList.add("show"));

    
    overlay.querySelector("#overlayPlayAgain").addEventListener("click", () => {
      hideOverlay();
      startNewGame(currentLevel);
    });

   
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
  
 
  function placeNumber(num) {
    if (gameOver || !selectedCell) return;
    startIdleTimer();
    const { row, col } = selectedCell;

   
    if (givenMask[row][col]) return;

    
    if (num === 0) {
      boardState[row][col] = 0;
      errorCells.delete(`${row},${col}`);
      clearHintPanel();               
      renderBoard();
      highlightCell(row, col);
      return;
    }

   
    boardState[row][col] = num;

  
    if (num !== solution[row][col]) {
      errorCells.add(`${row},${col}`);
      mistakes++;
      updateStatus();
      updateHintPanel(row, col, num);

      if (mistakes >= MAX_MISTAKES) {
        gameOver = true;
        messageEl.textContent = "💥 Game Over!";
        messageEl.style.color = "#c62828";
        onLose();
        showOverlay("lose");         
      }

    } else {
      errorCells.delete(`${row},${col}`);
      clearHintPanel();               
    }

    renderBoard();
    highlightCell(row, col);

   
    if (!gameOver && checkWin()) {
      gameOver = true;
      messageEl.textContent = "🎉 You Win!";
      messageEl.style.color = "#1a7f3c";
      onWin();
      showOverlay("win");            
    }
  }


  function startNewGame(level = currentLevel) {
    startIdleTimer();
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
    clearHintPanel();                 
    updateStatus();
    renderBoard();
    clearHighlights();
    updateStatsDisplay();              

    //  highlight active level button
    document.querySelectorAll(".level-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.level === level);
    });
  }




  boardEl.addEventListener("click", (e) => {
    const cell = e.target.closest(".cell");
    if (!cell || gameOver) return;

    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);

    if (givenMask[row][col]) {
      selectedCell = { row, col };
      highlightCell(row, col);
      return;
    }

    selectedCell = { row, col };
    highlightCell(row, col);
  });


  numpadEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".num-btn");
    if (!btn) return;
    const num = Number(btn.dataset.num);
    placeNumber(num);
  });

  
  document.addEventListener("keydown", (e) => {
    if (gameOver) return;
    if (e.key >= "1" && e.key <= "9") {
      placeNumber(Number(e.key));
    } else if (e.key === "Backspace" || e.key === "Delete") {
      placeNumber(0);
    } else if (e.key.startsWith("Arrow") && selectedCell) {
      //tnajam tit7arik file cells bil up down right and left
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

  
  newGameBtn.addEventListener("click", () => startNewGame(currentLevel));


  document.querySelectorAll(".level-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      startNewGame(btn.dataset.level);
    });
  });

 
  if (themeBtn) themeBtn.addEventListener("click", toggleTheme);


  applySavedTheme();                  
  startNewGame("medium");             
})();