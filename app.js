// ===== LUAQUEST APP.JS - VERSION 2.1 (FIXED) =====
console.log('🚀 APP.JS VERSION 2.1 LOADED - ' + new Date().toISOString());

// ===== SYSTEM DATA =====
let playerData = {
    gems: 0,
    streak: 0,
    lastActivityDate: null,
    isPremium: false,
    subscriptionStartDate: null,
    subscriptionEndDate: null,
    subscriptionCancelled: false, // New field
    currentChapter: null,
    currentLesson: null,
    currentStep: 0,
    completedLessons: {},
    billingPeriod: 'monthly',
    language: 'en' // 'fr' or 'en'
};

// ===== NAVIGATION =====
let currentPage = 'home';

window.navigateTo = function(page, event) {
    if (event) {
        event.preventDefault();
    }
    
    currentPage = page;
    
    // Get all main pages
    const homePageContent = document.getElementById('homePageContent');
    const homePage = document.getElementById('homePage');
    const aboutPageContent = document.getElementById('aboutPageContent');
    const lessonScreen = document.getElementById('lessonScreen');
    const chapterDetailPage = document.getElementById('chapterDetailPage');
    const settingsPage = document.getElementById('settingsPage');
    const faqPage = document.getElementById('faqPage');
    const adminPage = document.getElementById('adminPage');
    
    const pagesToHide = [homePageContent, homePage, aboutPageContent, lessonScreen, chapterDetailPage, settingsPage, faqPage, adminPage];
    
    // Hide all pages immediately
    pagesToHide.forEach(p => {
        if (p) {
            p.style.display = 'none';
            p.classList.remove('fade-in-up');
        }
    });
    
    // Update nav links
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });
    
    // Show requested page and fade in from bottom
    if (page === 'home') {
        if (homePageContent) {
            homePageContent.style.display = 'block';
            // Force reflow to ensure fade-in animation triggers
            homePageContent.offsetHeight;
            homePageContent.classList.add('fade-in-up');
        }
        document.querySelectorAll('.nav-link')[0].classList.add('active');
    } else if (page === 'playground') {
        // Reset playground to selection screen
        backToPlaygroundSelection();
        
        if (homePage) {
            homePage.style.display = 'block';
            // Force reflow to ensure fade-in animation triggers
            homePage.offsetHeight;
            homePage.classList.add('fade-in-up');
        }
        loadChapters(); // Ensure chapters are loaded
        document.querySelectorAll('.nav-link')[1].classList.add('active');
    } else if (page === 'about') {
        if (aboutPageContent) {
            aboutPageContent.style.display = 'block';
            // Force reflow to ensure fade-in animation triggers
            aboutPageContent.offsetHeight;
            aboutPageContent.classList.add('fade-in-up');
        }
        document.querySelectorAll('.nav-link')[2].classList.add('active');
    }
};

// Helper to run code when DOM is ready
function runWhenReady(callback) {
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
        setTimeout(callback, 1);
    } else {
        document.addEventListener('DOMContentLoaded', callback);
    }
}

// Attach DOM event listeners as soon as app.js loads
runWhenReady(function() {
    const profilePic = document.querySelector('.profile-pic');
    if (profilePic) {
        profilePic.onclick = toggleProfileMenu;
    }
    
    // Set default page to home when app loads with fade-in animation
    const navLinks = document.querySelectorAll('.nav-link');
    if (navLinks.length > 0) {
        // Mark home as active by default
        navLinks.forEach(link => link.classList.remove('active'));
        navLinks[0].classList.add('active');
        
        // Show home page with fade-in animation
        const homePageContent = document.getElementById('homePageContent');
        if (homePageContent) {
            homePageContent.style.display = 'block';
            // Force reflow to ensure fade-in animation triggers
            homePageContent.offsetHeight;
            homePageContent.classList.add('fade-in-up');
        }
    }
});

// Add emojis to menu items
window.addEventListener('load', function() {
    // Settings
    const settingsLinks = Array.from(document.querySelectorAll('a.dropdown-item')).filter(a => a.textContent.includes('Settings'));
    if (settingsLinks[0]) settingsLinks[0].innerHTML = '⚙️ Settings';
    
    // FAQ
    const faqLinks = Array.from(document.querySelectorAll('a.dropdown-item')).filter(a => a.textContent.includes('FAQ'));
    if (faqLinks[0]) faqLinks[0].innerHTML = '❓ FAQ';
    
    // Logout
    const logoutLinks = Array.from(document.querySelectorAll('a.dropdown-item')).filter(a => a.textContent.includes('Logout'));
    if (logoutLinks[0]) logoutLinks[0].innerHTML = '🚪 Logout';
    
    // Admin
    const adminLinks = Array.from(document.querySelectorAll('a.dropdown-item')).filter(a => a.textContent.includes('Admin'));
    if (adminLinks[0]) adminLinks[0].innerHTML = '📊 Admin';
});

// Fonction pour détecter le retour du portail Stripe et rafraîchir les données
function checkReturnFromStripePortal() {
    console.log('🔍 [checkReturnFromStripePortal] Vérification des paramètres URL');
    const urlParams = new URLSearchParams(window.location.search);
    console.log('📍 URL params:', Array.from(urlParams.entries()));
    
    // Si on revient du portail Stripe
    if (urlParams.has('session_id') || urlParams.has('from_portal') || urlParams.has('cancelled')) {
        console.log('✅ [checkReturnFromStripePortal] RETOUR STRIPE DÉTECTÉ!');
        console.log('   - session_id:', urlParams.get('session_id'));
        console.log('   - from_portal:', urlParams.get('from_portal'));
        console.log('   - cancelled:', urlParams.get('cancelled'));
        
        if (urlParams.has('session_id')) {
            console.log('💳 Paiement complété - Vérification du statut premium...');
            
            // Attendre que le webhook soit traité (3-5 secondes généralement)
            setTimeout(async () => {
                try {
                    console.log('⏳ Vérification du status premium dans Firestore...');
                    const user = firebase.auth().currentUser;
                    console.log('👤 User actuel:', user ? user.email : 'AUCUN');
                    
                    if (user) {
                        console.log('🔄 [checkReturnFromStripePortal] Rechargement des données Firestore pour:', user.uid);
                        const userDoc = await firebase.firestore().collection('users').doc(user.uid).get();
                        
                        if (userDoc.exists) {
                            const userData = userDoc.data();
                            console.log('📥 [checkReturnFromStripePortal] Données Firestore chargées:', {
                                isPremium: userData.isPremium,
                                subscriptionCancelled: userData.subscriptionCancelled,
                                subscriptionEndDate: userData.subscriptionEndDate,
                                stripeSubscriptionId: userData.stripeSubscriptionId
                            });
                            
                            if (userData.isPremium) {
                                console.log('✅✅✅ PREMIUM ACTIVÉ! 🎉');
                            } else {
                                console.warn('⚠️ Premium pas trouvé dans Firestore - le webhook n\'a peut-être pas été traité');
                            }
                            
                            playerData.isPremium = typeof userData.isPremium === 'boolean' ? userData.isPremium : false;
                            playerData.subscriptionCancelled = typeof userData.subscriptionCancelled === 'boolean' ? userData.subscriptionCancelled : false;
                            playerData.subscriptionEndDate = userData.subscriptionEndDate || null;
                            
                            console.log('💾 [checkReturnFromStripePortal] playerData mis à jour:', {
                                isPremium: playerData.isPremium,
                                subscriptionCancelled: playerData.subscriptionCancelled
                            });
                            
                            saveProgress();
                            console.log('✅ Progress sauvegardé');
                            
                            // Mettre à jour l'affichage si on est sur Settings
                            if (document.getElementById('settingsPage') && document.getElementById('settingsPage').style.display === 'block') {
                                console.log('🎨 Mise à jour de l\'UI Settings...');
                                updateSubscriptionUIv2(userData);
                            } else {
                                console.log('ℹ️ settingsPage n\'est pas visible actuellement');
                            }
                            
                            window.history.replaceState({}, document.title, window.location.pathname);
                            console.log('🧹 URL nettoyée');
                        } else {
                            console.warn('⚠️ [checkReturnFromStripePortal] Document utilisateur non trouvé!');
                        }
                    } else {
                        console.warn('⚠️ [checkReturnFromStripePortal] Pas d\'utilisateur connecté');
                    }
                } catch (error) {
                    console.error('❌ [checkReturnFromStripePortal] Erreur:', error);
                    console.error('   Stack:', error.stack);
                }
            }, 4000); // Attendre 4 secondes que le webhook soit traité
        }
    } else {
        console.log('ℹ️ [checkReturnFromStripePortal] Pas de paramètres Stripe détectés');
    }
}

// ===== SYSTÈME DE SAUVEGARDE =====
function saveProgress() {
    const saveData = {
        gems: playerData.gems,
        streak: playerData.streak,
        lastActivityDate: playerData.lastActivityDate,
        isPremium: playerData.isPremium,
        subscriptionStartDate: playerData.subscriptionStartDate,
        subscriptionEndDate: playerData.subscriptionEndDate,
        subscriptionCancelled: playerData.subscriptionCancelled,
        completedLessons: playerData.completedLessons,
        billingPeriod: playerData.billingPeriod,
        language: playerData.language
    };
    localStorage.setItem('luaquestProgress', JSON.stringify(saveData));
    
    // Also save to Firestore
    if (typeof window.saveProgressToFirestore === 'function') {
        window.saveProgressToFirestore();
    }
}

// Vérifier le retour du portail Stripe au chargement
window.addEventListener('load', function() {
    checkReturnFromStripePortal();
});

function loadProgress() {
    const saved = localStorage.getItem('luaquestProgress');
    if (saved) {
        try {
            const saveData = JSON.parse(saved);
            playerData.gems = saveData.gems || 0;
            playerData.streak = saveData.streak || 0;
            playerData.lastActivityDate = saveData.lastActivityDate || null;
            playerData.isPremium = typeof saveData.isPremium === 'boolean' ? saveData.isPremium : false;
            playerData.subscriptionStartDate = saveData.subscriptionStartDate || null;
            playerData.subscriptionEndDate = saveData.subscriptionEndDate || null;
            // CRITICAL: Preserve boolean value from localStorage
            playerData.subscriptionCancelled = typeof saveData.subscriptionCancelled === 'boolean' ? saveData.subscriptionCancelled : false;
            playerData.completedLessons = saveData.completedLessons || {};
            playerData.billingPeriod = saveData.billingPeriod || 'monthly';
            playerData.language = saveData.language || 'en';
            console.log('📂 [loadProgress] subscriptionCancelled from localStorage:', playerData.subscriptionCancelled);
        } catch (e) {
            console.error('Error loading progress:', e);
        }
    }
}

// ===== SYSTÈME DE STREAK =====
function updateDailyStreak() {
    const today = new Date().toDateString(); // Format: "Tue Nov 12 2025"
    
    if (!playerData.lastActivityDate) {
        // Première fois - démarrer le streak à 1
        playerData.streak = 1;
        playerData.lastActivityDate = today;
        saveProgress();
        updateUI();
        return;
    }
    
    const lastDate = new Date(playerData.lastActivityDate);
    const currentDate = new Date();
    
    // Calculer la différence en jours
    const diffTime = currentDate.setHours(0,0,0,0) - lastDate.setHours(0,0,0,0);
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
        // Même jour - ne rien faire, le streak reste le même
        return;
    } else if (diffDays === 1) {
        // Jour suivant - incrémenter le streak
        playerData.streak++;
        playerData.lastActivityDate = today;
        saveProgress();
        updateUI();
    } else {
        // Plus d'un jour écoulé - réinitialiser le streak
        playerData.streak = 1;
        playerData.lastActivityDate = today;
        saveProgress();
        updateUI();
    }
}

function checkStreakOnLogin() {
    if (!playerData.lastActivityDate) {
        // Pas d'activité précédente
        updateUI();
        return;
    }
    
    const lastDate = new Date(playerData.lastActivityDate);
    const currentDate = new Date();
    
    // Calculer la différence en jours
    const diffTime = currentDate.setHours(0,0,0,0) - lastDate.setHours(0,0,0,0);
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays > 1) {
        // Plus d'un jour écoulé - streak perdu
        playerData.streak = 0;
        playerData.lastActivityDate = null;
        saveProgress();
    }
    
    updateUI();
}

