// ===== FIREBASE AUTH - VERSION 2.1 (FIXED) =====
console.log('🚀 FIREBASE-AUTH VERSION 2.1 LOADED - ' + new Date().toISOString());

// ===== GLOBAL MESSAGE FUNCTION =====
function showMessage(msg, type = 'info') {
    const box = document.getElementById('messageBox');
    if (!box) {
        console.warn('⚠️ messageBox not found, creating temporary alert');
        alert(msg);
        return;
    }
    
    // Set message text
    box.textContent = msg;
    box.className = 'message-box ' + type; // Add type as class (success, error, info)
    box.style.display = 'block';
    box.style.opacity = '1';
    
    // Auto-hide after delay
    setTimeout(() => {
        box.style.transition = 'opacity 0.5s ease-out';
        box.style.opacity = '0';
        
        setTimeout(() => {
            box.style.display = 'none';
        }, 500);
    }, 3000); // Longer delay for errors
}

// Wait for firebase-config.js to load and expose functions globally
function getFirebaseConfig() {
    if (typeof window.firebaseConfig !== 'undefined') {
        return window.firebaseConfig;
    }
    // Fallback: create config from global firebase object
    return {
        auth: firebase.auth(),
        db: firebase.firestore(),
        createUserWithEmailAndPassword: (auth, email, password) => auth.createUserWithEmailAndPassword(email, password),
        signInWithEmailAndPassword: (auth, email, password) => auth.signInWithEmailAndPassword(email, password),
        signOut: (auth) => auth.signOut(),
        onAuthStateChanged: (auth, callback) => auth.onAuthStateChanged(callback),
        sendPasswordResetEmail: (auth, email) => auth.sendPasswordResetEmail(email),
        googleProvider: new firebase.auth.GoogleAuthProvider(),
        signInWithPopup: (auth, provider) => auth.signInWithPopup(provider),
        updateProfile: (user, profile) => user.updateProfile(profile),
        doc: (db, collection, docId) => db.collection(collection).doc(docId),
        getDoc: async (docRef) => {
            const snapshot = await docRef.get();
            return {
                exists: () => snapshot.exists,
                data: () => snapshot.data()
            };
        },
        setDoc: (docRef, data, options) => docRef.set(data, options || {}),
        updateDoc: (docRef, data) => docRef.update(data),
        deleteField: () => firebase.firestore.FieldValue.delete(),
        onSnapshot: (docRef, onNext, onError) => docRef.onSnapshot(onNext, onError)
    };
}

const {
    auth,
    db,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    sendPasswordResetEmail,
    googleProvider,
    signInWithPopup,
    updateProfile,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteField,
    onSnapshot
} = getFirebaseConfig();

// ===== WAIT FOR APP.JS TO LOAD =====
// firebase-auth depends on playerData and other functions from app.js
let appLoaded = false;
function waitForAppJs() {
    return new Promise((resolve) => {
        if (typeof playerData !== 'undefined' && typeof loadProfileInfo === 'function') {
            appLoaded = true;
            resolve();
        } else {
            // Check every 100ms until app.js is loaded
            const checkInterval = setInterval(() => {
                if (typeof playerData !== 'undefined' && typeof loadProfileInfo === 'function') {
                    appLoaded = true;
                    clearInterval(checkInterval);
                    resolve();
                }
            }, 100);
            // Timeout after 5 seconds
            setTimeout(() => {
                clearInterval(checkInterval);
                console.warn('⚠️ app.js did not load in time');
                resolve();
            }, 5000);
        }
    });
}

// ===== COMPATIBILITY LAYER (for old minified code) =====
// Old code might call updateSubscriptionDisplay - redirect it to the new function
window.updateSubscriptionDisplay = function(userData) {
    if (typeof window.updateSubscriptionUIv2 === 'function') {
        window.updateSubscriptionUIv2(userData);
    }
};

// ===== STATE MANAGEMENT =====
let currentUser = null;
let firestoreUnsubscribe = null;
const ADMIN_EMAILS = ['deleuxarnaud@gmail.com'];

