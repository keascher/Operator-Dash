import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function Icon({ label, className = "" }) {
  return <span aria-hidden="true" className={`icon ${className}`}>{label}</span>;
}

function Card({ children, className = "" }) {
  return <section className={`card ${className}`}>{children}</section>;
}

function Button({ children, onClick, variant = "primary" }) {
  return <button className={`button ${variant}`} onClick={onClick}>{children}</button>;
}

function addHours(date, hours) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return new Date(NaN);
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

function parseLocalDateTime(dateText, timeText) {
  if (!dateText || !timeText) return new Date(NaN);
  return new Date(`${dateText}T${timeText}:00`);
}

function formatDateTime(date) {
  if (!date || Number.isNaN(date.getTime())) return "Not set";
  return date.toLocaleString("en-ZA", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatCountdown(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "00h 00m";
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  return `${hours}h ${minutes}m`;
}

function calculateTankTiming(tank, now) {
  const start = parseLocalDateTime(tank.startDate, tank.startTime);
  const due = addHours(start, 40);
  const pitPrep = addHours(due, -4);
  const timeToDue = due.getTime() - now.getTime();
  const isMissed = now >= due && !tank.transferStarted;
  const isAlmostDue = timeToDue > 0 && timeToDue <= 4 * 60 * 60 * 1000;

  let displayStatus = tank.status;
  if (isMissed) displayStatus = "MISSED";
  else if (isAlmostDue) displayStatus = "Almost Due";
  else if (tank.transferStarted) displayStatus = "In Transfer";

  let nextAction = "Monitor tank. No transfer required yet.";
  if (tank.status === "Filling") {
    nextAction = "Continue filling. Confirm settling start once tank is full and valves are closed.";
  }
  if (now >= pitPrep && now < due) {
    nextAction = "Prepare pit now. Tank transfer is approaching.";
  }
  if (isAlmostDue) {
    nextAction = "Prepare for transfer. Confirm pump on, flow detected, and operator start.";
  }
  if (isMissed) {
    nextAction = "Transfer is missed. Select reason and confirm corrective action.";
  }
  if (tank.transferStarted) {
    nextAction = "Transfer in progress. Monitor flow and confirm completion when valves are closed.";
  }

  return { start, due, pitPrep, timeToDue, displayStatus, nextAction, isMissed, isAlmostDue };
}

function runSelfTests() {
  const sampleTank = {
    id: "TEST",
    status: "Settling",
    startDate: "2026-04-29",
    startTime: "07:00",
    saturation: 300,
    ph: 11.4,
    transferStarted: false,
  };

  const start = parseLocalDateTime(sampleTank.startDate, sampleTank.startTime);
  console.assert(!Number.isNaN(start.getTime()), "Test failed: start datetime should be valid");

  const due = addHours(start, 40);
  console.assert(due.getDate() === 30, "Test failed: 40 hours from 29 Apr 07:00 should fall on 30 Apr");
  console.assert(due.getHours() === 23, "Test failed: due time should be 23:00");

  const countdown = formatCountdown(90 * 60 * 1000);
  console.assert(countdown === "1h 30m", "Test failed: 90 minutes should format as 1h 30m");

  const missedTiming = calculateTankTiming(sampleTank, new Date("2026-05-01T00:00:00"));
  console.assert(missedTiming.displayStatus === "MISSED", "Test failed: overdue tank should be MISSED");

  const transferStartedTiming = calculateTankTiming(
    { ...sampleTank, transferStarted: true },
    new Date("2026-05-01T00:00:00")
  );
  console.assert(
    transferStartedTiming.displayStatus === "In Transfer",
    "Test failed: transferStarted should show In Transfer"
  );
}

const initialTanks = [
  {
    id: "White",
    status: "Settling",
    startDate: "2026-04-29",
    startTime: "07:00",
    saturation: 300,
    ph: 11.4,
    transferStarted: false,
  },
  {
    id: "Grey",
    status: "Filling",
    startDate: "2026-04-30",
    startTime: "11:00",
    saturation: 295,
    ph: 11.2,
    transferStarted: false,
  },
  {
    id: "Brown",
    status: "Settling",
    startDate: "2026-04-29",
    startTime: "01:15",
    saturation: 295,
    ph: 11.2,
    transferStarted: false,
  },
];

function SettlingTankOperatorDashboard() {
  const [selectedTankId, setSelectedTankId] = useState(() => {
    try {
      return localStorage.getItem("settlingDashboard:selectedTankId") || "White";
    } catch {
      return "White";
    }
  });

  const [tanks, setTanks] = useState(() => {
    try {
      const savedTanks = localStorage.getItem("settlingDashboard:tanks");
      return savedTanks ? JSON.parse(savedTanks) : initialTanks;
    } catch {
      return initialTanks;
    }
  });

  const [now, setNow] = useState(new Date());

  useEffect(() => {
    runSelfTests();
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("settlingDashboard:tanks", JSON.stringify(tanks));
    } catch {}
  }, [tanks]);

  useEffect(() => {
    try {
      localStorage.setItem("settlingDashboard:selectedTankId", selectedTankId);
    } catch {}
  }, [selectedTankId]);

  const selectedTank = tanks.find((tank) => tank.id === selectedTankId) || tanks[0];

  const tankTiming = useMemo(() => calculateTankTiming(selectedTank, now), [selectedTank, now]);

  const nextTankOut = useMemo(() => {
    return tanks
      .map((tank) => {
        const timing = calculateTankTiming(tank, now);
        return { ...tank, due: timing.due };
      })
      .filter((tank) => !Number.isNaN(tank.due.getTime()))
      .sort((a, b) => a.due - b.due)[0];
  }, [tanks, now]);

  function updateSelectedTank(field, value) {
    setTanks((current) =>
      current.map((tank) => (tank.id === selectedTankId ? { ...tank, [field]: value } : tank))
    );
  }

  function resetSavedData() {
    setTanks(initialTanks);
    setSelectedTankId(initialTanks[0].id);
    try {
      localStorage.removeItem("settlingDashboard:tanks");
      localStorage.removeItem("settlingDashboard:selectedTankId");
    } catch {}
  }

  const statusClass = tankTiming.isMissed
    ? "status missed"
    : tankTiming.isAlmostDue
    ? "status almost"
    : "status ok";

  return (
    <main className="page">
      <div className="layout">
        <div className="main-column">
          <header className="hero">
            <div>
              <h1>Settling Tank Operator Dashboard</h1>
              <p>Select tank, enter tank-card values, then follow the timed action plan.</p>
            </div>
            <div className="clock-pill">
              <Icon label="🕒" />
              <span>{now.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}</span>
            </div>
          </header>

          <Card>
            <div className="input-grid">
              <label>
                <span>Selected Tank</span>
                <select value={selectedTankId} onChange={(event) => setSelectedTankId(event.target.value)}>
                  {tanks.map((tank) => <option key={tank.id}>{tank.id}</option>)}
                </select>
              </label>

              <label>
                <span>Tank Status</span>
                <select value={selectedTank.status} onChange={(event) => updateSelectedTank("status", event.target.value)}>
                  <option>Filling</option>
                  <option>Settling</option>
                  <option>Ready</option>
                  <option>In Transfer</option>
                  <option>Empty</option>
                </select>
              </label>

              <label>
                <span>Transfer Started?</span>
                <select value={selectedTank.transferStarted ? "Yes" : "No"} onChange={(event) => updateSelectedTank("transferStarted", event.target.value === "Yes")}>
                  <option>No</option>
                  <option>Yes</option>
                </select>
              </label>

              <label>
                <span>Settling Start Date</span>
                <input type="date" value={selectedTank.startDate} onChange={(event) => updateSelectedTank("startDate", event.target.value)} />
              </label>

              <label>
                <span>Settling Start Time</span>
                <input type="time" value={selectedTank.startTime} onChange={(event) => updateSelectedTank("startTime", event.target.value)} />
              </label>

              <div className="split-inputs">
                <label>
                  <span>Saturation</span>
                  <input type="number" value={selectedTank.saturation} onChange={(event) => updateSelectedTank("saturation", Number(event.target.value))} />
                </label>
                <label>
                  <span>pH</span>
                  <input type="number" step="0.1" value={selectedTank.ph} onChange={(event) => updateSelectedTank("ph", Number(event.target.value))} />
                </label>
              </div>
            </div>
          </Card>

          <div className="summary-grid">
            <Card>
              <div className="muted-heading"><Icon label="⏳" /> Live countdown</div>
              <div className="countdown">{formatCountdown(tankTiming.timeToDue)}</div>
              <p className="muted">until transfer out is due</p>
            </Card>

            <Card className="wide-card">
              <div className="tank-title-row">
                <div>
                  <p className="muted-heading">Current Tank</p>
                  <h2>{selectedTank.id}</h2>
                </div>
                <span className={statusClass}>{tankTiming.displayStatus}</span>
              </div>
              <div className="time-grid">
                <div><p>Settling Started</p><strong>{formatDateTime(tankTiming.start)}</strong></div>
                <div><p>Pit Prep By</p><strong>{formatDateTime(tankTiming.pitPrep)}</strong></div>
                <div><p>Transfer Due</p><strong>{formatDateTime(tankTiming.due)}</strong></div>
              </div>
            </Card>
          </div>

          <Card>
            <div className="next-action">
              <Icon label={tankTiming.isMissed ? "⚠️" : "✅"} />
              <div>
                <p className="muted-heading">Next Action</p>
                <strong>{tankTiming.nextAction}</strong>
              </div>
            </div>
          </Card>
        </div>

        <aside className="side-column">
          <Card>
            <p className="muted-heading">Next Tank Out</p>
            <h3>{nextTankOut?.id || "None"}</h3>
            <p className="muted">Due: {nextTankOut ? formatDateTime(nextTankOut.due) : "Not set"}</p>
            <div className="mini-panel">
              <p>Time Remaining</p>
              <strong>{nextTankOut ? formatCountdown(nextTankOut.due.getTime() - now.getTime()) : "00h 00m"}</strong>
            </div>
          </Card>

          <Card>
            <p className="muted-heading">Tank Quality</p>
            <div className="quality-row"><span><Icon label="💧" /> Saturation</span><strong>{selectedTank.saturation} g/L</strong></div>
            <div className="quality-row"><span><Icon label="🧪" /> pH</span><strong>{selectedTank.ph}</strong></div>
          </Card>

          <Card>
            <p className="muted-heading">Confirmation</p>
            <div className="button-stack">
              <Button onClick={() => updateSelectedTank("transferStarted", true)}>Confirm Transfer Started</Button>
              <Button variant="secondary" onClick={() => updateSelectedTank("status", "Settling")}>Confirm Settling Started</Button>
              <Button variant="secondary" onClick={resetSavedData}>Reset Saved Data</Button>
            </div>
          </Card>
        </aside>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<SettlingTankOperatorDashboard />);
