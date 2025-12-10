// ABOUTME: Main application logic for ChatGPT Archive viewer
// ABOUTME: Handles data loading, project navigation, media rendering, and UI interactions

class ChatGPTArchive {
    constructor() {
        this.conversations = [];
        this.filteredConversations = [];
        this.projects = new Map(); // gizmo_id -> { name, count, conversations }
        this.projectNames = {}; // gizmo_id -> user-defined name
        this.currentFilter = 'all';
        this.currentProject = 'all';
        this.currentConversation = null;
        this.searchQuery = '';
        this.fileIndex = new Map(); // file_id -> local filename

        this.elements = {
            conversationList: document.querySelector('.conversation-list'),
            conversationView: document.querySelector('.conversation-view'),
            emptyState: document.querySelector('.empty-state'),
            messagesContainer: document.querySelector('.messages'),
            searchInput: document.querySelector('.search-input'),
            filterButtons: document.querySelectorAll('.filter-btn'),
            conversationCount: document.querySelector('.conversation-count'),
            stats: document.querySelector('.stats'),
            projectSelector: document.querySelector('.project-selector'),
            projectDropdownBtn: document.querySelector('.project-dropdown-btn'),
            projectDropdown: document.querySelector('.project-dropdown'),
            projectName: document.querySelector('.project-name'),
            projectList: document.querySelector('.project-list'),
            lightbox: document.querySelector('.lightbox'),
            lightboxImage: document.querySelector('.lightbox-image'),
            lightboxClose: document.querySelector('.lightbox-close'),
        };

        this.init();
    }

    async init() {
        await this.buildFileIndex();
        await this.loadProjectNames();
        await this.loadData();
        this.extractProjects();
        this.setupEventListeners();
        this.renderProjectList();
        this.renderConversationList();
        this.updateStats();
    }

    async loadProjectNames() {
        // Load user-defined project names mapping
        try {
            const response = await fetch('project-names.json');
            this.projectNames = await response.json();
            console.log(`Loaded ${Object.keys(this.projectNames).length} project names`);
        } catch (e) {
            console.log('No project-names.json found, will derive names from conversations');
            this.projectNames = {};
        }
    }

    async buildFileIndex() {
        // Load the file manifest for media lookup
        try {
            const response = await fetch('file-manifest.json');
            const manifest = await response.json();

            // Build image index
            for (const [fileId, files] of Object.entries(manifest.images || {})) {
                this.fileIndex.set(fileId, { type: 'image', files });
            }

            // Build audio index
            for (const [fileId, path] of Object.entries(manifest.audio || {})) {
                this.fileIndex.set(fileId, { type: 'audio', path });
            }

            console.log(`Loaded manifest: ${this.fileIndex.size} media files`);
        } catch (e) {
            console.log('File manifest not found, media lookup will be limited');
        }
    }

    async loadData() {
        try {
            const response = await fetch('conversations.json');
            this.conversations = await response.json();

            // Sort by date descending
            this.conversations.sort((a, b) => (b.create_time || 0) - (a.create_time || 0));
            this.filteredConversations = [...this.conversations];

            this.elements.conversationCount.textContent = `${this.conversations.length} conversations`;
        } catch (error) {
            console.error('Failed to load conversations:', error);
            this.elements.conversationList.innerHTML = `
                <div class="loading-indicator">
                    <span>Failed to load archive</span>
                </div>
            `;
        }
    }

    extractProjects() {
        // Extract projects from gizmo_id (g-p-* prefix indicates a project)
        const projectConvs = new Map();

        this.conversations.forEach(conv => {
            const gizmoId = conv.gizmo_id;
            if (gizmoId && gizmoId.startsWith('g-p-')) {
                if (!projectConvs.has(gizmoId)) {
                    projectConvs.set(gizmoId, []);
                }
                projectConvs.get(gizmoId).push(conv);
            }
        });

        // Set project names - use mapping file if available, otherwise derive
        projectConvs.forEach((convs, gizmoId) => {
            let projectName;

            // Check if we have a user-defined name
            if (this.projectNames[gizmoId]) {
                projectName = this.projectNames[gizmoId];
            } else {
                // Fall back to deriving from conversation titles
                const titles = convs.map(c => c.title || '').filter(t => t.length > 0);
                projectName = this.deriveProjectName(titles, gizmoId);
            }

            this.projects.set(gizmoId, {
                name: projectName,
                count: convs.length,
                conversations: convs
            });
        });
    }