// ===== SYNC SUBSCRIPTION FROM STRIPE (defined before use) =====
async function syncSubscriptionFromStripe(user) {
    try {
        console.log('🔄 Starting subscription sync from Stripe...');
        
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        
        if (!userSnap.exists()) {
            console.log('User document does not exist');
            return;
        }
        
        const userData = userSnap.data();
        
        // Only sync if user has a subscription
        if (!userData.stripeSubscriptionId || !userData.isPremium) {
            console.log('No active subscription to sync');
            return;
        }
        
        console.log('🔄 Calling Stripe sync function...');
        
        // Call Cloud Function to sync from Stripe
        const syncFunction = firebase.functions().httpsCallable('syncSubscriptionFromStripe');
        
        const result = await syncFunction();
        
        console.log('📦 Sync result:', result.data);
        
        if (result.data && result.data.success) {
            console.log('✅ Subscription synced:', result.data.subscriptionEndDate);
            console.log('✅ Cancelled status from Stripe:', result.data.subscriptionCancelled);
            
            // Update playerData directly to ensure UI reflects latest Stripe status immediately
            if (typeof playerData !== 'undefined') {
                console.log('⚡ Updating playerData directly from Stripe result');
                if (result.data.subscriptionEndDate) playerData.subscriptionEndDate = result.data.subscriptionEndDate;
                if (result.data.subscriptionCancelled !== undefined) playerData.subscriptionCancelled = result.data.subscriptionCancelled;
                
                // Force UI update immediately
                if (typeof window.updateSubscriptionUIv2 === 'function') {
                    window.updateSubscriptionUIv2(playerData);
                }
            }
            
            // Reload data from Firestore to update localStorage and ensure consistency
            await loadProgressFromFirestore(user);
            
            // UI will be updated automatically by the real-time listener
            console.log('✅ Data reloaded, UI will update automatically');
        } else {
            console.warn('Sync failed:', result.data);
        }
    } catch (error) {
        console.error('❌ Error syncing subscription:', error);
    }
}

// ===== CLEANUP OLD FIELDS =====
async function cleanupOldFields(user) {
    try {
        console.log('🧹 Removing old fields (isCancellingSubscription)...');
        
        // Client-side cleanup only (server function is not used in dev environment due to CORS)
        const userRef = doc(db, 'users', user.uid);
        await updateDoc(userRef, {
            isCancellingSubscription: deleteField(),
            language: deleteField(),
            streak: deleteField()
        });
        console.log('✅ Client-side cleanup done');
        
    } catch (error) {
        console.error('❌ Error cleaning up old fields:', error);
    }
}

async function ensureAdminAccess(user) {
    if (!user || !user.email) {
        return false;
    }

    const normalizedEmail = user.email.toLowerCase();
    if (!ADMIN_EMAILS.includes(normalizedEmail)) {
        return false;
    }

    try {
        let tokenResult = await user.getIdTokenResult();
        if (tokenResult.claims && tokenResult.claims.admin) {
            console.log('✅ User already has admin claims');
            return true;
        }

        if (!user.emailVerified) {
            console.warn('Admin email must be verified before granting admin access');
            return false;
        }

        console.log('🔄 Attempting to set admin claims via Cloud Function...');
        const ensureAdminFunction = firebase.functions().httpsCallable('ensureAdminAccount');
        await ensureAdminFunction();

        await user.getIdToken(true);
        tokenResult = await user.getIdTokenResult();

        if (tokenResult.claims && tokenResult.claims.admin) {
            console.log('✅ Admin access ensured via Cloud Function');
            // Reload data so premium/admin fields reflect server state
            await loadProgressFromFirestore(user);
            if (typeof updateUpgradeButton === 'function') {
                updateUpgradeButton();
            }
            if (typeof loadChapters === 'function') {
                loadChapters();
            }
            return true;
        } else {
            console.log('ℹ️ Admin claims not set yet (may require manual setup in Firebase Console)');
            return false;
        }
    } catch (error) {
        console.warn('⚠️ Cloud Function call failed (expected in dev environment):', error.message);
        // Don't fail - just continue without admin setup in dev
        return false;
    }
}

