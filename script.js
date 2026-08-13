/**
 * ReplyAI - AI Email Reply Assistant (Client-Side)
 * Developer: Antigravity AI
 * Technology: ES6 JavaScript, Fetch API, LocalStorage
 */

// ==========================================================================
// 1. CONFIGURATION
// ==========================================================================
// You can paste your Gemini API key here as a fallback configuration,
// or configure it directly in the web app UI (settings modal) to store it in LocalStorage.
const GEMINI_API_KEY = ""; 

// Default model config
const DEFAULT_MODEL = "gemini-1.5-flash";

// Prompt Template
const PROMPT_TEMPLATE = `You are an expert professional email writer.

Write a reply and suggest subject lines based on:

Received Email:
{{email}}

Tone:
{{tone}}

Length:
{{length}}

Language:
{{language}}

Extra Instructions:
{{instructions}}

Rules:
- Be grammatically correct.
- Keep the requested tone.
- Do not invent facts.
- Be concise unless detailed is selected.
- Format as a real email.
- Include greeting and closing.
- Do not explain your reasoning.
- Output the reply in the requested language ({{language}}).

Output format:
You MUST output the result in this exact structure with these exact delimiters:
===SUBJECTS===
[Generate 3 distinct, context-matching email subject lines in {{language}}, one per line]
===REPLY===
[The email reply body in {{language}}]`;

// ==========================================================================
// 2. STATE VARIABLES
// ==========================================================================
let appState = {
  apiKey: "",
  model: DEFAULT_MODEL,
  lastGeneratedReply: "",
  theme: "dark",
  currentPrompt: "",
  history: []
};

// ==========================================================================
// 3. DOM ELEMENTS
// ==========================================================================
const DOM = {
  // Theme & Settings Header Elements
  themeToggleBtn: document.getElementById("btn-theme-toggle"),
  themeToggleIcon: document.querySelector("#btn-theme-toggle i"),
  settingsBtn: document.getElementById("btn-settings"),
  apiStatusBadge: document.getElementById("btn-api-status"),
  apiStatusDot: document.querySelector("#btn-api-status .status-dot"),
  apiStatusLabel: document.querySelector("#btn-api-status .status-label"),
  
  // Input Panel Elements
  emailInput: document.getElementById("input-email"),
  charCounter: document.getElementById("stat-chars"),
  wordCounter: document.getElementById("stat-words"),
  emailErrorMsg: document.getElementById("email-error"),
  toneSelect: document.getElementById("select-tone"),
  languageSelect: document.getElementById("select-language"),
  instructionsInput: document.getElementById("input-instructions"),
  generateBtn: document.getElementById("btn-generate"),
  clearAllBtn: document.getElementById("btn-clear-all"),
  
  // Output Panel Elements
  outputWordCount: document.getElementById("output-word-count"),
  outputReadTime: document.getElementById("output-read-time"),
  outputHeaderControls: document.getElementById("output-header-controls"),
  outputFooterControls: document.getElementById("output-footer-controls"),
  stateEmpty: document.getElementById("output-state-empty"),
  stateLoading: document.getElementById("output-state-loading"),
  stateContent: document.getElementById("output-state-content"),
  stateError: document.getElementById("output-state-error"),
  errorDescription: document.getElementById("error-description"),
  errorRetryBtn: document.getElementById("btn-error-retry"),
  outputText: document.getElementById("output-text"),
  copyBtn: document.getElementById("btn-copy"),
  downloadBtn: document.getElementById("btn-download"),
  regenerateBtn: document.getElementById("btn-regenerate"),
  
  // Subject Lines Elements
  subjectLinesContainer: document.getElementById("subject-lines-container"),
  subjectList: document.getElementById("subject-list"),
  
  // History Elements
  historyList: document.getElementById("history-list"),
  historyStateEmpty: document.getElementById("history-state-empty"),
  clearHistoryBtn: document.getElementById("btn-clear-history"),
  historySearchInput: document.getElementById("input-history-search"),
  
  // Prompt Preview Elements
  promptToggleBtn: document.getElementById("btn-toggle-prompt"),
  promptPreviewBody: document.getElementById("prompt-preview-body"),
  promptPreviewCode: document.getElementById("prompt-preview-code"),
  
  // Settings Modal Elements
  settingsModal: document.getElementById("modal-settings"),
  modalCloseBtn: document.getElementById("btn-modal-close"),
  apiKeyInput: document.getElementById("input-api-key"),
  keyVisibilityBtn: document.getElementById("btn-toggle-key-visibility"),
  keyVisibilityIcon: document.querySelector("#btn-toggle-key-visibility i"),
  modelSelect: document.getElementById("select-model"),
  settingsSaveBtn: document.getElementById("btn-settings-save"),
  settingsClearBtn: document.getElementById("btn-settings-clear"),
  
  // Toast container
  toastContainer: document.getElementById("toast-container")
};

