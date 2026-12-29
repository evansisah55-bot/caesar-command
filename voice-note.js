(() => {
  "use strict";

  const composer = document.querySelector(".composer");
  const chatBox = document.getElementById("chatBox");
  const status = document.getElementById("status");

  if (!composer || !chatBox) return;

  let recorder = null;
  let stream = null;
  let chunks = [];
  let audioBlob = null;
  let recording = false;
  let seconds = 0;
  let timer = null;
  let busy = false;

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
      <button type="button" id="vnRecord" class="voice-note-button">
        🎙 RECORD
      </button>

      <button type="button" id="vnSend"
        class="voice-note-button" disabled>
        SEND TO CAESAR
      </button>

      <button type="button" id="vnDiscard"
        class="voice-note-button" disabled>
        DISCARD
      </button>
    </div>

    <div id="vnTimer" class="voice-note-timer">
      Ready to record
    </div>

    <audio id="vnPreview" class="voice-note-preview"
      controls></audio>

    <div class="voice-note-hint">
      Record a voice message and send it to CAESAR for understanding.
      Maximum recording time: 30 seconds.
    </div>
  `;

  composer.appendChild(panel);

  const recordButton = document.getElementById("vnRecord");
  const sendButton = document.getElementById("vnSend");
  const discardButton = document.getElementById("vnDiscard");
  const timerDisplay = document.getElementById("vnTimer");
  const preview = document.getElementById("vnPreview");

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function formatTime(value) {
    const minutes = Math.floor(value / 60);
    const remaining = value % 60;

    return String(minutes).padStart(2, "0") +
      ":" +
      String(remaining).padStart(2, "0");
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

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia ||
        !window.MediaRecorder) {
      setStatus("Your browser does not support audio recording.");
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

      const selectedFormat = formats.find(format =>
        MediaRecorder.isTypeSupported(format)
      );

      recorder = selectedFormat
        ? new MediaRecorder(stream, { mimeType: selectedFormat })
        : new MediaRecorder(stream);

      chunks = [];
      audioBlob = null;
      seconds = 0;

      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onstop = () => {
        resetTimer();
        releaseMicrophone();

        if (chunks.length === 0) {
          setStatus("No audio was recorded.");
          return;
        }

        audioBlob = new Blob(chunks, {
          type: recorder.mimeType || "audio/webm"
        });

        if (audioBlob.size > 2500000) {
          audioBlob = null;
          setStatus("Recording too large. Please record a shorter message.");
          sendButton.disabled = true;
          discardButton.disabled = true;
          return;
        }

        preview.src = URL.createObjectURL(audioBlob);
        preview.style.display = "block";

        recordButton.textContent = "🎙 RECORD AGAIN";
        recordButton.classList.remove("recording");

        sendButton.disabled = false;
        discardButton.disabled = false;

        timerDisplay.textContent =
          "Recording ready · " + formatTime(seconds);

        setStatus("Voice note ready. Preview or send it to CAESAR.");
      };

      recorder.start();

      recording = true;
      recordButton.textContent = "■ STOP RECORDING";
      recordButton.classList.add("recording");

      sendButton.disabled = true;
      discardButton.disabled = true;

      timerDisplay.textContent = "00:00";

      timer = setInterval(() => {
        seconds++;

        timerDisplay.textContent = formatTime(seconds);

        if (seconds >= 30) {
          stopRecording();
        }
      }, 1000);

      setStatus("CAESAR is recording your voice note...");

    } catch (error) {
      releaseMicrophone();
      setStatus("Microphone access failed. Check your browser permissions.");
    }
  }

  function stopRecording() {
    if (!recorder || !recording) return;

    recording = false;
    recorder.stop();
  }

  function discardRecording() {
    if (recording) stopRecording();

    audioBlob = null;
    chunks = [];

    preview.pause();
    preview.removeAttribute("src");
    preview.style.display = "none";

    sendButton.disabled = true;
    discardButton.disabled = true;

    recordButton.textContent = "🎙 RECORD";
    recordButton.classList.remove("recording");

    timerDisplay.textContent = "Ready to record";

    setStatus("Voice note discarded.");
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        const result = String(reader.result);
        resolve(result.split(",")[1]);
      };

      reader.onerror = () => reject(
        new Error("Could not read audio recording.")
      );

      reader.readAsDataURL(blob);
    });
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
          mimeType: audioBlob.type || "audio/webm",
          instruction:
            "Listen to this voice note. Transcribe it accurately, understand the request, and answer the speaker."
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Voice processing failed.");
      }

      const userMessage = document.createElement("div");
      userMessage.className = "message user";

      userMessage.innerHTML = `
        <span class="message-label">YOU · VOICE NOTE</span>
        <div class="message-content">🎙 Audio message sent</div>
      `;

      chatBox.appendChild(userMessage);

      const aiMessage = document.createElement("div");
      aiMessage.className = "message ai";

      const label = document.createElement("span");
      label.className = "message-label";
      label.textContent = "CAESAR AI";

      const content = document.createElement("div");
      content.className = "message-content";
      content.textContent = data.reply;

      aiMessage.append(label, content);
      chatBox.appendChild(aiMessage);

      chatBox.scrollTop = chatBox.scrollHeight;

      discardRecording();
      setStatus("CAESAR has processed your voice note.");

    } catch (error) {
      setStatus(error.message);
    } finally {
      busy = false;
      sendButton.disabled = !audioBlob;
      recordButton.disabled = false;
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

  sendButton.addEventListener("click", sendVoiceNote);
  discardButton.addEventListener("click", discardRecording);

  window.addEventListener("beforeunload", () => {
    resetTimer();
    releaseMicrophone();
  });

})();