// ===== AUTH STATE LISTENER =====
onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
        console.log('🔐 [onAuthStateChanged] User logged in:', user.email);
        
        // Check if user needs to set a password (Google login without password)
        let userDoc = await getDoc(doc(db, 'users', user.uid));
        
        // Initialize if not exists (Critical for new Google users)
        if (!userDoc.exists()) {
             console.log('🆕 New user detected in onAuthStateChanged, initializing...');
             await initializeNewUser(user);
             // Re-fetch to get the data
             userDoc = await getDoc(doc(db, 'users', user.uid));
        }

        const userData = userDoc.exists() ? userDoc.data() : {};
        const hasPassword = userData.hasPassword || false;
        
        console.log('🔑 User has password:', hasPassword);
        
        // If Google user without password, show password setup
        if (user.providerData && user.providerData.length > 0) {
            const providers = user.providerData.map(p => p.providerId);
            const isGoogleUser = providers.includes('google.com');
            const isEmailUser = providers.includes('password');
            
            console.log('📱 Providers:', providers);
            
            if (isGoogleUser && !isEmailUser && !hasPassword) {
                console.log('🆕 Google user without password - showing password setup');
                document.getElementById('loginScreen').style.display = 'none';
                document.getElementById('signupScreen').style.display = 'none';
                document.getElementById('mainApp').style.display = 'none';
                document.getElementById('setPasswordAfterGoogleScreen').style.display = 'flex';
                return; // Don't continue to main app
            }
        }
        
        // Load progress from Firestore with timeout to prevent infinite loading
        console.log('🔄 [onAuthStateChanged] Appel de loadProgressFromFirestore...');
        try {
            const loadPromise = loadProgressFromFirestore(user);
            const timeoutPromise = new Promise((resolve) => 
                setTimeout(() => {
                    console.warn('⏱️ loadProgressFromFirestore timeout - proceeding with login');
                    resolve(null);
                }, 3000)
            );
            await Promise.race([loadPromise, timeoutPromise]);
            console.log('✅ [onAuthStateChanged] loadProgressFromFirestore terminé');
        } catch (error) {
            console.error('Error in loadProgressFromFirestore:', error);
            // Continue anyway - user can still use the app
        }
        
        // Hide login screen, show app
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('signupScreen').style.display = 'none';
        document.getElementById('setPasswordAfterGoogleScreen').style.display = 'none';
        document.getElementById('mainApp').style.display = 'block';
        
        // Show home page with fade-in animation on login
        const homePageContent = document.getElementById('homePageContent');
        const homePage = document.getElementById('homePage');
        const aboutPageContent = document.getElementById('aboutPageContent');
        
        if (homePageContent) {
            // Hide all pages first
            if (homePage) homePage.style.display = 'none';
            if (aboutPageContent) aboutPageContent.style.display = 'none';
            
            // Show and animate home page
            homePageContent.style.display = 'block';
            homePageContent.offsetHeight;
            homePageContent.classList.add('fade-in-up');
        }
        
        // Update nav links to show home as active
        document.querySelectorAll('.nav-link').forEach(link => {
            link.classList.remove('active');
        });
        const navLinks = document.querySelectorAll('.nav-link');
        if (navLinks.length > 0) {
            navLinks[0].classList.add('active');
        }
        
        // Update UI with user info (will grant premium for admin)
        updateUserUI(user);
        
        // Load chapters after user is authenticated
        if (typeof loadChapters === 'function') {
            loadChapters();
        }
        
        // Update upgrade button
        setTimeout(() => {
            if (typeof updateUpgradeButton === 'function') {
                updateUpgradeButton();
            }
        }, 100);
        
        // ✅ Setup real-time listener for subscription changes
        setupSubscriptionListener(user);
        
        // ❌ DISABLED: Sync subscription from Stripe on login causes issues
        // The webhook 'customer.subscription.updated' from Stripe is more reliable
        // syncSubscriptionFromStripe(user);
        
        // Remove old fields (isCancellingSubscription)
        cleanupOldFields(user);
    } else {
        console.log('User logged out');
        
        // Unsubscribe from Firestore listener
        if (firestoreUnsubscribe) {
            firestoreUnsubscribe();
            firestoreUnsubscribe = null;
        }
        
        // Show login screen
        document.getElementById('loginScreen').style.display = 'flex';
        document.getElementById('mainApp').style.display = 'none';
    }
});

// ===== SIGN UP WITH EMAIL/PASSWORD =====
window.handleSignup = async function(event) {
    event.preventDefault();
    
    const name = document.getElementById('signupName').value;
    const email = document.getElementById('signupEmail').value;
    const password = document.getElementById('signupPassword').value;
    const confirmPassword = document.getElementById('signupConfirmPassword').value;
    const agreeTerms = document.getElementById('agreeTerms').checked;
    
    // Validation
    if (password !== confirmPassword) {
        showMessage('⚠️ Passwords do not match!', 'error');
        return;
    }
    
    if (!agreeTerms) {
        showMessage('⚠️ You must agree to the Terms of Service', 'error');
        return;
    }
    
    // Check if an account already exists with this email (in Firestore users collection)
    try {
        const usersSnapshot = await firebase.firestore().collection('users').where('email', '==', email).limit(1).get();
        
        if (!usersSnapshot.empty) {
            // User already exists - they should use Google sign-in or password reset
            showMessage('⚠️ An account with this email already exists. Please sign in with Google or reset your password.', 'error');
            return;
        }
    } catch (error) {
        console.warn('Could not check existing users:', error);
    }
    if (password.length < 8) {
        showMessage('⚠️ Password must be at least 8 characters', 'error');
        return;
    }
    
    try {
        // Create user account
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        
        // Update profile with name
        await updateProfile(user, {
            displayName: name
        });
        
        showMessage('✅ Account created successfully! Welcome to LuaQuest!', 'success');
        
        // Initialize user data
        initializeNewUser(user);
        
    } catch (error) {
        console.error('Signup error:', error);
        handleAuthError(error);
    }
};