// ===== TRADUCTIONS =====
const translations = {
    fr: {
        welcome: "Bienvenue dans LuaQuest !",
        careerPaths: "Career Paths",
        earnCertificate: "Earn a professional certificate",
        lessons: "lessons",
        upgradeNow: "Upgrade now",
        logout: "Log out",
        settings: "Settings",
        faq: "FAQ",
        continue: "Continue",
        lessonCompleted: "Leçon terminée ! 🎉",
        soonAvailable: "Ce module sera bientôt disponible !"
    },
    en: {
        welcome: "Welcome to LuaQuest!",
        careerPaths: "Career Paths",
        earnCertificate: "Earn a professional certificate",
        lessons: "lessons",
        upgradeNow: "Upgrade now",
        logout: "Log out",
        settings: "Settings",
        faq: "FAQ",
        continue: "Continue",
        lessonCompleted: "Lesson completed! 🎉",
        soonAvailable: "This module will be available soon!"
    }
};

function t(key) {
    return translations[playerData.language][key] || key;
}

// ===== BASE DE DONNÉES CURRICULUM COMPLET =====

// ===== GESTION LOGIN =====
// ===== GESTION LOGIN =====
// Removed old demo handleLogin function - use the one from firebase-auth.js instead

function socialLogin() {
    // For demo purposes, create a quick social login
    const mockUser = {
        id: Date.now().toString(),
        name: 'Demo User',
        email: 'demo@google.com',
        provider: 'google',
        isPremium: false,
        streak: 0,
        xp: 0,
        completedLessons: {}
    };
    
    localStorage.setItem('luaquest_current_user', JSON.stringify(mockUser));
    playerData.isPremium = mockUser.isPremium;
    playerData.completedLessons = mockUser.completedLessons;
    playerData.streak = mockUser.streak;
    playerData.xp = mockUser.xp;
    
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    loadChapters();
    showMessage('✅ Welcome to LuaQuest!');
}

// ===== SIGN UP SYSTEM =====
function showSignupScreen() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('signupScreen').style.display = 'flex';
    document.getElementById('forgotPasswordScreen').style.display = 'none';
    document.getElementById('verifyCodeScreen').style.display = 'none';
    document.getElementById('newPasswordScreen').style.display = 'none';
}

function showLoginScreen() {
    document.getElementById('signupScreen').style.display = 'none';
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('forgotPasswordScreen').style.display = 'none';
    document.getElementById('verifyCodeScreen').style.display = 'none';
    document.getElementById('newPasswordScreen').style.display = 'none';
}

function showForgotPasswordScreen() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('signupScreen').style.display = 'none';
    document.getElementById('forgotPasswordScreen').style.display = 'flex';
    document.getElementById('verifyCodeScreen').style.display = 'none';
    document.getElementById('newPasswordScreen').style.display = 'none';
}

// ===== PASSWORD RESET FUNCTIONS =====
// These functions are called from firebase-auth.js
// They will be overridden by firebase-auth.js when it loads
window.sendResetCode = function(event, isResend) {
    console.log('sendResetCode called - waiting for firebase-auth.js to load');
};

window.verifyResetCode = function(event) {
    console.log('verifyResetCode called - waiting for firebase-auth.js to load');
};

window.resetPassword = function(event) {
    console.log('resetPassword called - waiting for firebase-auth.js to load');
};

// ===== GESTION SIGNUP =====
function handleSignup(e) {
    e.preventDefault();
    
    const name = document.getElementById('signupName').value;
    const email = document.getElementById('signupEmail').value;
    const password = document.getElementById('signupPassword').value;
    const confirmPassword = document.getElementById('signupConfirmPassword').value;
    const agreeTerms = document.getElementById('agreeTerms').checked;
    
    // Validate passwords match
    if (password !== confirmPassword) {
        showMessage('❌ Passwords do not match!');
        return;
    }
    
    // Validate terms agreement
    if (!agreeTerms) {
        showMessage('❌ You must agree to the Terms of Service');
        return;
    }
    
    // Simple signup - just reset progress
    playerData.isPremium = false;
    playerData.completedLessons = {};
    saveProgress();
    
    // Hide signup screen and show main app
    document.getElementById('signupScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    
    loadChapters();
    
    // Update upgrade button visibility
    updateUpgradeButton();
    
    showMessage(`🎉 Welcome to LuaQuest, ${name}! Your account has been created.`);
}

function socialSignup(provider) {
    // Simulate social signup
    const mockName = provider === 'google' ? 'Google User' : 'Social User';
    const mockEmail = `user@${provider}.com`;
    
    const newUser = {
        id: Date.now().toString(),
        name: mockName,
        email: mockEmail,
        provider: provider,
        createdAt: new Date().toISOString(),
        isPremium: false,
        newsletter: false,
        streak: 0,
        xp: 0,
        completedLessons: {}
    };
    
    // Save user
    const existingUsers = JSON.parse(localStorage.getItem('luaquest_users') || '[]');
    existingUsers.push(newUser);
    localStorage.setItem('luaquest_users', JSON.stringify(existingUsers));
    localStorage.setItem('luaquest_current_user', JSON.stringify(newUser));
    
    // Update player data
    playerData.isPremium = newUser.isPremium;
    playerData.completedLessons = newUser.completedLessons;
    playerData.streak = newUser.streak;
    playerData.xp = newUser.xp;
    
    // Show main app
    document.getElementById('signupScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    
    loadChapters();
    
    // Update upgrade button visibility
    updateUpgradeButton();
    
    showMessage(`🎉 Welcome to LuaQuest, ${mockName}!`);
}

// Password strength checker
runWhenReady(function() {
    const passwordInput = document.getElementById('signupPassword');
    if (passwordInput) {
        passwordInput.addEventListener('input', function() {
            const password = this.value;
            const strengthBar = document.getElementById('passwordStrength');
            
            if (!password) {
                strengthBar.className = 'password-strength';
                return;
            }
            
            let strength = 0;
            
            // Length check
            if (password.length >= 8) strength++;
            if (password.length >= 12) strength++;
            
            // Character variety
            if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength++;
            if (/[0-9]/.test(password)) strength++;
            if (/[^a-zA-Z0-9]/.test(password)) strength++;
            
            // Update strength bar
            if (strength <= 2) {
                strengthBar.className = 'password-strength weak';
            } else if (strength <= 4) {
                strengthBar.className = 'password-strength medium';
            } else {
                strengthBar.className = 'password-strength strong';
            }
        });
    }
    
    // Initialize mascotte eye tracking
    initMascotteEyes();
    
    // Initialize mascotte messages
    initMascotteMessages();
    
    // Initialize mascotte entrance animation
    initMascotteEntrance();
});

// ===== MASCOTTE ENTRANCE ANIMATION =====
function initMascotteEntrance() {
    const corner = document.querySelector('.mascotte-corner');
    if (!corner) return;
    
    // Add entering class to trigger animation
    corner.classList.add('entering');
    
    // Remove the class after animation completes so it doesn't replay
    setTimeout(() => {
        corner.classList.remove('entering');
    }, 800);
}

// ===== MASCOTTE MESSAGES SYSTEM =====
const mascotteMessages = [
    "Welcome to LuaQuest!",
    "Ready to start your journey?",
    "Learn Lua for Roblox",
    "Let's code together!",
    "Unlock your potential",
    "Master the fundamentals",
    "Build amazing games!",
    "Your adventure awaits",
    "Code with confidence",
    "Join the quest!"
];

let currentMessageIndex = 0;

function initMascotteMessages() {
    const bubble = document.getElementById('mascotteBubble');
    const bubbleContent = document.getElementById('mascotteBubbleContent');
    
    if (!bubble || !bubbleContent) return;
    
    // Display first message immediately
    displayNextMessage();
    
    // Then show new message every 10 seconds (includes fade transitions)
    setInterval(displayNextMessage, 10000);
}

function displayNextMessage() {
    const bubbleContent = document.getElementById('mascotteBubbleContent');
    const bubble = document.getElementById('mascotteBubble');
    
    if (!bubbleContent || !bubble) return;
    
    // Start fade out
    bubbleContent.style.opacity = '0';
    bubbleContent.style.transition = 'opacity 0.5s ease-out';
    
    // Change text after fade out completes
    setTimeout(() => {
        const message = mascotteMessages[currentMessageIndex];
        currentMessageIndex = (currentMessageIndex + 1) % mascotteMessages.length;
        
        bubbleContent.textContent = message;
        bubbleContent.style.opacity = '1';
        bubbleContent.style.transition = 'opacity 0.5s ease-in';
    }, 500);
}

// ===== MASCOTTE EYES TRACKING =====
function initMascotteEyes() {
    const face = document.getElementById('mascotteFace');
    const eyeLeft = document.getElementById('eyeLeft');
    const eyeRight = document.getElementById('eyeRight');
    
    if (!face || !eyeLeft || !eyeRight) return;
    
    document.addEventListener('mousemove', function(e) {
        const faceRect = face.getBoundingClientRect();
        const faceCenterX = faceRect.left + faceRect.width / 2;
        const faceCenterY = faceRect.top + faceRect.height / 2;
        
        const mouseX = e.clientX;
        const mouseY = e.clientY;
        
        // Calculate angle from face center to mouse
        const angle = Math.atan2(mouseY - faceCenterY, mouseX - faceCenterX);
        
        // Distance from eye center to pupil (about 8px from center of 30px eye)
        const pupilDistance = 8;
        
        const pupils = document.querySelectorAll('.mascotte-pupil:not(.sad-mascotte-face .mascotte-pupil)');
        pupils.forEach(pupil => {
            const pupilX = pupilDistance * Math.cos(angle);
            const pupilY = pupilDistance * Math.sin(angle);
            pupil.style.transform = `translate(${pupilX}px, ${pupilY}px)`;
        });
    });
}

// ===== MASCOTTE CLICK - ANGRY STATE =====
function mascotteClick() {
    const face = document.getElementById('mascotteFace');
    if (!face) return;
    
    // Check if already in angry state
    if (face.classList.contains('angry')) {
        return;
    }
    
    // Add angry class (turns red, fronces les sourcils, intensifie VFX)
    face.classList.add('angry');
    
    // Reset after 1.5 seconds
    setTimeout(() => {
        face.classList.remove('angry');
    }, 1500);
}

// ===== MESSAGERIE =====
function showMessage(msg) {
    const box = document.getElementById('messageBox');
    box.textContent = msg;
    box.style.display = 'block';
    box.style.opacity = '1';
    
    // Commence à fade out après 1 seconde
    setTimeout(() => {
        box.style.transition = 'opacity 0.5s ease-out';
        box.style.opacity = '0';
        
        // Cache complètement après le fade out
        setTimeout(() => {
            box.style.display = 'none';
        }, 500);
    }, 1000);
}

// ===== MISE À JOUR UI =====
function updateUI() {
    // Streak counter removed - function kept for compatibility
    const streakElement = document.getElementById('streak');
    if (streakElement) {
        streakElement.textContent = playerData.streak;
    }
    // Note: loadProfileInfo() is called via firebase-auth.js when user logs in
}

// ===== PROGRESSION =====
function gainXP(amount, bonus = false) {
    // Fonction conservée pour compatibilité mais ne fait plus rien
    saveProgress(); // Sauvegarder après gain XP
}

// ===== LANGUE =====
function toggleLanguage() {
    playerData.language = playerData.language === 'fr' ? 'en' : 'fr';
    document.getElementById('languageFlag').textContent = playerData.language === 'fr' ? '🇫🇷' : '🇬🇧';
    showMessage(playerData.language === 'fr' ? 'Langue: Français' : 'Language: English');
}

// ===== PROFIL =====
function toggleProfileMenu() {
    const dropdown = document.getElementById('profileDropdown');
    dropdown.classList.toggle('show');
}

document.addEventListener('click', function(e) {
    const profileMenu = document.querySelector('.profile-menu');
    const dropdown = document.getElementById('profileDropdown');
    if (!profileMenu.contains(e.target)) {
        dropdown.classList.remove('show');
    }
});

function logout() {
    if(confirm('Voulez-vous vraiment vous déconnecter ?')) {
        // Sauvegarder la progression avant de se déconnecter
        saveProgress();
        
        // Fermer le menu déroulant
        const dropdown = document.getElementById('profileDropdown');
        if (dropdown) {
            dropdown.classList.remove('show');
        }
        
        // Masquer l'application et afficher l'écran de connexion
        document.getElementById('mainApp').style.display = 'none';
        document.getElementById('loginScreen').style.display = 'flex';
        
        showMessage('À bientôt !');
    }
}

// ===== NAVIGATION =====
function closeAllPages() {
    // Close ALL pages - safely check for existence
    const elementsToHide = [
        'homePageContent', 'homePage', 'chapterDetailPage', 'lessonScreen',
        'settingsPage', 'faqPage', 'adminPage', 'pricingPage'
    ];
    
    elementsToHide.forEach(id => {
        const element = document.getElementById(id);
        if (element) element.style.display = 'none';
    });
}

// Close overlay pages and return to home
function closeOverlayPages() {
    const overlayPages = ['settingsPage', 'faqPage', 'adminPage', 'pricingPage'];
    overlayPages.forEach(id => {
        const element = document.getElementById(id);
        if (element) element.style.display = 'none';
    });
    
    const homePage = document.getElementById('homePage');
    if (homePage) homePage.style.display = 'block';
}

function goToHome() {
    navigateTo('home');
}

function openSettings() {
    closeAllPages();
    const settingsPage = document.getElementById('settingsPage');
    if (settingsPage) settingsPage.style.display = 'block';
    
    const profileDropdown = document.getElementById('profileDropdown');
    if (profileDropdown) profileDropdown.classList.remove('show');
    
    // Make sure the modal is closed when opening settings
    const modal = document.getElementById('profilePictureModal');
    if (modal) modal.style.display = 'none';
    
    // Force reload subscription info from Firestore
    loadSettingsFromFirestore();
    loadProfileInfo();
}

async function loadSettingsFromFirestore() {
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            showBasicPlan();
            return;
        }
        
        const userDoc = await firebase.firestore().collection('users').doc(user.uid).get();
        
        if (!userDoc.exists) {
            showBasicPlan();
            return;
        }
        
        const userData = userDoc.data();
        console.log('📄 [loadSettingsFromFirestore] Loaded user data - isPremium:', userData.isPremium, 'subscriptionCancelled:', userData.subscriptionCancelled);
        
        // Update playerData - use typeof check to preserve boolean values correctly
        playerData.isPremium = typeof userData.isPremium === 'boolean' ? userData.isPremium : false;
        playerData.subscriptionCancelled = typeof userData.subscriptionCancelled === 'boolean' ? userData.subscriptionCancelled : false;
        playerData.subscriptionEndDate = userData.subscriptionEndDate || null;
        
        // Load profile picture - prioritize URL over emoji
        if (userData.profilePictureUrl) {
            updateProfileDisplay(userData.profilePictureUrl);
        } else if (userData.profilePicture) {
            updateProfileDisplay(userData.profilePicture);
        }
        
        // Now update UI after profile is loaded
        await new Promise(resolve => setTimeout(resolve, 10));
        updateSubscriptionUIv2(userData);
    } catch (error) {
        console.error('❌ [loadSettingsFromFirestore] Error:', error);
        showBasicPlan();
    }
}

