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
const DEFAULT_MODEL = "gemini-flash-latest";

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
  history: [],
  
  // Session & Auth state
  authenticated: false,
  gmailUser: "",
  isMock: false,
  googleClientId: "",
  activeGmailEmail: null,
  gmailEmails: []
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
  
  // Workspace Navigation Tabs
  tabBtnPaste: document.getElementById("tab-btn-paste"),
  tabBtnGmail: document.getElementById("tab-btn-gmail"),
  panePaste: document.getElementById("pane-paste"),
  paneGmail: document.getElementById("pane-gmail"),
  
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
  // Gmail Action triggers & Inputs
  gmailRefreshBtn: document.getElementById("btn-gmail-refresh"),
  gmailDisconnectBtn: document.getElementById("btn-gmail-disconnect"),
  gmailAuthBtn: document.getElementById("btn-gmail-auth"),
  demoAuthBtn: document.getElementById("btn-demo-auth"),
  gmailSaveDraftBtn: document.getElementById("btn-gmail-draft"),
  
  // Gmail Panel States
  gmailAuthState: document.getElementById("gmail-auth-state"),
  gmailListState: document.getElementById("gmail-list-state"),
  gmailLoading: document.getElementById("gmail-loading"),
  gmailEmailsContainer: document.getElementById("gmail-emails-container"),
  gmailInboxSearchInput: document.getElementById("input-inbox-search"),
  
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
    displayGeneratedReply(storedReply, false);
  }
  
  updateAPIStatusUI();
  checkAuthStatus();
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

  // Save Google OAuth credentials
  const enteredClientId = DOM.oauthClientIdInput.value.trim();
  const enteredClientSecret = DOM.oauthClientSecretInput.value.trim();
  
  if (enteredClientId) {
    localStorage.setItem("gmail_client_id", enteredClientId);
    appState.gmailClientId = enteredClientId;
  } else {
    localStorage.removeItem("gmail_client_id");
    appState.gmailClientId = "";
  }
  
  if (enteredClientSecret) {
    localStorage.setItem("gmail_client_secret", enteredClientSecret);
    appState.gmailClientSecret = enteredClientSecret;
  } else {
    localStorage.removeItem("gmail_client_secret");
    appState.gmailClientSecret = "";
  }
  
  updateAPIStatusUI();
  updateGmailStatusUI();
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
  
  // Set UI state to loading
  setOutputState("loading");
  
  // Scroll output area into view for smaller viewports
  if (window.innerWidth <= 1024) {
    DOM.stateLoading.scrollIntoView({ behavior: 'smooth' });
  }

  const toneVal = DOM.toneSelect.value;
  const langVal = DOM.languageSelect ? DOM.languageSelect.value : "English";
  const lengthVal = getSelectedLength();
  const instructionsVal = DOM.instructionsInput.value.trim();
  
  try {
    const response = await fetch('/api/generate-reply', {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: emailText,
        tone: toneVal,
        length: lengthVal,
        language: langVal,
        instructions: instructionsVal,
        apiKey: appState.apiKey,
        model: appState.model
      })
    });
    
    const data = await response.json();
    
    if (response.status === 401) {
      showToast("Please log in to generate replies.", "error");
      setOutputState("error", "Authentication required. Click 'Continue with Google' to sign in.");
      return;
    }
    
    if (!response.ok) {
      throw new Error(data.error || `HTTP error! Status: ${response.status}`);
    }
    
    const reply = data.reply ? data.reply.trim() : "";
    if (!reply) {
      throw new Error("Empty response returned from reply generation engine.");
    }
    
    // Save state
    appState.lastGeneratedReply = reply;
    localStorage.setItem("gemini_last_reply", reply);
    
    // Update UI
    displayGeneratedReply(reply, true);
    
    // Extract details for history
    const { subjects, replyBody } = parseGeminiResponse(reply);
    
    // Add to History log
    addToHistory(emailText, replyBody, subjects, toneVal, langVal, lengthVal, instructionsVal);
    
  } catch (error) {
    console.error("Reply Generation Error:", error);
    let userFriendlyError = error.message;
    
    if (error.message.includes("API key")) {
      userFriendlyError = "API key issue. Please check server GEMINI_API_KEY environment variable or settings key.";
    } else if (error.message.includes("Failed to fetch")) {
      userFriendlyError = "Network connection failed. Please check backend server status.";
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
    appState.activeGmailEmail = null;
    updateGmailStatusUI();
    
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
  
  // Tab Switching
  if (DOM.tabBtnPaste && DOM.tabBtnGmail) {
    DOM.tabBtnPaste.addEventListener("click", () => switchTab("pane-paste"));
    DOM.tabBtnGmail.addEventListener("click", () => switchTab("pane-gmail"));
  }
  
  // Gmail Action triggers
  if (DOM.gmailAuthBtn) {
    DOM.gmailAuthBtn.addEventListener("click", handleGmailAuth);
  }
  if (DOM.demoAuthBtn) {
    DOM.demoAuthBtn.addEventListener("click", handleDemoAuth);
  }
  if (DOM.gmailRefreshBtn) {
    DOM.gmailRefreshBtn.addEventListener("click", () => fetchGmailEmails(true));
  }
  if (DOM.gmailDisconnectBtn) {
    DOM.gmailDisconnectBtn.addEventListener("click", handleGmailDisconnect);
  }
  if (DOM.gmailSaveDraftBtn) {
    DOM.gmailSaveDraftBtn.addEventListener("click", handleGmailCreateDraft);
  }
  if (DOM.gmailInboxSearchInput) {
    DOM.gmailInboxSearchInput.addEventListener("input", (e) => renderGmailEmails(e.target.value));
  }
  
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

  // Handle simulated login message from popup
  window.addEventListener("message", async (event) => {
    if (event.data && event.data.type === "SIMULATED_LOGIN_SUCCESS") {
      const email = event.data.email;
      try {
        const res = await fetch('/api/auth/simulated', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ email })
        });
        if (res.ok) {
          await checkAuthStatus();
          fetchGmailEmails();
          showToast(`Connected as ${email} (Demo Mode)`, "success");
        }
      } catch (err) {
        console.error("Simulated auth error", err);
      }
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
  
  // Parse incoming email from query parameters (Bookmarklet / Userscript)
  checkIncomingEmailFromUrl();
  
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
      
    });
  }
}