// ===== LOGIN WITH EMAIL/PASSWORD =====
window.handleLogin = async function(event) {
    event.preventDefault();
    
    const email = event.target[0].value;
    const password = event.target[1].value;
    
    try {
        await signInWithEmailAndPassword(auth, email, password);
        showMessage('✅ Logged in successfully!', 'success');
        // Data loading and migration is now handled in loadProgressFromFirestore
    } catch (error) {
        console.error('Login error:', error);
        console.log('Error code:', error.code);
        
        // Special handling for invalid-credential
        if (error.code === 'auth/invalid-credential') {
            // Could be that user exists with Google but not with email/password
            // Suggest password reset
            showMessage('⚠️ Invalid email or password. Try "Forgot password?" or sign in with Google.', 'error');
        } else if (error.code === 'auth/user-not-found') {
            // Email doesn't exist at all
            showMessage('⚠️ No account found with this email. Sign up or try Google sign-in.', 'error');
        } else {
            handleAuthError(error);
        }
    }
};

// ===== LOGIN WITH GOOGLE =====
window.handleGoogleSignIn = async function() {
    try {
        const result = await signInWithPopup(auth, googleProvider);
        const user = result.user;
        
        // Check if this is a new user
        const isNewUser = result._tokenResponse?.isNewUser || false;
        
        if (isNewUser) {
            console.log('🆕 New Google user - showing password setup');
            
            // Initialize new user with hasPassword = false
            const initialData = {
                gems: 0,
                streak: 0,
                lastActivityDate: new Date().toDateString(),
                isPremium: false,
                subscriptionStartDate: null,
                subscriptionEndDate: null,
                subscriptionCancelled: false,
                completedLessons: {},
                billingPeriod: 'monthly',
                language: 'en',
                createdAt: new Date().toISOString(),
                displayName: user.displayName || 'User',
                email: user.email,
                isAdmin: false,
                hasPassword: false  // Mark that no password is set yet
            };
            
            // Save to Firestore
            try {
                const userRef = doc(db, 'users', user.uid);
                await setDoc(userRef, initialData, { merge: true });
                console.log('✅ New user initialized in Firestore');
            } catch (error) {
                console.error('Error initializing user in Firestore:', error);
            }
            
            // Save to localStorage
            localStorage.setItem('luaquestProgress', JSON.stringify(initialData));
            
            showMessage('✅ Account created! Please set a password.', 'success');
        } else {
            console.log('👤 Existing Google user - direct login');
            showMessage('✅ Successfully signed in with Google!', 'success');
        }
        
    } catch (error) {
        console.error('Google sign-in error:', error);
        handleAuthError(error);
    }
};

// ===== LOGOUT =====
window.logout = async function() {
    // Confirm before logging out
    if (!confirm('Are you sure you want to log out?')) {
        return;
    }
    
    try {
        await signOut(auth);
        
        // Clear local data
        localStorage.removeItem('luaquestProgress');
        
        showMessage('✅ You have been logged out', 'success');
        
    } catch (error) {
        console.error('Logout error:', error);
        showMessage('⚠️ Error logging out: ' + error.message, 'error');
    }
};

// ===== PASSWORD RESET WITH 6-DIGIT CODE =====
let resetEmailAddress = '';
let resetVerificationCode = '';

// Step 1: Send 6-digit code to email
window.sendResetCode = async function(event, isResend = false) {
    if (event) event.preventDefault();
    
    const email = document.getElementById('resetEmail').value;
    
    try {
        console.log('📧 Sending reset code to:', email);
        
        // Call Cloud Function to send code
        const sendCodeFunction = firebase.functions().httpsCallable('sendPasswordResetCode');
        const result = await sendCodeFunction({ email: email });
        
        console.log('✅ Code sent:', result.data);
        
        // Store email for next step
        resetEmailAddress = email;
        
        // Show success message
        showMessage(isResend ? '✅ New code sent!' : '✅ Code sent to your email!', 'success');
        
        // Show verification screen
        document.getElementById('forgotPasswordScreen').style.display = 'none';
        document.getElementById('verifyCodeScreen').style.display = 'flex';
        document.getElementById('codeSentTo').textContent = `We sent a 6-digit code to ${email}`;
        
    } catch (error) {
        console.error('❌ Send code error:', error);
        showMessage('⚠️ Error: ' + error.message, 'error');
    }
};

// Step 2: Verify the 6-digit code
window.verifyResetCode = async function(event) {
    event.preventDefault();
    
    const code = document.getElementById('verificationCode').value;
    
    if (code.length !== 6) {
        showMessage('⚠️ Please enter a 6-digit code', 'error');
        return;
    }
    
    try {
        console.log('🔍 Verifying code...');
        
        // Call Cloud Function to verify code
        const verifyCodeFunction = firebase.functions().httpsCallable('verifyPasswordResetCode');
        const result = await verifyCodeFunction({ 
            email: resetEmailAddress, 
            code: code 
        });
        
        console.log('✅ Code verified:', result.data);
        
        // Store verified code
        resetVerificationCode = code;
        
        // Show success message
        showMessage('✅ Code verified!', 'success');
        
        // Show new password screen
        document.getElementById('verifyCodeScreen').style.display = 'none';
        document.getElementById('newPasswordScreen').style.display = 'flex';
        
    } catch (error) {
        console.error('❌ Verify code error:', error);
        showMessage('⚠️ Invalid or expired code', 'error');
    }
};

