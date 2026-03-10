const API_URL = '/api/v1';

// --- State Management ---
let currentUser = null;

// --- API Functions ---
async function apiRequest(endpoint, method = 'GET', body = null) {
    const options = {
        method,
        headers: { 'Content-Type': 'application/json' },
    };
    if (body) options.body = JSON.stringify(body);
    options.credentials = 'include';

    try {
        const res = await fetch(`${API_URL}${endpoint}`, options);
        // If 401, user is definitely not logged in (handle silently)
        if (res.status === 401) return null;

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'API Error');
        return data;
    } catch (err) {
        console.error("API Call Failed:", err);
        // Only alert if it's NOT a 401 (which we already handled)
        // and it's something the user should know about (like a network failure)
        return null;
    }
}

async function checkAuth() {
    const data = await apiRequest('/auth/user');
    if (data && data.user) {
        currentUser = data.user;
        localStorage.setItem('user', JSON.stringify(data.user));
    } else {
        currentUser = null;
        localStorage.removeItem('user');
    }
    updateNav();
}

function updateNav() {
    const authLink = document.getElementById('auth-link');
    const dashboardLink = document.getElementById('dashboard-link');
    if (currentUser) {
        if (authLink) authLink.style.display = 'none';
        if (dashboardLink) dashboardLink.style.display = 'inline';
    } else {
        if (authLink) authLink.style.display = 'inline';
        if (dashboardLink) dashboardLink.style.display = 'none';
    }
}

const publishedGrid = document.getElementById('published-articles');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const myArticlesList = document.getElementById('my-articles');
const pendingArticlesList = document.getElementById('pending-articles');
const myBookmarksList = document.getElementById('my-bookmarks');
const adminBookmarksList = document.getElementById('admin-bookmarks');

const searchInput = document.getElementById('search-input');
const categoryFilter = document.getElementById('category-filter');

// --- Auth Toggle Logic ---
const loginTab = document.getElementById('login-tab');
const registerTab = document.getElementById('register-tab');
if (loginTab && registerTab) {
    loginTab.onclick = () => {
        loginTab.classList.add('active');
        registerTab.classList.remove('active');
        loginForm.style.display = 'block';
        registerForm.style.display = 'none';
    };
    registerTab.onclick = () => {
        registerTab.classList.add('active');
        loginTab.classList.remove('active');
        loginForm.style.display = 'none';
        registerForm.style.display = 'block';
    };

    document.getElementById('is-admin').onchange = (e) => {
        const adminCodeInput = document.getElementById('admin-code');
        if (adminCodeInput) adminCodeInput.style.display = e.target.checked ? 'block' : 'none';
    };
}

// --- Home Page: Load Published Articles ---
async function loadPublished() {
    if (!publishedGrid) return;

    const query = searchInput ? searchInput.value : '';
    const category = categoryFilter ? categoryFilter.value : 'All';

    const data = await apiRequest(`/articles/published?query=${query}&category=${category}`);

    // Use bookmarks from currently synced user profile
    const bookmarks = currentUser ? (currentUser.bookmarks || []) : [];

    if (data && data.articles) {
        publishedGrid.innerHTML = data.articles.map(art => {
            const isBookmarked = bookmarks.includes(art._id);
            return `
                <div class="card">
                    <span class="category-tag">${art.category}</span>
                    <div style="display: flex; justify-content: space-between; align-items: start;">
                        <h3>${art.title}</h3>
                        ${currentUser ? `
                            <button class="bookmark-btn ${isBookmarked ? 'active' : ''}" onclick="toggleBookmark('${art._id}')">
                                ★
                            </button>
                        ` : ''}
                    </div>
                    <p>${art.content.substring(0, 150)}...</p>
                    <div class="card-footer">
                        <span>By ${art.author.name}</span>
                        <span>${new Date(art.createdAt).toLocaleDateString()}</span>
                    </div>
                </div>
            `;
        }).join('') || '<p>No articles found.</p>';
    }
}

// Search and Filter Listeners
if (searchInput) searchInput.oninput = loadPublished;
if (categoryFilter) categoryFilter.onchange = loadPublished;

async function toggleBookmark(id) {
    const data = await apiRequest(`/auth/bookmarks/${id}`, 'PUT');
    if (data) {
        loadPublished();
        if (window.location.pathname.includes('dashboard.html')) initDashboard();
    }
}

// --- Auth: Login & Register ---
if (loginForm) {
    loginForm.onsubmit = async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        const data = await apiRequest('/auth/login', 'POST', { email, password });
        if (data) {
            localStorage.setItem('user', JSON.stringify(data.user));
            window.location.href = 'dashboard.html';
        }
    };
}

// (Register form logic remains same)
if (registerForm) {
    registerForm.onsubmit = async (e) => {
        e.preventDefault();
        const isAdmin = document.getElementById('is-admin').checked;
        const endpoint = isAdmin ? '/auth/register-admin' : '/auth/register-contributor';
        const body = {
            name: document.getElementById('reg-name').value,
            email: document.getElementById('reg-email').value,
            password: document.getElementById('reg-password').value,
        };
        if (isAdmin) body.adminCode = document.getElementById('admin-code').value;

        const data = await apiRequest(endpoint, 'POST', body);
        if (data) {
            alert('Registration successful! Please login.');
            loginTab.click();
        }
    };
}

