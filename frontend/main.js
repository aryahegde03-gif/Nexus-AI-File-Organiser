const apiRoot = 'http://127.0.0.1:8000/api';

// Global App State
let files = [];
let summary = {
  organized: 0,
  filesScanned: 0,
  screenshots: 0,
  documents: 0,
  duplicates: 0,
  untitled: 0,
  recoverableSpace: '0 MB'
};
let healthBreakdown = null;
let insights = "";
let historyCount = 0;
let showHealthDetails = false;

// Custom path active session memory
let currentBackendPath = 'c:\\Users\\aryah\\Desktop\\file_organiser_app\\scan_target';

// File System Access API state
let directoryHandle = null;
let localHandlesMap = new Map(); // key (relativePath) -> FileSystemFileHandle

// Interactive components state
let chatHistory = [
  { sender: 'nexus', text: 'Hello! I am Nexus, your AI Housekeeper. You can search semantically or ask me where your files are. Try asking: "Where is my internship offer?"' }
];
let isTyping = false;
let previewFiles = []; // Array of recommendation entries + {approved: bool, isEditing: bool}
let selectedFile = null;
let searchResults = [];

// DOM Elements
const connectFolderBtn = document.getElementById('connectFolderBtn');
const scanPathBtn = document.getElementById('scanPathBtn');
const undoBtn = document.getElementById('undoBtn');
const undoCount = document.getElementById('undoCount');
const statusBar = document.getElementById('statusBar');

const healthCard = document.getElementById('healthCard');
const healthScoreText = document.getElementById('healthScoreText');
const healthDescriptorText = document.getElementById('healthDescriptorText');
const statusDescriptionText = document.getElementById('statusDescriptionText');
const healthBreakdownDiv = document.getElementById('healthBreakdown');
const todayScoreText = document.getElementById('todayScoreText');
const breakdownList = document.getElementById('breakdownList');

const insightsText = document.getElementById('insightsText');
const scannedFilesBar = document.getElementById('scannedFilesBar');
const scannedFilesText = document.getElementById('scannedFilesText');
const screenshotsBar = document.getElementById('screenshotsBar');
const screenshotsText = document.getElementById('screenshotsText');
const duplicatesBar = document.getElementById('duplicatesBar');
const duplicatesText = document.getElementById('duplicatesText');
const recoverableSpaceText = document.getElementById('recoverableSpaceText');

const directoryConfigContent = document.getElementById('directoryConfigContent');
const scanPathInput = document.getElementById('scanPathInput');
const scanModeText = document.getElementById('scanModeText');

const searchInput = document.getElementById('searchInput');
const searchResultsList = document.getElementById('searchResultsList');
const fileDetailCard = document.getElementById('fileDetailCard');

const chatMessages = document.getElementById('chatMessages');
const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');

const previewModal = document.getElementById('previewModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const cancelModalBtn = document.getElementById('cancelModalBtn');
const approveModalBtn = document.getElementById('approveModalBtn');
const modalFileCount = document.getElementById('modalFileCount');
const modalSelectedCount = document.getElementById('modalSelectedCount');
const modalTotalCount = document.getElementById('modalTotalCount');
const modalBody = document.getElementById('modalBody');

// --- HELPER FUNCTIONS FOR FILE SYSTEM ACCESS ---

// Traverse browser directory recursively
async function traverseDirectory(dirHandle, relativePath = "") {
  const fileList = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file') {
      const file = await entry.getFile();
      
      let content = "";
      const isText = file.name.endsWith('.txt') || file.name.endsWith('.log') || file.name.endsWith('.py') || file.name.endsWith('.tsx') || file.name.endsWith('.html') || file.name.endsWith('.css') || file.name.endsWith('.json');
      
      if (isText && file.size < 1000000) { // Read first 1MB of text files
        try {
          content = await file.slice(0, 1000).text();
        } catch (e) {
          console.error("Failed to read text snippet:", e);
        }
      }
      
      const fileKey = relativePath ? `${relativePath}/${file.name}` : file.name;
      fileList.push({
        handle: entry,
        name: file.name,
        size: file.size,
        modifiedAt: file.lastModified,
        relativePath: fileKey,
        contentSnippet: content
      });
    } else if (entry.kind === 'directory') {
      const dirName = entry.name;
      // Skip development or system directories
      if (dirName !== "node_modules" && dirName !== ".git" && dirName !== ".venv" && dirName !== "backend") {
        const subFiles = await traverseDirectory(entry, relativePath ? `${relativePath}/${dirName}` : dirName);
        fileList.push(...subFiles);
      }
    }
  }
  return fileList;
}

