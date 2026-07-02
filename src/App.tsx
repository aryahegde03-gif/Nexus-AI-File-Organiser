import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import './App.css';

type FileEntry = {
  path: string;
  name: string;
  proposedName: string;
  category: string;
  subcategory: string;
  size: number;
  modifiedAt: string;
  score: number;
  reason: string;
  tags: string[];
  actionRequired: boolean;
  isDuplicate: boolean;
  isArchive: boolean;
  isTrash: boolean;
};

type ScanSummary = {
  organized: number;
  filesScanned: number;
  screenshots: number;
  documents: number;
  duplicates: number;
  untitled: number;
  recoverableSpace: string;
};

type HealthBreakdownItem = {
  text: string;
  impact: string;
  status: 'resolved' | 'pending';
  type: string;
};

type HealthBreakdown = {
  score: number;
  yesterday: number;
  breakdown: HealthBreakdownItem[];
};

type ChatMessage = {
  sender: 'user' | 'nexus';
  text: string;
  files?: FileEntry[];
};

// Traverses a browser FileSystemDirectoryHandle recursively
async function traverseDirectory(directoryHandle: FileSystemDirectoryHandle, relativePath = ""): Promise<any[]> {
  const files: any[] = [];
  // @ts-ignore
  for await (const entry of directoryHandle.values()) {
    if (entry.kind === 'file') {
      const fileHandle = entry as FileSystemFileHandle;
      const file = await fileHandle.getFile();
      
      let content = "";
      const isText = file.name.endsWith('.txt') || file.name.endsWith('.log') || file.name.endsWith('.py') || file.name.endsWith('.tsx') || file.name.endsWith('.html') || file.name.endsWith('.css') || file.name.endsWith('.json');
      
      if (isText && file.size < 1000000) { // Under 1MB
        try {
          content = await file.slice(0, 1000).text();
        } catch (e) {
          console.error("Failed to read text snippet:", e);
        }
      }
      
      const fileKey = relativePath ? `${relativePath}/${file.name}` : file.name;
      files.push({
        handle: fileHandle,
        name: file.name,
        size: file.size,
        modifiedAt: file.lastModified,
        relativePath: fileKey,
        contentSnippet: content
      });
    } else if (entry.kind === 'directory') {
      const dirName = entry.name;
      // Skip system or dependency folders
      if (dirName !== "node_modules" && dirName !== ".git" && dirName !== ".venv" && dirName !== "backend") {
        const subFiles = await traverseDirectory(
          entry as FileSystemDirectoryHandle, 
          relativePath ? `${relativePath}/${dirName}` : dirName
        );
        files.push(...subFiles);
      }
    }
  }
  return files;
}

// Recursively fetches or creates nested directory handles
async function getNestedDirectoryHandle(parentHandle: FileSystemDirectoryHandle, pathString: string): Promise<FileSystemDirectoryHandle> {
  if (!pathString || pathString === "Unclassified") return parentHandle;
  const parts = pathString.split('/');
  let currentHandle = parentHandle;
  for (const part of parts) {
    if (part.trim() === "") continue;
    currentHandle = await currentHandle.getDirectoryHandle(part, { create: true });
  }
  return currentHandle;
}