function loadProfilePicture(picture) {
    // Update profile preview
    const preview = document.getElementById('profilePicPreview');
    const profilePic = document.querySelector('.profile-pic');
    const input = document.getElementById('profilePicInput');
    
    if (preview) preview.textContent = picture;
    if (profilePic) profilePic.textContent = picture;
    if (input) input.value = picture;
}

async function updateProfilePicture() {
    const input = document.getElementById('profilePicInput');
    const newPicture = input.value.trim();
    
    if (!newPicture) {
        alert('Please enter an emoji or image URL');
        return;
    }
    
    const user = firebase.auth().currentUser;
    if (!user) {
        alert('No user logged in');
        return;
    }
    
    try {
        // Update Firestore
        await firebase.firestore().collection('users').doc(user.uid).update({
            profilePicture: newPicture
        });
        
        // Update UI immediately
        loadProfilePicture(newPicture);
        
        console.log('✅ Profile picture updated:', newPicture);
        showMessage('Profile picture updated!');
    } catch (error) {
        console.error('❌ Error updating profile picture:', error);
        alert('Failed to update profile picture');
    }
}

function showBasicPlan() {
    const planName = document.getElementById('subscriptionPlanName');
    const status = document.getElementById('subscriptionStatus');
    const details = document.getElementById('subscriptionDetails');
    const renewalLabel = document.getElementById('renewalLabel');
    const renewalDate = document.getElementById('renewalDate');
    const cancelBtn = document.getElementById('cancelSubBtn');
    const cancelBtnRow = document.getElementById('cancelSubBtnRow');
    
    console.log('showBasicPlan: cancelBtn=', cancelBtn, 'cancelBtnRow=', cancelBtnRow);
    
    if (planName) planName.textContent = 'Basic';
    if (status) {
        status.textContent = 'Inactive';
        status.style.background = '#666';
    }
    if (details) details.style.display = 'block';
    if (renewalLabel) renewalLabel.textContent = 'Next renewal:';
    if (renewalDate) renewalDate.textContent = 'No active subscription';
    
    if (cancelBtn && cancelBtnRow) {
        console.log('Setting button text and style');
        cancelBtn.textContent = 'Upgrade to Premium';
        cancelBtn.style.display = 'block';
        cancelBtn.style.background = '#34C759';
        cancelBtn.style.color = '#FFFFFF';
        cancelBtn.style.padding = '10px 20px';
        cancelBtn.style.borderRadius = '8px';
        cancelBtn.style.border = 'none';
        cancelBtn.style.cursor = 'pointer';
        cancelBtn.style.fontSize = '14px';
        cancelBtn.style.fontWeight = '600';
        cancelBtn.style.width = '100%';
        cancelBtn.onclick = function() { openPricingPage(); };
        cancelBtnRow.style.display = 'flex';
        cancelBtnRow.style.gap = '0';
        console.log('Button updated: text=', cancelBtn.textContent, 'bg=', cancelBtn.style.background);
    } else {
        console.log('cancelBtn or cancelBtnRow not found');
    }
}

function updateSubscriptionUIv2(userData) {
    try {
        // Check if settings page is visible
        const settingsPage = document.getElementById('settingsPage');
        if (!settingsPage || settingsPage.style.display === 'none') {
            return;
        }
        
        const planName = document.getElementById('subscriptionPlanName');
        const status = document.getElementById('subscriptionStatus');
        const renewalLabel = document.getElementById('renewalLabel');
        const renewalDate = document.getElementById('renewalDate');
        const cancelBtn = document.getElementById('cancelSubBtn');
        const cancelBtnRow = document.getElementById('cancelSubBtnRow');
        
        // Check if elements exist before using them
        if (!planName || !status || !renewalLabel || !renewalDate || !cancelBtn || !cancelBtnRow) {
            console.error('❌ [updateSubscriptionUIv2] Missing required DOM elements');
            return;
        }
        
        // Check if premium
        const isPremium = userData.isPremium === true;
        const isCancelling = userData.subscriptionCancelled === true;
        
        console.log('🎨 [updateSubscriptionUIv2] isPremium:', isPremium, 'isCancelling:', isCancelling, 'subscriptionCancelled:', userData.subscriptionCancelled);
        
        if (!isPremium) {
            showBasicPlan();
            return;
        }
        
        planName.textContent = 'Premium';
        
        if (userData.subscriptionEndDate) {
            const endDate = new Date(userData.subscriptionEndDate);
            const options = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' };
            const dateText = endDate.toLocaleDateString('en-US', options);
            
            if (isCancelling) {
                console.log('🟠 [updateSubscriptionUIv2] Showing REACTIVATE mode');
                renewalLabel.textContent = 'Premium ends on:';
                renewalDate.textContent = dateText;
                status.textContent = 'Expires Soon';
                status.style.background = '#FF9500';
                cancelBtn.textContent = 'Reactivate Premium';
                cancelBtn.style.background = '#FF9500';
                cancelBtn.style.display = 'block';
                cancelBtn.onclick = function() { reactivateSubscription(); };
                cancelBtnRow.style.display = 'flex';
            } else {
                console.log('🔴 [updateSubscriptionUIv2] Showing CANCEL mode');
                renewalLabel.textContent = 'Next renewal:';
                renewalDate.textContent = dateText;
                status.textContent = 'Active';
                status.style.background = '#34C759';
                cancelBtn.textContent = 'Cancel Subscription';
                cancelBtn.style.background = '#FF3B30';
                cancelBtn.style.display = 'block';
                cancelBtn.onclick = function() { openCancelSubscriptionModal(); };
                cancelBtnRow.style.display = 'flex';
            }
        } else {
            cancelBtnRow.style.display = 'none';
        }
    } catch (error) {
        console.error('❌ [updateSubscriptionUIv2] Error:', error);
    }
}

// Expose to window so firebase-auth.js can call it
window.updateSubscriptionUIv2 = updateSubscriptionUIv2;

function openPricingPage() {
    closeAllPages();
    const pricingPage = document.getElementById('pricingPage');
    if (pricingPage) pricingPage.style.display = 'block';
    
    const profileDropdown = document.getElementById('profileDropdown');
    if (profileDropdown) profileDropdown.classList.remove('show');
}

function switchPricingPlan(plan) {
    // Update button states
    document.querySelectorAll('.pricing-toggle-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    if (event && event.target) {
        event.target.classList.add('active');
    }
    
    // Update save badge visibility
    const saveBadge = document.querySelector('.pricing-save-badge');
    if (plan === 'yearly' && saveBadge) {
        saveBadge.style.display = 'inline-block';
    } else if (saveBadge) {
        saveBadge.style.display = 'none';
    }
    
    // Update price display
    const pricingAmount = document.getElementById('pricingAmount');
    const pricingPeriod = document.getElementById('pricingPeriod');
    
    if (plan === 'monthly') {
        if (pricingAmount) pricingAmount.textContent = '7.99';
        if (pricingPeriod) pricingPeriod.textContent = 'per month';
    } else if (plan === 'yearly') {
        if (pricingAmount) pricingAmount.textContent = '59.88';
        if (pricingPeriod) pricingPeriod.textContent = 'per year';
    }
    
    // Store the selected plan
    window.selectedPricingPlan = plan;
}

function startPremiumCheckout() {
    console.log('🛒 [startPremiumCheckout] DÉMARRAGE DU PAIEMENT');
    const plan = window.selectedPricingPlan || 'monthly';
    console.log('   Plan sélectionné:', plan);
    
    const user = firebase.auth().currentUser;
    console.log('   User:', user ? user.email : 'AUCUN');
    
    if (!user) {
        console.error('❌ Pas d\'utilisateur connecté');
        alert('Please log in first');
        return;
    }
    
    // Get ID token and call HTTP function
    console.log('📋 Récupération du token Firebase...');
    user.getIdToken().then((token) => {
        console.log('✅ Token obtenu');
        const functionUrl = 'https://us-central1-luaquest-c63ed.cloudfunctions.net/createCheckoutSessionHTTP';
        console.log('🌐 Appel de la fonction Cloud:', functionUrl);
        
        fetch(functionUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ plan: plan })
        })
        .then(response => {
            console.log('📥 Réponse reçue du serveur:', {
                status: response.status,
                statusText: response.statusText
            });
            
            if (!response.ok) {
                console.error('❌ Erreur HTTP:', response.status);
                return response.json().then(err => {
                    console.error('   Erreur détail:', err);
                    return Promise.reject(err);
                });
            }
            return response.json();
        })
        .then((data) => {
            console.log('✅ Données reçues:', data);
            if (data.url) {
                console.log('🔗 URL Stripe obtenue, redirection vers:', data.url);
                window.location.href = data.url;
            } else {
                console.error('❌ Pas d\'URL retournée');
                alert('Unable to create checkout session');
            }
        })
        .catch((error) => {
            console.error('❌ [startPremiumCheckout] Erreur:', error);
            console.error('   Type:', typeof error);
            console.error('   Message:', error.message || error.error);
            alert('Payment error: ' + (error.error || error.message || 'Unknown error'));
        });
    }).catch((error) => {
        console.error('❌ [startPremiumCheckout] Erreur token:', error);
        alert('Authentication error: ' + error.message);
    });
}

function openFAQ() {
    closeAllPages();
    const faqPage = document.getElementById('faqPage');
    if (faqPage) faqPage.style.display = 'block';
    
    const profileDropdown = document.getElementById('profileDropdown');
    if (profileDropdown) profileDropdown.classList.remove('show');
}