// Fetch or create nested directory handles recursively
async function getNestedDirectoryHandle(parentHandle, pathString) {
  if (!pathString || pathString === "Unclassified") return parentHandle;
  const parts = pathString.split('/');
  let currentHandle = parentHandle;
  for (const part of parts) {
    if (part.trim() === "") continue;
    currentHandle = await currentHandle.getDirectoryHandle(part, { create: true });
  }
  return currentHandle;
}

// Get appropriate visual folder emoji based on category
function getCategoryEmoji(category) {
  switch (category) {
    case 'Action Required': return '🚨';
    case 'Career': return '💼';
    case 'College': return '🎓';
    case 'Finance': return '💵';
    case 'Personal': return '🔑';
    case 'Travel': return '✈️';
    case 'Programming': return '💻';
    case 'Media': return '🖼️';
    case 'Inbox': return '📥';
    case 'Archive': return '📦';
    case 'Trash Candidates': return '🗑️';
    default: return '📁';
  }
}

// Get file extension icon
function getFileExtensionEmoji(filename) {
  const ext = filename.split('.').pop().toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'svg'].includes(ext)) return '🖼️';
  if (['pdf', 'doc', 'docx', 'txt', 'rtf'].includes(ext)) return '📄';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return '📊';
  if (['zip', 'rar', 'tar', 'gz'].includes(ext)) return '📦';
  if (['py', 'js', 'ts', 'tsx', 'html', 'css', 'cpp', 'java'].includes(ext)) return '💻';
  return '📝';
}

// --- STATE MANAGEMENT AND RENDERING ---

// Update UI dashboard cards
function updateDashboard() {
  // 1. Health Score
  healthScoreText.textContent = `${summary.organized}%`;
  todayScoreText.textContent = `${summary.organized}%`;
  
  const desc = summary.organized > 85 ? 'Excellent' : summary.organized > 70 ? 'Good' : 'Needs attention';
  healthDescriptorText.textContent = desc;
  healthDescriptorText.className = `health-desc ${desc.toLowerCase().replace(' ', '-')}`;
  statusDescriptionText.textContent = status;
  statusBar.textContent = status;

  // 2. AI Insights
  insightsText.textContent = insights || "Scan directories to generate file health insights.";
  
  scannedFilesText.textContent = summary.filesScanned;
  scannedFilesBar.style.width = `${Math.min(100, (summary.filesScanned / 30) * 100)}%`;
  
  screenshotsText.textContent = summary.screenshots;
  screenshotsBar.style.width = `${Math.min(100, (summary.screenshots / 10) * 100)}%`;
  
  duplicatesText.textContent = summary.duplicates;
  duplicatesBar.style.width = `${Math.min(100, (summary.duplicates / 5) * 100)}%`;
  
  recoverableSpaceText.textContent = summary.recoverableSpace;

  // 3. Undo Button
  if (historyCount > 0 && !directoryHandle) {
    undoBtn.style.display = 'inline-flex';
    undoCount.textContent = historyCount;
  } else {
    undoBtn.style.display = 'none';
  }

  // 4. Directory Config Card
  if (directoryHandle) {
    scanModeText.textContent = "Browser Direct Permissions";
    directoryConfigContent.innerHTML = `
      <div class="connected-info-box animate-fade-in">
        <span class="status-label">Connected Folder Natively</span>
        <strong>📂 ${directoryHandle.name}</strong>
        <button id="reScanConnectedBtn" class="primary-button" style="margin-top: 14px; width: 100%;">Re-Scan Folder</button>
      </div>
    `;
    document.getElementById('reScanConnectedBtn').addEventListener('click', () => {
      reScanLocalDirectory(directoryHandle);
    });
  } else {
    scanModeText.textContent = "Backend Path Server";
    directoryConfigContent.innerHTML = `
      <label class="input-label" for="scanPathInput">
        Target Scan Path (Local Path)
        <input 
          id="scanPathInput"
          type="text"
          value="${currentBackendPath}"
          placeholder="e.g., C:\\Users\\Username\\Documents"
        />
      </label>
      <div class="control-actions">
        <button id="scanPathSubmitBtn" class="primary-button">Scan Path</button>
      </div>
    `;
    document.getElementById('scanPathSubmitBtn').addEventListener('click', handleScan);
  }
}

