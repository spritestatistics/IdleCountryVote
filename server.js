// ===========================
//  SERVER.JS — WITH MILESTONES + SAVE SYSTEM
// ===========================

const express = require("express");
const app = express();
const http = require("http").createServer(app);
const io = require("socket.io")(http);

const fs = require("fs");

app.use(express.static(__dirname));
const PORT = 3000;

// ===========================
//  LOAD COUNTRY DATA
// ===========================
const countriesData = require("./countries.js");

let baseCountries = Object.keys(countriesData).map(code => ({
    code: code,
    name: countriesData[code].name,
    flag: countriesData[code].flag,
    votes: 0,
    points: 0
}));

// ===========================
//  LOAD SAVE FILE
// ===========================
let saved = {};

try {
    saved = JSON.parse(fs.readFileSync("./data.json", "utf8"));
    console.log("Loaded saved data.");
} catch {
    console.log("No save found. Starting fresh.");
    saved = {};
}

// ===========================
//  STATE
// ===========================
let state = {
    allCountries: baseCountries,
    rotatingIndex: 45
};

// =========================================
//  APPLY SAVED VOTES & POINTS
// =========================================
state.allCountries.forEach(c => {
    c.votes = saved.votes?.[c.code] ?? 0;
    c.points = saved.points?.[c.code] ?? 0;
});

// =========================================
// RESTORE MILESTONES + GOALS
// =========================================
let voteMilestones = saved.voteMilestones ?? [];
let pointMilestones = saved.pointMilestones ?? [];
let nextVoteGoal = saved.nextVoteGoal ?? {};
let nextPointGoal = saved.nextPointGoal ?? {};
let latestVotes = saved.latestVotes ?? [];
let nextRotationTime = Date.now() + 15000;

// ===========================
// MILESTONE THRESHOLDS 1K → 10T
// ===========================
const milestoneThresholds = [
    1e1, 2.5e1, 5e1, 1e2, 2.5e2, 5e2, 7.5e2, 1e3, 2e3, 3e3, 4e3, 5e3, 6e3, 7e3, 8e3, 9e3, 1e4, 2e4, 3e4, 4e4, 5e4, 6e4, 7e4, 8e4, 9e4, 1e5, 1.5e5, 2e5,
    2.5e5, 5e5, 1e6, 3e6, 5e6, 1e7, 2.5e7, 5e7, 1e8, 2.5e8, 5e8,
    1e9, 3e9, 5e9, 1e10, 2.5e10, 5e10, 1e11, 2e11, 3e11, 4e11, 5e11,
    1e12, 3e12, 5e12, 1e13, 2.5e13, 5e13, 1e14
];

// ===========================
// FORMAT SHORT (K / M / G / T)
// ===========================
function formatShort(n) {
    if (n >= 1e12) return (n / 1e12).toFixed(0) + "T";
    if (n >= 1e9) return (n / 1e9).toFixed(0) + "G";
    if (n >= 1e6) return (n / 1e6).toFixed(0) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(0) + "K";
    return n.toString();
}

// Fill missing milestone goals
state.allCountries.forEach(c => {
    if (!nextVoteGoal[c.code]) nextVoteGoal[c.code] = 10;
    if (!nextPointGoal[c.code]) nextPointGoal[c.code] = 10;
});

// ===========================
//  SORT COUNTRIES (Utonish Style)
//  + ASSIGN BOTH POINT RANK & VOTE RANK
// ===========================
function sortCountries() {
    // Point-based ordering for display
    state.allCountries.sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.votes !== a.votes) return b.votes - a.votes;
        return a.code.localeCompare(b.code);
    });

    // Points rank (1 = highest points)
    state.allCountries.forEach((c, i) => c.rank = i + 1);

    // Vote rank (1 = most votes)
    const byVotes = [...state.allCountries].sort((a, b) => {
        if (b.votes !== a.votes) return b.votes - a.votes;
        if (b.points !== a.points) return b.points - a.points;
        return a.code.localeCompare(b.code);
    });

    byVotes.forEach((c, i) => {
        c.voteRank = i + 1;
    });
}

// Initial sort + rank
sortCountries();