// Toggle FAQ accordion
function toggleFAQ(element) {
    const isActive = element.classList.contains('active');
    
    // Close all FAQ items
    document.querySelectorAll('.faq-item.active').forEach(item => {
        item.classList.remove('active');
    });
    
    // Open clicked item if it wasn't active
    if (!isActive) {
        element.classList.add('active');
    }
}

// Filter FAQ by category
function filterFAQ(category) {
    const items = document.querySelectorAll('.faq-item');
    const buttons = document.querySelectorAll('.faq-category-btn');
    
    // Update active button
    buttons.forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
    
    // Filter items
    items.forEach(item => {
        if (category === 'all' || item.dataset.category === category) {
            item.style.display = 'block';
        } else {
            item.style.display = 'none';
        }
    });
}

function openPremiumPopup() {
    const premiumPopup = document.getElementById('premiumPopup');
    if (premiumPopup) premiumPopup.style.display = 'flex';
    
    const profileDropdown = document.getElementById('profileDropdown');
    if (profileDropdown) profileDropdown.classList.remove('show');
    
    // Load renewal date immediately
    loadPremiumPopupData();
}

async function loadPremiumPopupData() {
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            document.getElementById('popupRenewalDate').textContent = 'Not logged in';
            return;
        }
        
        const userDoc = await firebase.firestore().collection('users').doc(user.uid).get();
        
        if (!userDoc.exists) {
            document.getElementById('popupRenewalDate').textContent = 'No data found';
            return;
        }
        
        const userData = userDoc.data();
        
        if (userData.isPremium && userData.subscriptionEndDate) {
            const renewalDate = new Date(userData.subscriptionEndDate);
            const options = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' };
            const dateText = renewalDate.toLocaleDateString('en-US', options);
            
            // Change text based on cancellation status
            const renewalTextEl = document.querySelector('.premium-renewal-text');
            if (userData.subscriptionCancelled) {
                if (renewalTextEl) renewalTextEl.textContent = 'Premium ends on:';
                document.getElementById('popupRenewalDate').textContent = dateText;
            } else {
                if (renewalTextEl) renewalTextEl.textContent = 'Next renewal:';
                document.getElementById('popupRenewalDate').textContent = dateText;
            }
        } else {
            document.getElementById('popupRenewalDate').textContent = 'No active subscription';
        }
    } catch (error) {
        console.error('Error loading renewal date:', error);
        document.getElementById('popupRenewalDate').textContent = 'Unable to load';
    }
}

function closePremiumPopup() {
    const premiumPopup = document.getElementById('premiumPopup');
    if (premiumPopup) premiumPopup.style.display = 'none';
}

async function updatePremiumPopupDate(email) {
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            document.getElementById('popupRenewalDate').textContent = 'Not logged in';
            return;
        }
        
        // Load directly from Firestore
        const userDoc = await firebase.firestore().collection('users').doc(user.uid).get();
        
        if (!userDoc.exists) {
            document.getElementById('popupRenewalDate').textContent = 'No data found';
            return;
        }
        
        const userData = userDoc.data();
        
        if (userData.isPremium && userData.subscriptionEndDate) {
            const renewalDate = new Date(userData.subscriptionEndDate);
            const options = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' };
            const dateText = renewalDate.toLocaleDateString('en-US', options);
            
            // Change text based on cancellation status
            const renewalTextEl = document.querySelector('.premium-renewal-text');
            if (userData.subscriptionCancelled) {
                if (renewalTextEl) renewalTextEl.textContent = 'Premium ends on:';
                document.getElementById('popupRenewalDate').textContent = dateText;
            } else {
                if (renewalTextEl) renewalTextEl.textContent = 'Next renewal:';
                document.getElementById('popupRenewalDate').textContent = dateText;
            }
        } else {
            document.getElementById('popupRenewalDate').textContent = 'No active subscription';
        }
    } catch (error) {
        console.error('Error loading renewal date:', error);
        document.getElementById('popupRenewalDate').textContent = 'Unable to load';
    }
}

function closePremiumPopup() {
    document.getElementById('premiumPopup').style.display = 'none';
}

function closePricingPage() {
    document.getElementById('pricingPage').style.display = 'none';
    document.getElementById('homePage').style.display = 'block';
}

// ===== PREMIUM =====
function setBilling(period) {
    playerData.billingPeriod = period;
    saveProgress(); // Sauvegarder immédiatement la période sélectionnée
    console.log('✅ Billing period set to:', period);
    
    document.getElementById('monthlyBtn').classList.toggle('active', period === 'monthly');
    document.getElementById('yearlyBtn').classList.toggle('active', period === 'yearly');
    
    const price = period === 'monthly' ? '7.99 $' : '4.99 $';
    const priceLabel = '/month';
    document.getElementById('maxPrice').textContent = price;
    // Mettre à jour le label de période si l'élément existe
    const periodElement = document.querySelector('.pricing-card-featured .price-period');
    if (periodElement) {
        periodElement.textContent = priceLabel;
    }
}

// ✅ SUPER SIMPLE - Redirection directe vers Stripe Payment Link (pas de backend nécessaire!)
function redirectToStripe() {
    const user = window.getCurrentUser();
    
    if (!user) {
        showMessage('⚠️ Please log in first', 'error');
        return;
    }
    
    // Choisir le lien Stripe selon la période sélectionnée
    const isYearly = playerData.billingPeriod === 'yearly';
    console.log('📊 Current billing period:', playerData.billingPeriod);
    console.log('🔄 Redirecting to:', isYearly ? 'YEARLY (59.88$)' : 'MONTHLY (7.99$)');
    
    const stripeLink = isYearly 
        ? 'https://buy.stripe.com/test_4gM00l2vedJj2Mb24hfEk01'  // Annuel 59.88$
        : 'https://buy.stripe.com/test_28E5kF4Dm7kVcmLdMZfEk00'; // Mensuel 7.99$
    
    console.log('🔗 Stripe URL:', stripeLink);
    window.location.href = stripeLink;
}

// ✅ SÉCURISÉ - L'activation premium est maintenant gérée par le webhook Stripe côté serveur
// Cette fonction n'est plus utilisée - le statut premium vient de Firestore
// Voir functions/index.js → stripeWebhook → checkout.session.completed

// ✅ SÉCURISÉ - Vérifier l'expiration de l'abonnement avec le backend
// DÉSACTIVÉ - Cause des erreurs CORS/Internal et n'est pas nécessaire car on a le listener temps réel
async function checkSubscriptionExpiry() {
    /*
    const user = window.getCurrentUser();
    if (!user) return;
    
    try {
        // Vérifier le statut premium côté serveur (source de vérité)
        const checkPremiumStatus = firebase.functions().httpsCallable('checkPremiumStatus');
        const result = await checkPremiumStatus();
        
        if (result.data) {
            // Mettre à jour depuis le backend (source de vérité)
            playerData.isPremium = result.data.isPremium || false;
            
            if (result.data.reason === 'expired') {
                showMessage('⚠️ Your subscription has expired. Please renew to continue.', 'warning');
                updateUpgradeButton();
            }
            
            // Sauvegarder localement (cache)
            saveProgress();
        }
    } catch (error) {
        console.error('Error checking subscription expiry:', error);
    }
    */
    console.log('checkSubscriptionExpiry disabled');
}

// ===== CHAPITRES =====
function loadChapters() {
    // Vérifier si l'abonnement a expiré - SUPPRIMÉ pour éviter les erreurs CORS/Internal
    // checkSubscriptionExpiry();
    
    const grid = document.getElementById('chaptersGrid');
    grid.innerHTML = '';
    
    curriculum.chapters.forEach(chapter => {
        const totalLessons = chapter.lessons.length;
        const completedLessons = chapter.lessons.filter(l => 
            playerData.completedLessons[`${chapter.id}-${l.id}`]
        ).length;
        const progress = Math.floor((completedLessons / totalLessons) * 100);
        
        const isLocked = chapter.locked && !playerData.isPremium;
        
        const card = document.createElement('div');
        card.className = 'chapter-card' + (isLocked ? ' chapter-locked' : '');
        card.style.background = chapter.gradient;
        card.onclick = () => isLocked ? openPricingPage() : openChapter(chapter);
        
        card.innerHTML = `
            ${isLocked ? '<div class="premium-badge">🔒 PREMIUM ONLY</div>' : ''}
            <div class="chapter-badge">
                <div class="badge-icon">${chapter.icon}</div>
            </div>
            <div class="chapter-content">
                <span class="chapter-label">${chapter.chapterLabel.toUpperCase()}</span>
                <h3 class="chapter-title">${chapter.title}</h3>
                <p class="chapter-subtitle">${chapter.subtitle}</p>
                <p class="chapter-description">${chapter.description}</p>
                <div class="chapter-meta">
                    <span class="beginner-badge">📊 ${totalLessons} lessons</span>
                    ${!isLocked ? `<div class="chapter-progress-badge">${progress}%</div>` : ''}
                </div>
            </div>
        `;
        
        grid.appendChild(card);
    });
}

function openChapter(chapter) {
    closeAllPages();
    document.getElementById('chapterDetailPage').style.display = 'block';
    document.getElementById('chapterDetailTitle').textContent = chapter.title;
    
    playerData.currentChapter = chapter;
    loadLessons();
}

function loadLessons() {
    const chapter = playerData.currentChapter;
    const totalLessons = chapter.lessons.length;
    const completedLessons = chapter.lessons.filter(l => 
        playerData.completedLessons[`${chapter.id}-${l.id}`]
    ).length;
    const progress = Math.floor((completedLessons / totalLessons) * 100);
    
    document.getElementById('chapterProgressHeader').textContent = `${completedLessons}/${totalLessons}`;
    
    // Afficher la section info
    const sectionInfo = document.querySelector('.section-info');
    sectionInfo.style.display = 'block';
    
    // Mettre à jour le contenu de la section
    document.getElementById('sectionTitle').textContent = chapter.title;
    document.getElementById('sectionDesc').textContent = `${totalLessons} lessons to complete this chapter`;
    
    document.getElementById('sectionProgress').innerHTML = `
        <div class="circular-progress" style="background: conic-gradient(from 0deg, #B24BF3 0%, #8A2BE2 ${progress/2}%, #6A1BB2 ${progress}%, #2A2F45 ${progress}% 100%);">
            <div class="progress-value">${progress}%</div>
        </div>
    `;
    
    // Masquer le projet (on n'en a plus besoin)
    document.getElementById('sectionProject').style.display = 'none';
    
    const lessonsList = document.getElementById('lessonsList');
    lessonsList.innerHTML = '';
    lessonsList.style.gridColumn = ''; // Reset grid column
    
    chapter.lessons.forEach((lesson, index) => {
        const isCompleted = playerData.completedLessons[`${chapter.id}-${lesson.id}`];
        const lessonCard = document.createElement('div');
        lessonCard.className = 'lesson-card' + (isCompleted ? ' lesson-completed' : '');
        lessonCard.onclick = () => startLesson(lesson);
        
        lessonCard.innerHTML = `
            <div class="lesson-number">${String(index + 1).padStart(2, '0')}</div>
            <div class="lesson-info">
                <h4 class="lesson-title">${lesson.title}</h4>
            </div>
            ${isCompleted ? '<div class="lesson-check">✓</div>' : `<div class="lesson-badge">${lesson.type}</div>`}
        `;
        
        lessonsList.appendChild(lessonCard);
    });
}

// ===== LEÇONS =====
async function startLesson(lesson) {
    if (lesson.steps.length === 0) {
        showMessage(t('soonAvailable'));
        return;
    }
    
    // Check access locally (chapters 1-2 are free, 3+ require premium)
    const requiresPremium = playerData.currentChapter.id > 2;
    if (requiresPremium && !playerData.isPremium) {
        openPricingPage();
        return;
    }
    
    closeAllPages();
    document.getElementById('lessonScreen').style.display = 'block';
    
    // Update upgrade button visibility based on premium status
    updateUpgradeButton();
    
    playerData.currentLesson = lesson;
    playerData.currentStep = 0;
    playerData.maxStepReached = 0; // Track the furthest step the user has reached
    
    const progressBars = document.getElementById('progressBars');
    progressBars.innerHTML = '';
    lesson.steps.forEach((_, index) => {
        const bar = document.createElement('div');
        bar.className = 'progress-bar';
        if (index === 0) bar.classList.add('active');
        progressBars.appendChild(bar);
    });
    
    // Ajouter la mascotte si elle n'existe pas
    if (!document.getElementById('lessonMascot')) {
        const mascot = document.createElement('div');
        mascot.id = 'lessonMascot';
        mascot.className = 'lesson-mascot';
        mascot.innerHTML = '🤖';
        document.getElementById('lessonScreen').appendChild(mascot);
    }
    
    showStep();
    updateStepNavigation();
}

