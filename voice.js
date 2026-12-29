(() => {
  "use strict";

  const input = document.getElementById("messageInput");
  const form = document.getElementById("chatForm");
  const status = document.getElementById("status");
  const orb = document.querySelector(".orb-wrap");
  const composer = document.querySelector(".composer");

  if (!input || !form || !composer) return;

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  let recognition = null;
  let listening = false;
  let voiceEnabled = localStorage.getItem("caesar_voice_enabled") !== "false";

  // Add voice styling without changing the existing stylesheet.
  const style = document.createElement("style");
  style.textContent = `
    .caesar-voice-controls {
      display:flex;
      gap:9px;
      margin-top:12px;
      flex-wrap:wrap;
    }

    .caesar-voice-btn {
      border:1px solid rgba(216,180,92,.45);
      background:#151a23;
      color:#ffe3a0;
      padding:11px 14px;
      border-radius:10px;
      font-size:11px;
      font-weight:bold;
      flex:1;
      min-width:110px;
    }

    .caesar-voice-btn.active {
      background:rgba(104,207,255,.15);
      border-color:#68cfff;
      color:#68cfff;
    }

    .orb-wrap.listening .orb {
      box-shadow:0 0 35px #68cfff,0 0 80px rgba(104,207,255,.5);
    }

    .orb-wrap.listening .ring {
      border-color:#68cfff;
      animation-duration:2s;
    }

    .orb-wrap.speaking .orb {
      animation-duration:.7s;
      box-shadow:0 0 45px #ffe3a0,0 0 90px rgba(216,180,92,.6);
    }

    .orb-wrap.thinking .ring {
      animation-duration:3s;
    }

    .caesar-voice-note {
      color:#89919d;
      font-size:10px;
      margin-top:8px;
      line-height:1.5;
    }
  `;
  document.head.appendChild(style);

  // Create the controls.
  const controls = document.createElement("div");
  controls.className = "caesar-voice-controls";

  controls.innerHTML = `
    <button type="button" class="caesar-voice-btn" id="caesarMic">
      🎙 SPEAK TO CAESAR
    </button>

    <button type="button" class="caesar-voice-btn" id="caesarVoiceToggle">
      🔊 VOICE: ON
    </button>
  `;

  const note = document.createElement("div");
  note.className = "caesar-voice-note";
  note.textContent =
    "Use your microphone to speak. CAESAR can read its replies aloud.";

  composer.appendChild(controls);
  composer.appendChild(note);

  const micButton = document.getElementById("caesarMic");
  const voiceButton = document.getElementById("caesarVoiceToggle");

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function setOrbState(state) {
    if (!orb) return;

    orb.classList.remove("listening", "thinking", "speaking");

    if (state) orb.classList.add(state);
  }

  function updateVoiceButton() {
    voiceButton.textContent = voiceEnabled
      ? "🔊 VOICE: ON"
      : "🔇 VOICE: OFF";

    voiceButton.classList.toggle("active", voiceEnabled);
    localStorage.setItem(
      "caesar_voice_enabled",
      String(voiceEnabled)
    );
  }

  // Spoken replies.
  function speak(text) {
    if (!voiceEnabled || !("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();

    const cleanText = String(text)
      .replace(/```[\s\S]*?```/g, " Code block omitted. ")
      .replace(/[#*`]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);

    utterance.rate = 1;
    utterance.pitch = 0.95;
    utterance.volume = 1;

    utterance.onstart = () => setOrbState("speaking");

    utterance.onend = () => setOrbState("");

    utterance.onerror = () => setOrbState("");

    setOrbState("speaking");
    window.speechSynthesis.speak(utterance);
  }

  voiceButton.addEventListener("click", () => {
    voiceEnabled = !voiceEnabled;

    if (!voiceEnabled && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setOrbState("");
    }

    updateVoiceButton();
    setStatus(
      voiceEnabled
        ? "CAESAR voice responses enabled."
        : "CAESAR voice responses disabled."
    );
  });

  updateVoiceButton();

  // Speech recognition.
  if (!SpeechRecognition) {
    micButton.disabled = true;
    micButton.textContent = "MICROPHONE UNSUPPORTED";
    note.textContent =
      "Your browser does not support speech recognition. Try an updated Chrome browser.";
  } else {
    recognition = new SpeechRecognition();

    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      listening = true;
      micButton.textContent = "🔵 LISTENING...";
      micButton.classList.add("active");
      setOrbState("listening");
      setStatus("CAESAR is listening. Speak now...");
    };

    recognition.onresult = event => {
      let transcript = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }

      input.value = transcript.trim();
    };

    recognition.onerror = event => {
      listening = false;
      micButton.textContent = "🎙 SPEAK TO CAESAR";
      micButton.classList.remove("active");
      setOrbState("");

      const messages = {
        "not-allowed": "Microphone permission was denied.",
        "no-speech": "No speech detected. Try again.",
        "network": "Speech recognition needs an internet connection.",
        "audio-capture": "No microphone was detected."
      };

      setStatus(messages[event.error] || "Microphone error: " + event.error);
    };

    recognition.onend = () => {
      listening = false;
      micButton.textContent = "🎙 SPEAK TO CAESAR";
      micButton.classList.remove("active");
      setOrbState("");

      if (input.value.trim()) {
        setStatus("Speech captured. Tap SEND to command CAESAR.");
      }
    };

    micButton.addEventListener("click", () => {
      if (listening) {
        recognition.stop();
        return;
      }

      try {
        input.value = "";
        recognition.start();
      } catch (error) {
        setStatus("Microphone could not start. Please try again.");
      }
    });
  }

  // Detect new CAESAR replies and read them aloud.
  const chatBox = document.getElementById("chatBox");

  if (chatBox) {
    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (
            node.nodeType === 1 &&
            node.classList.contains("message") &&
            node.classList.contains("ai")
          ) {
            const content = node.querySelector(".message-content");

            if (content) {
              setOrbState("thinking");

              if (voiceEnabled) {
                speak(content.innerText);
              } else {
                setOrbState("");
              }
            }
          }
        }
      }
    });

    observer.observe(chatBox, { childList: true });
  }

  // Stop speaking when the user starts a new command.
  form.addEventListener("submit", () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    setOrbState("thinking");
  });

  window.addEventListener("beforeunload", () => {
    if (recognition && listening) recognition.stop();

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  });

})();
