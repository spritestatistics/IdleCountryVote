const socket = io();

let state = {
    countries: [],
    latestVotes: []
};

/* ============================= */
/* NAME CUTTER */
/* ============================= */

function cutName(n) {
    return n.length > 16 ? n.substring(0, 16) + "...": n;
}

/* ============================= */
/* CREATE COUNTRY ROW */
/* ============================= */

function makeCountryRow(c) {
    const div = document.createElement("div");
    div.className = "countryRow";

    // Points first, vote rank in parentheses, flag on BOTH rows
    div.innerHTML = `
        <div class="row1">
            <span class="flag">${c.flag}</span>
            <span class="pointsTop">${c.rank}</span>
            <span class="voteRank">(${c.voteRank})</span>
            <span class="code">${c.code}</span>
            <span class="dash">-</span>
            <span class="name">${cutName(c.name)}</span>
        </div>

        <div class="row2">
            <span class="points">${c.points.toLocaleString()}</span>
            <span class="votes">${c.votes.toLocaleString()}</span>
        </div>
    `;

    return div;
}

/* ============================= */
/* RENDER COUNTRY COLUMNS */
/* ============================= */

function renderCountries() {
    const container = document.getElementById("countries");
    container.innerHTML = "";

    const perCol = 15;
    let colCount = 4;

    for (let i = 0; i < colCount; i++) {
        const col = document.createElement("div");
        col.className = "col";

        const start = i * perCol;
        const slice = state.countries.slice(start, start + perCol);

        slice.forEach(c => col.appendChild(makeCountryRow(c)));
        container.appendChild(col);
    }
}

/* ============================= */
/* RENDER LATEST VOTES */
/* ============================= */

function renderLatestVotes() {
    const box = document.getElementById("latestVotes");
    box.innerHTML = "";

    state.latestVotes.slice(-50).forEach(flag => {
        const f = document.createElement("div");
        f.className = "latestVoteFlag";
        f.textContent = flag;
        box.appendChild(f);
    });
}

/* ============================= */
/* SOCKET UPDATE HANDLER */
/* ============================= */

let nextRotationTime = Date.now();

socket.on("update", data => {
    state.countries = data.countries;
    state.latestVotes = data.latestVotes;

    // rotation timer sync
    nextRotationTime = data.nextRotationTime;

    renderCountries();
    renderLatestVotes();

    // Total votes & points (header, left side)
    const totalVotes = data.allCountries.reduce((a, c) => a + c.votes, 0);
    const totalPoints = data.allCountries.reduce((a, c) => a + c.points, 0);

    document.getElementById("headerVotes").textContent =
        "Total votes: " + totalVotes.toLocaleString() + " | Total points: " + totalPoints.toLocaleString();

    // --- Vote Milestones ---
    const vBox = document.getElementById("voteMilestones");
    vBox.innerHTML = "";
    if (data.voteMilestones) {
        data.voteMilestones.slice(0, 5).forEach(m => {
            const div = document.createElement("div");
            div.className = "milestoneItem";
            div.innerHTML = `${m.flag} ${m.code} ${m.milestone}`;
            vBox.appendChild(div);
        });
    }

    // --- Point Milestones ---
    const pBox = document.getElementById("pointMilestones");
    pBox.innerHTML = "";
    if (data.pointMilestones) {
        data.pointMilestones.slice(0, 5).forEach(m => {
            const div = document.createElement("div");
            div.className = "milestoneItem";
            div.innerHTML = `${m.flag} ${m.code} ${m.milestone}`;
            pBox.appendChild(div);
        });
    }
});

console.log("Client loaded.");

/* ============================= */
/* ACCURATE ROTATION COUNTDOWN */
/* ============================= */

setInterval(() => {
    const now = Date.now();
    const diff = Math.max(0, Math.floor((nextRotationTime - now) / 1000));

    document.getElementById("headerRotation").textContent =
        "Next: " + diff + "s";
}, 200);

/* ============================= */
/* UTC CLOCK */
/* ============================= */

function updateUTCClock() {
    const now = new Date();
    const utc = now.toISOString().split("T")[1].split(".")[0];
    document.getElementById("headerUTC").textContent = "UTC: " + utc;
}

setInterval(updateUTCClock, 1000);
updateUTCClock();
