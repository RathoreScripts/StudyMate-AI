import { auth, db } from './auth.js';
import { 
    collection, 
    query, 
    where, 
    getDocs, 
    addDoc, 
    updateDoc,
    doc,
    getDoc,
    serverTimestamp,
    setDoc
} from "https://www.gstatic.com/firebasejs/11.5.0/firebase-firestore.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-auth.js";

// Initialize dashboard data
let userData = {
    studyTime: 0,
    completedTasks: 0,
    streak: 0,
    achievements: []
};

// Update stats in real-time
function updateStats() {
    document.querySelector('.stat-card:nth-child(1) p').textContent = `${Math.floor(userData.studyTime / 60)}h ${userData.studyTime % 60}m today`;
    document.querySelector('.stat-card:nth-child(2) p').textContent = `${userData.completedTasks}/6 tasks`;
    document.querySelector('.stat-card:nth-child(3) p').textContent = `${userData.streak} days`;
    document.querySelector('.stat-card:nth-child(4) p').textContent = `${userData.achievements.length} new`;
}

// Load user's study schedule
async function loadSchedule() {
    const user = auth.currentUser;
    if (!user) return;

    const scheduleRef = collection(db, 'schedules');
    const q = query(scheduleRef, where('userId', '==', user.uid));
    const querySnapshot = await getDocs(q);

    const scheduleList = document.querySelector('.schedule-list');
    scheduleList.innerHTML = '';

    querySnapshot.forEach((doc) => {
        const schedule = doc.data();
        const scheduleItem = document.createElement('div');
        scheduleItem.className = 'schedule-item';
        scheduleItem.dataset.taskId = doc.id; // Add task ID to the element
        scheduleItem.innerHTML = `
            <div class="time">${schedule.time}</div>
            <div class="task">
                <h3>${schedule.title}</h3>
                <p>${schedule.description}</p>
            </div>
            <div class="status ${schedule.status}">
                <i class="fas fa-${getStatusIcon(schedule.status)}"></i>
            </div>
        `;
        scheduleList.appendChild(scheduleItem);
    });
}

function getStatusIcon(status) {
    switch(status) {
        case 'completed': return 'check';
        case 'in-progress': return 'spinner';
        default: return 'clock';
    }
}

// Handle study time tracking
let studyTimer;
let isStudying = false;

function startStudyTimer() {
    if (!isStudying) {
        isStudying = true;
        studyTimer = setInterval(() => {
            userData.studyTime++;
            updateStats();
        }, 60000); // Update every minute
    }
}

function stopStudyTimer() {
    if (isStudying) {
        isStudying = false;
        clearInterval(studyTimer);
    }
}

// Handle task completion
async function completeTask(taskId) {
    const user = auth.currentUser;
    if (!user) return;

    const taskRef = doc(db, 'tasks', taskId);
    await updateDoc(taskRef, {
        status: 'completed',
        completedAt: serverTimestamp()
    });

    userData.completedTasks++;
    updateStats();
}

// Handle logout
async function handleLogout() {
    try {
        const loadingOverlay = document.getElementById('loading-overlay');
        loadingOverlay.classList.remove('hidden');
        
        // Stop the study timer if it's running
        stopStudyTimer();
        
        // Sign out from Firebase
        await signOut(auth);
        
        // Redirect to index page
        window.location.href = '../index.html';
    } catch (error) {
        console.error('Logout error:', error);
        alert('Error signing out. Please try again.');
        loadingOverlay.classList.add('hidden');
    }
}

// Initialize dashboard
async function initDashboard(user) {
    if (!user) {
        window.location.href = 'signin.html';
        return;
    }

    // Update welcome message
    const welcomeName = document.getElementById('welcome-name');
    const userEmail = document.getElementById('user-email');
    if (welcomeName && userEmail) {
        welcomeName.textContent = user.displayName || user.email.split('@')[0];
        userEmail.textContent = user.email;
    }

    // Load user data
    const userRef = doc(db, 'users', user.uid);
    const userDoc = await getDoc(userRef);
    if (userDoc.exists()) {
        userData = userDoc.data();
        updateStats();
    } else {
        // Create new user document if it doesn't exist
        await setDoc(userRef, {
            studyTime: 0,
            completedTasks: 0,
            streak: 0,
            achievements: [],
            email: user.email,
            createdAt: serverTimestamp()
        });
    }

    // Load schedule
    await loadSchedule();

    // Add event listeners
    document.querySelectorAll('.schedule-item').forEach(item => {
        item.addEventListener('click', () => {
            const taskId = item.dataset.taskId;
            completeTask(taskId);
        });
    });

    // Add logout event listeners
    const logoutBtn = document.getElementById('logout-btn');
    const logoutLink = document.getElementById('logout');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }
    if (logoutLink) {
        logoutLink.addEventListener('click', (e) => {
            e.preventDefault();
            handleLogout();
        });
    }

    // Start study timer when user is active
    document.addEventListener('mousemove', startStudyTimer);
    document.addEventListener('keypress', startStudyTimer);
    
    // Stop timer when user is inactive
    let inactivityTimer;
    function resetInactivityTimer() {
        clearTimeout(inactivityTimer);
        inactivityTimer = setTimeout(stopStudyTimer, 300000); // 5 minutes
    }
    document.addEventListener('mousemove', resetInactivityTimer);
    document.addEventListener('keypress', resetInactivityTimer);

    // Hide loading overlay
    const loadingOverlay = document.getElementById('loading-overlay');
    if (loadingOverlay) {
        loadingOverlay.classList.add('hidden');
    }
}

// Listen for auth state changes
onAuthStateChanged(auth, (user) => {
    if (user) {
        initDashboard(user);
    } else {
        window.location.href = 'signin.html';
    }
}); 