    deriveProjectName(titles, gizmoId) {
        if (titles.length === 0) return 'Unnamed Project';
        if (titles.length === 1) return titles[0].substring(0, 40);

        // Look for common significant words
        const wordCounts = new Map();
        const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been', 'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'must', 'shall', 'can', 'need', 'dare', 'ought', 'used', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'what', 'which', 'who', 'whom', 'this', 'that', 'these', 'those', 'am', 'how', 'my', 'your', 'our']);

        titles.forEach(title => {
            const words = title.toLowerCase().split(/\s+/);
            words.forEach(word => {
                word = word.replace(/[^a-z0-9]/g, '');
                if (word.length > 2 && !stopWords.has(word)) {
                    wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
                }
            });
        });

        // Find most common meaningful words
        const sortedWords = [...wordCounts.entries()]
            .filter(([_, count]) => count >= Math.ceil(titles.length * 0.3))
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([word]) => word);

        if (sortedWords.length > 0) {
            // Capitalize and join
            return sortedWords.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        }

        // Fallback: use shortest title as it's often most descriptive
        return titles.reduce((a, b) => a.length <= b.length ? a : b).substring(0, 40);
    }

    setupEventListeners() {
        // Search
        this.elements.searchInput.addEventListener('input', (e) => {
            this.searchQuery = e.target.value.toLowerCase();
            this.applyFilters();
        });

        // Keyboard shortcut for search
        document.addEventListener('keydown', (e) => {
            if (e.key === '/' && document.activeElement !== this.elements.searchInput) {
                e.preventDefault();
                this.elements.searchInput.focus();
            }
            if (e.key === 'Escape') {
                this.elements.searchInput.blur();
                this.closeLightbox();
                this.closeProjectDropdown();
            }
        });

        // Filter buttons
        this.elements.filterButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                this.elements.filterButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.currentFilter = btn.dataset.filter;
                this.applyFilters();
            });
        });

        // Project dropdown
        this.elements.projectDropdownBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleProjectDropdown();
        });

        document.addEventListener('click', (e) => {
            if (!this.elements.projectSelector.contains(e.target)) {
                this.closeProjectDropdown();
            }
        });

        // Lightbox
        this.elements.lightboxClose.addEventListener('click', () => this.closeLightbox());
        this.elements.lightbox.addEventListener('click', (e) => {
            if (e.target === this.elements.lightbox) {
                this.closeLightbox();
            }
        });
    }

    toggleProjectDropdown() {
        const isOpen = !this.elements.projectDropdown.classList.contains('hidden');
        if (isOpen) {
            this.closeProjectDropdown();
        } else {
            this.elements.projectDropdown.classList.remove('hidden');
            this.elements.projectSelector.classList.add('open');
        }
    }

    closeProjectDropdown() {
        this.elements.projectDropdown.classList.add('hidden');
        this.elements.projectSelector.classList.remove('open');
    }

    renderProjectList() {
        // Update "All" count
        const allOption = this.elements.projectDropdown.querySelector('[data-project="all"] .project-option-count');
        allOption.textContent = this.conversations.length;

        // Update "No Project" count
        const noProjectCount = this.conversations.filter(c => !c.gizmo_id || !c.gizmo_id.startsWith('g-p-')).length;
        const noneOption = this.elements.projectDropdown.querySelector('[data-project="none"] .project-option-count');
        noneOption.textContent = noProjectCount;

        // Render project list
        let html = '';
        const sortedProjects = [...this.projects.entries()]
            .sort((a, b) => b[1].count - a[1].count);

        sortedProjects.forEach(([gizmoId, project]) => {
            html += `
                <div class="project-option" data-project="${gizmoId}">
                    <span class="project-option-icon project">◈</span>
                    <span class="project-option-name">${this.escapeHtml(project.name)}</span>
                    <span class="project-option-count">${project.count}</span>
                </div>
            `;
        });

        this.elements.projectList.innerHTML = html;

        // Add click handlers
        this.elements.projectDropdown.querySelectorAll('.project-option').forEach(option => {
            option.addEventListener('click', () => {
                this.selectProject(option.dataset.project);
            });
        });
    }

    selectProject(projectId) {
        this.currentProject = projectId;

        // Update active state
        this.elements.projectDropdown.querySelectorAll('.project-option').forEach(opt => {
            opt.classList.toggle('active', opt.dataset.project === projectId);
        });

        // Update button text
        if (projectId === 'all') {
            this.elements.projectName.textContent = 'All Conversations';
        } else if (projectId === 'none') {
            this.elements.projectName.textContent = 'No Project';
        } else {
            const project = this.projects.get(projectId);
            this.elements.projectName.textContent = project ? project.name : 'Unknown Project';
        }

        this.closeProjectDropdown();
        this.applyFilters();
    }

    applyFilters() {
        this.filteredConversations = this.conversations.filter(conv => {
            // Apply project filter
            if (this.currentProject === 'none') {
                if (conv.gizmo_id && conv.gizmo_id.startsWith('g-p-')) return false;
            } else if (this.currentProject !== 'all') {
                if (conv.gizmo_id !== this.currentProject) return false;
            }

            // Apply category filter
            if (this.currentFilter === 'starred' && !conv.is_starred) return false;
            if (this.currentFilter === 'archived' && !conv.is_archived) return false;

            // Apply search filter
            if (this.searchQuery) {
                const title = (conv.title || '').toLowerCase();
                const preview = this.getFirstUserMessage(conv).toLowerCase();
                return title.includes(this.searchQuery) || preview.includes(this.searchQuery);
            }

            return true;
        });

        this.renderConversationList();
    }

    renderConversationList() {
        const grouped = this.groupByDate(this.filteredConversations);

        let html = '';
        for (const [dateLabel, convs] of Object.entries(grouped)) {
            html += `<div class="date-group">`;
            html += `<div class="date-label">${dateLabel}</div>`;

            convs.forEach((conv, index) => {
                const title = conv.title || 'Untitled';
                const preview = this.getFirstUserMessage(conv);
                const messageCount = this.countMessages(conv);
                const isActive = this.currentConversation?.id === conv.id;
                const hasProject = conv.gizmo_id && conv.gizmo_id.startsWith('g-p-');
                const hasMedia = this.hasMediaContent(conv);

                html += `
                    <div class="conversation-item ${isActive ? 'active' : ''}"
                         data-id="${conv.id}"
                         style="animation-delay: ${index * 0.03}s">
                        <div class="conversation-item-title">${this.escapeHtml(title)}</div>
                        ${preview ? `<div class="conversation-item-preview">${this.escapeHtml(preview)}</div>` : ''}
                        <div class="conversation-item-meta">
                            <span>${messageCount} messages</span>
                            ${conv.is_starred ? '<span class="conversation-item-badge starred">★</span>' : ''}
                            ${hasProject ? '<span class="conversation-item-badge">Project</span>' : ''}
                            ${hasMedia ? '<span class="conversation-item-badge">📎</span>' : ''}
                        </div>
                    </div>
                `;
            });

            html += `</div>`;
        }

        if (this.filteredConversations.length === 0) {
            html = `
                <div class="loading-indicator">
                    <span>No conversations found</span>
                </div>
            `;
        }

        this.elements.conversationList.innerHTML = html;

        // Add click handlers
        this.elements.conversationList.querySelectorAll('.conversation-item').forEach(item => {
            item.addEventListener('click', () => {
                const id = item.dataset.id;
                const conv = this.conversations.find(c => c.id === id);
                if (conv) this.showConversation(conv);

                // Update active state
                this.elements.conversationList.querySelectorAll('.conversation-item').forEach(i => {
                    i.classList.remove('active');
                });
                item.classList.add('active');
            });
        });
    }

    hasMediaContent(conv) {
        const mapping = conv.mapping || {};
        for (const node of Object.values(mapping)) {
            const msg = node.message;
            if (msg) {
                // Check for attachments in metadata
                if (msg.metadata?.attachments?.length > 0) return true;

                // Check for audio
                const content = msg.content || {};
                const parts = content.parts || [];
                for (const part of parts) {
                    if (typeof part === 'object' && part) {
                        if (part.audio_asset_pointer || part.asset_pointer) return true;
                    }
                }
            }
        }
        return false;
    }

    groupByDate(conversations) {
        const groups = {};
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const yesterday = new Date(today.getTime() - 86400000);
        const lastWeek = new Date(today.getTime() - 7 * 86400000);
        const lastMonth = new Date(today.getTime() - 30 * 86400000);

        conversations.forEach(conv => {
            const date = new Date((conv.create_time || 0) * 1000);
            let label;

            if (date >= today) {
                label = 'Today';
            } else if (date >= yesterday) {
                label = 'Yesterday';
            } else if (date >= lastWeek) {
                label = 'This Week';
            } else if (date >= lastMonth) {
                label = 'This Month';
            } else {
                label = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            }

            if (!groups[label]) groups[label] = [];
            groups[label].push(conv);
        });

        return groups;
    }

    showConversation(conv) {
        this.currentConversation = conv;
        this.elements.emptyState.classList.add('hidden');
        this.elements.conversationView.classList.remove('hidden');

        // Header
        const date = new Date((conv.create_time || 0) * 1000);
        document.querySelector('.conversation-date').textContent = date.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        document.querySelector('.conversation-title').textContent = conv.title || 'Untitled';
        document.querySelector('.conversation-model').textContent = conv.default_model_slug || 'ChatGPT';
        document.querySelector('.message-count').textContent = `${this.countMessages(conv)} messages`;

        // Project badge
        const projectBadge = document.querySelector('.conversation-project-badge');
        if (conv.gizmo_id && conv.gizmo_id.startsWith('g-p-')) {
            const project = this.projects.get(conv.gizmo_id);
            projectBadge.textContent = project ? project.name : 'Project';
            projectBadge.classList.remove('hidden');
        } else {
            projectBadge.classList.add('hidden');
        }

        // Messages
        const messages = this.extractMessages(conv);
        this.renderMessages(messages, conv);

        // Scroll to top
        document.querySelector('.content').scrollTop = 0;
    }

    extractMessages(conv) {
        const messages = [];
        const mapping = conv.mapping || {};

        // Find the message chain
        const visited = new Set();
        const traverse = (nodeId) => {
            if (!nodeId || visited.has(nodeId)) return;
            visited.add(nodeId);

            const node = mapping[nodeId];
            if (!node) return;

            const msg = node.message;
            if (msg && msg.content) {
                const role = msg.author?.role || 'unknown';
                const content = msg.content;

                // Skip empty messages and system prompts that are just spaces
                if (role !== 'system' || (content.parts && content.parts.some(p => p && (typeof p !== 'string' || p.trim())))) {
                    messages.push({
                        id: msg.id,
                        role: role,
                        content: content,
                        metadata: msg.metadata,
                        createTime: msg.create_time
                    });
                }
            }

            // Follow children
            if (node.children) {
                node.children.forEach(childId => traverse(childId));
            }
        };

        // Find root and traverse
        const rootId = Object.keys(mapping).find(id => !mapping[id].parent);
        traverse(rootId);

        // Filter out empty messages
        return messages.filter(m => {
            const parts = m.content.parts || [];
            return parts.some(p => {
                if (typeof p === 'string') return p.trim().length > 0;
                return p !== null && p !== undefined;
            }) || m.metadata?.attachments?.length > 0;
        });
    }

    renderMessages(messages, conv) {
        let html = '';

        messages.forEach((msg, index) => {
            const role = msg.role;
            const contentHtml = this.formatContent(msg.content, msg.metadata, conv);

            if (!contentHtml.trim()) return;

            // Check if this is a voice message
            const hasVoice = this.hasVoiceContent(msg.content);

            html += `
                <div class="message ${role}" style="animation-delay: ${index * 0.05}s">
                    <div class="message-header">
                        <span class="message-role ${role}">${this.formatRole(role)}</span>
                        ${hasVoice ? '<span class="voice-indicator">Voice</span>' : ''}
                    </div>
                    <div class="message-content">${contentHtml}</div>
                </div>
            `;
        });

        this.elements.messagesContainer.innerHTML = html;

        // Add image click handlers for lightbox
        this.elements.messagesContainer.querySelectorAll('.message-image').forEach(img => {
            img.addEventListener('click', () => this.openLightbox(img.src));
        });
    }

    hasVoiceContent(content) {
        const parts = content.parts || [];
        return parts.some(part => {
            if (typeof part === 'object' && part) {
                return part.audio_asset_pointer || part.content_type === 'audio';
            }
            return false;
        });
    }

    formatContent(content, metadata, conv) {
        const parts = content.parts || [];
        let html = '';

        // Handle attachments from metadata first
        if (metadata?.attachments?.length > 0) {
            metadata.attachments.forEach(att => {
                html += this.renderAttachment(att);
            });
        }

        // Process content parts
        parts.forEach(part => {
            if (typeof part === 'string') {
                html += this.formatMarkdown(part);
            } else if (part && typeof part === 'object') {
                html += this.renderContentPart(part, conv);
            }
        });

        // Handle code content type
        if (content.content_type === 'code') {
            const text = content.text || '';
            html = `<pre><code>${this.escapeHtml(text)}</code></pre>`;
        }

        // Handle execution output
        if (content.content_type === 'execution_output') {
            const text = content.text || '';
            html = `<pre><code class="output">${this.escapeHtml(text)}</code></pre>`;
        }

        return html;
    }

    renderContentPart(part, conv) {
        // Image content
        if (part.content_type === 'image_asset_pointer' || (part.asset_pointer && part.width && part.height)) {
            const localFile = this.findLocalFile(part.asset_pointer, 'image');
            if (localFile) {
                return `<img class="message-image" src="${localFile}" alt="Attached image" loading="lazy">`;
            }
            return `<div class="attachment-card">
                <div class="attachment-icon image">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="3" y="3" width="18" height="18" rx="2"/>
                        <circle cx="8.5" cy="8.5" r="1.5"/>
                        <path d="M21 15l-5-5L5 21"/>
                    </svg>
                </div>
                <div class="attachment-info">
                    <div class="attachment-name">Image</div>
                    <div class="attachment-meta">${part.width}×${part.height}</div>
                </div>
            </div>`;
        }

        // Audio content
        if (part.audio_asset_pointer || (part.asset_pointer && part.format === 'wav')) {
            const pointer = part.audio_asset_pointer || part.asset_pointer;
            const localFile = this.findLocalAudioFile(pointer, conv.id);
            if (localFile) {
                return `<div class="audio-player">
                    <div class="audio-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
                            <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                            <line x1="12" x2="12" y1="19" y2="22"/>
                        </svg>
                    </div>
                    <audio controls src="${localFile}"></audio>
                </div>`;
            }
            return `<div class="attachment-card">
                <div class="attachment-icon audio">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                    </svg>
                </div>
                <div class="attachment-info">
                    <div class="attachment-name">Voice Message</div>
                    <div class="attachment-meta">Audio</div>
                </div>
            </div>`;
        }

        // Text with direction (voice transcription)
        if (part.content_type === 'text' && part.text) {
            return this.formatMarkdown(part.text);
        }

        return '';
    }

    renderAttachment(att) {
        const mimeType = att.mime_type || att.mimeType || '';
        const name = att.name || 'Attachment';
        const size = att.size ? this.formatFileSize(att.size) : '';

        // Determine type
        let iconClass = '';
        let iconSvg = '';

        if (mimeType.includes('pdf')) {
            iconClass = 'pdf';
            iconSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14,2 14,8 20,8"/>
                <path d="M9 15h6"/>
                <path d="M9 11h6"/>
            </svg>`;
        } else if (mimeType.includes('image')) {
            iconClass = 'image';
            iconSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
            </svg>`;

            // Try to find and display the image
            const localFile = this.findLocalFileById(att.id);
            if (localFile) {
                return `<img class="message-image" src="${localFile}" alt="${this.escapeHtml(name)}" loading="lazy">`;
            }
        } else {
            iconSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14,2 14,8 20,8"/>
            </svg>`;
        }

        return `<div class="attachment-card">
            <div class="attachment-icon ${iconClass}">${iconSvg}</div>
            <div class="attachment-info">
                <div class="attachment-name">${this.escapeHtml(name)}</div>
                <div class="attachment-meta">${size}</div>
            </div>
        </div>`;
    }

    findLocalFile(assetPointer, type) {
        if (!assetPointer) return null;

        // Handle case where assetPointer is an object instead of string
        let pointer = assetPointer;
        if (typeof pointer === 'object') {
            pointer = pointer.asset_pointer || pointer.url || JSON.stringify(pointer);
        }
        if (typeof pointer !== 'string') return null;

        // Extract file ID from sediment:// URL
        // Format: sediment://hash#file_ID#page or sediment://file_ID
        const match = pointer.match(/file_[a-f0-9]+/);
        if (!match) return null;

        const fileId = match[0];
        return this.findLocalFileById(fileId);
    }

    findLocalFileById(fileId) {
        if (!fileId) return null;

        // Check manifest first
        const entry = this.fileIndex.get(fileId);
        if (entry && entry.type === 'image' && entry.files && entry.files.length > 0) {
            return entry.files[0];
        }

        // Fallback to common patterns
        const sanitizedPatterns = [
            `${fileId}-sanitized.jpeg`,
            `${fileId}-sanitized.jpg`,
            `${fileId}-sanitized.png`,
        ];

        return sanitizedPatterns[0];
    }

    findLocalAudioFile(assetPointer, convId) {
        if (!assetPointer) return null;

        // Handle case where assetPointer is an object instead of string
        let pointer = assetPointer;
        if (typeof pointer === 'object') {
            pointer = pointer.asset_pointer || pointer.url || JSON.stringify(pointer);
        }
        if (typeof pointer !== 'string') return null;

        // Extract file ID
        const match = pointer.match(/file_[a-f0-9]+/);
        if (!match) return null;

        const fileId = match[0];

        // Check manifest first
        const entry = this.fileIndex.get(fileId);
        if (entry && entry.type === 'audio' && entry.path) {
            return entry.path;
        }

        // Fallback - won't work without manifest but provides structure
        return null;
    }

    formatFileSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    formatMarkdown(text) {
        if (!text) return '';

        let html = this.escapeHtml(text);

        // Code blocks (must be before inline code)
        html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (match, lang, code) => {
            return `<pre><code class="language-${lang}">${code.trim()}</code></pre>`;
        });

        // Inline code
        html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

        // Bold
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

        // Italic
        html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

        // Headers
        html = html.replace(/^#### (.+)$/gm, '<h4>$1</h4>');
        html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
        html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
        html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');

        // Blockquotes
        html = html.replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>');

        // Horizontal rules
        html = html.replace(/^---$/gm, '<hr>');

        // Unordered lists
        html = html.replace(/^- (.+)$/gm, '<li>$1</li>');
        html = html.replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>');

        // Ordered lists
        html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');

        // Links
        html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

        // Paragraphs
        html = html.split(/\n\n+/).map(para => {
            para = para.trim();
            if (!para) return '';
            if (para.startsWith('<h') || para.startsWith('<pre') || para.startsWith('<ul') ||
                para.startsWith('<ol') || para.startsWith('<blockquote') || para.startsWith('<hr')) {
                return para;
            }
            return `<p>${para.replace(/\n/g, '<br>')}</p>`;
        }).join('\n');

        return html;
    }

    formatRole(role) {
        const labels = {
            user: 'You',
            assistant: 'ChatGPT',
            system: 'System',
            tool: 'Tool'
        };
        return labels[role] || role;
    }

    getFirstUserMessage(conv) {
        const mapping = conv.mapping || {};
        for (const node of Object.values(mapping)) {
            if (node.message?.author?.role === 'user') {
                const parts = node.message.content?.parts || [];
                const text = parts.find(p => typeof p === 'string');
                if (text) return text.substring(0, 150);
            }
        }
        return '';
    }

    countMessages(conv) {
        const mapping = conv.mapping || {};
        let count = 0;
        for (const node of Object.values(mapping)) {
            if (node.message?.author?.role &&
                node.message.content?.parts?.some(p => p && (typeof p !== 'string' || p.trim()))) {
                count++;
            }
        }
        return count;
    }

    updateStats() {
        const total = this.conversations.length;
        const starred = this.conversations.filter(c => c.is_starred).length;
        const projectCount = this.projects.size;

        this.elements.stats.innerHTML = `
            <span>${total} total</span>
            <span>${projectCount} projects</span>
            <span>${starred} starred</span>
        `;
    }

    openLightbox(src) {
        this.elements.lightboxImage.src = src;
        this.elements.lightbox.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }

    closeLightbox() {
        this.elements.lightbox.classList.add('hidden');
        document.body.style.overflow = '';
    }

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    new ChatGPTArchive();
});