// ==========================================================================
// 13. NATIVE GMAIL INTEGRATION & SESSION AUTHENTICATION
// ==========================================================================
async function checkAuthStatus() {
  try {
    const res = await fetch('/api/auth/status');
    const data = await res.json();
    
    appState.authenticated = !!data.authenticated;
    appState.gmailUser = data.email || "";
    appState.isMock = !!data.is_mock;
    appState.googleClientId = data.google_client_id || "";
    
    updateGmailStatusUI();
    return data;
  } catch (e) {
    console.error("Auth status check failed", e);
    appState.authenticated = false;
    updateGmailStatusUI();
  }
}

function switchTab(tabId) {
  if (tabId === "pane-paste") {
    DOM.tabBtnPaste.classList.add("active");
    DOM.tabBtnGmail.classList.remove("active");
    DOM.panePaste.classList.remove("hidden");
    DOM.paneGmail.classList.add("hidden");
  } else {
    DOM.tabBtnPaste.classList.remove("active");
    DOM.tabBtnGmail.classList.add("active");
    DOM.panePaste.classList.add("hidden");
    DOM.paneGmail.classList.remove("hidden");
    
    // Auto-fetch if authenticated and inbox is empty
    if (appState.authenticated && appState.gmailEmails.length === 0) {
      fetchGmailEmails();
    }
  }
}