// Step 3: Set new password
window.resetPassword = async function(event) {
    event.preventDefault();
    
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmNewPassword').value;
    
    // Validate passwords match
    if (newPassword !== confirmPassword) {
        showMessage('⚠️ Passwords do not match!', 'error');
        return;
    }
    
    // Validate password strength
    if (newPassword.length < 8) {
        showMessage('⚠️ Password must be at least 8 characters', 'error');
        return;
    }
    
    try {
        console.log('🔄 Resetting password...');
        
        // Call Cloud Function to reset password
        const resetPasswordFunction = firebase.functions().httpsCallable('resetPasswordWithCode');
        const result = await resetPasswordFunction({ 
            email: resetEmailAddress,
            code: resetVerificationCode,
            newPassword: newPassword
        });
        
        console.log('✅ Password reset:', result.data);
        
        // Show success message
        showMessage('✅ Password reset successful! You can now login.', 'success');
        
        // Clear stored data
        resetEmailAddress = '';
        resetVerificationCode = '';
        
        // Return to login screen
        setTimeout(() => {
            showLoginScreen();
        }, 2000);
        
    } catch (error) {
        console.error('❌ Reset password error:', error);
        showMessage('⚠️ Error resetting password: ' + error.message, 'error');
    }
};

// ===== SET PASSWORD AFTER GOOGLE SIGNUP =====
window.setPasswordAfterGoogle = async function(event) {
    event.preventDefault();
    
    const password = document.getElementById('googleAccountPassword').value;
    const confirmPassword = document.getElementById('googleAccountConfirmPassword').value;
    
    // Validate passwords match
    if (password !== confirmPassword) {
        showMessage('⚠️ Passwords do not match!', 'error');
        return;
    }
    
    // Validate password length
    if (password.length < 8) {
        showMessage('⚠️ Password must be at least 8 characters', 'error');
        return;
    }
    
    try {
        const user = auth.currentUser;
        
        if (!user) {
            showMessage('⚠️ No user logged in', 'error');
            return;
        }
        
        // Update user password using Firebase Admin (via Cloud Function)
        const updatePasswordFunction = firebase.functions().httpsCallable('updateUserPassword');
        await updatePasswordFunction({ password: password });
        
        console.log('✅ Password set for Google account');
        
        // Mark in Firestore that user has a password
        const userRef = doc(db, 'users', user.uid);
        // Use setDoc with merge instead of updateDoc to avoid errors if doc doesn't exist yet
        await setDoc(userRef, { hasPassword: true }, { merge: true });
        
        showMessage('✅ Password set! You can now login with email & password too.', 'success');
        
        // Continue to main app
        setTimeout(() => {
            skipPasswordSetup();
        }, 1500);
        
    } catch (error) {
        console.error('❌ Set password error:', error);
        showMessage('⚠️ Error setting password: ' + error.message, 'error');
    }
};

// Skip password setup and go to main app
window.skipPasswordSetup = function() {
    document.getElementById('setPasswordAfterGoogleScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    
    // Show home page with fade-in animation
    const homePageContent = document.getElementById('homePageContent');
    const homePage = document.getElementById('homePage');
    const aboutPageContent = document.getElementById('aboutPageContent');
    
    if (homePageContent) {
        // Hide all pages first
        if (homePage) homePage.style.display = 'none';
        if (aboutPageContent) aboutPageContent.style.display = 'none';
        
        // Show and animate home page
        homePageContent.style.display = 'block';
        homePageContent.offsetHeight;
        homePageContent.classList.add('fade-in-up');
    }
    
    // Update nav links to show home as active
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });
    const navLinks = document.querySelectorAll('.nav-link');
    if (navLinks.length > 0) {
        navLinks[0].classList.add('active');
    }
    
    // Load progress and chapters
    const user = auth.currentUser;
    if (user) {
        // Load progress from Firestore
        loadProgressFromFirestore(user).then(() => {
            // Load chapters and update UI
            if (typeof loadChapters === 'function') {
                loadChapters();
            }
            
            // Update upgrade button
            if (typeof updateUpgradeButton === 'function') {
                updateUpgradeButton();
            }
        });
    }
    
    showMessage('✅ Welcome to LuaQuest!', 'success');
};