// --- Dashboard Logic ---
async function initDashboard() {
    if (!localStorage.getItem('user')) {
        window.location.href = 'auth.html';
        return;
    }
    const userResult = await apiRequest('/auth/user');
    if (!userResult) return;
    const user = userResult.user;
    currentUser = user; // Update local state

    document.getElementById('user-display').innerText = `Hello, ${user.name} (${user.role})`;

    if (user.role === 'admin') {
        document.getElementById('admin-view').style.display = 'block';
        loadPending();
        loadBookmarks('admin-bookmarks');
    } else {
        document.getElementById('contributor-view').style.display = 'block';
        loadMyArticles();
        loadBookmarks('my-bookmarks');
    }
}

async function loadMyArticles() {
    const data = await apiRequest('/articles/my-articles');
    if (data) {
        myArticlesList.innerHTML = data.articles.map(art => `
            <div class="card">
                <span class="category-tag">${art.category}</span>
                <div style="display: flex; justify-content: space-between; align-items: start;">
                    <h3>${art.title}</h3>
                    ${(art.status === 'pending' || art.status === 'rejected') ? `
                        <button class="edit-btn" onclick="openEditModal('${encodeURIComponent(JSON.stringify(art))}')">Edit</button>
                    ` : ''}
                </div>
                <div class="card-footer">
                    <span class="status-badge status-${art.status}">${art.status}</span>
                    <span>${new Date(art.createdAt).toLocaleDateString()}</span>
                </div>
            </div>
        `).join('') || '<p>No submissions found.</p>';
    }
}

async function loadBookmarks(listId) {
    const listElement = document.getElementById(listId);
    if (!listElement) return;
    const data = await apiRequest('/auth/bookmarks');
    if (data) {
        listElement.innerHTML = data.bookmarks.map(art => `
            <div class="card">
                <span class="category-tag">${art.category}</span>
                <div style="display: flex; justify-content: space-between; align-items: start;">
                    <h3>${art.title}</h3>
                    <button class="bookmark-btn active" onclick="toggleBookmark('${art._id}')">★</button>
                </div>
                <div class="card-footer">
                    <span>By ${art.author.name}</span>
                    <span>${new Date(art.createdAt).toLocaleDateString()}</span>
                </div>
            </div>
        `).join('') || '<p>No bookmarks yet.</p>';
    }
}

async function loadPending() {
    const data = await apiRequest('/articles/pending');
    if (data) {
        pendingArticlesList.innerHTML = data.articles.map(art => `
            <div class="card">
                <span class="category-tag">${art.category}</span>
                <h3>${art.title}</h3>
                <p>${art.content}</p>
                <div class="card-footer">
                    <span>By ${art.author.name}</span>
                    <div class="actions">
                        <button onclick="updateStatus('${art._id}', 'approve')" class="status-badge status-approved">Approve</button>
                        <button onclick="updateStatus('${art._id}', 'reject')" class="status-badge status-rejected">Reject</button>
                    </div>
                </div>
            </div>
        `).join('') || '<p>No pending reviews.</p>';
    }
}

async function updateStatus(id, action) {
    const data = await apiRequest(`/articles/${id}/${action}`, 'PUT');
    if (data) loadPending();
}

// --- Article Modal (Create/Edit) ---
const newArticleBtn = document.getElementById('new-article-btn');
const modal = document.getElementById('article-form-modal');
if (newArticleBtn) {
    newArticleBtn.onclick = () => {
        document.getElementById('modal-title').innerText = 'New Submission';
        document.getElementById('edit-article-id').value = '';
        document.getElementById('article-form').reset();
        modal.style.display = 'flex';
    };
    document.getElementById('close-modal').onclick = () => modal.style.display = 'none';

    document.getElementById('article-form').onsubmit = async (e) => {
        e.preventDefault();
        const articleId = document.getElementById('edit-article-id').value;
        const body = {
            title: document.getElementById('article-title').value,
            content: document.getElementById('article-content').value,
            category: document.getElementById('article-category').value
        };

        const endpoint = articleId ? `/articles/${articleId}` : '/articles';
        const method = articleId ? 'PUT' : 'POST';

        const data = await apiRequest(endpoint, method, body);
        if (data) {
            modal.style.display = 'none';
            loadMyArticles();
        }
    };
}

window.openEditModal = (articleData) => {
    const art = JSON.parse(decodeURIComponent(articleData));
    document.getElementById('modal-title').innerText = 'Edit Article';
    document.getElementById('edit-article-id').value = art._id;
    document.getElementById('article-title').value = art.title;
    document.getElementById('article-content').value = art.content;
    document.getElementById('article-category').value = art.category;
    modal.style.display = 'flex';
};

// --- Global Init ---
if (document.getElementById('logout-btn')) {
    document.getElementById('logout-btn').onclick = async () => {
        await apiRequest('/auth/logout', 'POST');
        localStorage.removeItem('user');
        window.location.href = 'index.html';
    };
}

// Main Initialization
async function init() {
    await checkAuth();

    const path = window.location.pathname;
    if (path.includes('dashboard.html')) {
        initDashboard();
    } else {
        loadPublished();
    }
}

init();