// ==========================================================================
// 4. TOAST NOTIFICATION SYSTEM
// ==========================================================================
function showToast(message, type = "info", duration = 4000) {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  
  let iconHtml = "";
  if (type === "success") iconHtml = '<i class="fa-solid fa-circle-check toast-icon"></i>';
  else if (type === "error") iconHtml = '<i class="fa-solid fa-circle-exclamation toast-icon"></i>';
  else iconHtml = '<i class="fa-solid fa-circle-info toast-icon"></i>';
  
  toast.innerHTML = `
    ${iconHtml}
    <div class="toast-message">${message}</div>
  `;
  
  DOM.toastContainer.appendChild(toast);
  
  // Automatically remove toast after duration
  setTimeout(() => {
    toast.classList.add("removing");
    toast.addEventListener("transitionend", () => {
      toast.remove();
    });
  }, duration);
}

// ==========================================================================
// 5. THEME TOGGLING MANAGEMENT
// ==========================================================================
function setTheme(theme) {
  appState.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("theme", theme);
  
  if (theme === "light") {
    DOM.themeToggleIcon.className = "fa-solid fa-sun";
    DOM.themeToggleBtn.setAttribute("title", "Switch to Dark Mode");
  } else {
    DOM.themeToggleIcon.className = "fa-solid fa-moon";
    DOM.themeToggleBtn.setAttribute("title", "Switch to Light Mode");
  }
}

function initTheme() {
  const savedTheme = localStorage.getItem("theme");
  const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  
  if (savedTheme) {
    setTheme(savedTheme);
  } else {
    setTheme(systemPrefersDark ? "dark" : "light");
  }
}

// ==========================================================================
// 6. UTILITY FUNCTIONS
// ==========================================================================
function getWordCount(text) {
  const words = text.trim().split(/\s+/).filter(w => w.length > 0);
  return words.length;
}

function calculateReadingTime(words) {
  if (words === 0) return "0 min read";
  const wpm = 200; // Average reading speed
  const readingTime = Math.ceil(words / wpm);
  return `${readingTime} min read`;
}

function updateInputStats() {
  const text = DOM.emailInput.value;
  const chars = text.length;
  const words = getWordCount(text);
  
  DOM.charCounter.textContent = `${chars} / 5000 chars`;
  DOM.wordCounter.textContent = `${words} word${words !== 1 ? 's' : ''}`;
  
  // Live validation & generate button state
  if (text.trim().length > 0) {
    DOM.generateBtn.disabled = false;
    DOM.emailErrorMsg.classList.add("hidden");
  } else {
    DOM.generateBtn.disabled = true;
  }
  
  // Live update prompt preview template
  updatePromptTemplatePreview();
}

function getSelectedLength() {
  const checkedRadio = document.querySelector('input[name="reply-length"]:checked');
  return checkedRadio ? checkedRadio.value : "Short";
}

function getPromptText() {
  const emailVal = DOM.emailInput.value.trim() || "[Paste Email Here]";
  const toneVal = DOM.toneSelect.value;
  const lengthVal = getSelectedLength();
  const languageVal = DOM.languageSelect ? DOM.languageSelect.value : "English";
  const instructionsVal = DOM.instructionsInput.value.trim() || "None";
  
  return PROMPT_TEMPLATE
    .replace("{{email}}", emailVal)
    .replace("{{tone}}", toneVal)
    .replace("{{length}}", lengthVal)
    .split("{{language}}").join(languageVal)
    .replace("{{instructions}}", instructionsVal);
}

function updatePromptTemplatePreview() {
  DOM.promptPreviewCode.textContent = getPromptText();
}