// ===========================
//  BUILD 4 COLUMNS FOR CLIENT
// ===========================
function buildColumns() {
    const col1 = state.allCountries.slice(0, 15);
    const col2 = state.allCountries.slice(15, 30);
    const col3 = state.allCountries.slice(30, 45);

    const start = state.rotatingIndex;
    const col4 = state.allCountries.slice(start, start + 15);

    return [...col1, ...col2, ...col3, ...col4];
}

// ===========================
//  HANDLE VOTES
// ===========================
io.on("connection", socket => {

    socket.on("vote", msg => {
        if (!msg || msg.length < 2) return;

        const code = msg.substring(0, 2).toUpperCase();
        const c = state.allCountries.find(x => x.code === code);
        if (!c) return;

        c.votes++;

        // Add to latest votes
        latestVotes.push(c.flag);
        if (latestVotes.length > 50) latestVotes.shift();

        // ===========================
        // Vote milestone
        // ===========================
        if (c.votes >= nextVoteGoal[code]) {

            voteMilestones.unshift({
                flag: c.flag,
                code: c.code,
                milestone: formatShort(nextVoteGoal[c.code])
            });

            // Only keep 5 vote milestones
            if (voteMilestones.length > 5) voteMilestones.pop();

            let idx = milestoneThresholds.indexOf(nextVoteGoal[c.code]);
            if (idx < milestoneThresholds.length - 1)
                nextVoteGoal[c.code] = milestoneThresholds[idx + 1];
        }

        sortCountries();

        io.emit("update", {
            countries: buildColumns(),         // what appears on screen
            allCountries: state.allCountries,  // used for accurate totals
            latestVotes,
            voteMilestones,
            pointMilestones,
            nextRotationTime
        });
    });

});

// ===========================
//  POINT GAIN EVERY SECOND
// ===========================
setInterval(() => {
    state.allCountries.forEach(c => {
        c.points += c.votes;

        // ===========================
        // Point milestone
        // ===========================
        if (c.points >= nextPointGoal[c.code]) {

            pointMilestones.unshift({
                flag: c.flag,
                code: c.code,
                milestone: formatShort(nextPointGoal[c.code])
            });

            // Only keep 5 point milestones
            if (pointMilestones.length > 5) pointMilestones.pop();

            let idx = milestoneThresholds.indexOf(nextPointGoal[c.code]);
            if (idx < milestoneThresholds.length - 1)
                nextPointGoal[c.code] = milestoneThresholds[idx + 1];
        }

        if (c.votes >= nextVoteGoal[c.code]) {

            voteMilestones.unshift({
                flag: c.flag,
                code: c.code,
                milestone: formatShort(nextVoteGoal[c.code])
            });

            // Only keep 5 vote milestones
            if (voteMilestones.length > 5) voteMilestones.pop();

            let idx = milestoneThresholds.indexOf(nextVoteGoal[c.code]);
            if (idx < milestoneThresholds.length - 1)
                nextVoteGoal[c.code] = milestoneThresholds[idx + 1];
        }
    });

    sortCountries();

    io.emit("update", {
        countries: buildColumns(),         // what appears on screen
        allCountries: state.allCountries,  // used for accurate totals
        latestVotes,
        voteMilestones,
        pointMilestones,
        nextRotationTime
    });
}, 1000);

// ===========================
//  ROTATE 4TH COLUMN
// ===========================
setInterval(() => {
    state.rotatingIndex += 15;
    if (state.rotatingIndex >= state.allCountries.length)
        state.rotatingIndex = 45;

    nextRotationTime = Date.now() + 15000;

}, 15000);

// ===========================
//  SAVE DATA EVERY 5 SECONDS
// ===========================
setInterval(() => {

    const out = {
        votes: {},
        points: {},
        nextVoteGoal,
        nextPointGoal,
        voteMilestones,
        pointMilestones,
        latestVotes
    };

    state.allCountries.forEach(c => {
        out.votes[c.code] = c.votes;
        out.points[c.code] = c.points;
    });

    fs.writeFileSync("./data.json", JSON.stringify(out, null, 2));

}, 5000);

// ===========================
http.listen(PORT, () => {
    console.log("Server running http://localhost:" + PORT);
});