// ===== DELETE ACCOUNT =====
window.deleteAccount = async function() {
    // Triple confirmation to prevent accidents
    const confirmed1 = confirm('⚠️ Are you sure you want to delete your account?\n\nThis will:\n- Cancel your subscription (if active)\n- Delete all your progress\n- Remove all your data permanently\n\nThis action CANNOT be undone!');
    
    if (!confirmed1) return;
    
    const confirmed2 = confirm('⚠️ FINAL WARNING\n\nYour account and all data will be PERMANENTLY deleted.\n\nType your email in the next prompt to confirm.');
    
    if (!confirmed2) return;
    
    const user = auth.currentUser;
    if (!user) {
        showMessage('⚠️ No user logged in', 'error');
        return;
    }
    
    const emailConfirmation = prompt('Type your email to confirm deletion:\n' + user.email);
    
    if (emailConfirmation !== user.email) {
        showMessage('❌ Email does not match. Deletion cancelled.', 'error');
        return;
    }
    
    try {
        console.log('🗑️ Deleting account...');
        
        // Call Cloud Function to delete account
        const deleteAccountFunction = firebase.functions().httpsCallable('deleteUserAccount');
        await deleteAccountFunction();
        
        console.log('✅ Account deleted');
        
        // Clear local data
        localStorage.removeItem('luaquestProgress');
        
        // Show success message
        showMessage('✅ Account deleted successfully. Goodbye!', 'success');
        
        // Redirect to login after 2 seconds
        setTimeout(() => {
            window.location.reload();
        }, 2000);
        
    } catch (error) {
        console.error('❌ Delete account error:', error);
        showMessage('⚠️ Error deleting account: ' + error.message, 'error');
    }
};

// ===== SEND PASSWORD RESET EMAIL =====
window.sendPasswordResetEmailToUser = async function(email) {
    try {
        await sendPasswordResetEmail(auth, email);
        showMessage('✅ Password reset email sent to ' + email, 'success');
    } catch (error) {
        console.error('Password reset error:', error);
        handleAuthError(error);
    }
};

// ===== ERROR HANDLING =====
function handleAuthError(error) {
    let message = '';
    
    switch (error.code) {
        case 'auth/email-already-in-use':
            message = '⚠️ This email is already registered. Try logging in instead.';
            break;
        case 'auth/invalid-email':
            message = '⚠️ Invalid email address.';
            break;
        case 'auth/operation-not-allowed':
            message = '⚠️ Email/password accounts are not enabled.';
            break;
        case 'auth/weak-password':
            message = '⚠️ Password is too weak. Use at least 8 characters.';
            break;
        case 'auth/user-disabled':
            message = '⚠️ This account has been disabled.';
            break;
        case 'auth/user-not-found':
            message = '⚠️ No account found with this email.';
            break;
        case 'auth/wrong-password':
            message = '⚠️ Incorrect password.';
            break;
        case 'auth/invalid-credential':
            message = '⚠️ Invalid email or password.';
            break;
        case 'auth/too-many-requests':
            message = '⚠️ Too many failed attempts. Try again later.';
            break;
        case 'auth/network-request-failed':
            message = '⚠️ Network error. Check your internet connection.';
            break;
        case 'auth/popup-closed-by-user':
            message = 'ℹ️ Sign-in cancelled.';
            break;
        case 'auth/cancelled-popup-request':
            message = 'ℹ️ Sign-in cancelled.';
            break;
        default:
            message = '⚠️ An error occurred: ' + error.message;
    }
    
    showMessage(message, 'error');
}

// ===== HELPER: FIND BETTER ACCOUNT =====
async function findBetterAccount(email, currentUid) {
    if (!email) return null;
    try {
        console.log(`🔍 Searching for other accounts with email: ${email}`);
        const snapshot = await db.collection('users')
            .where('email', '==', email)
            .get();
            
        let bestAccount = null;
        
        snapshot.forEach(doc => {
            if (doc.id === currentUid) return;
            
            const data = doc.data();
            console.log(`Found other account ${doc.id}`);
            
            // Prioritize Premium, then most recent activity
            if (!bestAccount) {
                bestAccount = data;
            } else if (data.isPremium && !bestAccount.isPremium) {
                bestAccount = data;
            } else if (data.lastUpdated && bestAccount.lastUpdated && new Date(data.lastUpdated) > new Date(bestAccount.lastUpdated)) {
                 bestAccount = data;
            }
        });
        
        return bestAccount;
    } catch (e) {
        console.error("Error finding better account:", e);
        return null;
    }
}