function updateGmailStatusUI() {
  const isConnected = appState.authenticated;
  
  if (isConnected) {
    DOM.gmailAuthState.classList.add("hidden");
    DOM.gmailListState.classList.remove("hidden");
    DOM.gmailDisconnectBtn.classList.remove("hidden");
    DOM.gmailRefreshBtn.classList.remove("hidden");
    
    const titleEl = DOM.paneGmail.querySelector(".card-title");
    const isMock = appState.isMock;
    const modeBadge = isMock ? "Demo" : "OAuth2";
    const badgeColor = isMock ? "#ff9100" : "#00b0ff";
    const badgeBg = isMock ? "rgba(255, 145, 0, 0.1)" : "rgba(0, 176, 255, 0.1)";
    const badgeBorder = isMock ? "rgba(255, 145, 0, 0.2)" : "rgba(0, 176, 255, 0.2)";

    if (titleEl && appState.gmailUser) {
      titleEl.innerHTML = `<i class="fa-brands fa-google"></i> Gmail Inbox <span class="connected-user-badge" style="font-size: 11px; margin-left: 8px; font-weight: normal; color: ${badgeColor}; background: ${badgeBg}; padding: 2px 8px; border-radius: 12px; border: 1px solid ${badgeBorder};">${escapeHTML(appState.gmailUser)} (${modeBadge})</span>`;
    }
  } else {
    DOM.gmailAuthState.classList.remove("hidden");
    DOM.gmailListState.classList.add("hidden");
    DOM.gmailDisconnectBtn.classList.add("hidden");
    DOM.gmailRefreshBtn.classList.add("hidden");
    DOM.gmailEmailsContainer.innerHTML = "";
    appState.gmailEmails = [];
    
    const titleEl = DOM.paneGmail.querySelector(".card-title");
    if (titleEl) {
      titleEl.innerHTML = `<i class="fa-brands fa-google"></i> Gmail Inbox`;
    }
  }
  
  if (appState.activeGmailEmail && isConnected && appState.lastGeneratedReply) {
    DOM.gmailSaveDraftBtn.classList.remove("hidden");
  } else {
    DOM.gmailSaveDraftBtn.classList.add("hidden");
  }
}

function handleGmailAuth() {
  // Initiate official Google OAuth authorization flow on Flask server
  window.location.href = "/auth/google";
}

function handleDemoAuth() {
  // Open simulated login popup for demo testing
  const width = 500;
  const height = 600;
  const left = (window.screen.width / 2) - (width / 2);
  const top = (window.screen.height / 2) - (height / 2);
  window.open(
    '/simulated_login.html',
    'Google Sign-in Simulation',
    `width=${width},height=${height},left=${left},top=${top},menubar=no,status=no,toolbar=no`
  );
}

async function handleGmailDisconnect(silent = false) {
  if (silent || confirm("Are you sure you want to log out of your Gmail Account?")) {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      console.error("Logout request failed", e);
    }
    appState.authenticated = false;
    appState.gmailUser = "";
    appState.isMock = false;
    appState.activeGmailEmail = null;
    appState.gmailEmails = [];
    
    updateGmailStatusUI();
    if (!silent) {
      showToast("Logged out successfully.", "info");
    }
  }
}

async function fetchGmailEmails(showFeedback = false) {
  DOM.gmailLoading.classList.remove("hidden");
  DOM.gmailEmailsContainer.innerHTML = "";
  
  try {
    const response = await fetch('/api/emails', {
      method: 'GET'
    });
    
    if (response.status === 401) {
      handleGmailDisconnect(true);
      showToast("Authentication required. Please connect with Google.", "error");
      return;
    }
    
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || "Failed to load emails");
    }
    
    if (data.emailAddress) {
      appState.gmailUser = data.emailAddress;
      updateGmailStatusUI();
    }
    
    appState.gmailEmails = data.messages || [];
    renderGmailEmails();
    
    if (showFeedback) {
      showToast("Inbox refreshed.", "success");
    }
  } catch (error) {
    console.error("Fetch Gmail Emails Error:", error);
    showToast(error.message, "error");
  } finally {
    DOM.gmailLoading.classList.add("hidden");
  }
}