function App() {
  const [summary, setSummary] = useState<ScanSummary>({
    organized: 0,
    filesScanned: 0,
    screenshots: 0,
    documents: 0,
    duplicates: 0,
    untitled: 0,
    recoverableSpace: '0 MB',
  });
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [healthBreakdown, setHealthBreakdown] = useState<HealthBreakdown | null>(null);
  const [insights, setInsights] = useState('');
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FileEntry[]>([]);
  const [scanPath, setScanPath] = useState('c:\\Users\\aryah\\Desktop\\file_organiser_app\\scan_target');
  const [status, setStatus] = useState('Ready to scan your files.');
  const [historyCount, setHistoryCount] = useState(0);
  const [showHealthDetails, setShowHealthDetails] = useState(false);
  
  // File System Access API state
  const [directoryHandle, setDirectoryHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [localHandlesMap, setLocalHandlesMap] = useState<{ [key: string]: FileSystemFileHandle }>({});
  
  // Chat state
  const [chatMessage, setChatMessage] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    { sender: 'nexus', text: 'Hello! I am Nexus, your AI Housekeeper. You can search semantically or ask me where your files are. Try asking: "Where is my internship offer?"' }
  ]);
  const [isTyping, setIsTyping] = useState(false);

  // Preview state
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewFiles, setPreviewFiles] = useState<(FileEntry & { approved: boolean; isEditing?: boolean })[]>([]);

  // Selected file details view
  const [selectedFile, setSelectedFile] = useState<FileEntry | null>(null);

  useEffect(() => {
    fetchSummary();
  }, []);

  // Update search when query changes
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      handleSearch();
    }, 250);

    return () => clearTimeout(delayDebounceFn);
  }, [query, files]);

  const fetchSummary = async () => {
    try {
      const response = await axios.get('/api/summary');
      setSummary(response.data.summary);
      setFiles(response.data.files);
      setHealthBreakdown(response.data.healthBreakdown);
      setInsights(response.data.insights);
      setHistoryCount(response.data.historyCount);
      setStatus(response.data.status || 'Ready to scan.');
    } catch (error) {
      console.error(error);
      setStatus('Unable to load summary. Check if python backend is running.');
    }
  };

  // Browser directory picker permission flow
  const handleConnectFolder = async () => {
    setStatus('Opening directory picker...');
    try {
      // @ts-ignore
      if (!window.showDirectoryPicker) {
        alert("The File System Access API is not supported in this browser. Please enter the directory path manually below.");
        return;
      }
      
      // @ts-ignore
      const dirHandle = await window.showDirectoryPicker({
        mode: 'readwrite'
      });
      
      setDirectoryHandle(dirHandle);
      setStatus(`Connected to local folder: ${dirHandle.name}. Scanning files...`);
      
      // Traverse directory and get files list
      const list = await traverseDirectory(dirHandle);
      
      const newHandlesMap: { [key: string]: FileSystemFileHandle } = {};
      const metadataList = list.map(item => {
        newHandlesMap[item.relativePath] = item.handle;
        return {
          name: item.name,
          size: item.size,
          modifiedAt: item.modifiedAt,
          relativePath: item.relativePath,
          contentSnippet: item.contentSnippet
        };
      });
      
      setLocalHandlesMap(newHandlesMap);
      
      // Send metadata to backend for processing
      const response = await axios.post('/api/scan_metadata', { files: metadataList });
      
      setSummary(response.data.summary);
      const fetchedFiles = response.data.files;
      setFiles(fetchedFiles);
      setHealthBreakdown(response.data.healthBreakdown);
      setInsights(response.data.insights);
      setStatus('Local directory scanned. Review recommended organization.');
      
      const initialPreview = fetchedFiles.map((file: FileEntry) => ({
        ...file,
        approved: true,
        isEditing: false,
      }));
      setPreviewFiles(initialPreview);
      setIsPreviewOpen(true);
      
    } catch (error) {
      console.error(error);
      setStatus('Failed to connect directory or permission denied.');
    }
  };

  const handleScan = async () => {
    setStatus('Scanning target directory...');
    // Reset directory handle if doing backend scanning
    setDirectoryHandle(null);
    try {
      const response = await axios.post('/api/scan', { path: scanPath });
      setSummary(response.data.summary);
      const fetchedFiles = response.data.files;
      setFiles(fetchedFiles);
      setHealthBreakdown(response.data.healthBreakdown);
      setInsights(response.data.insights);
      setHistoryCount(response.data.historyCount);
      setStatus('Scan complete. Review proposed recommendations below.');

      const initialPreview = fetchedFiles.map((file: FileEntry) => ({
        ...file,
        approved: true,
        isEditing: false,
      }));
      setPreviewFiles(initialPreview);
      setIsPreviewOpen(true);
    } catch (error) {
      console.error(error);
      setStatus('Scan failed. Ensure target path is valid.');
    }
  };

  const handleSearch = async () => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    try {
      const response = await axios.get('/api/search', { params: { query } });
      setSearchResults(response.data);
    } catch (error) {
      console.error(error);
    }
  };

  const reScanLocalDirectory = async (dirHandle: FileSystemDirectoryHandle) => {
    setStatus('Refreshing folder state...');
    try {
      const list = await traverseDirectory(dirHandle);
      
      const newHandlesMap: { [key: string]: FileSystemFileHandle } = {};
      const metadataList = list.map(item => {
        newHandlesMap[item.relativePath] = item.handle;
        return {
          name: item.name,
          size: item.size,
          modifiedAt: item.modifiedAt,
          relativePath: item.relativePath,
          contentSnippet: item.contentSnippet
        };
      });
      setLocalHandlesMap(newHandlesMap);

      const response = await axios.post('/api/scan_metadata', { files: metadataList });
      setSummary(response.data.summary);
      setFiles(response.data.files);
      setHealthBreakdown(response.data.healthBreakdown);
      setInsights(response.data.insights);
      setStatus('Folder stats updated.');
    } catch (e) {
      console.error(e);
      setStatus('Failed to refresh folder stats.');
    }
  };

  const handleApproveAll = async () => {
    setStatus('Applying approved organization changes...');
    try {
      if (directoryHandle) {
        // Direct browser file moves (local permissions flow)
        let movedCount = 0;
        for (const f of previewFiles) {
          if (!f.approved) continue;
          
          const fileHandle = localHandlesMap[f.path];
          if (!fileHandle) continue;

          try {
            const categoryFolder = await directoryHandle.getDirectoryHandle(f.category, { create: true });
            const targetFolder = await getNestedDirectoryHandle(categoryFolder, f.subcategory);
            
            // @ts-ignore - Chromium file move support
            if (typeof fileHandle.move === 'function') {
              // @ts-ignore
              await fileHandle.move(targetFolder, f.proposedName);
            } else {
              // Fallback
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
        
        setStatus(`Successfully organized ${movedCount} files directly on your local system.`);
        setIsPreviewOpen(false);
        
        // Refresh folder state in browser
        await reScanLocalDirectory(directoryHandle);
      } else {
        // Backend files moves (fallback/original flow)
        const operations = previewFiles.map(f => ({
          path: f.path,
          proposedName: f.proposedName,
          category: f.category,
          subcategory: f.subcategory,
          approved: f.approved
        }));

        const response = await axios.post('/api/approve_organization', { operations });
        setSummary(response.data.summary);
        setFiles(response.data.files);
        setHealthBreakdown(response.data.healthBreakdown);
        setInsights(response.data.insights);
        setHistoryCount(response.data.historyCount);
        setStatus(response.data.status || 'Organization complete.');
        setIsPreviewOpen(false);
      }
      setSelectedFile(null);
    } catch (error) {
      console.error(error);
      setStatus('Failed to approve organization.');
    }
  };

  const handleUndo = async () => {
    if (directoryHandle) {
      alert("Undo is currently only supported when organizing using the backend scan target. For connected local folders, files have been organized directly inside your folders app.");
      return;
    }
    setStatus('Undoing last organization session...');
    try {
      const response = await axios.post('/api/undo');
      setSummary(response.data.summary);
      setFiles(response.data.files);
      setHealthBreakdown(response.data.healthBreakdown);
      setInsights(response.data.insights);
      setHistoryCount(response.data.historyCount);
      setStatus(response.data.status || 'Undo complete.');
      setSelectedFile(null);
    } catch (error) {
      console.error(error);
      setStatus('Nothing to undo.');
    }
  };

  const handleQuickWin = async (action: string) => {
    if (directoryHandle) {
      setStatus(`Executing Quick Win: ${action.replace('_', ' ')}...`);
      try {
        if (action === "delete_duplicates") {
          let deleted = 0;
          const seenHashes = new Set();
          for (const f of files) {
            const hash = `${f.name}_${f.size}`; // Simple hash
            if (seenHashes.has(hash)) {
              const fileHandle = localHandlesMap[f.path];
              // We need directory handle to remove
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
          setStatus(`Deleted ${deleted} duplicates.`);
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
          setStatus(`Deleted ${deleted} temporary files.`);
        } else {
          alert("This Quick Win action is currently supported on the backend Scan Target. For browser folder permission scans, please use Approve & Organize to rename screenshots or archive old files.");
          return;
        }
        await reScanLocalDirectory(directoryHandle);
      } catch (err) {
        console.error(err);
        setStatus("Quick Win failed.");
      }
      return;
    }

    setStatus(`Executing Quick Win: ${action.replace('_', ' ')}...`);
    try {
      const response = await axios.post('/api/quick_win', { action });
      setSummary(response.data.summary);
      setFiles(response.data.files);
      setHealthBreakdown(response.data.healthBreakdown);
      setInsights(response.data.insights);
      setHistoryCount(response.data.historyCount);
      setStatus(response.data.status || 'Quick win executed.');
      setSelectedFile(null);
    } catch (error) {
      console.error(error);
      setStatus('Quick win failed.');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;

    const userMsg = chatMessage;
    setChatHistory(prev => [...prev, { sender: 'user', text: userMsg }]);
    setChatMessage('');
    setIsTyping(true);

    try {
      const response = await axios.post('/api/chat', { message: userMsg });
      setTimeout(() => {
        setChatHistory(prev => [...prev, {
          sender: 'nexus',
          text: response.data.reply,
          files: response.data.files
        }]);
        setIsTyping(false);
      }, 500);
    } catch (error) {
      console.error(error);
      setIsTyping(false);
      setChatHistory(prev => [...prev, {
        sender: 'nexus',
        text: 'Sorry, I hit a snag checking your files. Is the backend server running?'
      }]);
    }
  };

  const togglePreviewFile = (index: number) => {
    setPreviewFiles(prev => prev.map((item, idx) => idx === index ? { ...item, approved: !item.approved } : item));
  };

  const startEditingPreview = (index: number) => {
    setPreviewFiles(prev => prev.map((item, idx) => idx === index ? { ...item, isEditing: true } : item));
  };

  const savePreviewEdit = (index: number, newName: string, newCategory: string, newSubcategory: string) => {
    setPreviewFiles(prev => prev.map((item, idx) => idx === index ? {
      ...item,
      proposedName: newName,
      category: newCategory,
      subcategory: newSubcategory,
      isEditing: false
    } : item));
  };

  const previewGroups = useMemo(() => {
    const groups: { [key: string]: typeof previewFiles } = {};
    previewFiles.forEach(file => {
      const cat = file.category;
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(file);
    });
    return groups;
  }, [previewFiles]);

  const healthDescriptor = summary.organized > 85 ? 'Excellent' : summary.organized > 70 ? 'Good' : 'Needs attention';

  return (
    <div className="app-shell">
      {/* Brand Hero Panel */}
      <header className="hero-panel animate-fade-in">
        <div>
          <p className="greeting">Good evening, User.</p>
          <h1>Nexus</h1>
          <p className="tagline">Your computer organizes itself with intelligent, purpose-driven classification.</p>
        </div>
        <div className="hero-actions">
          <button className="primary-button pulse" onClick={handleConnectFolder}>
            <span className="icon">📁</span> Connect Local Folder
          </button>
          <button className="secondary-button" onClick={handleScan}>
            <span className="icon">⚡</span> Scan Target path
          </button>
          {historyCount > 0 && !directoryHandle && (
            <button className="secondary-button" onClick={handleUndo}>
              <span className="icon">↩</span> Undo Last ({historyCount})
            </button>
          )}
        </div>
      </header>

      {/* Main Dashboard Grid */}
      <section className="dashboard-grid">
        
        {/* PC Health score Card */}
        <div 
          className={`status-card health-card hover-glow ${showHealthDetails ? 'expanded' : ''}`}
          onClick={() => setShowHealthDetails(!showHealthDetails)}
        >
          <div className="card-header">
            <p>Your PC Health Score</p>
            <span className="info-badge">Why did my score change?</span>
          </div>
          <div className="health-score-container">
            <div className="health-circle">
              <span className="health-score-text">{summary.organized}%</span>
              <small className={`health-desc ${healthDescriptor.toLowerCase().replace(' ', '-')}`}>{healthDescriptor}</small>
            </div>
            <div className="health-meta">
              <span className="status-label">Status Description:</span>
              <p className="status-text">{status}</p>
            </div>
          </div>

          {showHealthDetails && healthBreakdown && (
            <div className="health-breakdown-details animate-slide-down" onClick={(e) => e.stopPropagation()}>
              <div className="breakdown-header">
                <h4>Score Analysis</h4>
                <div className="yesterday-comparison">
                  Yesterday: <span className="old-score">{healthBreakdown.yesterday}%</span> → Today: <span className="new-score">{healthBreakdown.score}%</span>
                </div>
              </div>
              <ul className="breakdown-list">
                {healthBreakdown.breakdown.map((item, idx) => (
                  <li key={idx} className={`breakdown-item ${item.status}`}>
                    <span className="item-icon">{item.status === 'resolved' ? '✔' : '▲'}</span>
                    <span className="item-text">{item.text}</span>
                    <span className={`item-impact ${item.status}`}>{item.impact}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* AI Insights Card */}
        <div className="status-card stats-card hover-glow">
          <h3>AI Insights</h3>
          <p className="insights-narrative">{insights || "Scan directories to generate file health insights."}</p>
          <div className="stat-bars">
            <div className="stat-row-visual">
              <span className="stat-label">Scanned Files</span>
              <div className="progress-bar-container">
                <div className="progress-fill" style={{ width: `${Math.min(100, (summary.filesScanned / 30) * 100)}%` }}></div>
              </div>
              <strong>{summary.filesScanned}</strong>
            </div>
            <div className="stat-row-visual">
              <span className="stat-label">Screenshots</span>
              <div className="progress-bar-container">
                <div className="progress-fill warning" style={{ width: `${Math.min(100, (summary.screenshots / 10) * 100)}%` }}></div>
              </div>
              <strong>{summary.screenshots}</strong>
            </div>
            <div className="stat-row-visual">
              <span className="stat-label">Duplicates</span>
              <div className="progress-bar-container">
                <div className="progress-fill danger" style={{ width: `${Math.min(100, (summary.duplicates / 5) * 100)}%` }}></div>
              </div>
              <strong>{summary.duplicates}</strong>
            </div>
            <div className="stat-row-visual">
              <span className="stat-label">Recoverable Space</span>
              <strong>{summary.recoverableSpace}</strong>
            </div>
          </div>
        </div>

        {/* Directory Scan Controls Card */}
        <div className="status-card control-card hover-glow">
          <h3>Directory Configuration</h3>
          {directoryHandle ? (
            <div className="connected-info-box">
              <span className="status-label">Connected Folder Natively</span>
              <strong>📂 {directoryHandle.name}</strong>
              <button className="primary-button" style={{ marginTop: '14px', width: '100%' }} onClick={handleConnectFolder}>Re-Scan Folder</button>
            </div>
          ) : (
            <>
              <label className="input-label">
                Target Scan Path (Local Path)
                <input 
                  value={scanPath} 
                  onChange={(e) => setScanPath(e.target.value)} 
                  placeholder="e.g., C:\Users\Username\Documents"
                />
              </label>
              <div className="control-actions">
                <button className="primary-button" onClick={handleScan}>Scan Path</button>
              </div>
            </>
          )}
          <div className="undo-meta-text">
            <span>Scan Mode: {directoryHandle ? "Browser Direct Permissions" : "Backend Path Server"}</span>
          </div>
        </div>
      </section>

      {/* Quick Wins Panel */}
      <section className="quick-wins-section animate-fade-in">
        <div className="section-header">
          <h2>Quick Wins</h2>
          <p>Instant actions to clean up files and boost PC organization health.</p>
        </div>
        <div className="quick-wins-grid">
          <div className="quick-win-card" onClick={() => handleQuickWin('delete_duplicates')}>
            <div className="quick-win-icon duplicates">🗑</div>
            <h4>Delete Duplicates</h4>
            <p>Delete redundant files immediately.</p>
            <button className="quick-win-btn">1-Click Fix</button>
          </div>
          <div className="quick-win-card" onClick={() => handleQuickWin('rename_screenshots')}>
            <div className="quick-win-icon rename">✍</div>
            <h4>Rename Screenshots</h4>
            <p>Convert cryptic filenames to whiteboards & dashboards.</p>
            <button className="quick-win-btn">1-Click Fix</button>
          </div>
          <div className="quick-win-card" onClick={() => handleQuickWin('archive_old')}>
            <div className="quick-win-icon archive">📁</div>
            <h4>Archive Old Files</h4>
            <p>Safely archive documents older than 2 years.</p>
            <button className="quick-win-btn">1-Click Fix</button>
          </div>
          <div className="quick-win-card" onClick={() => handleQuickWin('delete_temp')}>
            <div className="quick-win-icon temp">🧹</div>
            <h4>Clear Temp Logs</h4>
            <p>Remove temporary files & log garbage.</p>
            <button className="quick-win-btn">1-Click Fix</button>
          </div>
        </div>
      </section>

      {/* Main Interactive Work Area: Semantic Search & Ask Nexus Chat */}
      <section className="interactive-work-grid">
        
        {/* Semantic Search Panel */}
        <div className="work-panel search-panel hover-glow">
          <div className="panel-header">
            <h2>Semantic File Search</h2>
            <div className="search-bar-wrapper">
              <input
                placeholder="Search description/purpose, e.g., 'Flipkart invoice' or 'resume'..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="search-input"
              />
              <span className="search-icon">🔍</span>
            </div>
          </div>

          <div className="search-results-list">
            {query.trim() && searchResults.map((file) => (
              <article 
                key={file.path} 
                className={`search-file-card clickable ${selectedFile?.path === file.path ? 'selected' : ''}`}
                onClick={() => setSelectedFile(file)}
              >
                <div className="file-header-row">
                  <strong>{file.name}</strong>
                  <span className="confidence-badge" style={{ opacity: file.score / 100 }}>
                    {file.score}% Confidence
                  </span>
                </div>
                <div className="file-details-row">
                  <span className="file-category-tag">{file.category}</span>
                  {file.subcategory !== 'Unclassified' && (
                    <span className="file-subcategory-tag">{file.subcategory}</span>
                  )}
                  <span className="file-size-tag">{(file.size / 1024).toFixed(1)} KB</span>
                </div>
              </article>
            ))}
            {!query.trim() && files.length > 0 && (
              <div className="blank-state">
                <p>Type above to query files semantically. We look at filenames, categorized metadata, synonyms, and internal contents.</p>
                <div className="search-pill-hints">
                  <span className="pill-hint" onClick={() => setQuery('resume')}>"resume"</span>
                  <span className="pill-hint" onClick={() => setQuery('invoice from Flipkart')}>"invoice from Flipkart"</span>
                  <span className="pill-hint" onClick={() => setQuery('DBMS assignment')}>"DBMS assignment"</span>
                  <span className="pill-hint" onClick={() => setQuery('passport')}>"passport"</span>
                </div>
              </div>
            )}
            {query.trim() && searchResults.length === 0 && (
              <p className="empty-state-text">No semantically matching files found.</p>
            )}
          </div>

          {/* Selected File Details Overlay */}
          {selectedFile && (
            <div className="selected-file-detail-card animate-slide-up">
              <div className="detail-header">
                <h3>File Analysis Card</h3>
                <button className="close-btn" onClick={() => setSelectedFile(null)}>×</button>
              </div>
              <div className="detail-body">
                <div className="detail-row">
                  <span>Original Name:</span>
                  <strong>{selectedFile.name}</strong>
                </div>
                <div className="detail-row">
                  <span>Proposed Clean Name:</span>
                  <strong className="text-accent">{selectedFile.proposedName}</strong>
                </div>
                <div className="detail-row">
                  <span>Target Purpose Category:</span>
                  <strong>{selectedFile.category} / {selectedFile.subcategory}</strong>
                </div>
                <div className="detail-row">
                  <span>Confidence Level:</span>
                  <span className="confidence-percentage">{selectedFile.score}%</span>
                </div>
                <div className="detail-row reason-box">
                  <span>AI Classification Reason:</span>
                  <p>"{selectedFile.reason}"</p>
                </div>
                <div className="detail-row">
                  <span>Tags Associated:</span>
                  <div className="tags-container">
                    {selectedFile.tags.map(t => <span key={t} className="mini-tag">#{t}</span>)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Ask Nexus AI Assistant Panel */}
        <div className="work-panel chat-panel hover-glow">
          <div className="panel-header">
            <h2>Ask Nexus</h2>
            <span className="live-status">AI Assistant Online</span>
          </div>

          <div className="chat-messages-container">
            {chatHistory.map((msg, idx) => (
              <div key={idx} className={`chat-bubble-wrapper ${msg.sender}`}>
                <div className="chat-avatar">{msg.sender === 'nexus' ? '🤖' : '👤'}</div>
                <div className="chat-bubble-content">
                  <div className="chat-bubble-text">{msg.text}</div>
                  {msg.files && msg.files.length > 0 && (
                    <div className="chat-referenced-files">
                      <p className="sub-title">Referenced Files:</p>
                      {msg.files.map(file => (
                        <div 
                          key={file.path} 
                          className="chat-file-card clickable"
                          onClick={() => setSelectedFile(file)}
                        >
                          <span className="icon">📄</span>
                          <div className="file-info">
                            <strong>{file.proposedName}</strong>
                            <small>{file.category} · {file.subcategory}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="chat-bubble-wrapper nexus">
                <div className="chat-avatar">🤖</div>
                <div className="chat-bubble-content">
                  <div className="typing-indicator">
                    <span></span><span></span><span></span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSendChat} className="chat-input-wrapper">
            <input
              placeholder="Ask Nexus: 'Where did you move my passport?'..."
              value={chatMessage}
              onChange={(e) => setChatMessage(e.target.value)}
              className="chat-input"
            />
            <button type="submit" className="chat-send-btn">Send</button>
          </form>
        </div>
      </section>

      {/* Organization Preview Overlay */}
      {isPreviewOpen && (
        <div className="modal-backdrop">
          <div className="modal-content animate-zoom-in">
            <div className="modal-header">
              <div>
                <h2>AI Organization Proposal</h2>
                <p>I found {previewFiles.length} files. Here is what I recommend doing. Verify and approve details below.</p>
              </div>
              <button className="close-btn" onClick={() => setIsPreviewOpen(false)}>×</button>
            </div>

            <div className="modal-body-scrollable">
              {Object.keys(previewGroups).map(category => (
                <div key={category} className="preview-category-section">
                  <h3 className="category-section-title">📂 {category}</h3>
                  <div className="category-file-list">
                    {previewGroups[category].map((file, idx) => {
                      const fileIdx = previewFiles.findIndex(f => f.path === file.path);
                      return (
                        <div key={file.path} className={`preview-file-card ${!file.approved ? 'excluded' : ''}`}>
                          <div className="preview-checkbox-col">
                            <input 
                              type="checkbox" 
                              checked={file.approved} 
                              onChange={() => togglePreviewFile(fileIdx)}
                            />
                          </div>
                          
                          <div className="preview-info-col">
                            {file.isEditing ? (
                              <InlineEditForm 
                                file={file} 
                                onSave={(newName, newCategory, newSubcategory) => 
                                  savePreviewEdit(fileIdx, newName, newCategory, newSubcategory)
                                }
                                onCancel={() => {
                                  setPreviewFiles(prev => prev.map((item, i) => i === fileIdx ? { ...item, isEditing: false } : item));
                                }}
                              />
                            ) : (
                              <>
                                <div className="preview-filename-row">
                                  <span className="original-name">{file.name}</span>
                                  <span className="arrow-spacer">➔</span>
                                  <span className="proposed-name">{file.proposedName}</span>
                                </div>
                                <div className="preview-meta-row">
                                  <span className="target-path-desc">Destination: <strong>{file.category}/{file.subcategory}</strong></span>
                                  <span className="confidence-badge inline" style={{ opacity: file.score / 100 }}>
                                    {file.score}% Confidence
                                  </span>
                                </div>
                                <p className="reason-text"><strong>Reason:</strong> {file.reason}</p>
                              </>
                            )}
                          </div>

                          {!file.isEditing && (
                            <div className="preview-actions-col">
                              <button 
                                className="inline-edit-btn"
                                onClick={() => startEditingPreview(fileIdx)}
                              >
                                Edit
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="modal-footer">
              <div className="left-side-stats">
                <span>Selected: {previewFiles.filter(f => f.approved).length} / {previewFiles.length} files</span>
              </div>
              <div className="right-side-actions">
                <button className="secondary-button" onClick={() => setIsPreviewOpen(false)}>Cancel</button>
                <button className="primary-button" onClick={handleApproveAll}>Approve & Organize</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Inline edit helper component
type InlineEditFormProps = {
  file: FileEntry;
  onSave: (newName: string, newCategory: string, newSubcategory: string) => void;
  onCancel: () => void;
};

function InlineEditForm({ file, onSave, onCancel }: InlineEditFormProps) {
  const [name, setName] = useState(file.proposedName);
  const [category, setCategory] = useState(file.category);
  const [subcategory, setSubcategory] = useState(file.subcategory);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(name, category, subcategory);
  };

  return (
    <form onSubmit={handleSubmit} className="inline-edit-form">
      <div className="form-field">
        <label>Proposed Filename</label>
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div className="form-row-double">
        <div className="form-field">
          <label>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="Action Required">Action Required</option>
            <option value="Career">Career</option>
            <option value="College">College</option>
            <option value="Finance">Finance</option>
            <option value="Personal">Personal</option>
            <option value="Travel">Travel</option>
            <option value="Programming">Programming</option>
            <option value="Media">Media</option>
            <option value="Inbox">Inbox (Unclassified)</option>
            <option value="Archive">Archive</option>
            <option value="Trash Candidates">Trash Candidates</option>
          </select>
        </div>
        <div className="form-field">
          <label>Subfolder Structure</label>
          <input value={subcategory} onChange={(e) => setSubcategory(e.target.value)} placeholder="e.g. Bills or Sem4/DBMS" />
        </div>
      </div>
      <div className="form-actions">
        <button type="button" className="cancel-inline-btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="save-inline-btn">Save</button>
      </div>
    </form>
  );
}

export default App;