// Render the PC Health dropdown details list
function renderHealthBreakdown() {
  breakdownList.innerHTML = '';
  if (!healthBreakdown) return;

  healthBreakdown.breakdown.forEach(item => {
    const li = document.createElement('li');
    li.className = `breakdown-item ${item.status}`;
    
    li.innerHTML = `
      <span class="item-icon">${item.status === 'resolved' ? '✔' : '▲'}</span>
      <span class="item-text">${item.text}</span>
      <span class="item-impact ${item.status}">${item.impact}</span>
    `;
    breakdownList.appendChild(li);
  });
}

// Render Search Results
function renderSearchResults() {
  searchResultsList.innerHTML = '';
  const val = searchInput.value.trim();
  
  if (!val) {
    // Render blank state
    searchResultsList.innerHTML = `
      <div class="blank-state">
        <p>Type above to query files semantically. We look at filenames, categorized metadata, synonyms, and internal contents.</p>
        <div class="search-pill-hints">
          <span class="pill-hint" data-query="resume">"resume"</span>
          <span class="pill-hint" data-query="invoice from Flipkart">"invoice from Flipkart"</span>
          <span class="pill-hint" data-query="DBMS assignment">"DBMS assignment"</span>
          <span class="pill-hint" data-query="passport">"passport"</span>
        </div>
      </div>
    `;
    
    // Add event listeners to search pills
    searchResultsList.querySelectorAll('.pill-hint').forEach(pill => {
      pill.addEventListener('click', (e) => {
        const q = e.target.getAttribute('data-query');
        searchInput.value = q;
        handleSearch();
      });
    });
    
    return;
  }

  if (searchResults.length === 0) {
    searchResultsList.innerHTML = `<p class="empty-state-text">No semantically matching files found.</p>`;
    return;
  }

  searchResults.forEach(file => {
    const card = document.createElement('article');
    card.className = `search-file-card clickable ${selectedFile?.path === file.path ? 'selected' : ''}`;
    
    const fileIcon = getFileExtensionEmoji(file.name);
    card.innerHTML = `
      <div class="file-header-row">
        <strong>${fileIcon} ${file.name}</strong>
        <span class="confidence-badge" style="opacity: ${file.score / 100}">
          ${file.score}% Confidence
        </span>
      </div>
      <div class="file-details-row">
        <span class="file-category-tag">${file.category}</span>
        ${file.subcategory !== 'Unclassified' ? `<span class="file-subcategory-tag">${file.subcategory}</span>` : ''}
        <span class="file-size-tag">${(file.size / 1024).toFixed(1)} KB</span>
      </div>
    `;

    card.addEventListener('click', () => {
      selectedFile = file;
      renderSelectedFileCard();
      renderSearchResults(); // Re-render to update selected highlight state
    });

    searchResultsList.appendChild(card);
  });
}

// Render selected file details panel
function renderSelectedFileCard() {
  if (!selectedFile) {
    fileDetailCard.style.display = 'none';
    return;
  }

  fileDetailCard.style.display = 'block';
  fileDetailCard.innerHTML = `
    <div class="detail-header">
      <h3>File Analysis Card</h3>
      <button id="closeDetailCardBtn" class="close-btn">×</button>
    </div>
    <div class="detail-body">
      <div class="detail-row">
        <span>Original Name:</span>
        <strong>${selectedFile.name}</strong>
      </div>
      <div class="detail-row">
        <span>Proposed Clean Name:</span>
        <strong class="text-accent">${selectedFile.proposedName}</strong>
      </div>
      <div class="detail-row">
        <span>Target Purpose Category:</span>
        <strong>${selectedFile.category} / ${selectedFile.subcategory}</strong>
      </div>
      <div class="detail-row">
        <span>Confidence Level:</span>
        <span class="confidence-percentage">${selectedFile.score}%</span>
      </div>
      <div class="detail-row reason-box">
        <span>AI Classification Reason:</span>
        <p>"${selectedFile.reason}"</p>
      </div>
      <div class="detail-row">
        <span>Tags Associated:</span>
        <div class="tags-container">
          ${selectedFile.tags.map(t => `<span class="mini-tag">#${t}</span>`).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('closeDetailCardBtn').addEventListener('click', () => {
    selectedFile = null;
    renderSelectedFileCard();
    renderSearchResults();
  });
}