// ==========================================================================
// 7. LOCALSTORAGE & API KEY LOGIC
// ==========================================================================
function loadSettings() {
  // Load API Key
  const storedKey = localStorage.getItem("gemini_api_key");
  appState.apiKey = storedKey || GEMINI_API_KEY;
  DOM.apiKeyInput.value = storedKey || "";
  
  // Load Model
  const storedModel = localStorage.getItem("gemini_model");
  appState.model = storedModel || DEFAULT_MODEL;
  DOM.modelSelect.value = appState.model;
  
  // Load Last Generated Reply
  const storedReply = localStorage.getItem("gemini_last_reply");
  if (storedReply) {
    appState.lastGeneratedReply = storedReply;
    displayGeneratedReply(storedReply, false); // display without auto-copying on initial page load
  }
  
  updateAPIStatusUI();
}

function updateAPIStatusUI() {
  if (appState.apiKey && appState.apiKey.trim().length > 0) {
    DOM.apiStatusBadge.className = "api-status-badge badge-success";
    DOM.apiStatusLabel.textContent = "API Key Active";
    DOM.apiStatusBadge.setAttribute("title", `Model: ${appState.model}. Click to configure API Key`);
  } else {
    DOM.apiStatusBadge.className = "api-status-badge badge-warning";
    DOM.apiStatusLabel.textContent = "API Key Missing";
    DOM.apiStatusBadge.setAttribute("title", "Click to configure API Key");
  }
}

function saveSettings() {
  const enteredKey = DOM.apiKeyInput.value.trim();
  const selectedModel = DOM.modelSelect.value;
  
  if (enteredKey) {
    localStorage.setItem("gemini_api_key", enteredKey);
    appState.apiKey = enteredKey;
  } else {
    localStorage.removeItem("gemini_api_key");
    appState.apiKey = GEMINI_API_KEY; // Fallback to javascript variable
  }
  
  localStorage.setItem("gemini_model", selectedModel);
  appState.model = selectedModel;
  
  updateAPIStatusUI();
  hideSettingsModal();
  showToast("Settings updated successfully!", "success");
}

function clearSettings() {
  localStorage.removeItem("gemini_api_key");
  localStorage.removeItem("gemini_model");
  
  DOM.apiKeyInput.value = "";
  DOM.modelSelect.value = DEFAULT_MODEL;
  
  appState.apiKey = GEMINI_API_KEY;
  appState.model = DEFAULT_MODEL;
  
  updateAPIStatusUI();
  hideSettingsModal();
  showToast("Settings reset to defaults.", "info");
}

// Modal Toggle Logic
function showSettingsModal() {
  DOM.settingsModal.classList.remove("hidden");
  DOM.apiKeyInput.focus();
}

function hideSettingsModal() {
  DOM.settingsModal.classList.add("hidden");
}

// ==========================================================================
// 8. GENERATE REPLY & GEMINI API HANDSHAKE
// ==========================================================================
function setOutputState(state, errorMsg = "") {
  DOM.stateEmpty.classList.add("hidden");
  DOM.stateLoading.classList.add("hidden");
  DOM.stateContent.classList.add("hidden");
  DOM.stateError.classList.add("hidden");
  DOM.outputHeaderControls.classList.add("hidden");
  DOM.outputFooterControls.classList.add("hidden");
  
  switch(state) {
    case "empty":
      DOM.stateEmpty.classList.remove("hidden");
      break;
    case "loading":
      DOM.stateLoading.classList.remove("hidden");
      break;
    case "content":
      DOM.stateContent.classList.remove("hidden");
      DOM.outputHeaderControls.classList.remove("hidden");
      DOM.outputFooterControls.classList.remove("hidden");
      break;
    case "error":
      DOM.stateError.classList.remove("hidden");
      DOM.errorDescription.textContent = errorMsg || "Failed to generate reply. Please try again.";
      break;
  }
}

function displayGeneratedReply(text, shouldAutoCopy = true) {
  const { subjects, replyBody } = parseGeminiResponse(text);
  
  DOM.outputText.textContent = replyBody;
  
  // Render subjects
  renderSubjectLines(subjects);
  
  // Calculate and display stats
  const wordCount = getWordCount(replyBody);
  DOM.outputWordCount.textContent = `${wordCount} words`;
  DOM.outputReadTime.textContent = calculateReadingTime(wordCount);
  
  setOutputState("content");
  
  if (shouldAutoCopy) {
    copyToClipboard(false); // Copy silently with small notification
    showToast("Reply generated and copied to clipboard!", "success");
  }
}

