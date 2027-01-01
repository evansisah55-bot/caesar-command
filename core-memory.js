/* CAESAR CORE memory: stored only in this browser on this device. */
(function () {
  const MEMORY_KEY = "caesar_core_memories_v1";
  const CHAT_KEY = "caesar_core_conversation_v1";

  function read(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  window.CaesarCoreMemory = {
    getMemories() {
      const value = read(MEMORY_KEY, []);
      return Array.isArray(value) ? value.filter(item => typeof item === "string") : [];
    },
    saveMemories(items) {
      const safe = (Array.isArray(items) ? items : [])
        .filter(item => typeof item === "string" && item.trim())
        .map(item => item.trim().slice(0, 500))
        .slice(0, 30);
      localStorage.setItem(MEMORY_KEY, JSON.stringify(safe));
      return safe;
    },
    getChat() {
      const value = read(CHAT_KEY, []);
      return Array.isArray(value) ? value : [];
    },
    saveChat(items) {
      localStorage.setItem(CHAT_KEY, JSON.stringify((Array.isArray(items) ? items : []).slice(-40)));
    },
    clearChat() {
      localStorage.removeItem(CHAT_KEY);
    },
    clearMemories() {
      localStorage.removeItem(MEMORY_KEY);
    }
  };
})();