// Render Chat Assistant History
function renderChatHistory() {
  chatMessages.innerHTML = '';
  
  chatHistory.forEach(msg => {
    const bubbleWrapper = document.createElement('div');
    bubbleWrapper.className = `chat-bubble-wrapper ${msg.sender}`;
    
    let referencedFilesHtml = "";
    if (msg.files && msg.files.length > 0) {
      referencedFilesHtml = `
        <div class="chat-referenced-files">
          <p class="sub-title">Referenced Files:</p>
          ${msg.files.map(file => `
            <div class="chat-file-card clickable" data-filepath="${file.path}">
              <span class="icon">${getFileExtensionEmoji(file.proposedName)}</span>
              <div class="file-info">
                <strong>${file.proposedName}</strong>
                <small>${file.category} · ${file.subcategory}</small>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    bubbleWrapper.innerHTML = `
      <div class="chat-avatar">${msg.sender === 'nexus' ? '🤖' : '👤'}</div>
      <div class="chat-bubble-content">
        <div class="chat-bubble-text">${msg.text}</div>
        ${referencedFilesHtml}
      </div>
    `;

    // Add click listeners to chat file attachment cards
    bubbleWrapper.querySelectorAll('.chat-file-card').forEach(card => {
      card.addEventListener('click', () => {
        const path = card.getAttribute('data-filepath');
        const fileObj = files.find(f => f.path === path);
        if (fileObj) {
          selectedFile = fileObj;
          renderSelectedFileCard();
        }
      });
    });

    chatMessages.appendChild(bubbleWrapper);
  });

  // Typing indicator rendering
  if (isTyping) {
    const typingWrapper = document.createElement('div');
    typingWrapper.className = 'chat-bubble-wrapper nexus';
    typingWrapper.innerHTML = `
      <div class="chat-avatar">🤖</div>
      <div class="chat-bubble-content">
        <div class="typing-indicator">
          <span></span><span></span><span></span>
        </div>
      </div>
    `;
    chatMessages.appendChild(typingWrapper);
  }

  // Scroll to bottom
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Render Recommendations Preview Modal Content
function renderPreviewModal() {
  modalFileCount.textContent = previewFiles.length;
  modalTotalCount.textContent = previewFiles.length;
  modalSelectedCount.textContent = previewFiles.filter(f => f.approved).length;

  modalBody.innerHTML = '';

  // Group by category
  const groups = {};
  previewFiles.forEach(file => {
    const cat = file.category;
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(file);
  });

  Object.keys(groups).forEach(category => {
    const section = document.createElement('div');
    section.className = 'preview-category-section';
    const catEmoji = getCategoryEmoji(category);
    section.innerHTML = `<h3 class="category-section-title">${catEmoji} ${category}</h3>`;
    
    const fileListDiv = document.createElement('div');
    fileListDiv.className = 'category-file-list';

    groups[category].forEach(file => {
      // Find true index in the previewFiles array
      const globalIdx = previewFiles.findIndex(f => f.path === file.path);
      const card = document.createElement('div');
      card.className = `preview-file-card ${!file.approved ? 'excluded' : ''}`;

      let infoColHtml = "";
      if (file.isEditing) {
        // Render Edit Form
        infoColHtml = `
          <form class="inline-edit-form" data-index="${globalIdx}">
            <div class="form-field">
              <label>Proposed Filename</label>
              <input type="text" class="edit-name-input" value="${file.proposedName}" required />
            </div>
            <div class="form-row-double">
              <div class="form-field">
                <label>Category</label>
                <select class="edit-category-select">
                  <option value="Action Required" ${file.category === 'Action Required' ? 'selected' : ''}>Action Required</option>
                  <option value="Career" ${file.category === 'Career' ? 'selected' : ''}>Career</option>
                  <option value="College" ${file.category === 'College' ? 'selected' : ''}>College</option>
                  <option value="Finance" ${file.category === 'Finance' ? 'selected' : ''}>Finance</option>
                  <option value="Personal" ${file.category === 'Personal' ? 'selected' : ''}>Personal</option>
                  <option value="Travel" ${file.category === 'Travel' ? 'selected' : ''}>Travel</option>
                  <option value="Programming" ${file.category === 'Programming' ? 'selected' : ''}>Programming</option>
                  <option value="Media" ${file.category === 'Media' ? 'selected' : ''}>Media</option>
                  <option value="Inbox" ${file.category === 'Inbox' ? 'selected' : ''}>Inbox (Unclassified)</option>
                  <option value="Archive" ${file.category === 'Archive' ? 'selected' : ''}>Archive</option>
                  <option value="Trash Candidates" ${file.category === 'Trash Candidates' ? 'selected' : ''}>Trash Candidates</option>
                </select>
              </div>
              <div class="form-field">
                <label>Subfolder Structure</label>
                <input type="text" class="edit-subfolder-input" value="${file.subcategory}" placeholder="e.g. Bills or Sem4/DBMS" />
              </div>
            </div>
            <div class="form-actions">
              <button type="button" class="cancel-inline-btn">Cancel</button>
              <button type="submit" class="save-inline-btn">Save</button>
            </div>
          </form>
        `;
      } else {
        // Render File Proposal details
        const fileIcon = getFileExtensionEmoji(file.name);
        infoColHtml = `
          <div class="preview-filename-row">
            <span class="original-name">${fileIcon} ${file.name}</span>
            <span class="arrow-spacer">➔</span>
            <span class="proposed-name">${file.proposedName}</span>
          </div>
          <div class="preview-meta-row">
            <span class="target-path-desc">Destination: <strong>${file.category}/${file.subcategory}</strong></span>
            <span class="confidence-badge inline" style="opacity: ${file.score / 100}">
              ${file.score}% Confidence
            </span>
          </div>
          <p class="reason-text"><strong>Reason:</strong> ${file.reason}</p>
        `;
      }

      card.innerHTML = `
        <div class="preview-checkbox-col">
          <input type="checkbox" class="preview-check" ${file.approved ? 'checked' : ''} ${file.isEditing ? 'disabled' : ''} />
        </div>
        <div class="preview-info-col">
          ${infoColHtml}
        </div>
        <div class="preview-actions-col">
          ${!file.isEditing ? `<button class="inline-edit-btn">Edit</button>` : ''}
        </div>
      `;

      // Event listeners inside the card
      const checkbox = card.querySelector('.preview-check');
      checkbox.addEventListener('change', () => {
        previewFiles[globalIdx].approved = checkbox.checked;
        renderPreviewModal();
      });

      if (!file.isEditing) {
        card.querySelector('.inline-edit-btn').addEventListener('click', () => {
          previewFiles[globalIdx].isEditing = true;
          renderPreviewModal();
        });
      } else {
        // Save form
        const form = card.querySelector('.inline-edit-form');
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const newName = form.querySelector('.edit-name-input').value;
          const newCat = form.querySelector('.edit-category-select').value;
          const newSub = form.querySelector('.edit-subfolder-input').value;
          
          previewFiles[globalIdx].proposedName = newName;
          previewFiles[globalIdx].category = newCat;
          previewFiles[globalIdx].subcategory = newSub;
          previewFiles[globalIdx].isEditing = false;
          renderPreviewModal();
        });

        // Cancel editing
        card.querySelector('.cancel-inline-btn').addEventListener('click', () => {
          previewFiles[globalIdx].isEditing = false;
          renderPreviewModal();
        });
      }

      fileListDiv.appendChild(card);
    });

    section.appendChild(fileListDiv);
    modalBody.appendChild(section);
  });
}