async function handleGenerate() {
  const emailText = DOM.emailInput.value.trim();
  
  // Client-side validation check
  if (!emailText) {
    DOM.emailErrorMsg.classList.remove("hidden");
    DOM.emailInput.focus();
    return;
  }
  
  // Check API Key
  if (!appState.apiKey || appState.apiKey.trim().length === 0) {
    showToast("Gemini API key is required. Please set it in Settings.", "error");
    showSettingsModal();
    return;
  }
  
  // Set UI state to loading
  setOutputState("loading");
  
  // Scroll output area into view for smaller viewports
  if (window.innerWidth <= 1024) {
    DOM.stateLoading.scrollIntoView({ behavior: 'smooth' });
  }

  const prompt = getPromptText();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${appState.model}:generateContent?key=${appState.apiKey}`;
  
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: prompt
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.7
        }
      })
    });
    
    const data = await response.parseJson ? await response.parseJson() : await response.json();
    
    if (!response.ok) {
      const errorMsg = data.error?.message || `HTTP error! Status: ${response.status}`;
      throw new Error(errorMsg);
    }
    
    // Process Gemini response
    if (data.candidates && data.candidates[0]?.content?.parts[0]?.text) {
      const reply = data.candidates[0].content.parts[0].text.trim();
      
      // Save state
      appState.lastGeneratedReply = reply;
      localStorage.setItem("gemini_last_reply", reply);
      
      // Update UI
      displayGeneratedReply(reply, true);
      
      // Extract details for history
      const { subjects, replyBody } = parseGeminiResponse(reply);
      const toneVal = DOM.toneSelect.value;
      const langVal = DOM.languageSelect ? DOM.languageSelect.value : "English";
      const lengthVal = getSelectedLength();
      const instructionsVal = DOM.instructionsInput.value.trim();
      
      // Add to History log
      addToHistory(emailText, replyBody, subjects, toneVal, langVal, lengthVal, instructionsVal);
    } else {
      throw new Error("Empty response returned. The generation might have been blocked due to safety settings.");
    }
    
  } catch (error) {
    console.error("Gemini API Error:", error);
    let userFriendlyError = error.message;
    
    // Make standard error responses more understandable for normal users
    if (error.message.includes("API key not valid")) {
      userFriendlyError = "Your API key is invalid. Please double check the key pasted in Settings.";
    } else if (error.message.includes("API_KEY_INVALID")) {
      userFriendlyError = "Your API key is invalid. Please enter a correct key.";
    } else if (error.message.includes("quota")) {
      userFriendlyError = "API key rate limit exceeded. Please try again in a few minutes.";
    } else if (error.message.includes("Failed to fetch")) {
      userFriendlyError = "Network connection failed. Please check your internet connectivity.";
    }
    
    setOutputState("error", userFriendlyError);
    showToast(`Failed to generate: ${error.message}`, "error");
  }
}

// ==========================================================================
// 9. COPY, DOWNLOAD & AUXILIARY ACTIONS
// ==========================================================================
function copyToClipboard(showNotification = true) {
  const text = DOM.outputText.textContent;
  if (!text) return;
  
  navigator.clipboard.writeText(text)
    .then(() => {
      if (showNotification) {
        showToast("Copied to clipboard!", "success");
      }
      
      // Quick button active animation feedback
      DOM.copyBtn.innerHTML = '<i class="fa-solid fa-check"></i> Copied!';
      DOM.copyBtn.style.transform = 'scale(0.96)';
      
      setTimeout(() => {
        DOM.copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i> Copy Reply';
        DOM.copyBtn.style.transform = '';
      }, 2000);
    })
    .catch(err => {
      console.error("Copy failed", err);
      showToast("Unable to copy reply.", "error");
    });
}

function downloadAsTxt() {
  const text = DOM.outputText.textContent;
  if (!text) return;
  
  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
  
  const toneVal = DOM.toneSelect.value;
  const lengthVal = getSelectedLength();
  
  // Format the file contents beautifully
  const fileContents = `Generated Email Reply
=========================================
Date Generated: ${today}
Tone Selected:  ${toneVal}
Reply Length:   ${lengthVal}
=========================================

${text}

-----------------------------------------
Generated by ReplyAI Assistant.
`;

  const blob = new Blob([fileContents], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement("a");
  link.href = url;
  
  // Generate clean filename
  const filename = `email_reply_${toneVal.toLowerCase().replace(/\s+/g, '_')}_${new Date().getTime()}.txt`;
  link.download = filename;
  
  document.body.appendChild(link);
  link.click();
  
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  
  showToast(`Downloaded as ${filename}`, "success");
}

function handleClearAll() {
  if (confirm("Are you sure you want to clear all fields? This will reset all your options.")) {
    // Reset Inputs
    DOM.emailInput.value = "";
    DOM.instructionsInput.value = "";
    DOM.toneSelect.selectedIndex = 0;
    if (DOM.languageSelect) {
      DOM.languageSelect.selectedIndex = 0;
    }
    
    // Reset Length Radio button to Short (first item)
    const radios = document.getElementsByName("reply-length");
    if (radios.length > 0) {
      radios[0].checked = true;
    }
    
    // Clear Output State
    appState.lastGeneratedReply = "";
    localStorage.removeItem("gemini_last_reply");
    
    // Clear Subjects UI
    if (DOM.subjectLinesContainer) {
      DOM.subjectLinesContainer.classList.add("hidden");
      DOM.subjectList.innerHTML = "";
    }
    
    // Update visual layouts
    updateInputStats();
    setOutputState("empty");
    
    showToast("All fields cleared.", "info");
  }
}

// ==========================================================================
// 10. EVENT LISTENERS SETUP
// ==========================================================================
function setupEventListeners() {
  // Input area listeners
  DOM.emailInput.addEventListener("input", updateInputStats);
  DOM.instructionsInput.addEventListener("input", updatePromptTemplatePreview);
  DOM.toneSelect.addEventListener("change", updatePromptTemplatePreview);
  if (DOM.languageSelect) {
    DOM.languageSelect.addEventListener("change", updatePromptTemplatePreview);
  }
  
  document.getElementsByName("reply-length").forEach(radio => {
    radio.addEventListener("change", updatePromptTemplatePreview);
  });
  
  // Action triggers
  DOM.generateBtn.addEventListener("click", handleGenerate);
  DOM.errorRetryBtn.addEventListener("click", handleGenerate);
  DOM.regenerateBtn.addEventListener("click", handleGenerate);
  DOM.clearAllBtn.addEventListener("click", handleClearAll);
  
  DOM.copyBtn.addEventListener("click", () => copyToClipboard(true));
  DOM.downloadBtn.addEventListener("click", downloadAsTxt);
  
  // History controls
  if (DOM.clearHistoryBtn) {
    DOM.clearHistoryBtn.addEventListener("click", clearAllHistory);
  }
  if (DOM.historySearchInput) {
    DOM.historySearchInput.addEventListener("input", (e) => renderHistoryList(e.target.value));
  }
  
  // Theme settings toggle
  DOM.themeToggleBtn.addEventListener("click", () => {
    const nextTheme = appState.theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
  });
  
  // Modal configurations toggle
  DOM.settingsBtn.addEventListener("click", showSettingsModal);
  DOM.apiStatusBadge.addEventListener("click", showSettingsModal);
  DOM.modalCloseBtn.addEventListener("click", hideSettingsModal);
  DOM.settingsSaveBtn.addEventListener("click", saveSettings);
  DOM.settingsClearBtn.addEventListener("click", clearSettings);
  
  // API Key hide/show
  DOM.keyVisibilityBtn.addEventListener("click", () => {
    const isPassword = DOM.apiKeyInput.type === "password";
    DOM.apiKeyInput.type = isPassword ? "text" : "password";
    DOM.keyVisibilityIcon.className = isPassword ? "fa-solid fa-eye-slash" : "fa-solid fa-eye";
  });
  
  // Click outside modal to close
  window.addEventListener("click", (event) => {
    if (event.target === DOM.settingsModal) {
      hideSettingsModal();
    }
  });
  
  // Esc key closes modal
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !DOM.settingsModal.classList.contains("hidden")) {
      hideSettingsModal();
    }
  });

  // Prompt template collapsible widget toggle
  DOM.promptToggleBtn.addEventListener("click", () => {
    const isCollapsed = DOM.promptPreviewBody.classList.contains("collapsed");
    if (isCollapsed) {
      DOM.promptPreviewBody.classList.remove("collapsed");
      DOM.promptToggleBtn.classList.add("active");
    } else {
      DOM.promptPreviewBody.classList.add("collapsed");
      DOM.promptToggleBtn.classList.remove("active");
    }
  });
}

// ==========================================================================
// 11. INITIALIZATION ON LOAD
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
  // Theme setup
  initTheme();
  
  // Load settings (API keys & past configurations)
  loadSettings();
  
  // Load reply history from localStorage
  initHistory();
  
  // Update UI stats initially
  updateInputStats();
  
  // Setup listeners
  setupEventListeners();
  
  // Hello notification
  setTimeout(() => {
    if (!appState.apiKey) {
      showToast("Welcome! Configure your Gemini API key in Settings to get started.", "info", 5000);
    }
  }, 1000);
});

// ==========================================================================
// 12. HELPER & HISTORY FUNCTIONS
// ==========================================================================
function escapeHTML(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function parseGeminiResponse(rawText) {
  let subjects = [];
  let replyBody = rawText;
  
  if (rawText.includes("===SUBJECTS===") && rawText.includes("===REPLY===")) {
    try {
      const parts = rawText.split("===REPLY===");
      const subjectsPart = parts[0].replace("===SUBJECTS===", "").trim();
      replyBody = parts[1].trim();
      
      subjects = subjectsPart.split("\n")
        .map(line => line.replace(/^[-*\d.\s]+/g, "").trim())
        .filter(line => line.length > 0)
        .slice(0, 5);
    } catch (e) {
      console.warn("Failed to parse split response, falling back to full text.", e);
      replyBody = rawText;
    }
  }
  
  return { subjects, replyBody };
}

function renderSubjectLines(subjects) {
  DOM.subjectList.innerHTML = "";
  
  if (subjects && subjects.length > 0) {
    DOM.subjectLinesContainer.classList.remove("hidden");
    
    subjects.forEach(subject => {
      const item = document.createElement("div");
      item.className = "subject-item";
      item.setAttribute("title", "Click to copy subject line");
      item.innerHTML = `
        <span class="subject-text">${escapeHTML(subject)}</span>
        <button class="subject-copy-btn" aria-label="Copy Subject"><i class="fa-regular fa-copy"></i></button>
      `;
      
      item.addEventListener("click", () => {
        navigator.clipboard.writeText(subject)
          .then(() => {
            showToast("Subject line copied!", "success");
            
            const icon = item.querySelector(".subject-copy-btn i");
            icon.className = "fa-solid fa-check";
            setTimeout(() => {
              icon.className = "fa-regular fa-copy";
            }, 2000);
          })
          .catch(err => {
            console.error("Failed to copy subject", err);
            showToast("Unable to copy subject line.", "error");
          });
      });
      
      DOM.subjectList.appendChild(item);
    });
  } else {
    DOM.subjectLinesContainer.classList.add("hidden");
  }
}

function initHistory() {
  const storedHistory = localStorage.getItem("reply_history");
  if (storedHistory) {
    try {
      appState.history = JSON.parse(storedHistory);
    } catch (e) {
      console.error("Failed to parse history from localStorage", e);
      appState.history = [];
    }
  } else {
    appState.history = [];
  }
  renderHistoryList();
}

function saveHistory() {
  localStorage.setItem("reply_history", JSON.stringify(appState.history));
}

function addToHistory(originalEmail, replyText, subjects, tone, language, length, instructions) {
  const today = new Date();
  const timestampStr = today.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
  
  const newItem = {
    id: today.getTime().toString(),
    timestamp: timestampStr,
    originalEmail: originalEmail,
    replyText: replyText,
    subjects: subjects || [],
    tone: tone,
    language: language,
    length: length,
    instructions: instructions || ""
  };
  
  appState.history.unshift(newItem);
  
  if (appState.history.length > 50) {
    appState.history.pop();
  }
  
  saveHistory();
  renderHistoryList();
}

function deleteHistoryItem(id) {
  if (confirm("Are you sure you want to delete this reply from your history?")) {
    appState.history = appState.history.filter(item => item.id !== id);
    saveHistory();
    renderHistoryList();
    showToast("History item deleted.", "info");
  }
}

function clearAllHistory() {
  if (appState.history.length === 0) return;
  
  if (confirm("Are you sure you want to clear your entire reply history? This cannot be undone.")) {
    appState.history = [];
    saveHistory();
    renderHistoryList();
    showToast("Reply history cleared.", "info");
  }
}

function loadHistoryItem(id) {
  const item = appState.history.find(item => item.id === id);
  if (!item) return;
  
  if (confirm("Load this history item back into the editor? This will overwrite your current inputs.")) {
    DOM.emailInput.value = item.originalEmail;
    DOM.toneSelect.value = item.tone;
    if (DOM.languageSelect) {
      DOM.languageSelect.value = item.language;
    }
    DOM.instructionsInput.value = item.instructions;
    
    const radios = document.getElementsByName("reply-length");
    for (let radio of radios) {
      if (radio.value === item.length) {
        radio.checked = true;
        break;
      }
    }
    
    updateInputStats();
    
    appState.lastGeneratedReply = `===SUBJECTS===\n${item.subjects.join("\n")}\n===REPLY===\n${item.replyText}`;
    localStorage.setItem("gemini_last_reply", appState.lastGeneratedReply);
    displayGeneratedReply(appState.lastGeneratedReply, false);
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast("Inputs and reply loaded from history.", "success");
  }
}

function renderHistoryList(filterQuery = "") {
  DOM.historyList.innerHTML = "";
  
  const query = filterQuery.toLowerCase().trim();
  const filtered = appState.history.filter(item => {
    if (!query) return true;
    return (
      item.tone.toLowerCase().includes(query) ||
      item.language.toLowerCase().includes(query) ||
      item.length.toLowerCase().includes(query) ||
      item.originalEmail.toLowerCase().includes(query) ||
      item.replyText.toLowerCase().includes(query) ||
      item.subjects.some(sub => sub.toLowerCase().includes(query))
    );
  });
  
  if (filtered.length === 0) {
    DOM.historyStateEmpty.classList.remove("hidden");
    DOM.historyList.classList.add("hidden");
    
    if (query) {
      DOM.historyStateEmpty.querySelector("h4").textContent = "No Match Found";
      DOM.historyStateEmpty.querySelector("p").textContent = "Try searching with other keywords.";
    } else {
      DOM.historyStateEmpty.querySelector("h4").textContent = "No History Yet";
      DOM.historyStateEmpty.querySelector("p").textContent = "Generated replies will appear here for you to copy or load back later.";
    }
  } else {
    DOM.historyStateEmpty.classList.add("hidden");
    DOM.historyList.classList.remove("hidden");
    
    filtered.forEach(item => {
      const historyCard = document.createElement("div");
      historyCard.className = "history-item";
      historyCard.setAttribute("data-id", item.id);
      
      historyCard.innerHTML = `
        <div class="history-item-header">
          <div class="history-item-meta">
            <span class="history-badge tone-badge">👔 ${escapeHTML(item.tone)}</span>
            <span class="history-badge lang-badge">🌐 ${escapeHTML(item.language)}</span>
            <span class="history-badge length-badge">📏 ${escapeHTML(item.length)}</span>
            <span class="history-timestamp">${escapeHTML(item.timestamp)}</span>
          </div>
          <div class="history-item-actions">
            <button class="history-action-btn btn-load" title="Load input & options back to editor">
              <i class="fa-solid fa-arrows-spin"></i> Load
            </button>
            <button class="history-action-btn btn-copy" title="Copy reply">
              <i class="fa-regular fa-copy"></i> Copy
            </button>
            <button class="history-action-btn btn-delete-item" title="Delete from history">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </div>
        
        <div class="history-item-content">
          <div class="history-preview-section">
            <strong>Original Email:</strong>
            <p class="history-preview-text">${escapeHTML(item.originalEmail)}</p>
          </div>
          <div class="history-preview-section">
            <strong>Reply:</strong>
            <p class="history-preview-text">${escapeHTML(item.replyText)}</p>
          </div>
        </div>
      `;
      
      historyCard.querySelector(".btn-load").addEventListener("click", () => loadHistoryItem(item.id));
      historyCard.querySelector(".btn-copy").addEventListener("click", () => {
        navigator.clipboard.writeText(item.replyText)
          .then(() => {
            showToast("Reply copied from history!", "success");
            
            const btn = historyCard.querySelector(".btn-copy");
            const originalHtml = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Copied!';
            setTimeout(() => {
              btn.innerHTML = originalHtml;
            }, 2000);
          })
          .catch(err => {
            console.error("Failed to copy from history", err);
            showToast("Unable to copy reply.", "error");
          });
      });
      historyCard.querySelector(".btn-delete-item").addEventListener("click", () => deleteHistoryItem(item.id));
      
      DOM.historyList.appendChild(historyCard);
    });
  }
}
