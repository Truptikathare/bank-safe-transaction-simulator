// BankSafe: browser-based simulation of semaphore-controlled transactions.

let balance = 50000;
let totalDeposits = 0;
let totalWithdrawals = 0;
let totalTransactions = 0;

let semaphore = 1;          // 1 = available, 0 = locked
let isProcessing = false;
let requestQueue = [];
let history = [];
let unsafeTimers = [];

const $ = (id) => document.getElementById(id);

function money(amount) {
  return "₹" + Number(amount).toLocaleString("en-IN");
}

function updateDashboard() {
  $("balance").textContent = money(balance);
  $("totalDeposits").textContent = money(totalDeposits);
  $("totalWithdrawals").textContent = money(totalWithdrawals);
  $("totalTransactions").textContent = totalTransactions;
  $("waitingRequests").textContent = requestQueue.length;
  $("semaphoreValue").textContent = semaphore;

  const locked = semaphore === 0;
  $("lockState").textContent = locked ? "LOCKED" : "UNLOCKED";
  $("lockState").className = "lock-state " + (locked ? "locked" : "unlocked");
  $("lockIcon").textContent = locked ? "🔒" : "🔓";
  $("lockCircle").style.background = locked ? "#fff0ed" : "#e9f7f1";
  $("lockDescription").textContent = locked
    ? "An ATM is currently accessing the account."
    : "No ATM is accessing the account.";

  const queue = $("queueList");
  queue.innerHTML = "";

  if (requestQueue.length === 0) {
    queue.textContent = "No pending requests.";
  } else {
    requestQueue.forEach((request) => {
      const item = document.createElement("div");
      item.className = "queue-item";
      item.textContent =
        "ATM " + request.atm + " · " +
        request.type + " · " + money(request.amount);
      queue.appendChild(item);
    });
  }
}

function setATMStatus(atm, status, note) {
  $("status" + atm).textContent = status;
  $("note" + atm).textContent = note;
}

function addHistory(request, status) {
  history.unshift({
    time: new Date().toLocaleTimeString(),
    atm: request.atm,
    type: request.type === "deposit" ? "Deposit" : "Withdraw",
    amount: request.amount,
    status: status
  });

  const body = $("historyBody");
  body.innerHTML = "";

  history.forEach((record) => {
    const row = document.createElement("tr");
    const timeCell = document.createElement("td");
    const atmCell = document.createElement("td");
    const typeCell = document.createElement("td");
    const amountCell = document.createElement("td");
    const statusCell = document.createElement("td");

    timeCell.textContent = record.time;
    atmCell.textContent = "ATM " + record.atm;
    typeCell.textContent = record.type;
    amountCell.textContent = money(record.amount);
    statusCell.textContent = record.status;
    statusCell.className =
      record.status === "Completed" ? "status-success" : "status-failed";

    row.append(timeCell, atmCell, typeCell, amountCell, statusCell);
    body.appendChild(row);
  });
}

function submitTransaction(atm, type) {
  const amount = Number($("amount" + atm).value);

  if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(amount)) {
    setATMStatus(atm, "INVALID", "Enter a valid whole-number amount.");
    return;
  }

  const request = { atm, type, amount };
  $("amount" + atm).value = "";

  if ($("modeSelect").value === "safe") {
    requestQueue.push(request);
    setATMStatus(atm, "WAITING", "Request added to the queue.");
    updateDashboard();
    processNextRequest();
  } else {
    runWithoutSemaphore(request);
  }
}

// Safe Mode: process one request at a time using a semaphore-style lock.
function processNextRequest() {
  if (isProcessing || requestQueue.length === 0) return;

  isProcessing = true;
  semaphore = 0;

  const request = requestQueue.shift();
  setATMStatus(request.atm, "PROCESSING", "Accessing the shared account...");
  updateDashboard();

  window.setTimeout(() => {
    performTransaction(request);

    semaphore = 1;
    isProcessing = false;
    updateDashboard();
    processNextRequest();
  }, 2200);
}

function performTransaction(request) {
  let status = "Completed";

  if (request.type === "deposit") {
    balance += request.amount;
    totalDeposits += request.amount;
  } else if (request.amount <= balance) {
    balance -= request.amount;
    totalWithdrawals += request.amount;
  } else {
    status = "Failed";
  }

  if (status === "Completed") {
    totalTransactions++;
    setATMStatus(request.atm, "IDLE", "Transaction completed successfully.");
  } else {
    setATMStatus(request.atm, "IDLE", "Failed: insufficient balance.");
  }

  addHistory(request, status);
  updateDashboard();
}

// Unsafe Mode: both requests can calculate from the same old balance.
// This demonstrates a possible lost-update race condition.
function runWithoutSemaphore(request) {
  const oldBalance = balance;

  if (request.type === "withdraw" && request.amount > oldBalance) {
    setATMStatus(request.atm, "IDLE", "Failed: insufficient balance.");
    addHistory(request, "Failed");
    updateDashboard();
    return;
  }

  const newBalance = request.type === "deposit"
    ? oldBalance + request.amount
    : oldBalance - request.amount;

  setATMStatus(request.atm, "PROCESSING", "Updating without semaphore protection...");

  const timer = window.setTimeout(() => {
    balance = newBalance;

    if (request.type === "deposit") {
      totalDeposits += request.amount;
    } else {
      totalWithdrawals += request.amount;
    }

    totalTransactions++;
    setATMStatus(request.atm, "IDLE", "Transaction completed without a lock.");
    addHistory(request, "Completed");
    updateDashboard();
    unsafeTimers = unsafeTimers.filter((id) => id !== timer);
  }, 2200);

  unsafeTimers.push(timer);
  updateDashboard();
}

function resetSimulation() {
  if (isProcessing || requestQueue.length > 0 || unsafeTimers.length > 0) {
    alert("Please wait until all transactions finish before resetting.");
    return;
  }

  balance = 50000;
  totalDeposits = 0;
  totalWithdrawals = 0;
  totalTransactions = 0;
  semaphore = 1;
  history = [];

  $("historyBody").innerHTML =
    '<tr><td colspan="5" class="empty-row">No transactions yet. Start using an ATM.</td></tr>';

  $("amount1").value = "";
  $("amount2").value = "";
  setATMStatus(1, "IDLE", "Ready for transaction.");
  setATMStatus(2, "IDLE", "Ready for transaction.");
  updateDashboard();
}

function changeMode() {
  if (isProcessing || requestQueue.length > 0 || unsafeTimers.length > 0) {
    alert("Please wait until all transactions finish before changing mode.");
    $("modeSelect").value = "safe";
    return;
  }

  const safeMode = $("modeSelect").value === "safe";
  $("modeDescription").textContent = safeMode
    ? "Transactions are processed one at a time."
    : "Transactions can overlap without semaphore protection.";
  semaphore = 1;
  updateDashboard();
}

$("deposit1").addEventListener("click", () => submitTransaction(1, "deposit"));
$("withdraw1").addEventListener("click", () => submitTransaction(1, "withdraw"));
$("deposit2").addEventListener("click", () => submitTransaction(2, "deposit"));
$("withdraw2").addEventListener("click", () => submitTransaction(2, "withdraw"));
$("resetButton").addEventListener("click", resetSimulation);
$("modeSelect").addEventListener("change", changeMode);

updateDashboard();
