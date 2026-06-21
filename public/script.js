(() => {
  "use strict";

  const chatForm = document.getElementById("chat-form");
  const userInput = document.getElementById("user-input");
  const chatBox = document.getElementById("chat-box");

  if (!chatForm || !userInput || !chatBox) {
    console.error("Required chat elements are missing in the DOM.");
    return;
  }

  const conversation = [];
  let isRequestInFlight = false;
  let botMessageCount = 0;
  const shadowClasses = ["shadow-yellow", "shadow-blue", "shadow-pink"];

  const ROBOT_SVG = `
    <svg class="bot-avatar" viewBox="0 0 40 40" width="32" height="32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <line x1="20" y1="8" x2="20" y2="4" stroke="black" stroke-width="3" stroke-linecap="round"/>
      <circle cx="20" cy="4" r="3" fill="#e62b8a" stroke="black" stroke-width="3"/>
      <rect x="6" y="8" width="28" height="24" rx="6" fill="white" stroke="black" stroke-width="3"/>
      <rect x="2" y="16" width="4" height="8" rx="2" fill="#fcd92c" stroke="black" stroke-width="3"/>
      <rect x="34" y="16" width="4" height="8" rx="2" fill="#fcd92c" stroke="black" stroke-width="3"/>
      <circle cx="14" cy="18" r="3.5" fill="#0066cc" stroke="black" stroke-width="2.5"/>
      <circle cx="26" cy="18" r="3.5" fill="#0066cc" stroke="black" stroke-width="2.5"/>
      <rect x="13" y="24" width="14" height="4" rx="2" fill="#fcd92c" stroke="black" stroke-width="2"/>
    </svg>
  `;

  function scrollToBottom() {
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  function formatMessageText(text) {
    // Escape HTML first to prevent XSS
    let escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    // Replace **text** with <strong>text</strong>
    escaped = escaped.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");

    // Replace newlines with <br/>
    escaped = escaped.replace(/\n/g, "<br/>");

    return escaped;
  }

  function createMessageElement(role, text, options = {}) {
    const { pending = false } = options;

    const containerEl = document.createElement("div");
    containerEl.className = `message-container ${role}${pending ? " is-pending" : ""}`;
    containerEl.dataset.role = role;

    if (role === "model") {
      containerEl.innerHTML = ROBOT_SVG;
      // Cycle through shadow styles
      const shadowClass = shadowClasses[botMessageCount % shadowClasses.length];
      containerEl.classList.add(shadowClass);
      if (!pending) {
        botMessageCount++;
      }
    }

    const bubbleEl = document.createElement("div");
    bubbleEl.className = "message-bubble";
    bubbleEl.innerHTML = formatMessageText(text);

    containerEl.appendChild(bubbleEl);
    chatBox.appendChild(containerEl);
    scrollToBottom();

    return containerEl;
  }

  function updateMessageText(containerEl, newText) {
    const bubbleEl = containerEl.querySelector(".message-bubble");
    if (bubbleEl) {
      bubbleEl.innerHTML = formatMessageText(newText);
    }
  }

  function setFormDisabled(disabled) {
    userInput.disabled = disabled;
    const inputWrapper = document.querySelector(".input-wrapper");
    if (inputWrapper) {
      if (disabled) {
        inputWrapper.classList.add("disabled");
      } else {
        inputWrapper.classList.remove("disabled");
      }
    }
    const submitButton = document.getElementById("send-btn");
    if (submitButton) submitButton.disabled = disabled;
  }

  async function sendConversationToServer(payloadConversation) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ conversation: payloadConversation }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      return data;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // Pre-populate with welcome messages mimicking the mockup design
  createMessageElement("model", "Halo! Ada yang bisa saya bantu hari ini? 🚀");

  chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (isRequestInFlight) return;

    const userMessage = userInput.value.trim();
    if (!userMessage) return;

    createMessageElement("user", userMessage);
    conversation.push({ role: "user", text: userMessage });

    userInput.value = "";
    userInput.focus();

    const thinkingEl = createMessageElement("model", "Thinking...", {
      pending: true,
    });

    isRequestInFlight = true;
    setFormDisabled(true);

    try {
      const data = await sendConversationToServer(conversation);

      const aiReply =
        typeof data?.result === "string" ? data.result.trim() : "";

      if (aiReply) {
        updateMessageText(thinkingEl, aiReply);
        thinkingEl.classList.remove("is-pending");
        botMessageCount++;
        conversation.push({ role: "model", text: aiReply });
      } else {
        updateMessageText(thinkingEl, "Sorry, no response received.");
        thinkingEl.classList.remove("is-pending");
        botMessageCount++;
      }
    } catch (error) {
      console.error("Chat request failed:", error);
      updateMessageText(thinkingEl, "Failed to get response from server.");
      thinkingEl.classList.remove("is-pending");
      botMessageCount++;
    } finally {
      isRequestInFlight = false;
      setFormDisabled(false);
      userInput.focus();
      scrollToBottom();
    }
  });
})();
