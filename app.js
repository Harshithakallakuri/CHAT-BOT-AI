// State management
let currentSessionId = '';
let allConversations = [];

// DOM Elements
const sidebar = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebar-toggle');
const newChatBtn = document.getElementById('new-chat-btn');
const historyList = document.getElementById('history-list');
const clearSessionBtn = document.getElementById('clear-session-btn');
const messagesArea = document.getElementById('messages-area');
const welcomeScreen = document.getElementById('welcome-screen');
const inputForm = document.getElementById('input-form');
const chatInput = document.getElementById('chat-input');
const statusDot = document.getElementById('status-dot');
const apiStatus = document.getElementById('api-status');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    initSession();
    setupEventListeners();
    fetchHistory();
});

// Setup active session ID
function initSession() {
    currentSessionId = generateUUID();
    showWelcomeScreen();
}

// Generate basic UUID
function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

// Setup listeners
function setupEventListeners() {
    // Sidebar toggle for mobile view
    sidebarToggle.addEventListener('click', () => {
        sidebar.classList.toggle('open');
    });

    // Start a new chat session
    newChatBtn.addEventListener('click', () => {
        initSession();
        // Hide sidebar on mobile after choosing action
        if (window.innerWidth <= 768) {
            sidebar.classList.remove('open');
        }
    });

    // Clear current session
    clearSessionBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to delete the current session history?')) {
            deleteSession(currentSessionId);
        }
    });

    // Form submit
    inputForm.addEventListener('submit', (e) => {
        e.preventDefault();
        sendMessage();
    });

    // Textarea auto-resize and Enter submit
    chatInput.addEventListener('input', () => {
        chatInput.style.height = 'auto';
        chatInput.style.height = (chatInput.scrollHeight - 16) + 'px';
    });

    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            inputForm.dispatchEvent(new Event('submit'));
        }
    });

    // Handle suggestion cards
    document.querySelectorAll('.suggestion-card').forEach(card => {
        card.addEventListener('click', () => {
            const prompt = card.getAttribute('data-prompt');
            if (prompt) {
                chatInput.value = prompt;
                chatInput.focus();
                // Auto resize textarea height
                chatInput.style.height = 'auto';
                chatInput.style.height = (chatInput.scrollHeight - 16) + 'px';
            }
        });
    });
}

// UI State Toggles
function showWelcomeScreen() {
    messagesArea.innerHTML = '';
    messagesArea.appendChild(welcomeScreen);
    welcomeScreen.style.display = 'flex';
}

function hideWelcomeScreen() {
    if (document.getElementById('welcome-screen')) {
        welcomeScreen.style.display = 'none';
    }
}