// --- CONTROLLER REQUEST ACTIONS ---

// Fetch Summary Stats (with current active path)
async function fetchSummary() {
  try {
    const response = await fetch(`${apiRoot}/summary?scanPath=${encodeURIComponent(currentBackendPath)}`);
    const data = await response.json();
    
    summary = data.summary;
    files = data.files;
    healthBreakdown = data.healthBreakdown;
    insights = data.insights;
    historyCount = data.historyCount;
    status = data.status || 'Ready.';
    
    updateDashboard();
    renderHealthBreakdown();
    renderSearchResults();
  } catch (err) {
    console.error(err);
    status = 'Unable to connect to FastAPI backend on port 8000.';
    updateDashboard();
  }
}

// Trigger directory scan via path (Backend)
async function handleScan() {
  const pathInput = document.getElementById('scanPathInput');
  const path = pathInput ? pathInput.value.trim() : currentBackendPath;
  if (!path) return;

  status = `Scanning target directory: ${path}...`;
  currentBackendPath = path; // Save to active session memory
  directoryHandle = null; // Clear browser handles
  updateDashboard();

  try {
    const response = await fetch(`${apiRoot}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path })
    });
    const data = await response.json();

    summary = data.summary;
    files = data.files;
    healthBreakdown = data.healthBreakdown;
    insights = data.insights;
    historyCount = data.historyCount;
    status = data.status || 'Scan complete.';

    updateDashboard();
    renderHealthBreakdown();
    renderSearchResults();

    previewFiles = files.map(file => ({
      ...file,
      approved: true,
      isEditing: false
    }));

    renderPreviewModal();
    previewModal.style.display = 'flex';

  } catch (error) {
    console.error(error);
    status = 'Scan failed. Ensure backend is running and target path is valid.';
    updateDashboard();
  }
}

// Trigger browser directory selection and scan
async function handleConnectFolder() {
  status = 'Opening browser directory picker...';
  updateDashboard();

  try {
    if (!window.showDirectoryPicker) {
      alert("The File System Access API is not supported in this browser. Please enter the directory path manually.");
      return;
    }

    const dirHandle = await window.showDirectoryPicker({
      mode: 'readwrite'
    });

    directoryHandle = dirHandle;
    status = `Connected to local folder: ${dirHandle.name}. Scanning files...`;
    updateDashboard();

    const list = await traverseDirectory(dirHandle);
    
    localHandlesMap.clear();
    const metadataList = list.map(item => {
      localHandlesMap.set(item.relativePath, item.handle);
      return {
        name: item.name,
        size: item.size,
        modifiedAt: item.modifiedAt,
        relativePath: item.relativePath,
        contentSnippet: item.contentSnippet
      };
    });

    const response = await fetch(`${apiRoot}/scan_metadata`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: metadataList })
    });
    const data = await response.json();

    summary = data.summary;
    files = data.files;
    healthBreakdown = data.healthBreakdown;
    insights = data.insights;
    status = data.status || 'Local directory scanned.';

    updateDashboard();
    renderHealthBreakdown();
    renderSearchResults();

    previewFiles = files.map(file => ({
      ...file,
      approved: true,
      isEditing: false
    }));

    renderPreviewModal();
    previewModal.style.display = 'flex';

  } catch (error) {
    console.error(error);
    status = 'Failed to connect directory or permission denied.';
    updateDashboard();
  }
}

// Re-scan connected directory (refresh)
async function reScanLocalDirectory(dirHandle) {
  status = 'Refreshing folder state...';
  updateDashboard();
  try {
    const list = await traverseDirectory(dirHandle);
    
    localHandlesMap.clear();
    const metadataList = list.map(item => {
      localHandlesMap.set(item.relativePath, item.handle);
      return {
        name: item.name,
        size: item.size,
        modifiedAt: item.modifiedAt,
        relativePath: item.relativePath,
        contentSnippet: item.contentSnippet
      };
    });

    const response = await fetch(`${apiRoot}/scan_metadata`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: metadataList })
    });
    const data = await response.json();

    summary = data.summary;
    files = data.files;
    healthBreakdown = data.healthBreakdown;
    insights = data.insights;
    status = 'Folder stats updated.';
    
    updateDashboard();
    renderHealthBreakdown();
    renderSearchResults();
  } catch (e) {
    console.error(e);
    status = 'Failed to refresh folder stats.';
    updateDashboard();
  }
}

// Apply approvals (passes currentBackendPath to sync path organizing)
async function handleApproveAll() {
  status = 'Applying approved organization changes...';
  updateDashboard();
  
  try {
    if (directoryHandle) {
      // Direct browser-level moves
      let movedCount = 0;
      for (const f of previewFiles) {
        if (!f.approved) continue;

        const fileHandle = localHandlesMap.get(f.path);
        if (!fileHandle) continue;

        try {
          const categoryFolder = await directoryHandle.getDirectoryHandle(f.category, { create: true });
          const targetFolder = await getNestedDirectoryHandle(categoryFolder, f.subcategory);
          
          if (typeof fileHandle.move === 'function') {
            await fileHandle.move(targetFolder, f.proposedName);
          } else {
            // Fallback for browsers
            const file = await fileHandle.getFile();
            const newFileHandle = await targetFolder.getFileHandle(f.proposedName, { create: true });
            const writable = await newFileHandle.createWritable();
            await writable.write(file);
            await writable.close();
          }
          movedCount++;
        } catch (err) {
          console.error(`Failed to move ${f.name}:`, err);
        }
      }

      status = `Successfully organized ${movedCount} files directly on your local system.`;
      previewModal.style.display = 'none';
      selectedFile = null;
      renderSelectedFileCard();
      
      // Auto refresh
      await reScanLocalDirectory(directoryHandle);
      
    } else {
      // Backend disk moves
      const operations = previewFiles.map(f => ({
        path: f.path,
        proposedName: f.proposedName,
        category: f.category,
        subcategory: f.subcategory,
        approved: f.approved
      }));

      const response = await fetch(`${apiRoot}/approve_organization`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operations, scanPath: currentBackendPath })
      });
      const data = await response.json();

      summary = data.summary;
      files = data.files;
      healthBreakdown = data.healthBreakdown;
      insights = data.insights;
      historyCount = data.historyCount;
      status = data.status || 'Organization complete.';
      
      previewModal.style.display = 'none';
      selectedFile = null;
      renderSelectedFileCard();
      updateDashboard();
      renderHealthBreakdown();
      renderSearchResults();
    }
  } catch (error) {
    console.error(error);
    status = 'Failed to approve organization.';
    updateDashboard();
  }
}

// Undo Last Organization Session
async function handleUndo() {
  if (directoryHandle) {
    alert("Undo is currently only supported when organizing using the backend scan target. For connected local folders, files have been organized directly inside your folders app.");
    return;
  }
  status = 'Undoing last organization session...';
  updateDashboard();
  try {
    const response = await fetch(`${apiRoot}/undo?scanPath=${encodeURIComponent(currentBackendPath)}`, { method: 'POST' });
    const data = await response.json();

    summary = data.summary;
    files = data.files;
    healthBreakdown = data.healthBreakdown;
    insights = data.insights;
    historyCount = data.historyCount;
    status = data.status || 'Undo complete.';
    
    selectedFile = null;
    renderSelectedFileCard();
    updateDashboard();
    renderHealthBreakdown();
    renderSearchResults();
  } catch (error) {
    console.error(error);
    status = 'Nothing to undo.';
    updateDashboard();
  }
}

// Execute Quick Win Action
async function handleQuickWin(action) {
  if (directoryHandle) {
    status = `Executing Quick Win: ${action.replace('_', ' ')}...`;
    updateDashboard();
    try {
      if (action === "delete_duplicates") {
        let deleted = 0;
        const seenHashes = new Set();
        for (const f of files) {
          const hash = `${f.name}_${f.size}`;
          if (seenHashes.has(hash)) {
            const parts = f.path.split('/');
            let parent = directoryHandle;
            for (let i = 0; i < parts.length - 1; i++) {
              parent = await parent.getDirectoryHandle(parts[i]);
            }
            await parent.removeEntry(parts[parts.length - 1]);
            deleted++;
          } else {
            seenHashes.add(hash);
          }
        }
        status = `Deleted ${deleted} duplicates.`;
      } else if (action === "delete_temp") {
        let deleted = 0;
        for (const f of files) {
          if (f.isTrash && !f.isDuplicate) {
            const parts = f.path.split('/');
            let parent = directoryHandle;
            for (let i = 0; i < parts.length - 1; i++) {
              parent = await parent.getDirectoryHandle(parts[i]);
            }
            await parent.removeEntry(parts[parts.length - 1]);
            deleted++;
          }
        }
        status = `Deleted ${deleted} temporary files.`;
      } else {
        alert("This Quick Win action is currently supported on the backend Scan Target. For browser folder permission scans, please use Approve & Organize to rename screenshots or archive old files.");
        updateDashboard();
        return;
      }
      await reScanLocalDirectory(directoryHandle);
    } catch (err) {
      console.error(err);
      status = "Quick Win failed.";
      updateDashboard();
    }
    return;
  }

  status = `Executing Quick Win: ${action.replace('_', ' ')}...`;
  updateDashboard();
  try {
    const response = await fetch(`${apiRoot}/quick_win`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, scanPath: currentBackendPath })
    });
    const data = await response.json();

    summary = data.summary;
    files = data.files;
    healthBreakdown = data.healthBreakdown;
    insights = data.insights;
    historyCount = data.historyCount;
    status = data.status || 'Quick win executed.';
    
    selectedFile = null;
    renderSelectedFileCard();
    updateDashboard();
    renderHealthBreakdown();
    renderSearchResults();
  } catch (error) {
    console.error(error);
    status = 'Quick win failed.';
    updateDashboard();
  }
}

// Fetch semantic search results
async function handleSearch() {
  const query = searchInput.value.trim();
  if (!query) {
    searchResults = [];
    renderSearchResults();
    return;
  }
  try {
    const response = await fetch(`${apiRoot}/search?query=${encodeURIComponent(query)}&scanPath=${encodeURIComponent(currentBackendPath)}`);
    searchResults = await response.json();
    renderSearchResults();
  } catch (error) {
    console.error(error);
  }
}

// Send Chat Message
async function handleSendChat(e) {
  e.preventDefault();
  const msg = chatInput.value.trim();
  if (!msg) return;

  chatHistory.push({ sender: 'user', text: msg });
  chatInput.value = '';
  isTyping = true;
  renderChatHistory();

  try {
    const response = await fetch(`${apiRoot}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg, scanPath: currentBackendPath })
    });
    const data = await response.json();
    
    setTimeout(() => {
      chatHistory.push({
        sender: 'nexus',
        text: data.reply,
        files: data.files
      });
      isTyping = false;
      renderChatHistory();
    }, 500);
  } catch (error) {
    console.error(error);
    isTyping = false;
    chatHistory.push({
      sender: 'nexus',
      text: 'Sorry, I hit a snag checking your files. Is the backend server running?'
    });
    renderChatHistory();
  }
}