function showStep() {
    const step = playerData.currentLesson.steps[playerData.currentStep];
    const content = document.getElementById('lessonContent');
    const continueBtn = document.getElementById('continueBtn');
    
    const bars = document.querySelectorAll('.progress-bar');
    bars.forEach((bar, index) => {
        bar.classList.toggle('active', index === playerData.currentStep);
        bar.classList.toggle('completed', index < playerData.currentStep);
    });
    
    if (step.type === 'theory') {
        content.innerHTML = `<div class="theory-content">${step.content}</div>`;
        continueBtn.style.display = 'block';
        continueBtn.disabled = false;
    } else if (step.type === 'exercise') {
        content.innerHTML = `
            <div class="exercise-content">
                <h2>${step.question}</h2>
                <div class="quiz-options">
                    ${step.options.map((opt, idx) => `
                        <div class="quiz-option" data-option="${idx}">
                            ${String.fromCharCode(65+idx)}. ${opt}
                        </div>
                    `).join('')}
                </div>
                <div id="exerciseFeedback"></div>
            </div>
        `;
        continueBtn.style.display = 'none';
        
        // Add click listeners after rendering
        setTimeout(() => {
            document.querySelectorAll('.quiz-option').forEach((optEl, idx) => {
                optEl.addEventListener('click', function() {
                    selectExerciseOption(idx, step.correct, step.explanation);
                });
            });
        }, 0);
    } else if (step.type === 'puzzle') {
        const shuffled = [...step.blocks].sort(() => Math.random() - 0.5);
        content.innerHTML = `
            <div class="puzzle-content">
                <h2>${step.question}</h2>
                <div class="code-blocks" id="codeBlocks">
                    ${shuffled.map((b, i) => `<div class="code-block" data-block-index="${i}" data-block-value="${b.replace(/"/g, '&quot;').replace(/'/g, '&#39;')}">${b}</div>`).join('')}
                </div>
                <div class="drop-zone" id="dropZone">Build your code here</div>
                <div style="margin-top:15px;">
                    <button class="btn" onclick="resetPuzzle()">Reset</button>
                    <button class="btn" onclick="checkPuzzle()" style="background:#34c759;">Check</button>
                    <button class="btn" id="correctionBtn" onclick="showCorrection()" style="background:#ff9500; display:none;">Correction</button>
                </div>
            </div>
        `;
        playerData.puzzleSolution = [];
        playerData.puzzleShuffled = shuffled;
        continueBtn.style.display = 'none';
        
        // Add click listeners to blocks
        setTimeout(() => {
            document.querySelectorAll('#codeBlocks .code-block').forEach(blockEl => {
                blockEl.addEventListener('click', function() {
                    const blockValue = this.getAttribute('data-block-value');
                    const blockIndex = this.getAttribute('data-block-index');
                    addPuzzleBlock(blockValue, blockIndex);
                });
            });
        }, 0);
    }
}

function selectExerciseOption(selected, correct, explanation) {
    document.querySelectorAll('.quiz-option').forEach((opt, idx) => {
        if (idx === correct) opt.classList.add('correct');
        else if (idx === selected) opt.classList.add('incorrect');
        opt.onclick = null;
    });

    const feedback = document.getElementById('exerciseFeedback');
    const mascot = document.getElementById('lessonMascot');
    
    if (selected === correct) {
        feedback.innerHTML = `<p class="feedback-correct">✓ ${explanation}</p>`;
        gainXP(30, playerData.isPremium);
        playerData.streak++;
        
        // Mascotte heureuse
        mascot.innerHTML = '🎉';
        mascot.className = 'lesson-mascot mascot-happy';
        setTimeout(() => {
            mascot.className = 'lesson-mascot';
            mascot.innerHTML = '🤖';
        }, 2000);
    } else {
        feedback.innerHTML = `<p class="feedback-incorrect">✗ ${explanation}</p>`;
        playerData.streak = 0;
        
        // Mascotte déçue
        mascot.innerHTML = '😢';
        mascot.className = 'lesson-mascot mascot-sad';
        setTimeout(() => {
            mascot.className = 'lesson-mascot';
            mascot.innerHTML = '🤖';
        }, 2000);
    }
    
    setTimeout(() => {
        document.getElementById('continueBtn').style.display = 'block';
        document.getElementById('continueBtn').disabled = false;
    }, 1000);
    updateUI();
}

function addPuzzleBlock(block, index) {
    const dropZone = document.getElementById('dropZone');
    const blockEl = document.createElement('div');
    blockEl.className = 'code-block';
    blockEl.textContent = block;
    blockEl.onclick = () => removePuzzleBlock(blockEl);
    
    if (dropZone.textContent === 'Build your code here') dropZone.textContent = '';
    dropZone.appendChild(blockEl);
    playerData.puzzleSolution.push(block);
    
    // Hide the clicked block
    const sourceBlock = document.querySelector(`#codeBlocks .code-block[data-block-index="${index}"]`);
    if (sourceBlock) sourceBlock.style.display = 'none';
}

function removePuzzleBlock(blockEl) {
    const blockValue = blockEl.textContent;
    const index = Array.from(blockEl.parentNode.children).indexOf(blockEl);
    blockEl.remove();
    playerData.puzzleSolution.splice(index, 1);
    
    // Show all blocks again
    document.querySelectorAll('#codeBlocks .code-block').forEach(b => b.style.display = 'inline-block');
    
    // Hide blocks that are still in solution
    playerData.puzzleSolution.forEach(sol => {
        const shuffledIndex = playerData.puzzleShuffled.indexOf(sol);
        if (shuffledIndex !== -1) {
            const blockToHide = document.querySelector(`#codeBlocks .code-block[data-block-index="${shuffledIndex}"]`);
            if (blockToHide) blockToHide.style.display = 'none';
        }
    });
    
    const dropZone = document.getElementById('dropZone');
    if (dropZone.children.length === 0) dropZone.textContent = 'Build your code here';
}

function resetPuzzle() {
    playerData.puzzleSolution = [];
    document.getElementById('dropZone').innerHTML = 'Build your code here';
    document.querySelectorAll('#codeBlocks .code-block').forEach(b => b.style.display = 'inline-block');
    document.getElementById('correctionBtn').style.display = 'none';
}

function checkPuzzle() {
    const step = playerData.currentLesson.steps[playerData.currentStep];
    const isCorrect = JSON.stringify(playerData.puzzleSolution) === JSON.stringify(step.solution);
    
    const dropZone = document.getElementById('dropZone');
    const mascot = document.getElementById('lessonMascot');
    
    if (isCorrect) {
        dropZone.classList.add('correct');
        showMessage('Code correct !');
        gainXP(50, playerData.isPremium);
        
        // Mascotte heureuse
        mascot.innerHTML = '🎉';
        mascot.className = 'lesson-mascot mascot-happy';
        setTimeout(() => {
            mascot.className = 'lesson-mascot';
            mascot.innerHTML = '🤖';
        }, 2000);
        
        // Hide correction button on success
        document.getElementById('correctionBtn').style.display = 'none';
        
        setTimeout(() => {
            document.getElementById('continueBtn').style.display = 'block';
            document.getElementById('continueBtn').disabled = false;
        }, 1500);
    } else {
        showMessage('Incorrect order');
        dropZone.classList.add('incorrect');
        
        // Mascotte déçue
        mascot.innerHTML = '😢';
        mascot.className = 'lesson-mascot mascot-sad';
        setTimeout(() => {
            mascot.className = 'lesson-mascot';
            mascot.innerHTML = '🤖';
        }, 2000);
        
        // Show correction button after wrong answer
        setTimeout(() => {
            document.getElementById('correctionBtn').style.display = 'inline-block';
        }, 1000);
        
        setTimeout(() => {
            dropZone.classList.remove('incorrect');
        }, 1000);
    }
}

async function showCorrection() {
    const step = playerData.currentLesson.steps[playerData.currentStep];
    const dropZone = document.getElementById('dropZone');
    
    // Reset first
    resetPuzzle();
    document.getElementById('correctionBtn').disabled = true;
    
    // Disable all code blocks during animation
    document.querySelectorAll('#codeBlocks .code-block').forEach(b => {
        b.style.pointerEvents = 'none';
        b.style.opacity = '0.5';
    });
    
    // Add blocks one by one with animation
    for (let i = 0; i < step.solution.length; i++) {
        await new Promise(resolve => setTimeout(resolve, 800));
        
        const blockValue = step.solution[i];
        const shuffledIndex = playerData.puzzleShuffled.indexOf(blockValue);
        
        const blockEl = document.createElement('div');
        blockEl.className = 'code-block';
        blockEl.textContent = blockValue;
        blockEl.style.animation = 'slideIn 0.3s ease-out';
        
        if (dropZone.textContent === 'Build your code here') dropZone.textContent = '';
        dropZone.appendChild(blockEl);
        playerData.puzzleSolution.push(blockValue);
        
        // Hide the source block
        if (shuffledIndex !== -1) {
            const sourceBlock = document.querySelector(`#codeBlocks .code-block[data-block-index="${shuffledIndex}"]`);
            if (sourceBlock) sourceBlock.style.display = 'none';
        }
    }
    
    // Mark as complete after animation
    setTimeout(() => {
        dropZone.classList.add('correct');
        showMessage('Correction complete!');
        gainXP(25, playerData.isPremium); // Half XP for using correction
        
        const mascot = document.getElementById('lessonMascot');
        mascot.innerHTML = '✨';
        mascot.className = 'lesson-mascot mascot-happy';
        setTimeout(() => {
            mascot.className = 'lesson-mascot';
            mascot.innerHTML = '🤖';
        }, 2000);
        
        setTimeout(() => {
            document.getElementById('continueBtn').style.display = 'block';
            document.getElementById('continueBtn').disabled = false;
        }, 1000);
    }, 500);
}

async function handleContinue() {
    playerData.currentStep++;
    
    // Update max step reached when user advances
    if (playerData.currentStep > playerData.maxStepReached) {
        playerData.maxStepReached = playerData.currentStep;
    }
    
    if (playerData.currentStep >= playerData.currentLesson.steps.length) {
        const lessonKey = `${playerData.currentChapter.id}-${playerData.currentLesson.id}`;
        
        // Update local state immediately
        playerData.completedLessons[lessonKey] = true;
        
        // Mettre à jour le streak quotidien
        updateDailyStreak();
        
        saveProgress(); // Sauvegarder la progression localement ET sur Firestore
        gainXP(100, playerData.isPremium);
        
        // Force immediate Firestore sync for completed lessons
        if (typeof window.saveProgressToFirestore === 'function') {
            window.saveProgressToFirestore().catch(err => 
                console.warn('Background Firestore sync failed:', err)
            );
        }
        
        // Mark lesson as completed server-side in background (non-blocking)
        try {
            const markLessonCompleted = firebase.functions().httpsCallable('markLessonCompleted');
            markLessonCompleted({
                chapterId: playerData.currentChapter.id,
                lessonId: playerData.currentLesson.id
            }).catch(error => {
                console.error('Background sync error:', error);
                // Non-blocking, just log the error
            });
        } catch (error) {
            console.error('Error in background sync:', error);
        }
        
        // Fermer la leçon et retourner au lobby
        closeLesson();
    } else {
        showStep();
        updateStepNavigation();
    }
}

function previousStep() {
    if (playerData.currentStep > 0) {
        playerData.currentStep--;
        showStep();
        updateStepNavigation();
    }
}

function nextStep() {
    if (playerData.currentStep < playerData.currentLesson.steps.length - 1) {
        playerData.currentStep++;
        showStep();
        updateStepNavigation();
    }
}

function updateStepNavigation() {
    const prevArrow = document.getElementById('prevArrow');
    const nextArrow = document.getElementById('nextArrow');
    
    // Left arrow: disabled if at step 0 (can't go back from first step)
    prevArrow.disabled = playerData.currentStep === 0;
    
    // Right arrow: disabled if current step >= maxStepReached
    // User can only go forward to steps they've already completed
    nextArrow.disabled = playerData.currentStep >= playerData.maxStepReached;
    
    // Hide arrows completely when disabled for cleaner UI
    prevArrow.style.visibility = prevArrow.disabled ? 'hidden' : 'visible';
    nextArrow.style.visibility = nextArrow.disabled ? 'hidden' : 'visible';
}

function closeLesson() {
    document.getElementById('lessonScreen').style.display = 'none';
    document.getElementById('chapterDetailPage').style.display = 'block';
    loadLessons(); // Mettre à jour les leçons avec le nouveau statut
    loadChapters(); // Mettre à jour la home page avec le nouveau pourcentage
}

// ===== RACCOURCIS =====
document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        const continueBtn = document.getElementById('continueBtn');
        if (continueBtn && continueBtn.style.display !== 'none' && !continueBtn.disabled) {
            handleContinue();
        }
    }
});