// ===== INITIALIZE NEW USER =====
async function initializeNewUser(user) {
    // Check if there is a better account to migrate from
    const betterAccount = await findBetterAccount(user.email, user.uid);
    
    let initialData;
    
    if (betterAccount) {
        console.log('🚀 Migrating data from existing account...');
        initialData = {
            ...betterAccount,
            email: user.email,
            displayName: betterAccount.displayName || user.displayName || 'User',
            lastUpdated: new Date().toISOString(),
            hasPassword: user.providerData && user.providerData.some(p => p.providerId === 'password') ? true : false
        };
    } else {
        // Create initial user data
        initialData = {
            gems: 0,
            streak: 0,
            lastActivityDate: new Date().toDateString(),
            isPremium: false,
            subscriptionStartDate: null,
            subscriptionEndDate: null,
            subscriptionCancelled: false,
            completedLessons: {},
            billingPeriod: 'monthly',
            language: 'en',
            createdAt: new Date().toISOString(),
            displayName: user.displayName || 'User',
            email: user.email,
            isAdmin: false,
            hasPassword: user.providerData && user.providerData.some(p => p.providerId === 'password') ? true : false  // Check if user has password provider
        };
    }
    
    // Save to localStorage (cache local)
    localStorage.setItem('luaquestProgress', JSON.stringify(initialData));
    
    // ✅ SÉCURISÉ - Sauvegarder dans Firestore (source de vérité)
    try {
        const userRef = doc(db, 'users', user.uid);
        await setDoc(userRef, initialData, { merge: true });
        console.log('✅ New user initialized in Firestore:', user.uid);
    } catch (error) {
        console.error('Error initializing user in Firestore:', error);
    }
}

// ===== UPDATE USER UI =====
async function updateUserUI(user) {
    // Wait for app.js to be fully loaded
    if (!appLoaded) {
        await waitForAppJs();
    }
    
    // Update profile display name or email
    const displayName = user.displayName || user.email.split('@')[0];

    await ensureAdminAccess(user);
    await checkAdminStatus(user);
    
    // Load profile picture from Firestore on login
    if (typeof loadProfileInfo === 'function') {
        loadProfileInfo();
    }
    
    console.log('User UI updated for:', displayName);
}

// ===== CHECK ADMIN STATUS =====
async function checkAdminStatus(user) {
    // Get ID token result to check custom claims
    const tokenResult = await user.getIdTokenResult();
    const adminMenuItem = document.getElementById('adminMenuItem');
    if (!adminMenuItem) return;

    if (tokenResult.claims.admin) {
        adminMenuItem.style.display = 'block';
    } else {
        adminMenuItem.style.display = 'none';
    }
}

// ===== PASSWORD STRENGTH CHECKER =====
if (document.getElementById('signupPassword')) {
    document.getElementById('signupPassword').addEventListener('input', function() {
        const password = this.value;
        const strengthDiv = document.getElementById('passwordStrength');
        
        let strength = 0;
        let message = '';
        let color = '';
        
        if (password.length >= 8) strength++;
        if (password.match(/[a-z]+/)) strength++;
        if (password.match(/[A-Z]+/)) strength++;
        if (password.match(/[0-9]+/)) strength++;
        if (password.match(/[^a-zA-Z0-9]+/)) strength++;
        
        switch(strength) {
            case 0:
            case 1:
                message = '❌ Weak password';
                color = '#ff4444';
                break;
            case 2:
            case 3:
                message = '⚠️ Medium password';
                color = '#ffaa00';
                break;
            case 4:
                message = '✅ Strong password';
                color = '#00cc00';
                break;
            case 5:
                message = '🔒 Very strong password';
                color = '#00aa00';
                break;
        }
        
        strengthDiv.textContent = message;
        strengthDiv.style.color = color;
        strengthDiv.style.marginTop = '5px';
        strengthDiv.style.fontSize = '14px';
    });
}

// ===== FIRESTORE FUNCTIONS =====

// Setup real-time listener for subscription changes
function setupSubscriptionListener(user) {
    // Unsubscribe from previous listener if exists
    if (firestoreUnsubscribe) {
        firestoreUnsubscribe();
    }
    
    const userRef = doc(db, 'users', user.uid);
    
    // Listen for real-time changes
    firestoreUnsubscribe = onSnapshot(userRef, (docSnapshot) => {
        if (docSnapshot.exists) {
            const userData = docSnapshot.data();
            console.log('🔄 Real-time update received:', {
                isPremium: userData.isPremium,
                subscriptionCancelled: userData.subscriptionCancelled,
                subscriptionEndDate: userData.subscriptionEndDate
            });
            
            // Mettre à jour playerData directement
            if (typeof playerData !== 'undefined') {
                playerData.isPremium = typeof userData.isPremium === 'boolean' ? userData.isPremium : false;
                playerData.subscriptionCancelled = typeof userData.subscriptionCancelled === 'boolean' ? userData.subscriptionCancelled : false;
                playerData.subscriptionEndDate = userData.subscriptionEndDate || null;
                playerData.subscriptionStartDate = userData.subscriptionStartDate || null;
                playerData.billingPeriod = userData.billingPeriod || 'monthly';
                console.log('📊 [Real-time update] subscriptionCancelled:', playerData.subscriptionCancelled);
            }
            
            // Update localStorage with new data
            const currentProgress = JSON.parse(localStorage.getItem('luaquestProgress') || '{}');
            const updatedProgress = {
                ...currentProgress,
                isPremium: userData.isPremium,
                subscriptionCancelled: userData.subscriptionCancelled,
                subscriptionEndDate: userData.subscriptionEndDate,
                subscriptionStartDate: userData.subscriptionStartDate,
                billingPeriod: userData.billingPeriod
            };
            localStorage.setItem('luaquestProgress', JSON.stringify(updatedProgress));
            
            // Only update if Settings is currently open
            const settingsPage = document.getElementById('settingsPage');
            if (settingsPage && settingsPage.style.display !== 'none') {
                if (typeof window.updateSubscriptionUIv2 === 'function') {
                    window.updateSubscriptionUIv2(userData);
                }
            }
            
            // Reload chapters to update locks
            if (typeof loadChapters === 'function') {
                loadChapters();
            }
        }
    }, (error) => {
        console.error('Error in subscription listener:', error);
    });
    
    console.log('✅ Real-time subscription listener active');
}