function formatEmailDate(dateStr) {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    if (isToday) {
      return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch (e) {
    return dateStr;
  }
}

function renderGmailEmails(filterQuery = "") {
  DOM.gmailEmailsContainer.innerHTML = "";
  
  const query = filterQuery.toLowerCase().trim();
  const filtered = appState.gmailEmails.filter(email => {
    if (!query) return true;
    return (
      email.from.toLowerCase().includes(query) ||
      email.subject.toLowerCase().includes(query) ||
      email.snippet.toLowerCase().includes(query) ||
      email.body.toLowerCase().includes(query)
    );
  });
  
  if (filtered.length === 0) {
    DOM.gmailEmailsContainer.innerHTML = `<div class="auth-hint">${query ? 'No matching emails found.' : 'Your inbox is empty.'}</div>`;
    return;
  }
  
  filtered.forEach(email => {
    const emailCard = document.createElement("div");
    emailCard.className = `gmail-item ${email.unread ? 'unread' : ''}`;
    emailCard.setAttribute("data-id", email.id);
    
    const senderClean = email.from.replace(/<.*>/g, '').trim() || email.from;
    const displayDate = formatEmailDate(email.date);
    
    emailCard.innerHTML = `
      <div class="gmail-item-header">
        <span class="gmail-item-sender">${escapeHTML(senderClean)}</span>
        <span class="gmail-item-date">${escapeHTML(displayDate)}</span>
      </div>
      <div class="gmail-item-subject">${escapeHTML(email.subject)}</div>
      <div class="gmail-item-snippet">${escapeHTML(email.snippet)}</div>
    `;
    
    emailCard.addEventListener("click", () => loadGmailEmailIntoEditor(email));
    
    DOM.gmailEmailsContainer.appendChild(emailCard);
  });
}

function loadGmailEmailIntoEditor(email) {
  appState.activeGmailEmail = email;
  
  DOM.emailInput.value = `From: ${email.from}\nSubject: ${email.subject}\nDate: ${email.date}\n\n${email.body}`;
  updateInputStats();
  
  switchTab("pane-paste");
  
  if (appState.lastGeneratedReply) {
    DOM.gmailSaveDraftBtn.classList.remove("hidden");
  }
  
  showToast("Email loaded into Assistant.", "success");
}

async function handleGmailCreateDraft() {
  if (!appState.activeGmailEmail || !appState.authenticated) {
    showToast("No active session or email selected.", "error");
    return;
  }
  
  const { replyBody } = parseGeminiResponse(appState.lastGeneratedReply);
  if (!replyBody) {
    showToast("No reply generated yet.", "error");
    return;
  }
  
  DOM.gmailSaveDraftBtn.disabled = true;
  DOM.gmailSaveDraftBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  
  const email = appState.activeGmailEmail;
  const replySubject = email.subject.toLowerCase().startsWith("re:") ? email.subject : `Re: ${email.subject}`;
    
  try {
    const response = await fetch('/api/gmail/draft', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        to: email.from,
        subject: replySubject,
        body: replyBody,
        messageId: email.messageId
      })
    });
    
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || "Failed to create draft");
    }
    
    showToast("Draft reply successfully created in Gmail!", "success");
    
    DOM.gmailSaveDraftBtn.className = "action-button-success";
    DOM.gmailSaveDraftBtn.innerHTML = '<i class="fa-solid fa-check"></i> Draft Saved!';
    
    setTimeout(() => {
      DOM.gmailSaveDraftBtn.className = "action-button-gmail";
      DOM.gmailSaveDraftBtn.innerHTML = '<i class="fa-brands fa-google"></i> Save Draft';
      DOM.gmailSaveDraftBtn.disabled = false;
    }, 3000);
    
  } catch (error) {
    console.error("Create Gmail Draft Error:", error);
    showToast(error.message, "error");
    
    DOM.gmailSaveDraftBtn.innerHTML = '<i class="fa-brands fa-google"></i> Save Draft';
    DOM.gmailSaveDraftBtn.disabled = false;
  }
}