// --- SETUP EVENT LISTENERS ---

// Connect Local Directory
connectFolderBtn.addEventListener('click', handleConnectFolder);

// Toggle Health Breakdown Dropdown
healthCard.addEventListener('click', () => {
  showHealthDetails = !showHealthDetails;
  healthBreakdownDiv.style.display = showHealthDetails ? 'block' : 'none';
});

// Scan Path submits
scanPathBtn.addEventListener('click', handleScan);

// Undo Action
undoBtn.addEventListener('click', handleUndo);

// Quick Win Cards
document.querySelectorAll('.quick-win-card').forEach(card => {
  card.addEventListener('click', (e) => {
    e.stopPropagation(); // Avoid triggering card hover actions
    const action = card.getAttribute('data-action');
    handleQuickWin(action);
  });
});

// Semantic Search Typing
searchInput.addEventListener('input', handleSearch);

// Chat Assistant submission
chatForm.addEventListener('submit', handleSendChat);

// Modal Controls
closeModalBtn.addEventListener('click', () => { previewModal.style.display = 'none'; });
cancelModalBtn.addEventListener('click', () => { previewModal.style.display = 'none'; });
approveModalBtn.addEventListener('click', handleApproveAll);

// Init Load
fetchSummary();
renderChatHistory();
renderSearchResults();