// ===== UPGRADE BUTTON =====
function updateUpgradeButton() {
    // Check if user has premium from progress data
    const isPremium = playerData.isPremium;
    
    // Update main upgrade button (home page)
    const upgradeBtn = document.getElementById('headerUpgradeBtn');
    if (upgradeBtn) {
        if (isPremium) {
            upgradeBtn.textContent = 'Premium Member';
            upgradeBtn.classList.add('premium');
            upgradeBtn.onclick = function() { openPremiumPopup(); };
        } else {
            upgradeBtn.textContent = 'Upgrade Now';
            upgradeBtn.classList.remove('premium');
            upgradeBtn.onclick = function() { openPricingPage(); };
        }
    }
    
    // Update lesson page upgrade button
    const upgradeBtnLesson = document.querySelector('.upgrade-btn-lesson');
    if (upgradeBtnLesson) {
        if (isPremium) {
            upgradeBtnLesson.style.display = 'none';
        } else {
            upgradeBtnLesson.style.display = 'block';
        }
    }
}

// ===== ADMIN FUNCTIONS =====
function openAdminPage() {
    closeAllPages();
    const adminPage = document.getElementById('adminPage');
    if (adminPage) adminPage.style.display = 'block';
    
    // Générer des données de démo si c'est la première visite de l'admin
    generateDemoDataIfNeeded();
    
    loadAdminStats();
}

// Générer des données de démonstration pour les graphiques (une seule fois)
function generateDemoDataIfNeeded() {
    const demoGenerated = localStorage.getItem('luaquest_demo_generated');
    if (demoGenerated) return;
    
    const dailyVisits = JSON.parse(localStorage.getItem('luaquest_daily_visits') || '{}');
    
    // Si aucune donnée n'existe, générer 30 jours de données de démo
    if (Object.keys(dailyVisits).length === 0) {
        const today = new Date();
        
        for (let i = 29; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];
            
            // Générer des données aléatoires mais réalistes
            const baseVisits = Math.floor(Math.random() * 15) + 5;
            const users = [];
            for (let j = 0; j < baseVisits; j++) {
                users.push(`demo_user_${j}@example.com`);
            }
            
            dailyVisits[dateStr] = {
                users: users,
                totalUsers: baseVisits,
                subscriptions: Math.floor(Math.random() * 3),
                revenue: Math.floor(Math.random() * 3) * 39.99
            };
        }
        
        localStorage.setItem('luaquest_daily_visits', JSON.stringify(dailyVisits));
        localStorage.setItem('luaquest_demo_generated', 'true');
    }
}

function loadAdminStats() {
    // Charger la période actuelle (par défaut: aujourd'hui)
    const currentPeriod = localStorage.getItem('admin_period') || 'today';
    
    // Récupérer les données de visites quotidiennes
    const dailyVisits = JSON.parse(localStorage.getItem('luaquest_daily_visits') || '{}');
    const users = JSON.parse(localStorage.getItem('luaquest_users') || '[]');
    
    // Enregistrer une visite pour l'utilisateur actuel aujourd'hui
    trackDailyVisit();
    
    // Filtrer les données selon la période
    const stats = calculateStatsForPeriod(currentPeriod, dailyVisits, users);
    
    // Afficher les statistiques
    document.getElementById('totalVisits').textContent = stats.visits;
    document.getElementById('activeUsers').textContent = stats.users;
    document.getElementById('activeSubscriptions').textContent = stats.subscriptions;
    document.getElementById('estimatedRevenue').textContent = stats.revenue.toFixed(2) + '€';
    
    // Afficher les changements
    const visitsChangeEl = document.getElementById('visitsChange');
    const usersChangeEl = document.getElementById('usersChange');
    const subsChangeEl = document.getElementById('subsChange');
    const revenueChangeEl = document.getElementById('revenueChange');
    
    visitsChangeEl.textContent = stats.visitsChange;
    usersChangeEl.textContent = stats.usersChange;
    subsChangeEl.textContent = stats.subsChange;
    revenueChangeEl.textContent = stats.revenueChange;
    
    // Appliquer les classes CSS pour les couleurs
    applyChangeClass(visitsChangeEl, stats.visitsChangeValue);
    applyChangeClass(usersChangeEl, stats.usersChangeValue);
    applyChangeClass(subsChangeEl, 0);
    applyChangeClass(revenueChangeEl, 0);
    
    // Dessiner les graphiques
    drawCharts(currentPeriod, dailyVisits, users);
}

// Appliquer la classe CSS selon le changement (positif/négatif/neutre)
function applyChangeClass(element, value) {
    element.classList.remove('negative', 'neutral');
    if (value < 0) {
        element.classList.add('negative');
    } else if (value === 0) {
        element.classList.add('neutral');
    }
}

// Suivre une visite quotidienne (max 1 par user par jour)
function trackDailyVisit() {
    const today = new Date().toISOString().split('T')[0]; // Format: YYYY-MM-DD
    const currentUser = JSON.parse(localStorage.getItem('luaquest_current_user'));
    
    if (!currentUser) return;
    
    const dailyVisits = JSON.parse(localStorage.getItem('luaquest_daily_visits') || '{}');
    
    // Initialiser la structure si elle n'existe pas
    if (!dailyVisits[today]) {
        dailyVisits[today] = {
            users: [],
            totalUsers: 0,
            subscriptions: 0,
            revenue: 0
        };
    }
    
    // Ajouter l'utilisateur si pas déjà présent aujourd'hui
    if (!dailyVisits[today].users.includes(currentUser.email)) {
        dailyVisits[today].users.push(currentUser.email);
        dailyVisits[today].totalUsers++;
        
        // Compter les abonnements et revenus
        const users = JSON.parse(localStorage.getItem('luaquest_users') || '[]');
        const premiumUsers = users.filter(u => 
            u.isPremium && u.email.toLowerCase() !== 'deleuxarnaud@gmail.com'
        );
        dailyVisits[today].subscriptions = premiumUsers.length;
        dailyVisits[today].revenue = premiumUsers.length * 39.99;
    }
    
    localStorage.setItem('luaquest_daily_visits', JSON.stringify(dailyVisits));
}

// Calculer les statistiques pour une période donnée
function calculateStatsForPeriod(period, dailyVisits, users) {
    const today = new Date();
    const dates = getDateRangeForPeriod(period, today);
    
    let visits = 0;
    let uniqueUsers = new Set();
    let previousVisits = 0;
    let previousUsers = new Set();
    
    // Calculer les stats pour la période actuelle
    dates.current.forEach(date => {
        const dateStr = date.toISOString().split('T')[0];
        if (dailyVisits[dateStr]) {
            visits += dailyVisits[dateStr].totalUsers;
            dailyVisits[dateStr].users.forEach(u => uniqueUsers.add(u));
        }
    });
    
    // Calculer les stats pour la période précédente (pour comparaison)
    dates.previous.forEach(date => {
        const dateStr = date.toISOString().split('T')[0];
        if (dailyVisits[dateStr]) {
            previousVisits += dailyVisits[dateStr].totalUsers;
            dailyVisits[dateStr].users.forEach(u => previousUsers.add(u));
        }
    });
    
    // Statistiques actuelles
    const premiumUsers = users.filter(u => 
        u.isPremium && u.email.toLowerCase() !== 'deleuxarnaud@gmail.com'
    );
    const subscriptions = premiumUsers.length;
    const revenue = subscriptions * 39.99;
    
    // Calculer les changements
    const visitsChange = visits - previousVisits;
    const usersChange = uniqueUsers.size - previousUsers.size;
    
    return {
        visits,
        users: uniqueUsers.size,
        subscriptions,
        revenue,
        visitsChange: (visitsChange >= 0 ? '+' : '') + visitsChange + ' from previous period',
        usersChange: (usersChange >= 0 ? '+' : '') + usersChange + ' from previous period',
        subsChange: '+0 from previous period',
        revenueChange: '+0€ from previous period',
        visitsChangeValue: visitsChange,
        usersChangeValue: usersChange
    };
}

// Obtenir les plages de dates pour une période
function getDateRangeForPeriod(period, today) {
    const current = [];
    const previous = [];
    
    switch(period) {
        case 'today':
            current.push(new Date(today));
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            previous.push(yesterday);
            break;
            
        case 'week':
            // 7 derniers jours
            for (let i = 0; i < 7; i++) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                current.push(date);
            }
            // 7 jours d'avant
            for (let i = 7; i < 14; i++) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                previous.push(date);
            }
            break;
            
        case 'month':
            // 30 derniers jours
            for (let i = 0; i < 30; i++) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                current.push(date);
            }
            // 30 jours d'avant
            for (let i = 30; i < 60; i++) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                previous.push(date);
            }
            break;
            
        case 'year':
            // 365 derniers jours
            for (let i = 0; i < 365; i++) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                current.push(date);
            }
            // 365 jours d'avant
            for (let i = 365; i < 730; i++) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                previous.push(date);
            }
            break;
            
        case 'all':
            // Tous les jours depuis le début
            const dailyVisits = JSON.parse(localStorage.getItem('luaquest_daily_visits') || '{}');
            Object.keys(dailyVisits).forEach(dateStr => {
                current.push(new Date(dateStr));
            });
            break;
    }
    
    return { current, previous };
}

// Changer la période de temps
function changeTimePeriod(period) {
    localStorage.setItem('admin_period', period);
    
    // Mettre à jour les boutons actifs
    document.querySelectorAll('.time-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');
    
    // Recharger les stats
    loadAdminStats();
}

// Dessiner les graphiques
function drawCharts(period, dailyVisits, users) {
    const dates = getDateRangeForPeriod(period, new Date());
    
    // Préparer les données pour les graphiques
    const labels = [];
    const visitsData = [];
    const usersData = [];
    const subsData = [];
    const revenueData = [];
    
    dates.current.reverse().forEach(date => {
        const dateStr = date.toISOString().split('T')[0];
        const label = formatDateLabel(date, period);
        
        labels.push(label);
        
        if (dailyVisits[dateStr]) {
            visitsData.push(dailyVisits[dateStr].totalUsers);
            usersData.push(dailyVisits[dateStr].users.length);
            subsData.push(dailyVisits[dateStr].subscriptions);
            revenueData.push(dailyVisits[dateStr].revenue);
        } else {
            visitsData.push(0);
            usersData.push(0);
            subsData.push(0);
            revenueData.push(0);
        }
    });
    
    // Dessiner chaque graphique
    drawLineChart('visitsChart', labels, visitsData, 'Visits', '#B24BF3');
    drawLineChart('usersChart', labels, usersData, 'Users', '#4CAF50');
    drawLineChart('subscriptionsChart', labels, subsData, 'Subscriptions', '#FF9800');
    drawLineChart('revenueChart', labels, revenueData, 'Revenue (€)', '#2196F3');
}

// Formater le label de date selon la période
function formatDateLabel(date, period) {
    switch(period) {
        case 'today':
            return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        case 'week':
            return date.toLocaleDateString('en-US', { weekday: 'short' });
        case 'month':
        case 'year':
            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        case 'all':
            return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        default:
            return date.toLocaleDateString('en-US');
    }
}