// Load progress from Firestore
async function loadProgressFromFirestore(user) {
    // app.js is already loaded by this point, no need to wait
    
    try {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        
        if (userSnap.exists()) {
            let data = userSnap.data();

            // ALWAYS CHECK FOR SYNC WITH OTHER ACCOUNTS (Google vs Email)
            const betterAccount = await findBetterAccount(user.email, user.uid);
            if (betterAccount) {
                 console.log('🚀 Syncing data from other account...');
                 data = {
                     ...betterAccount,
                     email: user.email,
                     displayName: betterAccount.displayName || data.displayName,
                     lastUpdated: new Date().toISOString()
                 };
                 
                 // Save merged data to Firestore immediately
                 await setDoc(userRef, data, { merge: true });
            }
            
            // Mettre à jour playerData directement avec les données Firestore
            if (typeof playerData !== 'undefined') {
                playerData.isPremium = typeof data.isPremium === 'boolean' ? data.isPremium : false;
                // CRITICAL: Preserve boolean values - use typeof check to avoid false being overwritten
                playerData.subscriptionCancelled = typeof data.subscriptionCancelled === 'boolean' ? data.subscriptionCancelled : false;
                playerData.subscriptionEndDate = data.subscriptionEndDate || null;
                playerData.subscriptionStartDate = data.subscriptionStartDate || null;
                playerData.billingPeriod = data.billingPeriod || 'monthly';
                playerData.gems = data.gems || 0;
                playerData.streak = data.streak || 0;
                playerData.completedLessons = data.completedLessons || {};
                playerData.lastActivityDate = data.lastActivityDate || null;
                playerData.language = data.language || 'en';
                console.log('📥 [loadProgressFromFirestore] subscriptionCancelled loaded as:', playerData.subscriptionCancelled);
            }
            
            // Save to localStorage - preserve full data
            localStorage.setItem('luaquestProgress', JSON.stringify(data));
        } else {
            console.log('No Firestore data found, creating new user...');
            // Create initial data
            await initializeNewUser(user);
        }
    } catch (error) {
        console.error('Error loading from Firestore:', error);
        // Fallback to localStorage
        const savedProgress = localStorage.getItem('luaquestProgress');
        if (!savedProgress) {
            initializeNewUser(user);
        }
    }
}

// Save progress to Firestore
window.saveProgressToFirestore = async function() {
    if (!currentUser) {
        console.warn('No user logged in, cannot save to Firestore');
        return;
    }
    
    try {
        const progress = localStorage.getItem('luaquestProgress');
        if (!progress) return;
        
        const data = JSON.parse(progress);
        const userRef = doc(db, 'users', currentUser.uid);
        
        await setDoc(userRef, {
            gems: data.gems,
            streak: data.streak,
            lastActivityDate: data.lastActivityDate,
            isPremium: data.isPremium,
            subscriptionStartDate: data.subscriptionStartDate,
            subscriptionEndDate: data.subscriptionEndDate,
            subscriptionCancelled: data.subscriptionCancelled, // Correct field
            completedLessons: data.completedLessons || {},
            billingPeriod: data.billingPeriod,
            language: data.language,
            lastUpdated: new Date().toISOString(),
            email: currentUser.email,
            displayName: currentUser.displayName || 'User'
        }, { merge: true });
        
        console.log('✅ Progress saved to Firestore (including completedLessons)');
    } catch (error) {
        console.error('❌ Error saving to Firestore:', error);
    }
};

// Auto-save every 30 seconds
setInterval(() => {
    if (currentUser && typeof window.saveProgressToFirestore === 'function') {
        window.saveProgressToFirestore();
    }
}, 30000);

// ===== GET CURRENT USER =====
window.getCurrentUser = function() {
    return currentUser;
};

// ===== CHECK IF USER IS LOGGED IN =====
window.isUserLoggedIn = function() {
    return currentUser !== null;
};

console.log('Firebase Auth initialized successfully');