// Format message content with code blocks and clean styling
function formatMessageContent(text) {
    // Escape standard HTML tags to prevent XSS
    let escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    // Replace triple backticks block code
    const codeBlockRegex = /```(\w*)\n([\s\S]*?)```/g;
    escaped = escaped.replace(codeBlockRegex, (match, lang, code) => {
        return `<pre><code class="language-${lang || 'text'}">${code.trim()}</code></pre>`;
    });

    // Replace single backticks inline code
    const inlineCodeRegex = /`([^`]+)`/g;
    escaped = escaped.replace(inlineCodeRegex, '<code class="inline-code">$1</code>');

    // Replace linebreaks with <br> outside code tags
    return escaped.replace(/\n/g, '<br>');
}

// Append Chat Bubbles to Message Screen
function appendMessage(sender, text, timestampStr = '') {
    hideWelcomeScreen();

    const row = document.createElement('div');
    row.classList.add('message-row', sender);

    const bubble = document.createElement('div');
    bubble.classList.add('message-bubble');
    
    // Inject formatted text
    bubble.innerHTML = formatMessageContent(text);

    // Timestamp
    const meta = document.createElement('div');
    meta.classList.add('message-meta');
    const time = timestampStr ? new Date(timestampStr) : new Date();
    const timeStr = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    meta.innerHTML = `<span>${sender === 'user' ? 'You' : 'Antigravity'}</span> &bull; <span>${timeStr}</span>`;

    bubble.appendChild(meta);
    row.appendChild(bubble);
    messagesArea.appendChild(row);

    // Auto scroll to bottom
    messagesArea.scrollTop = messagesArea.scrollHeight;
}

// Typing Loader Bubble
function showTypingIndicator() {
    const row = document.createElement('div');
    row.classList.add('message-row', 'bot', 'typing-row');

    const bubble = document.createElement('div');
    bubble.classList.add('message-bubble', 'typing-bubble');
    bubble.innerHTML = `
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
    `;

    row.appendChild(bubble);
    messagesArea.appendChild(row);
    messagesArea.scrollTop = messagesArea.scrollHeight;
}

function removeTypingIndicator() {
    const loader = document.querySelector('.typing-row');
    if (loader) {
        loader.remove();
    }
}

// API Call - Send Message to Backend
async function sendMessage() {
    const message = chatInput.value.trim();
    if (!message) return;

    // Reset input text & height
    chatInput.value = '';
    chatInput.style.height = 'auto';

    // Print user bubble
    appendMessage('user', message);

    // Add typing indicator
    showTypingIndicator();

    try {
        const response = await fetch('http://127.0.0.1:5000/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: message,
                session_id: currentSessionId,
                metadata: {
                    user_agent: navigator.userAgent
                }
            })
        });

        const data = await response.json();
        removeTypingIndicator();

        if (response.ok) {
            appendMessage('bot', data.bot_response, data.timestamp);
            // Refresh conversation history list
            fetchHistory();
        } else {
            appendMessage('bot', `⚠️ Error: ${data.error || 'Failed to get bot response.'}`);
        }
    } catch (err) {
        removeTypingIndicator();
        appendMessage('bot', '⚠️ Error: Network failure. Please ensure the backend is running at http://127.0.0.1:5000.');
        console.error(err);
    }
}

// API Call - Get Historical Sessions
async function fetchHistory() {
    try {
        const response = await fetch('http://127.0.0.1:5000/api/conversations');
        if (!response.ok) throw new Error('Failed to load history');
        
        allConversations = await response.json();
        
        // Update connection status UI indicators
        statusDot.classList.remove('error');
        apiStatus.textContent = 'Server Connected';
        
        renderHistoryList();
    } catch (err) {
        console.error('History fetch error:', err);
        statusDot.classList.add('error');
        apiStatus.textContent = 'Server Disconnected';
    }
}

// Group conversations by session_id and render to Sidebar
function renderHistoryList() {
    historyList.innerHTML = '';
    
    // Group records by session_id
    const sessions = {};
    allConversations.forEach(chat => {
        if (!sessions[chat.session_id]) {
            sessions[chat.session_id] = [];
        }
        sessions[chat.session_id].push(chat);
    });

    // Sort session ids by their latest entry timestamp descending
    const sortedSessionIds = Object.keys(sessions).sort((a, b) => {
        const latestA = new Date(sessions[a][sessions[a].length - 1].timestamp);
        const latestB = new Date(sessions[b][sessions[b].length - 1].timestamp);
        return latestB - latestA;
    });

    if (sortedSessionIds.length === 0) {
        historyList.innerHTML = '<div class="sidebar-note" style="padding: 12px; font-size: 0.82rem; color: var(--text-muted); text-align: center;">No history yet</div>';
        return;
    }

    sortedSessionIds.forEach(sessId => {
        const chatLogs = sessions[sessId];
        // Use the first user message as the title label
        const firstMsg = chatLogs[0]?.user_message || 'Conversation';
        
        const item = document.createElement('div');
        item.classList.add('history-item');
        if (sessId === currentSessionId) {
            item.classList.add('active');
        }

        // Parse relative time or short date
        const latestTime = new Date(chatLogs[chatLogs.length - 1].timestamp);
        const relativeTimeStr = latestTime.toLocaleDateString([], { month: 'short', day: 'numeric' });

        item.innerHTML = `
            <div class="history-item-content">
                <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0; color: var(--text-muted);"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                <div style="min-width: 0; flex: 1;">
                    <div class="history-item-title">${firstMsg}</div>
                    <div class="history-item-time">${relativeTimeStr}</div>
                </div>
            </div>
            <button class="history-item-del-btn" title="Delete conversation session">
                <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
        `;

        // Click to load chat session
        item.querySelector('.history-item-content').addEventListener('click', () => {
            loadSession(sessId, chatLogs);
            if (window.innerWidth <= 768) {
                sidebar.classList.remove('open');
            }
        });

        // Click to delete session
        item.querySelector('.history-item-del-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            if (confirm('Delete this conversation history?')) {
                deleteSession(sessId);
            }
        });

        historyList.appendChild(item);
    });
}

// Load chosen chat session into viewport
function loadSession(sessId, chatLogs) {
    currentSessionId = sessId;
    
    // Clear screen and append
    messagesArea.innerHTML = '';
    
    chatLogs.forEach(log => {
        appendMessage('user', log.user_message, log.timestamp);
        appendMessage('bot', log.bot_response, log.timestamp);
    });

    // Mark item as active in Sidebar list
    document.querySelectorAll('.history-item').forEach(el => el.classList.remove('active'));
    renderHistoryList(); // Re-render sidebar highlights
}

// API Call - Delete Session
async function deleteSession(sessId) {
    try {
        const response = await fetch(`http://127.0.0.1:5000/api/conversations/${sessId}`, {
            method: 'DELETE'
        });

        if (response.ok) {
            // If the deleted session was currently open, start a new one
            if (sessId === currentSessionId) {
                initSession();
            }
            fetchHistory();
        } else {
            alert('Failed to delete session history.');
        }
    } catch (err) {
        console.error('Delete session error:', err);
        alert('Network error deleting session history.');
    }
}