// Dessiner un graphique en ligne simple (sans bibliothèque externe)
function drawLineChart(canvasId, labels, data, label, color) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const width = canvas.width = canvas.offsetWidth;
    const height = canvas.height = 250;
    
    // Effacer le canvas
    ctx.clearRect(0, 0, width, height);
    
    // Si pas de données, afficher un message
    if (data.length === 0 || data.every(v => v === 0)) {
        ctx.fillStyle = '#B0B0C0';
        ctx.font = '14px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('No data available for this period', width / 2, height / 2);
        return;
    }
    
    // Trouver les valeurs min/max
    const maxValue = Math.max(...data, 1);
    const minValue = 0;
    
    // Marges
    const margin = { top: 20, right: 20, bottom: 40, left: 50 };
    const chartWidth = width - margin.left - margin.right;
    const chartHeight = height - margin.top - margin.bottom;
    
    // Dessiner la grille
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    
    for (let i = 0; i <= 5; i++) {
        const y = margin.top + (chartHeight / 5) * i;
        ctx.beginPath();
        ctx.moveTo(margin.left, y);
        ctx.lineTo(width - margin.right, y);
        ctx.stroke();
        
        // Labels de l'axe Y
        const value = maxValue - (maxValue / 5) * i;
        ctx.fillStyle = '#B0B0C0';
        ctx.font = '12px Arial';
        ctx.textAlign = 'right';
        ctx.fillText(Math.round(value), margin.left - 10, y + 4);
    }
    
    // Dessiner les points et la ligne
    if (data.length > 0) {
        const stepX = chartWidth / Math.max(data.length - 1, 1);
        
        // Dessiner la zone sous la ligne (gradient)
        const gradient = ctx.createLinearGradient(0, margin.top, 0, height - margin.bottom);
        gradient.addColorStop(0, color + '40');
        gradient.addColorStop(1, color + '00');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(margin.left, height - margin.bottom);
        
        data.forEach((value, index) => {
            const x = margin.left + stepX * index;
            const y = margin.top + chartHeight - ((value - minValue) / (maxValue - minValue)) * chartHeight;
            
            if (index === 0) {
                ctx.lineTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        });
        
        ctx.lineTo(margin.left + stepX * (data.length - 1), height - margin.bottom);
        ctx.closePath();
        ctx.fill();
        
        // Dessiner la ligne
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        
        data.forEach((value, index) => {
            const x = margin.left + stepX * index;
            const y = margin.top + chartHeight - ((value - minValue) / (maxValue - minValue)) * chartHeight;
            
            if (index === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        });
        
        ctx.stroke();
        
        // Dessiner les points
        ctx.fillStyle = color;
        data.forEach((value, index) => {
            const x = margin.left + stepX * index;
            const y = margin.top + chartHeight - ((value - minValue) / (maxValue - minValue)) * chartHeight;
            
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fill();
        });
    }
    
    // Labels de l'axe X (seulement quelques-uns pour éviter le surpeuplement)
    ctx.fillStyle = '#B0B0C0';
    ctx.font = '11px Arial';
    ctx.textAlign = 'center';
    
    const maxLabels = Math.min(labels.length, 8);
    const labelStep = Math.floor(labels.length / maxLabels);
    
    labels.forEach((label, index) => {
        if (index % Math.max(labelStep, 1) === 0 || index === labels.length - 1) {
            const x = margin.left + (chartWidth / Math.max(labels.length - 1, 1)) * index;
            ctx.fillText(label, x, height - margin.bottom + 20);
        }
    });
}

// ===== SUBSCRIPTION FUNCTIONS =====
async function updateSubscriptionInfoFromFirestore() {
    // DEPRECATED - use updateSubscriptionUIv2 instead
    // This function is kept for backwards compatibility only
    console.warn('❌ updateSubscriptionInfoFromFirestore is deprecated - use updateSubscriptionUIv2');
    return;
}

// ========================================
// CANCEL SUBSCRIPTION MODAL FUNCTIONS
// ========================================

/**
 * Opens the cancel subscription modal with retention message
 * Displays sad mascotte + remaining modules count
 */
function openCancelSubscriptionModal() {
    const modal = document.getElementById('cancelSubscriptionModal');
    if (modal) {
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
        
        // Calculate and display remaining modules
        calculateRemainingModules();
    }
}

/**
 * Closes the cancel subscription modal
 */
function closeCancelSubscriptionModal(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    const modal = document.getElementById('cancelSubscriptionModal');
    if (modal) {
        modal.style.display = 'none';
        document.body.style.overflow = 'auto';
    }
}

/**
 * Counts incomplete modules from curriculum and playerData.completedLessons
 * Updates modal display with count and personalized message
 */
function calculateRemainingModules() {
    try {
        // Count total lessons across all chapters
        let totalLessons = 0;
        let completedLessons = 0;
        
        curriculum.chapters.forEach(chapter => {
            chapter.lessons.forEach(lesson => {
                totalLessons++;
                // Check if lesson is completed in playerData
                if (playerData.completedLessons[`${chapter.id}-${lesson.id}`]) {
                    completedLessons++;
                }
            });
        });
        
        const remaining = totalLessons - completedLessons;
        
        // Update UI
        const modulesLeftEl = document.getElementById('modulesLeft');
        const modulesTextEl = document.getElementById('modulesText');
        
        if (modulesLeftEl) {
            modulesLeftEl.textContent = remaining;
        }
        
        if (modulesTextEl) {
            if (remaining === 0) {
                modulesTextEl.textContent = 'You\'ve completed all modules! 🎉';
            } else if (remaining === 1) {
                modulesTextEl.textContent = 'You have 1 module left to complete';
            } else {
                modulesTextEl.textContent = `You have ${remaining} modules left to complete`;
            }
        }
        
        console.log('📊 Modules remaining:', remaining, 'Total:', totalLessons, 'Completed:', completedLessons);
    } catch (error) {
        console.error('Error in calculateRemainingModules:', error);
    }
}

async function reactivateSubscription() {
    if (!confirm('You will be redirected to Stripe to reactivate your subscription. Continue?')) {
        return;
    }
    
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            showMessage('You must be logged in', 'error');
            return;
        }
        
        showMessage('Opening subscription portal...', 'info');
        
        const createCustomerPortal = firebase.functions().httpsCallable('createCustomerPortal');
        const result = await createCustomerPortal();
        
        console.log('Portal result:', result);
        
        if (result.data && result.data.url) {
            window.location.href = result.data.url;
        } else {
            throw new Error('No portal URL returned');
        }
    } catch (error) {
        console.error('Portal error:', error);
        
        let errorMessage = 'Error opening subscription portal';
        if (error.code === 'not-found') {
            errorMessage = 'No subscription found. Please contact support.';
        } else if (error.message) {
            errorMessage = error.message;
        }
        
        showMessage(errorMessage, 'error');
    }
}

// SECURISE - Ouvrir le portail client Stripe via Cloud Function
async function cancelSubscription() {
    if (!confirm('You will be redirected to Stripe to manage your subscription. Continue?')) {
        return;
    }
    
    try {
        // Vérifier que l'utilisateur est authentifié
        const user = firebase.auth().currentUser;
        if (!user) {
            showMessage('⚠️ You must be logged in', 'error');
            return;
        }
        
        showMessage('⏳ Opening subscription portal...', 'info');
        
        // Appeler Cloud Function pour créer une session portail sécurisée
        const createCustomerPortal = firebase.functions().httpsCallable('createCustomerPortal');
        const result = await createCustomerPortal();
        
        console.log('Portal result:', result);
        
        if (result.data && result.data.url) {
            // Rediriger vers le portail Stripe
            window.location.href = result.data.url;
        } else {
            throw new Error('No portal URL returned');
        }
    } catch (error) {
        console.error('Portal error:', error);
        
        // Message d'erreur plus détaillé
        let errorMessage = 'Error opening subscription portal';
        if (error.code === 'not-found') {
            errorMessage = 'No subscription found. Please contact support.';
        } else if (error.message) {
            errorMessage = error.message;
        }
        
        showMessage('⚠️ ' + errorMessage, 'error');
    }
}

async function syncSubscriptionDate() {
    if (!confirm('Sync subscription date from Stripe? This will update your renewal date to match Stripe exactly.')) {
        return;
    }
    
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            showMessage('⚠️ You must be logged in', 'error');
            return;
        }
        
        showMessage('⏳ Syncing from Stripe...', 'info');
        
        const syncFunction = firebase.functions().httpsCallable('syncSubscriptionFromStripe');
        const result = await syncFunction();
        
        if (result.data && result.data.success) {
            showMessage('✅ Subscription date synced successfully!', 'success');
            
            // Recharger la page après 1 seconde pour afficher la nouvelle date
            setTimeout(() => {
                window.location.reload();
            }, 1000);
        } else {
            throw new Error('Sync failed');
        }
    } catch (error) {
        console.error('Sync error:', error);
        
        let errorMessage = 'Error syncing subscription';
        if (error.code === 'failed-precondition') {
            errorMessage = 'No active subscription found';
        } else if (error.message) {
            errorMessage = error.message;
        }
        
        showMessage('⚠️ ' + errorMessage, 'error');
    }
}

// ✅ SÉCURISÉ - Plus besoin de checkPendingPremiumActivation
// Le webhook Stripe active automatiquement le premium dans Firestore
// L'app charge le statut depuis Firestore via loadProgressFromFirestore()

// ===== PROFILE PICTURE MANAGEMENT =====
let imageEditorState = {
    image: null,
    offsetX: 0,
    offsetY: 0,
    zoom: 1,
    canvas: null,
    ctx: null,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragStartOffsetX: 0,
    dragStartOffsetY: 0
};

const emojiCatalog = ['😊', '😎', '🤓', '🎮', '🚀', '💻', '🎨', '🎯', '⚡', '🔥', '💡', '🌟', '👨‍💻', '👩‍💻', '🧑‍🚀', '🎭', '🎪', '🎬', '🎤', '📚'];

function openProfilePictureModal() {
    const modal = document.getElementById('profilePictureModal');
    if (modal) {
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
        // Show emoji gallery by default
        showEmojiGallery();
    }
}

function closeProfilePictureModal() {
    const modal = document.getElementById('profilePictureModal');
    const emojiGallery = document.getElementById('emojiGallery');
    const imageEditor = document.getElementById('imageEditor');
    
    if (modal) modal.style.display = 'none';
    if (emojiGallery) emojiGallery.style.display = 'none';
    if (imageEditor) imageEditor.style.display = 'none';
    
    document.body.style.overflow = 'auto';
    imageEditorState = { image: null, offsetX: 0, offsetY: 0, zoom: 1, canvas: null, ctx: null };
}

function showEmojiGallery() {
    const gallery = document.getElementById('emojiGallery');
    const imageEditor = document.getElementById('imageEditor');
    
    if (imageEditor) imageEditor.style.display = 'none';
    if (gallery) {
        gallery.style.display = 'block';
        populateEmojiGrid();
    }
}

function populateEmojiGrid() {
    const grid = document.getElementById('emojiGrid');
    if (!grid) return;
    
    grid.innerHTML = '';
    emojiCatalog.forEach(emoji => {
        const item = document.createElement('div');
        item.className = 'emoji-item';
        item.textContent = emoji;
        item.onclick = () => selectEmoji(emoji);
        grid.appendChild(item);
    });
}

async function selectEmoji(emoji) {
    const user = firebase.auth().currentUser;
    if (!user) {
        alert('No user logged in');
        return;
    }
    
    try {
        await firebase.firestore().collection('users').doc(user.uid).update({
            profilePicture: emoji,
            profilePictureUrl: firebase.firestore.FieldValue.delete()
        });
        
        updateProfileDisplay(emoji);
        closeProfilePictureModal();
        showMessage('Profile picture updated!');
    } catch (error) {
        console.error('Error updating profile picture:', error);
        alert('Failed to update profile picture');
    }
}

function triggerImageUpload() {
    const input = document.getElementById('imageInput');
    if (input) input.click();
}

function handleImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            imageEditorState.image = img;
            imageEditorState.offsetX = 0;
            imageEditorState.offsetY = 0;
            imageEditorState.zoom = 1;
            
            // Hide emoji gallery and show image editor
            const emojiGallery = document.getElementById('emojiGallery');
            const imageEditor = document.getElementById('imageEditor');
            if (emojiGallery) emojiGallery.style.display = 'none';
            if (imageEditor) imageEditor.style.display = 'flex';
            
            // Initialize canvas
            initializeImageEditor();
            updateImagePreview();
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function initializeImageEditor() {
    const canvas = document.getElementById('editorCanvas');
    if (!canvas) return;
    
    canvas.width = 400;
    canvas.height = 400;
    imageEditorState.canvas = canvas;
    imageEditorState.ctx = canvas.getContext('2d');
    
    // Add mouse dragging support
    canvas.addEventListener('mousedown', startCanvasDrag);
    canvas.addEventListener('mousemove', handleCanvasDrag);
    canvas.addEventListener('mouseup', endCanvasDrag);
    canvas.addEventListener('mouseleave', endCanvasDrag);
    
    // Add touch support for mobile
    canvas.addEventListener('touchstart', startCanvasDrag);
    canvas.addEventListener('touchmove', handleCanvasDrag);
    canvas.addEventListener('touchend', endCanvasDrag);
}

