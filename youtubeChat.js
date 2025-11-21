// =============================
// RAW YOUTUBE INNERTUBE LIVECHAT CLIENT
// Works for ALL modern livestreams (2025)
// =============================

const fetch = require("node-fetch");
const io = require("socket.io-client");

// Connect to your Country Battles server
const socket = io("http://localhost:3000");

// Your livestream ID
const LIVE_ID = "eECXfWTWu1c";

// Polling delay between fetching chat messages
const CHAT_DELAY = 2500;

// Continuation token to keep fetching chat
let continuation = null;

// Get initial continuation token
async function getContinuation() {
    const res = await fetch(`https://www.youtube.com/watch?v=${LIVE_ID}`);
    const text = await res.text();

    const match = text.match(/"liveChatRenderer":\{"continuations":\[\{"reloadContinuationData":\{"continuation":"([^"]+)/);
    if (match) {
        continuation = match[1];
        console.log("Got initial continuation!");
    } else {
        console.log("⚠ Could not find continuation token. Is the stream live & chat enabled?");
    }
}

// Fetch live chat messages using Innertube API
async function fetchChat() {
    if (!continuation) return;

    try {
        const res = await fetch("https://www.youtube.com/youtubei/v1/live_chat/get_live_chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Youtube-Client-Version": "2.20240101.00.00",
                "X-Youtube-Client-Name": "WEB"
            },
            body: JSON.stringify({
                context: {
                    client: {
                        clientName: "WEB",
                        clientVersion: "2.20240101.00.00"
                    }
                },
                continuation: continuation
            })
        });

        const data = await res.json();

        // Extract next continuation token
        const cont = data.continuationContents?.liveChatContinuation?.continuations?.[0];
        if (cont?.invalidationContinuationData) {
            continuation = cont.invalidationContinuationData.continuation;
        } else if (cont?.timedContinuationData) {
            continuation = cont.timedContinuationData.continuation;
        }

        // Extract chat messages
        const actions = data.continuationContents?.liveChatContinuation?.actions || [];

        for (const action of actions) {
            const msg = action.addChatItemAction?.item?.liveChatTextMessageRenderer;
            if (!msg) continue;

            const txt = msg.message.runs.map(r => r.text || "").join("");

            console.log("YT Chat:", txt);

            if (txt.length >= 2) {
                const code = txt.substring(0, 2).toUpperCase();
                socket.emit("vote", code);
            }
        }

    } catch (err) {
        console.error("Chat Fetch Error:", err);
    }
}

// Main polling loop
async function start() {
    await getContinuation();

    if (!continuation) {
        console.log("Could not start chat – no continuation. Stream must be live and public.");
        return;
    }

    console.log("YouTube Chat Connected!");

    setInterval(fetchChat, CHAT_DELAY);
}

start();
