(() => {
  "use strict";

  const composer = document.querySelector(".composer");
  const chatBox = document.getElementById("chatBox");
  const status = document.getElementById("status");

  if (!composer || !chatBox) return;

  const HISTORY_KEY = "caesar_ai_conversation_v1";
  const MAX_SECONDS = 30;
  const MAX_AUDIO_BYTES = 2500000;

  let recorder = null;
  let stream = null;
  let chunks = [];
  let audioBlob = null;
  let recording = false;
  let seconds = 0;
  let timer = null;
  let busy = false;
  let previewUrl = null;

  const style = document.createElement("style");

  style.textContent = `
    .voice-note-panel {
      margin-top:14px;
      padding:13px;
      background:#111722;
      border:1px solid rgba(216,180,92,.3);
      border-radius:12px;
    }

    .voice-note-title {
      color:#d8b45c;
      font-size:10px;
      letter-spacing:2px;
      margin-bottom:12px;
      font-weight:bold;
    }

    .voice-note-actions {
      display:flex;
      gap:8px;
      flex-wrap:wrap;
    }

    .voice-note-button {
      flex:1;
      min-width:100px;
      padding:12px 8px;
      border-radius:9px;
      border:1px solid rgba(216,180,92,.4);
      background:#171e29;
      color:#ffe3a0;
      font-size:11px;
      font-weight:bold;
    }

    .voice-note-button.recording {
      border-color:#ff5555;
      color:#ff7777;
      animation:voicePulse 1.2s infinite;
    }

    .voice-note-button:disabled {
      opacity:.4;
      cursor:not-allowed;
    }

    .voice-note-timer {
      color:#68cfff;
      font-size:12px;
      margin:10px 0;
    }

    .voice-note-preview {
      display:none;
      width:100%;
      margin-top:12px;
    }

    .voice-note-hint {
      color:#89919d;
      font-size:10px;
      margin-top:9px;
      line-height:1.5;
    }

    @keyframes voicePulse {
      50% { opacity:.45; }
    }
  `;

  document.head.appendChild(style);

  const panel = document.createElement("section");

  panel.className = "voice-note-panel";

  panel.innerHTML = `
    <div class="voice-note-title">
      ◈ CAESAR VOICE MESSENGER
    </div>

    <div class="voice-note-actions">

      <button type="button"
        id="vnRecord"
        class="voice-note-button">
        🎙 RECORD
      </button>

      <button type="button"
        id="vnSend"
        class="voice-note-button"
        disabled>
        SEND TO CAESAR
      </button>

      <button type="button"
        id="vnDiscard"
        class="voice-note-button"
        disabled>
        DISCARD
      </button>

    </div>

    <div id="vnTimer" class="voice-note-timer">
      Ready to record
    </div>

    <audio
      id="vnPreview"
      class="voice-note-preview"
      controls>
    </audio>

    <div class="voice-note-hint">
      Record a voice message and send it to CAESAR.
      Maximum recording time: 30 seconds.
    </div>
  `;

  composer.appendChild(panel);

  const recordButton = panel.querySelector("#vnRecord");
  const sendButton = panel.querySelector("#vnSend");
  const discardButton = panel.querySelector("#vnDiscard");
  const timerDisplay = panel.querySelector("#vnTimer");
  const preview = panel.querySelector("#vnPreview");

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function formatTime(value) {
    return (
      String(Math.floor(value / 60)).padStart(2, "0") +
      ":" +
      String(value % 60).padStart(2, "0")
    );
  }

  function releaseMicrophone() {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      stream = null;
    }
  }

  function resetTimer() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function revokePreview() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
  }

  function stopRecording() {
    if (!recorder || !recording) return;

    recording = false;
    recordButton.disabled = true;

    try {
      recorder.stop();
    } catch (error) {
      resetTimer();
      releaseMicrophone();
      recordButton.disabled = false;

      setStatus("Could not stop recording. Try again.");
    }
  }

  async function startRecording() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder
    ) {
      setStatus(
        "Recording is unsupported. Use Chrome over HTTPS."
      );
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true
      });

      const formats = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg"
      ];

      const selectedFormat = formats.find(type =>
        MediaRecorder.isTypeSupported(type)
      );

      recorder = selectedFormat
        ? new MediaRecorder(stream, {
            mimeType: selectedFormat
          })
        : new MediaRecorder(stream);

      chunks = [];
      audioBlob = null;
      seconds = 0;

      revokePreview();

      preview.removeAttribute("src");
      preview.style.display = "none";

      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onerror = () => {
        resetTimer();
        releaseMicrophone();

        recording = false;

        recordButton.disabled = false;
        recordButton.classList.remove("recording");
        recordButton.textContent = "🎙 RECORD";

        setStatus("Recording error. Please try again.");
      };

      recorder.onstop = () => {
        resetTimer();
        releaseMicrophone();

        recordButton.disabled = false;
        recordButton.classList.remove("recording");

        if (!chunks.length) {
          recordButton.textContent = "🎙 RECORD";
          setStatus("No audio was recorded.");
          return;
        }

        audioBlob = new Blob(chunks, {
          type:
            recorder.mimeType ||
            chunks[0].type ||
            "audio/webm"
        });

        if (audioBlob.size > MAX_AUDIO_BYTES) {
          audioBlob = null;

          sendButton.disabled = true;
          discardButton.disabled = true;

          recordButton.textContent = "🎙 RECORD AGAIN";

          setStatus(
            "Recording too large. Please record a shorter message."
          );

          return;
        }

        previewUrl = URL.createObjectURL(audioBlob);

        preview.src = previewUrl;
        preview.style.display = "block";

        recordButton.textContent = "🎙 RECORD AGAIN";

        sendButton.disabled = false;
        discardButton.disabled = false;

        timerDisplay.textContent =
          "Recording ready · " + formatTime(seconds);

        setStatus("Voice note ready to send.");
      };

      recorder.start();

      recording = true;

      recordButton.textContent = "■ STOP RECORDING";
      recordButton.classList.add("recording");

      sendButton.disabled = true;
      discardButton.disabled = true;

      timerDisplay.textContent = "00:00";

      setStatus("CAESAR is recording...");

      timer = setInterval(() => {
        seconds++;

        timerDisplay.textContent = formatTime(seconds);

        if (seconds >= MAX_SECONDS) {
          stopRecording();
        }
      }, 1000);

    } catch (error) {
      releaseMicrophone();

      recordButton.disabled = false;

      setStatus(
        error.name === "NotAllowedError"
          ? "Microphone permission denied. Allow microphone access."
          : "Cannot access microphone. Check browser permissions."
      );
    }
  }

  function discardRecording() {
    if (recording) {
      recording = false;

      try {
        recorder.stop();
      } catch (error) {}
    }

    resetTimer();
    releaseMicrophone();

    audioBlob = null;
    chunks = [];

    preview.pause();
    preview.removeAttribute("src");
    preview.style.display = "none";

    revokePreview();

    sendButton.disabled = true;
    discardButton.disabled = true;

    recordButton.disabled = false;
    recordButton.textContent = "🎙 RECORD";
    recordButton.classList.remove("recording");

    timerDisplay.textContent = "Ready to record";

    setStatus("Voice note discarded.");
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        const result = String(reader.result || "");
        const comma = result.indexOf(",");

        if (comma < 0) {
          reject(
            new Error("Could not encode recording.")
          );
          return;
        }

        resolve(result.slice(comma + 1));
      };

      reader.onerror = () => {
        reject(
          new Error("Could not read audio recording.")
        );
      };

      reader.readAsDataURL(blob);
    });
  }

  function saveVoiceExchange(transcript, answer) {
    try {
      const stored = JSON.parse(
        localStorage.getItem(HISTORY_KEY) || "[]"
      );

      const history = Array.isArray(stored)
        ? stored
        : [];

      history.push(
        {
          role: "user",
          parts: [
            { text: transcript }
          ]
        },
        {
          role: "model",
          parts: [
            { text: answer }
          ]
        }
      );

      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(history.slice(-40))
      );

    } catch (error) {
      setStatus(
        "Reply received, but conversation could not be saved."
      );
    }
  }

  function appendMessage(sender, labelText, message) {
    const box = document.createElement("div");

    box.className = "message " + sender;

    const label = document.createElement("span");

    label.className = "message-label";
    label.textContent = labelText;

    const content = document.createElement("div");

    content.className = "message-content";
    content.textContent = message;

    box.append(label, content);

    chatBox.appendChild(box);
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  async function sendVoiceNote() {
    if (!audioBlob || busy) return;

    busy = true;

    sendButton.disabled = true;
    recordButton.disabled = true;
    discardButton.disabled = true;

    setStatus("Sending voice note to CAESAR...");

    try {
      const audioBase64 = await blobToBase64(audioBlob);

      const response = await fetch("/api/voice", {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          audioBase64,

          mimeType:
            audioBlob.type || "audio/webm",

          instruction:
            "Listen carefully to this voice note. " +
            "First transcribe the exact words spoken. " +
            "Then understand the speaker's request and answer helpfully. " +
            "Separate the two sections using these exact headings: " +
            "WHAT I HEARD: and CAESAR'S RESPONSE:. " +
            "If the audio is unclear, explain that."
        })
      });

      let data;

      try {
        data = await response.json();
      } catch (error) {
        throw new Error(
          "Server returned an invalid response."
        );
      }

      if (!response.ok) {
        throw new Error(
          data.error || "Voice processing failed."
        );
      }

      if (
        !data.reply ||
        typeof data.reply !== "string"
      ) {
        throw new Error(
          "CAESAR returned an empty response."
        );
      }

      const reply = data.reply;

      const match = reply.match(
        /WHAT I HEARD:\s*([\s\S]*?)\s*CAESAR['’]S RESPONSE:\s*([\s\S]*)/i
      );

      const transcript = match
        ? match[1].trim()
        : "🎙 Audio message sent";

      const answer = match
        ? match[2].trim()
        : reply;

      appendMessage(
        "user",
        "YOU · VOICE NOTE",
        transcript
      );

      appendMessage(
        "ai",
        "CAESAR AI",
        answer
      );

      saveVoiceExchange(transcript, answer);

      discardRecording();

      setStatus(
        "CAESAR has processed your voice conversation."
      );

    } catch (error) {
      setStatus(
        error.message ||
        "Voice processing failed. Your recording is available to retry."
      );

    } finally {
      busy = false;

      recordButton.disabled = false;
      sendButton.disabled = !audioBlob;
      discardButton.disabled = !audioBlob;
    }
  }

  recordButton.addEventListener("click", () => {
    if (busy) return;

    if (recording) {
      stopRecording();
    } else {
      startRecording();
    }
  });

  sendButton.addEventListener(
    "click",
    sendVoiceNote
  );

  discardButton.addEventListener("click", () => {
    if (!busy) discardRecording();
  });

  window.addEventListener("beforeunload", () => {
    resetTimer();
    releaseMicrophone();
    revokePreview();
  });

})();