function updateImagePreview() {
    if (!imageEditorState.canvas || !imageEditorState.ctx || !imageEditorState.image) return;
    
    const ctx = imageEditorState.ctx;
    const img = imageEditorState.image;
    const canvas = imageEditorState.canvas;
    const zoom = parseFloat(document.getElementById('zoomSlider')?.value || 1);
    
    imageEditorState.zoom = zoom;
    
    // Clear canvas
    ctx.fillStyle = '#0F1123';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw image
    const size = 400 * zoom;
    const x = (canvas.width - size) / 2 + imageEditorState.offsetX;
    const y = (canvas.height - size) / 2 + imageEditorState.offsetY;
    
    ctx.save();
    ctx.drawImage(img, x, y, size, size);
    ctx.restore();
    
    // Provide visual feedback - show pan hint if zoomed
    if (zoom > 1) {
        ctx.fillStyle = 'rgba(102, 126, 234, 0.1)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = 'rgba(102, 126, 234, 0.3)';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, canvas.width, canvas.height);
    }
}

function startCanvasDrag(e) {
    const zoom = imageEditorState.zoom;
    if (zoom <= 1) return; // Only allow dragging when zoomed in
    
    imageEditorState.isDragging = true;
    const rect = imageEditorState.canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    
    imageEditorState.dragStartX = clientX - rect.left;
    imageEditorState.dragStartY = clientY - rect.top;
    imageEditorState.dragStartOffsetX = imageEditorState.offsetX;
    imageEditorState.dragStartOffsetY = imageEditorState.offsetY;
}

function handleCanvasDrag(e) {
    if (!imageEditorState.isDragging) return;
    e.preventDefault();
    
    const zoom = imageEditorState.zoom;
    if (zoom <= 1) return;
    
    const rect = imageEditorState.canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    
    const currentX = clientX - rect.left;
    const currentY = clientY - rect.top;
    
    const deltaX = currentX - imageEditorState.dragStartX;
    const deltaY = currentY - imageEditorState.dragStartY;
    
    // Calculate new offsets
    let newOffsetX = imageEditorState.dragStartOffsetX + deltaX;
    let newOffsetY = imageEditorState.dragStartOffsetY + deltaY;
    
    // Calculate max/min bounds to prevent dragging beyond image boundaries
    const size = 400 * zoom;
    const maxOffsetX = (size - 400) / 2;
    const maxOffsetY = (size - 400) / 2;
    
    // Clamp offsets
    newOffsetX = Math.max(-maxOffsetX, Math.min(maxOffsetX, newOffsetX));
    newOffsetY = Math.max(-maxOffsetY, Math.min(maxOffsetY, newOffsetY));
    
    imageEditorState.offsetX = newOffsetX;
    imageEditorState.offsetY = newOffsetY;
    updateImagePreview();
}

function endCanvasDrag() {
    imageEditorState.isDragging = false;
}

async function applyImageCrop() {
    if (!imageEditorState.canvas || !imageEditorState.image) return;
    
    try {
        // Create a new canvas for the circular crop
        const cropCanvas = document.createElement('canvas');
        const cropSize = 400; // Same size as the editor
        cropCanvas.width = cropSize;
        cropCanvas.height = cropSize;
        const cropCtx = cropCanvas.getContext('2d');
        
        // Draw the same image state from the editor canvas
        const ctx = imageEditorState.ctx;
        const img = imageEditorState.image;
        const zoom = imageEditorState.zoom;
        
        // Draw the image with the same zoom and offset
        const size = 400 * zoom;
        const x = (cropCanvas.width - size) / 2 + imageEditorState.offsetX;
        const y = (cropCanvas.height - size) / 2 + imageEditorState.offsetY;
        
        // Create circular clipping path
        const radius = cropSize / 2;
        cropCtx.beginPath();
        cropCtx.arc(radius, radius, radius, 0, Math.PI * 2);
        cropCtx.clip();
        
        // Draw the image inside the circular path
        cropCtx.drawImage(img, x, y, size, size);
        
        // Convert to blob and upload
        cropCanvas.toBlob(async (blob) => {
            const user = firebase.auth().currentUser;
            if (!user) {
                alert('No user logged in');
                return;
            }
            
            // Upload to Firebase Storage
            const timestamp = Date.now();
            const storageRef = firebase.storage().ref('profile-pictures').child(`${user.uid}_${timestamp}`);
            
            await storageRef.put(blob);
            const url = await storageRef.getDownloadURL();
            
            // Update user profile
            await firebase.firestore().collection('users').doc(user.uid).update({
                profilePictureUrl: url
            });
            
            updateProfileDisplay(url);
            closeProfilePictureModal();
            showMessage('Profile picture updated!');
        }, 'image/png');
    } catch (error) {
        console.error('Error uploading image:', error);
        alert('Failed to upload image: ' + error.message);
    }
}

function cancelImageEditor() {
    const imageEditor = document.getElementById('imageEditor');
    if (imageEditor) imageEditor.style.display = 'none';
    const emojiGallery = document.getElementById('emojiGallery');
    if (emojiGallery) emojiGallery.style.display = 'block';
}

function updateProfileDisplay(picture) {
    if (!picture) return;
    
    const pics = document.querySelectorAll('.profile-pic');
    const bubblePic = document.getElementById('profileBubblePic');
    
    // Check if picture is a URL (contains /) or an emoji
    const isUrl = typeof picture === 'string' && (picture.includes('/') || picture.includes('http'));
    
    if (isUrl) {
        // It's a URL - set as background image
        pics.forEach(pic => {
            pic.textContent = '';
            pic.style.backgroundImage = `url('${picture}')`;
            pic.style.backgroundSize = 'cover';
            pic.style.backgroundPosition = 'center';
        });
        
        if (bubblePic) {
            bubblePic.textContent = '';
            bubblePic.style.backgroundImage = `url('${picture}')`;
            bubblePic.style.backgroundSize = 'cover';
            bubblePic.style.backgroundPosition = 'center';
        }
    } else {
        // It's an emoji
        pics.forEach(pic => {
            pic.style.backgroundImage = 'none';
            pic.textContent = picture;
        });
        
        if (bubblePic) {
            bubblePic.style.backgroundImage = 'none';
            bubblePic.textContent = picture;
        }
    }
}

function loadProfileInfo() {
    console.log('🔵 [loadProfileInfo] START');
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            console.log('❌ [loadProfileInfo] No user logged in');
            return;
        }
        
        console.log('👤 [loadProfileInfo] User UID:', user.uid);
        const emailDisplay = document.getElementById('profileEmailDisplay');
        if (emailDisplay) emailDisplay.textContent = user.email;
        
        // Load progress and subscription data
        console.log('📊 [loadProfileInfo] Loading from Firestore...');
        firebase.firestore().collection('users').doc(user.uid).get().then((doc) => {
            console.log('🔵 [loadProfileInfo] Firestore callback - got document');
            if (doc.exists) {
                const data = doc.data();
                console.log('📄 [loadProfileInfo] Firestore data:', JSON.stringify(data));
                
                // Load profile picture - prioritize URL over emoji
                try {
                    if (data.profilePictureUrl) {
                        updateProfileDisplay(data.profilePictureUrl);
                    } else if (data.profilePicture) {
                        updateProfileDisplay(data.profilePicture);
                    } else {
                        // Default profile picture if none set
                        updateProfileDisplay('👤');
                    }
                } catch (picError) {
                    console.error('⚠️ [loadProfileInfo] Error updating profile picture:', picError);
                }
                
                // Calculate overall progress
                let totalProgress = 0;
                let totalLessons = 0;
                
                try {
                    // Use curriculum data, not Firestore data
                    if (typeof curriculum !== 'undefined' && curriculum && curriculum.chapters) {
                        curriculum.chapters.forEach(chapter => {
                            if (chapter.lessons) {
                                chapter.lessons.forEach(lesson => {
                                    totalLessons++;
                                    const lessonKey = `${chapter.id}-${lesson.id}`;
                                    if (playerData.completedLessons && playerData.completedLessons[lessonKey]) {
                                        totalProgress++;
                                    }
                                });
                            }
                        });
                    } else {
                        // curriculum not loaded yet, skip progress calculation
                        totalLessons = 0;
                    }
                } catch (progError) {
                    console.error('⚠️ [loadProfileInfo] Error calculating progress:', progError);
                }
                
                const progressPercent = totalLessons > 0 ? Math.round((totalProgress / totalLessons) * 100) : 0;
                const progressFill = document.getElementById('profileProgressFill');
                const progressText = document.getElementById('profileProgressText');
                
                if (progressFill) progressFill.style.width = progressPercent + '%';
                if (progressText) progressText.textContent = progressPercent + '%';
                
                // Load subscription data and update UI
                console.log('🎨 [loadProfileInfo] Calling updateSubscriptionUIv2...');
                try {
                    updateSubscriptionUIv2(data);
                    updateUpgradeButton();
                } catch (subError) {
                    console.error('⚠️ [loadProfileInfo] Error updating subscription UI:', subError);
                }
                
                console.log('🟢 [loadProfileInfo] COMPLETE');
            } else {
                console.log('❌ [loadProfileInfo] Document does not exist');
            }
        }).catch((error) => {
            console.error('🔴 [loadProfileInfo] ERROR loading from Firestore:', error);
        });
    } catch (e) {
        console.error('🔴 [loadProfileInfo] CRITICAL ERROR:', e);
    }
}

// ===== PLAYGROUND MODE SWITCHING =====
window.openLuaCampaign = function() {
    const modeSelection = document.getElementById('playgroundModeSelection');
    const luaCampaignContent = document.getElementById('lua-campaign-content');
    const playgroundTitle = document.getElementById('playgroundMainTitle');
    
    if (modeSelection) modeSelection.style.display = 'none';
    if (playgroundTitle) playgroundTitle.style.display = 'none';
    if (luaCampaignContent) {
        luaCampaignContent.style.display = 'block';
        luaCampaignContent.classList.add('fade-in-up');
    }
};

window.backToPlaygroundSelection = function() {
    const modeSelection = document.getElementById('playgroundModeSelection');
    const luaCampaignContent = document.getElementById('lua-campaign-content');
    const chapterDetailPage = document.getElementById('chapterDetailPage');
    const playgroundTitle = document.getElementById('playgroundMainTitle');
    
    if (luaCampaignContent) {
        luaCampaignContent.style.display = 'none';
        luaCampaignContent.classList.remove('fade-in-up');
    }
    if (chapterDetailPage) {
        chapterDetailPage.style.display = 'none';
    }
    if (playgroundTitle) playgroundTitle.style.display = 'block';
    if (modeSelection) {
        modeSelection.style.display = 'flex';
    }
};

window.backFromChapter = function() {
    const homePage = document.getElementById('homePage');
    const luaCampaignContent = document.getElementById('lua-campaign-content');
    const chapterDetailPage = document.getElementById('chapterDetailPage');
    
    if (chapterDetailPage) {
        chapterDetailPage.style.display = 'none';
    }
    if (homePage) {
        homePage.style.display = 'block';
    }
    if (luaCampaignContent) {
        luaCampaignContent.style.display = 'block';
        luaCampaignContent.classList.add('fade-in-up');
    }
};

window.openMultiplayerComingSoon = function() {
    // Create and show popup
    const popup = document.createElement('div');
    popup.className = 'coming-soon-popup';
    popup.innerHTML = `
        <div class="popup-content">
            <div class="popup-close" onclick="this.closest('.coming-soon-popup').remove()">&times;</div>
            <div class="popup-icon">🔐</div>
            <h2>Coming Soon!</h2>
            <p>Multiplayer Mode will be available soon.</p>
            <p>Get ready to compete and collaborate with other players!</p>
        </div>
    `;
    
    document.body.appendChild(popup);
    
    // Trigger animation
    setTimeout(() => popup.classList.add('show'), 10);
};

// ===== INIT =====
// checkPendingPremiumActivation(); // ❌ SUPPRIMÉ - non sécurisé
updateUI();